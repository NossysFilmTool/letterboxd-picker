// Het smaakprofiel en de match zonder de app (lib/taste.js): jouw eigen
// scheefheid naar leeftijd, het tijdperk en de taal. Losse functies, snel.
import { describe, it, expect } from 'vitest';
import { buildTaste, matchScore, leeftijdScheefheid, leeftijdGroep } from '../src/lib/taste.js';
import { beoordeelCijfer, matchCijfer } from '../src/lib/opgeblazen.js';
import { maakBeoordelaar } from '../src/lib/zoekzeef.js';
import { smaakVan } from '../src/lib/voorpagina.js';
import { kandidaatVoorSessie, scoorKandidaten } from '../src/lib/samen.js';
import { maakProfiel } from '../src/lib/zaalgasten.js';

const NU = 2026.5;
// Films met veel stemmen en een middenjaar: dan stuurt de bijsturing het
// cijfer nauwelijks bij en is het cijfer van de tool het TMDB-cijfer
//   ster: je sterren, of een functie van het cijfer van de tool
const profiel = (rijen) => {
  const meta = {}; const ratedFilms = [];
  rijen.forEach(({ year, vote, ster }, i) => {
    const key = `film ${i}|${year}`;
    meta[key] = { id: i + 1, year, vote, votes: 20000, lang: 'en', genres: ['Comedy'] };
    const rating = typeof ster === 'function' ? ster(beoordeelCijfer(meta[key]).cijfer) : ster;
    ratedFilms.push({ key, name: `Film ${i}`, year, rating });
  });
  return { meta, ratedFilms };
};

describe('jouw scheefheid naar leeftijd', () => {
  it('ziet dat je nieuwe films hoger geeft dan het cijfer, en oude lager', () => {
    const rijen = [];
    for (let i = 0; i < 20; i++) {
      // even cijfers voor jong en oud; jij geeft nieuw een halve ster meer
      const vote = 6.5 + (i % 4) * 0.5;
      rijen.push({ year: 2023, vote, ster: Math.min(5, vote / 2 + 0.5) });
      rijen.push({ year: 1985, vote, ster: vote / 2 - 0.25 });
    }
    const { meta, ratedFilms } = profiel(rijen);
    const s = leeftijdScheefheid(ratedFilms, meta, NU);
    expect(s.per[leeftijdGroep(2023, NU)]).toBeGreaterThan(0.3);
    expect(s.per[leeftijdGroep(1985, NU)]).toBeLessThan(-0.3);
  });

  it('een klassieker met een hoog cijfer die je lager geeft is geen afkeer van oude films', () => {
    // je sterren lopen minder ver uiteen dan de cijfers, voor elke leeftijd
    // gelijk; de oude films die je zag hebben toevallig de hoogste cijfers
    const rijen = [];
    for (let i = 0; i < 15; i++) {
      const vlak = (c) => (7 + 0.5 * (c - 7)) / 2;
      rijen.push({ year: 2022, vote: 6 + (i % 5) * 0.3, ster: vlak });
      rijen.push({ year: 1960, vote: 7.6 + (i % 5) * 0.3, ster: vlak });
    }
    const { meta, ratedFilms } = profiel(rijen);
    const s = leeftijdScheefheid(ratedFilms, meta, NU);
    s.per.forEach((v) => expect(Math.abs(v)).toBeLessThan(0.05));
  });

  it('met weinig films geen scheefheid, en de match telt hem alleen bij een echt cijfer', () => {
    const { meta, ratedFilms } = profiel([{ year: 2023, vote: 7, ster: 5 }]);
    expect(leeftijdScheefheid(ratedFilms, meta, NU)).toBeNull();
    const smaak = { genres: {}, decades: {}, themes: {}, topThemes: [], nietEngels: 0.2, medianVotes: 5000, leeftijd: { nu: NU, per: [0.5, 0.5, 0, 0, -0.5] } };
    const film = (year, extra = {}) => ({ vote: 7.4, votes: 5000, year, lang: 'en', genres: ['Comedy'], ...extra });
    const q = (m) => m.recept.find((c) => c.id === 'quality').pts;
    expect(q(matchScore(film(2025), smaak))).toBeGreaterThan(q(matchScore(film(1970), smaak)));
    // een neutraal cijfer voor een onzeker cijfer: geen verschuiving
    expect(q(matchScore(film(2025, { onbetrouwbaar: true }), smaak))).toBe(q(matchScore(film(2025), { ...smaak, leeftijd: null })));
    // wat je leest gaat over het cijfer zelf: 7,2 is te laag voor "sterk beoordeeld"
    expect(matchScore(film(2025, { vote: 7.2 }), smaak).redenen.join(' ')).not.toContain('7,2');
  });
});

