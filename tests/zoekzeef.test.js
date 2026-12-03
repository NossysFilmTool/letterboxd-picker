// Zoeken zonder de app: de beoordeling per film, de eigen zeef, de volgorde en
// het aanvullen van pagina's (lib/zoekzeef.js), en de koppen van de rijen in
// Voor jou (lib/redenen.js). Losse functies, dus zonder render en snel.
import { describe, it, expect } from 'vitest';
import { maakBeoordelaar, heeftCriteria, zeef, sorteer, vulAan, OP_SCORE, OP_MATCH, AANVUL } from '../src/lib/zoekzeef.js';
import { rijTitel } from '../src/lib/redenen.js';

const film = (id, extra = {}) => ({ id, title: `Film ${id}`, year: 2010, vote: 7.5, votes: 3000, lang: 'en', genre_ids: [18], ...extra });

describe('de beoordeling per film', () => {
  it('kent cijfer, match, gezien en bekend, en rekent elke film maar één keer', () => {
    let gevraagd = 0;
    const beoordeel = maakBeoordelaar({
      taste: {},
      extVan: (id) => { gevraagd += 1; return id === 2 ? { imdb: 8.6 } : null; },
      isGezien: (r) => r.id === 3,
      isBekend: (r, key) => key === 'film 4|2010',
      ratings: { 'film 3|2010': 4.5 },
    });
    const [a, b, c, d] = [1, 2, 3, 4].map((id) => beoordeel(film(id)));
    expect(a.appScore).toBeGreaterThan(0);
    expect(typeof a.score).toBe('number');
    // IMDb erbij: twee bronnen
    expect(b.ext).toEqual({ imdb: 8.6 });
    expect(b.bronnen).toBeGreaterThan(a.bronnen);
    // gezien telt ook als bekend, met je eigen sterren
    expect(c).toMatchObject({ gezien: true, bekend: true, jouwScore: 4.5 });
    expect(d).toMatchObject({ gezien: false, bekend: true, jouwScore: null });
    // hetzelfde filmobject: niet opnieuw
    const f = film(5);
    expect(beoordeel(f)).toBe(beoordeel(f));
    expect(gevraagd).toBe(5);
  });
});

describe('de eigen zeef en de volgorde', () => {
  const lijst = [
    { id: 1, appScore: 8.2, gezien: true, bekend: true, year: 2001, votes: 9000, lang: 'en', genre_ids: [18], score: 60 },
    { id: 2, appScore: 6.4, gezien: false, bekend: false, year: 2015, votes: 500, lang: 'fr', genre_ids: [27], score: 90 },
    { id: 3, appScore: 7.6, gezien: false, bekend: true, year: 1975, votes: 20, lang: 'en', genre_ids: [18], score: 70, zelf: true },
    { id: 4, appScore: 7.9, onzeker: true, gezien: false, bekend: false, year: 2024, votes: 150, lang: 'ko', genre_ids: [53], score: 80 },
  ];

  it('telt wat "al gezien" en de minimumscore weglaten', () => {
    expect(zeef(lijst, { verbergGezien: true, minScore: 7 })).toEqual({ lijst: [lijst[2], lijst[3]], verborgenGezien: 1, onderScore: 1 });
    // een filmografie toont alles van de maker, ook onder je minimum
    expect(zeef(lijst, { minScore: 7, filmografie: true }).lijst).toHaveLength(4);
    // je lijsten verbergen: wat je zag blijft (dat regelt "al gezien")
    expect(zeef(lijst, { hideKnown: true }).lijst.map((f) => f.id)).toEqual([1, 2, 4]);
  });

  it('zeeft een titelzoektocht op de criteria', () => {
    expect(heeftCriteria({})).toBe(false);
    expect(heeftCriteria({ jaarVan: 2000 })).toBe(true);
    const crit = { tekstZoek: true, genres: [18], jaarVan: 1990, lang: 'en' };
    expect(zeef(lijst, crit).lijst.map((f) => f.id)).toEqual([1]);
    expect(zeef(lijst, { tekstZoek: true, lang: 'niet-en' }).lijst.map((f) => f.id)).toEqual([2, 4]);
    // zonder titelzoektocht doet TMDB dat al
    expect(zeef(lijst, { ...crit, tekstZoek: false }).lijst).toHaveLength(4);
  });

  it('zet op score (onzeker achteraan), op match, of als filmografie met kleine titels ingeklapt', () => {
    // het onzekere 7,9 telt als neutraal cijfer, dus ook achter de 6,4
    expect(sorteer(lijst, { sortBy: OP_SCORE }).lijst.map((f) => f.id)).toEqual([1, 3, 2, 4]);
    expect(sorteer(lijst, { sortBy: OP_MATCH }).lijst.map((f) => f.id)).toEqual([2, 4, 3, 1]);
    // bij een titelzoektocht blijft TMDB's volgorde
    expect(sorteer(lijst, { sortBy: OP_MATCH, tekstZoek: true }).lijst.map((f) => f.id)).toEqual([1, 2, 3, 4]);
    const werk = sorteer(lijst, { filmografie: true });
    expect(werk.lijst.map((f) => f.id)).toEqual([1, 2, 4]);
    expect(werk.kleinAantal).toBe(1);
    expect(sorteer(lijst, { filmografie: true, toonKlein: true, makerSort: 'oud' }).lijst.map((f) => f.id)).toEqual([3, 1, 2, 4]);
  });
});

