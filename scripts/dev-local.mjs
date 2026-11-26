// Arranca Vite con una base SQLite local y aislada (wallet_flow_dev.db) para probar sin tocar Turso (datos reales).
// Uso: npm run dev:local   (puerto por defecto 5191; cambia con PORT=xxxx)
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = process.env.PORT || '5191';
const viteBin = path.join(root, 'node_modules', 'vite', 'bin', 'vite.js');

const child = spawn(process.execPath, [viteBin, '--port', port, '--strictPort', '--host'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    // dotenv no pisa variables ya definidas: esto fuerza la base local aunque .env apunte a Turso.
    TURSO_DATABASE_URL: 'file:wallet_flow_dev.db',
    TURSO_AUTH_TOKEN: '',
    TURSO_EMBEDDED_REPLICA: 'false',
  },
});
child.on('exit', (code) => process.exit(code ?? 0));
