/* Operator queue workstation. Always operates the exact location + counter
   selected in the previous step. Admin actions use internal ticket IDs. */
import { OperatorNav } from '@/features/operator/components/OperatorNav';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { errorMessage } from '@/lib/errors';
import { formatMinutes, formatDateTimeShort, minutesAgo } from '@/lib/format';
import { smcCatalog } from '@/data/smc-catalog';
import { locationById, HEAD_OFFICE_ID } from '@/data/smc-locations';
import { getDemoWorkstation } from '@/lib/storage';
import type { Counter, Ticket } from '@/types/domain';

type QueueData = { counters: Counter[]; tickets: Ticket[] };
const terminal = new Set(['COMPLETED', 'CANCELLED', 'SKIPPED']);

export default function OperatorQueue() {
  const { serviceId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { api, dataMode } = useApp();
  const saved = getDemoWorkstation();
  const locationId = HEAD_OFFICE_ID;
  const counterId = params.get('counterId') || saved?.counterId || '';
  const [queue, setQueue] = useState<QueueData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const service = useMemo(() => smcCatalog.departments.flatMap((department) => department.citizenServices).find((item) => item.id === serviceId), [serviceId]);
  const department = useMemo(() => smcCatalog.departments.find((item) => item.id === service?.departmentId), [service]);
  const location = locationById(locationId);
  const requestedApiServiceId = params.get('apiServiceId') || saved?.apiServiceId;
  const serviceRef = service && api.mode === 'api' ? (requestedApiServiceId || service.apiServiceRef || service.id) : service?.id ?? serviceId;
  const selectedCounter = queue?.counters.find((counter) => counter.counterId === counterId) ?? null;
  const currentTicket = queue?.tickets.find((ticket) => ticket.counter?.counterId === counterId && (ticket.status === 'CALLED' || ticket.status === 'SERVING')) ?? null;
  const waiting = queue?.tickets.filter((ticket) => ticket.status === 'WAITING').sort((a, b) => (a.createdAt > b.createdAt ? 1 : -1)) ?? [];
  const calledServing = queue?.tickets.filter((ticket) => ticket.counter?.counterId === counterId && (ticket.status === 'CALLED' || ticket.status === 'SERVING')) ?? [];
  const called = calledServing.filter((ticket) => ticket.status === 'CALLED');
  const serving = calledServing.filter((ticket) => ticket.status === 'SERVING');
  const refresh = useCallback(async () => {
    if (!serviceRef || !locationId) return;
    const latest = await api.getAdminQueue(serviceRef, locationId);
    setQueue(latest);
    setLastUpdated(new Date().toISOString());
  }, [api, locationId, serviceRef]);

  useEffect(() => {
    if (!service || !locationId || !counterId) {
      setLoading(false);
      setError('Select a valid Head Office service and physical counter before opening the queue.');
      return;
    }
    let active = true;
    let unsubscribeQueue: (() => void) | undefined;
    let unsubscribeCounter: (() => void) | undefined;
    const load = async () => {
      try {
        const latest = await api.getAdminQueue(serviceRef, locationId);
        if (!active) return;
        setQueue(latest);
        if (!latest.counters.some((counter) => counter.counterId === counterId)) {
          setError('The selected counter is not part of this office and service. Please select a workstation again.');
        }
        setLastUpdated(new Date().toISOString());
        unsubscribeQueue = api.subscribeQueue(serviceRef, () => { void refresh().catch((reason) => active && setError(errorMessage(reason, 'Could not refresh the queue.'))); }, locationId);
        unsubscribeCounter = api.subscribeCounter(serviceRef, (updatedCounter) => {
          if (!active) return;
          setQueue((current) => current ? {
            ...current,
            counters: current.counters.map((counter) => counter.counterId === updatedCounter.counterId ? updatedCounter : counter),
          } : current);
        }, locationId);
      } catch (reason) {
        if (active) setError(errorMessage(reason, 'Unable to load the selected queue.'));
      } finally { if (active) setLoading(false); }
    };
    void load();
    const poll = window.setInterval(() => {
      void refresh().catch((reason) => {
        if (active) setError(errorMessage(reason, 'Could not refresh the queue.'));
      });
    }, 10000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refresh().catch(() => { /* retain the last good operator snapshot */ });
      }
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      unsubscribeQueue?.();
      unsubscribeCounter?.();
      window.clearInterval(poll);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [api, service, serviceRef, locationId, counterId, refresh]);

  async function runAction(label: string, action: () => Promise<unknown>) {
    if (actionLoading) return;
    setActionLoading(label); setError(null);
    try {
      await action();
      await refresh();
    } catch (reason) {
      setError(errorMessage(reason, `${label} failed.`));
      // A 409 / concurrent update may mean the local snapshot is stale.
      try { await refresh(); } catch { /* retain original action error */ }
    } finally { setActionLoading(null); }
  }
  function adminId(ticket: Ticket): string | null {
    if (!ticket.ticketId && api.mode === 'api') return null;
    return ticket.ticketId ?? ticket.publicId;
  }

  if (loading) return <main className="mx-auto max-w-6xl p-6 text-center text-slate-500" role="status">Loading selected workstation…</main>;
  if (!queue || !service || !selectedCounter) return <main className="mx-auto max-w-2xl p-6"><OperatorNav /><Alert variant="error">{error ?? 'Workstation could not be loaded.'}</Alert><Button className="mt-4" variant="outline" onClick={() => navigate('/admin/workstation')}>Select workstation</Button></main>;

  const currentTicketId = currentTicket ? adminId(currentTicket) : null;
  const paused = Boolean(selectedCounter.isPaused);
  const hasPrevious = Boolean(queue?.tickets.some((ticket) => ticket.status === 'COMPLETED' && ticket.counter?.counterId === counterId));

  async function advanceQueue() {
    if (!serviceRef) throw new Error('The selected service could not be resolved.');
    if (currentTicket) {
      const id = adminId(currentTicket);
      if (!id) throw new Error('The active ticket is missing its internal ticket ID.');
      if (currentTicket.status === 'CALLED') await api.startTicket(id, counterId);
      await api.completeTicket(id);
    }
    if (waiting.length > 0) {
      const next = waiting[0];
      await api.callNext(
        serviceRef,
        counterId,
        `call-next-${locationId}-${serviceRef}-${counterId}-${next.publicId}-${Date.now()}`,
        locationId,
      );
    }
  }

  return <main className="operator-page mx-auto max-w-6xl px-4 py-7 sm:px-6">
    <OperatorNav />
    <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><div className="mb-2 flex flex-wrap gap-2"><Badge variant="info">{location?.name ?? 'SMC Head Office'}</Badge><Badge variant="info">{department?.name ?? ''}</Badge><Badge variant="info">{service.name}</Badge></div><h1 className="text-2xl font-bold text-slate-900">{selectedCounter.name}</h1><p className="mt-1 text-xs text-slate-500">Last refreshed: {lastUpdated ? formatDateTimeShort(lastUpdated) : '—'}</p></div><Link to="/admin/workstation"><Button variant="outline" size="sm">Switch workstation</Button></Link></div>
    {error && <Alert variant="error" className="mb-5">{error}</Alert>}
    <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Waiting</p><p className="mt-1 text-3xl font-semibold">{waiting.length}</p></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">This counter</p><p className="mt-1 text-3xl font-semibold">{currentTicket ? currentTicket.tokenLabel : '—'}</p><p className="text-xs text-slate-500">{currentTicket?.status ?? selectedCounter.status}</p></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Available counters</p><p className="mt-1 text-3xl font-semibold">{queue.counters.filter((counter) => counter.status === 'AVAILABLE' && !counter.isPaused).length}</p></CardContent></Card><Card><CardContent className="p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Called / serving here</p><p className="mt-1 text-3xl font-semibold">{called.length + serving.length}</p></CardContent></Card></div>
    <div className="grid gap-5 lg:grid-cols-[1.4fr_0.8fr]">
      <Card><CardHeader><CardTitle>Waiting line · {waiting.length}</CardTitle></CardHeader><CardContent>{waiting.length ? <div className="divide-y divide-slate-100">{waiting.map((ticket) => <div key={ticket.publicId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"><div className="flex items-center gap-4"><span className="w-8 text-center font-mono text-sm text-slate-500">{ticket.position ?? '—'}</span><div><p className="font-semibold text-slate-900">{ticket.tokenLabel}</p><p className="text-xs text-slate-500">{ticket.peopleAhead ?? 0} ahead · joined {formatDateTimeShort(ticket.createdAt)}</p></div></div><div className="flex items-center gap-3"><span className="text-xs text-slate-600">{formatMinutes(ticket.etaMinutes)} estimated</span><Button size="sm" variant="danger" disabled={Boolean(actionLoading) || (api.mode === 'api' && !ticket.ticketId)} onClick={() => { const id = adminId(ticket); if (id) void runAction('Cancel ticket', () => api.adminCancelTicket(id)); }}>Cancel</Button></div></div>)}</div> : <p className="py-8 text-center text-sm text-slate-500">No visitors are waiting at this service.</p>}</CardContent></Card>
      <Card><CardHeader><div className="flex items-center justify-between gap-2"><CardTitle>Counter controls</CardTitle><Badge variant={selectedCounter.status === 'AVAILABLE' ? 'available' : selectedCounter.status === 'OCCUPIED' ? 'occupied' : 'offline'}>{selectedCounter.status}{paused ? ' · PAUSED' : ''}</Badge></div></CardHeader><CardContent className="space-y-3"><div className="rounded-lg border border-slate-200 bg-slate-50 p-4"><p className="text-xs uppercase tracking-wide text-slate-500">Current visitor</p><p className="mt-2 font-mono text-3xl font-bold">{currentTicket?.tokenLabel ?? '—'}</p>{currentTicket && <><Badge className="mt-2" variant={currentTicket.status === 'SERVING' ? 'serving' : 'called'}>{currentTicket.status}</Badge><p className="mt-2 text-xs text-slate-500">{currentTicket.startedAt ? `Service started ${minutesAgo(currentTicket.startedAt)} ago` : `Called ${currentTicket.calledAt ? formatDateTimeShort(currentTicket.calledAt) : ''}`}</p></>}</div>
        <div className="counter-primary-actions">
          <Button className="w-full" variant="primary" disabled={Boolean(actionLoading) || paused || selectedCounter.status === 'OFFLINE' || (!currentTicket && selectedCounter.status !== 'AVAILABLE') || (waiting.length === 0 && !currentTicket)} onClick={() => runAction('Call next', advanceQueue)}>{actionLoading === 'Call next' ? 'Calling…' : 'Call Next'}</Button>
          <Button className="w-full" variant="secondary" disabled={Boolean(actionLoading) || !currentTicketId || currentTicket?.status !== 'CALLED'} onClick={() => currentTicketId && runAction('Skip ticket', () => api.skipTicket(currentTicketId))}>{actionLoading === 'Skip ticket' ? 'Skipping…' : 'Skip'}</Button>
        </div>
        <Button className="w-full" variant="outline" disabled={Boolean(actionLoading) || dataMode !== 'mock' || currentTicket?.status === 'SERVING' || (!currentTicket && selectedCounter.status !== 'AVAILABLE') || selectedCounter.status === 'OFFLINE' || paused || !hasPrevious} disabledReason={dataMode !== 'mock' ? 'Previous-customer recall is not yet supported by the connected backend.' : currentTicket?.status === 'SERVING' ? 'Finish the customer currently being served before recalling the previous customer.' : !hasPrevious ? 'No previously completed customer is available for this counter.' : 'Bring the counter online and resume it before recalling a customer.'} onClick={() => runAction('Recall previous', () => api.recallPrevious(serviceRef, counterId, locationId))}>{actionLoading === 'Recall previous' ? 'Recalling…' : 'Previous'}</Button>
        {dataMode === 'api' && <p className="text-xs leading-5 text-slate-500">Previous-customer recall will become available when the backend adds a recall endpoint.</p>}
        {dataMode === 'mock' && currentTicket?.status === 'CALLED' && <p className="text-xs leading-5 text-slate-500">Previous returns the newly called visitor to the waiting line and recalls the last completed visitor.</p>}
        <div className="border-t border-slate-200 pt-3"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Counter availability</p><div className="flex flex-wrap gap-2"><Button className="flex-1" variant="outline" disabled={Boolean(actionLoading) || selectedCounter.status !== 'AVAILABLE' || paused || Boolean(currentTicket)} onClick={() => runAction('Mark counter offline', () => api.updateCounter(counterId, { status: 'OFFLINE' }))}>Mark Offline</Button><Button className="flex-1" variant="outline" disabled={Boolean(actionLoading) || selectedCounter.status !== 'OFFLINE' || Boolean(currentTicket)} onClick={() => runAction('Bring counter online', () => api.updateCounter(counterId, { status: 'AVAILABLE' }))}>Bring Online</Button></div>{currentTicket && <p className="mt-2 text-xs text-slate-500">Use Call Next to complete the current visitor and advance the queue before changing availability.</p>}</div>
        <div className="border-t border-slate-200 pt-3"><p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Counter pause controls</p><div className="flex gap-2"><Button className="flex-1" variant="outline" disabled={Boolean(actionLoading) || dataMode !== 'mock' || paused || selectedCounter.status === 'OFFLINE'} onClick={() => runAction('Pause counter', () => api.pauseCounter(counterId))}>Pause</Button><Button className="flex-1" variant="outline" disabled={Boolean(actionLoading) || dataMode !== 'mock' || !paused} onClick={() => runAction('Resume counter', () => api.resumeCounter(counterId))}>Resume</Button></div>{dataMode === 'api' && <p className="mt-2 text-xs text-slate-500">Pause and Resume are not yet available from the connected backend.</p>}</div>
      </CardContent></Card>
    </div>
    {api.mode === 'api' && currentTicket && !currentTicket.ticketId && <Alert variant="warning" className="mt-4">The API response is missing the internal ticket_id required for operator actions. Ask Subhom to expose ticket_id in the admin queue response.</Alert>}
    {queue.tickets.some((ticket) => terminal.has(ticket.status)) && <Card className="mt-6"><CardHeader><CardTitle>Recent ticket history</CardTitle></CardHeader><CardContent><div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{queue.tickets.filter((ticket) => terminal.has(ticket.status)).slice(-9).reverse().map((ticket) => <div key={ticket.publicId} className="flex items-center justify-between rounded border border-slate-100 p-3"><div><p className="font-mono font-semibold">{ticket.tokenLabel}</p><p className="text-xs text-slate-500">{formatDateTimeShort(ticket.updatedAt)}</p></div><Badge variant={ticket.status === 'COMPLETED' ? 'completed' : ticket.status === 'CANCELLED' ? 'cancelled' : 'skipped'}>{ticket.status}</Badge></div>)}</div></CardContent></Card>}
  </main>;
}
