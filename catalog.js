// ============================================================
// CATALOG - every English and Portuguese card of each Pokémon.
//
// The data is in catalog.json, built by tools/build-catalog.js from two
// open databases. It is downloaded the first time a card is opened.
// ============================================================
const Catalog = (() => {
    const TCGDEX = 'https://assets.tcgdex.net';
    const POKEMONTCG = 'https://images.pokemontcg.io';
    const TCGPLAYER = 'https://tcgplayer-cdn.tcgplayer.com/product'; 
    const FILE = 'catalog.json?v=3'; // raise it when the file changes
    let loading = null;
    let data = null;

    function load() {
        loading = loading || fetch(FILE)
            .then(response => {
                if (!response.ok) throw new Error(`catalog.json answered ${response.status}`);
                return response.json();
            })
            .then(json => { data = json; })
            .catch(err => {
                loading = null; // try again next time
                throw err;
            });
        return loading;
    }

    // Newest first, in the order of the file.
    function cards(dex) {
        return (data.cards[dex] || []).map(([setIndex, number, name, otherPicture]) => {
            const [set, serie, setName, year, total, setNamePt] = data.sets[setIndex];
            const images = [`${TCGDEX}/en/${serie}/${set}/${encodeURIComponent(number)}`];
            // The second source is a file name of Pokémon TCG Data or a product number of TCGplayer.
            if (typeof otherPicture === 'number') images.push(`${TCGPLAYER}/${otherPicture}`);
            else if (otherPicture) images.push(`${POKEMONTCG}/${otherPicture}.png`);
            return {
                id: `${set}-${number}`, name, year,
                set: setName, setPt: setNamePt || '',
                number: total && /^\d+$/.test(number) ? `${number}/${total}` : number,
                shortNumber: number.replace(/^0+(?=\d)/, ''),
                images
            };
        });
    }

    return {
        FILE,
        HOSTS: [`${TCGDEX}/`, `${POKEMONTCG}/`, `${TCGPLAYER}/`],
        load,
        cards,
        // TCGdex and TCGplayer addresses come without size and extension.
        image(address, large = false) {
            if (address.endsWith('.png')) return large ? address.replace(/\.png$/, '_hires.png') : address;
            if (address.startsWith(TCGPLAYER)) return `${address}_${large ? 'in_1000x1000' : '200w'}.jpg`;
            return `${address}/${large ? 'high' : 'low'}.webp`;
        }
    };
})();
