import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { getDemoTicketRefs } from '@/lib/storage';
import { usePreferences } from '@/context/PreferencesContext';

const ACTIVE = new Set(['WAITING', 'CALLED', 'SERVING']);

export function MyQueuesButton({ className = '' }: { className?: string }) {
  const { api } = useApp();
  const { t } = usePreferences();
  const [count, setCount] = useState(0);

  const refresh = useCallback(async () => {
    const refs = getDemoTicketRefs();
    if (!refs.length) { setCount(0); return; }
    const results = await Promise.allSettled(refs.map((publicId) => api.getTicket(publicId)));
    setCount(results.reduce((total, result) => total + (result.status === 'fulfilled' && ACTIVE.has(result.value.status) ? 1 : 0), 0));
  }, [api]);

  useEffect(() => {
    void refresh();
    const onChanged = () => { void refresh(); };
    window.addEventListener('smartq:ticket-refs-changed', onChanged);
    window.addEventListener('smartq:ticket-state-changed', onChanged);
    window.addEventListener('storage', onChanged);
    const timer = window.setInterval(onChanged, 15000);
    return () => { window.removeEventListener('smartq:ticket-refs-changed', onChanged); window.removeEventListener('smartq:ticket-state-changed', onChanged); window.removeEventListener('storage', onChanged); window.clearInterval(timer); };
  }, [refresh]);

  return (
    <Link to="/citizen/my-queues" className={`my-queues-button ${className}`.trim()} aria-label={`${t('My Queues')}, ${count} ${t('active')} ${t(count === 1 ? 'queue' : 'queues')}`}>
      <span>{t('My Queues')}</span>
      <span className="my-queues-button__count" aria-live="polite" aria-label={`${count} ${t('active')} ${t('queues')}`}>{count}</span>
    </Link>
  );
}

export default MyQueuesButton;
