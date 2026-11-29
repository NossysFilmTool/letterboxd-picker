// Versie 6.3: alles in het Nederlands (genres, thema's, het verhaal), filmdata
// die vanzelf komt, je eigen koppelingen via sync, de veto terugdraaien, de
// Worker klaar om te hosten, en het filmblad voor wie samen kiest.
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, fireEvent, screen, cleanup, within, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';
import { seed } from './helpers.jsx';
import { setLang } from '../src/lib/i18n.js';

// Een film zoals TMDB hem geeft, met de vertalingen erbij
const tmdbFilm = (id, title, jaar, { genres = ['Drama'], overview = 'An English story.', nl = 'Een Nederlands verhaal.', director = 'Regisseur Y' } = {}) => ({
  id, title, release_date: `${jaar}-03-01`, runtime: 101, genres: genres.map((name) => ({ name })),
  vote_average: 7.4, vote_count: 4000, poster_path: `/p${id}.jpg`, backdrop_path: null, overview, tagline: 'An English tagline.',
  credits: { crew: [{ job: 'Director', name: director, id: 9 }], cast: [{ name: 'Speler A' }, { name: 'Speler B' }] },
  videos: { results: [{ site: 'YouTube', type: 'Trailer', key: `tr${id}` }] }, recommendations: { results: [] },
  'watch/providers': { results: {} }, keywords: { keywords: [] }, lists: { total_results: 100 },
  release_dates: { results: [] },
  translations: { translations: nl ? [{ iso_639_1: 'nl', data: { overview: nl, tagline: 'Een Nederlandse slogan.' } }, { iso_639_1: 'de', data: { overview: 'Deutsch.' } }] : [] },
});
const antwoord = (data, status = 200) => ({ ok: status < 400, status, json: async () => data });

describe('versie 6.3: in het Nederlands', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });

  it('genres: de filmdata noemt ze zoals TMDB, het scherm in de taal van de tool', async () => {
    const { genreNaam } = await import('../src/lib/tmdb.js');
    expect(genreNaam('Family')).toBe('Familie');
    expect(genreNaam('Crime')).toBe('Misdaad');
    expect(genreNaam('Science Fiction')).toBe('Sciencefiction');
    expect(genreNaam('TV Movie')).toBe('Tv-film');
    expect(genreNaam('Familie')).toBe('Familie'); // al Nederlands: blijft
    expect(genreNaam('Iets onbekends')).toBe('Iets onbekends');
    setLang('en');
    expect(genreNaam('Familie')).toBe('Family');
    expect(genreNaam('Crime')).toBe('Crime');
    setLang('nl');
  });

  it("thema's: vertaald, met jaren en eeuwen; een onbekend trefwoord valt weg (in het Engels: zoals het is)", async () => {
    const { themaNaam, themaNamen } = await import('../src/lib/trefwoorden.js');
    expect(themaNaam('coming of age')).toBe('opgroeien');
    expect(themaNaam('Nonlinear Timeline')).toBe('niet-lineair verteld');
    expect(themaNaam('1980s')).toBe('jaren 80');
    expect(themaNaam('2010s')).toBe('jaren 2010');
    expect(themaNaam('19th century')).toBe('19e eeuw');
    expect(themaNaam('tokyo, japan')).toBe('Tokio');
    expect(themaNaam('reykjavik, iceland')).toBe('Reykjavik');
    expect(themaNaam('woman director')).toBe('een regisseuse');
    expect(themaNaam('duringcreditsstinger')).toBeNull();
    expect(themaNamen(['grief', 'mourning', 'iets vreemds', 'heartbreak', 'gangster'], 3)).toEqual(['rouw', 'liefdesverdriet', 'gangsters']);
    setLang('en');
    expect(themaNamen(['grief', 'iets vreemds'])).toEqual(['grief', 'iets vreemds']);
    setLang('nl');
  });

  it('het verhaal: TMDB geeft het Engels, de vertaling komt mee, en het scherm kiest de taal', async () => {
    global.fetch = vi.fn(async (url) => (String(url).includes('/movie/77') ? antwoord(tmdbFilm(77, 'Zeventig', 2019)) : antwoord({})));
    try {
      const { fetchDetailById, plotVan, taglineVan } = await import('../src/lib/tmdb.js');
      const m = await fetchDetailById(77, 'x');
      expect(String(global.fetch.mock.calls[0][0])).toContain('translations');
      expect(m.plot).toBe('An English story.');
      expect(m.plotNl).toBe('Een Nederlands verhaal.');
      expect(plotVan(m)).toBe('Een Nederlands verhaal.');
      expect(taglineVan(m)).toBe('Een Nederlandse slogan.');
      // geen vertaling: het Engels
      expect(plotVan({ plot: 'Only English.', plotNl: null })).toBe('Only English.');
      setLang('en');
      expect(plotVan(m)).toBe('An English story.');
      setLang('nl');
    } finally { delete global.fetch; }
  });

  it('het jaarboek: Nederlandse genres, landen als naam, en de zin over talen loopt', async () => {
    const meta = JSON.parse(localStorage.getItem('picker.meta'));
    meta['aftersun|2022'].genres = ['Drama', 'Family'];
    meta['la haine|1995'].genres = ['Crime', 'Family'];
    localStorage.setItem('picker.meta', JSON.stringify(meta));
    render(<App />);
    fireEvent.click(screen.getAllByText('Jaarboek')[0]);
    const tekst = document.body.textContent;
    expect(tekst).toContain('Familie');
    expect(tekst).toContain('Misdaad');
    expect(tekst).not.toMatch(/\bFamily\b|\bCrime\b/);
    expect(tekst).toContain('Frankrijk');
    expect(tekst).toMatch(/Van je films is \d+% niet-Engelstalig/);
    expect(tekst).not.toContain('graag ook');
  });

  it('de voettekst zegt eerlijk wat er via de server gaat', async () => {
    const nl = (await import('../src/lib/dict/nl.js')).default;
    const en = (await import('../src/lib/dict/en.js')).default;
    expect(nl.setup.footer).not.toMatch(/niets ge.{0,4}pl/);
    expect(nl.setup.footer).toContain('end-to-end versleuteld');
    expect(en.setup.footer).not.toContain('nothing is uploaded');
    expect(en.setup.footer).toContain('end-to-end encrypted');
  });
});

