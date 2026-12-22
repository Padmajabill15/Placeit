import { schema } from './schema.js';
import { validateField } from './validate.js';
import { apply, today } from './flow.js';
import { hashPassword, passwordProblem } from './portal.js';

// Public registration: visitors can add themselves and join a drive, but never read student data back.
const WINDOW_MS = 15 * 60 * 1000;
const PER_IP = 40; // a whole class may share one college IP
const PER_EMAIL = 5; // wrong email + date of birth guesses

// Kept in memory, so on Vercel each running instance counts separately.
const hits = new Map();
export function count(key, add = 1) {
  const now = Date.now();
  for (const [k, h] of hits) if (h.until <= now) hits.delete(k);
  const h = hits.get(key) || { n: 0, until: now + WINDOW_MS };
  h.n += add;
  if (add) hits.set(key, h);
  return h.n;
}
const limit = (req, res, next) => (count(`ip:${req.ip}`) > PER_IP
  ? res.status(429).json({ message: 'Too many registrations from this network – try again in 15 minutes' }) : next());

// Anyone can call these, so accept only plain text and numbers, never nested objects
export const plain = (v) => (['string', 'number'].includes(typeof v) ? String(v) : '');

const driveFields = [
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'dob', label: 'Date of Birth', type: 'date', required: true },
  { name: 'drive_id', label: 'Placement Drive', type: 'ref', required: true },
];

const studentFields = [...schema.student.fields.filter((f) => !f.adminOnly), { name: 'password', label: 'Create Password', type: 'password', required: true }];

export const isPublicWrite = (req) => req.method === 'POST' && ['/register/student', '/register/drive'].includes(req.path);

export function addRegistration(app, { read, getConn, save, dbError }) {
  // What the two forms need: departments and upcoming drives, nothing about students
  app.get('/api/register', async (req, res) => {
    try {
      const [departments] = await read('SELECT dept_id AS value, dept_name AS label FROM department ORDER BY dept_name');
      const [drives] = await read(`SELECT d.drive_id AS value, CONCAT(c.company_name, ' – ', d.job_role) AS label,
        d.package_lpa, d.drive_date, d.eligibility_cgpa FROM placement_drive d JOIN company c ON c.company_id = d.company_id
        WHERE COALESCE(d.apply_by, d.drive_date) >= ? ORDER BY d.drive_date`, [today()]);
      res.json({ studentFields, driveFields, departments, drives });
    } catch (e) { dbError(e, res); }
  });

  app.post('/api/register/student', limit, async (req, res) => {
    const { password } = req.body || {};
    const problem = passwordProblem(password);
    if (problem) return res.status(422).json({ message: problem, errors: { password: problem } });
    const hash = await hashPassword(password);
    req.key = 'student';
    req.t = schema.student;
    req.body = Object.fromEntries(schema.student.fields.map((f) => [f.name, plain(req.body?.[f.name])]));
    req.body.cgpa_status = 'Unverified';
    req.alsoSave = (c, id) => c.query('INSERT INTO student_account (student_id, password_hash) VALUES (?,?)', [id, hash]);
    return save(req, res, false);
  });

  app.post('/api/register/drive', limit, async (req, res) => {
    const errors = {}, d = {};
    for (const f of driveFields) {
      const [err, val] = validateField(f, plain(req.body?.[f.name]));
      if (err) errors[f.name] = err; else d[f.name] = val;
    }
    if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
    const guessKey = `email:${d.email}`;
    if (count(guessKey, 0) >= PER_EMAIL) return res.status(429).json({ message: 'Too many attempts – try again in 15 minutes' });

    let conn;
    try {
      conn = await getConn();
      const [[s]] = await conn.query('SELECT student_id, cgpa, dept_id FROM student WHERE email = ? AND dob = ?', [d.email, d.dob]);
      if (!s) {
        count(guessKey);
        return res.status(404).json({ message: 'No student matches this email and date of birth. Register as a student first.' });
      }
      await apply(conn, 'drive', d.drive_id, s);
      res.status(201).json({ message: 'You are registered for this drive' });
    } catch (e) {
      dbError(e, res);
    } finally { conn?.release(); }
  });
}
