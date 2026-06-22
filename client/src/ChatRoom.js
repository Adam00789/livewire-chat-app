import React, { useState, useEffect, useRef } from 'react';
import socket from './socket';

function ChatRoom({ credentials }) {
  const { username, password } = credentials;
  const [activeChat, setActiveChat] = useState('Public');
  const [messages, setMessages] = useState([]);
  const [users, setUsers] = useState([]);
  const [groups, setGroups] = useState(['Public']);
  const [groupInfo, setGroupInfo] = useState(null);
  const [showInfo, setShowInfo] = useState(false);
  const [hoveredId, setHoveredId] = useState(null);
  const bottomRef = useRef(null);

  const activeChatRef = useRef(activeChat);
  const usersRef = useRef(users);
  useEffect(() => { activeChatRef.current = activeChat; }, [activeChat]);
  useEffect(() => { usersRef.current = users; }, [users]);

  const isUserChat = users.some(u => u.username === activeChat);
  const isGroupChat = !isUserChat;

  const requestHistory = (chat) => {
    socket.emit('load_history', {
      me: username,
      chat,
      isUser: usersRef.current.some(u => u.username === chat)
    });
  };

  const myRole = groupInfo && groupInfo.name === activeChat
    ? (groupInfo.members.find(m => m.username === username)?.role || null)
    : null;
  const iCanManage = myRole === 'admin' || myRole === 'coadmin';

  const canDelete = (m) => {
    if (m.deleted) return false;
    if (m.username === username) return true;
    if (isGroupChat && iCanManage) return true;
    return false;
  };

  useEffect(() => {
    const onUsers = (list) => setUsers(list);
    const onGroupsList = (list) => setGroups([...new Set(['Public', ...list])]);
    const onGroup = (g) => setGroups(prev => prev.includes(g) ? prev : [...prev, g]);

    const onHistory = (payload) => {
      if (payload.chat === activeChatRef.current) setMessages(payload.messages);
    };

    const onGroupInfo = (info) => {
      if (info.name === activeChatRef.current) setGroupInfo(info);
    };

    const onMessage = (m) => {
      const ac = activeChatRef.current;
      const belongs = m.isPrivate
        ? (m.username === ac && m.to === username) || (m.username === username && m.to === ac)
        : (m.room || 'Public') === ac;
      if (belongs) setMessages(prev => [...prev, m]);
    };

    const onDeleted = ({ id }) => {
      setMessages(prev => prev.map(m =>
        m._id === id ? { ...m, deleted: true, text: "This message was deleted" } : m
      ));
    };

    const onError = (msg) => alert(msg);

    const onConnect = () => {
      socket.emit('user_login', { username, password });
      requestHistory(activeChatRef.current);
      socket.emit('get_groups');
    };

    socket.on('update_users_list', onUsers);
    socket.on('groups_list', onGroupsList);
    socket.on('group_created', onGroup);
    socket.on('chat_history', onHistory);
    socket.on('group_info', onGroupInfo);
    socket.on('receive_message', onMessage);
    socket.on('message_deleted', onDeleted);
    socket.on('error_msg', onError);
    socket.on('connect', onConnect);

    requestHistory(activeChatRef.current);
    socket.emit('get_groups');

    return () => {
      socket.off('update_users_list', onUsers);
      socket.off('groups_list', onGroupsList);
      socket.off('group_created', onGroup);
      socket.off('chat_history', onHistory);
      socket.off('group_info', onGroupInfo);
      socket.off('receive_message', onMessage);
      socket.off('message_deleted', onDeleted);
      socket.off('error_msg', onError);
      socket.off('connect', onConnect);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [username, password]);

  useEffect(() => {
    setMessages([]);
    setShowInfo(false);
    setGroupInfo(null);
    requestHistory(activeChat);
    const isUser = usersRef.current.some(u => u.username === activeChat);
    if (!isUser) socket.emit('get_group_info', activeChat);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeChat]);

  const sendMessage = (e) => {
    e.preventDefault();
    const text = e.target.msg.value;
    if (!text) return;
    if (isUserChat) {
      socket.emit('private_message', { from: username, to: activeChat, text });
    } else {
      socket.emit('send_message', { username, text, room: activeChat });
    }
    e.target.msg.value = '';
  };

  const deleteMessage = (id) => {
    if (window.confirm("Delete this message?")) {
      socket.emit('delete_message', { id });
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const formatTime = (t) => {
    if (!t) return '';
    return new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  };

  const openInfo = () => {
    if (!isGroupChat || activeChat === 'Public') return;
    socket.emit('get_group_info', activeChat);
    setShowInfo(true);
  };

  const addMember = () => {
    const newMember = prompt("Enter username to add:");
    if (newMember) socket.emit('add_member', { group: activeChat, newMember: newMember.trim() });
  };

  const promote = (member) => socket.emit('promote_member', { group: activeChat, member });

  const roleLabel = (role) => role === 'admin' ? 'Admin' : role === 'coadmin' ? 'Co-admin' : 'Member';

  return (
    <div style={{ display: 'flex', height: '100vh', background: '#0b141a', color: 'white', fontFamily: 'Segoe UI, sans-serif' }}>
      <div style={{ width: '260px', borderRight: '1px solid #202c33', padding: '20px', background: '#111b21' }}>
        <h3 style={{ color: '#00a884' }}>LiveWire</h3>
        <p style={{ fontSize: '0.9em' }}>User: <strong>{username}</strong></p>
        <h4 style={{ color: '#8696a0' }}>Groups</h4>
        {groups.map(g => (
          <div key={g} onClick={() => setActiveChat(g)}
               style={{ cursor: 'pointer', padding: '8px 10px', borderRadius: '8px', marginBottom: '4px', background: activeChat === g ? '#2a3942' : 'transparent' }}>
            # {g}
          </div>
        ))}
        <button onClick={() => { const g = prompt("Group name:"); if (g) socket.emit('create_group', g.trim()); }}
                style={{ marginTop: '6px', background: '#202c33', color: 'white', border: 'none', padding: '6px 12px', borderRadius: '6px', cursor: 'pointer' }}>+ New group</button>
        <h4 style={{ color: '#8696a0', marginTop: '20px' }}>Users</h4>
        {users.filter(u => u.username !== username).map((u, i) => (
          <div key={i} onClick={() => setActiveChat(u.username)}
               style={{ cursor: 'pointer', padding: '8px 10px', borderRadius: '8px', marginBottom: '4px', background: activeChat === u.username ? '#2a3942' : 'transparent' }}>
            @ {u.username}
          </div>
        ))}
        <button onClick={() => window.location.reload()}
                style={{ marginTop: '25px', background: '#202c33', color: 'white', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }}>Logout</button>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative' }}>
        <div onClick={openInfo}
             style={{ padding: '16px 24px', borderBottom: '1px solid #202c33', background: '#202c33',
                      cursor: (isGroupChat && activeChat !== 'Public') ? 'pointer' : 'default' }}>
          <h2 style={{ margin: 0, fontSize: '1.1em' }}>
            {isUserChat ? `@ ${activeChat}` : `# ${activeChat}`}
          </h2>
          {isGroupChat && activeChat !== 'Public' && groupInfo && groupInfo.name === activeChat && (
            <div style={{ fontSize: '0.75em', color: '#8696a0', marginTop: '2px' }}>
              {groupInfo.members.length} member{groupInfo.members.length !== 1 ? 's' : ''} · tap for info
            </div>
          )}
        </div>

        <div style={{
          flex: 1, padding: '24px', overflowY: 'auto', background: '#0b141a',
          backgroundImage: 'radial-gradient(#1a2730 1px, transparent 1px)', backgroundSize: '20px 20px',
          display: 'flex', flexDirection: 'column', gap: '2px'
        }}>
          {messages.map((m, i) => {
            const mine = m.username === username;
            const prev = messages[i - 1];
            const sameSenderAsPrev = prev && prev.username === m.username && (!!prev.isPrivate === !!m.isPrivate);
            return (
              <div key={m._id || i}
                   onMouseEnter={() => setHoveredId(m._id)}
                   onMouseLeave={() => setHoveredId(null)}
                   style={{
                     alignSelf: mine ? 'flex-end' : 'flex-start',
                     maxWidth: '65%',
                     marginTop: sameSenderAsPrev ? '1px' : '10px',
                     display: 'flex',
                     flexDirection: mine ? 'row' : 'row-reverse',
                     alignItems: 'center',
                     gap: '4px'
                   }}>
                {canDelete(m) && hoveredId === m._id && (
                  <span onClick={() => deleteMessage(m._id)}
                        title="Delete message"
                        style={{
                          cursor: 'pointer',
                          color: '#ff6b6b',
                          fontSize: '1em',
                          padding: '4px',
                          flexShrink: 0
                        }}>
                    🗑
                  </span>
                )}
                <div style={{
                       background: mine ? '#005c4b' : '#202c33',
                       color: 'white',
                       padding: '6px 10px 4px',
                       borderRadius: mine ? '12px 12px 2px 12px' : '12px 12px 12px 2px',
                       boxShadow: '0 1px 1px rgba(0,0,0,0.3)'
                     }}>
                  {!mine && !sameSenderAsPrev && (
                    <div style={{ fontSize: '0.75em', color: '#00a884', marginBottom: '2px', fontWeight: 'bold' }}>
                      {m.username}
                    </div>
                  )}
                  <div style={{ fontSize: '0.95em', wordBreak: 'break-word', fontStyle: m.deleted ? 'italic' : 'normal', color: m.deleted ? '#8696a0' : 'white' }}>
                    {m.text}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                    <span style={{ fontSize: '0.65em', color: mine ? '#a8c7bb' : '#8696a0' }}>{formatTime(m.time)}</span>
                    {mine && !m.deleted && <span style={{ fontSize: '0.7em', color: '#53bdeb' }} title="delivered">✓✓</span>}
                  </div>
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={sendMessage} style={{ display: 'flex', gap: '10px', padding: '16px 24px', background: '#202c33' }}>
          <input name="msg" autoComplete="off"
            placeholder={`Message ${isUserChat ? '@' + activeChat : '#' + activeChat}`}
            style={{ flex: 1, padding: '12px 16px', background: '#2a3942', border: 'none', color: 'white', borderRadius: '20px', outline: 'none' }} />
          <button type="submit"
            style={{ background: '#00a884', border: 'none', color: 'white', padding: '0 22px', borderRadius: '20px', cursor: 'pointer', fontWeight: 'bold' }}>
            Send
          </button>
        </form>

        {showInfo && groupInfo && groupInfo.name === activeChat && (
          <div style={{
            position: 'absolute', top: 0, right: 0, width: '320px', height: '100%',
            background: '#111b21', borderLeft: '1px solid #202c33', padding: '24px',
            overflowY: 'auto', boxShadow: '-4px 0 12px rgba(0,0,0,0.4)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#00a884', margin: 0 }}># {groupInfo.name}</h3>
              <span onClick={() => setShowInfo(false)} style={{ cursor: 'pointer', fontSize: '1.4em', color: '#8696a0' }}>×</span>
            </div>
            <p style={{ color: '#8696a0', fontSize: '0.85em' }}>
              {groupInfo.members.length} member{groupInfo.members.length !== 1 ? 's' : ''}
              {groupInfo.creator ? ` · created by ${groupInfo.creator}` : ''}
            </p>

            {iCanManage && (
              <button onClick={addMember}
                style={{ width: '100%', background: '#00a884', color: 'white', border: 'none', padding: '10px', borderRadius: '8px', cursor: 'pointer', marginBottom: '16px' }}>
                + Add member
              </button>
            )}

            <h4 style={{ color: '#8696a0' }}>Members</h4>
            {groupInfo.members.map((m, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #202c33' }}>
                <div>
                  <div>{m.username === username ? `${m.username} (you)` : m.username}</div>
                  <div style={{ fontSize: '0.7em', color: m.role === 'member' ? '#8696a0' : '#00a884' }}>
                    {roleLabel(m.role)}
                  </div>
                </div>
                {iCanManage && m.role === 'member' && (
                  <button onClick={() => promote(m.username)}
                    style={{ background: '#202c33', color: '#00a884', border: '1px solid #00a884', padding: '4px 10px', borderRadius: '6px', cursor: 'pointer', fontSize: '0.75em' }}>
                    Make co-admin
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ChatRoom;