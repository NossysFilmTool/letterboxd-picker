const BASE = 'https://api.themoviedb.org/3';
export const IMG = (path, size = 'w342') => (path ? `https://image.tmdb.org/t/p/${size}${path}` : null);

// --- TMDB-toegang via de tool-proxy (Cloudflare Worker) --------------------
// De Worker-URL. Een eigen server (bij het hosten onder een andere naam)
// zet je bij het bouwen met VITE_PROXY_URL, zonder de code aan te passen;
// een lege VITE_PROXY_URL zet de proxy uit (dan alleen eigen sleutels).
const STANDAARD_PROXY = 'https://nossy-tmdb.songason1-nossytool.workers.dev';
export const PROXY_URL = (import.meta.env.VITE_PROXY_URL ?? STANDAARD_PROXY).replace(/\/+$/, '');
// Interne sentinel: "gebruik de proxy". Gaat als sleutel door de bestaande
// code zodat alle guards (`if (!key)`) ongewijzigd blijven werken.
export const PROXY_KEY = '__proxy__';
// Effectieve toegang: eigen sleutel wint (override), anders de proxy.
export const effectiveTmdbKey = (ownKey) => ownKey || (PROXY_URL ? PROXY_KEY : '');

// Zegt TMDB of de Worker "te druk" (429), dan wachten we zo lang als hij
// vraagt (Retry-After, hooguit een minuut), anders steeds langer, en na drie
// pogingen geven we het op: de film komt een volgende keer. Eindeloos
// opnieuw kloppen helpt niemand en kost bij een volle daglimiet alleen maar
// verzoeken.
const POGINGEN = 3;
const wachtNa = (res, poging) => {
  const gevraagd = Number(res.headers?.get?.('Retry-After'));
  return Number.isFinite(gevraagd) && gevraagd > 0 ? Math.min(gevraagd, 60) * 1000 : 1500 * 2 ** poging;
};

async function get(path, key, params = {}, poging = 0) {
  // Alleen echte waarden meesturen: URLSearchParams maakt van undefined/null
  // anders letterlijk de string "undefined", wat TMDB als lege query afwijst.
  const viaProxy = key === PROXY_KEY;
  const clean = viaProxy ? {} : { api_key: key };
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') clean[k] = v;
  }
  const qs = new URLSearchParams(clean).toString();
  const res = await fetch(viaProxy ? `${PROXY_URL}/3${path}${qs ? `?${qs}` : ''}` : `${BASE}${path}?${qs}`);
  if (res.status === 401) throw new Error('KEY_INVALID');
  if (res.status === 429) {
    if (poging >= POGINGEN - 1) throw new Error('TMDB 429');
    await new Promise((r) => setTimeout(r, wachtNa(res, poging)));
    return get(path, key, params, poging + 1);
  }
  if (!res.ok) throw new Error(`TMDB ${res.status}`);
  return res.json();
}

export async function testKey(key) {
  await get('/configuration', key);
  return true;
}

// Eén detail-call per film levert alles: runtime, genres, score, poster,
// backdrop, regisseur, trailer, aanbevelingen én NL streaming-aanbieders.
import { getLang } from './i18n.js';
import { engelsVoor } from './trefwoorden.js';

// Streaming-regio (ISO 3166-1): bepaalt welke aanbieders en JustWatch-link
// TMDB teruggeeft. Instelbaar in Setup; 'NL' als vertrekpunt.
export const DEFAULT_REGION = 'NL';
let REGION = DEFAULT_REGION;
export const setRegion = (r) => { REGION = (typeof r === 'string' && /^[A-Z]{2}$/.test(r)) ? r : DEFAULT_REGION; };
export const getRegion = () => REGION;
// Regio's die TMDB/JustWatch goed dekken — voor de keuzelijst in Setup.
export const REGIONS = ['NL', 'BE', 'GB', 'IE', 'US', 'CA', 'AU', 'NZ', 'DE', 'AT', 'CH', 'FR', 'ES', 'PT', 'IT', 'DK', 'SE', 'NO', 'FI', 'PL', 'JP', 'KR', 'BR', 'MX', 'IN'];

const kortPlot = (s) => ((s || '').length > 500 ? `${s.slice(0, 499).trimEnd()}…` : (s || ''));

