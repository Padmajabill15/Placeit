import { Link } from 'react-router-dom';
import { Icon } from '../api';
import { Badge, day, isLink, Out, Page, useLoad } from '../components/ui';

export default function StudentHome({ onSignedOut }) {
  const state = useLoad('/portal/home', onSignedOut);
  const d = state.data;
  if (!d) return <Page state={state} />;
  const upcoming = d.interviews.filter((i) => i.result === 'Scheduled' && i.interview_date >= d.today);
  const waiting = d.offers.filter((o) => o.offer_status === 'Offered');
  const active = d.applications.filter((a) => a.status !== 'Rejected');
  const tiles = [
    ['file-text', d.applications.length, 'Applications', '/my/applications'], ['calendar', upcoming.length, 'Upcoming interviews', '/my/applications'],
    ['gift', d.offers.length, 'Offers', '/my/applications'],
  ];

  return (
    <Page>
      <div className="hero glass">
        <div><h1>Hi {d.name} 👋</h1><p>{waiting.length ? 'You have an offer waiting for your answer.' : upcoming.length ? `Your next interview is on ${day(upcoming[0].interview_date)}.` : 'Find your next internship or placement.'}</p></div>
        <Link to={waiting.length ? '/my/applications' : '/opportunities'} className="btn primary">{waiting.length ? 'Answer your offer' : 'Browse opportunities'}</Link>
      </div>
      {!d.profileDone && <div className="glass card notice">Add your skills and resume link so companies can review you. <Link to="/my/profile" className="link">Complete your profile</Link></div>}
      <div className="stats-grid">
        {tiles.map(([icon, n, label, to]) => (
          <Link key={label} to={to} className="stat glass"><div className="stat-icon"><Icon name={icon} /></div><div><b>{n}</b><small>{label}</small></div></Link>
        ))}
      </div>
      <div className="charts">
        <section className="glass card"><h3>Upcoming interviews</h3>
          {!upcoming.length && <p className="muted">Nothing scheduled yet.</p>}
          {upcoming.map((i) => (
            <div key={i.interview_id} className="item"><strong>{i.title} · {i.company_name}</strong>
              <span>{i.round_name}, {day(i.interview_date)} at {i.interview_time}</span>
              {isLink(i.place) ? <Out href={i.place}>Join online</Out> : <span className="muted">{i.mode}: {i.place}</span>}
            </div>
          ))}
        </section>
        <section className="glass card"><h3>In progress</h3>
          {!active.length && <p className="muted">You have not applied yet.</p>}
          {active.slice(0, 5).map((a) => <div key={a.kind + a.job_id} className="item row"><span><strong>{a.title}</strong><br /><span className="muted">{a.company_name}</span></span><Badge>{a.status}</Badge></div>)}
        </section>
        <section className="glass card"><h3>Announcements</h3>
          {!d.announcements.length && <p className="muted">No announcements.</p>}
          {d.announcements.map((a) => (
            <div key={a.announcement_id} className="item"><strong>{a.title}</strong><span className="muted">{day(a.posted_on)}</span><span className="pre">{a.message}</span>{a.link && <Out href={a.link}>Open link</Out>}</div>
          ))}
        </section>
      </div>
    </Page>
  );
}
