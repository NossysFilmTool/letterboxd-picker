// Voor jou, versie 6.4: je sterren tegen je eigen gemiddelde, hartjes en
// herkijken, recente smaak, minder trek naar bekende films, en de makers
// naast de regisseur. Plus de meetlat die per onderdeel meet.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup, waitFor } from '@testing-library/react';
import JSZip from 'jszip';
import App from '../src/App.jsx';
import { seed } from './helpers.jsx';

const t = (k, v) => `${k}:${Object.values(v || {}).join(',')}`;

const film = (key, rating, extra = {}) => {
  const [name, jaar] = key.split('|');
  return { key, name, year: +jaar, rating, ...extra };
};

describe('hoe de motor je oordeel leest (lib/oordeel.js)', () => {
  it('je sterren tegen je eigen gemiddelde: doorsnee blijft, ruim en streng schuiven', async () => {
    const { schaalVan, relatiefCijfer, favorietVanaf, tegenvallerTot } = await import('../src/lib/oordeel.js');
    const herhaal = (n, v) => Array(n).fill(v);
    // doorsnee: rond 3,6 gemiddeld, er verandert niets
    const doorsnee = schaalVan([...herhaal(40, 3), ...herhaal(40, 4), ...herhaal(20, 3.5)]);
    expect(doorsnee.verschuiving).toBe(0);
    expect(relatiefCijfer(4, doorsnee)).toBe(4);
    // ruim: gemiddeld 4,3; een 4 is dan geen film-die-je-goed-vond meer, een 5 wel een favoriet
    const ruim = schaalVan([...herhaal(100, 4), ...herhaal(100, 4.5), ...herhaal(50, 5)]);
    expect(ruim.verschuiving).toBeGreaterThan(0.4);
    expect(relatiefCijfer(4, ruim)).toBeLessThan(4);
    expect(relatiefCijfer(5, ruim)).toBeGreaterThanOrEqual(4.5);
    expect(favorietVanaf(ruim)).toBe(5);
    // streng: gemiddeld 2,7; een 2 is dan geen tegenvaller meer
    const streng = schaalVan([...herhaal(100, 2.5), ...herhaal(100, 3), ...herhaal(30, 2)]);
    expect(streng.verschuiving).toBeLessThan(-0.4);
    expect(relatiefCijfer(2, streng)).toBeGreaterThan(2);
    expect(tegenvallerTot(streng)).toBe(1.5);
    // met weinig sterren weten we het nog niet: drie keer 5 is geen ruime gever
    expect(schaalVan([5, 5, 5]).verschuiving).toBe(0);
  });

  it('hartjes, herkijken en recente smaak; alles uit is gewoon je sterren', async () => {
    const { motorOordelen } = await import('../src/lib/oordeel.js');
    const nu = Date.parse('2026-11-29');
    const ratedFilms = [
      film('a|2020', 3.5, { datum: '2026-10-01' }),
      film('b|2010', 3.5, { datum: '2012-01-01' }),
      film('c|2015', 4),
      ...Array.from({ length: 20 }, (_, i) => film(`x${i}|2000`, 3.5)),
    ];
    const likes = [{ key: 'a|2020', name: 'a', year: 2020 }, { key: 'h|2019', name: 'H', year: 2019, datum: '2026-01-01' }];
    const diary = [
      { key: 'c|2015', name: 'c', year: 2015, watchedDate: '2020-01-01', rewatch: false },
      { key: 'c|2015', name: 'c', year: 2015, watchedDate: '2025-06-01', rewatch: true },
      { key: 'r|2001', name: 'R', year: 2001, watchedDate: '2024-01-01', rewatch: true },
    ];
    const o = motorOordelen({ ratedFilms, likes, diary }, undefined, nu);
    const van = (k) => o.ratedFilms.find((f) => f.key === k);
    // een hartje duwt omhoog (een half sterretje bij wie het zuinig geeft)
    expect(van('a|2020').rating).toBeCloseTo(4);
    expect(van('a|2020').ster).toBe(3.5);
    // een hartje zonder sterren: een favoriet
    expect(van('h|2019')).toMatchObject({ ster: null, rating: 4.5, via: 'hartje' });
    // herkeken: een kwart ster erbij; zonder sterren een film die je goed vond
    expect(van('c|2015').rating).toBeCloseTo(4.25);
    expect(van('r|2001')).toMatchObject({ ster: null, rating: 4, via: 'herkeken' });
    // recent weegt zwaarder dan lang geleden; gemiddeld blijft het 1
    expect(van('a|2020').gewicht).toBeGreaterThan(van('b|2010').gewicht);
    const gem = o.ratedFilms.reduce((s, f) => s + f.gewicht, 0) / o.ratedFilms.length;
    expect(gem).toBeCloseTo(1, 2);
    expect(o.ratings['h|2019']).toBe(4.5);
    // alles uit: precies je eigen sterren
    const kaal = motorOordelen({ ratedFilms, likes, diary }, { relatief: false, hartjes: false, herkijken: false, recent: false }, nu);
    expect(kaal.ratedFilms).toHaveLength(ratedFilms.length);
    expect(kaal.ratedFilms.every((f) => f.rating === f.ster && f.gewicht === undefined)).toBe(true);
    // wie bijna alles een hartje geeft: een hartje zegt minder
    const veel = motorOordelen({ ratedFilms, likes: ratedFilms.map((f) => ({ key: f.key, name: f.name, year: f.year })) }, undefined, nu);
    expect(veel.ratedFilms.find((f) => f.key === 'b|2010').rating).toBeLessThan(3.8);
  });
});

