import { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FiGrid, FiMenu, FiX } from 'react-icons/fi';
import { Icon } from '../api';

export default function Layout({ meta, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="app">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <aside className={`sidebar glass ${open ? 'open' : ''}`}>
        <div className="brand"><span className="logo">🎓</span> PlaceIt</div>
        <nav>
          <NavLink to="/" end onClick={() => setOpen(false)}><FiGrid /> Dashboard</NavLink>
          {meta.map((m, i) => (
            <motion.div key={m.key} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.04 }}>
              <NavLink to={`/${m.key}`} onClick={() => setOpen(false)}><Icon name={m.icon} /> {m.title}</NavLink>
            </motion.div>
          ))}
        </nav>
      </aside>
      {open && <div className="overlay" onClick={() => setOpen(false)} />}
      <main>
        <header className="topbar">
          <button className="icon-btn menu" onClick={() => setOpen(!open)}>{open ? <FiX /> : <FiMenu />}</button>
          <h2>Internship & Placement Management</h2>
        </header>
        {children}
      </main>
    </div>
  );
}
