# LiveWire — Real-Time Chat Application

LiveWire is a real-time chat application that lets users message each other instantly over WebSockets. It supports user accounts with hashed passwords, a public room, private one-to-one chats, and named groups with admin/co-admin roles. Messages, users, and groups are stored in MongoDB so chat history persists across sessions.

Built with **React, Node.js, Express, Socket.io, and MongoDB Atlas.**

## Features

- User registration and login (passwords hashed with bcrypt)
- Real-time public chat room
- Private one-to-one messaging
- Group chat with roles: Admin, Co-admin, Member
- Create groups, add members, promote members to co-admin
- Group info panel showing members and roles
- Message deletion (own messages; group admins can delete any)
- Live online-users list
- Persistent chat history stored in MongoDB
- WhatsApp-style message bubbles with timestamps

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | React.js |
| Backend | Node.js + Express.js |
| Real-time | Socket.io (WebSockets) |
| Database | MongoDB Atlas |
| Security | bcrypt password hashing |

## Project Structure
chat-app/

├── client/          # React frontend

│   └── src/

│       ├── App.js

│       ├── Login.js

│       ├── ChatRoom.js

│       └── socket.js

└── server/          # Node.js backend

├── server.js

└── .env.example



## Setup

You need two terminals.

### 1. Server

```bash
cd server
npm install
```

Create a `server/.env` file based on `server/.env.example` and add your own MongoDB Atlas connection string:

MONGODB_URI=your_mongodb_connection_string_here

PORT=5001


Then start the server:

```bash
node server.js
```

You should see `Connected to MongoDB Atlas` and `LiveWire Server live on 5001`.

### 2. Client

```bash
cd client
npm install
npm start
```

The app opens at `http://localhost:3000`.

### Default Test Account

- Username: `admin`
- Password: `password123`

## Authors

- Adamsha
- Rutendo

## License

Academic project — for educational use.