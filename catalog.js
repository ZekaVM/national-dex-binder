// ============================================================
// CATALOG - every English and Portuguese card of each Pokémon.
//
// The data is in catalog.json, built by tools/build-catalog.js from two
// open databases. It is downloaded the first time a card is opened.
// ============================================================
const Catalog = (() => {
    const TCGDEX = 'https://assets.tcgdex.net';
    const POKEMONTCG = 'https://images.pokemontcg.io';
    let loading = null;
    let data = null;

    function load() {
        loading = loading || fetch('catalog.json?v=1')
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
        return (data.cards[dex] || []).map(([setIndex, number, name, versions, usual, otherPicture]) => {
            const [set, serie, setName, year, total, setNamePt] = data.sets[setIndex];
            const images = [`${TCGDEX}/en/${serie}/${set}/${encodeURIComponent(number)}`];
            if (otherPicture) images.push(`${POKEMONTCG}/${otherPicture}.png`);
            return {
                id: `${set}-${number}`, name, year,
                set: setName, setPt: setNamePt || '',
                number: total && /^\d+$/.test(number) ? `${number}/${total}` : number,
                shortNumber: number.replace(/^0+(?=\d)/, ''),
                versions: versions.map(v => data.versions[v]),
                usual: Boolean(usual),
                images
            };
        });
    }

    return {
        HOSTS: [`${TCGDEX}/`, `${POKEMONTCG}/`],
        load,
        cards,
        versions: () => data.versions,
        // TCGdex addresses come without quality and extension.
        image(address, large = false) {
            if (address.endsWith('.png')) return large ? address.replace(/\.png$/, '_hires.png') : address;
            return `${address}/${large ? 'high' : 'low'}.webp`;
        }
    };
})();
