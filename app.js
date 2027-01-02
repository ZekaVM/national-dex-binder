// ============================================================
// APP - the three views and the two dialogs.
// ============================================================
const TOTAL_PAGES = 100;
const PER_PAGE = 16;
const JUMP = 5; // pages skipped by the -5 and +5 buttons
const GENS = ['Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar & Hisui', 'Paldea'];

const $ = id => document.getElementById(id);
const wide = window.matchMedia('(min-width: 900px)');

// Small helper: el('button', { class: 'x', onclick: fn }, 'text', child)
function el(tag, props = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(props)) {
        if (value === undefined || value === null || value === false) continue;
        if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
        else if (key === 'class') node.className = value;
        else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.filter(c => c !== null && c !== undefined && c !== false));
    return node;
}

// ------------------------------------------------------------
// Cards
// ------------------------------------------------------------
// "Flabébé" -> "flabebe", "Farfetch'd" -> "farfetchd", "Ho-Oh" -> "ho oh"
function simplify(text) {
    return text
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/♀/g, ' female').replace(/♂/g, ' male')
        .toLowerCase()
        .replace(/['’.:()]/g, '').replace(/[^a-z0-9%]+/g, ' ')
        .trim();
}

const cards = CARDS.map(([page, slot, gen, dex, sprite, name], i) => ({
    id: `${dex}_${sprite}`, number: i + 1, page, slot, gen, dex, sprite, name, key: simplify(name)
}));
const cardById = new Map(cards.map(c => [c.id, c]));
const pages = Array.from({ length: TOTAL_PAGES + 1 }, () => new Array(PER_PAGE + 1).fill(null));
cards.forEach(c => { pages[c.page][c.slot] = c; });

const pageCards = n => pages[n].filter(Boolean);
const owned = list => list.filter(c => Store.has(c.id)).length;
const percent = (have, total) => (total ? Math.floor((have / total) * 1000) / 10 : 0);

function sprite(card, cls) {
    return el('img', {
        src: `sprites/${card.sprite}.png`, alt: '', class: cls, loading: 'lazy', draggable: 'false',
        onerror: e => { e.target.style.visibility = 'hidden'; }
    });
}

// ------------------------------------------------------------
// Views
// ------------------------------------------------------------
let view = 'binder';
let page = 1;
let highlight = null;

function readPage() {
    const fromHash = /^#p(\d+)$/.exec(location.hash);
    const saved = fromHash ? fromHash[1] : localStorage.getItem('binder_page');
    return clampPage(parseInt(saved, 10) || 1);
}

const clampPage = n => Math.min(TOTAL_PAGES, Math.max(1, n));

// Like the real binder: page 1 is alone on the right, then 2-3, 4-5...
function spread(n) {
    if (!wide.matches) return [n];
    const left = n % 2 === 0 ? n : n - 1;
    return [left >= 1 ? left : null, left + 1 <= TOTAL_PAGES ? left + 1 : null];
}

function showView(next) {
    view = next;
    ['binder', 'list', 'pages'].forEach(v => { $(`view-${v}`).hidden = v !== view; });
    document.querySelectorAll('.tabs button').forEach(b => {
        if (b.dataset.view === view) b.setAttribute('aria-current', 'page');
        else b.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    render();
}

function goToPage(n, cardId = null) {
    const target = clampPage(n);
    const direction = Math.sign(target - page);
    page = target;
    highlight = cardId;
    localStorage.setItem('binder_page', page);
    history.replaceState(null, '', `#p${page}`);
    if (view !== 'binder') showView('binder');
    else renderBinder(direction);
}

function turn(step) {
    if (!wide.matches) {
        goToPage(page + step);
        return;
    }
    const left = page % 2 === 0 ? page : page - 1;
    const target = left + step * 2;
    if (target > TOTAL_PAGES || target < 0) return;
    goToPage(Math.max(1, target));
}

// ------------------------------------------------------------
// Binder
// ------------------------------------------------------------
function pocket(card, slot) {
    if (!card) return el('div', { class: 'pocket free', 'aria-hidden': 'true' });

    const entry = Store.get(card.id);
    const have = Store.has(card.id);
    const image = have && entry.c && entry.c.img;
    const node = el('button', {
        type: 'button',
        class: `pocket ${have ? 'have' : 'missing'}${card.id === highlight ? ' highlight' : ''}`,
        'data-id': card.id,
        'aria-pressed': String(have),
        'aria-label': `${card.name}, number ${card.dex}, slot ${slot}`
    });

    const plate = () => [
        el('span', { class: 'dex' }, `#${card.dex}`),
        sprite(card, 'sprite'),
        // Soft hyphen: lets the longest word break well on small phones.
        el('span', { class: 'name' }, card.name.replace('Gigantamax', 'Giganta\u00ADmax'))
    ];
    if (image) {
        const scan = Finish.wrap(el('img', {
            src: Catalog.image(image), alt: '', draggable: 'false',
            onerror: () => node.replaceChildren(...plate())
        }), entry.c);
        scan.classList.add('scan');
        node.append(scan);
    } else {
        node.append(...plate());
    }
    return node;
}

function pageSheet(n) {
    if (!n) return el('div', { class: 'page cover-inside', 'aria-hidden': 'true' });
    const list = pageCards(n);
    const sheet = el('div', { class: 'page', 'data-page': n });
    for (let s = 1; s <= PER_PAGE; s++) sheet.append(pocket(pages[n][s], s));
    if (!list.length) sheet.append(el('p', { class: 'empty-note' }, el('span', {}, 'Free page for new cards')));
    return sheet;
}

function pageTitle(numbers) {
    const list = numbers.flatMap(pageCards);
    const gens = [...new Set(list.map(c => c.gen))];
    const where = gens.length ? gens.map(g => GENS[g - 1] || `Gen ${g}`).join(' / ') : 'Free';
    return [
        el('strong', {}, `${numbers.length > 1 ? 'Pages' : 'Page'} ${numbers.join('–')}`),
        el('span', {}, list.length ? `${where} · ${owned(list)}/${list.length}` : where)
    ];
}

function renderBinder(direction = 0) {
    const numbers = spread(page);
    const stage = $('stage');
    stage.replaceChildren(...numbers.map(pageSheet));
    stage.classList.remove('from-left', 'from-right');
    if (direction) {
        void stage.offsetWidth; // restart the animation
        stage.classList.add(direction > 0 ? 'from-right' : 'from-left');
    }
    const shown = numbers.filter(Boolean);
    $('page-label').replaceChildren(...pageTitle(shown));
    $('prev').disabled = $('prev5').disabled = shown[0] === 1;
    $('next').disabled = $('next5').disabled = shown[shown.length - 1] === TOTAL_PAGES;
}

// Tap marks, hold (or right click) opens the details, swipe turns the page.
(function setupStage() {
    const stage = $('stage');
    let start = null;
    let holdTimer = null;
    let ignoreClick = false;

    const cardAt = e => {
        const node = e.target.closest('.pocket[data-id]');
        return node ? cardById.get(node.dataset.id) : null;
    };
    const cancel = () => {
        clearTimeout(holdTimer);
        start = null;
    };

    stage.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        ignoreClick = false;
        start = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse' };
        const card = cardAt(e);
        clearTimeout(holdTimer);
        if (card) {
            holdTimer = setTimeout(() => {
                ignoreClick = true;
                start = null;
                openCard(card);
            }, 500);
        }
    });
    stage.addEventListener('pointermove', e => {
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) clearTimeout(holdTimer);
    });
    stage.addEventListener('pointerup', e => {
        clearTimeout(holdTimer);
        if (!start) return;
        const dx = e.clientX - start.x;
        const dy = e.clientY - start.y;
        if (start.touch && Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            ignoreClick = true;
            turn(dx < 0 ? 1 : -1);
        }
        start = null;
    });
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener('pointerleave', cancel);

    stage.addEventListener('click', e => {
        // A click from the keyboard has detail 0 and never follows a hold.
        if (ignoreClick && e.detail !== 0) {
            ignoreClick = false;
            return;
        }
        const card = cardAt(e);
        if (card) toggle(card);
    });
    stage.addEventListener('contextmenu', e => {
        const card = cardAt(e);
        if (!card) return;
        e.preventDefault();
        clearTimeout(holdTimer);
        if (!$('card-dialog').open) openCard(card);
    });
})();

