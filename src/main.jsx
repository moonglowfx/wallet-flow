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

const CSS_WAIT_LIMIT_MS = 8000;

/**
 * Orden de arranque: 1) la precarga oscura ya está pintada por el HTML, 2) se esperan los estilos de la app
 * (en producción llegan sin bloquear el pintado), 3) se monta React debajo de la precarga, que App.jsx
 * retira cuando la sesión y los datos están listos.
 */
function waitForStyles() {
  const link = document.querySelector('link[data-wf-css]');
  if (!link || window.__wfCssDone) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, CSS_WAIT_LIMIT_MS);
    window.addEventListener(
      'wf-css',
      () => {
        clearTimeout(timer);
        // Sin requestAnimationFrame: con la pestaña o la app en segundo plano no corre y React no montaría.
        // La capa de precarga (estilos en línea, pantalla completa) tapa cualquier fotograma intermedio.
        setTimeout(resolve, 0);
      },
      { once: true }
    );
  });
}

waitForStyles().then(() => {
  window.__wfPreloaderStatus?.('Verificando tu sesión…');
  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
  // Avisa al vigilante del index.html de que la app arrancó.
  window.__wfBooted = true;
});
// El guardián de recarga se libera pasado un rato estable: así nunca hay un bucle de recargas si el chunk falta de verdad.
setTimeout(() => {
  try {
    sessionStorage.removeItem('wf_chunk_reload');
  } catch {
    /* nada */
  }
}, 15000);
