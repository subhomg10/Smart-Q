/* Visitor's active tickets and retained terminal history. localStorage stores
   public references only; backend/mock adapter remains authoritative for state. */
import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { errorMessage } from '@/lib/errors';
import { relativeQueueStatus, formatDateTimeShort } from '@/lib/format';
import { smcCatalog } from '@/data/smc-catalog';
import { locationById } from '@/data/smc-locations';
import type { Ticket } from '@/types/domain';
import { QueueLine } from '@/components/ui/queue-line';
import { MyQueuesButton } from '@/components/ui/my-queues-button';
import { usePreferences } from '@/context/PreferencesContext';

const ACTIVE_STATUSES = new Set<Ticket['status']>(['WAITING', 'CALLED', 'SERVING']);
function serviceFor(ticket: Ticket) {
  return smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => ({ service, department })))
    .find(({ service }) => service.id === ticket.serviceId || service.apiServiceRef === ticket.serviceId);
}

export default function CitizenMyQueues() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { api } = useApp();
  const { t } = usePreferences();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [leaving, setLeaving] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    try {
      const loaded = await api.getMyTickets();
      loaded.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setTickets(loaded);
      setError(null);
    } catch (reason) {
      // Keep the previous view on a transient network/authentication failure.
      setError(errorMessage(reason, t('Your queues could not be loaded. Please retry.')));
    } finally {
      setLoading(false);
    }
  }, [api, t]);

  useEffect(() => { void loadTickets(); }, [loadTickets]);
  const activeTickets = useMemo(() => tickets.filter((ticket) => ACTIVE_STATUSES.has(ticket.status)), [tickets]);
  const recentTickets = useMemo(() => tickets.filter((ticket) => !ACTIVE_STATUSES.has(ticket.status)), [tickets]);

  useEffect(() => {
    const unsubscribers = activeTickets.map((ticket) =>
      api.subscribeTicket(ticket.publicId, (updated) => setTickets((current) => {
        const existing = current.find((item) => item.publicId === updated.publicId);
        // Mock subscriptions emit an initial snapshot immediately. Avoid an
        // identical state update, which would otherwise resubscribe forever.
        if (existing && JSON.stringify(existing) === JSON.stringify(updated)) return current;
        return current.map((item) => item.publicId === updated.publicId ? updated : item);
      }), ticket.serviceId, ticket.locationId),
    );
    const poll = window.setInterval(() => { void loadTickets(); }, 10000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void loadTickets();
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      unsubscribers.forEach((unsubscribe) => unsubscribe());
      window.clearInterval(poll);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [api, activeTickets, loadTickets]);

  async function handleLeave(publicId: string) {
    if (!window.confirm(t('Leave this queue? The ticket will be cancelled, and its token number will not be reused.'))) return;
    setLeaving(publicId); setError(null);
    try { await api.cancelTicket(publicId, `leave-${publicId}`); await loadTickets(); }
    catch (reason) { setError(errorMessage(reason, t('Unable to leave queue. Please try again.'))); }
    finally { setLeaving(null); }
  }

  const locationContext = searchParams.get('location');
  const browseUrl = `/citizen/services${locationContext ? `?location=${encodeURIComponent(locationContext)}` : ''}`;
  return <main className="civic-page citizen-queues mx-auto max-w-5xl px-4 py-7 sm:px-6">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><Button variant="outline" size="sm" onClick={() => navigate(browseUrl)}>{`← ${t('Back to services')}`}</Button><div className="flex items-center gap-2"><MyQueuesButton /><Button variant="primary" onClick={() => navigate(browseUrl)}>{t('Join another queue')}</Button></div></div>
    <h1 className="text-2xl font-bold text-slate-900">{t('My Queues')}</h1>
    <p className="mb-5 mt-1 text-sm text-slate-600">{activeTickets.length} {t('of 3 active queue slots used.')} {t('Completed and cancelled tickets remain in your history.')}</p>
    
    {error && <Alert variant="warning" className="mb-4">{error}</Alert>}
    {loading ? <p className="py-16 text-center text-sm text-slate-500" role="status">{t('Loading your tickets…')}</p> : null}
    {!loading && tickets.length === 0 && <Card><CardContent className="py-14 text-center"><p className="font-medium text-slate-800">{t('You have not joined a queue yet.')}</p><p className="mt-1 text-sm text-slate-500">{t('Browse the service catalogue and choose the service you need.')}</p><Button className="mt-4" onClick={() => navigate(browseUrl)}>{t('Browse services')}</Button></CardContent></Card>}
    {activeTickets.length > 0 && <section className="mb-8"><h2 className="mb-3 text-sm font-semibold text-slate-900">{t('Active queues')}</h2><div className="grid gap-4 md:grid-cols-2">{activeTickets.map((ticket) => {
      const mapped = serviceFor(ticket); const location = locationById(ticket.locationId);
      return <Card key={ticket.publicId} className="ticket-card"><CardHeader><div className="flex flex-wrap items-center justify-between gap-2"><Badge variant={ticket.status === 'WAITING' ? 'waiting' : ticket.status === 'CALLED' ? 'called' : 'serving'}>{t(relativeQueueStatus(ticket.status))}</Badge>{ticket.counter && <Badge variant="serving">{ticket.counter.counterName}</Badge>}</div><CardTitle className="font-mono text-2xl">{ticket.tokenLabel}</CardTitle><p className="text-sm font-medium text-slate-800">{ticket.serviceName ?? mapped?.service.name ?? t('Municipal service')}</p><p className="text-xs text-slate-500">{ticket.departmentName ?? mapped?.department.name ?? ''} · {location?.name ?? t('Office to confirm')}</p></CardHeader><CardContent className="space-y-3"><QueueLine ticketNumber={ticket.tokenLabel} peopleAhead={ticket.peopleAhead ?? 0} position={ticket.position} estimatedWaitMinutes={ticket.etaMinutes} counterLabel={ticket.counter?.counterName ?? null} status={ticket.status.toLowerCase() as "waiting" | "called" | "serving" | "completed" | "cancelled" | "skipped"} /><p className="text-xs text-slate-500">{t('Joined')} {formatDateTimeShort(ticket.createdAt)}</p><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => navigate(`/citizen/tickets/${ticket.publicId}`)}>{t('View ticket')}</Button><Button variant="danger" disabled={leaving === ticket.publicId || ticket.status !== 'WAITING'} onClick={() => void handleLeave(ticket.publicId)}>{leaving === ticket.publicId ? t('Leaving…') : t('Leave queue')}</Button></div>{ticket.status !== 'WAITING' && <p className="text-xs text-slate-500">{t('A ticket can only be left while it is WAITING. Contact the operator after it is called.')}</p>}</CardContent></Card>;
    })}</div></section>}
    {recentTickets.length > 0 && <section><h2 className="mb-3 text-sm font-semibold text-slate-900">{t('Recent history')}</h2><div className="overflow-hidden rounded-lg border border-slate-200 bg-white"><div className="divide-y divide-slate-100">{recentTickets.map((ticket) => { const mapped = serviceFor(ticket); return <button key={ticket.publicId} className="flex w-full flex-col gap-2 p-4 text-left hover:bg-slate-50 sm:flex-row sm:items-center sm:justify-between" onClick={() => navigate(`/citizen/tickets/${ticket.publicId}`)}><div><p className="font-mono font-semibold text-slate-900">{ticket.tokenLabel}</p><p className="text-sm text-slate-600">{ticket.serviceName ?? mapped?.service.name ?? t('Municipal service')}</p></div><div className="flex items-center gap-3"><Badge variant={ticket.status === 'COMPLETED' ? 'completed' : ticket.status === 'CANCELLED' ? 'cancelled' : 'skipped'}>{t(relativeQueueStatus(ticket.status))}</Badge><span className="text-xs text-slate-500">{formatDateTimeShort(ticket.updatedAt)}</span></div></button>; })}</div></div></section>}
  </main>;
}
