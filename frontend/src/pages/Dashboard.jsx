import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import api, { Icon } from '../api';

function CountUp({ to }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let i = 0; const steps = 30;
    const id = setInterval(() => { i++; setN(Math.round((to * i) / steps)); if (i >= steps) clearInterval(id); }, 25);
    return () => clearInterval(id);
  }, [to]);
  return <>{n}</>;
}

function Bars({ title, data }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <div className="glass card">
      <h3>{title}</h3>
      {!data.length && <p className="muted">No data yet</p>}
      {data.map((d, i) => (
        <div key={d.label} className="bar-row">
          <span>{d.label}</span>
          <div className="bar"><motion.div className="fill" initial={{ width: 0 }} animate={{ width: `${(d.n / max) * 100}%` }} transition={{ delay: 0.2 + i * 0.1, duration: 0.8 }} /></div>
          <b>{d.n}</b>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard({ meta, onSignedOut }) {
  const [s, setS] = useState(null);
  useEffect(() => { api.get('/stats').then((r) => setS(r.data)).catch((e) => {
    if (e.response?.status === 401) onSignedOut();
    else setS({ error: e.response?.data?.message || 'Could not load the dashboard' });
  }); }, []);
  if (!s) return <div className="loader" />;
  if (s.error) return <div className="glass card">⚠️ {s.error}</div>;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="hero glass">
        <div><h1>Welcome back 👋</h1><p>Track students, internships, drives and offers in one place.</p></div>
        <div className="hero-stats">
          <div><small>Highest Package</small><b>{s.pkg.maxPkg ?? 0} LPA</b></div>
          <div><small>Average Package</small><b>{s.pkg.avgPkg ?? 0} LPA</b></div>
        </div>
      </div>
      <div className="glass card notice todo">
        <strong>Needs your attention</strong>
        <Link to="/applicants" className="link">{s.todo.review} to review</Link>
        <Link to="/interview" className="link">{s.todo.interviews} upcoming interviews</Link>
        <Link to="/interview" className="link">{s.todo.results} interview results to enter</Link>
        <Link to="/student" className="link">{s.todo.cgpa} CGPAs to verify</Link>
      </div>
      <div className="stats-grid">
        {meta.map((m, i) => (
          <motion.div key={m.key} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.05 }} whileHover={{ y: -6 }}>
            <Link to={`/${m.key}`} className="stat glass">
              <div className="stat-icon"><Icon name={m.icon} /></div>
              <div><b><CountUp to={s.counts[m.key] ?? 0} /></b><small>{m.title}</small></div>
            </Link>
          </motion.div>
        ))}
      </div>
      <div className="charts">
        <Bars title="Applications by Status" data={s.appStatus} />
        <Bars title="Offers by Status" data={s.offerStatus} />
        <Bars title="Most Active Companies" data={s.topCompanies} />
      </div>
    </motion.div>
  );
}
