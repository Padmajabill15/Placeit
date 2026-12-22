import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api from '../api';
import { Badge, day, message, Page, useLoad } from '../components/ui';
import { validateField } from '../validate';

export default function Profile({ onSignedOut }) {
  const state = useLoad('/portal/profile', onSignedOut);
  const p = state.data;
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [pass, setPass] = useState({ current: '', password: '' });
  const [passError, setPassError] = useState('');
  useEffect(() => { if (p) setForm({ phones: p.phones || '', skills: p.skills || '', resume_link: p.resume_link || '' }); }, [p]);

  const save = async (e) => {
    e.preventDefault();
    const errs = Object.fromEntries(p.fields.map((f) => [f.name, validateField(f, form[f.name])[0]]).filter(([, x]) => x));
    setErrors(errs);
    if (Object.keys(errs).length) return;
    try { const r = await api.put('/portal/profile', form); toast.success(r.data.message); }
    catch (err) { setErrors(err.response?.data?.errors || {}); toast.error(message(err)); }
  };
  const change = async (e) => {
    e.preventDefault();
    try { const r = await api.post('/portal/password', pass); toast.success(r.data.message); setPass({ current: '', password: '' }); setPassError(''); }
    catch (err) { setPassError(message(err)); }
  };
  return (
    <Page icon="user-check" title="My Profile" state={state}>
      {p && <div className="stack">
        <div className="glass card facts">
          <div><small>Name</small>{p.first_name} {p.last_name}</div><div><small>Email</small>{p.email}</div>
          <div><small>Department</small>{p.dept_name}</div><div><small>Date of birth</small>{day(p.dob)}</div>
          <div><small>CGPA</small>{p.cgpa} <Badge>{p.cgpa_status}</Badge></div>
          <p className="muted">To correct any of these, contact your placement office.</p>
        </div>
        <form className="glass card register" noValidate onSubmit={save}>
          <h3>Details for companies</h3>
          {p.fields.map((f) => <div key={f.name} className="field"><label htmlFor={f.name}>{f.label}</label>
            <input id={f.name} type={f.type === 'url' ? 'url' : 'text'} className={errors[f.name] ? 'invalid' : ''} value={form[f.name] ?? ''}
              placeholder={{ skills: 'Java, React, SQL', resume_link: 'https://drive.google.com/…' }[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} />
            {errors[f.name] && <small className="err">{errors[f.name]}</small>}</div>)}
          <div className="modal-foot"><button className="btn primary">Save profile</button></div>
        </form>
        <form className="glass card register" onSubmit={change}>
          <h3>Change password</h3>
          <div className="field"><label htmlFor="cur">Current password</label><input id="cur" type="password" autoComplete="current-password" required value={pass.current} onChange={(e) => setPass({ ...pass, current: e.target.value })} /></div>
          <div className="field"><label htmlFor="new">New password (8 or more characters)</label><input id="new" type="password" autoComplete="new-password" required minLength={8} value={pass.password} onChange={(e) => setPass({ ...pass, password: e.target.value })} /></div>
          {passError && <p className="err" role="alert">{passError}</p>}
          <div className="modal-foot"><button className="btn ghost">Change password</button></div>
        </form>
      </div>}
    </Page>
  );
}
