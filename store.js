// ============================================================
// STORE - the collection, saved in this browser.
//
// Each card has an entry { h, t, c, n }:
//   h  1 = have it, 0 = don't
//   t  when it was last changed (ms). The newest change wins when two
//      devices or a backup are merged.
//   c  which card it is (optional): { id, name, set, num, img, v }
//      where v is the version (reverse holo, stamped...)
//   n  free note (optional)
// ============================================================
const Store = (() => {
    const KEY = 'binder_v2';
    const OWNER_KEY = 'binder_owner';
    const SEED_KEY = 'binder_seeded';
    const LEGACY_PREFIX = 'pkmn_';
    const LEGACY_TIME = 1; // older than any real edit

    const knownIds = new Set(CARDS.map(([, , , dex, sprite]) => `${dex}_${sprite}`));
    const listeners = [];
    let cards = {};

    const text = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

    // Backups and cloud data come from outside, so keep only what we expect.
    function cleanEntry(raw) {
        if (!raw || typeof raw !== 'object') return null;
        const entry = {
            h: raw.h ? 1 : 0,
            t: Number.isFinite(raw.t) && raw.t > 0 ? Math.floor(raw.t) : LEGACY_TIME
        };
        if (raw.c && typeof raw.c === 'object') {
            const c = {
                id: text(raw.c.id, 40),
                name: text(raw.c.name, 60),
                set: text(raw.c.set, 60),
                num: text(raw.c.num, 12),
                img: text(raw.c.img, 120),
                v: text(raw.c.v, 60)
            };
            if (!Catalog.HOSTS.some(host => c.img.startsWith(host))) c.img = '';
            Object.keys(c).forEach(k => { if (!c[k]) delete c[k]; });
            if (Object.keys(c).length) entry.c = c;
        }
        const note = text(raw.n, 120);
        if (note) entry.n = note;
        return entry;
    }

    function cleanCards(raw) {
        const result = {};
        if (!raw || typeof raw !== 'object') return result;
        for (const id of Object.keys(raw)) {
            if (!knownIds.has(id)) continue;
            const entry = cleanEntry(raw[id]);
            if (entry) result[id] = entry;
        }
        return result;
    }

    // Old format: { "pkmn_25_25": true, ... }
    function fromLegacy(data) {
        const result = {};
        for (const key of Object.keys(data)) {
            const id = key.slice(LEGACY_PREFIX.length);
            const have = data[key] === true || data[key] === 'true';
            if (key.startsWith(LEGACY_PREFIX) && knownIds.has(id) && have) {
                result[id] = { h: 1, t: LEGACY_TIME };
            }
        }
        return result;
    }

    function newest(a, b) {
        if (!a || !b) return a || b;
        if (a.t !== b.t) return a.t > b.t ? a : b;
        if (a.h !== b.h) return a.h ? a : b;
        return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
    }

    function merge(a, b) {
        const result = { ...a };
        for (const id of Object.keys(b)) result[id] = newest(a[id], b[id]);
        return result;
    }

    const sameEntry = (a, b) => JSON.stringify(a) === JSON.stringify(b);

    // True when `a` holds something that `b` is missing.
    const differs = (a, b) => Object.keys(a).some(id => !sameEntry(a[id], b[id]));

    function save() {
        try {
            localStorage.setItem(KEY, JSON.stringify(cards));
            return true;
        } catch (err) {
            alert('This browser could not save your progress. Export a backup before closing the page.');
            return false;
        }
    }

    function read() {
        try {
            return cleanCards(JSON.parse(localStorage.getItem(KEY)));
        } catch (err) {
            return {};
        }
    }

    function emit(source) {
        listeners.forEach(fn => fn(source));
    }

    function load() {
        const firstVisit = localStorage.getItem(KEY) === null;
        const seeded = localStorage.getItem(SEED_KEY) !== null;
        cards = read();

        if (firstVisit) {
            // Bring the checkmarks of the previous version along.
            const legacy = {};
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                legacy[key] = localStorage.getItem(key);
            }
            cards = fromLegacy(legacy);
        }
        if (!seeded) {
            const seed = {};
            INITIAL_PROGRESS.forEach(id => { seed[id] = { h: 1, t: LEGACY_TIME }; });
            cards = merge(cards, cleanCards(seed));
        }
        if ((firstVisit || !seeded) && save()) localStorage.setItem(SEED_KEY, '1');
    }

    function update(id, changes) {
        const before = cards[id];
        const entry = cleanEntry({
            ...before,
            ...changes,
            t: Math.max(Date.now(), (before ? before.t : 0) + 1)
        });
        cards[id] = entry;
        save();
        emit('edit');
    }

    function mergeIn(incoming, source) {
        const merged = merge(cards, incoming);
        if (!differs(merged, cards)) return 0;
        const changed = Object.keys(merged).filter(id => !sameEntry(merged[id], cards[id])).length;
        cards = merged;
        save();
        emit(source);
        return changed;
    }

    function replaceAll(incoming, source) {
        cards = incoming;
        save();
        emit(source);
    }

    // A restored backup must also win over what is in the cloud.
    function restore(incoming) {
        const now = Date.now();
        const result = {};
        for (const id of new Set([...Object.keys(cards), ...Object.keys(incoming)])) {
            const entry = incoming[id] || { h: 0 };
            result[id] = { ...entry, t: Math.max(now, (cards[id] ? cards[id].t : 0) + 1) };
        }
        replaceAll(result, 'edit');
    }

    function parseBackup(fileText) {
        const data = JSON.parse(fileText);
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('not a backup');
        if (data.format === 'national-dex-binder') return cleanCards(data.cards);
        const keys = Object.keys(data);
        if (keys.length && !keys.some(k => k.startsWith(LEGACY_PREFIX))) throw new Error('not a backup');
        return fromLegacy(data);
    }

    function toBackup() {
        return JSON.stringify({
            format: 'national-dex-binder',
            version: 2,
            exportedAt: new Date().toISOString(),
            cards
        }, null, 2);
    }

    window.addEventListener('storage', e => {
        if (e.key === KEY) {
            cards = read();
            emit('tab');
        }
    });

    load();

    return {
        get: id => cards[id] || null,
        has: id => Boolean(cards[id] && cards[id].h),
        all: () => cards,
        count: () => Object.values(cards).filter(e => e.h).length,
        owner: () => localStorage.getItem(OWNER_KEY),
        setOwner: uid => localStorage.setItem(OWNER_KEY, uid),
        onChange: fn => listeners.push(fn),
        update, merge, mergeIn, replaceAll, restore, differs, cleanCards, parseBackup, toBackup
    };
})();