// ------------------------------------------------------------
// Marking
// ------------------------------------------------------------
function toggle(card) {
    const have = !Store.has(card.id);
    Store.update(card.id, { h: have ? 1 : 0 });
    toast(`${card.name}: ${have ? 'got it' : 'missing'}`,
        have && ['Which card?', () => openCard(card)],
        ['Undo', () => Store.update(card.id, { h: have ? 0 : 1 })]);
}

let toastTimer = null;
function toast(text, ...actions) {
    const box = $('toast');
    box.replaceChildren(el('span', {}, text), ...actions.filter(Boolean).map(([label, run]) =>
        el('button', { type: 'button', onclick: () => { box.hidden = true; run(); } }, label)));
    box.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { box.hidden = true; }, 5000);
}

// ------------------------------------------------------------
// List
// ------------------------------------------------------------
function matches(card, term) {
    if (!term) return true;
    const number = /^#?0*(\d+)$/.exec(term);
    if (number) return card.dex === Number(number[1]);
    // "male" is inside "female", so that one has to match the whole word.
    return simplify(term).split(' ').every(word =>
        (word === 'male' ? card.key.split(' ').includes(word) : card.key.includes(word)));
}

// "151 030/165, Reverse Holo"
const describe = c => (c ? [[c.set, c.num].filter(Boolean).join(' '), c.v].filter(Boolean).join(', ') : '');

