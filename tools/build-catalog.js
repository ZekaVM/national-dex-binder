// Builds catalog.json, the list of English and Portuguese cards of each
// Pokémon with their versions (reverse holo, stamps...).
//
//   git clone --depth 1 https://github.com/tcgdex/cards-database
//   git clone --depth 1 https://github.com/PokemonTCG/pokemon-tcg-data
//   npm install --no-save typescript
//   node tools/build-catalog.js <cards-database> <pokemon-tcg-data>
//
// The card files are read as text and only their literal values are used:
// no code from those repositories is executed.
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const [tcgdexDir, ptcgDir] = process.argv.slice(2);
if (!tcgdexDir || !ptcgDir) {
    console.error('Usage: node tools/build-catalog.js <cards-database> <pokemon-tcg-data>');
    process.exit(1);
}

// ------------------------------------------------------------
// Reading TCGdex
// ------------------------------------------------------------
function literal(node) {
    if (ts.isAsExpression(node) || ts.isParenthesizedExpression(node)) return literal(node.expression);
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
    if (ts.isObjectLiteralExpression(node)) {
        return Object.fromEntries(node.properties.filter(ts.isPropertyAssignment)
            .map(p => [p.name.text, literal(p.initializer)]));
    }
    return undefined;
}

function readObject(file) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, false);
    for (const statement of source.statements) {
        if (!ts.isVariableStatement(statement)) continue;
        for (const { initializer } of statement.declarationList.declarations) {
            if (initializer && ts.isObjectLiteralExpression(initializer)) return literal(initializer);
        }
    }
    throw new Error(`Nothing to read in ${file}`);
}

const names = (dir, test) => fs.readdirSync(dir, { withFileTypes: true }).filter(test).map(e => e.name);

// ------------------------------------------------------------
// Version names
// ------------------------------------------------------------
const FOILS = {
    pokeball: 'Poké Ball', greatball: 'Great Ball', ultraball: 'Ultra Ball', masterball: 'Master Ball',
    loveball: 'Love Ball', friendball: 'Friend Ball', quickball: 'Quick Ball', duskball: 'Dusk Ball',
    'player-reward': 'Player Rewards', 'professor-program': 'Professor Program'
};
const STAMPS = {
    '1st-edition': '1st Edition', 'set-logo': 'Set logo stamp', staff: 'Staff', 'pre-release': 'Prerelease',
    'player-rewards-program': 'Play! Pokémon stamp', 'w-promo': 'W stamp', 'pokemon-center': 'Pokémon Center stamp',
    'pokemon-center-ny': 'Pokémon Center NY stamp', gamestop: 'GameStop stamp', 'eb-games': 'EB Games stamp',
    snowflake: 'Snowflake stamp', 'trick-or-trade': 'Trick or Trade stamp', mcdonalds: "McDonald's stamp",
    '25th-celebration': '25th anniversary stamp', '30th-anniversary': '30th anniversary stamp',
    '30th-pokeday': 'Pokémon Day 30th stamp', 'pokemon-day': 'Pokémon Day stamp', 'pokemon-4-ever': 'Pokémon 4Ever stamp',
    'toys-r-us': 'Toys"R"Us stamp', 'build-a-bear': 'Build-A-Bear stamp', 'ace-trainer': 'Ace Trainer stamp',
    winner: 'Winner', judge: 'Judge'
};
const SUBTYPES = {
    '1999-2000-copyright': '1999-2000 copyright', 'no-e-reader': 'No e-Reader', 'phanphy-error': 'Phanpy error',
    'nintedo-error': 'Nintendo error'
};
const title = text => text.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');

// The stamps with a player's name are the World Championships decks. They are
// listed in the interface file as one block that starts with this comment.
function readPlayers() {
    const source = fs.readFileSync(path.join(tcgdexDir, 'interfaces.d.ts'), 'utf8');
    const block = source.split('worlds deck player signatures')[1].split('export interface')[0];
    return new Set([...block.matchAll(/'([a-z-]+)'/g)].map(m => m[1]));
}

