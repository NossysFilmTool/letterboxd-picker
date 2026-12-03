// Zuinig met de servers (6.4.2): TMDB niet eindeloos opnieuw vragen als het
// druk is, sync hooguit eens per vijf minuten, en een filmpagina die de
// scores hergebruikt die Voor jou al bewaarde.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, fireEvent, screen, cleanup, act, waitFor } from '@testing-library/react';
import App from '../src/App.jsx';
import { useLS } from '../src/lib/storage.js';
import { useSync } from '../src/lib/useSync.js';
import { useSlimPoll } from '../src/lib/usePoll.js';

// Echte wachttijd zonder timers (die zijn in sommige tests nep): het werk van
// crypto.subtle loopt buiten de timers om
const tot = async (klaar) => {
  for (let i = 0; i < 20000 && !klaar(); i++) await new Promise((r) => setImmediate(r));
  return klaar();
};

describe('zuinig met de servers', () => {
  beforeEach(() => { cleanup(); localStorage.clear(); });
  afterEach(() => { vi.useRealTimers(); delete global.fetch; });

  it('TMDB: bij "te druk" wachten zoals gevraagd, en na drie pogingen ophouden', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { fetchDetailById, PROXY_KEY } = await import('../src/lib/tmdb.js');
    global.fetch = vi.fn(async () => ({ ok: false, status: 429, headers: new Headers({ 'Retry-After': '30' }), json: async () => ({ error: 'Rustig aan' }) }));
    let fout = null;
    const klaar = fetchDetailById(5, PROXY_KEY).catch((e) => { fout = e; });
    await vi.advanceTimersByTimeAsync(29000);
    expect(global.fetch).toHaveBeenCalledTimes(1); // de Worker vroeg dertig seconden
    await vi.advanceTimersByTimeAsync(2000);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60000);
    await klaar;
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(fout?.message).toBe('TMDB 429');
    // zonder Retry-After: steeds langer wachten (1,5 en dan 3 seconden)
    global.fetch = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }));
    fout = null;
    const tweede = fetchDetailById(6, PROXY_KEY).catch((e) => { fout = e; });
    await vi.advanceTimersByTimeAsync(1500);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2900);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(200);
    await tweede;
    expect(global.fetch).toHaveBeenCalledTimes(3);
    expect(fout?.message).toBe('TMDB 429');
  });

  it('sync: hooguit eens per vijf minuten, en meteen als je het tabblad verlaat', async () => {
    if (!globalThis.crypto?.subtle) {
      const { webcrypto } = await import('node:crypto');
      Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
    }
    const { maakCode } = await import('../src/lib/sync.js');
    const posts = [];
    let doc = null;
    global.fetch = async (url, opts) => {
      if (!/\/sync\/[a-f0-9]{64}$/.test(String(url))) return { ok: true, status: 200, json: async () => ({}) };
      if (opts?.method === 'POST') {
        const b = JSON.parse(opts.body);
        posts.push(b);
        doc = { at: (doc?.at || 0) + 1, data: b.data };
        return { ok: true, status: 200, json: async () => ({ ok: true, at: doc.at }) };
      }
      return doc ? { ok: true, status: 200, json: async () => doc } : { ok: false, status: 404, json: async () => ({ error: 'NOT_FOUND' }) };
    };
    localStorage.setItem('picker.sync', JSON.stringify({ code: maakCode(), basis: {}, gewijzigd: {} }));
    function Proef() {
      const [, setShortlist] = useLS('shortlist', []);
      useSync({ pasToe: () => {} });
      return <button type="button" onClick={() => setShortlist((s) => [...s, { id: s.length + 1, title: `Film ${s.length + 1}` }])}>erbij</button>;
    }
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    render(<Proef />);
    // bij het openen: één sync
    await act(async () => { await vi.advanceTimersByTimeAsync(1600); });
    expect(await tot(() => posts.length === 1)).toBe(true);
    // een wijziging vlak daarna: niet na een kwart minuut, maar pas na vijf minuten
    fireEvent.click(screen.getByText('erbij'));
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    await tot(() => posts.length > 1);
    expect(posts).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60e3); });
    expect(await tot(() => posts.length === 2)).toBe(true);
    // nog een wijziging, en dan weg van het tabblad: meteen
    fireEvent.click(screen.getByText('erbij'));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    try {
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
      expect(await tot(() => posts.length === 3)).toBe(true);
    } finally {
      delete document.visibilityState;
    }
    // niets gewijzigd en weer weg: geen schrijfactie
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    try {
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
      await tot(() => posts.length > 3);
      expect(posts).toHaveLength(3);
    } finally {
      delete document.visibilityState;
    }
  });

  it('slimmer peilen: trager zolang er niets verandert, snel na een verandering', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let keer = 0;
    let nieuw = false;
    const fn = async () => { keer++; return nieuw; };
    function Proef({ sleutel }) {
      useSlimPoll(fn, { snel: 1000, traag: 4000, sleutel });
      return null;
    }
    const verder = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
    const { rerender } = render(<Proef sleutel="a" />);
    await verder(0);
    expect(keer).toBe(1); // meteen
    // niets nieuws: 1,5 s, dan 2,25 s, dan 3,4 s, en daarna steeds 4 s
    await verder(1499); expect(keer).toBe(1);
    await verder(1); expect(keer).toBe(2);
    await verder(2250); expect(keer).toBe(3);
    await verder(3375); expect(keer).toBe(4);
    await verder(3999); expect(keer).toBe(4);
    await verder(1); expect(keer).toBe(5);
    await verder(4000); expect(keer).toBe(6);
    // er verandert iets: weer elke seconde
    nieuw = true;
    await verder(4000); expect(keer).toBe(7);
    await verder(1000); expect(keer).toBe(8);
    await verder(1000); expect(keer).toBe(9);
    // een verborgen tabblad peilt niet; terug: meteen
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    try {
      act(() => { document.dispatchEvent(new Event('visibilitychange')); });
      await verder(20000);
      expect(keer).toBe(9);
    } finally {
      delete document.hidden;
    }
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await verder(0);
    expect(keer).toBe(10);
    // een nieuwe ronde (de sleutel): meteen, en weer snel
    nieuw = false;
    await verder(1000); expect(keer).toBe(11);
    await verder(1500); expect(keer).toBe(12);
    rerender(<Proef sleutel="b" />);
    await verder(0);
    expect(keer).toBe(13);
    await verder(1000); expect(keer).toBe(13);
    await verder(500); expect(keer).toBe(14);
  });

  it('de filmpagina hergebruikt de scores die Voor jou al bewaarde: geen OMDb', async () => {
    const calls = [];
    const json = (obj) => ({ ok: true, status: 200, json: async () => obj });
    const kand = (id) => ({ id, title: `Stevige Film ${id}`, year: 2015, vote: 7.6, votes: 3000, poster: null, genre_ids: [27], lang: 'en' });
    global.fetch = async (url) => {
      const s = String(url);
      calls.push(s);
      const u = new URL(s);
      if (s.includes('omdbapi')) return json({ Response: 'True', imdbRating: '6.0', Ratings: [] });
      const m = u.pathname.replace(/^\/3/, '').match(/^\/movie\/(\d+)$/);
      if (m) {
        const id = +m[1];
        return json({
          id, title: `Stevige Film ${id}`, release_date: '2015-05-01', vote_average: 7.6, vote_count: 3000, imdb_id: `tt${id}`,
          runtime: 100, genres: [{ id: 27, name: 'Horror' }], overview: '', lists: { total_results: 400 },
          release_dates: { results: [{ iso_3166_1: 'US', release_dates: [{ type: 3 }] }] },
        });
      }
      if (/\/credits$/.test(u.pathname)) return json({ crew: [], cast: [] });
      return json({ results: [], total_pages: 1 });
    };
    const film = (key, rating) => { const [name, jaar] = key.split('|'); return { key, name, year: +jaar, rating }; };
    localStorage.setItem('picker.settings', JSON.stringify({ tmdbKey: 'x', lang: 'nl', omdbKeys: ['k1'] }));
    localStorage.setItem('picker.ratedFilms', JSON.stringify([film('a|2000', 5), film('b|2001', 5), film('c|2002', 4.5)]));
    localStorage.setItem('picker.watchlist', JSON.stringify([{ key: 'a|2000', name: 'a', year: 2000 }]));
    const recs = [901, 902, 903, 904, 905].map(kand);
    localStorage.setItem('picker.meta', JSON.stringify(Object.fromEntries(['a|2000', 'b|2001', 'c|2002'].map((k, i) => [k, {
      id: i + 1, vote: 7, votes: 4000, genres: ['Horror'], at: Date.now(), sims: [], recs, makers: [],
    }]))));
    // Voor jou bewaarde de scores van film 901 al (bijvoorbeeld bij een eerder bezoek)
    const nu = Date.now();
    localStorage.setItem('picker.kandDetails', JSON.stringify({
      901: { v: 4, regio: 'NL', at: nu, runtime: 100, year: 2015, lang: 'en', genres: ['Horror'], keywords: [], flat: [], imdbId: 'tt901', vote: 7.6, votes: 3000, lijsten: 400, bios: true, imdb: 7.1, mc: 70, ext: { imdb: 7.1, imdbVotes: 5000, rt: 88, mc: 70, at: nu } },
    }));
    const omdb = () => calls.filter((c) => c.includes('omdbapi') && c.includes('tt901')).length;
    render(<App />);
    fireEvent.click(screen.getAllByLabelText('Programma')[0]);
    fireEvent.click(await screen.findByLabelText('Open Stevige Film 901', {}, { timeout: 4000 }));
    // de pagina: de TMDB-details vers (met waarom hij is aangeraden), de
    // scores uit wat Voor jou bewaarde
    expect(await screen.findByText(/hoog waardeerde$/, { selector: '.wcontext, .eyebrow' }, { timeout: 4000 })).toBeTruthy();
    await waitFor(() => expect(document.body.textContent).toContain('88%'), { timeout: 4000 });
    expect(document.body.textContent).toContain('7,1');
    expect(omdb()).toBe(0);
  }, 15000);
});