// TMDB geeft alles in het Engels (dat houdt titels, genres en trailers
// stabiel); de Nederlandse tekst komt uit de vertalingen van de film.
// plotNl/taglineNl: de tekst, of null als er geen vertaling is.
function nlVertaling(d) {
  const t = (d.translations?.translations || []).find((x) => x.iso_639_1 === 'nl')?.data || {};
  return {
    plotNl: t.overview ? kortPlot(t.overview) : null,
    taglineNl: t.tagline ? t.tagline.slice(0, 140) : null,
  };
}

// Alleen de vertalingen, voor filmdata van vóór dat de tool ze ophaalde
export async function fetchVertaling(id, key) {
  return nlVertaling({ translations: await get(`/movie/${id}/translations`, key) });
}

// Het verhaal en de slogan in de taal van de tool (Nederlands als dat er is)
export const plotVan = (m) => (getLang() === 'nl' && m?.plotNl ? m.plotNl : m?.plot || '');
export const taglineVan = (m) => (getLang() === 'nl' && m?.taglineNl ? m.taglineNl : m?.tagline || null);

async function fetchDetail(id, key) {
  // lists en release_dates: voor de betrouwbaarheid van het TMDB-cijfer
  // (zie lib/opgeblazen.js), in dezelfde aanvraag
  const d = await get(`/movie/${id}`, key, {
    append_to_response: 'credits,videos,recommendations,watch/providers,keywords,lists,release_dates,translations',
  });
  const nl = nlVertaling(d);
  const releaseTypes = new Set((d.release_dates?.results || []).flatMap((x) => (x.release_dates || []).map((y) => y.type)));
  const jaar = d.release_date ? parseInt(d.release_date.slice(0, 4)) : null;
  const eerste = eersteJaar(d);
  const dirCredit = d.credits?.crew?.find((c) => c.job === 'Director');
  const director = dirCredit?.name || null;
  const directorId = dirCredit?.id || null;
  const trailer = d.videos?.results?.find((v) => v.site === 'YouTube' && v.type === 'Trailer')
    || d.videos?.results?.find((v) => v.site === 'YouTube');
  const prov = d['watch/providers']?.results?.[getRegion()] || {};
  const provNames = (arr) => (arr || []).map((p) => p.provider_name);
  return {
    id: d.id,
    imdbId: d.imdb_id || null,
    at: Date.now(),
    title: d.title,
    year: jaar,
    // Het jaar van de eerste vertoning (vaak een festival), als dat eerder
    // was: Letterboxd noemt dat jaar, TMDB vaak het jaar van de bioscoop
    ...(eerste && (!jaar || eerste < jaar) ? { eersteJaar: eerste } : {}),
    runtime: d.runtime || null,
    genres: (d.genres || []).map((g) => g.name),
    // 20, niet 10: TMDB zet de trefwoorden in willekeurige volgorde, en bij 10
    // viel het thema van een film (bijv. "coming of age") er vaak net af.
    keywords: (d.keywords?.keywords || []).slice(0, 20).map((k) => ({ id: k.id, name: k.name })),
    vote: d.vote_average ? Math.round(d.vote_average * 10) / 10 : null,
    votes: d.vote_count || 0,
    poster: d.poster_path,
    backdrop: d.backdrop_path,
    plot: kortPlot(d.overview),
    // De slogan van de poster, voor de trailer in een veto-ronde
    tagline: d.tagline ? d.tagline.slice(0, 140) : null,
    // Het verhaal en de slogan in het Nederlands, als TMDB die heeft
    // (null: wel gekeken, niet vertaald). Zie plotVan.
    ...nl,
    director,
    directorId,
    // De eerste drie namen van de rolverdeling, voor de aftiteling op het kaartje
    cast: (d.credits?.cast || []).slice(0, 3).map((c) => c.name),
    // Wie het schreef, filmde, de muziek maakte en de hoofdrollen speelde (Voor jou)
    makers: makersUit(d.credits, directorId),
    // Betrouwbaarheid van het cijfer: in hoeveel lijsten van TMDB-gebruikers
    // de film staat, en of hij ooit in de bioscoop of op een festival draaide
    lijsten: d.lists?.total_results ?? null,
    bios: d.release_dates ? [1, 2, 3].some((t) => releaseTypes.has(t)) : null,
    collectie: d.belongs_to_collection?.id || null,
    country: d.production_countries?.[0]?.iso_3166_1 || null,
    lang: d.original_language || null,
    trailer: trailer ? `https://www.youtube.com/watch?v=${trailer.key}` : null,
    flat: provNames(prov.flatrate),
    // Huren en kopen bij dezelfde dienst is één regel, niet twee
    rent: [...new Set(provNames([...(prov.rent || []), ...(prov.buy || [])]))].slice(0, 4),
    jwLink: prov.link || null,
    recs: (d.recommendations?.results || []).slice(0, 9).map((r) => ({
      id: r.id,
      title: r.title,
      year: r.release_date ? parseInt(r.release_date.slice(0, 4)) : null,
      poster: r.poster_path,
      vote: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
      votes: r.vote_count || 0,
      lang: r.original_language,
      genre_ids: (r.genre_ids || []).slice(0, 4),
    })),
  };
}

