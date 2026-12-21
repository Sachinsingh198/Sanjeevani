async function showReminder(title, options) {
  const hidden = await caches.match('/sj-private', {cacheName:'sj-preferences'}).catch(() => true);
  if (hidden) {
    return self.registration.showNotification('Sanjeevani', {
      body:'Open Sanjeevani • संजीवनी खोलें', icon:'/pwa-192x192.svg', data:{targetUrl:'/mitra'}
    });
  }
  return self.registration.showNotification(title, options);
}

/* Sanjeevani Service Worker Notification Handler (loaded via workbox importScripts) */

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      title: 'Sanjeevani Health Reminder',
      body: event.data ? event.data.text() : 'You have a scheduled health reminder.',
    };
  }
  const title = payload.title || 'Sanjeevani Health Reminder';
  const options = {
    body: payload.body || '',
    icon: payload.icon || '/pwa-192x192.svg',
    badge: payload.badge || '/pwa-192x192.svg',
    tag: payload.tag || `sanjeevani-${payload.category || 'alert'}`,
    renotify: true,
    requireInteraction: payload.category === 'medicine' || payload.category === 'followup',
    data: {
      targetUrl: payload.targetUrl || '/mitra',
      scheduleId: payload.scheduleId || null,
      clientUid: payload.clientUid || null,
      category: payload.category || 'medicine',
    },
  };
  event.waitUntil(showReminder(title, options));
});

self.addEventListener('message', (event) => {
  if (!event.data || event.data.type !== 'SHOW_NOTIFICATION') return;
  const { title, options } = event.data;
  if (!title) return;
  event.waitUntil(showReminder(title, options || {}));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || 'open';
  const baseUrl = data.targetUrl || '/mitra';
  const scheduleKey = data.scheduleId || data.clientUid || '';
  const urlWithAction =
    action && action !== 'open' && scheduleKey
      ? `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}ack=${encodeURIComponent(scheduleKey)}&ackAction=${encodeURIComponent(action)}`
      : baseUrl;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.postMessage({
            type: 'NOTIFICATION_ACTION',
            action,
            data,
            targetUrl: urlWithAction,
          });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(urlWithAction);
      }
      return undefined;
    })
  );
});