function versionName(variant, players) {
    const foil = variant.foil ? `${FOILS[variant.foil] || title(variant.foil)} ` : '';
    const finish = {
        normal: 'Normal', holo: `${foil}Holo`, reverse: `${foil}Reverse Holo`,
        metal: 'Metal', lenticular: 'Lenticular'
    }[variant.type];
    const stamps = (variant.stamp || []).map(s =>
        (players.has(s) ? `Worlds deck (${title(s)})` : STAMPS[s] || `${title(s)} stamp`));
    const extras = [
        ...(variant.size === 'jumbo' ? ['Jumbo'] : []),
        ...stamps,
        ...(variant.subtype ? [SUBTYPES[variant.subtype] || title(variant.subtype)] : [])
    ];
    if (!extras.length) return finish;
    return `${extras.join(', ')} · ${finish === 'Normal' ? 'Non-holo' : finish}`;
}

// Plain versions first, then special foils, stamps, jumbo and Worlds decks.
function rank(name) {
    const plain = ['Normal', 'Holo', 'Reverse Holo'].indexOf(name);
    if (plain >= 0) return plain;
    if (name.startsWith('Worlds deck')) return 9;
    if (name.startsWith('Jumbo')) return 8;
    return name.includes(' · ') ? 5 : 4;
}

// For cards without registered versions: what is usual for the rarity.
function usualVersions(rarity) {
    if (['Common', 'Uncommon', 'Rare'].includes(rarity)) return ['Normal', 'Reverse Holo'];
    if (rarity === 'Rare Holo') return ['Holo', 'Reverse Holo'];
    if (!rarity || rarity === 'Promo') return ['Normal', 'Holo'];
    return ['Holo'];
}

// ------------------------------------------------------------
// Matching the sets of both databases
// ------------------------------------------------------------
const SAME_SET = {
    lc: 'base6', bog: 'bp', exu: 'ex10', hgssp: 'hsp', 'sm3.5': 'sm35', 'sm7.5': 'sm75', 'swsh3.5': 'swsh35',
    'swsh4.5': 'swsh45', 'swsh4.5sv': 'swsh45sv', 'swsh10.5': 'pgo', 'swsh12.5': 'swsh12pt5',
    'swsh12.5gg': 'swsh12pt5gg', cel25cc: 'cel25c', fut2020: 'fut20', 'sv10.5b': 'zsv10pt5', 'sv10.5w': 'rsv10pt5',
    '30th': 'me55', '30th-c': 'me55c', 'tk-ex-latia': 'tk1a', 'tk-ex-latio': 'tk1b', 'tk-ex-p': 'tk2a', 'tk-ex-m': 'tk2b'
};
// Reprint sets where each database numbers the cards its own way.
const MATCH_BY_NAME = new Set(['cel25cc', '30th-c']);

function otherSetId(id, known) {
    const modern = /^(sv|me)0?(\d+)(\.5)?$/.exec(id);
    const mcdonalds = /^20(\d\d)(bw|xy|sm|swsh|sv)$/.exec(id);
    const guess = SAME_SET[id]
        || (modern && `${modern[1]}${Number(modern[2])}${modern[3] ? 'pt5' : ''}`)
        || (mcdonalds && `mcd${mcdonalds[1]}`)
        || id;
    return known.has(guess) ? guess : null;
}

const plainNumber = n => String(n).toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
const plainName = n => n.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

// ------------------------------------------------------------
// Build
// ------------------------------------------------------------
const players = readPlayers();
const ptcgSets = JSON.parse(fs.readFileSync(path.join(ptcgDir, 'sets/en.json'), 'utf8'));
const ptcgIds = new Set(ptcgSets.map(s => s.id));
const ptcgCards = id => JSON.parse(fs.readFileSync(path.join(ptcgDir, `cards/en/${id}.json`), 'utf8'))
    .filter(c => c.supertype === 'Pokémon');

const sets = [];
const dataDir = path.join(tcgdexDir, 'data');
for (const serieName of names(dataDir, e => e.isDirectory())) {
    const serie = readObject(path.join(dataDir, `${serieName}.ts`));
    if (serie.id === 'tcgp') continue; // TCG Pocket is not printed
    for (const setName of names(path.join(dataDir, serieName), e => e.isDirectory())) {
        const info = readObject(path.join(dataDir, serieName, `${setName}.ts`));
        const cards = names(path.join(dataDir, serieName, setName), e => e.name.endsWith('.ts')).map(file => ({
            number: decodeURIComponent(file.slice(0, -3)),
            ...readObject(path.join(dataDir, serieName, setName, file))
        })).filter(c => c.category === 'Pokemon' && (c.name.en || c.name.pt));
        if (cards.length) sets.push({ serie: serie.id, info, cards });
    }
}
const dateOf = s => String(typeof s.info.releaseDate === 'object'
    ? s.info.releaseDate.en || Object.values(s.info.releaseDate)[0] : s.info.releaseDate);
