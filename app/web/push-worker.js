// Shows notifications and opens the app where they lead (see push.js). They
// come as Declarative Web Push (supabase/functions/_shared/push.ts), which
// newer iPhones show by themselves.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('push', (event) => {
  let notification = {};
  try {
    notification = event.data.json().notification || {};
  } catch (_) {
    // Something must be shown, or the browser takes the permission back.
  }
  event.waitUntil(self.registration.showNotification(
    notification.title || 'Preços de perfumes',
    {
      body: notification.body || '',
      lang: notification.lang || 'pt-PT',
      tag: notification.tag,
      icon: 'icons/Icon-192.png',
      data: { address: notification.navigate || '/' },
    },
  ));
});

const TAPS = 'push-taps';
const LAST = '/push/last-tap';

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(open(event.notification.data.address));
});

async function open(address) {
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  // Kept also without a window: the iPhone does not always tell of one, and
  // then only brings the app to the front.
  try {
    const cache = await caches.open(TAPS);
    await cache.put(LAST, new Response(JSON.stringify({ address, at: Date.now() })));
  } catch (_) {
    // The window below opens at the address all the same.
  }
  const shown = windows.find((window) => window.focused) || windows[0];
  if (!shown) return self.clients.openWindow(address);
  shown.postMessage({ tapped: true });
  return shown.focus().catch(() => {});
}
