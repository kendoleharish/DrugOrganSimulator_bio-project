import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LandingPage } from './components/ui/LandingPage';
import './index.css';
import './fabrica.css';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {new URLSearchParams(window.location.search).get('view') === 'workspace' ? <App /> : <LandingPage />}
  </React.StrictMode>
);