// De makers naast de regisseur, voor Voor jou ("Geschoten door ..."). Per
// persoon één rol, in deze volgorde; de regisseur zelf niet.
const BANEN = { schrijver: ['Screenplay', 'Writer'], camera: ['Director of Photography'], muziek: ['Original Music Composer'] };
export function makersUit(credits, directorId = null) {
  const uit = [];
  const gezien = new Set(directorId ? [directorId] : []);
  const zet = (p, rol) => { if (p?.id && !gezien.has(p.id)) { gezien.add(p.id); uit.push({ id: p.id, naam: p.name, rol }); } };
  Object.entries(BANEN).forEach(([rol, banen]) => {
    (credits?.crew || []).filter((c) => banen.includes(c.job)).slice(0, 2).forEach((c) => zet(c, rol));
  });
  (credits?.cast || []).filter((c) => (c.order ?? 99) <= 1).forEach((c) => zet(c, 'spel'));
  return uit;
}

// Alleen de makers van een film (voor films waarvan de filmdata al binnen was)
export async function fetchMakers(id, key) {
  const d = await get(`/movie/${id}/credits`, key);
  const regie = (d.crew || []).find((c) => c.job === 'Director');
  return makersUit(d, regie?.id || null);
}

// De films van een maker in één rol: als schrijver, achter de camera, voor de
// muziek of in een van de hoofdrollen. De bekendste veertig.
export async function makerFilms(key, personId, rol) {
  const d = await get(`/person/${personId}/movie_credits`, key);
  const lijst = rol === 'spel'
    ? (d.cast || []).filter((c) => (c.order ?? 99) <= 2)
    : (d.crew || []).filter((c) => BANEN[rol]?.includes(c.job));
  const gezien = new Set();
  return lijst
    .filter((r) => r.release_date && !gezien.has(r.id) && gezien.add(r.id))
    .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0))
    .slice(0, 40)
    .map((r) => ({ ...lightMovie(r), rol }));
}

// Andere beelden uit de film, zonder tekst erop, voor de shots in een
// trailer (components/Pitch.jsx). De hoofdafbeelding zit er al; die slaan we over.
export async function fetchStills(id, key, hoofd) {
  const d = await get(`/movie/${id}/images`, key, { include_image_language: 'null' });
  return (d.backdrops || [])
    .filter((b) => b.file_path && b.file_path !== hoofd && (b.aspect_ratio || 1.78) > 1.5)
    .slice(0, 3)
    .map((b) => b.file_path);
}

const normTitel = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');

// Het vroegste jaar uit alle releasedatums (premières en festivals tellen mee)
function eersteJaar(d) {
  const jaren = (d.release_dates?.results || [])
    .flatMap((x) => (x.release_dates || []).map((y) => parseInt((y.release_date || '').slice(0, 4), 10)))
    .filter((j) => j > 1800);
  return jaren.length ? Math.min(...jaren) : null;
}

// Past de film bij het jaar dat Letterboxd noemt? Een jaar ernaast mag
// (festival tegenover bioscoop), en ook de eerste vertoning telt.
export const jaarKlopt = (m, want) => !want || [m?.year, m?.eersteJaar].some((j) => j && Math.abs(j - want) <= 1);

// Letterboxd neemt ook miniseries op; die staan bij TMDB tussen de series,
// niet tussen de films. Een serie met precies deze titel, uit dit jaar.
export async function zoekSerie(naam, want, key) {
  const titel = normTitel(naam);
  if (!want || !titel) return null;
  const jaarVan = (r) => (r.first_air_date ? parseInt(r.first_air_date.slice(0, 4), 10) : null);
  const past = (r) => [r.name, r.original_name].some((t) => normTitel(t) === titel) && jaarVan(r) && Math.abs(jaarVan(r) - want) <= 1;
  let s = await get('/search/tv', key, { query: naam, first_air_date_year: want, include_adult: 'false' });
  let hit = (s.results || []).find(past);
  if (!hit) {
    s = await get('/search/tv', key, { query: naam, include_adult: 'false' });
    hit = (s.results || []).find(past);
  }
  return hit ? { id: hit.id, naam: hit.name, jaar: jaarVan(hit), poster: hit.poster_path || null } : null;
}
// Filmdata van een serie: geen film, alleen wat de tool erover weet
export const isSerie = (m) => !!m?.serie;

