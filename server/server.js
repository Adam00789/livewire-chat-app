require('dotenv').config();

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const app = express();
app.use(cors());
const server = http.createServer(app);

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

const PORT = process.env.PORT || 5001;
const SALT_ROUNDS = 10;

mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log("Connected to MongoDB Atlas"))
  .catch((err) => {
    console.error("MongoDB connection error:", err.message);
    process.exit(1);
  });

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  passwordHash: { type: String, required: true }
});
const User = mongoose.model('User', userSchema);

const messageSchema = new mongoose.Schema({
  username: { type: String, required: true },
  text: { type: String, required: true },
  room: { type: String, default: null },
  isPrivate: { type: Boolean, default: false },
  to: { type: String, default: null },
  deleted: { type: Boolean, default: false },
  time: { type: Number, default: () => Date.now() }
});
const Message = mongoose.model('Message', messageSchema);

const groupSchema = new mongoose.Schema({
  name: { type: String, required: true, unique: true },
  creator: { type: String, default: null },
  members: [{
    username: { type: String, required: true },
    role: { type: String, enum: ['admin', 'coadmin', 'member'], default: 'member' }
  }]
});
const Group = mongoose.model('Group', groupSchema);

async function seedDefaults() {
  const adminExists = await User.findOne({ username: 'admin' });
  if (!adminExists) {
    const hash = await bcrypt.hash('password123', SALT_ROUNDS);
    await User.create({ username: 'admin', passwordHash: hash });
    console.log("Seeded default admin user.");
  }
  const publicExists = await Group.findOne({ name: 'Public' });
  if (!publicExists) {
    await Group.create({ name: 'Public', creator: null, members: [] });
  }
}
mongoose.connection.once('open', seedDefaults);

let connectedUsers = {}; // socket.id -> username

const broadcastUsers = () => {
  const unique = [...new Set(Object.values(connectedUsers))];
  io.emit("update_users_list", unique.map(username => ({ username })));
};

const hasAdminRights = (group, username) => {
  if (!group) return false;
  const m = group.members.find(mem => mem.username === username);
  return m && (m.role === 'admin' || m.role === 'coadmin');
};

async function sendGroupsToSocket(socket, username) {
  const all = await Group.find();
  const visible = all.filter(g =>
    g.name === 'Public' || g.members.some(m => m.username === username)
  );
  socket.emit("groups_list", visible.map(g => g.name));
}

function broadcastGroupInfo(group) {
  const payload = {
    name: group.name,
    creator: group.creator,
    members: group.members.map(m => ({ username: m.username, role: m.role }))
  };
  for (const [id, uname] of Object.entries(connectedUsers)) {
    if (group.members.some(m => m.username === uname)) {
      io.to(id).emit("group_info", payload);
    }
  }
}

const serializeMsg = (doc) => ({
  _id: doc._id.toString(),
  username: doc.username,
  text: doc.deleted ? "This message was deleted" : doc.text,
  room: doc.room,
  isPrivate: doc.isPrivate,
  to: doc.to,
  deleted: doc.deleted,
  time: doc.time
});

