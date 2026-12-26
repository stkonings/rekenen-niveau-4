import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/style.css';

// On the web address the app also works offline, and the browser is asked not to clear the progress when space runs low.
if (import.meta.env.PROD && import.meta.env.MODE !== 'bestand') {
  navigator.serviceWorker?.register('./sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
}

createRoot(document.getElementById('app')!).render(<StrictMode><App /></StrictMode>);