sets.sort((a, b) => dateOf(b).localeCompare(dateOf(a)) || a.info.id.localeCompare(b.info.id));

const used = new Map(); // version name -> how many cards
const byDex = {};
const outSets = [];
const stats = { cards: 0, usual: 0, added: 0 };

sets.forEach(({ serie, info, cards }, setIndex) => {
    const otherId = otherSetId(info.id, ptcgIds);
    const others = otherId ? ptcgCards(otherId) : [];
    const byName = MATCH_BY_NAME.has(info.id);
    const matched = new Set();
    const find = c => others.find(o => !matched.has(o) && (byName
        ? plainName(o.name) === plainName(c.name.en || '')
        : plainNumber(o.number) === plainNumber(c.number)));

    const add = (dexes, number, name, versions, usual, other) => {
        const unique = [...new Set(versions)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
        unique.forEach(v => used.set(v, (used.get(v) || 0) + 1));
        // Second picture source, for when TCGdex doesn't have one.
        const picture = other && /^https:\/\/images\.pokemontcg\.io\/(.+)\.png$/.exec(other.images.small);
        const entry = [setIndex, number, name, unique, usual ? 1 : 0, picture ? picture[1] : 0];
        while (!entry[entry.length - 1]) entry.pop();
        dexes.forEach(d => (byDex[d] = byDex[d] || []).push(entry));
        stats.cards++;
        if (usual) stats.usual++;
    };

    const ordered = [...cards].sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }));
    for (const card of ordered) {
        const other = find(card);
        if (other) matched.add(other);
        let versions = null;
        if (Array.isArray(card.variants)) {
            versions = card.variants
                .filter(v => !v.languages || v.languages.some(l => l === 'en' || l === 'pt'))
                .map(v => versionName(v, players));
        } else if (card.variants) {
            versions = ['normal', 'holo', 'reverse'].filter(t => card.variants[t]).map(type => versionName({ type }, players));
        }
        const known = versions && versions.length > 0;
        add(card.dexId, card.number, card.name.en || card.name.pt,
            known ? versions : usualVersions(other ? other.rarity : card.rarity), !known, other);
    }
    // Cards that only the second database has.
    if (!byName && info.id !== 'exu') {
        const taken = new Set(info.id === 'ex10' ? sets.find(s => s.info.id === 'exu').cards.map(c => plainNumber(c.number)) : []);
        for (const other of others) {
            if (matched.has(other) || taken.has(plainNumber(other.number)) || !other.nationalPokedexNumbers) continue;
            add(other.nationalPokedexNumbers, other.number, other.name, usualVersions(other.rarity), true, other);
            stats.added++;
        }
    }

    const english = info.name.en || info.name.pt || info.name.fr;
    const portuguese = info.name.pt && info.name.pt !== english ? info.name.pt : 0;
    const row = [info.id, serie, english, dateOf({ info }).slice(0, 4), (info.cardCount && info.cardCount.official) || 0, portuguese];
    while (!row[row.length - 1]) row.pop();
    outSets.push(row);
});

// Each version name is stored once; cards point to it. Most common first.
const versions = [...used.keys()].sort((a, b) => used.get(b) - used.get(a) || a.localeCompare(b));
const position = new Map(versions.map((v, i) => [v, i]));
const seen = new Set();
Object.values(byDex).flat().forEach(entry => {
    if (seen.has(entry)) return;
    seen.add(entry);
    entry[3] = entry[3].map(v => position.get(v));
});

const lines = Object.keys(byDex).sort((a, b) => a - b).map(d => `"${d}":${JSON.stringify(byDex[d])}`);
fs.writeFileSync(path.join(__dirname, '..', 'catalog.json'),
    `{"built":"${new Date().toISOString().slice(0, 10)}",\n"sets":${JSON.stringify(outSets)},\n"versions":${JSON.stringify(versions)},\n"cards":{\n${lines.join(',\n')}\n}}\n`);
console.log(stats, 'sets', outSets.length, 'versions', versions.length, 'pokemon', lines.length);
