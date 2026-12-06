// Service worker for the admin panel: shows a phone notification for each new booking.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'New booking', {
    body: d.body || 'Open the admin to see the details.',
    icon: '/admin/icon-192.png',
    badge: '/admin/badge-96.png',
    tag: d.tag || 'booking',
    renotify: true,
    vibrate: [250, 120, 250],
    data: { url: d.url || '/admin/' }
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/admin/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) {
      if (c.url.startsWith(self.location.origin + '/admin')) { c.postMessage('refresh'); return c.focus(); }
    }
    return self.clients.openWindow(url);
  }));
});
