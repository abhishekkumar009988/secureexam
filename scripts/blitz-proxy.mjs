import http from 'node:http';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

const DATA_DIR = process.env.SECUREEXAM_DATA_DIR || '/data';
const CONFIG_PATH = `${DATA_DIR}/secureexam-admin.json`;
const COOKIE = '__secureexam_admin';
const upstreamHost = '127.0.0.1';
const upstreamPort = Number(process.env.SECUREEXAM_UPSTREAM_PORT || 8787);
const publicPort = Number(process.env.PORT || 8080);

function loadOrCreateConfig() {
  mkdirSync(DATA_DIR, { recursive: true });
  if (existsSync(CONFIG_PATH)) {
    const parsed = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
    if (parsed?.email && parsed?.password && parsed?.sessionSecret) return parsed;
  }
  const config = {
    email: process.env.SECUREEXAM_ADMIN_EMAIL || 'admin@secureexam.local',
    password: process.env.SECUREEXAM_ADMIN_PASSWORD || randomBytes(12).toString('base64url'),
    sessionSecret: process.env.SECUREEXAM_ADMIN_SESSION_SECRET || randomBytes(32).toString('base64url'),
    createdAt: new Date().toISOString(),
  };
  mkdirSync(dirname(CONFIG_PATH), { recursive: true });
  writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), { mode: 0o600 });
  return config;
}

const admin = loadOrCreateConfig();
console.log('[secureexam] Standalone admin login is enabled.');
console.log(`[secureexam] Admin email: ${admin.email}`);
console.log(`[secureexam] Initial admin password: ${admin.password}`);
console.log('[secureexam] Keep this password private. It is stored in the persistent /data volume.');

function b64url(input) {
  return Buffer.from(input).toString('base64url');
}
function sign(payload) {
  const body = b64url(JSON.stringify(payload));
  const sig = createHmac('sha256', admin.sessionSecret).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function verify(token) {
  if (!token || !token.includes('.')) return false;
  const [body, sig] = token.split('.', 2);
  const expected = createHmac('sha256', admin.sessionSecret).update(body).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    return payload?.email === admin.email && Number(payload?.exp || 0) > Date.now();
  } catch {
    return false;
  }
}
function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function safeReturn(value) {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/admin';
  try {
    const u = new URL(value, 'https://secureexam.local');
    if (u.origin !== 'https://secureexam.local') return '/admin';
    if (['/signin-with-chatgpt','/signout-with-chatgpt','/callback'].includes(u.pathname)) return '/admin';
    return `${u.pathname}${u.search}${u.hash}`;
  } catch { return '/admin'; }
}
function html(res, status, body, headers = {}) {
  res.writeHead(status, {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': 'private, no-store',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    ...headers,
  });
  res.end(body);
}
function loginPage(returnTo, error = '') {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>SecureExam Admin</title><style>body{font-family:system-ui;background:#f3f6fb;margin:0;display:grid;place-items:center;min-height:100vh;color:#14213d}.card{width:min(420px,calc(100vw - 40px));background:white;border:1px solid #dfe6f1;border-radius:16px;padding:28px;box-shadow:0 12px 40px #1d2a4415}h1{font-size:24px;margin:0 0 8px}p{color:#667085;font-size:14px}.err{color:#b42318;background:#fef3f2;padding:10px;border-radius:8px}label{display:block;font-size:13px;font-weight:600;margin:18px 0 7px}input{box-sizing:border-box;width:100%;padding:12px;border:1px solid #cfd7e6;border-radius:9px;font-size:16px}button{width:100%;margin-top:18px;padding:12px;border:0;border-radius:9px;background:#3157d5;color:white;font-weight:700;font-size:15px;cursor:pointer}.small{font-size:12px;margin-top:14px}</style></head><body><main class="card"><h1>SecureExam Admin</h1><p>Sign in to manage tests, students and results.</p>${error ? `<p class="err">${error}</p>` : ''}<form method="post" action="/signin-with-chatgpt?return_to=${encodeURIComponent(returnTo)}"><label>Email</label><input name="email" type="email" value="${admin.email.replaceAll('&','&amp;').replaceAll('"','&quot;')}" required autocomplete="username"><label>Password</label><input name="password" type="password" required autocomplete="current-password"><button type="submit">Sign in</button></form><p class="small">Standalone Blitz deployment login. Student exam links do not need this password.</p></main></body></html>`;
}
async function readBody(req, max = 16 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) throw new Error('Body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname === '/signin-with-chatgpt') {
      const returnTo = safeReturn(url.searchParams.get('return_to'));
      if (req.method === 'GET') return html(res, 200, loginPage(returnTo));
      if (req.method !== 'POST') { res.writeHead(405, { Allow: 'GET, POST' }); return res.end(); }
      const raw = await readBody(req);
      const form = new URLSearchParams(raw);
      const email = String(form.get('email') || '').trim().toLowerCase();
      const password = String(form.get('password') || '');
      const emailOk = email === admin.email.toLowerCase();
      const passA = Buffer.from(password);
      const passB = Buffer.from(admin.password);
      const passwordOk = passA.length === passB.length && timingSafeEqual(passA, passB);
      if (!emailOk || !passwordOk) return html(res, 401, loginPage(returnTo, 'Invalid email or password.'));
      const token = sign({ email: admin.email, exp: Date.now() + 12 * 60 * 60 * 1000 });
      res.writeHead(303, {
        location: returnTo,
        'cache-control': 'private, no-store',
        'set-cookie': `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=43200; HttpOnly; Secure; SameSite=Lax`,
      });
      return res.end();
    }
    if (url.pathname === '/signout-with-chatgpt') {
      const returnTo = safeReturn(url.searchParams.get('return_to') || '/');
      res.writeHead(303, {
        location: returnTo,
        'cache-control': 'private, no-store',
        'set-cookie': `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
      });
      return res.end();
    }

    const cookies = parseCookies(req.headers.cookie || '');
    const adminSession = verify(cookies[COOKIE]);
    const headers = { ...req.headers };
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase().startsWith('oai-authenticated-user-')) delete headers[key];
    }
    if (adminSession) {
      headers['oai-authenticated-user-id'] = 'blitz-admin';
      headers['oai-authenticated-user-email'] = admin.email;
      headers['oai-authenticated-user-full-name'] = encodeURIComponent('SecureExam Admin');
      headers['oai-authenticated-user-full-name-encoding'] = 'percent-encoded-utf-8';
    }
    headers.host = `${upstreamHost}:${upstreamPort}`;
    headers['x-forwarded-proto'] = 'https';
    headers['x-forwarded-host'] = req.headers.host || '';

    const upstream = http.request({
      hostname: upstreamHost,
      port: upstreamPort,
      method: req.method,
      path: req.url,
      headers,
    }, (up) => {
      const responseHeaders = { ...up.headers };
      delete responseHeaders['transfer-encoding'];
      res.writeHead(up.statusCode || 502, responseHeaders);
      up.pipe(res);
    });
    upstream.on('error', (error) => {
      console.error('[secureexam] upstream error', error);
      if (!res.headersSent) res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8', 'retry-after': '2' });
      res.end('SecureExam is starting. Please retry in a moment.');
    });
    req.pipe(upstream);
  } catch (error) {
    console.error('[secureexam] proxy error', error);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Internal server error');
  }
});

server.listen(publicPort, '0.0.0.0', () => {
  console.log(`[secureexam] public proxy listening on 0.0.0.0:${publicPort}`);
});
