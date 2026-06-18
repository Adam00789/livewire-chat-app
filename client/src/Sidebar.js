import React from 'react';

function Sidebar({ userList, currentUser, setPrivateTarget, privateTarget }) {
  return (
    <div style={{ width: '250px', backgroundColor: '#f4f4f9', borderRight: '1px solid #ddd', padding: '20px' }}>
      <h3 style={{ borderBottom: '1px solid #ccc', paddingBottom: '10px' }}>
        Online Users ({userList.length})
      </h3>
      <ul style={{ listStyleType: 'none', padding: 0 }}>
        
        {/* Option to go back to the Public Room */}
        <li 
          onClick={() => setPrivateTarget(null)}
          style={{ 
            padding: '10px', 
            fontSize: '16px', 
            cursor: 'pointer',
            backgroundColor: privateTarget === null ? '#d1e7dd' : 'transparent',
            borderRadius: '5px',
            marginBottom: '10px',
            fontWeight: 'bold'
          }}
        >
          🌍 Public Chat Room
        </li>

        {/* List of active users */}
        {userList.map((user, index) => {
          // Don't show ourselves in the list of people we can DM
          if (user === currentUser) return null; 

          return (
            <li 
              key={index} 
              onClick={() => setPrivateTarget(user)}
              style={{ 
                padding: '10px', 
                fontSize: '16px', 
                cursor: 'pointer',
                backgroundColor: privateTarget === user ? '#e2d9f3' : 'transparent',
                borderRadius: '5px'
              }}
            >
              🟢 {user}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default Sidebar;