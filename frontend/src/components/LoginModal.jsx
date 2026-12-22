import { useState } from 'react';
import { motion } from 'framer-motion';
import toast from 'react-hot-toast';
import { FiX } from 'react-icons/fi';
import api from '../api';

export default function LoginModal({ onClose, onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) { setError('Enter the admin email and password'); return; }
    setBusy(true);
    try {
      const r = await api.post('/login', { email, password });
      toast.success(r.data.message);
      onLogin();
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
      setBusy(false);
    }
  };

  return (
    <motion.div className="modal-bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.form className="modal glass login" role="dialog" aria-label="Admin login" noValidate onSubmit={submit} onClick={(e) => e.stopPropagation()}
        initial={{ scale: 0.8, y: 40 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.8, opacity: 0 }} transition={{ type: 'spring', damping: 20 }}>
        <div className="modal-head"><h2>Admin login</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><FiX /></button></div>
        <div className="field">
          <label htmlFor="admin-email">Email</label>
          <input id="admin-email" type="email" autoComplete="username" autoFocus value={email}
            className={error ? 'invalid' : ''} onChange={(e) => { setEmail(e.target.value); setError(''); }} />
        </div>
        <div className="field">
          <label htmlFor="admin-password">Password</label>
          <input id="admin-password" type="password" autoComplete="current-password" value={password}
            className={error ? 'invalid' : ''} onChange={(e) => { setPassword(e.target.value); setError(''); }} />
          {error && <small className="err" role="alert">{error}</small>}
        </div>
        <div className="modal-foot">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        </div>
      </motion.form>
    </motion.div>
  );
}
