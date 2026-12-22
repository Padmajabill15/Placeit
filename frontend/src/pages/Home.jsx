import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import api, { Icon } from '../api';

const services = [
  { icon: 'award', to: '/internship', link: 'View internships', title: 'Internships', text: 'Internship roles with their stipend, duration and deadline, from application to completion.' },
  { icon: 'target', to: '/placement_drive', link: 'View drives', title: 'Placement Drives', text: 'Company drives with the job role, package and the CGPA needed to take part.' },
  { icon: 'check-square', to: '/register/drive', link: 'Register for a drive', title: 'Drive Registration', text: 'Registered students can sign up for an upcoming placement drive.' },
  { icon: 'gift', to: '/placement_offer', link: 'View offers', title: 'Placement Offers', text: 'Offers are recorded and followed until they are accepted or declined.' },
];

// Public home page: no student, coordinator or placement data here
export default function Home() {
  const [companies, setCompanies] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api.get('/company').then((r) => setCompanies(r.data)).catch((e) => setError(e.response?.data?.message || 'Could not load companies'));
  }, []);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <div className="hero glass">
        <div><h1>Welcome to PlaceIt 👋</h1><p>Find internships and placements, apply, and track every step in one place.</p></div>
        <div className="actions">
          <Link to="/register/student" className="btn primary">Create student account</Link>
        </div>
      </div>

      <h2 className="section-title">How it works</h2>
      <ol className="glass card steps how">{['Create your account', 'Find jobs you qualify for', 'Apply and get shortlisted', 'Attend interviews', 'Accept your offer'].map((x) => <li key={x} className="on">{x}</li>)}</ol>

      <h2 className="section-title">Our Services</h2>
      <div className="charts">
        {services.map((s) => (
          <div key={s.title} className="glass card service">
            <div className="stat-icon"><Icon name={s.icon} /></div>
            <h3>{s.title}</h3>
            <p className="muted">{s.text}</p>
            {s.to && <Link to={s.to} className="btn ghost">{s.link}</Link>}
          </div>
        ))}
      </div>

      <div className="section-title row"><h2>Companies</h2><Link to="/company" className="btn ghost">View all</Link></div>
      {error ? <div className="glass card" role="alert">⚠️ {error}</div>
        : !companies ? <div className="loader" />
        : !companies.length ? <div className="glass card muted">No companies added yet.</div>
        : <div className="stats-grid">
            {companies.slice(0, 8).map((c) => (
              <div key={c.company_id} className="stat glass">
                <div className="stat-icon"><Icon name="briefcase" /></div>
                <div><strong>{c.company_name}</strong><small>{c.location}</small></div>
              </div>
            ))}
          </div>}
    </motion.div>
  );
}
