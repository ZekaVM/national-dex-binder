// ============================================================
// TCGDEX - looks up real cards (free API, no key): https://tcgdex.dev
// ============================================================
const Tcgdex = (() => {
    const API = 'https://api.tcgdex.net/v2';
    const PER_PAGE = 30;

    async function getJson(url) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`TCGdex answered ${response.status}`);
        return response.json();
    }

    return {
        PER_PAGE,
        languages: [['pt', 'Português'], ['en', 'English'], ['es', 'Español']],

        search(name, lang, page) {
            const query = `name=${encodeURIComponent(name)}&pagination:page=${page}&pagination:itemsPerPage=${PER_PAGE}`;
            return getJson(`${API}/${lang}/cards?${query}`);
        },

        details: (id, lang) => getJson(`${API}/${lang}/cards/${encodeURIComponent(id)}`),

        // The API gives image addresses without quality and extension.
        image: (base, quality = 'low') => `${base}/${quality}.webp`
    };
})();
