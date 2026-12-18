import express from 'express';
import cors from 'cors';
import 'dotenv/config';
import mysql from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { schema } from './schema.js';
import { validate } from './validate.js';

const sslCfg = process.env.DB_SSL === 'true'
  ? { rejectUnauthorized: true, ...(process.env.DB_CA ? { ca: process.env.DB_CA.replace(/\\n/g, '\n') } : {}) }
  : undefined;
const DB = process.env.DB_NAME || 'internship_placement_db';

// Auto-setup: creates the database, tables and sample data on first run if they are missing
let ready;
function ensureDb() {
  ready ??= (async () => {
    const c = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost', user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || 'root123', port: Number(process.env.DB_PORT || 3306),
      ssl: sslCfg, multipleStatements: true,
    });
    try {
      await c.query(`CREATE DATABASE IF NOT EXISTS \`${DB}\``);
      await c.query(`USE \`${DB}\``);
      const [t] = await c.query("SHOW TABLES LIKE 'department'");
      if (!t.length) {
        const dir = path.dirname(fileURLToPath(import.meta.url));
        const sql = fs.readFileSync(path.join(dir, '../database/database.sql'), 'utf8')
          .replace(/^(DROP DATABASE|CREATE DATABASE|USE)\b.*$/gim, '');
        await c.query(sql);
        console.log('✅ Database tables created');
      }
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
  connectionLimit: 10,
});

const app = express();
app.use(cors());
app.use(express.json());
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
    ECONNREFUSED: [503, 'Cannot connect to MySQL – is the server running?'],
    ER_ACCESS_DENIED_ERROR: [503, 'MySQL login failed – check DB_USER / DB_PASSWORD in .env'],
    ER_BAD_DB_ERROR: [503, 'Database not found – run database/database.sql in MySQL Workbench'],
  };
  const m = map[e.code] || (e.status && [e.status, e.message]);
  if (m) return res.status(m[0]).json({ message: m[1] });
  console.error(e);
  res.status(500).json({ message: 'Server error: ' + e.message });
}

// ---------- business rules (beyond field validation) ----------
const rules = {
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
app.get('/api/meta', (req, res) =>
  res.json(Object.entries(schema).map(([key, t]) => ({ key, title: t.title, icon: t.icon, pk: t.pk, fields: t.fields, extraCols: t.extraCols || [] }))));

app.get('/api/stats', async (req, res) => {
  try {
    const counts = {};
    for (const key of Object.keys(schema)) {
      const [[r]] = await pool.query(`SELECT COUNT(*) n FROM ${key}`);
      counts[key] = r.n;
    }
    const [appStatus] = await pool.query('SELECT status label, COUNT(*) n FROM internship_application GROUP BY status');
    const [offerStatus] = await pool.query('SELECT offer_status label, COUNT(*) n FROM placement_offer GROUP BY offer_status');
    const [[pkg]] = await pool.query('SELECT ROUND(MAX(offered_package),2) maxPkg, ROUND(AVG(offered_package),2) avgPkg FROM placement_offer');
    const [topCompanies] = await pool.query(`SELECT c.company_name label, COUNT(DISTINCT i.internship_id)+COUNT(DISTINCT d.drive_id) n
      FROM company c LEFT JOIN internship i ON i.company_id=c.company_id LEFT JOIN placement_drive d ON d.company_id=c.company_id
      GROUP BY c.company_id ORDER BY n DESC LIMIT 5`);
    res.json({ counts, appStatus, offerStatus, pkg, topCompanies });
  } catch (e) { dbError(e, res); }
});

app.get('/api/:entity/options', ent, async (req, res) => {
  try {
    const [rows] = await pool.query(`SELECT t.${req.t.pk[0]} AS value, ${label(req.t, 't')} AS label FROM ${req.key} t ORDER BY label`);
    res.json(rows);
  } catch (e) { dbError(e, res); }
});

app.get('/api/:entity', ent, async (req, res) => {
  try { const [rows] = await pool.query(buildSelect(req.key)); res.json(rows); }
  catch (e) { dbError(e, res); }
});

async function save(req, res, isUpdate) {
  const { t, key } = req;
  const { errors, data } = validate(t, req.body);
  if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
  let conn;
  try {
    conn = await pool.getConnection();
    const ruleMsg = rules[key] && (await rules[key](data, conn));
    if (ruleMsg) return res.status(422).json({ message: ruleMsg });

    const phoneField = t.fields.find((f) => f.type === 'phones');
    let phones = null;
    if (phoneField) { phones = data[phoneField.name]; delete data[phoneField.name]; }

    await conn.beginTransaction();
    let id;
    if (isUpdate) {
      const [where, vals] = pkWhere(t, req.params.id);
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
  try {
    const [where, vals] = pkWhere(req.t, req.params.id);
    const [r] = await pool.query(`DELETE FROM ${req.key} WHERE ${where}`, vals);
    if (!r.affectedRows) return res.status(404).json({ message: 'Record not found' });
    res.json({ message: 'Deleted successfully' });
  } catch (e) { dbError(e, res); }
});

export default app;

const PORT = process.env.PORT || 5000;
if (!process.env.VERCEL) app.listen(PORT, async () => {
  console.log(`✅ API running at http://localhost:${PORT}`);
  try { await pool.query('SELECT 1'); console.log('✅ Connected to MySQL'); }
  catch (e) { console.log('❌ MySQL connection failed:', e.message); }
});
