const CACHE_NAME = 'marvel-tcg-classic-static-v7';
const PRECACHE_ASSETS = [
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/apple-touch-icon.png',
];

const STATIC_IMAGE_EXT_RE = /\.(?:webp|png|jpe?g|gif|svg|avif|ico)$/i;

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE_NAME)
            .then((cache) => cache.addAll(PRECACHE_ASSETS))
            .catch(() => undefined)
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((key) => key !== CACHE_NAME)
                        .map((key) => caches.delete(key))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    // Ne jamais mettre en cache les navigations / pages HTML (ex: /boosters/special, /arena/...)
    if (
        req.mode === 'navigate' ||
        req.destination === 'document' ||
        (req.headers.get('accept') || '').includes('text/html')
    ) {
        return;
    }

    const url = new URL(req.url);

    // Ne jamais mettre en cache les appels API, l'authentification ou les origines externes
    if (
        url.origin !== self.location.origin ||
        url.pathname.startsWith('/api/') ||
        url.pathname.startsWith('/_next/')
    ) {
        return;
    }

    // Cache léger uniquement sur les fichiers images statiques (/icons/, /boosters/, /cards-extra/)
    const isStaticImagePath =
        (url.pathname.startsWith('/icons/') ||
            url.pathname.startsWith('/boosters/') ||
            url.pathname.startsWith('/cards-extra/')) &&
        STATIC_IMAGE_EXT_RE.test(url.pathname);

    if (isStaticImagePath) {
        event.respondWith(
            caches.match(req).then((cached) => {
                if (cached) return cached;
                return fetch(req).then((res) => {
                    if (res && res.status === 200 && res.type === 'basic') {
                        const copy = res.clone();
                        caches
                            .open(CACHE_NAME)
                            .then((cache) => cache.put(req, copy))
                            .catch(() => undefined);
                    }
                    return res;
                });
            })
        );
    }
});
