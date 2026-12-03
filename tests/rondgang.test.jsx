// Een rondgang door de hele tool in de browser: wat daar misging, hier
// vastgelegd zodat het niet terugkomt.
import { StrictMode } from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';
import { seed, startOpZoeken, naarZoeken } from './helpers.jsx';
import { setLang } from '../src/lib/i18n.js';

const json = (d) => ({ ok: true, status: 200, json: async () => d });
const smaak = { genres: { Drama: 0.8 }, decades: {}, themes: {}, topThemes: [], nietEngels: 0.5, medianVotes: 5000, sterk: true };

describe('rondgang: wat in de browser misging', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });
  afterEach(() => { delete global.fetch; history.pushState({}, '', '/'); });

  it('Filmavond: de watchlist van een vriend laadt, ook nu het bestandsveld zich meteen leegt', async () => {
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Filmavond')[0]);
    const veld = document.querySelector('input[type="file"][accept=".zip,.csv"]');
    const csv = 'Date,Name,Year,Letterboxd URI\n2026-01-01,Aftersun,2022,https://boxd.it/a\n2026-01-01,Stalker,1979,https://boxd.it/b\n2026-01-01,Iets Anders,2001,https://boxd.it/c\n';
    const lijst = [new File([csv], 'watchlist.csv', { type: 'text/csv' })];
    // zoals een browser: value = '' leegt de levende FileList
    Object.defineProperty(veld, 'value', { configurable: true, get: () => '', set: (v) => { if (v === '') lijst.length = 0; } });
    fireEvent.change(veld, { target: { files: lijst } });
    expect(await screen.findByText('Overlap met watchlist')).toBeTruthy();
    expect(document.body.textContent).toContain('2 films staan op al jullie lijsten');
    expect(document.body.textContent).not.toContain('Laden mislukt');
  });

  it('Meer zoals deze: rekent met het bijgestuurde cijfer, een onzeker cijfer heet niet hoog gewaardeerd', async () => {
    const { smartSimilar } = await import('../src/lib/similar.js');
    const jaar = new Date().getFullYear();
    const raw = (id, title, j, vote, votes, genre_ids) => ({ id, title, release_date: `${j}-01-01`, poster_path: null, vote_average: vote, vote_count: votes, original_language: 'en', genre_ids });
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/101/recommendations')) return json({ results: [raw(201, 'Concertfilm', jaar - 2, 9.0, 100, [10402, 99]), raw(202, 'Degelijk', 1990, 8.3, 20000, [18])] });
      if (u.includes('/keywords')) return json({ keywords: [] });
      return json({ results: [] });
    };
    const { results } = await smartSimilar({ key: 'seed|2020', name: 'Seed' }, { id: 101, genres: ['Western'], lang: 'en', keywords: [] }, { tmdbKey: 'x' });
    const concert = results.find((r) => r.title === 'Concertfilm');
    const degelijk = results.find((r) => r.title === 'Degelijk');
    expect(concert.onzeker).toBe(true);
    expect(concert.redenen.some((r) => r.type === 'quality')).toBe(false);
    // getoond wordt het TMDB-cijfer zelf, en de reden noemt dat getal
    expect(degelijk.onzeker).toBe(false);
    expect(degelijk.redenen).toContainEqual({ type: 'quality', score: 8.3 });
    // het onzekere cijfer geeft geen voorsprong op het zekere
    expect(results.map((r) => r.title)).toEqual(['Degelijk', 'Concertfilm']);
  });

  it('Archief: zoeken zonder accenten en leestekens, en decennia die niet botsen', () => {
    const wl = JSON.parse(localStorage.getItem('picker.watchlist'));
    localStorage.setItem('picker.watchlist', JSON.stringify([...wl,
      { key: 'amélie|2001', name: 'Amélie', year: 2001, uri: '' },
      { key: 'paris, texas|1984', name: 'Paris, Texas', year: 1984, uri: '' },
      { key: 'nosferatu|1922', name: 'Nosferatu', year: 1922, uri: '' },
    ]));
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Archief')[0]);
    const zoek = screen.getByLabelText('Zoek in je archief');
    fireEvent.change(zoek, { target: { value: 'amelie' } });
    expect(screen.getAllByText('Amélie').length).toBeGreaterThan(0);
    fireEvent.change(zoek, { target: { value: 'paris texas' } });
    expect(screen.getAllByText('Paris, Texas').length).toBeGreaterThan(0);
    fireEvent.change(zoek, { target: { value: '' } });
    // 1922 en 2022 heten niet allebei "Jaren '20"
    const periodes = [...screen.getByLabelText('Periode').options].map((o) => o.textContent);
    expect(periodes).toContain('Jaren 1920');
    expect(periodes).toContain('Jaren 2020');
    expect(periodes).toContain("Jaren '90");
    expect(new Set(periodes).size).toBe(periodes.length);
  });

  it('eigen rij: thema\'s in je eigen taal, en geen voorstel met een kaal Engels trefwoord', async () => {
    const { autoNaam, stelRijenVoor } = await import('../src/lib/eigenrijen.js');
    const { t } = await import('../src/lib/i18n.js');
    expect(autoNaam({ basis: 'criteria', themas: [{ id: 9, name: 'police' }] }, { tr: t })).toBe('Films over politie');
    const taste = { topThemes: [{ id: 1, name: 'police', films: 4 }, { id: 2, name: 'unreliable narrator twist', films: 6 }] };
    const themas = stelRijenVoor({ taste }).filter((v) => v.themas.length).map((v) => v.themas[0].name);
    expect(themas).toEqual(['police']);
  });

  it('smaak: een film zonder stemmen krijgt geen "maar 0 stemmen"', async () => {
    const { matchScore } = await import('../src/lib/taste.js');
    const zonder = matchScore({ vote: 0, votes: 0, genre_ids: [18] }, smaak).redenen.join(' ');
    expect(zonder).not.toMatch(/korrel zout/);
    const weinig = matchScore({ vote: 7.5, votes: 20, genre_ids: [18] }, smaak).redenen.join(' ');
    expect(weinig).toMatch(/korrel zout/);
  });

  it('Bekijk de doos opent de Kaartjes, ook in StrictMode', () => {
    localStorage.clear();
    const gisteren = new Date(Date.now() - 20 * 3600e3).toISOString();
    localStorage.setItem('picker.settings', JSON.stringify({ tmdbKey: 'x', lang: 'nl' }));
    localStorage.setItem('picker.watchlist', JSON.stringify([{ key: 'a|2001', name: 'Film A', year: 2001 }]));
    localStorage.setItem('picker.kaartjes', JSON.stringify([{ id: '1', key: 'a|2001', name: 'Film A', year: 2001, datum: gisteren, bron: 'pick', personen: 1 }]));
    render(<StrictMode><App /></StrictMode>);
    fireEvent.click(screen.getByLabelText('Geef 5 sterren'));
    fireEvent.click(screen.getByText('Bekijk de doos'));
    expect(document.querySelector('.archief-tab.actief').textContent).toBe('Kaartjes 1');
  });

  it('veto: een weggestreepte film heet ook zo voor een schermlezer', () => {
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Filmavond')[0]);
    fireEvent.click(screen.getByText('Start veto'));
    fireEvent.click(screen.getByText('Meteen naar de veto'));
    const tegel = document.querySelector('.poster-tile:not(.struck)');
    const naam = tegel.getAttribute('aria-label').replace(/^Streep (.*) weg$/, '$1');
    fireEvent.click(tegel);
    const weg = document.querySelector('.poster-tile.struck');
    expect(weg.getAttribute('aria-label')).toBe(`${naam}, weggestreept`);
    expect(weg.getAttribute('aria-disabled')).toBe('true');
  });

  it('Jaarboek: geleerd uit alleen wat er was, zonder "0 lage beoordelingen"', async () => {
    const namen = ['F1', 'F2', 'F3', 'F4', 'F5'];
    const ratedFilms = namen.map((n, i) => ({ key: `${n.toLowerCase()}|${2000 + i}`, name: n, year: 2000 + i, rating: 5 }));
    const meta = Object.fromEntries(ratedFilms.map((r, i) => {
      const volgende = ratedFilms[(i + 1) % 5];
      const extra = [1, 2, 3].map((j) => ({ id: 900 + i * 10 + j, title: `Ruis ${i}${j}`, year: 2010, vote: 7, votes: 1500, genre_ids: [18] }));
      return [r.key, { id: 100 + i, genres: ['Drama'], recs: [{ id: 100 + ((i + 1) % 5), title: volgende.name, year: volgende.year, vote: 7.5, votes: 2000, genre_ids: [18] }, ...extra] }];
    }));
    localStorage.setItem('picker.ratedFilms', JSON.stringify(ratedFilms));
    localStorage.setItem('picker.meta', JSON.stringify({ ...JSON.parse(localStorage.getItem('picker.meta')), ...meta }));
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Jaarboek')[0]);
    fireEvent.click(screen.getByText('Leer mijn smaak'));
    const zin = await screen.findByText(/^Geleerd op /, {}, { timeout: 4000 });
    expect(zin.textContent).toMatch(/ uit 5 favorieten\.$/);
    expect(zin.textContent).not.toMatch(/\b0 /);
  });

  it('tegels: altijd één decimaal, en Snel beoordelen en de kaart tonen het cijfer van de bron', async () => {
    const { bronCijfer } = await import('../src/lib/pick.js');
    // Voor jou rekent bijgesteld (vote), tonen doet hij TMDB zelf of het rechtzettende IMDb
    expect(bronCijfer({ vote: 7.1, tmdbVote: 7.9 })).toEqual({ label: 'TMDB', waarde: 7.9 });
    expect(bronCijfer({ vote: 6.4, tmdbVote: 8.6, opgeblazen: 'oneens' })).toEqual({ label: 'IMDb', waarde: 6.4 });
    expect(bronCijfer({ vote: 8 })).toEqual({ label: 'TMDB', waarde: 8 });
    expect(bronCijfer({ vote: 0 })).toBeNull();
    const RecTile = (await import('../src/components/RecTile.jsx')).default;
    render(<RecTile film={{ id: 1, title: 'Rond', year: 2020, vote: 7.2, tmdbVote: 8 }} onOpen={() => {}} />);
    expect(document.querySelector('.tile-sub').textContent).toContain('8,0');
    cleanup();
    const SnelBeoordelen = (await import('../src/components/SnelBeoordelen.jsx')).default;
    render(<SnelBeoordelen kandidaten={[{ id: 2, title: 'Bijgesteld', year: 2024, vote: 7.1, tmdbVote: 7.9, genre_ids: [18], bronnen: [] }]} onWil={() => {}} onNiet={() => {}} onGezien={() => {}} onSluit={() => {}} />);
    expect(document.querySelector('.snel-meta').textContent).toContain('TMDB 7,9');
    expect(document.querySelector('.snel-meta').textContent).not.toContain('7,1');
  });

  it('zaal: de Worker laat het label van het cijfer staan, zodat de telefoon TMDB zegt', async () => {
    const kv = new Map();
    const env = { SESSIONS: { get: async (k) => kv.get(k) ?? null, put: async (k, v) => { kv.set(k, v); } }, TMDB_KEY: 'x' };
    const w = (await import('../worker/worker.js')).default;
    const vraag = (pad, body) => w.fetch(new Request(`https://w.dev${pad}`, body
      ? { method: 'POST', body: JSON.stringify(body), headers: { Origin: 'http://localhost:5173', 'Content-Type': 'application/json' } }
      : { headers: { Origin: 'http://localhost:5173' } }), env);
    const { code, geheim } = await (await vraag('/zaal/new', {})).json();
    const films = [{ key: 'a|2020', name: 'Alfa', year: 2020, score: 8.1, scoreBron: 'TMDB' }, { key: 'b|2021', name: 'Beta', year: 2021, score: 7.4 }, { key: 'c|2022', name: 'Gamma', year: 2022, score: 7, scoreBron: '<b>iets</b>' }];
    expect((await vraag(`/zaal/${code}/zet`, { geheim, staat: { fase: 'film', ronde: 1, films } })).status).toBe(200);
    const zaal = await (await vraag(`/zaal/${code}`)).json();
    expect(zaal.films.map((f) => f.scoreBron ?? null)).toEqual(['TMDB', null, null]);
  });

  it('op afstand: na je stem blijft de telefoon (trager) kijken tot de uitslag er is', async () => {
    let winner = null;
    let gets = 0;
    global.fetch = async (url, opts) => {
      const u = String(url);
      if (u.endsWith('/session/ABC123') && !opts?.method) {
        gets += 1;
        return json({ host: 'Robin', winner, votes: {}, films: [{ key: 'a|2020', name: 'Alfa', year: 2020 }, { key: 'b|2021', name: 'Beta', year: 2021 }] });
      }
      return json({ ok: true });
    };
    const RemoteVote = (await import('../src/components/RemoteVote.jsx')).default;
    render(<RemoteVote code="ABC123" pollMs={40} />);
    fireEvent.click(await screen.findByLabelText('Alfa (2020)'));
    fireEvent.change(screen.getByLabelText('Je naam'), { target: { value: 'Pim' } });
    fireEvent.click(screen.getByText('Verstuur je stem'));
    expect(await screen.findByText('Stem verstuurd')).toBeTruthy();
    const na = gets;
    await waitFor(() => expect(gets).toBeGreaterThan(na + 1), { timeout: 2000 });
    winner = 'a|2020';
    expect(await screen.findByText('Het wordt:', {}, { timeout: 2000 })).toBeTruthy();
    // met een winnaar stopt het peilen
    const klaar = gets;
    await new Promise((r) => { setTimeout(r, 400); });
    expect(gets).toBeLessThanOrEqual(klaar + 1);
  });

  it('Voor ons zonder naam: geen "Jij" naar de gasten, en het kaartje telt wie meedeed', async () => {
    const calls = [];
    global.fetch = async (url, opts) => {
      const u = String(url);
      calls.push({ url: u, body: opts?.body });
      if (u.endsWith('/session/new')) return json({ code: 'SAM777', versie: 2 });
      if (u.endsWith('/session/SAM777')) {
        return json({ type: 'samen', host: 'host', winner: null, films: [], scores: {
          Sanne: { 'a|2020': { s: 90, w: true, g: false }, 'b|2021': { s: 20, w: false, g: false } },
        } });
      }
      return json({ ok: true });
    };
    localStorage.clear();
    localStorage.setItem('picker.settings', JSON.stringify({ tmdbKey: 'x', lang: 'nl' }));
    localStorage.setItem('picker.watchlist', JSON.stringify([{ key: 'a|2020', name: 'A', year: 2020 }, { key: 'b|2021', name: 'B', year: 2021 }]));
    render(<App />);
    fireEvent.click(screen.getAllByText('Filmavond')[0]);
    fireEvent.click(screen.getByText('Start Voor ons'));
    expect(await screen.findByText('Code: SAM777')).toBeTruthy();
    expect(JSON.parse(calls.find((c) => c.url.endsWith('/session/new')).body).host).toBe('');
    await screen.findByText(/Doen mee: .*Sanne/, {}, { timeout: 8000 });
    fireEvent.click(screen.getAllByText('Deze kijken we')[0]);
    const kaartje = await waitFor(() => { const k = document.querySelector('.kaartje'); if (!k) throw new Error('nog niet'); return k; });
    expect(kaartje.textContent).toContain('SANNE');
    expect(kaartje.textContent).not.toContain('JIJ');
    expect(kaartje.textContent).toContain('TOEGANG 2 PERSONEN');
    expect(JSON.parse(localStorage.getItem('picker.kaartjes'))[0]).toMatchObject({ bron: 'samen', personen: 2, namen: ['Sanne'] });
  });

  it('Voor ons, de gast: een gastheer zonder naam geeft neutrale zinnen', async () => {
    global.fetch = async (url) => (String(url).includes('/session/')
      ? json({ type: 'samen', host: 'host', winner: null, films: [{ key: 'a|2020', name: 'Alfa', year: 2020 }] })
      : json({}));
    const SamenGast = (await import('../src/components/SamenGast.jsx')).default;
    render(<SamenGast code="SAM777" pollMs={999999} />);
    expect(await screen.findByText('Kies samen een film')).toBeTruthy();
    expect(document.body.textContent).toContain('gaat naar wie de avond klaarzette');
    expect(document.body.textContent).not.toMatch(/\bhost\b/);
  });

  it('Voor jou met een lege smaak: geen filtermelding als er geen filter aanstaat', async () => {
    // alleen klassiekers (TMDB's toplijst): die tellen niet als persoonlijk
    const klassieker = (id, title) => ({ id, title, release_date: '1990-01-01', poster_path: null, vote_average: 8.2, vote_count: 20000, original_language: 'en', genre_ids: [18], overview: '' });
    global.fetch = async (url) => (String(url).includes('/discover/movie')
      ? json({ results: [klassieker(801, 'Klassieker Een'), klassieker(802, 'Klassieker Twee')], total_pages: 1 })
      : json({ results: [] }));
    localStorage.clear();
    localStorage.setItem('picker.settings', JSON.stringify({ tmdbKey: 'x', lang: 'nl' }));
    localStorage.setItem('picker.verkenMode', JSON.stringify('voorJou'));
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Programma')[0]);
    expect(await screen.findByText(/Nog geen suggesties op jouw smaak/, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.queryByText('Geen suggesties met deze filters')).toBeNull();
    expect(screen.queryByText('Filters wissen')).toBeNull();
  });
});

