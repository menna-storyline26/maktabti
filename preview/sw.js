/* No offline cache on this path: the app opens from the network every time.
   This worker unregisters itself so nothing can ever serve a stale build. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        try { await self.registration.unregister(); } catch (err) { /* ignore */ }
        await self.clients.claim();
    })());
});
self.addEventListener('fetch', () => {});
