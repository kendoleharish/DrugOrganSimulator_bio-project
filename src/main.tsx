import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { LandingPage } from './components/ui/LandingPage';
import './index.css';
import './fabrica.css';

const base = import.meta.env.BASE_URL;
const view = new URLSearchParams(window.location.search).get('view');
const missing = ![base, base + 'index.html'].includes(window.location.pathname) || (!!view && view !== 'workspace');
const workspace = !missing && view === 'workspace';
document.title = missing ? 'Page unavailable | InSilico' : workspace ? 'Simulation workspace | InSilico' : 'InSilico | Drug Organ Simulator';

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {workspace ? <App /> : <LandingPage missing={missing} />}
  </React.StrictMode>
);