describe('rondgang: in het Engels', () => {
  beforeEach(() => { cleanup(); seed(); });
  afterEach(() => { setLang('nl'); });

  it('decennia en de geleerd-zin kloppen ook in het Engels', async () => {
    const { t } = await import('../src/lib/i18n.js');
    setLang('en');
    expect(t('common.decadeVol', { jaar: 1920 })).toBe('The 1920s');
    expect(t('inzicht.leerDeel.hoog', { count: 1, n: 1 })).toBe('1 four-star film');
    expect(t('inzicht.leerDeel.fav', { count: 3, n: 3 })).toBe('3 favourites');
    setLang('nl');
    expect(t('inzicht.leerDeel.laag', { count: 1, n: 1 })).toBe('1 lage beoordeling');
  });
});

describe('rondgang Programma: talen in Zoeken', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });
  afterEach(() => { delete global.fetch; });

  it('Kantonees zoekt op TMDB-code cn en heet ook zo, in plaats van een kaal "cn"', async () => {
    const urls = [];
    global.fetch = async (url) => {
      const u = String(url);
      urls.push(u);
      if (u.includes('/discover/movie')) {
        return json({ total_pages: 1, total_results: 1, results: [{ id: 843, title: 'In the Mood for Love', release_date: '2000-09-29', poster_path: null, vote_average: 8.1, vote_count: 4000, original_language: 'cn', overview: '', genre_ids: [18, 10749] }] });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    const taal = screen.getByLabelText('Taal');
    const kantonees = [...taal.options].find((o) => o.textContent === 'Kantonees');
    expect(kantonees.value).toBe('cn');
    fireEvent.change(taal, { target: { value: 'cn' } });
    fireEvent.click(screen.getByText('Zoek'));
    expect(await screen.findByText('In the Mood for Love')).toBeTruthy();
    expect(new URL(urls.find((u) => u.includes('/discover/movie'))).searchParams.get('with_original_language')).toBe('cn');
    const meta = document.querySelector('.rec .meta').textContent;
    expect(meta).toContain('Kantonees');
    expect(meta).not.toMatch(/\bcn\b/);
  });

  it('een bewaarde rij met de oude code yue vindt Kantonese films nog', async () => {
    const { discover } = await import('../src/lib/tmdb.js');
    const { pastEigen } = await import('../src/lib/eigenrijen.js');
    const urls = [];
    global.fetch = async (url) => { urls.push(String(url)); return json({ results: [] }); };
    await discover('x', { lang: 'yue' });
    expect(new URL(urls[0]).searchParams.get('with_original_language')).toBe('cn');
    const rij = { id: 'r1', basis: 'film', film: { id: 1, title: 'X' }, taal: 'yue' };
    expect(pastEigen({ bronnen: ['eigen:r1'], lang: 'cn', genre_ids: [18] }, rij)).toBe(true);
    expect(pastEigen({ bronnen: ['eigen:r1'], lang: 'zh', genre_ids: [18] }, rij)).toBe(false);
  });
});