// Een treffer met minder stemmen dan dit is verdacht als er een bekende film
// met dezelfde titel een jaar ernaast bestaat (zie resolveFilm)
export const FESTIVAL_DREMPEL = 100;
// De veel bekendere film met dezelfde titel, een jaar voor of na het gevraagde
// jaar: minstens 100 stemmen en tien keer zoveel als de huidige treffer.
export function festivalAlternatief(results, film, huidigeStemmen = 0) {
  const want = film.year;
  if (!want) return null;
  const titel = normTitel(film.name);
  const jaar = (r) => (r.release_date ? parseInt(r.release_date.slice(0, 4), 10) : null);
  return results
    .filter((r) => normTitel(r.title) === titel && jaar(r) && Math.abs(jaar(r) - want) === 1)
    .filter((r) => (r.vote_count || 0) >= Math.max(FESTIVAL_DREMPEL, 10 * huidigeStemmen))
    .sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0))[0] || null;
}

// Herstel van een bestaande koppeling: geeft de volledige data van de juiste
// film terug, of null als de huidige koppeling goed lijkt.
export async function herstelFestivalJaar(film, huidig, key) {
  if (!huidig?.id || (huidig.votes ?? 0) >= FESTIVAL_DREMPEL) return null;
  const s = await get('/search/movie', key, { query: film.name, include_adult: 'false' });
  const beter = festivalAlternatief(s.results || [], film, huidig.votes ?? 0);
  if (!beter || beter.id === huidig.id) return null;
  return fetchDetail(beter.id, key);
}

// Zoekt de juiste film bij naam + jaar. Belangrijk: TMDB's 'year'-parameter
// matcht op élke release-datum (ook regionale her-uitgaves), dus een remake
// kan een gelijknamige klassieker verdringen. We verifiëren daarom het jaar
// zelf en kiezen bewust de kandidaat die het dichtst bij het gevraagde jaar zit.
export async function resolveFilm(film, key) {
  const want = film.year || null;
  const norm = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const wantTitle = norm(film.name);

  // primary_release_year is strenger dan 'year' (alleen de hoofd-release)
  const s = await get('/search/movie', key, {
    query: film.name,
    primary_release_year: want || '',
    include_adult: 'false',
  });
  let results = s.results || [];

  // Niets op primair jaar? Dan brede zoek en zelf op jaar filteren/kiezen.
  if (!results.length) {
    const s2 = await get('/search/movie', key, { query: film.name, include_adult: 'false' });
    results = s2.results || [];
  }
  if (!results.length) {
    const serie = await zoekSerie(film.name, want, key).catch(() => null);
    return serie ? { serie, at: Date.now() } : null;
  }

  const yearOf = (r) => (r.release_date ? parseInt(r.release_date.slice(0, 4)) : null);

  let hit;
  if (want) {
    // exacte titel + exact jaar is de gouden match
    const exact = results.find((r) => norm(r.title) === wantTitle && yearOf(r) === want);
    // anders: titel-match het dichtst bij het jaar
    const byTitle = results.filter((r) => norm(r.title) === wantTitle);
    const pool = byTitle.length ? byTitle : results;
    hit = exact || pool.slice().sort((a, b) => {
      const da = yearOf(a) == null ? 999 : Math.abs(yearOf(a) - want);
      const db = yearOf(b) == null ? 999 : Math.abs(yearOf(b) - want);
      return da - db;
    })[0];
    // Festivaljaar: Letterboxd noemt vaak het jaar van de première, TMDB het
    // bioscoopjaar een jaar later. De zoek op het exacte jaar vindt dan een
    // obscure naamgenoot (Mud 2012 met 1 stem, de echte Mud is 2013). Is de
    // treffer onbekend, kijk dan breder.
    if (!hit || (hit.vote_count ?? 0) < FESTIVAL_DREMPEL) {
      const breed = await get('/search/movie', key, { query: film.name, include_adult: 'false' });
      const beter = festivalAlternatief(breed.results || [], film, hit?.vote_count ?? 0);
      if (beter) hit = beter;
    }
  } else {
    hit = results.find((r) => norm(r.title) === wantTitle) || results[0];
  }

  if (!hit) return null;
  const meta = await fetchDetail(hit.id, key);
  // Een twijfelgeval: het jaar wijkt meer dan 1 af van wat Letterboxd zegt,
  // ook van de eerste vertoning. Letterboxd haalt zijn filmdata zelf uit
  // TMDB, dus dan is het bijna altijd de verkeerde film (een remake, een
  // naamgenoot), of een miniserie: die neemt Letterboxd ook op. Een korte
  // looptijd is geen signaal: een korte film is gewoon een korte film. Een
  // titelvergelijking doen we bewust NIET: TMDB levert vaak een net andere
  // schrijfwijze voor dezelfde film.
  if (meta && want && meta.year && !jaarKlopt(meta, want)) {
    const serie = await zoekSerie(film.name, want, key).catch(() => null);
    if (serie) return { serie, at: Date.now() };
    meta.yearMismatch = want;
    meta.mismatchType = 'year';
  }
  return meta;
}

