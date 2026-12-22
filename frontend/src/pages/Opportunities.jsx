import { useState } from 'react';
import toast from 'react-hot-toast';
import { FiSearch } from 'react-icons/fi';
import api from '../api';
import { Badge, day, message, Out, Page, useLoad } from '../components/ui';

export default function Opportunities({ onSignedOut }) {
  const state = useLoad('/portal/jobs', onSignedOut);
  const [kind, setKind] = useState('');
  const [mineOnly, setMineOnly] = useState(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');

  const apply = async (j) => {
    setBusy(j.kind + j.id);
    try { const r = await api.post('/portal/apply', { kind: j.kind, id: j.id }); toast.success(r.data.message); await state.load(); }
    catch (e) { toast.error(message(e)); }
    setBusy('');
  };
  const s = q.trim().toLowerCase();
  const jobs = (state.data || []).filter((j) => (!kind || j.kind === kind) && (!mineOnly || j.eligible)
    && (!s || [j.title, j.company_name, j.location, j.skills].some((v) => (v || '').toLowerCase().includes(s))));

  return (
    <Page icon="search" title="Opportunities" state={state} actions={<>
      <div className="search glass"><FiSearch /><input aria-label="Search opportunities" placeholder="Role, company, skill…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      <select aria-label="Type" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All types</option><option value="internship">Internships</option><option value="drive">Placement drives</option></select>
      <label className="check"><input type="checkbox" checked={mineOnly} onChange={(e) => setMineOnly(e.target.checked)} /> I am eligible</label></>}>
      {!jobs.length && <div className="glass card muted">Nothing matches right now. You will get a notification when something new opens.</div>}
      <div className="job-grid">
        {jobs.map((j) => (
          <article key={j.kind + j.id} className="glass card job">
            <div className="item row"><div><h3>{j.title}</h3><p className="muted">{j.website ? <Out href={j.website}>{j.company_name}</Out> : j.company_name} · {j.location}</p></div>
              <span className="chip">{j.kind === 'drive' ? 'Placement' : 'Internship'}</span></div>
            <p><strong>{j.kind === 'drive' ? `${j.package_lpa} LPA` : `₹${Number(j.stipend).toLocaleString('en-IN')}/month · ${j.duration_months} months`}</strong></p>
            <p className="muted">Apply by {day(j.closes)}{j.kind === 'drive' && ` · Drive on ${day(j.drive_date)}`}{Number(j.eligibility_cgpa) > 0 && ` · CGPA ${j.eligibility_cgpa}+`}</p>
            {j.skills && <div>{j.skills.split(',').map((x) => x.trim()).filter(Boolean).map((x) => <span key={x} className="chip">{x}</span>)}</div>}
            {j.description && <details><summary>Job details</summary><p className="pre">{j.description}</p></details>}
            <div className="job-foot">
              {j.status ? <Badge>{j.status}</Badge> : j.eligible
                ? <button className="btn primary" disabled={busy === j.kind + j.id} onClick={() => apply(j)}>{busy === j.kind + j.id ? 'Sending…' : 'Apply'}</button>
                : <span className="muted">Your CGPA is below the requirement</span>}
              {j.apply_link && j.eligible && <Out href={j.apply_link} className="btn ghost">Company apply link</Out>}
            </div>
            {j.apply_link && j.eligible && <small className="muted">The company may also ask for its own form. Apply here too, so your progress is tracked.</small>}
          </article>
        ))}
      </div>
    </Page>
  );
}