describe('Voor jou: genre naar voorkeur, tijdperk half naar hoeveelheid', () => {
  beforeEach(() => { setLang('nl'); });

  // Veel drama uit de jaren '10 rond je gemiddelde, een handvol horror uit de
  // jaren '70 die je veel hoger gaf. Op de watchlist vooral drama.
  const profiel = () => {
    const meta = {}; const ratedFilms = []; const watchlist = [];
    for (let i = 0; i < 30; i++) {
      const key = `drama${i}|2015`;
      meta[key] = { id: 1000 + i, genres: ['Drama'], votes: 5000 };
      ratedFilms.push({ key, year: 2015, rating: i % 2 ? 3.5 : 4 });
    }
    for (let i = 0; i < 6; i++) {
      const key = `horror${i}|1975`;
      meta[key] = { id: 2000 + i, genres: ['Horror'], votes: 5000 };
      ratedFilms.push({ key, year: 1975, rating: 5 });
    }
    for (let i = 0; i < 20; i++) {
      const key = `wens${i}|2016`;
      meta[key] = { id: 3000 + i, genres: ['Drama'], votes: 5000 };
      watchlist.push({ key, year: 2016 });
    }
    return { watchlist, ratedFilms, meta };
  };
  const kaart = (genre, year) => ({ vote: 7.2, votes: 5000, year, lang: 'en', genres: [genre] });

  it('een genre dat je vaak kijkt is nog geen voorkeur; een genre dat je hoger geeft wel', async () => {
    const { buildTaste, matchScore } = await import('../src/lib/taste.js');
    const taste = buildTaste(profiel());
    // hoeveelheid: drama blijft je meest gekeken genre (Jaarboek, rijen)
    expect(taste.genres.Drama).toBe(1);
    // voorkeur: horror geef je hoger dan je gemiddelde, drama niet
    expect(taste.genreVoorkeur.Horror).toBeGreaterThan(0.35);
    expect(taste.genreVoorkeur.Drama).toBeLessThan(0.35);
    const drama = matchScore(kaart('Drama', 2015), taste);
    const horror = matchScore(kaart('Horror', 1975), taste);
    const tekst = (m) => m.redenen.join(' | ');
    expect(tekst(drama)).not.toContain('Drama past bij je hoogst beoordeelde films');
    // bij het tijdperk telt hoe vaak je kijkt voor de helft mee: de jaren '10
    // waar je dertig films uit zag, mogen ook "jouw tijdperk" heten
    expect(taste.decadeVoorkeur[1970]).toBeGreaterThan(taste.decadeVoorkeur[2010]);
    expect(tekst(horror)).toContain('Horror past bij je hoogst beoordeelde films');
    expect(tekst(horror)).toContain("jaren '70 is jouw tijdperk");
    // en dat zie je in het recept: meer genre- en tijdperkpunten voor horror
    const pts = (m, id) => m.recept.find((c) => c.id === id).pts;
    expect(pts(horror, 'genre')).toBeGreaterThan(pts(drama, 'genre'));
    expect(pts(horror, 'era')).toBeGreaterThan(pts(drama, 'era'));
    expect(horror.score).toBeGreaterThan(drama.score);
  });

  it('twee toevalstreffers maken geen voorkeur, met alleen een watchlist telt wat je bewaart', async () => {
    const { buildTaste } = await import('../src/lib/taste.js');
    const p = profiel();
    p.meta['western|1960'] = { id: 4000, genres: ['Western'], votes: 5000 };
    p.ratedFilms.push({ key: 'western|1960', year: 1960, rating: 5 });
    const taste = buildTaste(p);
    // één 5★-western telt, maar gedempt: minder dan zes 5★-horrorfilms
    expect(taste.genreVoorkeur.Western).toBeGreaterThan(0);
    expect(taste.genreVoorkeur.Western).toBeLessThan(taste.genreVoorkeur.Horror);
    // zonder beoordelingen is er niets te vergelijken
    const alleenWl = buildTaste({ watchlist: p.watchlist, ratedFilms: [], meta: p.meta });
    expect(alleenWl.genreVoorkeur).toEqual(alleenWl.genres);
    expect(alleenWl.decadeVoorkeur).toEqual(alleenWl.decades);
  });

  it('"niet mijn genre" drukt de voorkeur, en een oud geleerd model telt niet meer', async () => {
    const { buildTaste } = await import('../src/lib/taste.js');
    const { modelGeldig, KENMERKEN } = await import('../src/lib/kenmerken.js');
    const p = profiel();
    const zonder = buildTaste(p);
    const met = buildTaste({ ...p, skipped: [1, 2, 3].map((i) => ({ id: i, reden: 'genre', genre_ids: [27] })) });
    expect(met.genreVoorkeur.Horror).toBeLessThan(zonder.genreVoorkeur.Horror);
    const oud = { w: KENMERKEN.map(() => 0), mu: KENMERKEN.map(() => 0), sd: KENMERKEN.map(() => 1), kenmerken: KENMERKEN.join(',') };
    expect(modelGeldig(oud)).toBe(false);
  });

  it('Meer zoals deze: genre-overlap en je genresmaak tellen ook in het Nederlands', async () => {
    const { smartSimilar } = await import('../src/lib/similar.js');
    const raw = (id, title, genre_ids) => ({ id, title, release_date: '2010-01-01', poster_path: null, vote_average: 7.0, vote_count: 3000, original_language: 'en', genre_ids });
    global.fetch = async (url) => {
      const u = String(url);
      // de film zonder gedeeld genre staat bovenaan bij TMDB
      if (u.includes('/101/recommendations')) return json({ results: [raw(301, 'Musical', [10402]), raw(302, 'Komedie', [35])] });
      if (u.includes('/keywords')) return json({ keywords: [] });
      return json({ results: [] });
    };
    try {
      const { results } = await smartSimilar({ key: 'seed|2020', name: 'Seed' }, { id: 101, genres: ['Comedy'], lang: 'en', keywords: [] },
        { tmdbKey: 'x', taste: { genres: { Comedy: 1 }, genreVoorkeur: { Comedy: 0.8 }, themes: {} } });
      expect(results.map((r) => r.title)).toEqual(['Komedie', 'Musical']);
      expect(results[0].redenen).toContainEqual({ type: 'genres', genres: ['Comedy'] });
    } finally { delete global.fetch; }
  });
});