// Twijfelt de tool aan deze koppeling? Oude filmdata kan nog het vervallen
// vlaggetje voor korte films ('short') hebben: dat telt niet meer.
export const jaarTwijfel = (m) => !!m?.yearMismatch && m.mismatchType !== 'short';

// Wat naamgenoten uit elkaar houdt: de regisseur(s), en het jaar van de
// eerste vertoning (Letterboxd noemt vaak dat jaar)
export async function fetchKandidaat(id, key) {
  const d = await get(`/movie/${id}`, key, { append_to_response: 'credits,release_dates' });
  const jaar = d.release_date ? parseInt(d.release_date.slice(0, 4), 10) : null;
  const eerste = eersteJaar(d);
  return {
    regie: (d.credits?.crew || []).filter((c) => c.job === 'Director').map((c) => c.name).slice(0, 2),
    eersteJaar: eerste && (!jaar || eerste < jaar) ? eerste : null,
  };
}

export async function fetchDetailById(id, key) {
  return fetchDetail(id, key);
}

// Lichte her-check van alleen het streamingaanbod in jouw regio (dat wisselt
// wekelijks, de rest van de filmdata niet). Eén kleine call i.p.v. de hele verrijking.
export async function refreshProviders(id, key) {
  const d = await get(`/movie/${id}/watch/providers`, key);
  const prov = d.results?.[getRegion()] || {};
  const provNames = (arr) => (arr || []).map((p) => p.provider_name);
  return {
    flat: provNames(prov.flatrate),
    // Huren en kopen bij dezelfde dienst is één regel, niet twee
    rent: [...new Set(provNames([...(prov.rent || []), ...(prov.buy || [])]))].slice(0, 4),
    jwLink: prov.link || null,
    at: Date.now(),
  };
}

// Officiële TMDB-genre-ids (stabiel), met NL-labels voor de Pareljacht
export const GENRES = [
  { id: 18, en: 'Drama', nl: 'Drama' },
  { id: 35, en: 'Comedy', nl: 'Komedie' },
  { id: 53, en: 'Thriller', nl: 'Thriller' },
  { id: 80, en: 'Crime', nl: 'Misdaad' },
  { id: 27, en: 'Horror', nl: 'Horror' },
  { id: 878, en: 'Science Fiction', nl: 'Sciencefiction' },
  { id: 9648, en: 'Mystery', nl: 'Mystery' },
  { id: 10749, en: 'Romance', nl: 'Romantiek' },
  { id: 28, en: 'Action', nl: 'Actie' },
  { id: 12, en: 'Adventure', nl: 'Avontuur' },
  { id: 16, en: 'Animation', nl: 'Animatie' },
  { id: 99, en: 'Documentary', nl: 'Documentaire' },
  { id: 14, en: 'Fantasy', nl: 'Fantasy' },
  { id: 36, en: 'History', nl: 'Historisch' },
  { id: 10752, en: 'War', nl: 'Oorlog' },
  { id: 10402, en: 'Music', nl: 'Muziek' },
  { id: 10751, en: 'Family', nl: 'Familie' },
  { id: 37, en: 'Western', nl: 'Western' },
];

