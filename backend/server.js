import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { schema } from './schema.js';
import { validate } from './validate.js';
import { addAuth, isAdmin } from './auth.js';
import { addPortal } from './portal.js';
import { afterSave, interviewRule, today } from './flow.js';
import { migrate } from './migrate.js';
import { addRegistration, isPublicWrite } from './register.js';

const sslCfg = process.env.DB_SSL === 'true'
  ? { rejectUnauthorized: true, ...(process.env.DB_CA ? { ca: process.env.DB_CA.replace(/\\n/g, '\n') } : {}) }
  : undefined;
const DB = process.env.DB_NAME || 'internship_placement_db';

// Hosted MySQL closes idle connections, and Vercel freezes the app between visits, so a pooled
// connection can already be dead when it is next used. These errors are safe to retry for reads.
const LOST = ['PROTOCOL_CONNECTION_LOST', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN'];
const isLost = (e) => LOST.includes(e.code) || /closed state/i.test(e.message);
async function retry(fn, tries = 3) {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= tries || !isLost(e)) throw e; }
    await new Promise((r) => setTimeout(r, 150 * i));
  }
}

// Auto-setup: creates the database, tables and sample data on first run if they are missing
let ready;
function ensureDb() {
  ready ??= (async () => {
    const c = await retry(() => mysql.createConnection({
      host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || 'root123', port: Number(process.env.DB_PORT || 3306),
      ssl: sslCfg, multipleStatements: true, connectTimeout: 5000,
    }));
    try {
      await c.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\``);
      await c.query(`USE \`${DB}\``);
      await migrate(c, async () => {
        const [t] = await c.query("SHOW TABLES LIKE 'department'");
        if (!t.length) {
          const dir = path.dirname(fileURLToPath(import.meta.url));
          const sql = fs.readFileSync(path.join(dir, '../database/database.sql'), 'utf8')
            .replace(/^(DROP DATABASE|CREATE DATABASE|USE)\b.*$/gim, '');
          await c.query(sql);
          console.log('✅ Database tables created');
        }
      });
    } finally { await c.end(); }
  })().catch((e) => { ready = null; throw e; });
  return ready;
}

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'root123',
  port: Number(process.env.DB_PORT || 3306),
  database: process.env.DB_NAME || 'internship_placement_db',
  ssl: sslCfg,
  dateStrings: true,
  // Each Vercel instance has its own pool, so keep it small: free MySQL plans allow few connections
  connectionLimit: process.env.VERCEL ? 3 : 10,
  maxIdle: 1,
  idleTimeout: 30000,
  enableKeepAlive: true,
  connectTimeout: 5000,
});
const read = (sql, params) => retry(() => pool.query(sql, params));
// For writes: check the connection first instead of repeating the write
const getConn = () => retry(async () => {
  const c = await pool.getConnection();
  try { await c.ping(); return c; } catch (e) { c.destroy(); throw e; }
});

const app = express();
if (process.env.VERCEL) app.set('trust proxy', 1); // real visitor IP for the login limit
app.use(cors());
app.use(express.json());
// Must stay above the data routes
// /portal routes do their own check: each one needs the student's own login
addAuth(app, (req) => isPublicWrite(req) || req.path.startsWith('/portal/') || (['GET', 'HEAD'].includes(req.method)
  && (['/meta', '/register'].includes(req.path) || Object.keys(schema).some((k) => schema[k].public && req.path === `/${k}`))));
app.use('/api', async (req, res, next) => { try { await ensureDb(); next(); } catch (e) { dbError(e, res); } });

