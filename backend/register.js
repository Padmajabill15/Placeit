import { schema } from './schema.js';
import { validateField } from './validate.js';

// Public registration: visitors can add themselves and join a drive, but never read student data back.
const WINDOW_MS = 15 * 60 * 1000;
const PER_IP = 40; // a whole class may share one college IP
const PER_EMAIL = 5; // wrong email + date of birth guesses

// Kept in memory, so on Vercel each running instance counts separately.
const hits = new Map();
function count(key, add = 1) {
  const now = Date.now();
  for (const [k, h] of hits) if (h.until <= now) hits.delete(k);
  const h = hits.get(key) || { n: 0, until: now + WINDOW_MS };
  h.n += add;
  if (add) hits.set(key, h);
  return h.n;
}
const limit = (req, res, next) => (count(`ip:${req.ip}`) > PER_IP
  ? res.status(429).json({ message: 'Too many registrations from this network – try again in 15 minutes' }) : next());

const today = () => new Date().toISOString().slice(0, 10);
// Anyone can call these, so accept only plain text and numbers, never nested objects
const plain = (v) => (['string', 'number'].includes(typeof v) ? String(v) : '');

const driveFields = [
  { name: 'email', label: 'Email', type: 'email', required: true },
  { name: 'dob', label: 'Date of Birth', type: 'date', required: true },
  { name: 'drive_id', label: 'Placement Drive', type: 'ref', required: true },
];

export const isPublicWrite = (req) => req.method === 'POST' && ['/register/student', '/register/drive'].includes(req.path);

export function addRegistration(app, { read, getConn, save, dbError }) {
  // What the two forms need: departments and upcoming drives, nothing about students
  app.get('/api/register', async (req, res) => {
    try {
      const [departments] = await read('SELECT dept_id AS value, dept_name AS label FROM department ORDER BY dept_name');
      const [drives] = await read(`SELECT d.drive_id AS value, CONCAT(c.company_name, ' – ', d.job_role) AS label,
        d.package_lpa, d.drive_date, d.eligibility_cgpa FROM placement_drive d JOIN company c ON c.company_id = d.company_id
        WHERE d.drive_date >= ? ORDER BY d.drive_date`, [today()]);
      res.json({ studentFields: schema.student.fields, driveFields, departments, drives });
    } catch (e) { dbError(e, res); }
  });

  app.post('/api/register/student', limit, (req, res) => {
    req.key = 'student';
    req.t = schema.student;
    req.body = Object.fromEntries(schema.student.fields.map((f) => [f.name, plain(req.body?.[f.name])]));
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
      const [[drive]] = await conn.query('SELECT eligibility_cgpa FROM placement_drive WHERE drive_id = ? AND drive_date >= ?', [d.drive_id, today()]);
      if (!drive) return res.status(422).json({ message: 'This drive is no longer open' });
      if (Number(s.cgpa) < Number(drive.eligibility_cgpa)) return res.status(422).json({ message: `This drive needs a CGPA of ${drive.eligibility_cgpa} or more` });
      // The student's own department coordinator if there is one, otherwise the first coordinator
      const [[c]] = await conn.query('SELECT coordinator_id FROM coordinator ORDER BY dept_id = ? DESC, coordinator_id LIMIT 1', [s.dept_id]);
      if (!c) return res.status(503).json({ message: 'No coordinator is available yet – please contact the placement office' });
      await conn.query('INSERT INTO registers_for SET ?', [{ student_id: s.student_id, drive_id: d.drive_id, coordinator_id: c.coordinator_id, registration_date: today() }]);
      res.status(201).json({ message: 'You are registered for this drive' });
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'You are already registered for this drive' });
      dbError(e, res);
    } finally { conn?.release(); }
  });
}
