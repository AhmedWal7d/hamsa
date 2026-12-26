'use strict';

const crypto = require('crypto');
const express = require('express');
const store = require('./db');
const views = require('./views');

const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) {
  console.warn('[warn] SESSION_SECRET is not set; sessions reset on restart.');
}
const COOKIE = 'hs_sid';
const MAX_BODY = 1000;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.urlencoded({ extended: false, limit: '64kb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; " +
      "img-src 'self' data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
  );
  next();
});

/* ---------- helpers ---------- */

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

const hmac = (value) => crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');

function sessionToken(userId) {
  const value = String(userId);
  return value + '.' + hmac(value);
}

function readSession(req) {
  const raw = parseCookies(req.headers.cookie)[COOKIE];
  if (!raw) return null;
  const dot = raw.lastIndexOf('.');
  if (dot < 1) return null;
  const value = raw.slice(0, dot);
  const given = raw.slice(dot + 1);
  const expected = hmac(value);
  if (given.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return null;
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function setSession(res, req, userId) {
  const parts = [
    COOKIE + '=' + sessionToken(userId),
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=' + 60 * 60 * 24 * 30,
  ];
  if (req.secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSession(res) {
  res.setHeader('Set-Cookie', COOKIE + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return 'scrypt$16384$' + salt.toString('base64') + '$' + hash.toString('base64');
}

function verifyPassword(password, stored) {
  try {
    const [scheme, n, saltB64, hashB64] = String(stored).split('$');
    if (scheme !== 'scrypt') return false;
    const salt = Buffer.from(saltB64, 'base64');
    const expected = Buffer.from(hashB64, 'base64');
    const actual = crypto.scryptSync(password, salt, expected.length, { N: Number(n), r: 8, p: 1 });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Origin check on state-changing requests (belt to the SameSite=Lax braces).
app.use((req, res, next) => {
  if (req.method !== 'POST') return next();
  const origin = req.headers.origin;
  if (!origin) return next();
  try {
    if (new URL(origin).host !== req.headers.host) return res.status(403).send('bad origin');
  } catch {
    return res.status(403).send('bad origin');
  }
  next();
});

// In-memory sliding-window rate limiter.
const buckets = new Map();
function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (hits.length >= limit) {
    buckets.set(key, hits);
    return false;
  }
  hits.push(now);
  buckets.set(key, hits);
  return true;
}
setInterval(() => {
  const now = Date.now();
  for (const [key, hits] of buckets) {
    const live = hits.filter((t) => now - t < 60 * 60 * 1000);
    if (live.length) buckets.set(key, live);
    else buckets.delete(key);
  }
}, 10 * 60 * 1000).unref();

const clientIp = (req) => (req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');

function formatDate(ms) {
  const d = new Date(Number(ms));
  const pad = (n) => String(n).padStart(2, '0');
  return (
    d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()) + ' - ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  );
}

const baseUrl = (req) =>
  (process.env.PUBLIC_URL || req.protocol + '://' + req.headers.host || '').replace(/\/$/, '');

/* ---------- auth middleware ---------- */

app.use(
  wrap(async (req, res, next) => {
    req.user = null;
    const id = readSession(req);
    if (id) req.user = await store.findUserById(id);
    next();
  })
);

const requireUser = (req, res, next) => {
  if (!req.user) return res.redirect('/signin');
  next();
};

/* ---------- routes ---------- */

app.get('/', (req, res) => res.send(views.home(req.user)));

app.get('/healthz', (req, res) => res.json({ ok: true, driver: store.driver }));

app.get('/signup', (req, res) => {
  if (req.user) return res.redirect('/inbox');
  res.send(views.signup());
});

app.post(
  '/signup',
  wrap(async (req, res) => {
    if (!rateLimit('signup:' + clientIp(req), 6, 60 * 60 * 1000)) {
      return res.status(429).send(views.signup({ error: 'محاولات كتير من نفس الجهاز. جرّب بعد شوية.' }));
    }
    const raw = String(req.body.username || '').trim().toLowerCase().replace(/^@/, '');
    const password = String(req.body.password || '');
    if (!/^[a-z0-9_]{3,20}$/.test(raw)) {
      return res.status(400).send(
        views.signup({ error: 'اسم المستخدم لازم حروف إنجليزي صغيرة أو أرقام أو _ ، من ٣ لـ ٢٠ حرف.', username: raw })
      );
    }
    if (password.length < 6 || password.length > 200) {
      return res.status(400).send(views.signup({ error: 'كلمة السر لازم ٦ حروف على الأقل.', username: raw }));
    }
    if (await store.findUserByUsername(raw)) {
      return res.status(409).send(views.signup({ error: 'الاسم ده محجوز. جرّب اسم تاني.', username: raw }));
    }
    const id = await store.createUser(raw, hashPassword(password));
    setSession(res, req, id);
    res.redirect('/me');
  })
);

app.get('/signin', (req, res) => {
  if (req.user) return res.redirect('/inbox');
  res.send(views.signin());
});

app.post(
  '/signin',
  wrap(async (req, res) => {
    if (!rateLimit('signin:' + clientIp(req), 12, 15 * 60 * 1000)) {
      return res.status(429).send(views.signin({ error: 'محاولات دخول كتير. استنى ربع ساعة وجرّب تاني.' }));
    }
    const username = String(req.body.username || '').trim().toLowerCase().replace(/^@/, '');
    const password = String(req.body.password || '');
    const user = username ? await store.findUserByUsername(username) : null;
    if (!user || !verifyPassword(password, user.passHash)) {
      return res.status(401).send(views.signin({ error: 'الاسم أو كلمة السر غلط.' }));
    }
    setSession(res, req, user.id);
    res.redirect('/inbox');
  })
);

app.post('/signout', (req, res) => {
  clearSession(res);
  res.redirect('/');
});

app.get(
  '/me',
  requireUser,
  wrap(async (req, res) => {
    const count = await store.countMessages(req.user.id);
    res.send(
      views.profile({ user: req.user, link: baseUrl(req) + '/u/' + req.user.username, count })
    );
  })
);

app.get(
  '/inbox',
  requireUser,
  wrap(async (req, res) => {
    const messages = (await store.listMessages(req.user.id)).map((m) => ({
      id: m.id,
      body: m.body,
      when: formatDate(m.createdAt),
    }));
    res.send(views.inbox({ user: req.user, messages }));
  })
);

app.post(
  '/inbox/:id/delete',
  requireUser,
  wrap(async (req, res) => {
    const id = Number(req.params.id);
    if (Number.isSafeInteger(id) && id > 0) await store.removeMessage(id, req.user.id);
    res.redirect('/inbox');
  })
);

app.get(
  '/u/:username',
  wrap(async (req, res, next) => {
    const username = String(req.params.username || '').toLowerCase();
    const owner = await store.findUserByUsername(username);
    if (!owner) {
      return res
        .status(404)
        .send(views.errorPage({ title: 'الصفحة مش موجودة', message: 'مفيش حد بالاسم ده.', user: req.user }));
    }
    res.send(views.sendPage({ to: owner.username, sent: req.query.sent === '1' }));
  })
);

app.post(
  '/u/:username/send',
  wrap(async (req, res) => {
    const username = String(req.params.username || '').toLowerCase();
    const owner = await store.findUserByUsername(username);
    if (!owner) {
      return res
        .status(404)
        .send(views.errorPage({ title: 'الصفحة مش موجودة', message: 'مفيش حد بالاسم ده.', user: req.user }));
    }
    const body = String(req.body.body || '').trim();
    const ip = clientIp(req);
    if (!rateLimit('send-ip:' + ip, 20, 60 * 60 * 1000) || !rateLimit('send:' + ip + ':' + owner.id, 5, 10 * 60 * 1000)) {
      return res
        .status(429)
        .send(views.sendPage({ to: owner.username, error: 'بعته كتير في وقت قصير. استنى شوية وجرّب تاني.', value: body }));
    }
    if (!body) {
      return res.status(400).send(views.sendPage({ to: owner.username, error: 'الرسالة فاضية.', value: '' }));
    }
    if (body.length > MAX_BODY) {
      return res.status(400).send(
        views.sendPage({ to: owner.username, error: 'الرسالة أطول من ' + MAX_BODY + ' حرف.', value: body.slice(0, MAX_BODY) })
      );
    }
    await store.addMessage(owner.id, body);
    res.redirect('/u/' + encodeURIComponent(owner.username) + '?sent=1');
  })
);

app.use((req, res) => {
  res.status(404).send(views.errorPage({ title: 'مش موجودة', message: 'الصفحة اللي بتدور عليها مش موجودة.', user: req.user }));
});

app.use((err, req, res, next) => {
  // Never log message contents or form bodies.
  console.error('[error]', err && err.message);
  res.status(500).send(views.errorPage({ title: 'حصلت مشكلة', message: 'جرّب تاني بعد شوية.', user: null }));
});

/* ---------- startup ---------- */

let ready = null;
function initDb() {
  if (!ready) {
    ready = store.init().catch((err) => {
      ready = null;
      throw err;
    });
  }
  return ready;
}

// Serverless platforms (Vercel) import the app instead of starting a listener.
app.use((req, res, next) => {
  initDb().then(() => next(), next);
});

if (require.main === module) {
  initDb()
    .then(() => {
      app.listen(PORT, () => {
        console.log('همسة شغالة على المنفذ ' + PORT + ' (db: ' + store.driver + ')');
      });
    })
    .catch((err) => {
      console.error('failed to start:', err && err.message);
      process.exit(1);
    });
}

module.exports = app;
