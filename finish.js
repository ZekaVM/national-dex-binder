// ============================================================
// FINISH - draws a version over the picture of the card.
//
// The databases have one picture per card, not one per version, so the
// foil and the stamp are simulated with layers on top of it.
// ============================================================
const Finish = (() => {
    // Pattern of the foil, by the word that comes before "Holo".
    const PATTERNS = [
        [/cosmos|galaxy|starlight|glitter|firework/i, 'dots'],
        [/cracked|crosshatch|tinsel|mirror|league/i, 'shards'],
        [/ball|energy|rocket/i, 'rings']
    ];
    const TINTS = [
        [/master/i, '#b46bff'], [/great|quick/i, '#4aa3ff'], [/ultra/i, '#ffd23f'], [/love/i, '#ff8ccf'],
        [/friend|dusk/i, '#63d471'], [/pok[eé] ?ball|rocket/i, '#ff6a5e'], [/gold/i, '#ffc93c']
    ];
    // Cards whose foil covers everything and not only the picture.
    const FULL_ART = /(\bex|EX|GX|\bV|VMAX|VSTAR|V-UNION|LV\.X|BREAK|LEGEND|★|☆)$/;
    const SHORT = [
        [/play! pok[eé]mon/i, 'PLAY!'], [/prerelease|pre-release/i, 'PRERELEASE'], [/set logo/i, 'SET LOGO'],
        [/staff/i, 'STAFF'], [/worlds deck/i, 'WORLDS'], [/pok[eé]mon center/i, 'P. CENTER'], [/1st edition/i, '1st ED.']
    ];

    const first = (table, text) => (table.find(([test]) => test.test(text)) || [])[1];

    // "Play! Pokémon stamp · Cosmos Holo" -> what to draw
    function read(version, card = {}) {
        const text = version || '';
        const parts = text.split(' · ');
        const finish = parts.length > 1 ? parts.pop() : text;
        const stampText = parts[0] !== finish || parts.length > 1 ? parts.join(', ') : (/stamp|edition|staff/i.test(text) ? text : '');
        const foil = /non-holo/i.test(finish) ? null
            : /reverse/i.test(finish) ? 'frame'
                : /holo|foil/i.test(finish) ? 'picture' : null;

        const [number, total] = String(card.num || '').split('/').map(Number);
        const full = FULL_ART.test(card.name || '') || (total && number > total);
        return {
            area: foil === 'picture' && full ? 'full' : foil,
            pattern: foil ? first(PATTERNS, finish) : null,
            tint: first(TINTS, finish),
            stamps: stampText ? stampText.split(', ').map(s => first(SHORT, s) || s.replace(/ stamp$/i, '').slice(0, 14)) : []
        };
    }

    function layer(...names) {
        const node = document.createElement('span');
        node.className = names.filter(Boolean).join(' ');
        return node;
    }

    // Wraps a card picture with the layers of its version.
    function wrap(picture, card) {
        const look = read(card.v, card);
        const box = layer('card-art');
        box.append(picture);
        if (look.area) {
            const sheen = layer('foil', 'sheen', look.area);
            const pattern = look.pattern && layer('foil', look.pattern, look.area);
            box.append(...[sheen, pattern].filter(Boolean));
            if (look.tint) box.style.setProperty('--tint', look.tint);
        }
        if (look.stamps.length) {
            const stamps = layer('stamps', look.stamps.includes('1st ED.') && 'edition');
            look.stamps.forEach(text => {
                const stamp = layer('stamp');
                stamp.textContent = text;
                stamps.append(stamp);
            });
            box.append(stamps);
        }
        return box;
    }

    return { read, wrap, simulated: version => { const l = read(version); return Boolean(l.area || l.stamps.length); } };
})();