describe('versie 6.3: de redenen in Voor jou', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });

  it('in één rij noemt dezelfde favoriet hooguit twee keer; daarna een andere favoriet of een thema', async () => {
    const { kortReden } = await import('../src/lib/redenen.js');
    const tr = (k, v) => `${k}:${Object.values(v || {}).join(',')}`;
    const rij = { type: 'top' };
    const gebruikt = new Map();
    const films = [
      { bronnen: ['aanbevolen'], seeds: ['Mulholland Drive'] },
      { bronnen: ['aanbevolen'], seeds: ['Mulholland Drive', 'Aftersun'] },
      { bronnen: ['aanbevolen'], seeds: ['Mulholland Drive'], gedeeldeThemas: ['grief'] },
      { bronnen: ['aanbevolen'], seeds: ['Mulholland Drive'] },
      { bronnen: ['aanbevolen'], seeds: ['Mulholland Drive', 'Aftersun'] },
    ];
    expect(films.map((r) => kortReden(r, rij, tr, gebruikt))).toEqual([
      'verken.kortLijktOp:Mulholland Drive',
      'verken.kortLijktOp:Aftersun', // de minst genoemde eerst
      'verken.kortLijktOp:Mulholland Drive',
      'verken.kortLijktOp:Mulholland Drive', // geen ander: dan toch
      'verken.kortLijktOp:Aftersun',
    ]);
    const nogEen = new Map([['Mulholland Drive', 2]]);
    expect(kortReden({ bronnen: ['aanbevolen'], seeds: ['Mulholland Drive'], gedeeldeThemas: ['grief'] }, rij, tr, nogEen)).toBe('verken.kortOver:rouw');
  });
});