describe('aanvullen als de zeef een pagina bijna leeg maakt', () => {
  // nep-TMDB: per pagina twintig films, `sterk` per pagina komt door de zeef
  const nep = ({ paginas, sterk, fout = [] }) => {
    const gevraagd = [];
    return {
      gevraagd,
      haalPagina: async (p) => {
        gevraagd.push(p);
        if (fout.includes(p)) throw new Error(`pagina ${p} mislukt`);
        return { totalPages: paginas, totalResults: paginas * 20, results: Array.from({ length: 20 }, (_, i) => ({ id: p * 100 + i, sterk: i < sterk })) };
      },
    };
  };
  const zichtbaar = (films) => films.filter((f) => f.sterk).length;

  it('haalt alle vijf pagina\'s als er per pagina maar één doorkomt', async () => {
    const t = nep({ paginas: 5, sterk: 1 });
    const uit = await vulAan({ haalPagina: t.haalPagina, zichtbaar });
    expect(t.gevraagd.sort()).toEqual([1, 2, 3, 4, 5]);
    expect(uit).toMatchObject({ geladen: 5, totalPages: 5, totalResults: 100 });
    expect(zichtbaar(uit.films)).toBe(5);
  });

  it('stopt na één pagina als er niets wegvalt, of bij een milde zeef', async () => {
    const vol = nep({ paginas: 50, sterk: 20 });
    expect((await vulAan({ haalPagina: vol.haalPagina, zichtbaar })).geladen).toBe(1);
    const mild = nep({ paginas: 50, sterk: 12 });
    expect((await vulAan({ haalPagina: mild.haalPagina, zichtbaar })).geladen).toBe(1);
    // op score eerst drie tegelijk
    const score = nep({ paginas: 50, sterk: 20 });
    expect((await vulAan({ haalPagina: score.haalPagina, zichtbaar, eerstePaginas: 3 })).geladen).toBe(3);
  });

  it('haalt per keer hooguit tien pagina\'s, en gaat daarna verder waar hij was', async () => {
    const t = nep({ paginas: 30, sterk: 0 });
    const eerst = await vulAan({ haalPagina: t.haalPagina, zichtbaar });
    expect(eerst.geladen).toBe(AANVUL.maxPaginas);
    const verder = await vulAan({ haalPagina: t.haalPagina, zichtbaar, vanaf: eerst.geladen + 1, al: eerst.films });
    expect(verder.geladen).toBe(20);
    expect(verder.films).toHaveLength(400);
  });

  it('een mislukte eerste pagina is een fout, een latere slaat hij over', async () => {
    await expect(vulAan({ haalPagina: nep({ paginas: 5, sterk: 1, fout: [1] }).haalPagina, zichtbaar })).rejects.toThrow('pagina 1 mislukt');
    const t = nep({ paginas: 5, sterk: 1, fout: [3] });
    const uit = await vulAan({ haalPagina: t.haalPagina, zichtbaar });
    expect(uit.geladen).toBe(5);
    expect(zichtbaar(uit.films)).toBe(4);
  });

  it('niets gevonden: geen pagina\'s om verder te gaan', async () => {
    const uit = await vulAan({ haalPagina: async () => ({ totalPages: 0, totalResults: 0, results: [] }), zichtbaar });
    expect(uit).toMatchObject({ films: [], geladen: 0, totalPages: 0 });
  });
});

describe('de koppen van de rijen in Voor jou', () => {
  const tr = (k, v) => `${k}${v ? `:${Object.values(v).join(',')}` : ''}`;
  it('noemt elke soort rij, met thema\'s als gewone opsomming', () => {
    expect(rijTitel({ type: 'top' }, tr)).toBe('verken.rowTop');
    expect(rijTitel({ type: 'seed', naam: 'Yi Yi' }, tr)).toBe('verken.rowSeed:Yi Yi');
    expect(rijTitel({ type: 'maker', rol: 'muziek', naam: 'Joe Hisaishi' }, tr)).toBe('verken.rowMakerMuziek:Joe Hisaishi');
    expect(rijTitel({ type: 'lijst', lijst: 'palme' }, tr)).toBe('verken.rowLijst:verken.lijstPalme');
    expect(rijTitel({ type: 'thema', themas: ['grief', 'loneliness'] }, tr, 'nl')).toBe('verken.rowTheme:rouw en eenzaamheid');
    expect(rijTitel({ type: 'thema', themas: ['onbekend trefwoord xyz'] }, tr)).toBe('verken.rowThemePlain');
    expect(rijTitel({ type: 'dienst', diensten: ['Netflix', 'MUBI', 'Videoland'] }, tr)).toBe('verken.rowServices:Netflix, MUBI +1');
    expect(rijTitel({ type: 'eigen', naam: 'Mijn rij' }, tr)).toBe('Mijn rij');
    expect(rijTitel({ type: 'profiel' }, tr)).toBe('verken.rowProfile');
  });
});