describe('minder trek naar bekende films (lib/bekendheid.js)', () => {
  it('een film die overal opduikt telt minder, en de top krijgt de mix van je favorieten', async () => {
    const { alomtegenwoordig, doelVerdeling, kalibreer, bakVan } = await import('../src/lib/bekendheid.js');
    // 40 films; film 1 duikt bij 20 ervan op, film 2 bij één
    const meta = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`f${i}|2000`, { id: i + 10, recs: [{ id: 1000 + i }, ...(i < 20 ? [{ id: 1 }] : []), ...(i === 0 ? [{ id: 2 }] : [])] }]));
    const alom = alomtegenwoordig(meta);
    expect(alom(1)).toBeLessThan(0.5);
    expect(alom(2)).toBe(1);
    expect(alomtegenwoordig({})(1)).toBe(1); // te weinig films: niets doen
    // je favorieten: vooral weinig bekend
    expect(doelVerdeling([500, 600])).toBeNull();
    const doel = doelVerdeling([...Array(8).fill(800), ...Array(2).fill(40000)]);
    expect(doel[bakVan(800)]).toBeCloseTo(0.8);
    // de lijst: eerst tien heel bekende, dan twintig minder bekende
    const bekend = (n) => Array.from({ length: n }, (_, i) => ({ id: i, votes: 50000 }));
    const minder = (n) => Array.from({ length: n }, (_, i) => ({ id: 100 + i, votes: 900 }));
    const lijst = [...bekend(10), ...minder(20)];
    const telBekend = (l) => l.slice(0, 10).filter((f) => f.votes > 25000).length;
    const uit = kalibreer(lijst, doel, { n: 10 });
    expect(telBekend(uit)).toBeLessThanOrEqual(7);
    // geen grote sprongen: de beste film blijft bovenaan
    expect(uit.slice(0, 2).map((f) => f.id)).toContain(0);
    // binnen een bak blijft de volgorde, en niets valt weg
    const ids = uit.filter((f) => f.votes === 900).map((f) => f.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(uit).toHaveLength(30);
    expect(kalibreer(lijst, null)).toBe(lijst);
    // wie van bekende films houdt, krijgt er juist meer
    const fan = doelVerdeling([...Array(2).fill(800), ...Array(8).fill(40000)]);
    expect(telBekend(kalibreer([...minder(10), ...bekend(20)], fan, { n: 10 }))).toBeGreaterThanOrEqual(3);
  });
});

