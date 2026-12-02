/** Invisible client-only watcher: queue changes can notify citizens on any portal page. */
import { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { getDemoTicketRefs } from '@/lib/storage';
import { handleTicketProgress } from '@/services/pushNotifications';
import type { Ticket } from '@/types/domain';

const ACTIVE = new Set<Ticket['status']>(['WAITING', 'CALLED', 'SERVING']);

export function QueueNotificationBridge() {
  const { api, dataMode, identity } = useApp();
  const [isCitizen, setIsCitizen] = useState(() => identity.getIdentity()?.role === 'citizen');

  useEffect(() => identity.onIdentityChange((current) => {
    setIsCitizen(current?.role === 'citizen');
  }), [identity]);

  useEffect(() => {
    // Never watch citizen tickets or show citizen notifications in the operator portal.
    if (dataMode !== 'api' || !isCitizen) return undefined;

    const subscriptions = new Map<string, () => void>();
    let disposed = false;
    let syncing = false;

    const syncTickets = async () => {
      if (syncing || disposed) return;
      syncing = true;
      try {
        const refs = getDemoTicketRefs();
        const known = new Set(refs);

        // Stop listening to tickets removed from the citizen's saved reference list.
        for (const [publicId, unsubscribe] of subscriptions.entries()) {
          if (!known.has(publicId)) {
            unsubscribe();
            subscriptions.delete(publicId);
          }
        }

        for (const publicId of refs) {
          if (disposed || subscriptions.has(publicId)) continue;
          try {
            const ticket = await api.getTicket(publicId);
            if (disposed) return;
            await handleTicketProgress(ticket);
            if (ACTIVE.has(ticket.status)) {
              const unsubscribe = api.subscribeTicket(
                publicId,
                (updated) => { void handleTicketProgress(updated); },
                ticket.serviceId,
                ticket.locationId,
              );
              subscriptions.set(publicId, unsubscribe);
            }
          } catch (error) {
            // A stale/missing ticket reference must not break other active queues.
            if (import.meta.env.DEV) console.warn(`[SMART-Q][NOTIFICATIONS] Ticket watcher could not load ${publicId}.`, error);
          }
        }
      } finally {
        syncing = false;
      }
    };

    void syncTickets();
    const refresh = () => { void syncTickets(); };
    window.addEventListener('smartq:ticket-refs-changed', refresh);
    const poll = window.setInterval(refresh, 30000);

    return () => {
      disposed = true;
      window.clearInterval(poll);
      window.removeEventListener('smartq:ticket-refs-changed', refresh);
      subscriptions.forEach((unsubscribe) => unsubscribe());
      subscriptions.clear();
    };
  }, [api, dataMode, isCitizen]);

  return null;
}
