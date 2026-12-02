/* Ticket status detail page. Queue state comes from the API/mock adapter;
   the timer is display-only and never modifies queue state locally. */
import { useEffect, useMemo, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { errorMessage } from '@/lib/errors';
import { formatMinutes, durationBetweenPrecise, formatDateTimeShort, relativeQueueStatus } from '@/lib/format';
import { smcCatalog } from '@/data/smc-catalog';
import { locationById } from '@/data/smc-locations';
import type { Ticket } from '@/types/domain';
import { WaitingQueueAnimation } from '@/components/ui/waiting-queue-animation';
import { MyQueuesButton } from '@/components/ui/my-queues-button';
import { usePreferences } from '@/context/PreferencesContext';

export default function CitizenTicket() {
  const { publicId = '' } = useParams();
  const navigate = useNavigate();
  const { api } = useApp();
  const { t } = usePreferences();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [clock, setClock] = useState(Date.now());

  useEffect(() => {
    if (!publicId) { setLoading(false); return; }
    let active = true;
    let hasLoaded = false;
    let subscriptionStarted = false;
    let unsubscribe: (() => void) | undefined;

    const refreshTicket = async (initial = false) => {
      try {
        const current = await api.getTicket(publicId);
        if (!active) return;
        hasLoaded = true;
        setTicket(current);
        setError(null);
        // WebSocket events provide immediate updates; periodic refresh is the
        // fallback for mobile sleep, dropped connections, or network changes.
        if (!subscriptionStarted) {
          subscriptionStarted = true;
          unsubscribe = api.subscribeTicket(
            publicId,
            (updated) => { if (active) setTicket(updated); },
            current.serviceId,
            current.locationId,
          );
        }
      } catch (reason) {
        if (active && (!hasLoaded || initial)) {
          setError(errorMessage(reason, t('Failed to load ticket.')));
        }
      } finally {
        if (active && initial) setLoading(false);
      }
    };

    void refreshTicket(true);
    const clockTimer = window.setInterval(() => setClock(Date.now()), 1000);
    const refreshTimer = window.setInterval(() => { void refreshTicket(); }, 10000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        setClock(Date.now());
        void refreshTicket();
      }
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);

    return () => {
      active = false;
      unsubscribe?.();
      window.clearInterval(clockTimer);
      window.clearInterval(refreshTimer);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [api, publicId, t]);

  const mapped = useMemo(() => ticket ? smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => ({ department, service })))
    .find(({ service }) => service.id === ticket.serviceId || service.apiServiceRef === ticket.serviceId) : undefined, [ticket]);
  const office = ticket ? locationById(ticket.locationId) : undefined;
  const browseUrl = ticket?.locationId ? `/citizen/services?location=${encodeURIComponent(ticket.locationId)}` : '/citizen/services';

  async function leaveQueue() {
    if (!publicId || !ticket || ticket.status !== 'WAITING') return;
    if (!window.confirm(t('Leave this queue? The ticket will be cancelled, and its token number will not be reused.'))) return;
    setLeaving(true); setError(null);
    try { const updated = await api.cancelTicket(publicId, `leave-${publicId}`); setTicket(updated); navigate('/citizen/my-queues'); }
    catch (reason) { setError(errorMessage(reason, t('Unable to leave queue.'))); }
    finally { setLeaving(false); }
  }

  if (!ticket) return <main className="mx-auto max-w-2xl p-6">{loading ? <p className="py-20 text-center text-sm text-slate-500" role="status">{t('Loading ticket…')}</p> : <Alert variant="error">{error ?? t('Ticket not found.')}</Alert>}</main>;
  const steps = [
    { label: t('Joined queue'), ts: ticket.createdAt },
    { label: t('Called to counter'), ts: ticket.calledAt },
    { label: t('Service started'), ts: ticket.startedAt },
    { label: t('Service completed'), ts: ticket.completedAt },
    { label: ticket.status === 'CANCELLED' ? t('Ticket cancelled') : t('Ticket skipped'), ts: ticket.cancelledAt ?? ticket.skippedAt },
  ].filter((step) => step.ts);
  const waitingEndedAt = ticket.calledAt ?? ticket.skippedAt ?? ticket.cancelledAt ?? ticket.startedAt
    ?? ticket.completedAt ?? (ticket.status === 'WAITING' ? null : ticket.updatedAt);
  const elapsedWaiting = durationBetweenPrecise(ticket.createdAt, waitingEndedAt, clock) ?? '—';
  const serviceEndedAt = ticket.completedAt ?? ticket.skippedAt ?? ticket.cancelledAt
    ?? (ticket.status === 'SERVING' ? null : ticket.startedAt ? ticket.updatedAt : null);
  const serviceElapsed = ticket.startedAt ? durationBetweenPrecise(ticket.startedAt, serviceEndedAt, clock) : null;
  return <main className="civic-page citizen-ticket mx-auto max-w-3xl px-4 py-7 sm:px-6">
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><Button variant="outline" size="sm" onClick={() => navigate('/citizen/my-queues')}>{`← ${t('Back to My Queues')}`}</Button><MyQueuesButton /></div>
    {error && <Alert variant="error" className="mb-4">{error}</Alert>}
    <Card className="ticket-detail-card"><CardHeader><div className="mb-2 flex flex-wrap items-center gap-2"><Badge variant={ticket.status === 'WAITING' ? 'waiting' : ticket.status === 'CALLED' ? 'called' : ticket.status === 'SERVING' ? 'serving' : ticket.status === 'COMPLETED' ? 'completed' : ticket.status === 'CANCELLED' ? 'cancelled' : 'skipped'}>{t(relativeQueueStatus(ticket.status))}</Badge>{ticket.counter && <Badge variant="serving">{ticket.counter.counterName}</Badge>}</div><CardTitle className="font-mono text-4xl">{ticket.tokenLabel}</CardTitle><p className="text-sm font-medium text-slate-800">{ticket.serviceName ?? mapped?.service.name ?? t('Municipal service')}</p><p className="text-xs text-slate-500">{ticket.departmentName ?? mapped?.department.name ?? ''}{office ? ` · ${office.name}` : ''}</p></CardHeader>
      <CardContent className="space-y-6"><div className="grid gap-3 sm:grid-cols-3"><div className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="text-xs uppercase tracking-wide text-slate-500">{t('Queue position')}</p><p className="mt-1 text-3xl font-semibold">{ticket.position ?? '—'}</p></div><div className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="text-xs uppercase tracking-wide text-slate-500">{t('People ahead')}</p><p className="mt-1 text-3xl font-semibold">{ticket.peopleAhead ?? '—'}</p></div><div className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="text-xs uppercase tracking-wide text-slate-800">{t('Estimated queue wait')}</p><p className="mt-1 text-3xl font-semibold text-slate-950">{formatMinutes(ticket.etaMinutes)}</p><p className="mt-1 text-xs text-slate-800">{t('Estimate only, not a guaranteed time.')}</p></div></div>
        <section className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg border border-slate-200 p-4"><h2 className="mb-2 text-sm font-semibold">{t('Time information')}</h2><dl className="space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-slate-500">{t('Time spent waiting')}</dt><dd className="font-medium">{elapsedWaiting}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">{t('Service duration')}</dt><dd className="font-medium">{serviceElapsed ?? t('Not started')}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">{t('Expected service duration')}</dt><dd className="font-medium">{mapped?.service.avgServiceMinutes ? `${mapped.service.avgServiceMinutes} min` : t('Not specified')}</dd></div></dl><span className="sr-only">{t('Timer refreshed at')} {new Date(clock).toLocaleTimeString()}</span></div><div className="rounded-lg border border-slate-200 p-4"><h2 className="mb-2 text-sm font-semibold">{t('Ticket details')}</h2><dl className="space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-slate-500">{t('Joined')}</dt><dd className="text-right font-medium">{formatDateTimeShort(ticket.createdAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">{t('Last updated')}</dt><dd className="text-right font-medium">{formatDateTimeShort(ticket.updatedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">{t('Assigned counter')}</dt><dd className="text-right font-medium">{ticket.counter?.counterName ?? t('Not assigned')}</dd></div></dl></div></section>
        {ticket.status === 'WAITING' && <WaitingQueueAnimation />}
        <section><h2 className="mb-3 text-sm font-semibold">{t('Status timeline')}</h2><ol className="space-y-3">{steps.map((step, index) => <li key={step.label} className="flex gap-3"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-semibold text-slate-900">{index + 1}</span><div><p className="text-sm font-medium text-slate-800">{step.label}</p><p className="text-xs text-slate-500">{formatDateTimeShort(step.ts)}</p></div></li>)}</ol></section>
        {ticket.status === 'WAITING' && <section className="ticket-actions border-t border-slate-100 pt-4"><div className="ticket-actions__row"><div><Button variant="danger" disabled={leaving} onClick={() => void leaveQueue()}>{leaving ? t('Leaving queue…') : t('Leave Queue')}</Button><p className="mt-2 text-xs text-slate-500">{t('Leaving removes you from this waiting line. The issued token number is never reused.')}</p></div><Link to={browseUrl} className="join-another-queue-button">{t('Join another queue')} <span aria-hidden="true">→</span></Link></div></section>}
        {(ticket.status === 'CALLED' || ticket.status === 'SERVING') && <Alert variant="info">{t('Your ticket has been called or service has started. Please speak to the assigned counter operator if you cannot attend.')}</Alert>}
      </CardContent>
    </Card>
  </main>;
}
