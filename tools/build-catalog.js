// Builds catalog.json, the list of English and Portuguese cards of each
// Pokémon. The item and Japanese cards are in special-cards.js.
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

// TCGplayer pictures, for the cards that have none in the two databases.
// TCGdex carries the product number; these promos are still without it there.
// (from https://tcgcsv.com/tcgplayer/3/24451/products)
const TCGPLAYER = {
    'mep-055': 709969, 'mep-056': 709970, 'mep-057': 709971, 'mep-058': 709972, 'mep-059': 709973, 'mep-060': 709974,
    'mep-061': 709975, 'mep-062': 709976, 'mep-063': 709977, 'mep-111': 730455, 'mep-112': 730453, 'mep-113': 730451,
    'mep-114': 730130, 'mep-115': 732591, 'mep-116': 731807, 'mep-117': 731799
};
function tcgplayerId(id, card) {
    const variants = (Array.isArray(card.variants) ? card.variants : []).filter(v => v.thirdParty && v.thirdParty.tcgplayer);
    const plain = variants.find(v => !v.stamp && v.size !== 'jumbo') || variants[0];
    return (card.thirdParty && card.thirdParty.tcgplayer) || (plain && plain.thirdParty.tcgplayer) || TCGPLAYER[id] || 0;
}

const plainNumber = n => String(n).toUpperCase().replace(/^([A-Z]*)0+(?=\d)/, '$1');
const plainName = n => n.normalize('NFD').toLowerCase().replace(/[^a-z0-9]/g, '');

// ------------------------------------------------------------
// Build
// ------------------------------------------------------------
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

const byDex = {};
const outSets = [];
const stats = { cards: 0, added: 0 };

sets.forEach(({ serie, info, cards }, setIndex) => {
    const otherId = otherSetId(info.id, ptcgIds);
    const others = otherId ? ptcgCards(otherId) : [];
    const byName = MATCH_BY_NAME.has(info.id);
    const matched = new Set();
    const find = c => others.find(o => !matched.has(o) && (byName
        ? plainName(o.name) === plainName(c.name.en || '')
        : plainNumber(o.number) === plainNumber(c.number)));

    const add = (dexes, number, name, other, product = 0) => {
        // Second picture source, for when TCGdex doesn't have one.
        const picture = other && /^https:\/\/images\.pokemontcg\.io\/(.+)\.png$/.exec(other.images.small);
        const entry = [setIndex, number, name, picture ? picture[1] : product];
        while (!entry[entry.length - 1]) entry.pop();
        dexes.forEach(d => (byDex[d] = byDex[d] || []).push(entry));
        stats.cards++;
    };

    const ordered = [...cards].sort((a, b) => a.number.localeCompare(b.number, 'en', { numeric: true }));
    for (const card of ordered) {
        const other = find(card);
        if (other) matched.add(other);
        add(card.dexId, card.number, card.name.en || card.name.pt, other, tcgplayerId(`${info.id}-${card.number}`, card));
    }
    // Cards that only the second database has.
    if (!byName && info.id !== 'exu') {
        const taken = new Set(info.id === 'ex10' ? sets.find(s => s.info.id === 'exu').cards.map(c => plainNumber(c.number)) : []);
        for (const other of others) {
            if (matched.has(other) || taken.has(plainNumber(other.number)) || !other.nationalPokedexNumbers) continue;
            add(other.nationalPokedexNumbers, other.number, other.name, other);
            stats.added++;
        }
    }

    const english = info.name.en || info.name.pt || info.name.fr;
    const portuguese = info.name.pt && info.name.pt !== english ? info.name.pt : 0;
    const row = [info.id, serie, english, dateOf({ info }).slice(0, 4), (info.cardCount && info.cardCount.official) || 0, portuguese];
    while (!row[row.length - 1]) row.pop();
    outSets.push(row);
});

const lines = Object.keys(byDex).sort((a, b) => a - b).map(d => `"${d}":${JSON.stringify(byDex[d])}`);
fs.writeFileSync(path.join(__dirname, '..', 'catalog.json'),
    `{"built":"${new Date().toISOString().slice(0, 10)}",\n"sets":${JSON.stringify(outSets)},\n"cards":{\n${lines.join(',\n')}\n}}\n`);
console.log(stats, 'sets', outSets.length, 'pokemon', lines.length);