describe('de makers naast de regisseur', () => {
  beforeEach(() => { cleanup(); });
  it('uit de credits: schrijver, camera, muziek en de hoofdrollen, zonder de regisseur', async () => {
    const { makersUit } = await import('../src/lib/tmdb.js');
    const credits = {
      crew: [
        { id: 1, name: 'Regie', job: 'Director' },
        { id: 1, name: 'Regie', job: 'Screenplay' },
        { id: 2, name: 'Schrijver', job: 'Screenplay' },
        { id: 3, name: 'Camera', job: 'Director of Photography' },
        { id: 4, name: 'Muziek', job: 'Original Music Composer' },
        { id: 5, name: 'Monteur', job: 'Editor' },
      ],
      cast: [{ id: 6, name: 'Hoofdrol', order: 0 }, { id: 7, name: 'Tweede', order: 1 }, { id: 8, name: 'Bijrol', order: 5 }],
    };
    expect(makersUit(credits, 1)).toEqual([
      { id: 2, naam: 'Schrijver', rol: 'schrijver' },
      { id: 3, naam: 'Camera', rol: 'camera' },
      { id: 4, naam: 'Muziek', rol: 'muziek' },
      { id: 6, naam: 'Hoofdrol', rol: 'spel' },
      { id: 7, naam: 'Tweede', rol: 'spel' },
    ]);
  });

  it('rangschikken: twee favorieten (een acteur drie), een 4,5★, geen regisseurs, hooguit twee acteurs', async () => {
    const { rangschikMakers } = await import('../src/lib/rows.js');
    const cam = { id: 3, naam: 'Camera', rol: 'camera' };
    const een = { id: 9, naam: 'Eenmalig', rol: 'muziek' };
    const reg = { id: 11, naam: 'Ook Regisseur', rol: 'schrijver' };
    const acteur = (id) => ({ id, naam: `Acteur ${id}`, rol: 'spel' });
    const meta = {
      'a|1': { genres: ['Drama'], makers: [cam, een, reg, acteur(20), acteur(21), acteur(22)] },
      'b|1': { genres: ['Drama'], makers: [cam, reg, acteur(20), acteur(21), acteur(22)] },
      'c|1': { genres: ['Romance'], makers: [acteur(20), acteur(21), acteur(22)] },
      'd|1': { genres: ['Drama'], makers: [acteur(30)] },
      'e|1': { genres: ['Drama'], makers: [acteur(30)] },
    };
    const seeds = [film('a|1', 5), film('b|1', 4.5), film('c|1', 4), film('d|1', 5), film('e|1', 5)];
    const uit = rangschikMakers(seeds, meta, { regisseurs: [{ naam: 'Ook Regisseur' }] });
    const namen = uit.map((m) => m.naam);
    expect(namen).toContain('Camera');
    expect(namen).not.toContain('Eenmalig'); // maar één film
    expect(namen).not.toContain('Ook Regisseur'); // heeft al een eigen rij
    expect(namen).not.toContain('Acteur 30'); // een acteur pas bij drie films
    expect(uit.filter((m) => m.rol === 'spel')).toHaveLength(2);
    const camera = uit.find((m) => m.naam === 'Camera');
    expect(camera.genres.has('Drama')).toBe(true);
  });

  it('Voor jou haalt de makers van je favorieten op en krijgt een rij "Geschoten door ..."', async () => {
    const calls = [];
    const filmJson = (id, title) => ({ id, title, release_date: '2012-01-01', poster_path: null, vote_average: 7.6, vote_count: 3000, original_language: 'en', overview: '', genre_ids: [18] });
    global.fetch = async (url) => {
      const u = new URL(String(url));
      const p = u.pathname.replace(/^\/3/, '');
      calls.push(p);
      const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
      const cred = p.match(/^\/movie\/(\d)\/credits$/);
      if (cred) {
        return json({ crew: [{ id: 50, name: 'Robin Regie', job: 'Director' }, ...(['1', '2', '3'].includes(cred[1]) ? [{ id: 77, name: 'Cam Era', job: 'Director of Photography' }] : [])], cast: [] });
      }
      if (p === '/person/77/movie_credits') {
        return json({ cast: [], crew: [1, 2, 3, 4, 5].map((k) => ({ ...filmJson(800 + k, `Camerafilm ${k}`), job: 'Director of Photography' })) });
      }
      return json({ results: [], total_pages: 1 });
    };
    localStorage.clear();
    localStorage.setItem('picker.settings', JSON.stringify({ tmdbKey: 'x', lang: 'nl' }));
    localStorage.setItem('picker.ratedFilms', JSON.stringify([
      film('a|2020', 5), film('b|2019', 5), film('c|2018', 4.5), film('d|2017', 4.5),
    ]));
    localStorage.setItem('picker.watchlist', JSON.stringify([{ key: 'a|2020', name: 'a', year: 2020 }]));
    localStorage.setItem('picker.meta', JSON.stringify(Object.fromEntries(['a|2020', 'b|2019', 'c|2018', 'd|2017'].map((k, i) => [k, {
      id: i + 1, vote: 7, votes: 4000, genres: ['Drama'], at: Date.now(), sims: [], recs: [],
    }]))));
    try {
      render(<App />);
      fireEvent.click(screen.getAllByLabelText('Programma')[0]);
      expect(await screen.findByText('Geschoten door Cam Era', {}, { timeout: 4000 })).toBeTruthy();
      expect(screen.getAllByText('Camerafilm 1').length).toBeGreaterThan(0);
      // de credits van elke favoriet één keer, en de films van Cam Era in zijn rol
      expect(calls.filter((c) => /\/movie\/\d\/credits$/.test(c)).sort()).toEqual(['/movie/1/credits', '/movie/2/credits', '/movie/3/credits', '/movie/4/credits']);
      expect(calls.filter((c) => c === '/person/77/movie_credits')).toHaveLength(1);
      // de makers staan nu bij de filmdata, en de films van de maker in de cache
      await waitFor(() => expect(JSON.parse(localStorage.getItem('picker.makerOeuvres'))['77']).toMatchObject({ naam: 'Cam Era', rol: 'camera' }));
    } finally {
      delete global.fetch;
    }
  });

  it('een kandidaat via een maker legt uit waarom, en de kaart zegt het kort', async () => {
    const { hoofdreden, kortReden } = await import('../src/lib/redenen.js');
    const r = { bronnen: ['maker:77'], maker: { naam: 'Cam Era', rol: 'camera' }, seeds: [] };
    expect(hoofdreden(r, t)).toBe('verken.fromMakerCamera:Cam Era');
    expect(kortReden(r, { type: 'top' }, t)).toBe('verken.kortMakerCamera:Cam Era');
    // in de rij van die maker zegt de tegel het niet nog eens
    expect(kortReden(r, { type: 'maker', naam: 'Cam Era' }, t)).toBeNull();
  });
});

