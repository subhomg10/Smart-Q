/* High-contrast SMC Head Office public queue board. */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { Button } from '@/components/ui/button';
import { formatDateTimeShort } from '@/lib/format';
import { HEAD_OFFICE_ID } from '@/data/smc-locations';
import type { QueueSnapshot, ServiceWithMeta } from '@/types/domain';

export default function PublicDisplay() {
  const { locationSlug = '', serviceSlug = '' } = useParams();
  const navigate = useNavigate();
  const { api } = useApp();
  const [services, setServices] = useState<ServiceWithMeta[]>([]);
  const [selectedService, setSelectedService] = useState(serviceSlug);
  const [serviceMeta, setServiceMeta] = useState<ServiceWithMeta | null>(null);
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [connectionState, setConnectionState] = useState(api.connectionState);
  const [error, setError] = useState<string | null>(null);
  const hasTarget = Boolean(serviceSlug);

  useEffect(() => {
    let active = true;
    api.getServices().then((rows) => { if (active) setServices(rows); })
      .catch((reason) => { if (active) setError(reason instanceof Error ? reason.message : 'Unable to load service options.'); });
    return () => { active = false; };
  }, [api]);

  useEffect(() => {
    const timer = window.setInterval(() => setConnectionState(api.connectionState), 1000);
    setConnectionState(api.connectionState);
    return () => window.clearInterval(timer);
  }, [api]);

  const serviceOptions = useMemo(
    () => services.filter((entry) => entry.service.queueEnabled && entry.service.locationIds.includes(HEAD_OFFICE_ID)),
    [services],
  );

  useEffect(() => {
    if (!hasTarget) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    let pollingCleanup: (() => void) | undefined;
    setServiceMeta(null); setSnapshot(null); setError(null);
    const connect = async () => {
      try {
        if (locationSlug && locationSlug !== HEAD_OFFICE_ID) {
          throw new Error('This display is configured for SMC Head Office only.');
        }
        const rows = services.length ? services : await api.getServices();
        const match = rows.find((entry) => entry.service.slug === serviceSlug || entry.service.id === serviceSlug);
        if (!match) throw new Error('The requested public display service was not found.');
        if (!match.service.locationIds.includes(HEAD_OFFICE_ID)) throw new Error('This service is not configured for the SMC Head Office.');
        if (!match.service.queueEnabled) throw new Error('This service does not currently have a queue configured.');
        if (!active) return;
        setServiceMeta(match);
        const initial = await api.getQueueSnapshot(match.service.id, HEAD_OFFICE_ID);
        if (!active) return;
        setSnapshot(initial); setLastUpdated(new Date().toISOString());
        const refreshSnapshot = async () => {
          const latest = await api.getQueueSnapshot(match.service.id, HEAD_OFFICE_ID);
          if (active) {
            setSnapshot(latest);
            setLastUpdated(new Date().toISOString());
          }
        };
        unsubscribe = api.subscribeQueue(match.service.id, (next) => {
          if (active) { setSnapshot(next); setLastUpdated(new Date().toISOString()); }
        }, HEAD_OFFICE_ID);
        const poll = window.setInterval(() => {
          void refreshSnapshot().catch(() => { /* keep the last known public snapshot */ });
        }, 10000);
        const refreshWhenVisible = () => {
          if (document.visibilityState === 'visible') {
            void refreshSnapshot().catch(() => { /* keep the last known public snapshot */ });
          }
        };
        window.addEventListener('focus', refreshWhenVisible);
        document.addEventListener('visibilitychange', refreshWhenVisible);
        // The cleanup is also returned by the route effect below.
        pollingCleanup = () => {
          window.clearInterval(poll);
          window.removeEventListener('focus', refreshWhenVisible);
          document.removeEventListener('visibilitychange', refreshWhenVisible);
        };
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load this display.');
      }
    };
    void connect();
    return () => {
      active = false;
      unsubscribe?.();
      pollingCleanup?.();
    };
  }, [api, hasTarget, locationSlug, serviceSlug, services]);

  if (!hasTarget) {
    return <main className="display-selector min-h-screen">
      <header className="display-selector__header"><span className="display-selector__seal"><img src="/smart-q-logo.webp" alt="SMART-Q logo" /></span><div><strong>SMART-Q</strong><span>Siliguri Municipal Corporation · Public Display</span></div></header>
      <section className="display-selector__panel">
        <p className="page-kicker">PUBLIC INFORMATION BOARD</p>
        <h1>Select a queue display</h1>
        <p>Choose which SMC Head Office service queue should appear on this screen.</p>
        {error && <p className="display-selector__error" role="alert">{error}</p>}
        <div className="display-office-note"><span>LOCATION</span><strong>SMC Head Office</strong></div>
        <label htmlFor="display-service">Service queue</label>
        <select id="display-service" value={selectedService} onChange={(event) => setSelectedService(event.target.value)}>
          <option value="">Choose a queue</option>
          {serviceOptions.map((item) => <option key={item.service.id} value={item.service.slug}>{item.service.name}</option>)}
        </select>
        <Button className="display-selector__open" disabled={!selectedService} onClick={() => navigate(`/display/${HEAD_OFFICE_ID}/${selectedService}`)}>Open display board</Button>
        <Link className="display-selector__back" to="/citizen/services">Return to citizen portal</Link>
      </section>
    </main>;
  }

  const serving = snapshot?.currentlyServing ?? [];
  const upcoming = snapshot?.nextTokens ?? [];
  return (
    <main className="public-display min-h-screen">
      <header className="public-display__header">
        <div className="public-display__identity">
          <span className="display-brand-mark"><img src="/smart-q-logo.webp" alt="SMART-Q logo" /></span>
          <span className="public-display__brand">SMART-Q</span>
          <span className="public-display__divider" aria-hidden="true" />
          <span className="public-display__service">{serviceMeta?.service.name ?? serviceSlug}</span>
        </div>
        <div className="public-display__meta">
          <span className="public-display__live"><i aria-hidden="true" />{connectionState === 'live' ? 'Live' : connectionState === 'reconnecting' ? 'Connecting' : connectionState === 'stale' ? 'Updating' : 'Offline'}</span>
          <span className="public-display__updated">{lastUpdated ? `Updated ${formatDateTimeShort(lastUpdated)}` : '—'}</span>
        </div>
      </header>

      {error && <div role="alert" className="display-error-note">{error}</div>}

      <section className="public-display__current" aria-labelledby="display-current-heading">
        <div className="public-display__section-heading">
          <div>
            <p className="public-display__eyebrow">SMC HEAD OFFICE</p>
            <h1 id="display-current-heading">Now serving</h1>
          </div>
          <span className="public-display__count">{serving.length} {serving.length === 1 ? 'token' : 'tokens'}</span>
        </div>

        {serving.length ? (
          <div className="public-display__token-grid">
            {serving.map((item) => (
              <article key={item.tokenLabel} className="display-token">
                <div className="display-token__main">
                  <p className="display-token__label">{item.status === 'CALLED' ? 'PLEASE PROCEED' : 'IN SERVICE'}</p>
                  <p className="display-token__number">{item.tokenLabel}</p>
                </div>
                <div className="display-token__counter">
                  <span>COUNTER</span>
                  <strong>{item.counterName}</strong>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="display-empty-state">No token is being called right now.</div>
        )}
      </section>

      <section className="public-display__lower" aria-label="Queue information">
        <div className="public-display__next">
          <div className="public-display__section-heading public-display__section-heading--compact">
            <h2>Next</h2>
            <span className="public-display__count">Upcoming</span>
          </div>
          {upcoming.length ? (
            <ol className="public-display__upcoming-list">
              {upcoming.slice(0, 5).map((item, index) => (
                <li key={item.tokenLabel}>
                  <span className="public-display__position">{String(index + 1).padStart(2, '0')}</span>
                  <strong>{item.tokenLabel}</strong>
                </li>
              ))}
            </ol>
          ) : (
            <p className="public-display__empty-next">No upcoming tokens.</p>
          )}
        </div>

        <div className="public-display__summary">
          <div>
            <span>WAITING</span>
            <strong>{snapshot?.waitingCount ?? '—'}</strong>
          </div>
          <div>
            <span>ACTIVE COUNTERS</span>
            <strong>{snapshot?.activeCounters ?? '—'}</strong>
          </div>
        </div>
      </section>
    </main>
  );
}
