/* SMART-Q service worker: receives web-push events and keeps one live card per ticket. */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  event.waitUntil((async () => {
    let payload = {};
    try {
      payload = event.data ? event.data.json() : {};
    } catch {
      payload = { title: 'SMART-Q update', body: event.data?.text?.() ?? 'Your queue has been updated.' };
    }

    const title = payload.title || 'SMART-Q queue update';
    // Only one visible page plays the custom WAV. The native notification is
    // silent in that case to avoid a second system chime; when no page is visible,
    // the browser/OS supplies its normal notification sound.
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const soundClient = windows.find((client) => client.visibilityState === 'visible') || null;
    const stage = payload.data?.stage || 'update';
    const options = {
      body: payload.body || 'Your queue status has changed. Open SMART-Q to see the latest position.',
      icon: payload.icon || '/smart-q-logo.png',
      badge: payload.badge || '/smart-q-favicon.png',
      tag: payload.tag || `smartq-update-${Date.now()}`,
      renotify: Boolean(payload.renotify),
      requireInteraction: Boolean(payload.requireInteraction),
      silent: stage === 'progress' || Boolean(soundClient),
      timestamp: Date.now(),
      data: payload.data || { url: '/citizen/my-queues' },
      actions: [
        { action: 'open-ticket', title: 'View ticket' },
        { action: 'open-queues', title: 'My queues' },
      ],
    };

    await self.registration.showNotification(title, options);
    if (soundClient) {
      soundClient.postMessage({
        type: 'SMARTQ_PUSH_RECEIVED',
        stage,
        playSound: stage !== 'progress',
      });
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const data = event.notification.data || {};
    const target = event.action === 'open-queues'
      ? '/citizen/my-queues'
      : (data.url || '/citizen/my-queues');
    const absoluteTarget = new URL(target, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if ('focus' in client) {
        await client.focus();
        client.navigate(absoluteTarget);
        return;
      }
    }
    await self.clients.openWindow(absoluteTarget);
  })());
});