describe('versie 6.3: filmdata komt vanzelf', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });

  const metNieuweFilm = () => {
    const wl = JSON.parse(localStorage.getItem('picker.watchlist'));
    localStorage.setItem('picker.watchlist', JSON.stringify([...wl, { key: 'nieuwe film|2021', name: 'Nieuwe Film', year: 2021, uri: '' }]));
  };

  it('een film op je lijst zonder filmdata (bijv. via sync binnen): bij het openen opgehaald', async () => {
    metNieuweFilm();
    global.fetch = vi.fn(async (url) => {
      const u = String(url);
      if (u.includes('/search/movie')) return antwoord({ results: [{ id: 4242, title: 'Nieuwe Film', release_date: '2021-03-01', vote_count: 900 }] });
      if (u.includes('/movie/4242')) return antwoord(tmdbFilm(4242, 'Nieuwe Film', 2021));
      return antwoord({});
    });
    try {
      render(<App />);
      await waitFor(() => expect(JSON.parse(localStorage.getItem('picker.meta'))['nieuwe film|2021']?.id).toBe(4242));
      expect(JSON.parse(localStorage.getItem('picker.meta'))['nieuwe film|2021'].plotNl).toBe('Een Nederlands verhaal.');
    } finally { delete global.fetch; }
  });

  it('lukt het ophalen niet, dan zegt de tool dat, en het staat in het foutlogboek', async () => {
    metNieuweFilm();
    global.fetch = vi.fn(async () => { throw new Error('Failed to fetch'); });
    try {
      render(<App />);
      expect(await screen.findByText(/Van 1 film kwam geen filmdata binnen/)).toBeTruthy();
      expect(JSON.parse(localStorage.getItem('picker.meta'))['nieuwe film|2021']).toBeUndefined();
      expect(JSON.stringify(JSON.parse(localStorage.getItem('picker.foutlog') || '[]'))).toContain('Failed to fetch');
    } finally { delete global.fetch; }
  });

  it('oude filmdata krijgt het verhaal in het Nederlands erbij, één keer per film', async () => {
    global.fetch = vi.fn(async (url) => {
      const m = String(url).match(/\/movie\/(\d+)\/translations/);
      return antwoord(m ? { translations: [{ iso_639_1: 'nl', data: { overview: `Verhaal ${m[1]}.` } }] } : {});
    });
    try {
      render(<App />);
      await waitFor(() => expect(JSON.parse(localStorage.getItem('picker.meta'))['close|2022'].plotNl).toBe('Verhaal 1005.'), { timeout: 8000 });
      expect(global.fetch.mock.calls.filter(([u]) => String(u).includes('/translations')).length).toBe(6);
    } finally { delete global.fetch; }
  }, 12000);

  it('een tv-serie op je lijst: geen streamingaanbod verversen, en in het archief staat Tv-serie', async () => {
    const wl = JSON.parse(localStorage.getItem('picker.watchlist'));
    localStorage.setItem('picker.watchlist', JSON.stringify([...wl, { key: 'chernobyl|2019', name: 'Chernobyl', year: 2019, uri: '' }]));
    const meta = JSON.parse(localStorage.getItem('picker.meta'));
    meta['chernobyl|2019'] = { serie: { id: 87108, naam: 'Chernobyl', jaar: 2019, poster: '/c.jpg' }, at: Date.now() - 30 * 24 * 3600e3 };
    localStorage.setItem('picker.meta', JSON.stringify(meta));
    global.fetch = vi.fn(async () => antwoord({}));
    try {
      render(<App />);
      fireEvent.click(screen.getAllByLabelText('Archief')[0]);
      const tegel = screen.getByRole('button', { name: 'Open Chernobyl (2019)' });
      expect(tegel.textContent).toContain('Tv-serie');
      expect(tegel.querySelector('img').getAttribute('src')).toContain('/c.jpg');
      await new Promise((r) => setTimeout(r, 300));
      expect(global.fetch.mock.calls.some(([u]) => /\/movie\/undefined/.test(String(u)))).toBe(false);
    } finally { delete global.fetch; }
  });
});