// Universele zoek door de hele filmdatabase (zelfde lichte vorm als de Pareljacht)
const lightMovie = (r) => ({
  id: r.id,
  title: r.title,
  year: r.release_date ? parseInt(r.release_date.slice(0, 4)) : null,
  poster: r.poster_path,
  vote: r.vote_average ? Math.round(r.vote_average * 10) / 10 : null,
  votes: r.vote_count || 0,
  lang: r.original_language,
  genre_ids: (r.genre_ids || []).slice(0, 4),
  plot: r.overview || '',
  // de originele titel, alleen als die afwijkt: helpt "al gezien" herkennen
  ...(r.original_title && r.original_title !== r.title ? { orig: r.original_title } : {}),
});

// jaar: eerst de films uit (de buurt van) dat jaar, daarna de rest.
// paginas: meer dan de eerste twaalf (Zoeken met filters zeeft dan uit
// honderd titels in plaats van uit twaalf)
export async function searchMovies(key, query, { jaar = null, paginas = 1 } = {}) {
  const [metJaar, breed] = await Promise.all([
    jaar ? get('/search/movie', key, { query, year: jaar, include_adult: 'false' }) : { results: [] },
    get('/search/movie', key, { query, include_adult: 'false' }),
  ]);
  const extra = Math.min(paginas, breed.total_pages || 1) - 1;
  const meer = extra > 0
    ? await Promise.all(Array.from({ length: extra }, (_, i) => get('/search/movie', key, { query, include_adult: 'false', page: i + 2 }).catch(() => ({ results: [] }))))
    : [];
  const gezien = new Set();
  return [...(metJaar.results || []), ...(breed.results || []), ...meer.flatMap((d) => d.results || [])]
    .filter((r) => !gezien.has(r.id) && gezien.add(r.id))
    .slice(0, paginas > 1 ? 20 * paginas : 12).map(lightMovie);
}

// Similar: TMDB's metadata-algoritme (genres/keywords) — belicht een andere
// hoek dan recommendations (kijkgedrag) en is minder mainstream-bevooroordeeld
export async function fetchRecommendations(id, key, page = 1) {
  const d = await get(`/movie/${id}/recommendations`, key, { page });
  return (d.results || []).slice(0, 20).map(lightMovie);
}

export async function fetchExternalIds(id, key) {
  const d = await get(`/movie/${id}/external_ids`, key);
  return d.imdb_id || null;
}

export async function fetchKeywords(id, key) {
  const d = await get(`/movie/${id}/keywords`, key);
  return (d.keywords || []).map((k) => ({ id: k.id, name: k.name }));
}

export async function fetchSimilar(id, key, page = 1) {
  const d = await get(`/movie/${id}/similar`, key, { page });
  return (d.results || []).slice(0, 20).map(lightMovie);
}

// Zoeken op maker: regisseurs, acteurs, schrijvers.
// TMDB bevat duplicaat-profielen (bijv. twee 'Wes Anderson'-records):
// we sorteren op populariteit, gooien lege profielen eruit en
// ontdubbelen op naam — het echte profiel wint altijd.
export async function searchPersons(key, query) {
  const d = await get('/search/person', key, { query, include_adult: 'false' });
  const ranked = (d.results || [])
    .filter((p) => (p.popularity || 0) >= 0.5 || (p.known_for || []).length > 0)
    .sort((a, b) => (b.popularity || 0) - (a.popularity || 0));
  const seen = new Set();
  const out = [];
  ranked.forEach((p) => {
    const naam = p.name.toLowerCase();
    if (seen.has(naam)) return; // duplicaat-profiel: de populairste wint
    seen.add(naam);
    out.push({ id: p.id, name: p.name, dept: p.known_for_department, profile: p.profile_path });
  });
  return out.slice(0, 3);
}

// Filmografie van een maker: regie-werk eerst (nieuwste bovenaan),
// dan de bekendste acteerrollen
export async function personFilms(key, personId) {
  const d = await get(`/person/${personId}/movie_credits`, key);
  const directed = (d.crew || [])
    .filter((c) => c.job === 'Director')
    .sort((a, b) => (b.release_date || '').localeCompare(a.release_date || ''));
  const acted = (d.cast || []).sort((a, b) => (b.vote_count || 0) - (a.vote_count || 0)).slice(0, 40);
  const seen = new Set();
  const out = [];
  [...directed, ...acted].forEach((r) => {
    if (seen.has(r.id) || !r.release_date) return;
    seen.add(r.id);
    const rol = directed.includes(r) ? 'regie' : 'cast';
    // als zichzelf in een making-of of documentaire over een film
    const zelf = rol === 'cast' && /^(self|himself|herself|themselves)\b/i.test(r.character || '');
    out.push({ ...lightMovie(r), rol, ...(zelf ? { zelf: true } : {}) });
  });
  return out.slice(0, 60);
}