describe('tijdperk en taal', () => {
  it('een decennium dat je veel kijkt staat boven een dat je nooit kijkt', () => {
    const rijen = [];
    for (let i = 0; i < 40; i++) rijen.push({ year: 2015 + (i % 8), vote: 7, ster: i % 2 ? 3.5 : 4 });
    for (let i = 0; i < 4; i++) rijen.push({ year: 1965, vote: 7, ster: 3 });
    const { meta, ratedFilms } = profiel(rijen);
    const smaak = buildTaste({ watchlist: [], ratedFilms, meta, nu: NU });
    const d = (year) => matchScore({ vote: 7.5, votes: 5000, year, lang: 'en', genres: ['Comedy'] }, smaak).recept.find((c) => c.id === 'era').v;
    // de jaren '50 zag je nooit: niet langer gelijk aan wat je wel kijkt
    expect(d(2018) - d(1955)).toBeGreaterThan(0.15);
    expect(d(1955)).toBeGreaterThan(d(1965));
  });

  it('niet-Engels zakt alleen als je het zelden kiest', () => {
    const film = (lang) => ({ vote: 7.5, votes: 5000, year: 2015, lang, genres: ['Drama'] });
    const t = (nietEngels, lang) => matchScore(film(lang), { genres: {}, decades: {}, themes: {}, topThemes: [], nietEngels, medianVotes: 5000 }).recept.find((c) => c.id === 'lang').v;
    // 40% niet-Engels: geen aftrek meer voor Engels, en niet-Engels bijna vol
    expect(t(0.4, 'en')).toBe(1);
    expect(t(0.4, 'ko')).toBeCloseTo(0.8);
    // half om half: allebei vol
    expect(t(0.5, 'ko')).toBe(1);
    expect(t(0.5, 'en')).toBe(1);
    // vooral Engels: niet-Engels zakt
    expect(t(0.1, 'fr')).toBeCloseTo(0.2);
    // vooral niet-Engels: dan zakt Engels
    expect(t(0.9, 'en')).toBeCloseTo(0.2);
  });
});

describe('overal dezelfde match', () => {
  const smaak = {
    genres: { Drama: 0.5 }, genreVoorkeur: { Drama: 0.3 }, decadeVoorkeur: { 2020: 0.4, 1970: -0.2 }, themes: {}, topThemes: [],
    nietEngels: 0.35, medianVotes: 3000, sterk: true, leeftijd: { nu: NU, per: [0.2, 0.2, 0.1, -0.1, -0.3] },
  };
  const films = [
    { id: 1, title: 'Degelijk', year: 2022, vote: 7.4, votes: 2500, lang: 'en' },
    // een hoog cijfer van weinig stemmers, nieuw en Spaans: onzeker
    { id: 2, title: 'Opgeblazen', year: 2026, vote: 8.6, votes: 150, lang: 'es' },
    { id: 3, title: 'Klassieker', year: 1975, vote: 8.2, votes: 3000, lang: 'en' },
    { id: 4, title: 'Weinig stemmen', year: 2019, vote: 7.6, votes: 60, lang: 'fr' },
  ];

  it('Zoeken, Vanavond en Filmavond geven dezelfde film hetzelfde percentage', () => {
    const beoordeel = maakBeoordelaar({ taste: smaak, extVan: () => null, isGezien: () => false, isBekend: () => false, ratings: {} });
    films.forEach((f) => {
      const m = { ...f, genres: ['Drama'] };
      const verwacht = matchScore({ ...m, ...matchCijfer(m) }, smaak).score;
      // Zoeken: een TMDB-zoekresultaat
      expect(beoordeel({ ...f, genre_ids: [18] }).score).toBe(verwacht);
      // Vanavond: de hoofdfilm en de voorfilm
      expect(smaakVan(m, smaak).pct).toBe(verwacht);
      // Filmavond: de sessie draagt het kale cijfer, het toestel rekent om
      const k = kandidaatVoorSessie({ key: `${f.title}|${f.year}`, name: f.title, year: f.year }, m);
      expect(scoorKandidaten([k], smaak)[k.key].s).toBe(verwacht);
    });
  });

  it('een onzeker cijfer telt overal als neutraal, een zeker als het cijfer van de tool', () => {
    expect(matchCijfer(films[1])).toEqual({ vote: 6.2, onbetrouwbaar: true });
    expect(matchCijfer(films[0])).toEqual({ vote: beoordeelCijfer(films[0]).cijfer, onbetrouwbaar: false });
    // met IMDb als tweede mening is hij niet langer onzeker
    expect(matchCijfer({ ...films[1], imdb: 7.9 }).onbetrouwbaar).toBe(false);
  });

  it('ook het profiel van een gast haalt taal en bekendheid uit de favorieten', () => {
    const meta = {}; const ratedFilms = []; const watchlist = [];
    for (let i = 0; i < 20; i++) {
      const key = `fav ${i}|2015`;
      meta[key] = { id: i + 1, year: 2015, vote: 7.5, votes: 5000, country: 'US', genres: ['Drama'] };
      ratedFilms.push({ key, name: `Fav ${i}`, year: 2015, rating: 4.5 });
    }
    for (let i = 0; i < 40; i++) {
      const key = `wens ${i}|2018`;
      meta[key] = { id: 100 + i, year: 2018, vote: 7, votes: 300, country: 'FR', genres: ['Drama'] };
      watchlist.push({ key, name: `Wens ${i}`, year: 2018 });
    }
    const { smaak: gast } = maakProfiel({ watchlist, ratedFilms, meta });
    expect(gast.nietEngels).toBe(0);
    expect(gast.medianVotes).toBe(5000);
    // zonder die instelling trok de watchlist het profiel naar Frans en klein
    expect(buildTaste({ watchlist, ratedFilms, meta }).nietEngels).toBeGreaterThan(0.5);
  });
});