describe('versie 6.3: je eigen koppelingen reizen mee', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });

  it('sync: de koppelingen zijn een eigen onderdeel, per film wint de laatste keus', async () => {
    const { KOLOMMEN, voegKoppelingenSamen } = await import('../src/lib/sync.js');
    expect(KOLOMMEN.find((k) => k.naam === 'koppelingen').sleutels).toEqual(['koppelingen']);
    expect(voegKoppelingenSamen(
      { a: { id: 1, at: 10 }, b: { geen: true, at: 50 } },
      { a: { id: 2, at: 20 }, b: { id: 3, at: 40 }, c: { serie: { id: 9 }, at: 5 } },
    )).toEqual({ a: { id: 2, at: 20 }, b: { geen: true, at: 50 }, c: { serie: { id: 9 }, at: 5 } });
  });

  it('een koppeling van een ander apparaat: de film wordt op dat nummer opgehaald en blijft staan', async () => {
    localStorage.setItem('picker.koppelingen', JSON.stringify({
      'aftersun|2022': { id: 999, naam: 'aftersun', jaar: 2022, at: 1 },
      'close|2022': { geen: true, naam: 'close', jaar: 2022, at: 1 },
    }));
    global.fetch = vi.fn(async (url) => (String(url).includes('/movie/999') ? antwoord(tmdbFilm(999, 'Aftersun', 2022)) : antwoord({})));
    try {
      render(<App />);
      await waitFor(() => expect(JSON.parse(localStorage.getItem('picker.meta'))['aftersun|2022'].id).toBe(999));
      const meta = JSON.parse(localStorage.getItem('picker.meta'));
      expect(meta['aftersun|2022'].handmatig).toBe(true);
      expect(meta['close|2022']).toBeNull();
      expect(global.fetch.mock.calls.some(([u]) => String(u).includes('/search/movie'))).toBe(false);
    } finally { delete global.fetch; }
  });

  it('"Deze klopt", "Hoort niet" en een serie worden koppelingen', async () => {
    const { renderHook, act } = await import('@testing-library/react');
    const { useState, useRef } = await import('react');
    const { useVerrijking } = await import('../src/app/useVerrijking.js');
    localStorage.removeItem('picker.koppelingen');
    const { result } = renderHook(() => {
      const [meta, setMeta] = useState({ 'a|2020': { id: 5, title: 'A', year: 2020, yearMismatch: 2019 } });
      const metaRef = useRef(meta);
      metaRef.current = meta;
      const bieb = { watchlist: [], meta, setMeta, metaReady: true, metaRef, mergedRatedFilms: [], watchedFilms: [], ignoredSet: new Set() };
      return { v: useVerrijking({ settings: {}, bieb, tmdbKey: '', tr: (k) => k }), meta };
    });
    const koppelingen = () => JSON.parse(localStorage.getItem('picker.koppelingen'));
    act(() => result.current.v.bevestigMatch('a|2020'));
    expect(koppelingen()['a|2020']).toMatchObject({ id: 5, naam: 'a', jaar: 2020 });
    expect(result.current.meta['a|2020'].handmatig).toBe(true);
    act(() => result.current.v.wisKoppeling('b|2021'));
    expect(koppelingen()['b|2021']).toMatchObject({ geen: true });
    act(() => result.current.v.wisKoppeling('c|2019', { id: 1, naam: 'C', jaar: 2019, poster: null }));
    expect(koppelingen()['c|2019'].serie).toEqual({ id: 1, naam: 'C', jaar: 2019, poster: null });
    expect(result.current.meta['c|2019'].serie.id).toBe(1);
  });
});

describe('versie 6.3: de veto terugdraaien', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });

  it('mis getikt: de laatste veto terug, en een weggestreepte film nog eens tikken telt niet', async () => {
    const st = JSON.parse(localStorage.getItem('picker.settings'));
    localStorage.setItem('picker.settings', JSON.stringify({ ...st, vetoPitch: false }));
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Filmavond')[0]);
    fireEvent.click(screen.getByText('Start veto'));
    expect(await screen.findByText(/Speler 1 is aan de beurt.*Nog 6 over/)).toBeTruthy();
    const eerste = screen.getAllByRole('button', { name: /^Streep .* weg$/ })[0];
    const naam = eerste.getAttribute('aria-label').replace(/^Streep | weg$/g, '');
    fireEvent.click(eerste);
    expect(screen.getByText(/Speler 2 is aan de beurt.*Nog 5 over/)).toBeTruthy();
    // nog eens op dezelfde: niets
    fireEvent.click(eerste);
    expect(screen.getByText(/Speler 2 is aan de beurt.*Nog 5 over/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: `Maak de veto op ${naam} ongedaan` }));
    expect(screen.getByText(/Speler 1 is aan de beurt.*Nog 6 over/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /ongedaan/ })).toBeNull();
  });
});