// Pareljacht: TMDB Discover — goed beoordeelde films met wéinig stemmen.
// De vote_count-band bepaalt hoe diep ondergronds je zoekt.
// TMDB wijkt hier af van ISO 639: Kantonees heet daar 'cn', niet 'yue'
export const tmdbTaal = (code) => (code === 'yue' ? 'cn' : code);
// Alle talen behalve Engels (met 'xx', geen taal, voor stille films). Bij
// "Niet-Engelstalig" filtert TMDB zo zelf (| is "een van deze"), en blijft een
// pagina vol in plaats van dat er na het wegzeven van het Engels twee over zijn.
export const NIET_ENGELS = ['af', 'am', 'ar', 'as', 'az', 'be', 'bg', 'bn', 'bo', 'bs', 'ca', 'cn', 'cs', 'cy', 'da', 'de',
  'dz', 'el', 'eo', 'es', 'et', 'eu', 'fa', 'fi', 'fo', 'fr', 'fy', 'ga', 'gd', 'gl', 'gu', 'ha', 'he', 'hi', 'hr', 'ht',
  'hu', 'hy', 'id', 'ig', 'is', 'it', 'iu', 'ja', 'jv', 'ka', 'kk', 'km', 'kn', 'ko', 'ku', 'ky', 'la', 'lb', 'ln', 'lo',
  'lt', 'lv', 'mg', 'mi', 'mk', 'ml', 'mn', 'mr', 'ms', 'mt', 'my', 'nb', 'ne', 'nl', 'nn', 'no', 'oc', 'or', 'pa', 'pl',
  'ps', 'pt', 'qu', 'rm', 'ro', 'ru', 'rw', 'sa', 'sd', 'se', 'si', 'sk', 'sl', 'sm', 'sn', 'so', 'sq', 'sr', 'st', 'su',
  'sv', 'sw', 'ta', 'te', 'tg', 'th', 'ti', 'tk', 'tl', 'tn', 'tr', 'tt', 'ug', 'uk', 'ur', 'uz', 'vi', 'wo', 'xh', 'xx',
  'yi', 'yo', 'za', 'zh', 'zu'];

// De Discover-motor: élk criterium wordt een server-side queryparameter, zodat
// TMDB de hele catalogus doorzoekt i.p.v. dat wij een lokale emmer zeven.
//   opStreaming: zonder diensten, wat in jouw regio bij een abonnement zit
export async function discover(key, { minScore, minVotes, maxVotes, genreIds, excludeGenreIds, keywordIds, originCountry, yearFrom, yearTo, lang, minRuntime, maxRuntime, providerIds, opStreaming = false, sortBy = 'vote_average.desc', page = 1 }) {
  const params = {
    sort_by: sortBy,
    include_adult: 'false',
    page,
  };
  // Alleen wat nu (in abonnement) te streamen is op deze diensten, in jouw regio
  if (providerIds?.length) {
    params.with_watch_providers = providerIds.join('|');
    params.watch_region = getRegion();
    params.with_watch_monetization_types = 'flatrate';
  } else if (opStreaming) {
    params.watch_region = getRegion();
    params.with_watch_monetization_types = 'flatrate';
  }
  if (minScore) params['vote_average.gte'] = minScore;
  if (minVotes) params['vote_count.gte'] = minVotes;
  if (maxVotes) params['vote_count.lte'] = maxVotes;
  if (genreIds?.length) params.with_genres = genreIds.join(',');
  if (excludeGenreIds?.length) params.without_genres = excludeGenreIds.join(',');
  if (keywordIds?.length) params.with_keywords = keywordIds.join('|'); // één van de onderwerpen volstaat
  if (originCountry) params.with_origin_country = originCountry;
  if (minRuntime) params['with_runtime.gte'] = minRuntime;
  if (maxRuntime) params['with_runtime.lte'] = maxRuntime;
  if (yearFrom) params['primary_release_date.gte'] = `${yearFrom}-01-01`;
  if (yearTo) params['primary_release_date.lte'] = `${yearTo}-12-31`;
  if (lang === 'niet-en') params.with_original_language = NIET_ENGELS.join('|');
  else if (lang && lang !== 'alle') params.with_original_language = tmdbTaal(lang);
  const d = await get('/discover/movie', key, params);
  let results = (d.results || []).map(lightMovie);
  // voor de zekerheid: wat TMDB toch als Engels teruggeeft, valt af
  if (lang === 'niet-en') results = results.filter((r) => r.lang !== 'en');
  return {
    results,
    totalPages: Math.min(d.total_pages || 1, 500),
    totalResults: d.total_results || results.length,
  };
}