// ---------- helpers ----------
const label = (t, alias) => t.labelSql.replace(/\$/g, alias);
const pkWhere = (t, id) => {
  const vals = String(id).split('_');
  if (vals.length !== t.pk.length) throw Object.assign(new Error('Bad id'), { status: 400 });
  return [t.pk.map((k) => `${k}=?`).join(' AND '), vals];
};
function buildSelect(key) {
  const t = schema[key], sel = ['t.*'], joins = [];
  t.fields.filter((f) => f.type === 'ref').forEach((f, i) => {
    const r = schema[f.ref], a = `r${i}`;
    joins.push(`LEFT JOIN ${f.ref} ${a} ON ${a}.${r.pk[0]} = t.${f.name}`);
    sel.push(`${label(r, a)} AS ${f.name}_label`);
  });
  if (t.extraSelect) sel.push(...t.extraSelect);
  return `SELECT ${sel.join(', ')} FROM ${key} t ${joins.join(' ')} ORDER BY ${t.pk.map((k) => 't.' + k).join(',')} DESC`;
}
function dbError(e, res) {
  const map = {
    ER_DUP_ENTRY: [409, 'Duplicate entry – this record (or email/name) already exists'],
    ER_NO_REFERENCED_ROW_2: [400, 'A selected related record does not exist'],
    ER_ROW_IS_REFERENCED_2: [409, 'Cannot delete – other records depend on this one'],
    ER_CHECK_CONSTRAINT_VIOLATED: [400, 'A value violates a database rule'],
    ENOTFOUND: [503, 'Database server not found – it may be paused, or DB_HOST is wrong'],
    EAI_AGAIN: [503, 'Database server not found – it may be paused, or DB_HOST is wrong'],
    ETIMEDOUT: [503, 'The database took too long to answer – please try again'],
    ECONNRESET: [503, 'Lost the database connection – please try again'],
    PROTOCOL_CONNECTION_LOST: [503, 'Lost the database connection – please try again'],
    ER_CON_COUNT_ERROR: [503, 'The database is busy – please try again in a moment'],
    ECONNREFUSED: [503, 'Cannot connect to MySQL – is the server running?'],
    ER_ACCESS_DENIED_ERROR: [503, 'MySQL login failed – check DB_USER / DB_PASSWORD in .env'],
    ER_BAD_DB_ERROR: [503, 'Database not found – run database/database.sql in MySQL Workbench'],
  };
  if (e.status && !e.code) return res.status(e.status).json({ message: e.message });
  const m = map[e.code] || (e.status && [e.status, e.message]);
  if (m && m[0] === 503) console.error('Database problem:', e.code, e.message);
  if (m) return res.status(m[0]).json({ message: m[1] });
  console.error(e);
  res.status(500).json({ message: 'Something went wrong on the server – please try again' });
}

// ---------- business rules (beyond field validation) ----------
const rules = {
  interview: interviewRule,
  async internship_application(d, c) {
    const [[i]] = await c.query('SELECT deadline FROM internship WHERE internship_id=?', [d.internship_id]);
    if (i && d.application_date > i.deadline) return `Application date is after the internship deadline (${i.deadline})`;
  },
  async registers_for(d, c) {
    const [[r]] = await c.query('SELECT s.cgpa, p.eligibility_cgpa FROM student s, placement_drive p WHERE s.student_id=? AND p.drive_id=?', [d.student_id, d.drive_id]);
    if (r && Number(r.cgpa) < Number(r.eligibility_cgpa)) return `Student CGPA ${r.cgpa} is below the drive eligibility of ${r.eligibility_cgpa}`;
  },
  async placement_offer(d, c) {
    const [[r]] = await c.query('SELECT 1 ok FROM registers_for WHERE student_id=? AND drive_id=?', [d.student_id, d.drive_id]);
    if (!r) return 'Student must be registered for this drive before receiving an offer';
  },
};

const ent = (req, res, next) => {
  const t = schema[req.params.entity];
  if (!t) return res.status(404).json({ message: 'Unknown entity' });
  req.t = t; req.key = req.params.entity; next();
};

// ---------- routes ----------
addRegistration(app, { read, getConn, save, dbError });
addPortal(app, { read, getConn, dbError });

// Visitors only get the definitions of the public entities, so the menu shows just those
app.get('/api/meta', (req, res) =>
  res.json(Object.entries(schema).filter(([, t]) => t.public || isAdmin(req)).map(([key, t]) => ({ key, title: t.title, icon: t.icon, public: Boolean(t.public), pk: t.pk,
    fields: t.fields.filter((f) => !f.private || isAdmin(req)), extraCols: t.extraCols || [] }))));

app.get('/api/stats', async (req, res) => {
  try {
    const counts = {};
    const [[n]] = await read(`SELECT ${Object.keys(schema).map((k) => `(SELECT COUNT(*) FROM ${k}) AS ${k}`).join(', ')}`);
    Object.assign(counts, n);
    const [[todo]] = await read(`SELECT
      (SELECT COUNT(*) FROM internship_application WHERE status='Pending') + (SELECT COUNT(*) FROM registers_for WHERE status='Registered') AS review,
      (SELECT COUNT(*) FROM interview WHERE result='Scheduled' AND interview_date >= ?) AS interviews,
      (SELECT COUNT(*) FROM interview WHERE result='Scheduled' AND interview_date < ?) AS results,
      (SELECT COUNT(*) FROM student WHERE cgpa_status='Unverified') AS cgpa`, [today(), today()]);
    const [appStatus] = await read('SELECT status label, COUNT(*) n FROM internship_application GROUP BY status');
    const [offerStatus] = await read('SELECT offer_status label, COUNT(*) n FROM placement_offer GROUP BY offer_status');
    const [[pkg]] = await read('SELECT ROUND(MAX(offered_package),2) maxPkg, ROUND(AVG(offered_package),2) avgPkg FROM placement_offer');
    const [topCompanies] = await read(`SELECT c.company_name label, COUNT(DISTINCT i.internship_id)+COUNT(DISTINCT d.drive_id) n
      FROM company c LEFT JOIN internship i ON i.company_id=c.company_id LEFT JOIN placement_drive d ON d.company_id=c.company_id
      GROUP BY c.company_id ORDER BY n DESC LIMIT 5`);
    res.json({ counts, todo, appStatus, offerStatus, pkg, topCompanies });
  } catch (e) { dbError(e, res); }
});

