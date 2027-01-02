// ============================================================
// SERVICE WORKER - opens the app without internet.
//
// It only answers requests. offline.js decides what is saved.
//   The page itself: from the internet, or the saved copy when there is
//   no connection or it takes too long.
//   Scripts, styles and pictures: the saved copy first.
// Everything else (the database, the sign-in) passes straight through.
// ============================================================
const PAGE = new URL('./', self.location).href;
const PATIENCE = 4000; // ms

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function openPage(request) {
    const network = fetch(request);
    network.catch(() => {}); // handled below
    const saved = await caches.match(PAGE);
    if (!saved) return network;
    const tooLong = new Promise(resolve => setTimeout(resolve, PATIENCE, saved));
    return Promise.race([network.then(answer => (answer.status >= 500 ? saved : answer)), tooLong]).catch(() => saved);
}

const savedFirst = async request => (await caches.match(request, { ignoreVary: true })) || fetch(request);

self.addEventListener('fetch', e => {
    const { request } = e;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    const isPage = [PAGE, `${PAGE}index.html`].includes(url.origin + url.pathname);
    if (isPage) {
        if (request.mode === 'navigate') e.respondWith(openPage(request));
        return;
    }
    const ours = url.href.startsWith(PAGE);
    if (ours || ['image', 'script', 'style'].includes(request.destination)) e.respondWith(savedFirst(request));
});
