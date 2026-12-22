import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { FiExternalLink, FiX } from 'react-icons/fi';
import api, { Icon } from '../api';

// Loads one address; a 401 means the login has ended
export function useLoad(url, onSignedOut) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.get(url).then((r) => { setData(r.data); setError(''); }).catch((e) => {
    if (e.response?.status === 401) onSignedOut?.();
    setError(e.response?.data?.message || 'Could not load this page – please try again');
  }), [url]);
  useEffect(() => { load(); }, [load]);
  return { data, error, load };
}

export function Page({ icon, title, actions, state, children }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      {title && <div className="page-head"><h1><Icon name={icon} /> {title}</h1><div className="actions">{actions}</div></div>}
      {state?.error ? <div className="glass card" role="alert">⚠️ {state.error}</div> : state && !state.data ? <div className="loader" /> : children}
    </motion.div>
  );
}

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const key = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal glass" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>{title}</h2><button type="button" className="icon-btn" aria-label="Close" onClick={onClose}><FiX /></button></div>
        {children}
      </div>
    </div>
  );
}

export const isLink = (v) => /^https?:\/\//i.test(v || '');
export const Out = ({ href, children, className = 'link' }) => <a className={className} href={href} target="_blank" rel="noopener noreferrer">{children} <FiExternalLink /></a>;
export const Badge = ({ children }) => <span className={`badge ${String(children).toLowerCase().replace(/ /g, '-')}`}>{children}</span>;
export const day = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const message = (e) => e.response?.data?.message || 'Something went wrong – please try again';
