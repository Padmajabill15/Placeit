import crypto from 'crypto';

// Admin login: ADMIN_EMAIL + ADMIN_PASSWORD environment variables.
// Visitors can only read the entities marked `public` in schema.js; everything else needs a signed session cookie.
const COOKIE = 'placeit_admin';
const HOURS = 8;
const MIN_LENGTH = 8;
const MAX_FAILS = 5;
const WINDOW_MS = 15 * 60 * 1000;

const email = (process.env.ADMIN_EMAIL || 'admin@gmail.com').trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || '';
const enabled = password.length >= MIN_LENGTH;
if (!enabled) console.log(`⚠️ ADMIN_PASSWORD is missing or shorter than ${MIN_LENGTH} characters – admin login is off`);

// The signing key comes from the email and password, so changing either also signs everyone out
const key = enabled ? crypto.scryptSync(`${email}:${password}`, 'placeit-session', 32) : null;
const sha = (s) => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const sign = (exp) => crypto.createHmac('sha256', key).update(exp).digest('base64url');

const cookieOptions = {
  httpOnly: true, sameSite: 'strict', path: '/api',
  secure: Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production',
};

export function isAdmin(req) {
  if (!enabled) return false;
  const raw = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  const [exp, sig] = (raw?.slice(COOKIE.length + 1) || '').split('.');
  return Boolean(exp && sig) && same(sig, sign(exp)) && Number(exp) > Date.now();
}

// Failed attempts per IP. Kept in memory, so on Vercel each running instance counts separately.
const fails = new Map();
function recentFails(ip) {
  const now = Date.now();
  for (const [k, f] of fails) if (f.until <= now) fails.delete(k);
  return fails.get(ip)?.n || 0;
}

export function addAuth(app, isPublic) {
  // Private data must never be kept by a browser or CDN cache
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  app.get('/api/session', (req, res) => res.json({ admin: isAdmin(req) }));

  app.post('/api/login', (req, res) => {
    if (!enabled) return res.status(503).json({ message: 'Admin login is not set up on this server' });
    if (recentFails(req.ip) >= MAX_FAILS) return res.status(429).json({ message: 'Too many attempts – try again in 15 minutes' });
    const { email: givenEmail, password: given } = req.body || {};
    const emailOk = typeof givenEmail === 'string' && same(givenEmail.trim().toLowerCase(), email);
    const passwordOk = typeof given === 'string' && same(given, password);
    if (!emailOk || !passwordOk) {
      fails.set(req.ip, { n: recentFails(req.ip) + 1, until: Date.now() + WINDOW_MS });
      return res.status(401).json({ message: 'Wrong email or password' });
    }
    fails.delete(req.ip);
    const exp = String(Date.now() + HOURS * 3600 * 1000);
    res.cookie(COOKIE, `${exp}.${sign(exp)}`, { ...cookieOptions, maxAge: HOURS * 3600 * 1000 });
    res.json({ admin: true, message: 'Logged in' });
  });

  app.post('/api/logout', (req, res) => {
    res.clearCookie(COOKIE, cookieOptions);
    res.json({ admin: false, message: 'Logged out' });
  });

  // Everything below needs the admin, except reading the public pages' data
  app.use('/api', (req, res, next) => {
    if (isAdmin(req) || (['GET', 'HEAD'].includes(req.method) && isPublic(req.path))) return next();
    res.status(401).json({ message: 'Please log in as admin' });
  });
}
