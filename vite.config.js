import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { app as sqliteApiApp } from './server/index.js';

function sqliteDatabasePlugin() {
  return {
    name: 'sqlite-database-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith('/api')) {
          return sqliteApiApp(req, res, next);
        }
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && req.url.startsWith('/api')) {
          return sqliteApiApp(req, res, next);
        }
        next();
      });
    },
  };
}

/**
 * La hoja de estilos compilada deja de bloquear el pintado: se descarga con prioridad alta (preload) y se
 * aplica al llegar. Mientras tanto se ve la precarga oscura del index.html; main.jsx espera el evento `wf-css`
 * antes de montar React, así la app nunca se pinta sin estilos y el usuario nunca ve una pantalla blanca.
 */
function nonBlockingCss() {
  return {
    name: 'wf-non-blocking-css',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        return html.replace(/<link rel="stylesheet"( crossorigin)? href="(\/assets\/[^"]+\.css)">/g, (_m, cors = '', href) => {
          const ready = "window.__wfCssDone=1;window.dispatchEvent(new Event('wf-css'))";
          return (
            `<link rel="preload" as="style"${cors} href="${href}" data-wf-css ` +
            `onload="this.onload=null;this.rel='stylesheet';${ready}" ` +
            `onerror="this.onerror=null;this.rel='stylesheet';${ready}">`
          );
        });
      },
    },
  };
}

export default defineConfig({
  plugins: [react(), sqliteDatabasePlugin(), nonBlockingCss()],
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'vendor-react': ['react', 'react-dom'],
        },
      },
    },
  },
});
