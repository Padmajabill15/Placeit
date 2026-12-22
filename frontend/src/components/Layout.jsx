import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import toast from 'react-hot-toast';
import { FiBell, FiGrid, FiLock, FiLogOut, FiMenu, FiUser, FiX } from 'react-icons/fi';
import api, { Icon } from '../api';
import LoginModal from './LoginModal';

const studentLinks = [['/opportunities', 'search', 'Opportunities'], ['/my/applications', 'file-text', 'My Applications'], ['/my/notifications', 'bell', 'Notifications'], ['/my/profile', 'user-check', 'My Profile'], ['/company', 'briefcase', 'Companies'], ['/placement_offer', 'gift', 'Placement Offers']];

export default function Layout({ meta, role, student, setAdmin, setStudent, login, setLogin, children }) {
  const [open, setOpen] = useState(false);
  const go = useNavigate();
  const entities = meta.map((m) => [`/${m.key}`, m.icon, m.title]);
  const links = {
    admin: [['/applicants', 'users', 'Applicants'], ...entities],
    student: studentLinks,
    visitor: [...entities, ['/register/student', 'users', 'Student Registration'], ['/register/drive', 'check-square', 'Drive Registration']],
  }[role];

  const logout = async () => {
    try {
      const r = await api.post(role === 'admin' ? '/logout' : '/portal/logout');
      if (role === 'admin') setAdmin(false); else setStudent(null);
      toast.success(r.data.message); go('/');
    } catch { toast.error('Logout failed'); }
  };

  return (
    <div className="app">
      <div className="blob b1" /><div className="blob b2" /><div className="blob b3" />
      <aside className={`sidebar glass ${open ? 'open' : ''}`}>
        <div className="brand"><span className="logo">🎓</span> PlaceIt</div>
        <nav>
          <NavLink to="/" end onClick={() => setOpen(false)}><FiGrid /> {role === 'visitor' ? 'Home' : 'Dashboard'}</NavLink>
          {links.map(([to, icon, title]) => <NavLink key={to} to={to} onClick={() => setOpen(false)}><Icon name={icon} /> {title}</NavLink>)}
        </nav>
      </aside>
      {open && <div className="overlay" onClick={() => setOpen(false)} />}
      <main>
        <header className="topbar">
          <button className="icon-btn menu" aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <FiX /> : <FiMenu />}</button>
          <h2>Internship & Placement Management</h2>
          <div className="top-actions">
            {role === 'student' && <Link to="/my/notifications" className="icon-btn bell" aria-label={`Notifications, ${student.unread} unread`}><FiBell />{student.unread > 0 && <span>{student.unread > 99 ? '99+' : student.unread}</span>}</Link>}
            {role === 'visitor' ? <>
              <Link to="/login" className="btn primary auth-btn"><FiUser /> Student login</Link>
              <button className="btn ghost auth-btn" onClick={() => setLogin(true)}><FiLock /> Admin login</button>
            </> : <button className="btn ghost auth-btn" onClick={logout}><FiLogOut /> Log out</button>}
          </div>
        </header>
        {children}
      </main>
      <AnimatePresence>
        {login && <LoginModal onClose={() => setLogin(false)} onLogin={() => { setAdmin(true); setLogin(false); go('/'); }} />}
      </AnimatePresence>
    </div>
  );
}