describe('Voor jou: de top, de rijen bij een favoriet, parels en wat steeds terugkomt', () => {
  let id = 0;
  const film = (extra) => ({ id: ++id, vote: 7.4, votes: 3000, year: 2012, match: 70, waarde: 1, bronnen: [], seeds: [], genre_ids: [18], ...extra });

  it('de top neemt alleen films met een band met jou, en hooguit twee per favoriet of reeks', async () => {
    const { bouwRecept } = await import('../src/lib/foryou.js');
    const list = [];
    // via The Godfather en Part II (één reeks) en via een andere favoriet
    ['Godfather', 'Godfather II', 'Yi Yi'].forEach((n) => { for (let i = 0; i < 6; i++) list.push(film({ waarde: 2 - i * 0.1, bronnen: ['aanbevolen'], seeds: [n] })); });
    // alleen via je smaakprofiel, met de hoogste match van allemaal
    for (let i = 0; i < 6; i++) list.push(film({ match: 95, bronnen: ['profiel'], titel: 'los' }));
    // een thema dat je deelt telt wel als band
    for (let i = 0; i < 3; i++) list.push(film({ match: 90, bronnen: ['thema'], gedeeldeThemas: ['rouw'], titel: 'thema' }));
    const seedFilms = [{ key: 'gf', name: 'Godfather', collectie: 230 }, { key: 'gf2', name: 'Godfather II', collectie: 230 }, { key: 'yy', name: 'Yi Yi' }];
    const top = bouwRecept(list, { seedFilms, taste: {}, dag: 0, kalibratie: false })[0];
    expect(top.type).toBe('top');
    expect(top.films.some((f) => f.titel === 'los')).toBe(false);
    expect(top.films.filter((f) => f.titel === 'thema').length).toBeGreaterThan(0);
    const reeks = top.films.filter((f) => f.seeds[0]?.startsWith('Godfather')).length;
    expect(reeks).toBeLessThanOrEqual(2);
    expect(top.films.filter((f) => f.seeds[0] === 'Yi Yi').length).toBeLessThanOrEqual(2);
    // The Godfather kreeg 4★ en staat dus niet bij de 4,5★-favorieten: de
    // reeks telt toch als één, via de reeksen van alle bronfilms
    const zonderDeel1 = bouwRecept(list, { seedFilms: seedFilms.slice(1), reeksen: { Godfather: 230, 'Godfather II': 230 }, taste: {}, dag: 0, kalibratie: false })[0];
    expect(zonderDeel1.films.filter((f) => f.seeds[0]?.startsWith('Godfather')).length).toBeLessThanOrEqual(2);
    // zonder genoeg films met een band blijft er wel een top
    const dun = bouwRecept(list.filter((f) => f.titel === 'los').concat(list.filter((f) => f.titel === 'los').map((f) => ({ ...f, id: f.id + 1000 }))), { taste: {}, dag: 0, kalibratie: false });
    expect(dun[0]?.type).toBe('top');
  });

  it('"Omdat je X hoog waardeerde" laat zwakke films weg, en parels zijn weinig bekend voor hun leeftijd', async () => {
    const { bouwRecept } = await import('../src/lib/foryou.js');
    const { isVerborgen } = await import('../src/lib/bekendheid.js');
    const { moodTest } = await import('../src/lib/pick.js');
    const list = [];
    for (let i = 0; i < 6; i++) list.push(film({ bronnen: ['aanbevolen'], seeds: ['Mulholland Drive'] }));
    list.push(film({ vote: 6.2, bronnen: ['aanbevolen'], seeds: ['Mulholland Drive'], titel: 'Rising Sun' }));
    // vul de rest zodat er een top en een rij bij de favoriet komen
    for (let i = 0; i < 30; i++) list.push(film({ vote: 7.8, waarde: 3, bronnen: ['aanbevolen'], seeds: [`S${i % 6}`] }));
    const rijen = bouwRecept(list, { seedFilms: [{ key: 'md', name: 'Mulholland Drive' }], taste: {}, dag: 0, kalibratie: false });
    const rij = rijen.find((r) => r.type === 'seed');
    expect(rij.naam).toBe('Mulholland Drive');
    expect(rij.films.some((f) => f.titel === 'Rising Sun')).toBe(false);
    // ook een rij over je thema's ("Over politie en detectives") belooft iets
    const metThema = list.map((f) => ({ ...f, gedeeldeThemas: ['police', 'detective'] }));
    const themaRij = bouwRecept(metThema, { seedFilms: [], taste: { topThemes: [{ name: 'police' }, { name: 'detective' }] }, dag: 0, kalibratie: false })
      .find((r) => r.type === 'thema');
    expect(themaRij).toBeTruthy();
    expect(themaRij.films.some((f) => f.titel === 'Rising Sun')).toBe(false);
    // Amarcord (1973, ~1.500 stemmen) en Late Spring (1949, ~700) zijn geen parel; een nieuwe film met 900 wel
    expect(isVerborgen(1500, 1973)).toBe(false);
    expect(isVerborgen(700, 1949)).toBe(false);
    expect(isVerborgen(900, 2019)).toBe(true);
    // ook de stemming "Verborgen parel" in de pot: niet alles onder de 20.000
    const m = (votes) => ({ votes, vote: 7.8 });
    expect(moodTest('parel', { year: 2019 }, m(15000))).toBe(false);
    expect(moodTest('parel', { year: 2019 }, m(600))).toBe(true);
  });

  it('wat je vaak vooraan zag staan zonder er iets mee te doen, zakt langzaam en komt later terug', async () => {
    const { noteerIndrukken, zakNaIndrukken, indrukStraf } = await import('../src/lib/foryou.js');
    let ind = {};
    for (let dag = 100; dag < 106; dag++) {
      const voor = ind;
      ind = noteerIndrukken(ind, [1], dag);
      // twee keer op één dag telt één keer, en geeft hetzelfde object terug
      expect(noteerIndrukken(ind, [1], dag)).toBe(ind);
      expect(ind).not.toBe(voor);
    }
    expect(ind[1]).toEqual({ n: 6, dag: 105 });
    // vandaag telt pas morgen: na zes dagen vooraan zakt hij 4 plekken
    expect(indrukStraf(ind[1], 105)).toBe(4);
    expect(indrukStraf(ind[1], 106)).toBe(6);
    const films = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => ({ id: i }));
    expect(zakNaIndrukken(films, ind, 106).map((f) => f.id)).toEqual([2, 3, 4, 5, 6, 7, 1, 8]);
    // nooit verder dan twaalf plekken, en na twee weken uit beeld begint hij opnieuw
    expect(indrukStraf({ n: 40, dag: 105 }, 106)).toBe(12);
    expect(indrukStraf(ind[1], 130)).toBe(0);
    expect(noteerIndrukken(ind, [1], 130)[1]).toEqual({ n: 1, dag: 130 });
    // zonder geheugen verandert er niets
    expect(zakNaIndrukken(films, {}, 106)).toBe(films);
  });
});

