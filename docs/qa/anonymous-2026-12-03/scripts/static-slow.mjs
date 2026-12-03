// Servidor estático de QA para la precarga: sirve `dist/` en localhost, retrasa las hojas .css
// (simula una red lenta) y responde 401 a /api/* para no tocar ninguna base. Solo localhost.
// Uso: node docs/qa/anonymous-2026-12-03/scripts/static-slow.mjs [puerto] [retrasoCssMs] [retrasoJsMs]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../dist');
const port = Number(process.argv[2] || 5199);
const cssDelay = Number(process.argv[3] || 3000);
const jsDelay = Number(process.argv[4] || 0);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };

http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname.startsWith('/api/')) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'No autenticado' }));
    }
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(root, 'index.html');
    const ext = path.extname(file);
    const delay = ext === '.css' ? cssDelay : ext === '.js' ? jsDelay : 0;
    // Con ?probe se inyecta un registrador que muestrea cada 100 ms qué hay en pantalla (solo QA).
    if (ext === '.html' && url.searchParams.has('probe')) {
      const probe = `<script>(function(){var t0=performance.now();window.__probe=[];var id=setInterval(function(){var p=document.getElementById('wf-preloader');var b=document.body;window.__probe.push({t:Math.round(performance.now()-t0),pre:p?getComputedStyle(p).opacity+'|'+getComputedStyle(p).backgroundColor:null,root:(document.getElementById('root')||{}).childElementCount,css:!!window.__wfCssDone,bodyBg:b?getComputedStyle(b).backgroundColor:null,status:(document.getElementById('wf-status')||{}).textContent});if(performance.now()-t0>9000)clearInterval(id);},100);})();</script>`;
      const html = fs.readFileSync(file, 'utf8').replace('<meta charset="UTF-8" />', '<meta charset="UTF-8" />' + probe);
      res.writeHead(200, { 'Content-Type': types[ext], 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    setTimeout(() => {
      res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    }, delay);
  })
  .listen(port, '127.0.0.1', () => console.log(`QA estático en http://localhost:${port} (css +${cssDelay} ms, js +${jsDelay} ms)`));
