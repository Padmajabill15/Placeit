// The placement flow: applying, moving through the stages, and telling the student at each step.
export const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
export const fail = (status, message) => Object.assign(new Error(message), { status });

// Internships and drives work the same way for a student; only the tables differ
export const kinds = {
  internship: {
    job: 'internship', id: 'internship_id', title: 'role', closes: 'j.deadline',
    applied: 'internship_application', date: 'application_date', first: 'Pending',
    stages: ['Pending', 'Shortlisted', 'Interview', 'Accepted', 'Rejected'],
  },
  drive: {
    job: 'placement_drive', id: 'drive_id', title: 'job_role', closes: 'COALESCE(j.apply_by, j.drive_date)',
    applied: 'registers_for', date: 'registration_date', first: 'Registered',
    stages: ['Registered', 'Shortlisted', 'Interview', 'Selected', 'Rejected'],
  },
};
export const kindOf = (name) => {
  if (!Object.hasOwn(kinds, name)) throw fail(400, 'Choose an internship or a drive');
  return kinds[name];
};

async function jobName(c, d) {
  const k = d.internship_id ? kinds.internship : kinds.drive;
  const [[j]] = await c.query(`SELECT CONCAT(j.${k.title}, ' at ', c.company_name) name FROM ${k.job} j JOIN company c ON c.company_id = j.company_id WHERE j.${k.id} = ?`, [d[k.id]]);
  return j?.name || 'your application';
}
export const notify = (c, studentId, title, message, link = '/my/applications') =>
  c.query('INSERT INTO notification SET ?', [{ student_id: studentId, title, message: message.slice(0, 500), link }]);

export async function apply(c, kindName, jobId, student) {
  const k = kindOf(kindName);
  const [[j]] = await c.query(`SELECT j.eligibility_cgpa, ${k.closes} closes FROM ${k.job} j WHERE j.${k.id} = ?`, [Number(jobId) || 0]);
  if (!j || j.closes < today()) throw fail(422, 'This is no longer open for applications');
  if (Number(student.cgpa) < Number(j.eligibility_cgpa || 0)) throw fail(422, `This needs a CGPA of ${j.eligibility_cgpa} or more`);
  const row = { student_id: student.student_id, [k.id]: Number(jobId), [k.date]: today(), status: k.first };
  if (kindName === 'drive') {
    // The student's own department coordinator if there is one, otherwise the first coordinator
    const [[co]] = await c.query('SELECT coordinator_id FROM coordinator ORDER BY dept_id = ? DESC, coordinator_id LIMIT 1', [student.dept_id]);
    if (!co) throw fail(503, 'No coordinator is available yet – please contact the placement office');
    row.coordinator_id = co.coordinator_id;
  }
  try { await c.query(`INSERT INTO ${k.applied} SET ?`, [row]); }
  catch (e) { throw e.code === 'ER_DUP_ENTRY' ? fail(409, `You are already registered for this ${kindName}`) : e; }
}

const stageText = {
  Pending: ['Application under review', 'is being reviewed again'], Registered: ['Registration under review', 'is being reviewed again'],
  Shortlisted: ['You are shortlisted 🎉', 'has been shortlisted'], Interview: ['Interview stage', 'has moved to the interview stage'],
  Accepted: ['You are selected 🎉', 'has been accepted'], Selected: ['You are selected 🎉', 'has been selected'],
  Rejected: ['Application update', 'was not selected this time'],
};
async function stageChanged(c, d) {
  const [title, text] = stageText[d.status];
  if (d.status === 'Rejected') {
    const { id } = d.internship_id ? kinds.internship : kinds.drive;
    await c.query(`UPDATE interview SET result = 'Cancelled' WHERE student_id = ? AND ${id} = ? AND result = 'Scheduled'`, [d.student_id, d[id]]);
  }
  await notify(c, d.student_id, title, `Your application for ${await jobName(c, d)} ${text}.`);
}
async function newJob(c, kindName, id, d) {
  const k = kinds[kindName];
  if ((kindName === 'drive' ? d.apply_by || d.drive_date : d.deadline) < today()) return;
  const name = await jobName(c, { [k.id]: id });
  await c.query(`INSERT INTO notification (student_id, title, message, link)
    SELECT s.student_id, ?, ?, '/opportunities' FROM student s JOIN student_account a USING (student_id) WHERE s.cgpa >= ?`,
  [kindName === 'drive' ? 'New placement drive' : 'New internship', `${name} is open and you are eligible.`, d.eligibility_cgpa || 0]);
}