describe('Zoeken: een naam, een filmografie, onderwerpen en eerlijke aantallen', () => {
  beforeEach(() => { cleanup(); seed(); setLang('nl'); });
  afterEach(() => { delete global.fetch; });
  const film = (id, title, extra = {}) => ({ id, title, release_date: '2000-01-01', poster_path: null, vote_average: 7.5, vote_count: 3000, original_language: 'zh', overview: '', genre_ids: [18], ...extra });

  it('een naam opent meteen de filmografie: bekendste eerst, kleine titels ingeklapt, titels een tik verder', async () => {
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/search/movie')) return json({ total_pages: 1, results: [film(901, 'Wong Kar-wai: The Making of', { vote_count: 2 })] });
      if (u.includes('/search/person')) return json({ results: [{ id: 12453, name: 'Wong Kar-wai', popularity: 9, known_for_department: 'Directing', known_for: [{}] }] });
      if (u.includes('/person/12453/movie_credits')) {
        return json({
          crew: [
            { ...film(1, 'Blossoms', { release_date: '2023-12-27', vote_count: 40 }), job: 'Director' },
            { ...film(2, 'In the Mood for Love', { vote_count: 4000 }), job: 'Director' },
            { ...film(3, 'Chungking Express', { release_date: '1994-07-14', vote_count: 2500 }), job: 'Director' },
            { ...film(4, 'Een kortfilm', { release_date: '2021-01-01', vote_count: 4 }), job: 'Director' },
          ],
          cast: [{ ...film(5, 'Making of Happy Together', { vote_count: 30 }), character: 'Himself' }],
        });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken();
    fireEvent.change(screen.getByLabelText('Zoek op titel of maker'), { target: { value: 'wong kar wai' } });
    fireEvent.click(screen.getByText('Zoek'));
    expect(await screen.findByText('Chungking Express')).toBeTruthy();
    const titels = () => [...document.querySelectorAll('.rec h2')].map((h) => h.textContent);
    expect(titels()).toEqual(['In the Mood for Love', 'Chungking Express', 'Blossoms']);
    // de kortfilm en de making-of zijn ingeklapt, niet weg
    fireEvent.click(screen.getByText('Toon ook 2 kleine titels (kortfilms, making-ofs, weinig bekeken)'));
    expect(titels()).toContain('Een kortfilm');
    expect(titels()).toContain('Making of Happy Together');
    // terug naar de titels met deze naam
    fireEvent.click(screen.getByText('Titels met “wong kar wai” (1)'));
    expect(titels()).toEqual(['Wong Kar-wai: The Making of']);
  });

  it('zoeken op titel met filters zeeft uit meer pagina’s en zegt hoeveel er passen', async () => {
    const urls = [];
    global.fetch = async (url) => {
      const u = String(url);
      urls.push(u);
      if (u.includes('/search/movie')) {
        const p = +new URL(u).searchParams.get('page') || 1;
        return json({ total_pages: 4, results: [film(100 + p, `Noir ${p}`, { release_date: p === 3 ? '1946-01-01' : '2015-01-01', original_language: 'en' })] });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    fireEvent.change(screen.getByLabelText('Zoek op titel of maker'), { target: { value: 'noir' } });
    fireEvent.change(screen.getByLabelText('Jaar van'), { target: { value: '1940' } });
    fireEvent.change(screen.getByLabelText('Jaar tot'), { target: { value: '1949' } });
    fireEvent.click(screen.getByText('Zoek'));
    expect(await screen.findByText('Noir 3')).toBeTruthy();
    expect(urls.filter((u) => u.includes('/search/movie')).length).toBe(4);
    expect(document.body.textContent).toContain('1 van de 4 titels passen bij je filters');
  });

  it('onderwerp in het Nederlands, kort, streaming en beste match gaan mee naar TMDB', async () => {
    const urls = [];
    global.fetch = async (url) => {
      const u = String(url);
      urls.push(u);
      if (u.includes('/search/keyword')) {
        const q = new URL(u).searchParams.get('query');
        return json({ results: q === 'grief' ? [{ id: 10303, name: 'grief' }] : q === 'mourning' ? [{ id: 2, name: 'mourning' }] : [{ id: 3, name: 'rouwen' }] });
      }
      if (u.includes('/discover/movie')) return json({ total_pages: 1, total_results: 2, results: [film(7, 'Drive My Car', { vote_average: 7.6 }), film(8, 'Manchester by the Sea', { vote_average: 7.5 })] });
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'rouw' } });
    fireEvent.click(screen.getByText('Zoek onderwerp'));
    // de vertaling staat vooraan, met het Engels erbij
    const eerste = await screen.findByText('rouw (grief)');
    fireEvent.click(eerste);
    // grief en mourning heten allebei rouw: samen één keer in de kop
    fireEvent.change(screen.getByLabelText('Onderwerp'), { target: { value: 'rouw' } });
    fireEvent.click(screen.getByText('Zoek onderwerp'));
    fireEvent.click(await screen.findByText('rouw (mourning)'));
    fireEvent.change(screen.getByLabelText('Speelduur'), { target: { value: 'max105' } });
    fireEvent.change(screen.getByLabelText('Streaming'), { target: { value: '*' } });
    fireEvent.click(screen.getByText('Zoek'));
    expect(await screen.findByText('Drive My Car')).toBeTruthy();
    const q = new URL(urls.find((u) => u.includes('/discover/movie'))).searchParams;
    expect(q.get('with_keywords')).toBe('10303|2');
    expect(q.get('with_runtime.lte')).toBe('105');
    expect(q.get('with_runtime.gte')).toBe('60');
    expect(q.get('with_watch_monetization_types')).toBe('flatrate');
    expect(q.get('with_watch_providers')).toBeNull();
    expect(document.body.textContent).toContain('over rouw');
    expect(document.body.textContent).not.toContain('rouw en rouw');
  });

  it('een minimumscore die na het ophalen zeeft, staat eerlijk in het aantal', async () => {
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/discover/movie')) {
        return json({ total_pages: 1, total_results: 3, results: [film(11, 'Sterk', { vote_average: 8.1 }), film(12, 'Middel', { vote_average: 7.2 }), film(13, 'Zwak', { vote_average: 7.0 })] });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    fireEvent.change(screen.getByLabelText('Minimale score'), { target: { value: '7.5' } });
    fireEvent.click(screen.getByText('Zoek'));
    expect(await screen.findByText('Sterk')).toBeTruthy();
    expect(document.body.textContent).toContain('hier 1 van de 3 na je eigen filters');
    expect(document.body.textContent).toContain('2 onder de 7,5');
  });

  it('zeeft de minimumscore een pagina bijna leeg, dan haalt hij meteen verder: alles op één lijst', async () => {
    // Horror 2024-2026, 7+: vijf TMDB-pagina's van twintig, per pagina één sterke
    const pagina = (p) => Array.from({ length: 20 }, (_, i) => film(70000 + p * 100 + i, i === 0 ? `Sterk ${p}` : `Zwak ${p}-${i}`, { vote_average: i === 0 ? 8.4 : 6.6 }));
    const urls = [];
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/discover/movie')) {
        urls.push(u);
        const p = +new URL(u).searchParams.get('page');
        return json({ total_pages: 5, total_results: 100, results: pagina(p) });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    fireEvent.change(screen.getByLabelText('Minimale score'), { target: { value: '7' } });
    fireEvent.click(screen.getByText('Zoek'));
    expect(await screen.findByText('Sterk 5')).toBeTruthy();
    // alle vijf pagina's in één keer, de vijf sterke onder elkaar
    expect(urls.map((u) => new URL(u).searchParams.get('page')).sort()).toEqual(['1', '2', '3', '4', '5']);
    expect([...document.querySelectorAll('.rec h2')].map((h) => h.textContent)).toEqual(['Sterk 1', 'Sterk 2', 'Sterk 3', 'Sterk 4', 'Sterk 5']);
    expect(document.body.textContent).toContain('100 resultaten');
    expect(document.body.textContent).toContain('hier 5 van de 100 na je eigen filters');
    expect(document.body.textContent).toContain('95 onder de 7');
    // niets meer op te halen: geen knop, en geen lege laatste pagina
    expect(screen.queryByText('Meer laden')).toBeNull();
  });

  it('blijft er na het zeven niets over, dan zegt hij waarom en kun je verder laden', async () => {
    let p = 0;
    global.fetch = async (url) => {
      const u = String(url);
      if (u.includes('/discover/movie')) {
        p = +new URL(u).searchParams.get('page');
        return json({ total_pages: 30, total_results: 600, results: Array.from({ length: 20 }, (_, i) => film(70000 + p * 100 + i, `Zwak ${p}-${i}`, { vote_average: 6.6 })) });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    fireEvent.change(screen.getByLabelText('Minimale score'), { target: { value: '7' } });
    fireEvent.click(screen.getByText('Zoek'));
    // per keer hooguit tien pagina's
    expect(await screen.findByText(/Van de 200 opgehaalde films blijft na je eigen filters \(score\) niets over/)).toBeTruthy();
    expect(p).toBe(10);
    expect(document.body.textContent).toContain('600 resultaten, de eerste 200 opgehaald');
    fireEvent.click(screen.getByText('Meer laden'));
    await screen.findByText(/Van de 400 opgehaalde films/);
    expect(p).toBe(20);
  });

  it('"rouw" vindt grief en mourning, "een kraak" heist', async () => {
    const { engelsVoor } = await import('../src/lib/trefwoorden.js');
    expect(engelsVoor('rouw')).toEqual(['grief', 'mourning']);
    expect(engelsVoor('kraak')).toEqual(['heist']);
    expect(engelsVoor('de ruimte')).toEqual(['space', 'outer space']);
    expect(engelsVoor('xy')).toEqual([]);
  });
});
