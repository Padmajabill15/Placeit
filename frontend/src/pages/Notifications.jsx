import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import api from '../api';
import { Page, useLoad } from '../components/ui';

export default function Notifications({ onSignedOut, onRead }) {
  const state = useLoad('/portal/notifications', onSignedOut);
  // Opening the page marks everything as read; the highlight stays until the next visit
  useEffect(() => { if (state.data?.some((n) => !n.is_read)) api.post('/portal/notifications/read').then(onRead).catch(() => {}); }, [state.data]);
  return (
    <Page icon="bell" title="Notifications" state={state}>
      {state.data && !state.data.length && <div className="glass card muted">No notifications yet.</div>}
      <div className="stack">
        {state.data?.map((n) => (
          <Link key={n.notification_id} to={n.link || '/'} className={`glass card note ${n.is_read ? '' : 'unread'}`}>
            <strong>{n.title}</strong><span>{n.message}</span><small className="muted">{n.created_at.slice(0, 10)}</small>
          </Link>
        ))}
      </div>
    </Page>
  );
}
