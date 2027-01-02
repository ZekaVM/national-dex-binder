// ============================================================
// SPECIAL CARDS - pockets whose Pokémon has no ordinary card of its own.
//
// Each line is a pocket, written as in cards.js (dex_sprite), and the
// cards that show that form:
//   - item cards, which no list of Pokémon cards includes;
//   - Japanese cards, for forms that never came out in English;
//   - ids of cards that are already in catalog.json.
//
// name, set, year and number are what the app shows. "image" is the
// address of the picture, without it the app shows the name.
// ============================================================
const SPECIAL_CARDS = (() => {
    const item = (id, name, set, setPt, year, number, serie) => {
        const [setId, own] = id.split('-');
        return {
            id, name, set, setPt, year, number,
            images: [
                `https://assets.tcgdex.net/en/${serie}/${setId}/${own}`,
                `https://images.pokemontcg.io/${setId.replace('.', '')}/${own}.png`
            ]
        };
    };
    const japanese = (id, name, set, year, number) => (
        { id, name, set: `${set} (Japanese)`, setPt: 'japonesa', year, number, images: [] });

    return {
        // Rotom Dex, Phone, Bike and Drone
        '479_rotom-dex': [
            item('sm3-122', 'Rotom Dex Poké Finder Mode', 'Burning Shadows', 'Sombras Ardentes', '2017', '122/147', 'sm'),
            item('sm1-131', 'Rotom Dex', 'Sun & Moon', 'Sol e Lua', '2017', '131/149', 'sm'),
            item('sm1-159', 'Rotom Dex', 'Sun & Moon', 'Sol e Lua', '2017', '159/149', 'sm')
        ],
        '479_rotom-phone': [
            item('swsh3.5-64', 'Rotom Phone', "Champion's Path", 'Caminho do Campeão', '2020', '64/73', 'swsh')
        ],
        '479_rotom-bike': [
            item('swsh3.5-63', 'Rotom Bike', "Champion's Path", 'Caminho do Campeão', '2020', '63/73', 'swsh'),
            item('swsh1-181', 'Rotom Bike', 'Sword & Shield', 'Espada e Escudo', '2020', '181/202', 'swsh')
        ],
        '479_rotom-drone': [
            item('swsh4-151', 'Drone Rotom', 'Vivid Voltage', 'Voltagem Vívida', '2020', '151/185', 'swsh')
        ],
        '718_718-core': [
            item('xy10-108', 'Power Memory', 'Fates Collide', 'Fusão de Destinos', '2016', '108/124', 'xy')
        ],
        '25_10085': [
            japanese('ja-xyp-099', 'Cosplay Pikachu', 'XY-P Promo', '2014', '099/XY-P'),
            japanese('ja-xyp-247', 'Pikachu Libre', 'XY-P Promo', '2016', '247/XY-P'),
            'tk-xy-p-14', 'tk-xy-p-30'
        ],
        '172_172-spiky-eared': [
            japanese('ja-dptp-042', 'Spiky-eared Pichu M', 'DPt-P Promo', '2009', '042/DPt-P'),
            japanese('ja-movie12-009', 'Spiky-eared Pichu M', 'Movie Random Pack', '2009', '009/022'),
            japanese('ja-movie12-010', 'Spiky-eared Pichu M', 'Movie Random Pack', '2009', '010/022'),
            japanese('ja-movie12-011', 'Spiky-eared Pichu M', 'Movie Random Pack', '2009', '011/022')
        ]
    };
})();
