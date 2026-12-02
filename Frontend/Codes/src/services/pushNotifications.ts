/**
 * Browser notification setup and citizen queue milestone presentation.
 * Permission is requested only from the existing Join Queue user action.
 */

import { createHttpClient } from '@/services/apiClient';
import { getAuthSession } from '@/services/authSession';
import type { Ticket } from '@/types/domain';

const PUSH_ENABLED_KEY = 'smartq:push:server-enabled:v1';
const PROGRESS_PREFIX = 'smartq:push:progress:v1:';
const SOUND_URL = '/sounds/smartq-notification.wav';

const http = createHttpClient(import.meta.env.VITE_API_BASE_URL?.trim() ?? '');

export type NotificationSetupResult =
  | 'push-enabled'
  | 'local-only'
  | 'unsupported'
  | 'permission-denied';

interface PushPublicKeyResponse {
  enabled: boolean;
  public_key: string | null;
}

interface ProgressState {
  fiveAheadSent: boolean;
  thirdPositionSent: boolean;
  calledSent: boolean;
  lastPosition?: number | null;
  lastPeopleAhead?: number | null;
  lastEtaMinutes?: number | null;
  lastStatus?: Ticket['status'];
}

let serviceWorkerRegistration: ServiceWorkerRegistration | null = null;
let messageListenerInstalled = false;

function log(message: string, details?: unknown): void {
  if (import.meta.env.DEV) console.info(`[SMART-Q][NOTIFICATIONS] ${message}`, details ?? '');
}

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  const output = new Uint8Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) output[index] = raw.charCodeAt(index);
  return output;
}

function sameApplicationServerKey(existingKey: ArrayBuffer | null, expectedKey: Uint8Array): boolean {
  if (!existingKey) return false;
  const existingBytes = new Uint8Array(existingKey);
  return existingBytes.length === expectedKey.length
    && existingBytes.every((value, index) => value === expectedKey[index]);
}

function playNotificationSound(): void {
  try {
    const audio = new Audio(SOUND_URL);
    audio.volume = 0.85;
    void audio.play().catch((error: unknown) => {
      // Browsers can block page audio. The notification remains visible, but
      // this foreground card may be silent when autoplay is blocked.
      log('Custom WAV could not autoplay in this browser context.', error);
    });
  } catch (error) {
    log('Unable to initialise notification audio.', error);
  }
}

export async function registerSmartQServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    serviceWorkerRegistration = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });
    log('Service worker registered.', serviceWorkerRegistration.scope);

    if (!messageListenerInstalled) {
      navigator.serviceWorker.addEventListener('message', (event: MessageEvent<{ type?: string; stage?: string; playSound?: boolean }>) => {
        if (event.data?.type === 'SMARTQ_PUSH_RECEIVED') {
          log(`Push notification received (${event.data.stage ?? 'update'}).`);
          if (event.data.playSound !== false) playNotificationSound();
        }
      });
      messageListenerInstalled = true;
    }
    return serviceWorkerRegistration;
  } catch (error) {
    console.error('[SMART-Q][NOTIFICATIONS] Service worker registration failed.', error);
    return null;
  }
}

export function isServerPushEnabled(): boolean {
  return typeof window !== 'undefined' && window.localStorage.getItem(PUSH_ENABLED_KEY) === 'true';
}

function setServerPushEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(PUSH_ENABLED_KEY, enabled ? 'true' : 'false');
}

/**
 * Ask permission and subscribe the current citizen browser before a ticket is
 * created. If VAPID is not configured, joining still works with foreground
 * notifications while SMART-Q remains open.
 */
