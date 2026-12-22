import toast from 'react-hot-toast';
import { Link } from 'react-router-dom';
import api from '../api';
import { Badge, day, isLink, message, Out, Page, useLoad } from '../components/ui';

const steps = { internship: ['Pending', 'Shortlisted', 'Interview', 'Accepted'], drive: ['Registered', 'Shortlisted', 'Interview', 'Selected'] };
const names = { Pending: 'Applied', Registered: 'Applied', Accepted: 'Selected' };

export default function Applications({ onSignedOut }) {
  const state = useLoad('/portal/home', onSignedOut);
  const send = async (url, body, question) => {
    if (question && !window.confirm(question)) return;
    try { const r = await api.post(url, body); toast.success(r.data.message); } catch (e) { toast.error(message(e)); }
    state.load();
  };
  const d = state.data;
  return (
    <Page icon="file-text" title="My Applications" state={state}>
      {d && !d.applications.length && <div className="glass card muted">You have not applied yet. <Link to="/opportunities" className="link">Browse opportunities</Link></div>}
      <div className="stack">
        {d?.applications.map((a) => {
          const list = steps[a.kind], at = list.indexOf(a.status), same = (x) => x.job_id === a.job_id && (x.kind || a.kind) === a.kind;
          const interviews = d.interviews.filter(same), offer = a.kind === 'drive' && d.offers.find(same), record = a.kind === 'internship' && d.records.find(same);
          return (
            <article key={a.kind + a.job_id} className="glass card">
              <div className="item row"><div><h3>{a.title}</h3><p className="muted">{a.company_name} · {a.kind === 'drive' ? 'Placement' : 'Internship'} · Applied {day(a.applied_on)}</p></div>
                <div className="actions">{a.apply_link && <Out href={a.apply_link}>Company form</Out>}
                  {at === 0 && <button className="btn ghost" onClick={() => send('/portal/withdraw', { kind: a.kind, id: a.job_id }, `Withdraw your application for ${a.title}?`)}>Withdraw</button>}</div></div>
              {a.status === 'Rejected' ? <p><Badge>Rejected</Badge> <span className="muted">Not selected this time. Keep applying!</span></p>
                : <ol className="steps">{list.map((s, i) => <li key={s} className={i <= at ? 'on' : ''} aria-current={i === at ? 'step' : undefined}>{names[s] || s}</li>)}</ol>}
              {interviews.map((i) => (
                <div key={i.interview_id} className="item sub"><span><strong>{i.round_name}</strong> · {day(i.interview_date)} at {i.interview_time} · {i.mode} <Badge>{i.result}</Badge></span>
                  {i.result === 'Scheduled' && (isLink(i.place) ? <Out href={i.place}>Join online</Out> : <span className="muted">Venue: {i.place}</span>)}
                  {i.note && <span className="pre muted">{i.note}</span>}</div>
              ))}
              {offer && <div className="item sub row"><span><strong>Offer: {offer.offered_package} LPA</strong> · {day(offer.offer_date)} <Badge>{offer.offer_status}</Badge></span>
                {offer.offer_status === 'Offered' && <span className="actions">
                  <button className="btn primary" onClick={() => send('/portal/offer', { id: offer.offer_id, answer: 'Accepted' }, `Accept the offer from ${a.company_name}? You cannot change this later.`)}>Accept</button>
                  <button className="btn ghost" onClick={() => send('/portal/offer', { id: offer.offer_id, answer: 'Declined' }, `Decline the offer from ${a.company_name}? You cannot change this later.`)}>Decline</button></span>}</div>}
              {record && <div className="item sub"><span><strong>Internship period</strong> · {day(record.start_date)} to {day(record.end_date)} <Badge>{record.completion_status}</Badge></span></div>}
            </article>
          );
        })}
      </div>
    </Page>
  );
}
