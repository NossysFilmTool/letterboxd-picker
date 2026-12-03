// Versie 6.5: het TMDB-cijfer bijgestuurd (lib/bijsturen.js). Zoeken op
// beste score ordent op de bijgestuurde ShutterScore in plaats van het kale
// TMDB-gemiddelde, en wat de tool toont heet alleen ShutterScore als er
// minstens twee bronnen zijn.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, fireEvent, screen, cleanup, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';
import { seed, startOpZoeken, naarZoeken } from './helpers.jsx';

describe('het TMDB-cijfer bijgestuurd', () => {
  beforeEach(() => { cleanup(); seed(); });
  afterEach(() => { delete global.fetch; });

  it('wat je ziet: met alleen TMDB het TMDB-cijfer zelf, vanaf twee bronnen de ShutterScore', async () => {
    const { toonCijfer, appScore } = await import('../src/lib/pick.js');
    const nieuw = { vote: 8.4, votes: 160, year: new Date().getFullYear(), lang: 'en', genres: ['Horror'] };
    // rekenen doet de tool bijgestuurd, tonen als TMDB doet hij het kale cijfer
    expect(appScore(nieuw)).toBeLessThan(7.5);
    expect(toonCijfer(nieuw)).toEqual({ label: 'TMDB', waarde: 8.4, app: false });
    // met IMDb erbij: de ShutterScore, met TMDB bijgestuurd erin
    const metImdb = { ...nieuw, ext: { imdb: 7.0 } };
    expect(toonCijfer(metImdb)).toMatchObject({ label: 'ShutterScore', app: true, waarde: appScore(metImdb) });
    expect(appScore(metImdb)).toBeLessThan((7.0 + 8.4) / 2);
    expect(toonCijfer(null)).toBeNull();
    expect(toonCijfer({})).toBeNull();
  });

  it('Zoeken op beste score: bijgestuurd, met een ondergrens aan stemmen en drie TMDB-pagina’s tegelijk', async () => {
    const urls = [];
    const jaar = new Date().getFullYear();
    const film = (id, title, j, vote, votes, lang = 'en', genre_ids = [18]) => ({
      id, title, release_date: `${j}-05-01`, vote_average: vote, vote_count: votes, poster_path: null, original_language: lang, genre_ids, overview: '',
    });
    // op TMDB-volgorde: het opgeblazen nieuwe cijfer bovenaan
    const paginas = {
      1: [film(1, 'Opgeblazen Nieuw', jaar, 8.4, 160, 'en', [27]), film(2, 'Spaans Drama', 2012, 8.2, 700, 'es')],
      // een concertfilm: bijgestuurd nog een 8, maar onzeker (9 van 100 stemmen)
      2: [film(3, 'Oude Klassieker', 1975, 8.1, 9000), film(6, 'Concertfilm', jaar - 2, 9.0, 100, 'en', [10402, 99])],
      3: [film(4, 'Degelijk', 2010, 7.9, 6000)],
      4: [film(5, 'Volgende Pagina', 2001, 7.8, 5000)],
    };
    global.fetch = async (url) => {
      const s = String(url);
      urls.push(s);
      const u = new URL(s);
      const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
      if (u.pathname.endsWith('/discover/movie')) return json({ results: paginas[+u.searchParams.get('page')] || [], total_pages: 6, total_results: 120 });
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    const sorteer = screen.getAllByLabelText('Sorteer op').find((el) => [...el.options].some((o) => o.value === 'vote_average.desc'));
    // de oude losse keuze "ShutterScore (na laden)" is opgegaan in beste score
    expect([...sorteer.options].map((o) => o.value)).not.toContain('appScore');
    fireEvent.change(sorteer, { target: { value: 'vote_average.desc' } });
    fireEvent.click(screen.getByText('Zoek'));
    await screen.findByText('Degelijk');
    const ontdek = urls.filter((x) => x.includes('/discover/movie')).map((x) => new URL(x).searchParams);
    expect(ontdek.map((p) => p.get('page')).sort()).toEqual(['1', '2', '3']);
    expect(ontdek.every((p) => p.get('vote_count.gte') === '100')).toBe(true);
    // geordend op het bijgestuurde cijfer; een onzeker cijfer zonder IMDb
    // krijgt geen voorsprong en staat achter de zekere, met een vraagteken
    const titels = [...document.querySelectorAll('.rec h2')].map((h) => h.textContent);
    expect(titels).toEqual(['Oude Klassieker', 'Degelijk', 'Spaans Drama', 'Opgeblazen Nieuw', 'Concertfilm']);
    expect(screen.getByText('9,0?').title).toContain('geen IMDb-cijfer');
    // de redenen rekenen zo ook: een onzeker cijfer heet niet "sterk
    // beoordeeld", en de tekst noemt het getal dat erbij staat (TMDB 8,1)
    const kaart = (titel) => [...document.querySelectorAll('.rec')].find((el) => el.querySelector('h2')?.textContent === titel)?.textContent;
    expect(kaart('Concertfilm')).not.toContain('sterk beoordeeld');
    expect(kaart('Oude Klassieker')).toContain('sterk beoordeeld (8,1 bij 9k stemmen)');
    // met alleen TMDB staat er TMDB, geen ShutterScore
    expect(document.body.textContent).toContain('TMDB 8,4');
    expect(document.querySelector('.rec')?.textContent).not.toContain('ShutterScore');
    // meer laden: de volgende drie TMDB-pagina's, onder wat er al staat
    fireEvent.click(screen.getByText('Meer laden'));
    await screen.findByText('Volgende Pagina');
    expect(screen.getByText('Degelijk')).toBeTruthy();
    expect(urls.filter((x) => x.includes('/discover/movie')).map((x) => new URL(x).searchParams.get('page')).slice(3).sort()).toEqual(['4', '5', '6']);
  });

  it('Zoeken met een minimumscore: TMDB zeeft ruim, de tool zeeft op de bijgestuurde score', async () => {
    const urls = [];
    const jaar = new Date().getFullYear();
    const film = (id, title, j, vote, votes, genre_ids = [18]) => ({
      id, title, release_date: `${j}-05-01`, vote_average: vote, vote_count: votes, poster_path: null, original_language: 'en', genre_ids, overview: '',
    });
    global.fetch = async (url) => {
      const s = String(url);
      urls.push(s);
      const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
      if (s.includes('/discover/movie')) {
        return json({ results: [film(1, 'Opgeblazen Nieuw', jaar, 8.2, 160, [27]), film(2, 'Oude Documentaire', 1990, 7.3, 800, [99])], total_pages: 1, total_results: 2 });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken({ filters: true });
    fireEvent.change(screen.getByLabelText('Minimale score'), { target: { value: '7.5' } });
    fireEvent.click(screen.getByText('Zoek'));
    // de oude documentaire staat op TMDB te laag: bijgestuurd haalt hij de 7,5
    await screen.findByText('Oude Documentaire');
    expect(screen.queryByText('Opgeblazen Nieuw')).toBeNull();
    const p = new URL(urls.find((x) => x.includes('/discover/movie'))).searchParams;
    expect(p.get('vote_average.gte')).toBe('7');
  });
  it('Zoeken kent het IMDb-cijfer dat de filmpagina ophaalde: dan geen vraagteken meer', async () => {
    const jaar = new Date().getFullYear();
    const st = JSON.parse(localStorage.getItem('picker.settings'));
    localStorage.setItem('picker.settings', JSON.stringify({ ...st, omdbKeys: ['k1'] }));
    let omdb = 0;
    global.fetch = async (url) => {
      const u = String(url);
      const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
      if (u.includes('omdbapi')) {
        if (new URL(u).searchParams.get('i') === 'tt5151') omdb += 1;
        return json({ Response: 'True', imdbRating: '6.0', imdbVotes: '9,000', Ratings: [{ Source: 'Metacritic', Value: '47/100' }] });
      }
      if (u.includes('/search/movie')) return json({ results: [{ id: 5151, title: 'Nieuwe Horror', release_date: `${jaar}-05-01`, poster_path: null, vote_average: 7.6, vote_count: 1100, original_language: 'en', overview: 'x', genre_ids: [27, 53] }] });
      if (u.includes('/movie/5151')) {
        return json({ id: 5151, title: 'Nieuwe Horror', release_date: `${jaar}-05-01`, runtime: 100, genres: [{ name: 'Horror' }, { name: 'Thriller' }], vote_average: 7.6, vote_count: 1100, original_language: 'en', poster_path: null, backdrop_path: null, overview: 'x', imdb_id: 'tt5151', production_countries: [], credits: { crew: [] }, videos: { results: [] }, recommendations: { results: [] }, 'watch/providers': { results: {} } });
      }
      return json({ results: [] });
    };
    startOpZoeken();
    render(<App />);
    naarZoeken();
    fireEvent.change(screen.getByLabelText('Zoek op titel of maker'), { target: { value: 'horror' } });
    fireEvent.click(screen.getByText('Zoek'));
    await screen.findByText('Nieuwe Horror');
    const rij = () => [...document.querySelectorAll('.rec')].find((el) => el.querySelector('h2')?.textContent === 'Nieuwe Horror');
    // een nieuwe horrorfilm met een 7,6: zonder IMDb nog onzeker
    expect(rij().querySelector('.verdacht')?.textContent).toBe('7,6?');
    expect(rij().textContent).not.toContain('ShutterScore');
    // de filmpagina haalt IMDb en Metacritic op
    fireEvent.click(screen.getByText('Bekijk kaart'));
    await waitFor(() => expect(screen.getAllByText('ShutterScore').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByText('Terug naar het programma'));
    // terug in de lijst rekent Zoeken met dat IMDb-cijfer: geen vraagteken,
    // wel de ShutterScore, en OMDb is maar één keer gevraagd
    expect(rij().querySelector('.verdacht')).toBeNull();
    expect(rij().textContent).toContain('ShutterScore');
    expect(omdb).toBe(1);
  });
});