describe('de meetlat: eerlijk per bekendheid, en per onderdeel', () => {
  beforeEach(() => { cleanup(); seed(); });
  // Een kring van favorieten: elke favoriet raadt de volgende aan
  const kring = (n = 6) => {
    const ratedFilms = Array.from({ length: n }, (_, i) => film(`f${i}|${2000 + i}`, 5));
    const meta = Object.fromEntries(ratedFilms.map((r, i) => {
      const volgende = ratedFilms[(i + 1) % n];
      return [r.key, { id: 100 + i, genres: ['Drama'], votes: i < n / 2 ? 50000 : 400, recs: [{ id: 100 + ((i + 1) % n), title: volgende.name, year: volgende.year, vote: 7.5, votes: (i + 1) % n < n / 2 ? 50000 : 400, genre_ids: [18] }] }];
    }));
    return { ratedFilms, meta };
  };

  it('bekende en minder bekende favorieten apart, en elke variant meet op dezelfde favorieten', async () => {
    const { meetlat, meetOnderdelen, heeftGegevens } = await import('../src/lib/kandidaten.js');
    const { ratedFilms, meta } = kring();
    const m = meetlat({ watchlist: [], meta, ratedFilms });
    expect(m.perBekendheid.bekend.n + m.perBekendheid.minder.n).toBe(6);
    expect(m.perBekendheid.bekend.gevonden + m.perBekendheid.minder.gevonden).toBe(m.gevonden);
    // zonder hartjes of dagboek valt daar niets te meten
    expect(heeftGegevens('hartjes', { likes: [] })).toBe(false);
    expect(heeftGegevens('herkijken', { diary: [{ key: 'a', rewatch: false }, { key: 'a', rewatch: false }] })).toBe(true);
    const stappen = [];
    const uit = await meetOnderdelen({ watchlist: [], meta, ratedFilms }, { onVoortgang: (n, totaal, wat) => stappen.push([n, totaal, wat]), pauze: async () => {} });
    expect(uit.genoeg).toBe(true);
    expect(uit.onderdelen.map((o) => o.onderdeel)).toEqual(['relatief', 'lift', 'kalibratie', 'bijsturen']);
    expect(uit.onderdelen.every((o) => Number.isInteger(o.verschil))).toBe(true);
    expect(stappen[0]).toEqual([0, 5, null]);
    expect(stappen.at(-1)).toEqual([4, 5, 'bijsturen']);
  });

  it('het jaarboek: wat elk onderdeel oplevert, en hoe Voor jou je sterren leest', async () => {
    const { ratedFilms, meta } = kring();
    localStorage.setItem('picker.ratedFilms', JSON.stringify([
      ...ratedFilms,
      // genoeg sterren om je schaal te kennen: een ruime gever
      ...Array.from({ length: 30 }, (_, i) => film(`r${i}|1990`, 4.5)),
    ]));
    localStorage.setItem('picker.ratings', JSON.stringify({}));
    localStorage.setItem('picker.likes', JSON.stringify([{ key: 'f0|2000', name: 'f0', year: 2000 }]));
    localStorage.setItem('picker.meta', JSON.stringify({ ...JSON.parse(localStorage.getItem('picker.meta')), ...meta }));
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Jaarboek')[0]);
    expect(document.body.textContent).toMatch(/Je geeft gemiddeld 4,6★, ruimer dan de meeste mensen\. Voor jou houdt daar rekening mee: een film telt als favoriet vanaf 5★\./);
    expect(document.body.textContent).toContain('Je hartje telt ook mee.');
    fireEvent.click(screen.getByText('Wat levert elk onderdeel op?'));
    expect(await screen.findByText('Wat elk onderdeel oplevert', {}, { timeout: 8000 })).toBeTruthy();
    expect(document.body.textContent).toMatch(/Sterren tegen je eigen gemiddelde: (met|zonder) dit onderdeel komt|Sterren tegen je eigen gemiddelde: geen verschil bij jou/);
    expect(document.body.textContent).toMatch(/Je hartjes: /);
    // de gewone meting staat er ook, met de bekendheid apart
    expect(document.body.textContent).toMatch(/Per bekendheid: \d+ van \d+ bekende favorieten teruggevonden/);
  }, 15000);
});