// Runs inside the same transaction as every admin save. before = the old row, or null for a new one.
const after = {
  internship: (c, id, d, before) => (before ? null : newJob(c, 'internship', id, d)),
  placement_drive: (c, id, d, before) => (before ? null : newJob(c, 'drive', id, d)),
  internship_application: (c, id, d, before) => (d.status !== (before?.status || 'Pending') ? stageChanged(c, d) : null),
  registers_for: (c, id, d, before) => (d.status !== (before?.status || 'Registered') ? stageChanged(c, d) : null),
  student: (c, id, d, before) => (before && before.cgpa_status !== 'Verified' && d.cgpa_status === 'Verified'
    ? notify(c, id, 'CGPA verified', 'The placement office has verified your CGPA.', '/my/profile') : null),
  async interview(c, id, d, before) {
    const name = await jobName(c, d);
    const when = `${d.interview_date} at ${d.interview_time.slice(0, 5)}`;
    if (d.result === 'Scheduled') {
      const k = d.internship_id ? kinds.internship : kinds.drive;
      await c.query(`UPDATE ${k.applied} SET status = 'Interview' WHERE student_id = ? AND ${k.id} = ? AND status IN (?, 'Shortlisted')`, [d.student_id, d[k.id], k.first]);
      const same = before && before.result === 'Scheduled' && before.interview_date === d.interview_date
        && before.interview_time.slice(0, 5) === d.interview_time.slice(0, 5) && before.place === d.place && before.mode === d.mode;
      if (!same) await notify(c, d.student_id, before ? 'Interview changed' : 'Interview scheduled', `${d.round_name} for ${name}: ${when} (${d.mode}).`);
    } else if (d.result !== before?.result) {
      await notify(c, d.student_id, d.result === 'Cancelled' ? 'Interview cancelled' : 'Interview result',
        `${d.round_name} for ${name}${d.result === 'Cancelled' ? ` on ${when} was cancelled.` : `: ${d.result}.`}`);
    }
  },
  async placement_offer(c, id, d, before) {
    if (!before) await c.query("UPDATE registers_for SET status = 'Selected' WHERE student_id = ? AND drive_id = ?", [d.student_id, d.drive_id]);
    if (before && Number(before.offered_package) === Number(d.offered_package) && before.offer_status === d.offer_status) return;
    await notify(c, d.student_id, before ? 'Offer updated' : 'You have an offer 🎉', `${await jobName(c, d)}: ${d.offered_package} LPA (${d.offer_status}).`);
  },
  internship_record: async (c, id, d, before) => (before?.completion_status === d.completion_status ? null
    : notify(c, d.student_id, 'Internship update', `${await jobName(c, d)}: ${d.completion_status}, ${d.start_date} to ${d.end_date}.`)),
  announcement: (c, id, d, before) => (before ? null : c.query(`INSERT INTO notification (student_id, title, message, link)
    SELECT student_id, 'New announcement', ?, '/' FROM student_account`, [d.title])),
};
export const afterSave = async (c, key, id, d, before) => { await after[key]?.(c, id, d, before); };

export async function interviewRule(d, c) {
  if (Boolean(d.internship_id) === Boolean(d.drive_id)) return 'Choose either an internship or a placement drive';
  const k = d.internship_id ? kinds.internship : kinds.drive;
  const [[r]] = await c.query(`SELECT 1 ok FROM ${k.applied} WHERE student_id = ? AND ${k.id} = ?`, [d.student_id, d[k.id]]);
  return r ? null : 'This student has not applied for this yet';
}
