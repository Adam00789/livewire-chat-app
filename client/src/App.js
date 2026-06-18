import React, { useState } from 'react';
import Login from './Login';
import ChatRoom from './ChatRoom';

function App() {
  const [credentials, setCredentials] = useState(null); // { username, password }

  return (
    <div className="App">
      {!credentials ? (
        <Login onLogin={setCredentials} />
      ) : (
        <ChatRoom credentials={credentials} />
      )}
    </div>
  );
}

export default App;