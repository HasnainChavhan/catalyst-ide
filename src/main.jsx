import React from 'react';
import ReactDOM from 'react-dom/client';
import Workspace from './Workspace';
ReactDOM.createRoot(document.getElementById('root')).render(<React.StrictMode><Workspace/></React.StrictMode>);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js', {updateViaCache: 'none'})
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      const status = document.getElementById('offline-status')
      if (status) status.textContent = 'Offline editor ready'
    })
    .catch(() => console.info('Offline storage unavailable. Continue online.'))
}
