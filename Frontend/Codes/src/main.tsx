import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import './index.css';
import { registerSmartQServiceWorker } from '@/services/pushNotifications';

// Register the service worker early so browser push notifications can arrive
// even when the citizen has navigated away from the ticket page.
void registerSmartQServiceWorker();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
);
