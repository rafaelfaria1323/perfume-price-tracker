// Notifications on this device (Web Push), for
// lib/features/alerts/data/browser_push_web.dart. Each returns a promise.
//   pricePush.status()          a PushStatus by its name
//   pricePush.allow()           asks for permission; must follow a tap at once
//   pricePush.turnOn(publicKey) subscribes; the subscription, as JSON
//   pricePush.endpoint()        where it leads, or null
//   pricePush.turnOff()
(function () {
  // Its own scope, apart from Flutter's worker at the root, which removes
  // itself and would take the subscription along. It controls no page, so
  // `navigator.serviceWorker.ready` never comes: wait for it to activate.
  const SCOPE = 'push/';

  const supported = 'serviceWorker' in navigator && 'PushManager' in window &&
    'Notification' in window;

  function onIosOutsideHomeScreen() {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return ios && navigator.standalone !== true;
  }

  function bytes(base64url) {
    const raw = atob(base64url.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (character) => character.charCodeAt(0));
  }

  async function subscription() {
    const registration = await navigator.serviceWorker.getRegistration(SCOPE);
    return registration ? registration.pushManager.getSubscription() : null;
  }

  function activated(registration) {
    const worker = registration.installing || registration.waiting;
    if (registration.active || !worker) return Promise.resolve();
    return new Promise((resolve, reject) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'activated') resolve();
        if (worker.state === 'redundant') reject(new Error('worker not installed'));
      });
    });
  }

  async function status() {
    if (!supported) return onIosOutsideHomeScreen() ? 'needsHomeScreen' : 'unsupported';
    if (Notification.permission === 'denied') return 'denied';
    if (Notification.permission !== 'granted') return 'off';
    return (await subscription()) ? 'on' : 'off';
  }

  async function allow() {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') throw new Error('permission ' + permission);
  }

  async function endpoint() {
    const current = supported ? await subscription() : null;
    return current ? current.endpoint : null;
  }

  async function turnOn(publicKey) {
    const registration = await navigator.serviceWorker.register('push-worker.js', { scope: SCOPE });
    await activated(registration);
    const key = bytes(publicKey);
    let current = await registration.pushManager.getSubscription();
    const used = current && current.options.applicationServerKey;
    if (used && new Uint8Array(used).toString() !== key.toString()) {
      await current.unsubscribe(); // Made with another key: nobody reaches it.
      current = null;
    }
    current = current || await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    });
    return JSON.stringify(current.toJSON());
  }

  async function turnOff() {
    const current = await subscription();
    if (current) await current.unsubscribe();
  }

  // A tap on a notification while the app is open. The worker cannot move a
  // page it does not control, so it keeps the address in Cache Storage and
  // also sends it (push-worker.js has the same names).
  const TAPS = 'push-taps';
  const LAST = '/push/last-tap';
  const FRESH_MS = 2 * 60 * 1000;

  function go(address) {
    const target = new URL(address, location.href);
    if (target.origin === location.origin && target.hash) location.hash = target.hash;
  }

  // Once, and only a recent one: an old tap must not move the app later.
  async function followLastTap() {
    const cache = await caches.open(TAPS);
    const kept = await cache.match(LAST);
    if (!kept) return;
    await cache.delete(LAST);
    const tap = await kept.json();
    if (Date.now() - tap.at < FRESH_MS) go(tap.address);
  }

  if (supported && 'caches' in window) {
    // The phone may show the app before the worker has kept the tap.
    const look = () => [0, 700, 2000].forEach((wait) =>
      setTimeout(() => followLastTap().catch(() => {}), wait));
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.tapped) followLastTap().catch(() => {});
    });
    navigator.serviceWorker.startMessages();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') look();
    });
    window.addEventListener('focus', look);
    look();
    // Nothing else makes the browser look for a new worker.
    navigator.serviceWorker.getRegistration(SCOPE)
      .then((registration) => registration && registration.update())
      .catch(() => {});
  }

  window.pricePush = { status, allow, turnOn, endpoint, turnOff };
})();