describe('je hartjes uit de export', () => {
  beforeEach(() => { cleanup(); seed(); });
  afterEach(() => { delete global.fetch; });

  it('uit de ZIP (likes/films.csv) en met de datum van je sterren; los gekozen niet', async () => {
    const { parseLetterboxdFiles, pasExportToe } = await import('../src/lib/csv.js');
    const zip = new JSZip();
    zip.file('watchlist.csv', 'Date,Name,Year,Letterboxd URI\n2026-11-01,Aftersun,2022,https://boxd.it/a');
    zip.file('ratings.csv', 'Date,Name,Year,Letterboxd URI,Rating\n2026-10-01,Stalker,1979,https://boxd.it/s,4');
    zip.file('likes/films.csv', 'Date,Name,Year,Letterboxd URI\n2026-09-01,Heat,1995,https://boxd.it/h');
    const bestand = new File([await zip.generateAsync({ type: 'blob' })], 'letterboxd-robin-2026-11-06-19-17-utc.zip');
    const res = await parseLetterboxdFiles([bestand]);
    expect(res.likes).toEqual([{ key: 'heat|1995', name: 'Heat', year: 1995, datum: '2026-09-01' }]);
    expect(res.ratings.films[0]).toMatchObject({ key: 'stalker|1979', rating: 4, datum: '2026-10-01' });
    expect(pasExportToe({}, res).likes).toHaveLength(1);
    // los gekozen lijkt films.csv op een watchlist: overgeslagen
    const los = await parseLetterboxdFiles([new File(['Date,Name,Year,Letterboxd URI\n2026-09-01,Heat,1995,x'], 'films.csv')]);
    expect(los.likes).toBeUndefined();
  });

  it('hartjes reizen mee met sync en gaan weg bij Wis alle data', async () => {
    const { KOLOMMEN } = await import('../src/lib/sync.js');
    expect(KOLOMMEN.find((k) => k.naam === 'hartjes').sleutels).toEqual(['likes']);
  });
});

