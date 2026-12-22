import { useCallback, useEffect, useState } from 'react';
import { Link, Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import api from './api';
import Layout from './components/Layout';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import EntityPage from './pages/EntityPage';
import Register from './pages/Register';
import StudentLogin from './pages/StudentLogin';
import StudentHome from './pages/StudentHome';
import Opportunities from './pages/Opportunities';
import Applications from './pages/Applications';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import Applicants from './pages/Applicants';

export default function App() {
  const [meta, setMeta] = useState([]);
  const [error, setError] = useState('');
  const [admin, setAdmin] = useState(null); // null = still checking the session
  const [student, setStudent] = useState(undefined); // undefined = still checking, null = not logged in
  const [login, setLogin] = useState(false);
  const location = useLocation();

  const checkStudent = useCallback(() => api.get('/portal/session').then((r) => setStudent(r.data.student)).catch(() => setStudent((s) => s ?? null)), []);
  useEffect(() => {
    api.get('/session').then((r) => setAdmin(r.data.admin)).catch(() => setAdmin(false));
    checkStudent();
  }, []);
  // Keep the bell up to date while a student has the page open
  useEffect(() => {
    if (!student) return undefined;
    const id = setInterval(() => { if (!document.hidden) checkStudent(); }, 60000);
    return () => clearInterval(id);
  }, [Boolean(student)]);
  // The server sends visitors a shorter menu, so load it again after logging in or out
  useEffect(() => {
    if (admin === null) return undefined;
    let current = true;
    api.get('/meta').then((r) => current && setMeta(r.data))
      .catch(() => current && setError('Cannot reach the server. Please refresh the page in a moment.'));
    return () => { current = false; };
  }, [admin]);

  const signedOut = () => setAdmin(false);
  const studentOut = () => setStudent(null);
  const role = admin ? 'admin' : student ? 'student' : 'visitor';
  // Right after logging out the old menu is still loaded, so hide private pages at once
  const visible = admin ? meta : meta.filter((m) => m.public);

  if (error) return <div className="center-msg"><div className="glass card">⚠️ {error}</div></div>;
  if (!meta.length || student === undefined) return <div className="center-msg"><div className="loader" /></div>;

  return (
    <Layout meta={visible} role={role} student={student} setAdmin={setAdmin} setStudent={setStudent} login={login} setLogin={setLogin}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname + role}>
          <Route path="/" element={{ admin: <Dashboard meta={visible} onSignedOut={signedOut} />, student: <StudentHome onSignedOut={studentOut} />, visitor: <Home /> }[role]} />
          {visible.map((m) => <Route key={m.key} path={`/${m.key}`} element={<EntityPage meta={m} admin={admin} onSignedOut={signedOut} />} />)}
          {role === 'admin' && <Route path="/applicants" element={<Applicants onSignedOut={signedOut} />} />}
          {role === 'student' && <>
            <Route path="/opportunities" element={<Opportunities onSignedOut={studentOut} />} />
            <Route path="/my/applications" element={<Applications onSignedOut={studentOut} />} />
            <Route path="/my/notifications" element={<Notifications onSignedOut={studentOut} onRead={checkStudent} />} />
            <Route path="/my/profile" element={<Profile onSignedOut={studentOut} />} />
          </>}
          {role === 'visitor' && <Route path="/login" element={<StudentLogin onLogin={checkStudent} />} />}
          <Route path="/register/student" element={<Register kind="student" onLogin={checkStudent} />} />
          <Route path="/register/drive" element={<Register kind="drive" />} />
          <Route path="*" element={
            <div className="glass card locked">
              <h1>{role === 'visitor' ? 'Please log in' : 'Page not found'}</h1>
              <p className="muted">{role === 'visitor' ? 'You need to log in to see this page.' : 'Choose a page from the menu.'}</p>
              {role === 'visitor' && <div className="actions"><Link to="/login" className="btn primary">Student login</Link><button className="btn ghost" onClick={() => setLogin(true)}>Admin login</button></div>}
            </div>} />
        </Routes>
      </AnimatePresence>
    </Layout>
  );
}
