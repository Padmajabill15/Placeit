import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../api';
import { message, Page } from '../components/ui';

export default function StudentLogin({ onLogin }) {
  const [code, setCode] = useState(false); // false = normal login, true = set a password with a code
  const [form, setForm] = useState({ email: '', code: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const go = useNavigate();
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setError(''); };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.email.trim() || !form.password || (code && !form.code.trim())) { setError('Please fill in every field'); return; }
    setBusy(true);
    try { await api.post(code ? '/portal/activate' : '/portal/login', form); await onLogin(); go('/'); }
    catch (err) { setError(message(err)); setBusy(false); }
  };

  return (
    <Page>
      <form className="glass card auth" noValidate onSubmit={submit}>
        <h1>{code ? 'Set your password' : 'Student login'}</h1>
        {code && <p className="muted">Use the one-time code from your placement office. You need it for your first login if the college added you, or if you forgot your password.</p>}
        <div className="field"><label htmlFor="s-email">Email</label><input id="s-email" type="email" autoComplete="username" value={form.email} onChange={set('email')} /></div>
        {code && <div className="field"><label htmlFor="s-code">One-time code</label><input id="s-code" autoComplete="one-time-code" placeholder="ABCD-1234" value={form.code} onChange={set('code')} /></div>}
        <div className="field"><label htmlFor="s-password">{code ? 'New password (8 or more characters)' : 'Password'}</label>
          <input id="s-password" type="password" autoComplete={code ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} /></div>
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : code ? 'Set password and log in' : 'Log in'}</button>
        <button type="button" className="text-btn" onClick={() => { setCode(!code); setError(''); }}>{code ? 'Back to login' : 'Forgot password, or have a code?'}</button>
        <p className="muted">New here? <Link to="/register/student" className="link">Create a student account</Link></p>
      </form>
    </Page>
  );
}
