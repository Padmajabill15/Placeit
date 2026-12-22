import crypto from 'crypto';
import { promisify } from 'util';
import { schema } from './schema.js';
import { validateField } from './validate.js';
import { afterSave, apply, fail, kindOf, kinds, today } from './flow.js';
import { count, plain } from './register.js';

const COOKIE = 'placeit_student';
const DAYS = 7;
const CODE_HOURS = 48;
const scrypt = promisify(crypto.scrypt);
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const cookieOptions = {
  httpOnly: true, sameSite: 'strict', path: '/api',
  secure: Boolean(process.env.VERCEL) || process.env.NODE_ENV === 'production',
};

export const passwordProblem = (p) => (typeof p !== 'string' || p.length < 8 || p.length > 72 ? 'Password must be 8 to 72 characters' : null);
export async function hashPassword(p) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(p, salt, 64)).toString('hex')}`;
}
async function checkPassword(p, stored) {
  // Do the same work when there is no account, so the timing does not reveal who is registered
  const [salt, hash] = (stored || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':');
  const ok = crypto.timingSafeEqual(await scrypt(p, salt, 64), Buffer.from(hash, 'hex'));
  return ok && Boolean(stored);
}
const token = (req) => (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

export function addPortal(app, { read, getConn, dbError }) {
  const wrap = (fn) => async (req, res) => { try { await fn(req, res); } catch (e) { dbError(e, res); } };
  const tx = async (fn) => {
    const c = await getConn();
    try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r; }
    catch (e) { await c.rollback().catch(() => {}); throw e; } finally { c.release(); }
  };
  const current = async (req) => {
    const t = token(req);
    if (!t) return null;
    const [[s]] = await read(`SELECT s.student_id, s.first_name, s.last_name, s.email, s.cgpa, s.cgpa_status, s.dept_id, s.skills, s.resume_link
      FROM student_session x JOIN student s USING (student_id) WHERE x.token_hash = ? AND x.expires_at > ?`, [sha(t), Date.now()]);
    return s || null;
  };
  // Every route below works only on req.student, so one student can never reach another's data
  const mine = (fn) => wrap(async (req, res) => {
    req.student = await current(req);
    if (!req.student) return res.status(401).json({ message: 'Please log in as a student' });
    return fn(req, res);
  });
  const startSession = async (c, res, studentId) => {
    const t = crypto.randomBytes(32).toString('base64url');
    const life = DAYS * 24 * 3600 * 1000;
    await c.query('DELETE FROM student_session WHERE expires_at < ?', [Date.now()]);
    await c.query('INSERT INTO student_session VALUES (?,?,?)', [sha(t), studentId, Date.now() + life]);
    res.cookie(COOKIE, t, { ...cookieOptions, maxAge: life });
  };
  const guard = (req, email) => {
    if (count(`login:${email}`, 0) >= 8 || count(`loginip:${req.ip}`, 0) >= 60) throw fail(429, 'Too many attempts – try again in 15 minutes');
  };
  const missed = (req, email) => { count(`login:${email}`); count(`loginip:${req.ip}`); };

  // ---------- login ----------
  app.get('/api/portal/session', wrap(async (req, res) => {
    const s = await current(req);
    if (!s) return res.json({ student: null });
    const [[n]] = await read('SELECT COUNT(*) unread FROM notification WHERE student_id = ? AND is_read = 0', [s.student_id]);
    res.json({ student: { name: s.first_name, unread: n.unread } });
  }));

  app.post('/api/portal/login', wrap(async (req, res) => {
    const email = plain(req.body?.email).trim().toLowerCase(), password = plain(req.body?.password);
    guard(req, email);
    const [[a]] = await read('SELECT s.student_id, a.password_hash FROM student s JOIN student_account a USING (student_id) WHERE s.email = ?', [email]);
    if (password.length > 72 || !(await checkPassword(password, a?.password_hash))) {
      missed(req, email);
      return res.status(401).json({ message: 'Wrong email or password' });
    }
    await tx((c) => startSession(c, res, a.student_id));
    res.json({ message: 'Logged in' });
  }));

  // First login for students the college added, and forgotten passwords: a one-time code from the admin
  app.post('/api/portal/activate', wrap(async (req, res) => {
    const email = plain(req.body?.email).trim().toLowerCase(), code = plain(req.body?.code).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const problem = passwordProblem(req.body?.password);
    if (problem) throw fail(422, problem);
    guard(req, email);
    const hash = await hashPassword(req.body.password);
    const ok = await tx(async (c) => {
      const [[a]] = await c.query('SELECT s.student_id FROM student s JOIN student_account a USING (student_id) WHERE s.email = ? AND a.code_hash = ? AND a.code_expires > ? FOR UPDATE', [email, sha(code), Date.now()]);
      if (!a) return false;
      await c.query('UPDATE student_account SET password_hash = ?, code_hash = NULL, code_expires = NULL WHERE student_id = ?', [hash, a.student_id]);
      await c.query('DELETE FROM student_session WHERE student_id = ?', [a.student_id]);
      await startSession(c, res, a.student_id);
      return true;
    });
    if (!ok) { missed(req, email); throw fail(401, 'Wrong email or code, or the code has expired'); }
    res.json({ message: 'Password set – you are logged in' });
  }));

  app.post('/api/portal/logout', wrap(async (req, res) => {
    const t = token(req);
    if (t) await read('DELETE FROM student_session WHERE token_hash = ?', [sha(t)]);
    res.clearCookie(COOKIE, cookieOptions);
    res.json({ message: 'Logged out' });
  }));

  // ---------- the student's own pages ----------
  app.get('/api/portal/home', mine(async (req, res) => {
    const id = req.student.student_id;
    const applications = [];
    for (const [kind, k] of Object.entries(kinds)) {
      const [rows] = await read(`SELECT ? AS kind, a.${k.id} AS job_id, j.${k.title} AS title, c.company_name, a.${k.date} AS applied_on, a.status, j.apply_link
        FROM ${k.applied} a JOIN ${k.job} j USING (${k.id}) JOIN company c ON c.company_id = j.company_id WHERE a.student_id = ?`, [kind, id]);
      applications.push(...rows);
    }
    applications.sort((a, b) => b.applied_on.localeCompare(a.applied_on));
    const [interviews] = await read(`SELECT i.interview_id, IF(i.drive_id IS NULL, 'internship', 'drive') AS kind, COALESCE(i.internship_id, i.drive_id) AS job_id,
      i.round_name, i.interview_date, TIME_FORMAT(i.interview_time, '%H:%i') AS interview_time, i.mode, i.place, i.result, i.note,
      COALESCE(n.role, d.job_role) AS title, c.company_name FROM interview i LEFT JOIN internship n ON n.internship_id = i.internship_id
      LEFT JOIN placement_drive d ON d.drive_id = i.drive_id JOIN company c ON c.company_id = COALESCE(n.company_id, d.company_id)
      WHERE i.student_id = ? ORDER BY i.interview_date, i.interview_time`, [id]);
    const [offers] = await read(`SELECT o.offer_id, o.drive_id AS job_id, o.offered_package, o.offer_date, o.offer_status, d.job_role AS title, c.company_name
      FROM placement_offer o JOIN placement_drive d USING (drive_id) JOIN company c ON c.company_id = d.company_id WHERE o.student_id = ?`, [id]);
    const [records] = await read(`SELECT r.internship_id AS job_id, r.record_no, r.start_date, r.end_date, r.completion_status, n.role AS title, c.company_name
      FROM internship_record r JOIN internship n USING (internship_id) JOIN company c ON c.company_id = n.company_id WHERE r.student_id = ?`, [id]);
    const [announcements] = await read('SELECT announcement_id, title, message, link, posted_on FROM announcement ORDER BY announcement_id DESC LIMIT 5');
    res.json({ name: req.student.first_name, today: today(), profileDone: Boolean(req.student.skills && req.student.resume_link), applications, interviews, offers, records, announcements });
  }));

  app.get('/api/portal/jobs', mine(async (req, res) => {
    const jobs = [];
    for (const [kind, k] of Object.entries(kinds)) {
      const extra = kind === 'drive' ? 'j.package_lpa, j.drive_date' : 'j.stipend, j.duration_months';
      const [rows] = await read(`SELECT ? AS kind, j.${k.id} AS id, j.${k.title} AS title, c.company_name, c.location, c.website, ${k.closes} AS closes,
        j.eligibility_cgpa, j.skills, j.description, j.apply_link, ${extra}, a.status FROM ${k.job} j JOIN company c ON c.company_id = j.company_id
        LEFT JOIN ${k.applied} a ON a.${k.id} = j.${k.id} AND a.student_id = ? WHERE ${k.closes} >= ? ORDER BY closes`, [kind, req.student.student_id, today()]);
      jobs.push(...rows.map((r) => ({ ...r, eligible: Number(req.student.cgpa) >= Number(r.eligibility_cgpa || 0) })));
    }
    res.json(jobs.sort((a, b) => a.closes.localeCompare(b.closes)));
  }));

  app.post('/api/portal/apply', mine(async (req, res) => {
    await tx((c) => apply(c, plain(req.body?.kind), plain(req.body?.id), req.student));
    res.status(201).json({ message: 'Application sent' });
  }));

  app.post('/api/portal/withdraw', mine(async (req, res) => {
    const k = kindOf(plain(req.body?.kind));
    const [r] = await tx((c) => c.query(`DELETE FROM ${k.applied} WHERE student_id = ? AND ${k.id} = ? AND status = ?`, [req.student.student_id, Number(plain(req.body?.id)) || 0, k.first]));
    if (!r.affectedRows) throw fail(409, 'You can only withdraw before the application has been reviewed');
    res.json({ message: 'Application withdrawn' });
  }));

  app.post('/api/portal/offer', mine(async (req, res) => {
    const answer = plain(req.body?.answer);
    if (!['Accepted', 'Declined'].includes(answer)) throw fail(400, 'Choose accept or decline');
    const [r] = await tx((c) => c.query("UPDATE placement_offer SET offer_status = ? WHERE offer_id = ? AND student_id = ? AND offer_status = 'Offered'", [answer, Number(plain(req.body?.id)) || 0, req.student.student_id]));
    if (!r.affectedRows) throw fail(409, 'This offer has already been answered');
    res.json({ message: `Offer ${answer.toLowerCase()}` });
  }));

  app.get('/api/portal/notifications', mine(async (req, res) => {
    const [rows] = await read('SELECT notification_id, title, message, link, is_read, created_at FROM notification WHERE student_id = ? ORDER BY notification_id DESC LIMIT 50', [req.student.student_id]);
    res.json(rows);
  }));
  app.post('/api/portal/notifications/read', mine(async (req, res) => {
    await read('UPDATE notification SET is_read = 1 WHERE student_id = ? AND is_read = 0', [req.student.student_id]);
    res.json({ message: 'All read' });
  }));

  const editable = schema.student.fields.filter((f) => ['phones', 'skills', 'resume_link'].includes(f.name));
  app.get('/api/portal/profile', mine(async (req, res) => {
    const { student_id: id, dept_id: dept, ...s } = req.student;
    const [[x]] = await read(`SELECT s.dob, d.dept_name, (SELECT GROUP_CONCAT(phone) FROM student_phone p WHERE p.student_id = s.student_id) AS phones
      FROM student s JOIN department d ON d.dept_id = s.dept_id WHERE s.student_id = ? AND d.dept_id = ?`, [id, dept]);
    res.json({ ...s, ...x, fields: editable });
  }));
  app.put('/api/portal/profile', mine(async (req, res) => {
    const errors = {}, d = {};
    for (const f of editable) {
      const [err, val] = validateField(f, plain(req.body?.[f.name]));
      if (err) errors[f.name] = err; else d[f.name] = val;
    }
    if (Object.keys(errors).length) return res.status(422).json({ message: 'Please fix the highlighted fields', errors });
    const id = req.student.student_id;
    await tx(async (c) => {
      await c.query('UPDATE student SET skills = ?, resume_link = ? WHERE student_id = ?', [d.skills, d.resume_link, id]);
      await c.query('DELETE FROM student_phone WHERE student_id = ?', [id]);
      await c.query('INSERT INTO student_phone (student_id, phone) VALUES ?', [d.phones.map((p) => [id, p])]);
    });
    res.json({ message: 'Profile saved' });
  }));
  app.post('/api/portal/password', mine(async (req, res) => {
    const id = req.student.student_id, { email } = req.student;
    const problem = passwordProblem(req.body?.password);
    if (problem) throw fail(422, problem);
    guard(req, email);
    const [[a]] = await read('SELECT password_hash FROM student_account WHERE student_id = ?', [id]);
    if (!(await checkPassword(plain(req.body?.current).slice(0, 72), a?.password_hash))) { missed(req, email); throw fail(403, 'Your current password is wrong'); }
    const hash = await hashPassword(req.body.password);
    await tx(async (c) => {
      await c.query('UPDATE student_account SET password_hash = ? WHERE student_id = ?', [hash, id]);
      await c.query('DELETE FROM student_session WHERE student_id = ? AND token_hash <> ?', [id, sha(token(req))]);
    });
    res.json({ message: 'Password changed' });
  }));

  // ---------- admin (the check in auth.js already blocks everyone else) ----------
  app.get('/api/admin/applicants', wrap(async (req, res) => {
    const all = [];
    for (const [kind, k] of Object.entries(kinds)) {
      const offer = kind === 'drive' ? '(SELECT offer_status FROM placement_offer o WHERE o.student_id = a.student_id AND o.drive_id = a.drive_id)' : 'NULL';
      const [rows] = await read(`SELECT ? AS kind, a.student_id, a.${k.id} AS job_id, CONCAT(s.first_name, ' ', s.last_name) AS name, s.email, s.cgpa, s.cgpa_status, s.skills, s.resume_link,
        j.${k.title} AS title, c.company_name, a.${k.date} AS applied_on, a.status, ${kind === 'drive' ? 'j.package_lpa' : 'NULL'} AS package_lpa, ${offer} AS offer_status,
        (SELECT CONCAT(i.round_name, ' · ', i.interview_date, ' ', TIME_FORMAT(i.interview_time, '%H:%i'), ' · ', i.result) FROM interview i
          WHERE i.student_id = a.student_id AND i.${k.id} = a.${k.id} ORDER BY i.interview_date DESC, i.interview_time DESC LIMIT 1) AS last_interview
        FROM ${k.applied} a JOIN student s USING (student_id) JOIN ${k.job} j ON j.${k.id} = a.${k.id} JOIN company c ON c.company_id = j.company_id`, [kind]);
      all.push(...rows);
    }
    res.json({ stages: Object.fromEntries(Object.entries(kinds).map(([n, k]) => [n, k.stages])), applicants: all.sort((a, b) => b.applied_on.localeCompare(a.applied_on)) });
  }));

  app.post('/api/admin/status', wrap(async (req, res) => {
    const k = kindOf(plain(req.body?.kind)), status = plain(req.body?.status);
    if (!k.stages.includes(status)) throw fail(400, 'Unknown status');
    const ids = [Number(plain(req.body?.student_id)) || 0, Number(plain(req.body?.job_id)) || 0];
    await tx(async (c) => {
      const [[before]] = await c.query(`SELECT * FROM ${k.applied} WHERE student_id = ? AND ${k.id} = ? FOR UPDATE`, ids);
      if (!before) throw fail(404, 'Application not found');
      await c.query(`UPDATE ${k.applied} SET status = ? WHERE student_id = ? AND ${k.id} = ?`, [status, ...ids]);
      await afterSave(c, k.applied, null, { ...before, status }, before);
    });
    res.json({ message: 'Status updated and student notified' });
  }));

  app.post('/api/admin/login-code', wrap(async (req, res) => {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no look-alike characters
    const code = Array.from(crypto.randomBytes(8), (b) => letters[b % 32]).join('');
    const expires = Date.now() + CODE_HOURS * 3600 * 1000;
    await tx((c) => c.query(`INSERT INTO student_account (student_id, code_hash, code_expires) VALUES (?,?,?)
      ON DUPLICATE KEY UPDATE code_hash = VALUES(code_hash), code_expires = VALUES(code_expires)`, [Number(plain(req.body?.student_id)) || 0, sha(code), expires]));
    res.json({ code: `${code.slice(0, 4)}-${code.slice(4)}`, hours: CODE_HOURS });
  }));
}