const rowStatus = row => {
    const have = Store.has(row.dataset.id);
    const mark = row.querySelector('.mark');
    mark.setAttribute('aria-pressed', String(have));
    mark.textContent = have ? '✓' : '';
    row.classList.toggle('have', have);
    row.querySelector('.row-card').textContent = have ? describe(Store.get(row.dataset.id).c) : '';
};

function listRow(card) {
    const row = el('li', { class: 'row', 'data-id': card.id },
        el('button', { type: 'button', class: 'row-main', title: 'See it in the binder', onclick: () => goToPage(card.page, card.id) },
            sprite(card, 'row-sprite'),
            el('span', { class: 'row-text' },
                el('strong', {}, card.name),
                el('span', {}, `#${card.dex} · page ${card.page}, slot ${card.slot}`),
                el('span', { class: 'row-card' }))),
        el('button', { type: 'button', class: 'more', 'aria-label': `Details of ${card.name}`, onclick: () => openCard(card) }, '⋯'),
        el('button', { type: 'button', class: 'mark', 'aria-label': `Have ${card.name}`, onclick: () => toggle(card) }));
    rowStatus(row);
    return row;
}

function renderList() {
    const term = $('search').value.trim();
    const status = $('status-filter').value;
    const gen = $('gen-filter').value;
    const found = cards.filter(c =>
        (gen === 'all' || c.gen === Number(gen)) &&
        (status === 'all' || Store.has(c.id) === (status === 'collected')) &&
        matches(c, term));
    // New cards live at the end of the binder, so order by dex and not by page.
    found.sort((a, b) => a.dex - b.dex || a.number - b.number);
    if ($('sort-filter').value === 'desc') found.reverse();

    $('list-count').textContent = `${found.length} ${found.length === 1 ? 'card' : 'cards'}`;
    $('list').replaceChildren(...found.map(listRow));
    if (!found.length) {
        $('list').append(el('li', { class: 'nothing' }, 'No cards here. Try another name or change the filters.'));
    }
}

// ------------------------------------------------------------
// Progress
// ------------------------------------------------------------
function bar(have, total) {
    return el('span', { class: 'bar' }, el('span', { style: `width:${percent(have, total)}%` }));
}

function renderPages() {
    const have = owned(cards);
    const content = [el('div', { class: 'overall' },
        el('strong', {}, `${percent(have, cards.length)}%`),
        el('span', {}, `${have} of ${cards.length} cards, ${cards.length - have} to go`),
        bar(have, cards.length))];

    const pageButton = n => {
        const list = pageCards(n);
        const got = owned(list);
        return el('button', {
            type: 'button',
            class: `page-tile${list.length && got === list.length ? ' full' : ''}`,
            style: `--fill:${list.length ? (got / list.length) * 100 : 0}%`,
            'aria-label': `Page ${n}, ${got} of ${list.length}`,
            onclick: () => goToPage(n)
        }, el('strong', {}, n), el('span', {}, list.length ? `${got}/${list.length}` : 'free'));
    };

    const gens = [...new Set(cards.map(c => c.gen))].sort((a, b) => a - b);
    const used = new Set();
    gens.forEach(g => {
        const list = cards.filter(c => c.gen === g);
        const numbers = [...new Set(list.map(c => c.page))].filter(n => !used.has(n));
        numbers.forEach(n => used.add(n));
        content.push(el('section', { class: 'gen' },
            el('h2', {}, `Gen ${g} · ${GENS[g - 1] || ''}`,
                el('span', {}, el('strong', {}, `${percent(owned(list), list.length)}%`), ` ${owned(list)}/${list.length}`)),
            bar(owned(list), list.length),
            el('div', { class: 'page-tiles' }, ...numbers.map(pageButton))));
    });

    const free = pages.map((_, n) => n).filter(n => n >= 1 && !used.has(n));
    if (free.length) {
        content.push(el('section', { class: 'gen' },
            el('h2', {}, 'Free pages for new cards'),
            el('div', { class: 'page-tiles' }, ...free.map(pageButton))));
    }
    $('pages').replaceChildren(...content);
}

