// Minimal service worker for the admin page. It does not cache anything, so you always get
// the newest admin.html; it only exists so the browser offers "Install app".
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