// Bestaande naam blijft werken (mengmotor, profiel-discover)
export const discoverGems = discover;

// Onderwerpen zoeken (TMDB-trefwoorden), voor eigen rijen ("grief", "heist")
export async function searchKeywords(key, query) {
  const d = await get('/search/keyword', key, { query });
  return (d.results || []).slice(0, 8).map((k) => ({ id: k.id, name: k.name }));
}

// Onderwerpen zoeken in je eigen taal: TMDB kent alleen Engelse trefwoorden,
// dus "rouw" zoekt ook op grief en mourning. Wat precies een vertaling is,
// staat vooraan.
export async function zoekOnderwerpen(key, tekst) {
  const q = String(tekst || '').trim();
  if (!q) return [];
  const vertaald = engelsVoor(q).slice(0, 3);
  const lijsten = await Promise.all([q, ...vertaald].map((w) => searchKeywords(key, w).catch(() => [])));
  const exact = new Set([q.toLowerCase(), ...vertaald]);
  const gezien = new Set();
  return lijsten.flat()
    .filter((k) => !gezien.has(k.id) && gezien.add(k.id))
    .sort((a, b) => Number(exact.has(b.name.toLowerCase())) - Number(exact.has(a.name.toLowerCase())))
    .slice(0, 8);
}

// Streamingdiensten in een regio, op TMDB's eigen volgorde (populairste eerst)
export async function fetchDiensten(key, region = getRegion()) {
  const d = await get('/watch/providers/movie', key, { watch_region: region });
  return (d.results || [])
    .map((p) => ({ id: p.provider_id, naam: p.provider_name, prio: p.display_priorities?.[region] ?? p.display_priority ?? 999 }))
    .sort((a, b) => a.prio - b.prio);
}

// Thema-jacht: haal films op die TMDB-keywords delen met jouw top-thema's.
// with_keywords met | betekent OR (één van de thema's volstaat), met , AND
// (alle thema's samen; veel gerichter).
export async function discoverByKeywords(key, keywordIds, { minVotes = 40, page = 1, alle = false } = {}) {
  if (!keywordIds?.length) return { results: [], totalPages: 0 };
  const d = await get('/discover/movie', key, {
    with_keywords: keywordIds.slice(0, 5).join(alle ? ',' : '|'),
    'vote_count.gte': minVotes,
    sort_by: 'vote_average.desc',
    include_adult: 'false',
    page,
  });
  return {
    results: (d.results || []).map(lightMovie),
    totalPages: Math.min(d.total_pages || 1, 500),
  };
}

// Verrijkt een lijst films met beperkte parallelliteit; roept onProgress({done,total,errors}) aan
// resolve(film): hoe een film gevonden wordt (standaard op titel en jaar)
export async function enrichAll(films, key, onProgress, onResult, shouldStop, resolve = (film) => resolveFilm(film, key)) {
  const total = films.length;
  let done = 0;
  let errors = 0;
  let lastError = null;
  const queue = [...films];
  const worker = async () => {
    while (queue.length) {
      if (shouldStop && shouldStop()) return;
      const film = queue.shift();
      try {
        const meta = await resolve(film);
        onResult(film.key, meta); // meta kan null zijn (niet gevonden)
      } catch (e) {
        if (e.message === 'KEY_INVALID') throw e;
        errors++;
        lastError = e.message || String(e);
      }
      done++;
      onProgress({ done, total, errors });
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  return { done, errors, lastError };
}

// Genre-label in de actieve UI-taal (GENRES draagt en+nl).
export const genreLabel = (g) => (g ? (getLang() === 'nl' ? g.nl : g.en) : '');
export const genreLabelById = (id) => genreLabel(GENRES.find((g) => g.id === id));
// De filmdata bewaart genres zoals TMDB ze noemt (Engels): dat is de sleutel
// waarop gefilterd en gestemd wordt. Op het scherm: in de taal van de tool.
const GENRE_EXTRA = [{ en: 'TV Movie', nl: 'Tv-film' }];
export const genreNaam = (naam) => {
  const s = String(naam || '');
  const g = [...GENRES, ...GENRE_EXTRA].find((x) => x.en === s || x.nl === s);
  return g ? genreLabel(g) : s;
};
