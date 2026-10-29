import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, cpSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import net from 'node:net';

const dataDir = process.env.SECUREEXAM_DATA_DIR || '/data';
mkdirSync(dataDir, { recursive: true });

const wranglerConfig = resolve('dist/server/wrangler.json');
if (!existsSync(wranglerConfig)) {
  console.error('[secureexam] dist/server/wrangler.json is missing. The image was not built correctly.');
  process.exit(1);
}
const migrationsDest = resolve('dist/server/migrations');
if (!existsSync(migrationsDest)) cpSync(resolve('drizzle'), migrationsDest, { recursive: true });
const cfg = JSON.parse(readFileSync(wranglerConfig, 'utf8'));
if (Array.isArray(cfg.d1_databases)) {
  cfg.d1_databases = cfg.d1_databases.map((db) => db.binding === 'DB' ? { ...db, migrations_dir: 'migrations' } : db);
}
writeFileSync(wranglerConfig, JSON.stringify(cfg, null, 2));

function run(command, args, extraEnv = {}) {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, { stdio: 'inherit', env: { ...process.env, CI: '1', ...extraEnv } });
    child.on('error', reject);
    child.on('exit', (code, signal) => code === 0 ? resolvePromise() : reject(new Error(`${command} exited ${code ?? signal}`)));
  });
}

const wrangler = resolve('node_modules/wrangler/bin/wrangler.js');
console.log('[secureexam] applying local D1 migrations to persistent storage');
await run(process.execPath, [wrangler, 'd1', 'migrations', 'apply', 'DB', '--local', '--persist-to', dataDir, '--config', wranglerConfig]);

const internalPort = Number(process.env.SECUREEXAM_UPSTREAM_PORT || 8787);
const worker = spawn(process.execPath, [
  wrangler, 'dev', '--config', wranglerConfig, '--local', '--persist-to', dataDir,
  '--ip', '127.0.0.1', '--port', String(internalPort), '--inspector-port', '0'
], { stdio: 'inherit', env: { ...process.env, WRANGLER_SEND_METRICS: 'false' } });
worker.on('exit', (code, signal) => {
  console.error(`[secureexam] worker exited (${code ?? signal})`);
  process.exit(code ?? 1);
});

function waitForPort(port, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolvePromise, reject) => {
    const attempt = () => {
      const socket = net.createConnection({ host: '127.0.0.1', port });
      socket.once('connect', () => { socket.destroy(); resolvePromise(); });
      socket.once('error', () => {
        socket.destroy();
        if (Date.now() - start > timeoutMs) reject(new Error('Worker did not start in time'));
        else setTimeout(attempt, 250);
      });
    };
    attempt();
  });
}

await waitForPort(internalPort);
console.log('[secureexam] worker ready; starting public login proxy');
await import('./blitz-proxy.mjs');

function stop(signal) {
  try { worker.kill(signal); } catch {}
  setTimeout(() => process.exit(0), 1000).unref();
}
process.on('SIGTERM', () => stop('SIGTERM'));
process.on('SIGINT', () => stop('SIGINT'));
