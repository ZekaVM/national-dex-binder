// ============================================================
// OFFLINE - saves what the app needs to open without internet.
//
// Runs in the background after the page opens:
//   1. the app itself, the card list and the sign-in library
//   2. the drawings of every pocket (about 7 MB, only once)
//   3. the small picture of each card you chose
// sw.js then answers with these copies. Marks made without internet stay
// in this browser and sync.js sends them when the connection returns.
// ============================================================
const Offline = (() => {
    const DRAWINGS = 1; // raise it when you replace an image in sprites/
    const PREFIX = 'national-dex-binder-';
    const APP_CACHE = `${PREFIX}app`;
    const DRAWING_CACHE = `${PREFIX}drawings-${DRAWINGS}`;
    const PICTURE_CACHE = `${PREFIX}pictures`;
    const AT_ONCE = 6;
    const PAGE = new URL('./', location.href).href;

    const supported = location.protocol.startsWith('http') && 'serviceWorker' in navigator && 'caches' in window;
    const listeners = [];
    const unavailable = new Set(); // pictures that failed: try again only when the page opens again
    let text = '';
    let appSaved = false;
    let running = false;
    let again = false;
    let timer = null;

    function say(next) {
        if (next === text) return;
        text = next;
        listeners.forEach(fn => fn());
    }

    const absolute = address => new URL(address, PAGE).href;

    // Every file that a page asks for in its <script> and <link> tags.
    const filesOf = doc => [...doc.querySelectorAll('script[src], link[href]')]
        .map(node => absolute(node.getAttribute('src') || node.getAttribute('href')));

    async function download(address) {
        const answer = await fetch(address, { mode: 'cors' });
        if (!answer.ok) throw new Error(`${address} answered ${answer.status}`);
        return answer;
    }

    // Some picture servers only let a page show their files, not read them.
    // The browser can still keep such a copy, without telling if it is good.
    const downloadPicture = address => download(address)
        .catch(() => fetch(address, { mode: 'no-cors' }));

    // Leaves in the cache what is in `wanted`, downloading what is missing.
    async function fill(cacheName, wanted, { get = download, optional = false, progress = () => {} } = {}) {
        const cache = await caches.open(cacheName);
        const saved = new Set((await cache.keys()).map(request => request.url));
        const missing = wanted.filter(address => !saved.has(address) && !unavailable.has(address));
        let done = wanted.length - missing.length;
        const worker = async () => {
            while (missing.length) {
                const address = missing.shift();
                try {
                    await cache.put(address, await get(address));
                } catch (err) {
                    if (!optional || !navigator.onLine) throw err;
                    unavailable.add(address);
                }
                progress(++done, wanted.length);
            }
        };
        await Promise.all(Array.from({ length: AT_ONCE }, worker));
    }

    async function tidy(cacheName, wanted) {
        const cache = await caches.open(cacheName);
        const keep = new Set(wanted);
        await Promise.all((await cache.keys()).filter(r => !keep.has(r.url)).map(r => cache.delete(r)));
    }

    async function saveApp() {
        const files = [...new Set([...filesOf(document), ...[Catalog.FILE, ...Sync.FILES].map(absolute)])];
        await fill(APP_CACHE, files);
        // The page goes last, so a saved page always has its files. If a new
        // version came out meanwhile, it is saved the next time it opens.
        const html = await (await fetch(PAGE, { cache: 'no-cache' })).text();
        const published = filesOf(new DOMParser().parseFromString(html, 'text/html'));
        if (!published.every(file => files.includes(file))) return;
        const cache = await caches.open(APP_CACHE);
        await cache.put(PAGE, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
        await tidy(APP_CACHE, [PAGE, ...files]);
    }

    async function saveAppAndDrawings() {
        await saveApp();
        const drawings = [...new Set(CARDS.map(([, , , , sprite]) => absolute(`sprites/${encodeURIComponent(sprite)}.png`)))];
        await fill(DRAWING_CACHE, drawings, {
            optional: true,
            progress: (done, total) => say(`Saving for offline use: ${Math.floor((done / total) * 100)}%`)
        });
        const old = (await caches.keys())
            .filter(name => name.startsWith(PREFIX) && ![APP_CACHE, DRAWING_CACHE, PICTURE_CACHE].includes(name));
        await Promise.all(old.map(name => caches.delete(name)));
        appSaved = true; // once for each time the page opens
    }

    async function saveAll() {
        if (!appSaved) await saveAppAndDrawings();

        const chosen = Object.values(Store.all()).filter(entry => entry.h && entry.c && entry.c.img);
        const pictures = [...new Set(chosen.map(entry => Catalog.image(entry.c.img)))];
        await fill(PICTURE_CACHE, pictures, {
            get: downloadPicture,
            optional: true,
            progress: (done, total) => say(`Saving your card pictures: ${done} of ${total}`)
        });
        await tidy(PICTURE_CACHE, pictures);
    }

    async function run() {
        if (running) {
            again = true;
            return;
        }
        running = true;
        try {
            await saveAll();
            const failed = unavailable.size;
            say(`Ready to use without internet.${failed ? ` ${failed} ${failed === 1 ? 'picture' : 'pictures'} could not be saved.` : ''}`);
        } catch (err) {
            const ready = await caches.match(PAGE).catch(() => null);
            say(ready ? 'You can use the app without internet.' : 'Not saved for offline use yet.');
            if (navigator.onLine) console.warn('Offline copy:', err);
        } finally {
            running = false;
            if (again) {
                again = false;
                schedule();
            }
        }
    }

    function schedule(delay = 3000) {
        clearTimeout(timer);
        timer = setTimeout(run, delay);
    }

    function start() {
        if (!supported) return;
        navigator.serviceWorker.register('sw.js').catch(err => console.warn('Offline copy:', err));
        Store.onChange(() => schedule());
        window.addEventListener('online', () => schedule());
        schedule(1500);
    }

    return { start, text: () => text, onChange: fn => listeners.push(fn) };
})();