// ------------------------------------------------------------
// Card details
// ------------------------------------------------------------
let openedCard = null;

function openCard(card) {
    openedCard = card;
    const dialog = $('card-dialog');
    dialog.replaceChildren(
        el('div', { class: 'sheet-head' },
            el('div', {},
                el('h2', { id: 'card-title' }, card.name),
                el('p', {}, `#${card.dex} · page ${card.page}, slot ${card.slot} · card ${card.number}`)),
            el('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => dialog.close() }, '✕')),
        el('div', { id: 'card-current', class: 'current' }),
        el('section', { id: 'card-version', class: 'version' }),
        el('section', { id: 'card-finder', class: 'finder' }));
    renderCurrent();
    renderFinder();
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
}

const chosenCard = () => (Store.get(openedCard.id) || {}).c || {};

function saveChoice(changes) {
    Store.update(openedCard.id, { c: { ...chosenCard(), ...changes }, h: 1 });
    renderCurrent();
}

// The picture, the "have it" button and the note.
function renderCurrent() {
    const card = openedCard;
    const entry = Store.get(card.id) || {};
    const c = entry.c || {};
    const have = Store.has(card.id);
    const drawing = () => el('div', { class: 'current-sprite' }, sprite(card, 'sprite'));

    let picture = drawing();
    if (c.img) {
        const scan = Finish.wrap(el('img', {
            src: Catalog.image(c.img, true), alt: [c.name || card.name, c.v].filter(Boolean).join(', '),
            onerror: () => picture.replaceWith(drawing())
        }), c);
        picture = el('div', { class: 'current-scan' }, scan,
            Finish.simulated(c.v) && el('p', { class: 'small' }, 'Simulated finish'));
    }

    $('card-current').replaceChildren(
        picture,
        el('div', { class: 'current-info' },
            el('button', {
                type: 'button', class: `primary${have ? ' on' : ''}`, 'aria-pressed': String(have),
                onclick: () => { Store.update(card.id, { h: have ? 0 : 1 }); renderCurrent(); }
            }, have ? '✓ I have it' : 'Mark as collected'),
            ...(c.set || c.num ? [el('p', { class: 'chosen' },
                el('strong', {}, c.set || ''), ` ${c.num || ''}`,
                c.v && el('span', {}, c.v))] : []),
            el('label', {}, 'Note', el('input', {
                type: 'text', value: entry.n || '', maxlength: 120,
                onchange: e => Store.update(card.id, { n: e.target.value })
            })),
            ...(Object.keys(c).length ? [el('button', {
                type: 'button', class: 'link',
                onclick: () => { Store.update(card.id, { c: null }); renderCurrent(); markChosen(); }
            }, 'Clear this card')] : [])));
    renderVersions();
}

// ------------------------------------------------------------
// Version: reverse holo, stamps...
// ------------------------------------------------------------
async function renderVersions() {
    const box = $('card-version');
    const card = openedCard;
    const c = chosenCard();
    box.hidden = !(c.id || c.set);
    if (box.hidden) return;
    try {
        await Catalog.load();
    } catch (err) {
        return; // the finder below shows the problem
    }
    if (openedCard !== card) return;

    const known = Catalog.cards(card.dex).find(k => k.id === c.id);
    const names = known ? [...known.versions] : [];
    if (c.v && !names.includes(c.v)) names.push(c.v);

    const other = el('form', {
        class: 'other-version', hidden: names.length > 0,
        onsubmit: e => {
            e.preventDefault();
            const value = e.target.elements.version.value.trim();
            if (value) saveChoice({ v: value });
        }
    },
    el('input', {
        type: 'text', name: 'version', list: 'version-list', maxlength: 60, autocomplete: 'off',
        placeholder: 'Type or pick, e.g. Play! Pokémon', 'aria-label': 'Other version'
    }),
    el('datalist', { id: 'version-list' }, ...Catalog.versions().map(v => el('option', { value: v }))),
    el('button', { type: 'submit' }, 'Save'));

    box.replaceChildren(
        el('h3', {}, c.v ? 'Version' : 'Which version is it?'),
        el('div', { class: 'chips' },
            ...names.map(name => el('button', {
                type: 'button', class: 'chip', 'aria-pressed': String(name === c.v),
                onclick: () => saveChoice({ v: name === c.v ? '' : name })
            }, name)),
            names.length > 0 && el('button', {
                type: 'button', class: 'chip',
                onclick: () => { other.hidden = false; other.elements.version.focus(); }
            }, 'Other…')),
        ...(known && known.usual
            ? [el('p', { class: 'small' }, 'Usual versions for this rarity, not confirmed for this card.')] : []),
        other);
}

// ------------------------------------------------------------
// Finder: every card of this Pokémon
// ------------------------------------------------------------
// Which cards fit a pocket such as "Sandslash - Alolan" or "Mega Gengar".
const FORMS = [
    [/Alolan$/, /\bAlolan\b/], [/Galarian/, /\bGalarian\b/], [/Hisuian/, /\bHisuian\b/], [/Paldean/, /\bPaldean\b/],
    [/^(Mega|Primal) /, /^(M|Mega|Primal) |\bMega /], [/^Gigantamax /, /\bVMAX\b/]
];

function fitsPocket(card, list) {
    const form = FORMS.find(([pocketName]) => pocketName.test(card.name));
    const fits = form
        ? list.filter(k => form[1].test(k.name))
        : list.filter(k => !FORMS.slice(0, 5).some(([, cardName]) => cardName.test(k.name)));
    // "Mega Charizard X" doesn't take the cards of "Mega Charizard Y".
    const letter = / ([XY])$/.exec(card.name);
    const other = letter && new RegExp(` ${letter[1] === 'X' ? 'Y' : 'X'}\\b`);
    const exact = form && other ? fits.filter(k => !other.test(k.name)) : fits;
    return exact.length ? exact : list;
}

// Page of the Pokémon on TCG Collector, to compare versions.
function collectorLink(card) {
    const species = cards.find(c => c.dex === card.dex).name.split(' - ')[0].replace(/ Core$/, '');
    return `https://www.tcgcollector.com/pokedex/${card.dex}/${simplify(species).replace(/ /g, '-')}/intl`;
}

function cardTile(known) {
    const picture = el('img', { alt: '', loading: 'lazy' });
    let source = 0;
    picture.addEventListener('error', () => {
        source++;
        if (source < known.images.length) picture.src = Catalog.image(known.images[source]);
        else picture.replaceWith(el('span', { class: 'no-image' }, known.name));
    });
    picture.src = Catalog.image(known.images[0]);

    return el('button', {
        type: 'button', class: 'result', 'data-card': known.id,
        'aria-label': `${known.name}, ${known.set} ${known.number}`,
        onclick: () => {
            const again = chosenCard().id === known.id;
            saveChoice({
                id: known.id, name: known.name, set: known.set, num: known.number,
                img: known.images[source] || '',
                v: again ? chosenCard().v : (known.versions.length === 1 && !known.usual ? known.versions[0] : '')
            });
            markChosen();
            $('card-dialog').scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, picture, el('strong', {}, known.set), el('span', {}, `${known.number} · ${known.year}`));
}

function markChosen() {
    const id = chosenCard().id;
    $('card-finder').querySelectorAll('.result').forEach(tile => {
        tile.setAttribute('aria-pressed', String(tile.dataset.card === id));
    });
}

async function renderFinder() {
    const box = $('card-finder');
    const card = openedCard;
    box.replaceChildren(el('h3', {}, 'Which card do you have?'), el('p', { class: 'small' }, 'Loading cards…'));
    try {
        await Catalog.load();
    } catch (err) {
        if (openedCard !== card) return;
        box.replaceChildren(el('h3', {}, 'Which card do you have?'),
            el('p', { class: 'small' }, 'Could not load the card list. Check your connection.'),
            el('button', { type: 'button', class: 'link', onclick: () => { renderFinder(); renderVersions(); } }, 'Try again'));
        return;
    }
    if (openedCard !== card) return;

    const everything = Catalog.cards(card.dex);
    const fitting = fitsPocket(card, everything);
    let showAll = false;
    const filter = el('input', {
        type: 'search', placeholder: 'Set, number or year', 'aria-label': 'Filter cards', autocomplete: 'off', oninput: () => draw()
    });
    const count = el('p', { class: 'small' });
    const grid = el('div', { class: 'results' });
    const more = el('button', { type: 'button', class: 'link', onclick: () => { showAll = true; draw(); } });

    function draw() {
        const words = simplify(filter.value).split(' ').filter(Boolean);
        // A filter looks at everything, so a card is never hidden from a search.
        const source = showAll || words.length ? everything : fitting;
        const found = source.filter(k => {
            const where = simplify(`${k.name} ${k.set} ${k.setPt} ${k.number} ${k.shortNumber} ${k.year}`).split(' ');
            return words.every(word => (/^\d+$/.test(word) ? where.includes(word) : where.some(w => w.startsWith(word))));
        });
        count.textContent = `${found.length} ${found.length === 1 ? 'card' : 'cards'}`;
        grid.replaceChildren(...found.map(cardTile));
        more.hidden = source === everything || fitting.length === everything.length;
        more.textContent = `Show all ${everything.length} ${card.name.split(' - ')[0].replace(/^(Mega|Primal|Gigantamax) /, '')} cards`;
        markChosen();
    }

    const byHand = el('form', {
        class: 'by-hand',
        onsubmit: e => {
            e.preventDefault();
            const { set, num } = e.target.elements;
            if (!set.value.trim() && !num.value.trim()) return;
            saveChoice({ id: '', name: '', img: '', v: '', set: set.value, num: num.value });
            markChosen();
            $('card-dialog').scrollTo({ top: 0, behavior: 'smooth' });
        }
    },
    el('label', {}, 'Set', el('input', { type: 'text', name: 'set', maxlength: 60 })),
    el('label', {}, 'Number', el('input', { type: 'text', name: 'num', maxlength: 12 })),
    el('button', { type: 'submit' }, 'Save'));

    box.replaceChildren(
        el('h3', {}, 'Which card do you have?'), filter, count, grid, more,
        el('details', {}, el('summary', {}, 'My card is not here'), byHand),
        el('a', { class: 'outside', href: collectorLink(card), target: '_blank', rel: 'noopener' }, 'Compare on TCG Collector ↗'));
    draw();
}

// ------------------------------------------------------------
// Sync and backup
// ------------------------------------------------------------
const SYNC_LABEL = {
    off: 'Backup', loading: 'Loading', 'signed-out': 'Sign in', saving: 'Saving',
    synced: 'Synced', offline: 'Offline', error: 'Sync error'
};
const SYNC_TEXT = {
    off: 'Your collection is saved only in this browser. Cloud sync is not set up yet: see README.md.',
    loading: 'Connecting…',
    'signed-out': 'Sign in to see the same collection on your phone and computer.',
    saving: 'Saving to your account…',
    synced: 'Everything is saved to your account.',
    offline: 'No connection. Changes stay in this browser and go up when you are back online.',
    error: ''
};

function renderSync() {
    const status = Sync.status();
    $('sync-dot').className = `dot ${status}`;
    $('sync-label').textContent = SYNC_LABEL[status];
    if ($('menu-dialog').open) renderMenu();
}

function renderMenu() {
    const status = Sync.status();
    const user = Sync.user();
    $('menu-dialog').replaceChildren(
        el('div', { class: 'sheet-head' },
            el('h2', { id: 'menu-title' }, 'Sync and backup'),
            el('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => $('menu-dialog').close() }, '✕')),
        el('p', {}, Sync.message() || SYNC_TEXT[status]),
        ...(user ? [el('p', { class: 'account' }, user.email)] : []),
        el('div', { class: 'menu-actions' },
            status === 'signed-out' && el('button', { type: 'button', class: 'primary', onclick: Sync.signIn }, 'Sign in with Google'),
            (status === 'error' || status === 'offline') && el('button', { type: 'button', class: 'primary', onclick: Sync.retry }, 'Try again'),
            user && el('button', { type: 'button', onclick: Sync.signOut }, 'Sign out'),
            el('button', { type: 'button', onclick: exportBackup }, 'Export backup'),
            el('button', { type: 'button', onclick: () => $('import-file').click() }, 'Import backup')));
}

function exportBackup() {
    const url = URL.createObjectURL(new Blob([Store.toBackup()], { type: 'application/json' }));
    const link = el('a', { href: url, download: `pokedex-binder-${new Date().toISOString().slice(0, 10)}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function importBackup(file) {
    let incoming;
    try {
        incoming = Store.parseBackup(await file.text());
    } catch (err) {
        alert('This file is not a binder backup.');
        return;
    }
    const inFile = Object.values(incoming).filter(e => e.h).length;
    const done = text => { $('menu-dialog').close(); toast(text); };

    $('menu-dialog').replaceChildren(
        el('div', { class: 'sheet-head' }, el('h2', { id: 'menu-title' }, 'Import backup')),
        el('p', {}, `The file has ${inFile} collected cards. This browser has ${Store.count()}.`),
        el('div', { class: 'menu-actions' },
            el('button', {
                type: 'button', class: 'primary',
                onclick: () => {
                    Store.mergeIn(incoming, 'edit');
                    done(`Merged. You have ${Store.count()} cards.`);
                }
            }, 'Merge'),
            el('p', { class: 'small' }, 'Adds what is in the file and keeps your newer changes.'),
            el('button', {
                type: 'button',
                onclick: () => {
                    if (!confirm(`Replace everything with the ${inFile} cards from the file?`)) return;
                    Store.restore(incoming);
                    done(`Replaced. You have ${Store.count()} cards.`);
                }
            }, 'Replace everything'),
            el('p', { class: 'small' }, 'Goes back to exactly what is in the file.'),
            el('button', { type: 'button', onclick: renderMenu }, 'Cancel')));
}

// ------------------------------------------------------------
// Start
// ------------------------------------------------------------
function render() {
    $('total').textContent = `${Store.count()} / ${cards.length}`;
    if (view === 'binder') renderBinder();
    if (view === 'list') renderList();
    if (view === 'pages') renderPages();
}

Store.onChange(source => {
    // In the list, keep the rows where they are while you mark them.
    if (view === 'list' && source === 'edit') {
        $('total').textContent = `${Store.count()} / ${cards.length}`;
        document.querySelectorAll('#list .row').forEach(rowStatus);
        return;
    }
    const focused = document.activeElement && document.activeElement.dataset.id;
    render();
    if (focused && view === 'binder') {
        const node = $('stage').querySelector(`[data-id="${CSS.escape(focused)}"]`);
        if (node) node.focus({ preventScroll: true });
    }
});
Sync.onChange(renderSync);

$('gen-filter').append(el('option', { value: 'all' }, 'All gens'),
    ...GENS.map((name, i) => el('option', { value: i + 1 }, `Gen ${i + 1} · ${name}`)));
$('prev').addEventListener('click', () => turn(-1));
$('next').addEventListener('click', () => turn(1));
$('prev5').addEventListener('click', () => goToPage(page - JUMP));
$('next5').addEventListener('click', () => goToPage(page + JUMP));
$('page-label').addEventListener('click', () => showView('pages'));
$('menu-btn').addEventListener('click', () => { renderMenu(); $('menu-dialog').showModal(); });
document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));
['status-filter', 'gen-filter', 'sort-filter'].forEach(id => $(id).addEventListener('change', renderList));

let searchTimer = null;
$('search').addEventListener('input', () => {
    // When searching for a card you want to see it, whether you have it or not.
    if ($('search').value.trim()) $('status-filter').value = 'all';
    clearTimeout(searchTimer);
    searchTimer = setTimeout(renderList, 120);
});

$('import-file').addEventListener('change', e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) importBackup(file);
});

// Tapping outside a dialog closes it.
document.querySelectorAll('dialog').forEach(dialog => dialog.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
}));

document.addEventListener('keydown', e => {
    if (view !== 'binder' || document.querySelector('dialog[open]')) return;
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    if (e.shiftKey) goToPage(page + step * JUMP);
    else turn(step);
});
wide.addEventListener('change', () => { if (view === 'binder') renderBinder(); });
window.addEventListener('hashchange', () => goToPage(readPage()));

page = readPage();
showView('binder');
renderSync();
