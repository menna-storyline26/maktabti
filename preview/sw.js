/* Service worker — makes the app open and read offline after the first visit. */
const VERSION = 'chat-v2';
const CACHE = 'maktabti-preview-' + VERSION;
const SHELL = './index.html';
const ASSETS = [
    SHELL,
    './pdf.min.js',
    './pdf.worker.min.js',
    './manifest.webmanifest',
    './icon-192.png',
    './icon-512.png',
    './icon-maskable-512.png',
    './apple-touch-icon.png'
];

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        // add one by one so a single missing file cannot fail the whole install
        await Promise.all(ASSETS.map(async url => {
            try {
                const res = await fetch(new Request(url, { cache: 'reload' }));
                if (res && (res.ok || res.type === 'opaque')) await cache.put(url, res);
            } catch { /* keep installing */ }
        }));
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter(k => k.startsWith('maktabti-preview-') && k !== CACHE).map(k => caches.delete(k)));
        await self.clients.claim();
    })());
});

/* The page asks for this whenever it opens with a connection, so the cached
   copy of the app always matches what is deployed, even if the install raced
   a CDN that was still serving the previous build. */
self.addEventListener('message', event => {
    if (!event.data || event.data.type !== 'refresh-shell') return;
    event.waitUntil((async () => {
        try {
            const res = await fetch(new Request(SHELL, { cache: 'reload' }));
            if (res && res.ok) {
                const cache = await caches.open(CACHE);
                await cache.put(SHELL, res.clone());
            }
        } catch { /* offline: keep what we have */ }
    })());
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Page loads: try the network, fall back to the cached app shell.
    if (request.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const fresh = await fetch(request, { cache: 'no-store' });
                if (fresh && fresh.ok) {
                    const cache = await caches.open(CACHE);
                    cache.put(SHELL, fresh.clone());
                }
                return fresh;
            } catch {
                const cached = await caches.match(SHELL) || await caches.match('./');
                return cached || Response.error();
            }
        })());
        return;
    }

    // Everything else: cache first, refresh in the background.
    event.respondWith((async () => {
        const cache = await caches.open(CACHE);
        const cached = await cache.match(request, { ignoreSearch: true });
        const network = fetch(request).then(res => {
            if (res && res.ok) cache.put(request, res.clone());
            return res;
        }).catch(() => null);
        if (cached) return cached;
        const fresh = await network;
        return fresh || Response.error();
    })());
});
