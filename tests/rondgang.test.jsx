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