export async function enableQueueNotifications(): Promise<NotificationSetupResult> {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    setServerPushEnabled(false);
    log('This browser does not support Web Push.');
    return 'unsupported';
  }

  let permission = Notification.permission;
  if (permission === 'default') permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    setServerPushEnabled(false);
    log(`Notification permission is ${permission}.`);
    return 'permission-denied';
  }

  const registration = await registerSmartQServiceWorker();
  if (!registration) {
    setServerPushEnabled(false);
    return 'local-only';
  }

  try {
    const { data: keyInfo } = await http.get<PushPublicKeyResponse>('/api/push/public-key');
    if (!keyInfo.enabled || !keyInfo.public_key) {
      setServerPushEnabled(false);
      log('VAPID is not configured on the backend; using foreground notifications only.');
      return 'local-only';
    }

    const expectedApplicationServerKey = urlBase64ToUint8Array(keyInfo.public_key);
    let existing = await registration.pushManager.getSubscription();
    // Recreate the browser subscription if this installation's VAPID key was
    // rotated. Old endpoints cannot be signed by the replacement private key.
    if (existing && !sameApplicationServerKey(existing.options.applicationServerKey, expectedApplicationServerKey)) {
      await existing.unsubscribe();
      existing = null;
    }
    const subscription = existing ?? await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedApplicationServerKey as BufferSource,
    });
    const json = subscription.toJSON();
    if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) {
      throw new Error('The browser returned an incomplete push subscription.');
    }

    await http.post('/api/push/subscriptions', {
      endpoint: json.endpoint,
      expiration_time: subscription.expirationTime,
      keys: { p256dh: json.keys.p256dh, auth: json.keys.auth },
    });
    setServerPushEnabled(true);
    log('Background push subscription registered with the backend.');
    return 'push-enabled';
  } catch (error) {
    setServerPushEnabled(false);
    console.error('[SMART-Q][NOTIFICATIONS] Push subscription setup failed; queue joining can continue.', error);
    return 'local-only';
  }
}

function peopleAheadLabel(value: number | null): string {
  if (value === null) return 'People ahead updating';
  return `${value} ${value === 1 ? 'person' : 'people'} ahead`;
}

function readProgress(publicId: string): ProgressState {
  try {
    const raw = localStorage.getItem(`${PROGRESS_PREFIX}${publicId}`);
    if (raw) return JSON.parse(raw) as ProgressState;
  } catch {
    // Recover from malformed local notification state without affecting tickets.
  }
  return { fiveAheadSent: false, thirdPositionSent: false, calledSent: false };
}

function saveProgress(publicId: string, state: ProgressState): void {
  try {
    localStorage.setItem(`${PROGRESS_PREFIX}${publicId}`, JSON.stringify(state));
  } catch (error) {
    log('Unable to persist notification milestone state.', error);
  }
}

async function showNotification(title: string, body: string, ticket: Ticket, stage: string): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const options: NotificationOptions = {
    body,
    icon: '/smart-q-logo.png',
    badge: '/smart-q-favicon.png',
    tag: `smartq-ticket-${ticket.publicId}`,
    requireInteraction: stage === 'called',
    // The page plays the supplied WAV itself; suppress the browser's second tone.
    silent: true,
    data: {
      url: `/citizen/tickets/${ticket.publicId}`,
      stage,
      tokenLabel: ticket.tokenLabel,
      position: ticket.position,
      peopleAhead: ticket.peopleAhead,
      etaMinutes: ticket.etaMinutes,
    },
  };
  try {
    const registration = await registerSmartQServiceWorker();
    if (registration) await registration.showNotification(title, options);
    else new Notification(title, options);
    if (stage !== 'progress') playNotificationSound();
    log(`Displayed foreground notification (${stage}) for ${ticket.tokenLabel}.`);
  } catch (error) {
    console.error('[SMART-Q][NOTIFICATIONS] Unable to display notification.', error);
  }
}

export async function notifyTicketJoined(ticket: Ticket): Promise<void> {
  const state = readProgress(ticket.publicId);
  // The join card already contains the current position. Do not immediately
  // replace it with a duplicate five-ahead/third-position card for a short queue.
  if (ticket.peopleAhead !== null && ticket.peopleAhead <= 5) state.fiveAheadSent = true;
  if (ticket.position !== null && ticket.position <= 3) state.thirdPositionSent = true;
  state.lastPosition = ticket.position;
  state.lastPeopleAhead = ticket.peopleAhead;
  state.lastEtaMinutes = ticket.etaMinutes;
  state.lastStatus = ticket.status;
  saveProgress(ticket.publicId, state);
  if (isServerPushEnabled()) return;

  const position = ticket.position == null ? 'Position updating' : `Position ${ticket.position}`;
  const ahead = peopleAheadLabel(ticket.peopleAhead);
  const eta = ticket.etaMinutes == null ? 'Estimated wait updating' : `Estimated wait: about ${ticket.etaMinutes} min`;
  let title = `Queue joined · ${ticket.tokenLabel}`;
  let body = `You're in the queue for ${ticket.serviceName ?? 'this service'}.\n${position} · ${ahead}\n${eta}`;
  if (ticket.position !== null && ticket.position <= 3) {
    title = `You're nearly up · ${ticket.tokenLabel}`;
    body = `Your turn is close. Please move towards the waiting area.\n${position} · ${ahead}\n${eta}`;
  } else if (ticket.peopleAhead !== null && ticket.peopleAhead <= 5) {
    title = `Get ready · ${ticket.tokenLabel}`;
    body = `Your turn is approaching. Please keep your phone nearby.\n${position} · ${ahead}\n${eta}`;
  }
  await showNotification(title, body, ticket, 'joined');
}

