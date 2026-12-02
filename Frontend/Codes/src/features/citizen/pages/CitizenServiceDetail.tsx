/* Head Office service detail and queue registration. The prototype location is fixed. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { formatMinutes } from '@/lib/format';
import { errorMessage } from '@/lib/errors';
import { getDemoTicketRefs } from '@/lib/storage';
import { HEAD_OFFICE_ID, locationById } from '@/data/smc-locations';
import { smcCatalog } from '@/data/smc-catalog';
import type { QueueSnapshot, ServiceWithMeta } from '@/types/domain';
import { usePreferences } from '@/context/PreferencesContext';
import { enableQueueNotifications, notifyTicketJoined } from '@/services/pushNotifications';

const activeStatuses = new Set(['WAITING', 'CALLED', 'SERVING']);

export default function CitizenServiceDetail() {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { api, dataMode } = useApp();
  const { t } = usePreferences();
  const [service, setService] = useState<ServiceWithMeta | null>(null);
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapshotLoading, setSnapshotLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [joinLoading, setJoinLoading] = useState(false);
  const joinRequestKey = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.getServices().then((rows) => {
      if (!active) return;
      const live = rows.find((row) => row.service.slug === slug || row.service.id === slug);
      if (live) {
        setService(live);
        return;
      }
      // Preserve an informational catalogue entry when the backend does not
      // publish it as an active service. It remains non-queueable in API mode.
      const local = smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => ({ department, service })))
        .find(({ service }) => service.slug === slug || service.id === slug);
      if (!local) { setService(null); return; }
      const locations = local.service.locationIds.map((id) => locationById(id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
      setService({
        service: { ...local.service, queueEnabled: dataMode === 'mock' && local.service.queueEnabled },
        department: local.department,
        location: locations[0] ?? null,
        locations,
        snapshot: null,
      });
    }).catch((reason) => {
      if (!active) return;
      setError(errorMessage(reason, t('Unable to load this service.')));
      const local = smcCatalog.departments.flatMap((department) => department.citizenServices.map((service) => ({ department, service })))
        .find(({ service }) => service.slug === slug || service.id === slug);
      if (local) {
        const locations = local.service.locationIds.map((id) => locationById(id)).filter((item): item is NonNullable<typeof item> => Boolean(item));
        setService({ service: { ...local.service, queueEnabled: false }, department: local.department, location: locations[0] ?? null, locations, snapshot: null });
      }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [api, dataMode, slug, t]);

  const selectedLocationId = HEAD_OFFICE_ID;
  const selectedLocation = useMemo(() => locationById(HEAD_OFFICE_ID), []);
  const queueableHere = Boolean(service?.service.queueEnabled && service.service.locationIds.includes(HEAD_OFFICE_ID));
  const serviceRef = service?.service.apiServiceRef ?? service?.service.id;

  useEffect(() => {
    if (!service || !queueableHere || !serviceRef || !selectedLocationId) {
      setSnapshot(null);
      setSnapshotLoading(false);
      return;
    }
    let active = true;
    let unsubscribe: (() => void) | undefined;
    setSnapshotLoading(true);
    setError(null);
    const refreshSnapshot = async () => {
      const value = await api.getQueueSnapshot(serviceRef, selectedLocationId);
      if (active) setSnapshot(value);
    };
    const load = async () => {
      try {
        await refreshSnapshot();
        if (!active) return;
        // WebSockets deliver immediate changes; polling is a recovery path for
        // mobile browsers that suspend sockets while the app is backgrounded.
        unsubscribe = api.subscribeQueue(serviceRef, (next) => {
          if (active) setSnapshot(next);
        }, selectedLocationId);
      } catch (reason) {
        if (active) setError(errorMessage(reason, t('Queue status is temporarily unavailable.')));
      } finally {
        if (active) setSnapshotLoading(false);
      }
    };
    void load();
    const poll = window.setInterval(() => {
      void refreshSnapshot().catch((reason) => {
        if (active) setError(errorMessage(reason, t('Queue status is temporarily unavailable.')));
      });
    }, 10000);
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshSnapshot().catch(() => { /* retain the last valid queue snapshot */ });
      }
    };
    window.addEventListener('focus', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      unsubscribe?.();
      window.clearInterval(poll);
      window.removeEventListener('focus', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [api, queueableHere, selectedLocationId, service, serviceRef, t]);

  async function activeTicketCount(): Promise<number> {
    const refs = getDemoTicketRefs();
    const results = await Promise.allSettled(refs.map((publicId) => api.getTicket(publicId)));
    return results.reduce((count, result) => count + (result.status === 'fulfilled' && activeStatuses.has(result.value.status) ? 1 : 0), 0);
  }

  async function handleJoin() {
    if (!service || !serviceRef || !selectedLocationId || !queueableHere || joinLoading) return;
    setJoinLoading(true); setError(null); setNotice(null);
    try {
      // Request browser permission on the user's Join Queue click. If Web Push
      // is unavailable or denied, queue joining continues without blocking.
      const notificationSetup = await enableQueueNotifications();
      if (import.meta.env.DEV) console.info(`[SMART-Q][NOTIFICATIONS] Setup result: ${notificationSetup}`);
      const activeCount = await activeTicketCount();
      if (activeCount >= 3) {
        setNotice(t('You already have three active queues. Leave or complete one before joining another.'));
        return;
      }
      joinRequestKey.current ??= `citizen-join-${crypto.randomUUID()}`;
      const ticket = await api.createTicket(serviceRef, joinRequestKey.current, selectedLocationId);
      joinRequestKey.current = null;
      await notifyTicketJoined(ticket);
      navigate(`/citizen/tickets/${ticket.publicId}`);
    } catch (reason) { setError(errorMessage(reason, t('Unable to join the queue. Please try again.'))); }
    finally { setJoinLoading(false); }
  }

  if (loading) return <main className="mx-auto max-w-3xl p-6 text-center text-sm text-slate-500">{t('Loading service details…')}</main>;
  if (!service) return <main className="mx-auto max-w-3xl p-6"><Alert variant="error">{error ?? t('Service not found.')}</Alert><Button className="mt-4" variant="outline" onClick={() => navigate('/citizen/services')}>Back to services</Button></main>;
  const { service: item, department } = service;

  return <main className="civic-page citizen-service-detail mx-auto max-w-4xl px-4 py-7 sm:px-6">
    <div className="mb-5"><Button variant="outline" size="sm" onClick={() => navigate(-1)}>{`← ${t('Back')}`}</Button></div>
    {error && <Alert variant="error" className="mb-4">{error}</Alert>}{notice && <Alert variant="warning" className="mb-4">{notice}</Alert>}
    <Card>
      <CardHeader><div className="mb-2 flex flex-wrap items-center gap-2"><Badge variant={queueableHere ? 'serving' : 'info'}>{queueableHere ? t('Queue available') : t('Information / guidance')}</Badge><Badge variant="info">{department.name}</Badge></div><CardTitle className="text-2xl">{item.name}</CardTitle><CardDescription>{item.description}</CardDescription></CardHeader>
      <CardContent className="space-y-6">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">{t('Service location')}</p><p className="mt-1 text-sm font-semibold text-slate-900">{selectedLocation?.name ?? 'SMC Head Office'}</p></div><Badge variant="info">{t('Head Office only')}</Badge></section>
        {item.guidanceNote && <section><h2 className="mb-2 text-sm font-semibold">{t('Important guidance')}</h2><p className="text-sm leading-6 text-slate-700">{item.guidanceNote}</p></section>}
        {item.requiredDocuments?.length ? <section><h2 className="mb-2 text-sm font-semibold">{t('Documents to keep ready')}</h2><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{item.requiredDocuments.map((document) => <li key={document}>{document}</li>)}</ul></section> : null}
        {queueableHere && <section className="rounded-lg border border-slate-200 bg-slate-100 p-4"><div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-slate-900">{t('Current queue status')}</h2><Badge variant="serving">{t('Queue status')}</Badge></div>{snapshotLoading ? <p className="text-sm text-slate-700">{t('Refreshing queue…')}</p> : snapshot ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-4"><div><p className="text-xs text-slate-600">{t('Waiting')}</p><p className="text-xl font-semibold">{snapshot.waitingCount}</p></div><div><p className="text-xs text-slate-600">{t('Active counters')}</p><p className="text-xl font-semibold">{snapshot.activeCounters}</p></div><div><p className="text-xs text-slate-600">{t('Available now')}</p><p className="text-xl font-semibold">{snapshot.availableCounters}</p></div><div><p className="text-xs text-slate-600">{t('Est. wait (new visitor)')}</p><p className="text-xl font-semibold">{formatMinutes(snapshot.activeCounters > 0 ? Math.ceil((snapshot.waitingCount * (item.avgServiceMinutes ?? 5)) / snapshot.activeCounters) : null)}</p></div></div> : <p className="text-sm text-slate-700">{t('Queue snapshot is not currently available.')}</p>}</section>}
        <section className="flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between"><div className="text-xs leading-5 text-slate-500">{t('A queue ticket reserves a place for counter assistance. It does not submit or approve the underlying municipal application. Queue availability depends on the configured Head Office counter.')}</div><Button variant="primary" disabled={!queueableHere || joinLoading || snapshotLoading} onClick={handleJoin}>{joinLoading ? t('Joining…') : queueableHere ? t('Join Queue') : t('Queue unavailable here')}</Button></section>
        <div className="border-t border-slate-100 pt-4"><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Official references')}</p>{item.sourceUrls.map((url) => <a key={url} href={url} target="_blank" rel="noreferrer" className="mt-1 block break-all text-sm text-slate-700 underline">{url}</a>)}</div>
      </CardContent>
    </Card>
  </main>;
}
