// Checks cards.js after an edit:  node tools/check-cards.js
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'cards.js'), 'utf8');
const cards = new Function(source + '\nreturn CARDS;')();

const errors = [];
const pockets = new Map();
const ids = new Map();

for (const [page, slot, gen, dex, sprite, name] of cards) {
    const where = `${name} (page ${page}, slot ${slot})`;
    if (!(page >= 1 && page <= 100)) errors.push(`${where}: page must be 1-100`);
    if (!(slot >= 1 && slot <= 16)) errors.push(`${where}: slot must be 1-16`);

    const pocket = `${page}/${slot}`;
    if (pockets.has(pocket)) errors.push(`${where}: pocket already used by ${pockets.get(pocket)}`);
    pockets.set(pocket, name);

    const id = `${dex}_${sprite}`;
    if (ids.has(id)) errors.push(`${where}: same dex and sprite as ${ids.get(id)}`);
    ids.set(id, name);

    if (!fs.existsSync(path.join(root, 'sprites', `${sprite}.png`))) {
        errors.push(`${where}: sprites/${sprite}.png not found`);
    }
}

if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
}
console.log(`OK: ${cards.length} cards, ${1600 - cards.length} free pockets.`);