/** Called by the invisible queue watcher when a ticket receives a new snapshot. */
export async function handleTicketProgress(ticket: Ticket): Promise<void> {
  if (isServerPushEnabled() || typeof window === 'undefined' || !('Notification' in window) || Notification.permission !== 'granted') return;

  const state = readProgress(ticket.publicId);
  const rememberSnapshot = () => {
    state.lastPosition = ticket.position;
    state.lastPeopleAhead = ticket.peopleAhead;
    state.lastEtaMinutes = ticket.etaMinutes;
    state.lastStatus = ticket.status;
  };

  if (ticket.status === 'CALLED' || ticket.status === 'SERVING') {
    if (!state.calledSent) {
      state.calledSent = true;
      rememberSnapshot();
      saveProgress(ticket.publicId, state);
      await showNotification(
        `Your turn is here · ${ticket.tokenLabel}`,
        `Please proceed to ${ticket.counter?.counterName ?? 'the assigned counter'} now.\n${ticket.serviceName ?? 'SMC service'}`,
        ticket,
        'called',
      );
    }
    return;
  }

  if (ticket.status !== 'WAITING') return;
  const peopleAhead = ticket.peopleAhead;
  const position = ticket.position;
  const eta = ticket.etaMinutes == null ? 'Estimated wait updating' : `Estimated wait: about ${ticket.etaMinutes} min`;

  if (position !== null && position <= 3 && !state.thirdPositionSent) {
    state.thirdPositionSent = true;
    state.fiveAheadSent = true;
    rememberSnapshot();
    saveProgress(ticket.publicId, state);
    await showNotification(
      `You're nearly up · ${ticket.tokenLabel}`,
      `You're close to the front. Please move towards the waiting area.\nPosition ${position} · ${peopleAheadLabel(peopleAhead)}\n${eta}`,
      ticket,
      'third_position',
    );
  } else if (peopleAhead !== null && peopleAhead <= 5 && !state.fiveAheadSent) {
    state.fiveAheadSent = true;
    rememberSnapshot();
    saveProgress(ticket.publicId, state);
    await showNotification(
      `Get ready · ${ticket.tokenLabel}`,
      `Your turn is approaching. Please keep your phone nearby.\n${peopleAheadLabel(peopleAhead)}\n${eta}`,
      ticket,
      'five_ahead',
    );
  } else {
    const snapshotChanged = state.lastPosition !== ticket.position
      || state.lastPeopleAhead !== ticket.peopleAhead
      || state.lastEtaMinutes !== ticket.etaMinutes
      || state.lastStatus !== ticket.status;
    if (snapshotChanged) {
      rememberSnapshot();
      saveProgress(ticket.publicId, state);
      await showNotification(
        `Queue update · ${ticket.tokenLabel}`,
        `Position ${position ?? 'updating'} · ${peopleAheadLabel(peopleAhead)}\n${eta}`,
        ticket,
        'progress',
      );
    }
  }
}


/** Unlink this browser from the current citizen before clearing their session. */
export async function disableQueueNotifications(): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!('serviceWorker' in navigator)) {
    setServerPushEnabled(false);
    return;
  }
  try {
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration) {
      setServerPushEnabled(false);
      return;
    }
    const subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      // Only a citizen owns a registered push endpoint. Admin sign-out should
      // not try to delete a citizen-owned server record.
      if (getAuthSession()?.identity.role === 'citizen') {
        try {
          await http.delete('/api/push/subscriptions', { data: { endpoint: subscription.endpoint } });
        } catch (error) {
          log('Server-side push endpoint cleanup failed; local subscription will still be removed.', error);
        }
      }
      await subscription.unsubscribe();
    }
  } catch (error) {
    log('Push endpoint cleanup did not complete; the citizen can still sign out.', error);
  } finally {
    setServerPushEnabled(false);
  }
}
