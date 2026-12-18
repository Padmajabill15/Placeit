import { useEffect, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import api from './api';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import EntityPage from './pages/EntityPage';

export default function App() {
  const [meta, setMeta] = useState([]);
  const [error, setError] = useState('');
  const location = useLocation();

  useEffect(() => {
    api.get('/meta').then((r) => setMeta(r.data)).catch(() => setError('Cannot reach the backend. Start it with "npm start" inside the backend folder.'));
  }, []);

  if (error) return <div className="center-msg"><div className="glass card">⚠️ {error}</div></div>;
  if (!meta.length) return <div className="center-msg"><div className="loader" /></div>;

  return (
    <Layout meta={meta}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={location.pathname}>
          <Route path="/" element={<Dashboard meta={meta} />} />
          {meta.map((m) => <Route key={m.key} path={`/${m.key}`} element={<EntityPage meta={m} />} />)}
        </Routes>
      </AnimatePresence>
    </Layout>
  );
}