describe('versie 6.3: de Worker, klaar om te hosten', () => {
  const laad = async () => (await import('../worker/worker.js')).default;
  const nepKV = () => { const kv = new Map(); return { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } }; };

  it('een andere site wordt geweigerd; de eigen site en localhost mogen', async () => {
    const w = await laad();
    const env = { SESSIONS: nepKV(), TMDB_KEY: 'x' };
    const vreemd = await w.fetch(new Request('https://w.dev/session/ABCDEF', { headers: { Origin: 'https://ergens-anders.example' } }), env);
    expect(vreemd.status).toBe(403);
    const eigen = await w.fetch(new Request('https://w.dev/session/ABCDEF', { headers: { Origin: 'https://nossysfilmtool.github.io' } }), env);
    expect(eigen.status).toBe(404); // bestaat niet, maar wel binnen
    const opties = await w.fetch(new Request('https://w.dev/3/movie/1', { method: 'OPTIONS', headers: { Origin: 'http://localhost:5173' } }), env);
    expect(opties.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  });

  it('een eigen site en extra origins via variabelen, zonder de code aan te passen', async () => {
    const w = await laad();
    const env = { SESSIONS: nepKV(), SITE_URL: 'https://voorbeeld.nl/shutterbox/', ALLOWED_ORIGINS: 'https://test.voorbeeld.nl/, https://nog.een' };
    const vraag = (origin) => w.fetch(new Request('https://w.dev/session/ABCDEF', { headers: { Origin: origin } }), env);
    expect((await vraag('https://voorbeeld.nl')).status).toBe(404);
    expect((await vraag('https://test.voorbeeld.nl')).status).toBe(404);
    expect((await vraag('https://nog.een')).status).toBe(404);
    expect((await vraag('https://nossysfilmtool.github.io')).status).toBe(403);
    const opties = await w.fetch(new Request('https://w.dev/3/movie/1', { method: 'OPTIONS', headers: { Origin: 'https://voorbeeld.nl' } }), env);
    expect(opties.headers.get('Access-Control-Allow-Origin')).toBe('https://voorbeeld.nl');
    // een kapot adres: terug naar de standaard
    const kapot = { SITE_URL: 'https://' };
    expect((await w.fetch(new Request('https://w.dev/session/ABCDEF', { headers: { Origin: 'https://nossysfilmtool.github.io' } }), { ...kapot, SESSIONS: nepKV() })).status).toBe(404);
  });

  it('met de binding RATE_LIMITER beslist Cloudflare over de drempel', async () => {
    const w = await laad();
    const limit = vi.fn(async () => ({ success: false }));
    const res = await w.fetch(new Request('https://w.dev/session/ABCDEF', { headers: { Origin: 'http://localhost:5173', 'CF-Connecting-IP': '1.2.3.4' } }), { SESSIONS: nepKV(), RATE_LIMITER: { limit } });
    expect(res.status).toBe(429);
    expect(limit).toHaveBeenCalledWith({ key: '1.2.3.4' });
  });

  it('Op afstand: het TMDB-nummer van een film gaat mee, voor het filmblad', async () => {
    const w = await laad();
    const env = { SESSIONS: nepKV() };
    const post = await w.fetch(new Request('https://w.dev/session/new', {
      method: 'POST', headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' },
      body: JSON.stringify({ films: [{ key: 'a|2020', name: 'A', year: 2020, id: 501 }, { key: 'b|2021', name: 'B', year: 2021 }], host: '' }),
    }), env);
    const { code } = await post.json();
    const sessie = await (await w.fetch(new Request(`https://w.dev/session/${code}`, { headers: { Origin: 'http://localhost:5173' } }), env)).json();
    expect(sessie.films.map((f) => f.id)).toEqual([501, null]);
  });
});

