import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { ErrorBoundary } from './components/ErrorBoundary.jsx';
import './index.css';

// Tras un despliegue, una pestaña abierta puede pedir un chunk que ya no existe: se recarga UNA vez para traer los nuevos.
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  try {
    if (sessionStorage.getItem('wf_chunk_reload')) return;
    sessionStorage.setItem('wf_chunk_reload', '1');
  } catch {
    /* sin sessionStorage: se recarga igualmente */
  }
  window.location.reload();
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

// Avisa al vigilante del index.html de que la app arrancó.
window.__wfBooted = true;
// El guardián de recarga se libera pasado un rato estable: así nunca hay un bucle de recargas si el chunk falta de verdad.
setTimeout(() => {
  try {
    sessionStorage.removeItem('wf_chunk_reload');
  } catch {
    /* nada */
  }
}, 15000);
