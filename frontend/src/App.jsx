import { useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import api from './api';
import Layout from './components/Layout';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import EntityPage from './pages/EntityPage';
import Register from './pages/Register';

export default function App() {
  const [meta, setMeta] = useState([]);
  const [error, setError] = useState('');
  const [admin, setAdmin] = useState(null); // null = still checking the session
  const [login, setLogin] = useState(false);
  const location = useLocation();

  useEffect(() => {
    api.get('/session').then((r) => setAdmin(r.data.admin)).catch(() => setAdmin(false));
  }, []);
  // The server sends visitors a shorter menu, so load it again after logging in or out
  useEffect(() => {
    if (admin === null) return undefined;
    let current = true;
    api.get('/meta').then((r) => current && setMeta(r.data))
      .catch(() => current && setError('Cannot reach the server. Please refresh the page in a moment.'));
    return () => { current = false; };
  }, [admin]);

  const signedOut = () => setAdmin(false);
  // Right after logging out the old menu is still loaded, so hide private pages at once
  const visible = admin ? meta : meta.filter((m) => m.public);

  if (error) return <div className="center-msg"><div className="glass card">⚠️ {error}</div></div>;
  if (!meta.length) return <div className="center-msg"><div className="loader" /></div>;

  return (
    <Layout meta={visible} admin={admin} setAdmin={setAdmin} login={login} setLogin={setLogin}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={admin ? <Dashboard meta={visible} onSignedOut={signedOut} /> : <Home onLogin={() => setLogin(true)} />} />
          {visible.map((m) => <Route key={m.key} path={`/${m.key}`} element={<EntityPage meta={m} admin={admin} onSignedOut={signedOut} />} />)}
          <Route path="/register/student" element={<Register kind="student" />} />
          <Route path="/register/drive" element={<Register kind="drive" />} />
          <Route path="*" element={
            <div className="glass card locked">
              <h1>{admin ? 'Page not found' : 'Admin login required'}</h1>
              <p className="muted">{admin ? 'Choose a page from the menu.' : 'Log in as admin to see this page.'}</p>
              {!admin && <button className="btn primary" onClick={() => setLogin(true)}>Admin login</button>}
            </div>} />
        </Routes>
      </AnimatePresence>
    </Layout>
  );
}