io.on("connection", (socket) => {
  console.log("New connection:", socket.id);

  socket.on("user_register", async (data) => {
    if (!data.username || !data.password) {
      return socket.emit("error_msg", "Username and password required!");
    }
    try {
      const existing = await User.findOne({ username: data.username });
      if (existing) return socket.emit("error_msg", "Username taken!");
      const passwordHash = await bcrypt.hash(data.password, SALT_ROUNDS);
      await User.create({ username: data.username, passwordHash });
      socket.emit("register_success", "Account created!");
    } catch (err) {
      console.error("Register error:", err.message);
      socket.emit("error_msg", "Registration failed, try again.");
    }
  });

  socket.on("user_login", async (data) => {
    try {
      const user = await User.findOne({ username: data.username });
      if (!user) return socket.emit("error_msg", "Invalid credentials!");
      const match = await bcrypt.compare(data.password, user.passwordHash);
      if (!match) return socket.emit("error_msg", "Invalid credentials!");

      for (const id of Object.keys(connectedUsers)) {
        if (connectedUsers[id] === data.username) delete connectedUsers[id];
      }
      connectedUsers[socket.id] = data.username;
      socket.emit("login_success", { username: data.username });
      broadcastUsers();
      await sendGroupsToSocket(socket, data.username);
    } catch (err) {
      console.error("Login error:", err.message);
      socket.emit("error_msg", "Login failed, try again.");
    }
  });

  socket.on("get_groups", async () => {
    const username = connectedUsers[socket.id];
    if (username) await sendGroupsToSocket(socket, username);
  });

  socket.on("load_history", async (data) => {
    try {
      let docs;
      if (data.isUser) {
        docs = await Message.find({
          isPrivate: true,
          $or: [
            { username: data.me, to: data.chat },
            { username: data.chat, to: data.me }
          ]
        }).sort({ time: 1 });
      } else {
        docs = await Message.find({
          isPrivate: false,
          room: data.chat
        }).sort({ time: 1 });
      }
      socket.emit("chat_history", { chat: data.chat, isUser: data.isUser, messages: docs.map(serializeMsg) });
    } catch (err) {
      console.error("History error:", err.message);
    }
  });

  socket.on("send_message", async (d) => {
    try {
      const doc = await Message.create({ username: d.username, text: d.text, room: d.room, isPrivate: false, to: null, time: Date.now() });
      io.emit("receive_message", serializeMsg(doc));
    } catch (err) { console.error("Save message error:", err.message); }
  });

  socket.on("private_message", async (d) => {
    try {
      const doc = await Message.create({ username: d.from, text: d.text, isPrivate: true, to: d.to, room: null, time: Date.now() });
      const msg = serializeMsg(doc);
      const targetId = Object.keys(connectedUsers).find(id => connectedUsers[id] === d.to);
      if (targetId) io.to(targetId).emit("receive_message", msg);
      socket.emit("receive_message", msg);
    } catch (err) { console.error("Save private message error:", err.message); }
  });

  socket.on("delete_message", async ({ id }) => {
    const username = connectedUsers[socket.id];
    if (!username || !id) return;
    try {
      const msg = await Message.findById(id);
      if (!msg) return;

      let allowed = msg.username === username;
      if (!allowed && !msg.isPrivate && msg.room) {
        const group = await Group.findOne({ name: msg.room });
        if (hasAdminRights(group, username)) allowed = true;
      }
      if (!allowed) return socket.emit("error_msg", "You can't delete this message.");

      msg.deleted = true;
      await msg.save();

      io.emit("message_deleted", { id: msg._id.toString(), room: msg.room, isPrivate: msg.isPrivate, username: msg.username, to: msg.to });
    } catch (err) {
      console.error("Delete message error:", err.message);
    }
  });

  socket.on("create_group", async (name) => {
    const username = connectedUsers[socket.id];
    if (!username || !name) return;
    try {
      const existing = await Group.findOne({ name });
      if (existing) return socket.emit("error_msg", "Group name already exists!");
      await Group.create({ name, creator: username, members: [{ username, role: 'admin' }] });
      await sendGroupsToSocket(socket, username);
      socket.emit("group_created", name);
    } catch (err) {
      console.error("Create group error:", err.message);
      socket.emit("error_msg", "Could not create group.");
    }
  });

  socket.on("get_group_info", async (name) => {
    try {
      const group = await Group.findOne({ name });
      if (!group) return;
      socket.emit("group_info", {
        name: group.name,
        creator: group.creator,
        members: group.members.map(m => ({ username: m.username, role: m.role }))
      });
    } catch (err) {
      console.error("Group info error:", err.message);
    }
  });

  socket.on("add_member", async ({ group: groupName, newMember }) => {
    const username = connectedUsers[socket.id];
    try {
      const group = await Group.findOne({ name: groupName });
      if (!group) return socket.emit("error_msg", "Group not found.");
      if (!hasAdminRights(group, username)) return socket.emit("error_msg", "Only admins can add members.");
      const userExists = await User.findOne({ username: newMember });
      if (!userExists) return socket.emit("error_msg", "That user does not exist.");
      if (group.members.some(m => m.username === newMember)) {
        return socket.emit("error_msg", "User is already a member.");
      }
      group.members.push({ username: newMember, role: 'member' });
      await group.save();
      broadcastGroupInfo(group);
      const targetId = Object.keys(connectedUsers).find(id => connectedUsers[id] === newMember);
      if (targetId) {
        const targetSocket = io.sockets.sockets.get(targetId);
        if (targetSocket) await sendGroupsToSocket(targetSocket, newMember);
        io.to(targetId).emit("group_created", groupName);
      }
    } catch (err) {
      console.error("Add member error:", err.message);
    }
  });

  socket.on("promote_member", async ({ group: groupName, member }) => {
    const username = connectedUsers[socket.id];
    try {
      const group = await Group.findOne({ name: groupName });
      if (!group) return;
      if (!hasAdminRights(group, username)) return socket.emit("error_msg", "Only admins can promote.");
      const m = group.members.find(mem => mem.username === member);
      if (!m) return;
      if (m.role === 'member') {
        m.role = 'coadmin';
        await group.save();
        broadcastGroupInfo(group);
      }
    } catch (err) {
      console.error("Promote error:", err.message);
    }
  });

  socket.on("disconnect", () => {
    delete connectedUsers[socket.id];
    broadcastUsers();
  });
});

server.listen(PORT, () => console.log(`LiveWire Server live on ${PORT}`));