describe('een onzeker cijfer moet zich bewijzen', () => {
  beforeEach(() => { cleanup(); seed(); });
  afterEach(() => { delete global.fetch; });
  const jaar = new Date().getFullYear();
  // Succubus: 8,3 bij TMDB van 281 stemmen, 4,7 bij IMDb. Lijsten en
  // bioscoop zien er gewoon uit, dus geen van de signalen slaat aan; het
  // bijsturen (een jonge film, weinig stemmen, een 8+) maakt hem onzeker.
  const succubus = { vote: 8.3, votes: 281, year: jaar - 2, lijsten: 60, bios: true };

  it('altijd IMDb erbij, en zonder IMDb telt een onzeker cijfer nog niet mee', async () => {
    const { signaal, onzeker, vraagImdb, beoordeelCijfer } = await import('../src/lib/opgeblazen.js');
    expect(signaal(succubus)).toBeNull();
    expect(onzeker(succubus)).toBe(true);
    expect(vraagImdb(succubus)).toBe(true);
    expect(vraagImdb({ vote: 8.3, votes: 5000, year: 2010, lijsten: 900, bios: true })).toBe(false);
    expect(vraagImdb({ vote: 6.8, votes: 281, year: jaar - 12 })).toBe(false);
    // met IMDb: oneens, IMDb telt; of IMDb bevestigt, en het gemiddelde telt
    expect(beoordeelCijfer({ ...succubus, imdb: 4.7 })).toMatchObject({ opgeblazen: 'oneens', cijfer: 4.7 });
    expect(beoordeelCijfer({ ...succubus, imdb: 7.6 })).toMatchObject({ opgeblazen: null, bevestigd: true });
    // zonder IMDb: nog niet getoetst (de meetlat kan het bijsturen uitzetten)
    expect(beoordeelCijfer(succubus)).toMatchObject({ opgeblazen: null, ongetoetst: true });
    expect(beoordeelCijfer(succubus, { bijsturen: false }).ongetoetst).toBe(false);
    // een oude kleine film is door filmliefhebbers beoordeeld: geen twijfel
    expect(beoordeelCijfer({ ...succubus, year: jaar - 25 }).ongetoetst).toBe(false);
  });

  it('Voor jou: zonder IMDb geen voorsprong, met IMDb valt hij af', async () => {
    const { scoorKandidaten, bepaalSeeds, STANDAARD_OPTIES, DETAIL_VERSIE } = await import('../src/lib/kandidaten.js');
    const { buildTaste } = await import('../src/lib/taste.js');
    const { degelijk, gedempt } = await import('../src/lib/foryou.js');
    const f = (id, title, year, vote, votes) => ({ id, title, year, vote, votes, genre_ids: [27] });
    const meta = {
      'a|2000': { id: 1, genres: ['Horror'], recs: [f(20, 'Succubus', jaar - 2, 8.3, 281), f(21, 'Oude Parel', 2012, 7.8, 400)] },
      'b|2001': { id: 2, genres: ['Horror'], recs: [] },
      'c|2002': { id: 3, genres: ['Horror'], recs: [] },
    };
    const ratedFilms = [film('a|2000', 5), film('b|2001', 4.5), film('c|2002', 4.5)];
    const basis = { watchlist: [], meta, ratedFilms, seeds: bepaalSeeds({ watchlist: [], ratedFilms, meta }), regisseurs: [], taste: buildTaste({ watchlist: [], ratedFilms, meta }), uitleg: (k) => k };
    const zonder = Object.fromEntries(scoorKandidaten(basis).recs.map((r) => [r.title, r]));
    expect(zonder.Succubus).toMatchObject({ onbetrouwbaar: true, tmdbVote: 8.3 });
    expect(zonder.Succubus.redenen).toContain('verken.onzekerUitleg');
    expect(gedempt(zonder.Succubus)).toBe(6.2); // dus niet in Top voor jou
    // een oudere kleine film met een hoog cijfer blijft gewoon staan
    expect(zonder['Oude Parel'].onbetrouwbaar).toBeUndefined();
    // de meetlat kan het onderdeel uitzetten
    const uit = Object.fromEntries(scoorKandidaten({ ...basis, opties: { ...STANDAARD_OPTIES, bijsturen: false } }).recs.map((r) => [r.title, r]));
    expect(uit.Succubus.onbetrouwbaar).toBeUndefined();
    // met IMDb: oneens, en onder de 6,5 komt hij in geen enkele rij meer
    const det = (extra) => ({ v: DETAIL_VERSIE, regio: 'NL', at: Date.now(), runtime: 103, flat: [], lijsten: 60, bios: true, ...extra });
    const met = Object.fromEntries(scoorKandidaten({ ...basis, details: { 20: det({ imdb: 4.7 }) } }).recs.map((r) => [r.title, r]));
    expect(met.Succubus).toMatchObject({ opgeblazen: 'oneens', vote: 4.7, tmdbVote: 8.3 });
    expect(degelijk(met.Succubus)).toBe(false);
  });

  it('in de app: Voor jou vraagt IMDb zelf, en de filmpagina geeft wat ze ophaalde door', async () => {
    const calls = [];
    const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
    const kand = (id, title, year, vote, votes) => ({ id, title, year, vote, votes, poster: null, genre_ids: [27], lang: 'en' });
    const detailJson = (id) => {
      const k = id === 900 ? kand(900, 'Succubus', jaar - 2, 8.3, 281) : kand(id, `Stevige Film ${id}`, 2015, 7.6, 3000);
      return {
        id, title: k.title, release_date: `${k.year}-05-01`, vote_average: k.vote, vote_count: k.votes, imdb_id: `tt${id}`,
        runtime: 100, genres: [{ id: 27, name: 'Horror' }], overview: '', lists: { total_results: id === 900 ? 60 : 400 },
        release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ type: 3 }] }] },
      };
    };
    global.fetch = async (url) => {
      const s = String(url);
      calls.push(s);
      const u = new URL(s);
      if (s.includes('omdbapi')) return json({ Response: 'True', imdbRating: u.searchParams.get('i') === 'tt900' ? '4.7' : '7.1', imdbVotes: '1,234', Ratings: [] });
      const m = u.pathname.replace(/^\/3/, '').match(/^\/movie\/(\d+)$/);
      if (m) return json(detailJson(+m[1]));
      if (/\/credits$/.test(u.pathname)) return json({ crew: [], cast: [] });
      return json({ results: [], total_pages: 1 });
    };
    localStorage.clear();
    localStorage.setItem('picker.settings', JSON.stringify({ tmdbKey: 'x', lang: 'nl', omdbKeys: ['k1'] }));
    localStorage.setItem('picker.ratedFilms', JSON.stringify([film('a|2000', 5), film('b|2001', 5), film('c|2002', 4.5)]));
    localStorage.setItem('picker.watchlist', JSON.stringify([{ key: 'a|2000', name: 'a', year: 2000 }]));
    const recs = [kand(900, 'Succubus', jaar - 2, 8.3, 281), ...[901, 902, 903, 904, 905].map((id) => kand(id, `Stevige Film ${id}`, 2015, 7.6, 3000))];
    localStorage.setItem('picker.meta', JSON.stringify(Object.fromEntries(['a|2000', 'b|2001', 'c|2002'].map((k, i) => [k, {
      id: i + 1, vote: 7, votes: 4000, genres: ['Horror'], at: Date.now(), sims: [], recs, makers: [],
    }]))));
    const omdb = (id) => calls.filter((c) => c.includes('omdbapi') && c.includes(`i=tt${id}`)).length;
    const kandDetails = () => JSON.parse(localStorage.getItem('picker.kandDetails') || '{}');
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Programma')[0]);
    // Succubus moet zich bewijzen: Voor jou vraagt IMDb, en hij valt af
    await waitFor(() => expect(kandDetails()['900']?.imdb).toBe(4.7), { timeout: 4000 });
    expect(omdb(900)).toBe(1);
    expect(await screen.findByLabelText('Open Stevige Film 901', {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByLabelText('Open Succubus')).toBeNull();
    // een film met genoeg stemmen hoeft niets te bewijzen: geen IMDb-verzoek
    await waitFor(() => expect(kandDetails()['901']).toBeTruthy());
    expect(omdb(901)).toBe(0);
    // de filmpagina haalt IMDb op, en Voor jou rekent er meteen mee
    fireEvent.click(screen.getByLabelText('Open Stevige Film 901'));
    await waitFor(() => expect(kandDetails()['901']?.imdb).toBe(7.1), { timeout: 4000 });
    expect(omdb(901)).toBe(1);
  }, 15000);
});
