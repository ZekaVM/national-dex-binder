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

// The species name, used to look up real cards.
function speciesName(card) {
    const first = cards.find(c => c.dex === card.dex);
    return first.name.split(' - ')[0].replace(/ Core$/, '').replace(/[♀♂]/g, '').trim();
}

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
        node.append(el('img', {
            class: 'scan', src: Tcgdex.image(image), alt: '', draggable: 'false',
            onerror: () => node.replaceChildren(...plate())
        }));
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

const rowStatus = row => {
    const have = Store.has(row.dataset.id);
    const mark = row.querySelector('.mark');
    mark.setAttribute('aria-pressed', String(have));
    mark.textContent = have ? '✓' : '';
    row.classList.toggle('have', have);
};

function listRow(card) {
    const row = el('li', { class: 'row', 'data-id': card.id },
        el('button', { type: 'button', class: 'row-main', title: 'See it in the binder', onclick: () => goToPage(card.page, card.id) },
            sprite(card, 'row-sprite'),
            el('span', { class: 'row-text' },
                el('strong', {}, card.name),
                el('span', {}, `#${card.dex} · page ${card.page}, slot ${card.slot}`))),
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
            el('h2', {}, `Gen ${g} · ${GENS[g - 1] || ''}`, el('span', {}, `${owned(list)}/${list.length}`)),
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
    renderCardDialog();
    const dialog = $('card-dialog');
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
}

function saveDetails(card, changes, have) {
    const entry = Store.get(card.id) || {};
    const c = { ...entry.c, ...changes };
    Store.update(card.id, { c, h: have || entry.h ? 1 : 0 });
}

function renderCardDialog() {
    const card = openedCard;
    const entry = Store.get(card.id) || {};
    const c = entry.c || {};
    const have = Store.has(card.id);

    const field = (label, key, max) => el('label', {}, label,
        el('input', { type: 'text', value: c[key] || '', maxlength: max, onchange: e => saveDetails(card, { [key]: e.target.value }) }));

    const language = el('select', { onchange: e => saveDetails(card, { lang: e.target.value }) },
        el('option', { value: '' }, '–'),
        ...Tcgdex.languages.map(([code, name]) => el('option', { value: code, selected: c.lang === code }, name)));

    $('card-dialog').replaceChildren(
        el('div', { class: 'sheet-head' },
            el('div', {},
                el('h2', { id: 'card-title' }, card.name),
                el('p', {}, `#${card.dex} · page ${card.page}, slot ${card.slot} · card ${card.number}`)),
            el('button', { type: 'button', class: 'close', 'aria-label': 'Close', onclick: () => $('card-dialog').close() }, '✕')),
        el('div', { class: 'current' },
            c.img
                ? el('img', { class: 'current-scan', src: Tcgdex.image(c.img, 'high'), alt: c.name || card.name })
                : el('div', { class: 'current-sprite' }, sprite(card, 'sprite')),
            el('div', { class: 'current-info' },
                el('button', {
                    type: 'button', class: `primary${have ? ' on' : ''}`, 'aria-pressed': String(have),
                    onclick: () => { Store.update(card.id, { h: have ? 0 : 1 }); renderCardDialog(); }
                }, have ? '✓ I have it' : 'Mark as collected'),
                field('Set', 'set', 60),
                el('div', { class: 'pair' }, field('Number', 'num', 12), el('label', {}, 'Language', language)),
                el('label', {}, 'Note', el('input', {
                    type: 'text', value: entry.n || '', maxlength: 120,
                    onchange: e => Store.update(card.id, { n: e.target.value })
                })),
                Object.keys(c).length > 0 && el('button', {
                    type: 'button', class: 'link',
                    onclick: () => { Store.update(card.id, { c: null }); renderCardDialog(); }
                }, 'Clear card details'))),
        cardFinder(card));
}

function cardFinder(card) {
    const preferred = localStorage.getItem('binder_lang') || 'pt';
    const input = el('input', { type: 'search', value: speciesName(card), 'aria-label': 'Card name' });
    const lang = el('select', { 'aria-label': 'Card language' },
        ...Tcgdex.languages.map(([code, name]) => el('option', { value: code, selected: code === preferred }, name)));
    const info = el('p', { class: 'finder-info' });
    const results = el('div', { class: 'results' });
    const more = el('button', { type: 'button', class: 'link', hidden: true, onclick: () => search(nextPage) }, 'Show more');
    let nextPage = 1;
    let request = 0;

    async function search(pageNumber) {
        const name = input.value.trim();
        if (!name) return;
        const current = ++request;
        const code = lang.value;
        localStorage.setItem('binder_lang', code);
        if (pageNumber === 1) results.replaceChildren();
        more.hidden = true;
        info.textContent = 'Searching…';
        try {
            const found = await Tcgdex.search(name, code, pageNumber);
            if (current !== request) return;
            results.append(...found.map(item => result(item, code)));
            nextPage = pageNumber + 1;
            more.hidden = found.length < Tcgdex.PER_PAGE;
            info.textContent = results.children.length ? '' : 'Nothing found. Try another language or a shorter name.';
        } catch (err) {
            if (current === request) info.textContent = 'Could not reach TCGdex. Check your connection, or fill in the fields above by hand.';
        }
    }

    function result(item, code) {
        const label = `${item.name} ${item.id}`;
        return el('button', { type: 'button', class: 'result', title: label, 'aria-label': label, onclick: () => choose(item, code) },
            item.image
                ? el('img', { src: Tcgdex.image(item.image), alt: '', loading: 'lazy' })
                : el('span', { class: 'no-image' }, item.name),
            el('span', {}, item.id));
    }

    async function choose(item, code) {
        const chosen = { id: item.id, name: item.name, num: String(item.localId || ''), set: '', lang: code, img: item.image || '' };
        saveDetails(card, chosen, true);
        if (openedCard === card) {
            renderCardDialog();
            $('card-dialog').scrollTop = 0;
        }
        try {
            const full = await Tcgdex.details(item.id, code);
            const saved = (Store.get(card.id) || {}).c;
            // Only if the choice is still the same and the set was not typed meanwhile.
            if (full.set && full.set.name && saved && saved.id === item.id && !saved.set) {
                saveDetails(card, { set: full.set.name });
                if (openedCard === card && $('card-dialog').open) renderCardDialog();
            }
        } catch (err) {
            // The set name is a bonus: the card is already saved.
        }
    }

    return el('form', { class: 'finder', onsubmit: e => { e.preventDefault(); search(1); } },
        el('h3', {}, 'Which card do you have?'),
        el('div', { class: 'finder-bar' }, input, lang, el('button', { type: 'submit' }, 'Search')),
        info, results, more);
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