describe('versie 6.3: het filmblad bij samen kiezen', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });

  it('Op afstand: het i-tje opent het verhaal, zonder de film aan te tikken', async () => {
    global.fetch = vi.fn(async (url) => {
      const u = String(url);
      if (u.includes('/session/')) return antwoord({ host: 'Robin', winner: null, votes: {}, films: [{ key: 'a|2020', name: 'Alfa', year: 2020, id: 501 }, { key: 'b|2021', name: 'Beta', year: 2021 }] });
      if (u.includes('/movie/501')) return antwoord(tmdbFilm(501, 'Alfa', 2020, { director: 'Mira Regie', genres: ['Drama', 'Family'] }));
      return antwoord({});
    });
    try {
      const RemoteVote = (await import('../src/components/RemoteVote.jsx')).default;
      render(<RemoteVote code="ABC123" pollMs={999999} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Over Alfa: verhaal, regie en trailer' }));
      const blad = await screen.findByRole('dialog', { name: 'Alfa' });
      expect(await within(blad).findByText('Een Nederlands verhaal.')).toBeTruthy();
      expect(blad.textContent).toContain('Regie: Mira Regie');
      expect(blad.textContent).toContain('Familie'); // TMDB: Family
      expect(within(blad).getByRole('link', { name: 'Trailer op YouTube' }).getAttribute('href')).toBe('https://www.youtube.com/watch?v=tr501');
      // de film is niet aangetikt
      expect(screen.getByRole('button', { name: 'Alfa (2020)' }).getAttribute('aria-pressed')).toBe('false');
      fireEvent.click(within(blad).getByRole('button', { name: 'Sluiten' }));
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally { delete global.fetch; }
  });

  it('zonder TMDB-nummer zoekt het blad op titel en jaar, en Escape sluit het', async () => {
    global.fetch = vi.fn(async (url) => {
      const u = String(url);
      if (u.includes('/session/')) return antwoord({ host: 'host', winner: null, votes: {}, films: [{ key: 'b|2021', name: 'Beta', year: 2021 }, { key: 'c|2022', name: 'Gamma', year: 2022 }] });
      if (u.includes('/search/movie')) return antwoord({ results: [{ id: 602, title: 'Beta', release_date: '2021-01-01', vote_count: 800 }] });
      if (u.includes('/movie/602')) return antwoord(tmdbFilm(602, 'Beta', 2021, { nl: null }));
      return antwoord({});
    });
    try {
      const RemoteVote = (await import('../src/components/RemoteVote.jsx')).default;
      render(<RemoteVote code="ABC123" pollMs={999999} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Over Beta: verhaal, regie en trailer' }));
      // geen vertaling: het Engels
      expect(await screen.findByText('An English story.')).toBeTruthy();
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).toBeNull();
    } finally { delete global.fetch; }
  });

  it('Voor ons: ook de gast die zonder export kiest, kan een film openen', async () => {
    global.fetch = vi.fn(async (url) => {
      const u = String(url);
      if (u.includes('/session/')) return antwoord({ type: 'samen', host: 'Robin', winner: null, films: [{ key: 'a|2020', name: 'Alfa', year: 2020, id: 501 }, { key: 'b|2021', name: 'Beta', year: 2021, id: 502 }] });
      if (u.includes('/movie/501')) return antwoord(tmdbFilm(501, 'Alfa', 2020));
      return antwoord({});
    });
    try {
      const SamenGast = (await import('../src/components/SamenGast.jsx')).default;
      render(<SamenGast code="SAM777" pollMs={999999} />);
      fireEvent.change(await screen.findByLabelText('Je naam'), { target: { value: 'Pim' } });
      fireEvent.click(screen.getByText(/Geen export bij de hand/));
      fireEvent.click(await screen.findByRole('button', { name: 'Over Alfa: verhaal, regie en trailer' }));
      expect(await screen.findByText('Een Nederlands verhaal.')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Alfa (2020)' }).getAttribute('aria-pressed')).toBe('false');
    } finally { delete global.fetch; }
  });
});
