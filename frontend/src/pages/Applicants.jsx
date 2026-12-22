import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiSearch } from 'react-icons/fi';
import api from '../api';
import { Badge, day, message, Modal, Out, Page, useLoad } from '../components/ui';

const open = ['Pending', 'Registered', 'Shortlisted', 'Interview'];
const localDay = () => new Date().toLocaleDateString('en-CA');

// Admin: the whole process on one page. Every action also notifies the student.
export default function Applicants({ onSignedOut }) {
  const state = useLoad('/admin/applicants', onSignedOut);
  const [show, setShow] = useState('open');
  const [job, setJob] = useState('');
  const [q, setQ] = useState('');
  const [form, setForm] = useState(null); // { type: 'interview' | 'offer', a, ...values }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const all = state.data?.applicants || [];
  const jobName = (a) => `${a.title} · ${a.company_name}`;
  const s = q.trim().toLowerCase();
  const list = all.filter((a) => (show === 'all' || (show === 'open' ? open.includes(a.status) : !open.includes(a.status)))
    && (!job || `${a.kind}${a.job_id}` === job) && (!s || [a.name, a.email, a.skills].some((v) => (v || '').toLowerCase().includes(s))));
  const jobs = [...new Map(all.map((a) => [`${a.kind}${a.job_id}`, jobName(a)]))];

  const setStatus = async (a, status) => {
    try { const r = await api.post('/admin/status', { kind: a.kind, student_id: a.student_id, job_id: a.job_id, status }); toast.success(r.data.message); }
    catch (e) { if (e.response?.status === 401) onSignedOut(); toast.error(message(e)); }
    state.load();
  };
  const start = (type, a) => { setErrors({}); setForm(type === 'offer' ? { type, a, offered_package: a.package_lpa } : { type, a, round_name: '', interview_date: '', interview_time: '', mode: 'Online', place: '', note: '' }); };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const { type, a, ...v } = form;
    try {
      if (type === 'offer') await api.post('/placement_offer', { ...v, drive_id: a.job_id, student_id: a.student_id, offer_date: localDay(), offer_status: 'Offered' });
      else await api.post('/interview', { ...v, student_id: a.student_id, [a.kind === 'drive' ? 'drive_id' : 'internship_id']: a.job_id, result: 'Scheduled' });
      toast.success(type === 'offer' ? 'Offer sent to student' : 'Interview scheduled and student notified');
      setForm(null); state.load();
    } catch (err) { setErrors(err.response?.data?.errors || {}); toast.error(message(err)); }
    setBusy(false);
  };
  const field = (name, label, props = {}) => (
    <div className={`field ${props.full ? 'full' : ''}`}><label htmlFor={`a-${name}`}>{label}</label>
      <input id={`a-${name}`} type={props.type || 'text'} step={props.step} placeholder={props.placeholder} className={errors[name] ? 'invalid' : ''} value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
      {errors[name] && <small className="err">{errors[name]}</small>}</div>);

  return (
    <Page icon="users" title="Applicants" state={state} actions={<>
      <div className="search glass"><FiSearch /><input aria-label="Search applicants" placeholder="Name, email, skill…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <select aria-label="Show" value={show} onChange={(e) => setShow(e.target.value)}><option value="open">In progress</option><option value="done">Decided</option><option value="all">All</option></select>
      <select aria-label="Job" value={job} onChange={(e) => setJob(e.target.value)}><option value="">All jobs</option>{jobs.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></>}>
      {!list.length && <div className="glass card muted">No applicants here.</div>}
      <div className="job-grid">
        {list.map((a) => (
          <article key={`${a.kind}${a.job_id}-${a.student_id}`} className="glass card job">
            <div className="item row"><div><h3>{a.name}</h3><p className="muted">{a.email}</p></div><span className="chip">{a.kind === 'drive' ? 'Placement' : 'Internship'}</span></div>
            <p><strong>{jobName(a)}</strong><br /><span className="muted">Applied {day(a.applied_on)}</span></p>
            <p>CGPA {a.cgpa} <Badge>{a.cgpa_status}</Badge> {a.resume_link && <Out href={a.resume_link}>Resume</Out>}</p>
            {a.skills && <p className="muted">{a.skills}</p>}
            {a.last_interview && <p className="muted">Interview: {a.last_interview}</p>}
            {a.offer_status && <p>Offer: <Badge>{a.offer_status}</Badge></p>}
            <div className="job-foot">
              <select aria-label={`Status of ${a.name}`} value={a.status} onChange={(e) => setStatus(a, e.target.value)}>{state.data.stages[a.kind].map((x) => <option key={x}>{x}</option>)}</select>
              {open.includes(a.status) && <button className="btn ghost" onClick={() => start('interview', a)}>Schedule interview</button>}
              {a.kind === 'drive' && !a.offer_status && a.status !== 'Rejected' && <button className="btn ghost" onClick={() => start('offer', a)}>Make offer</button>}
            </div>
          </article>
        ))}
      </div>
      {form && <Modal title={form.type === 'offer' ? `Offer for ${form.a.name}` : `Interview for ${form.a.name}`} onClose={() => setForm(null)}>
        <form noValidate onSubmit={submit}>
          <p className="muted">{jobName(form.a)}</p>
          <div className="form-grid">
            {form.type === 'offer' ? field('offered_package', 'Package (LPA)', { type: 'number', step: 0.01 }) : <>
              {field('round_name', 'Round', { placeholder: 'Technical round 1' })}
              <div className="field"><label htmlFor="a-mode">Mode</label><select id="a-mode" value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}><option>Online</option><option>In person</option></select></div>
              {field('interview_date', 'Date', { type: 'date' })}{field('interview_time', 'Time', { type: 'time' })}
              {field('place', form.mode === 'Online' ? 'Meeting link' : 'Venue', { full: true, placeholder: form.mode === 'Online' ? 'https://meet.google.com/…' : 'Seminar hall, Block A' })}
              {field('note', 'Note for student (optional)', { full: true })}</>}
          </div>
          <div className="modal-foot"><button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button><button className="btn primary" disabled={busy}>{form.type === 'offer' ? 'Send offer' : 'Schedule'}</button></div>
        </form>
      </Modal>}
    </Page>
  );
}
