// Srinivas Borewells — backend server.
// Zero external dependencies: built on node:http so `node server.js` just works
// anywhere with no `npm install` step.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('./api/db');
const auth = require('./api/auth');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'borewell2026';

// ---------- bootstrap ----------

db.ensureStore();
if (!db.findUserByUsername(ADMIN_USERNAME)) {
  db.addUser({ username: ADMIN_USERNAME, passwordHash: auth.hashPassword(ADMIN_PASSWORD) });
  console.log(`[setup] Admin account created → username: "${ADMIN_USERNAME}"  password: "${ADMIN_PASSWORD}"`);
  console.log('[setup] Change these via ADMIN_USERNAME / ADMIN_PASSWORD env vars before deploying.');
}

// ---------- helpers ----------

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function sendJSON(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 1e6) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch {
        resolve({});
      }
    });
    req.on('error', reject);
  });
}

function getSessionUser(req) {
  const cookies = auth.parseCookies(req);
  const token = cookies.session;
  const data = auth.verify(token);
  return data ? data.username : null;
}

function requireAuth(req, res) {
  const username = getSessionUser(req);
  if (!username) {
    sendJSON(res, 401, { error: 'Not authenticated' });
    return null;
  }
  return username;
}

// very small rate limiter for the public submit endpoint, keyed by IP
const submitHits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const windowMs = 60 * 1000;
  const max = 8;
  const hits = (submitHits.get(ip) || []).filter((t) => now - t < windowMs);
  hits.push(now);
  submitHits.set(ip, hits);
  return hits.length > max;
}

function isValidPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 13;
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// ---------- API routes ----------

async function handleApi(req, res, pathname) {
  // POST /api/leads — public lead capture (quote requests / contact form)
  if (pathname === '/api/leads' && req.method === 'POST') {
    const ip = req.socket.remoteAddress || 'unknown';
    if (rateLimited(ip)) {
      return sendJSON(res, 429, { error: 'Too many requests. Please try again in a minute.' });
    }
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const location = String(body.location || '').trim();
    const service = String(body.service || '').trim();
    const message = String(body.message || '').trim();

    const errors = {};
    if (!name || name.length < 2) errors.name = 'Enter your full name.';
    if (!isValidPhone(phone)) errors.phone = 'Enter a valid 10-digit phone number.';
    if (!location) errors.location = 'Enter your site location or village/town.';
    if (!service) errors.service = 'Select a service.';
    if (Object.keys(errors).length) return sendJSON(res, 400, { error: 'Validation failed', fields: errors });

    const lead = db.addLead({
      name: escapeHtml(name),
      phone: phone.replace(/\D/g, ''),
      location: escapeHtml(location),
      service: escapeHtml(service),
      message: escapeHtml(message).slice(0, 1000),
      source: 'website',
      ip,
    });

    // Email/SMS notification stub — wire up a provider (SMTP, Twilio, etc.) here.
    console.log(`[notify] New lead ${lead.id}: ${lead.name} (${lead.phone}) wants "${lead.service}" at ${lead.location}`);

    return sendJSON(res, 201, { ok: true, id: lead.id, message: "Thanks! We've received your request and will call you shortly." });
  }

  // POST /api/admin/login
  if (pathname === '/api/admin/login' && req.method === 'POST') {
    const body = await readBody(req);
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    const user = db.findUserByUsername(username);
    if (!user || !auth.verifyPassword(password, user.passwordHash)) {
      return sendJSON(res, 401, { error: 'Invalid username or password.' });
    }
    const token = auth.createSessionToken(username);
    res.setHeader('Set-Cookie', `session=${encodeURIComponent(token)}; HttpOnly; Path=/; Max-Age=43200; SameSite=Lax`);
    return sendJSON(res, 200, { ok: true, username });
  }

  // POST /api/admin/logout
  if (pathname === '/api/admin/logout' && req.method === 'POST') {
    res.setHeader('Set-Cookie', 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
    return sendJSON(res, 200, { ok: true });
  }

  // GET /api/admin/me
  if (pathname === '/api/admin/me' && req.method === 'GET') {
    const username = getSessionUser(req);
    return sendJSON(res, 200, { authenticated: !!username, username: username || null });
  }

  // GET /api/admin/leads — protected
  if (pathname === '/api/admin/leads' && req.method === 'GET') {
    if (!requireAuth(req, res)) return;
    return sendJSON(res, 200, { leads: db.listLeads() });
  }

  // PATCH /api/admin/leads/:id — protected, update status
  if (pathname.startsWith('/api/admin/leads/') && req.method === 'PATCH') {
    if (!requireAuth(req, res)) return;
    const id = pathname.split('/').pop();
    const body = await readBody(req);
    const allowed = ['new', 'contacted', 'quoted', 'scheduled', 'completed', 'lost'];
    if (!allowed.includes(body.status)) return sendJSON(res, 400, { error: 'Invalid status.' });
    const updated = db.updateLeadStatus(id, body.status);
    if (!updated) return sendJSON(res, 404, { error: 'Lead not found.' });
    return sendJSON(res, 200, { ok: true, lead: updated });
  }

  // DELETE /api/admin/leads/:id — protected
  if (pathname.startsWith('/api/admin/leads/') && req.method === 'DELETE') {
    if (!requireAuth(req, res)) return;
    const id = pathname.split('/').pop();
    const ok = db.deleteLead(id);
    if (!ok) return sendJSON(res, 404, { error: 'Lead not found.' });
    return sendJSON(res, 200, { ok: true });
  }

  sendJSON(res, 404, { error: 'Not found' });
}

// ---------- static file serving ----------

function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? '/index.html' : pathname;
  if (filePath === '/admin') filePath = '/admin.html';
  filePath = path.join(PUBLIC_DIR, filePath);

  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      fs.readFile(path.join(PUBLIC_DIR, '404.html'), (err2, data2) => {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(err2 ? 'Not found' : data2);
      });
      return;
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- server ----------

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);

  if (pathname.startsWith('/api/')) {
    try {
      await handleApi(req, res, pathname);
    } catch (err) {
      console.error(err);
      sendJSON(res, 500, { error: 'Server error' });
    }
    return;
  }

  serveStatic(req, res, pathname);
});

server.listen(PORT, () => {
  console.log(`Srinivas Borewells server running → http://localhost:${PORT}`);
  console.log(`Admin dashboard → http://localhost:${PORT}/admin`);
});
