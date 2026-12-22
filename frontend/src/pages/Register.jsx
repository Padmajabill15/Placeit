import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import api, { Icon } from '../api';
import { message as errorText } from '../components/ui';
import { validateField } from '../validate';

const text = {
  student: { title: 'Student Registration', icon: 'users', button: 'Create account', done: 'You are registered as a student.' },
  drive: { title: 'Drive Registration', icon: 'check-square', button: 'Register for drive', done: 'You are registered for this drive.' },
};

// Public forms: they send details in, and never show any student's data
export default function Register({ kind, onLogin }) {
  const go = useNavigate();
  const t = text[kind];
  const [info, setInfo] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    api.get('/register').then((r) => setInfo(r.data)).catch((e) => setMessage(e.response?.data?.message || 'Could not load the form'));
  }, []);

  const fields = info ? info[`${kind}Fields`] : [];
  const drive = kind === 'drive' && info?.drives.find((d) => String(d.value) === form.drive_id);

  const change = (f, v) => {
    setForm((p) => ({ ...p, [f.name]: v }));
    setErrors((e) => ({ ...e, [f.name]: validateField(f, v)[0] }));
    setMessage('');
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = Object.fromEntries(fields.map((f) => [f.name, validateField(f, form[f.name])[0]]).filter(([, err]) => err));
    setErrors(errs);
    if (Object.keys(errs).length) { setMessage('Please fix the highlighted fields'); return; }
    setBusy(true);
    try {
      await api.post(`/register/${kind}`, form);
      if (kind === 'student') {
        // Registered: log straight in. If that fails, the message below still confirms the account.
        try { await api.post('/portal/login', { email: form.email, password: form.password }); await onLogin(); go('/'); return; }
        catch (err) { setMessage(errorText(err)); }
      }
      setDone(true); setForm({}); setMessage('');
    } catch (err) {
      const d = err.response?.data;
      setErrors(d?.errors || {});
      setMessage(kind === 'student' && err.response?.status === 409 ? 'This email is already registered' : d?.message || 'Registration failed – please try again');
    } finally { setBusy(false); }
  };

  const input = (f) => {
    const p = { id: f.name, value: form[f.name] ?? '', onChange: (e) => change(f, e.target.value), className: errors[f.name] ? 'invalid' : '' };
    if (f.type === 'ref') return (
      <select {...p}><option value="">— Select {f.label} —</option>
        {(kind === 'drive' ? info.drives : info.departments).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>);
    if (f.type === 'password') return <input type="password" autoComplete="new-password" placeholder="8 or more characters" {...p} />;
    if (f.type === 'url') return <input type="url" placeholder="https://drive.google.com/…" {...p} />;
    if (f.type === 'date') return <input type="date" {...p} />;
    if (f.type === 'number') return <input type="number" step={f.step || 'any'} min={f.min} max={f.max} {...p} />;
    return <input type={f.type === 'email' ? 'email' : 'text'} placeholder={f.type === 'phones' ? '9876543210, 8765432109' : ''} {...p} />;
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="page-head"><h1><Icon name={t.icon} /> {t.title}</h1></div>
      {done ? (
        <div className="glass card locked" role="status">
          <h2>✅ {t.done}</h2>
          {kind === 'student' && <Link to="/login" className="btn primary">Log in</Link>}
          <button className="btn ghost" onClick={() => setDone(false)}>{kind === 'student' ? 'Register another student' : 'Register for another drive'}</button>
        </div>
      ) : !info ? (message ? <div className="glass card" role="alert">⚠️ {message}</div> : <div className="loader" />) : (
        <form className="glass card register" noValidate onSubmit={submit}>
          {kind === 'drive' && <p className="muted">Use the email and date of birth from your student registration. Or <Link to="/login" className="link">log in</Link> to apply and track everything. Not registered yet? <Link to="/register/student" className="link">Register as a student</Link></p>}
          {kind === 'drive' && !info.drives.length && <p>No upcoming drives right now.</p>}
          <div className="form-grid">
            {fields.map((f) => (
              <div key={f.name} className={`field ${['phones', 'drive_id'].includes(f.name) ? 'full' : ''}`}>
                <label htmlFor={f.name}>{f.label}{f.required && <span className="req">*</span>}</label>
                {input(f)}
                {errors[f.name] && <small className="err">{errors[f.name]}</small>}
              </div>
            ))}
          </div>
          {drive && <p className="muted">Package {drive.package_lpa} LPA · Drive date {drive.drive_date} · Minimum CGPA {drive.eligibility_cgpa}</p>}
          {message && <p className="err" role="alert">{message}</p>}
          <div className="modal-foot"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : t.button}</button></div>
        </form>
      )}
    </motion.div>
  );
}
