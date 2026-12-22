import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { FiGrid, FiLock, FiLogOut, FiMenu, FiX } from 'react-icons/fi';
import api, { Icon } from '../api';
import LoginModal from './LoginModal';

export default function Layout({ meta, admin, setAdmin, login, setLogin, children }) {
  const [open, setOpen] = useState(false);

  const logout = async () => {
    try { const r = await api.post('/logout'); setAdmin(false); toast.success(r.data.message); }
    catch { toast.error('Logout failed'); }
  };

  return (
    <div className="app">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <aside className={`sidebar glass ${open ? 'open' : ''}`}>
        <div className="brand"><span className="logo">🎓</span> PlaceIt</div>
        <nav>
          <NavLink to="/" end onClick={() => setOpen(false)}><FiGrid /> {admin ? 'Dashboard' : 'Home'}</NavLink>
          {meta.map((m, i) => (
            <motion.div key={m.key} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
              <NavLink to={`/${m.key}`} onClick={() => setOpen(false)}><Icon name={m.icon} /> {m.title}</NavLink>
            </motion.div>
          ))}
          {!admin && <NavLink to="/register/student" onClick={() => setOpen(false)}><Icon name="users" /> Student Registration</NavLink>}
          {!admin && <NavLink to="/register/drive" onClick={() => setOpen(false)}><Icon name="check-square" /> Drive Registration</NavLink>}
        </nav>
      </aside>
      {open && <div className="overlay" onClick={() => setOpen(false)} />}
      <main>
        <header className="topbar">
          <button className="icon-btn menu" onClick={() => setOpen(!open)}>{open ? <FiX /> : <FiMenu />}</button>
          <h2>Internship & Placement Management</h2>
          {admin
            ? <button className="btn ghost auth-btn" onClick={logout}><FiLogOut /> Log out</button>
            : <button className="btn ghost auth-btn" onClick={() => setLogin(true)}><FiLock /> Admin login</button>}
        </header>
        {children}
      </main>
      <AnimatePresence>
        {login && <LoginModal onClose={() => setLogin(false)} onLogin={() => { setAdmin(true); setLogin(false); }} />}
      </AnimatePresence>
    </div>
  );
}