app.get('/api/:entity/options', ent, async (req, res) => {
  try {
    const [rows] = await read(`SELECT t.${req.t.pk[0]} AS value, ${label(req.t, 't')} AS label FROM ${req.key} t ORDER BY label`);
    res.json(rows);
  } catch (e) { dbError(e, res); }
});

app.get('/api/:entity', ent, async (req, res) => {
  try { const [rows] = await read(buildSelect(req.key));
    if (!isAdmin(req)) {
      for (const f of req.t.fields.filter((x) => x.private)) for (const r of rows) { delete r[f.name]; delete r[`${f.name}_label`]; }
    }
    res.json(rows);
  }
  catch (e) { dbError(e, res); }
});

async function save(req, res, isUpdate) {
  const { t, key } = req;
  const { errors, data } = validate(t, req.body);
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
  let conn;
  try {
    conn = await getConn();
    const ruleMsg = rules[key] && (await rules[key](data, conn));
    if (ruleMsg) return res.status(422).json({ message: ruleMsg });

    const phoneField = t.fields.find((f) => f.type === 'phones');
    let phones = null;
    if (phoneField) { phones = data[phoneField.name]; delete data[phoneField.name]; }

    await conn.beginTransaction();
    let id, before = null;
    if (isUpdate) {
      const [where, vals] = pkWhere(t, req.params.id);
      [[before = null]] = await conn.query(`SELECT * FROM ${key} WHERE ${where} FOR UPDATE`, vals);
      const [r] = await conn.query(`UPDATE ${key} SET ? WHERE ${where}`, [data, ...vals]);
      if (!r.affectedRows) { await conn.rollback(); return res.status(404).json({ message: 'Record not found' }); }
      id = vals[0];
      if (phones) await conn.query('DELETE FROM student_phone WHERE student_id=?', [id]);
    } else {
      if (t.autoKeys?.includes('record_no')) {
        const [[r]] = await conn.query('SELECT COALESCE(MAX(record_no),0)+1 n FROM internship_record WHERE internship_id=?', [data.internship_id]);
        data.record_no = r.n;
      }
      const [r] = await conn.query(`INSERT INTO ${key} SET ?`, [data]);
      id = r.insertId;
    }
    if (phones) for (const p of phones) await conn.query('INSERT INTO student_phone (student_id, phone) VALUES (?,?)', [id, p]);
    if (req.alsoSave) await req.alsoSave(conn, id);
    await afterSave(conn, key, id, data, before);
    await conn.commit();
    res.status(isUpdate ? 200 : 201).json({ message: isUpdate ? 'Updated successfully' : 'Created successfully', id });
  } catch (e) {
    if (conn) await conn.rollback().catch(() => {});
    dbError(e, res);
  } finally { conn?.release(); }
}
app.post('/api/:entity', ent, (req, res) => save(req, res, false));
app.put('/api/:entity/:id', ent, (req, res) => save(req, res, true));

app.delete('/api/:entity/:id', ent, async (req, res) => {
  let conn;
  try {
    const [where, vals] = pkWhere(req.t, req.params.id);
    conn = await getConn();
    const [r] = await conn.query(`DELETE FROM ${req.key} WHERE ${where}`, vals);
    if (!r.affectedRows) return res.status(404).json({ message: 'Record not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (e) { dbError(e, res); } finally { conn?.release(); }
});

export default app;

const PORT = process.env.PORT || 5000;
if (!process.env.VERCEL) app.listen(PORT, async () => {
  console.log(`✅ API running at http://localhost:${PORT}`);
  try { await pool.query('SELECT 1'); console.log('✅ Connected to MySQL'); }
  catch (e) { console.log('❌ MySQL connection failed:', e.message); }
});
