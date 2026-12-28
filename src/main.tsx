import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/sora';
import '@fontsource-variable/jetbrains-mono';
import './index.css';
import App from './App';

// After a new release, a tab left open asks for page files that no longer exist. Reload once to get the new ones.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('qa_reloaded') ?? 0);
    if (Date.now() - last < 30_000) return; // already tried: do not loop
    sessionStorage.setItem('qa_reloaded', String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
