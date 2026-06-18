import React, { useState, useEffect } from 'react';
import socket from './socket';

function Login({ onLogin }) {
  const [user, setUser] = useState('');
  const [pass, setPass] = useState('');
  const [isRegistering, setIsRegistering] = useState(false);

  useEffect(() => {
    const onLoginSuccess = (data) => {
      // hand both username and the password we typed up to App
      onLogin({ username: data.username, password: pass });
    };
    const onRegister = (msg) => {
      alert(msg + ' You can now log in.');
      setIsRegistering(false);
    };
    const onError = (err) => alert(err);

    socket.on('login_success', onLoginSuccess);
    socket.on('register_success', onRegister);
    socket.on('error_msg', onError);

    return () => {
      socket.off('login_success', onLoginSuccess);
      socket.off('register_success', onRegister);
      socket.off('error_msg', onError);
    };
  }, [onLogin, pass]);

  const handleSubmit = () => {
    if (!user || !pass) return;
    if (isRegistering) {
      socket.emit('user_register', { username: user, password: pass });
    } else {
      socket.emit('user_login', { username: user, password: pass });
    }
  };

  return (
    <div style={{ height: '100vh', display: 'flex', justifyContent: 'center', alignItems: 'center', backgroundColor: '#0b141a', color: 'white', fontFamily: 'Segoe UI' }}>
      <div style={{ padding: '40px', backgroundColor: '#111b21', borderRadius: '15px', width: '300px' }}>
        <h2 style={{ color: '#00a884' }}>{isRegistering ? "Register" : "LiveWire Login"}</h2>
        <input
          placeholder="Username"
          value={user}
          onChange={(e) => setUser(e.target.value)}
          style={{ width: '100%', padding: '10px', margin: '10px 0', background: '#202c33', border: 'none', color: 'white' }}
        />
        <input
          type="password"
          placeholder="Password"
          value={pass}
          onChange={(e) => setPass(e.target.value)}
          style={{ width: '100%', padding: '10px', margin: '10px 0', background: '#202c33', border: 'none', color: 'white' }}
        />
        <button
          onClick={handleSubmit}
          style={{ width: '100%', padding: '10px', background: '#00a884', border: 'none', color: 'white', cursor: 'pointer' }}
        >
          {isRegistering ? "Create Account" : "Enter Portal"}
        </button>
        <p
          onClick={() => setIsRegistering(!isRegistering)}
          style={{ cursor: 'pointer', color: '#8696a0', fontSize: '0.8em', marginTop: '15px' }}
        >
          {isRegistering ? "Already have an account? Sign in" : "Don't have an account? Register"}
        </p>
      </div>
    </div>
  );
}

export default Login;