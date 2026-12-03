// De matchmotor: jouw smaakprofiel uit ratings + watchlist, en een
// uitlegbaar match-percentage voor elke kandidaat-film.
import { GENRES } from './tmdb.js';
import { doelVerdeling } from './bekendheid.js';
import { beoordeelCijfer } from './opgeblazen.js';

const decadeOf = (year) => (year ? Math.floor(year / 10) * 10 : null);

// Profiel: affiniteit per genre en decennium (-1..1, gewogen op jóuw ratings),
// taalvoorkeur en hoe obscuur je smaak is (mediaan stemmenaantal).
// TMDB plakt op bijna elke film een reeks productie-/administratieve trefwoorden
// die niets over het thema zeggen. Die filteren we weg, anders vullen ze elk
// profiel en voelen de thema's 'random'.
const KEYWORD_STOPLIST = new Set([
  'aftercreditsstinger', 'duringcreditsstinger', 'based on novel or book', 'based on novel',
  'woman director', 'independent film', 'based on true story', 'based on comic',
  'based on young adult novel', 'based on play or musical', 'based on short film',
  'based on video game', 'based on comic book', 'sequel', 'prequel', 'remake',
  'live action remake', 'reboot', 'shot on location', 'imax', '3d',
  'anime', 'live action', 'dubbed', 'silent film', 'black and white',
  'cameo', 'post credits scene', 'end credits scene', 'based on tv series',
  // Te algemeen om iets over jouw smaak te zeggen: ze staan op een groot deel
  // van alle films ("Deelt parent child relationship, dreams, jealousy").
  'parent child relationship', 'father son relationship', 'father daughter relationship',
  'mother son relationship', 'mother daughter relationship', 'husband wife relationship',
  'brother brother relationship', 'brother sister relationship', 'sister sister relationship',
  'family', 'family relationships', 'friendship', 'love', 'romance', 'relationship',
  'dream', 'dreams', 'jealousy', 'death', 'dying and death', 'murder', 'violence',
  'sex', 'nudity', 'female nudity', 'male nudity', 'sex scene', 'drugs', 'alcohol',
  'new york city', 'los angeles, california', 'london, england', 'paris, france',
  'small town', 'biography', 'historical figure', 'period drama', 'teenager', 'child',
  'children', 'woman', 'man', 'girl', 'boy',
]);

// Voorkeur per genre of decennium: hoeveel hoger (of lager) je die films
// beoordeelt dan je gemiddelde film. Hoe vaak je iets kijkt, zegt wat je
// kijkt, niet wat je er het best van vindt: wie veel drama kijkt, gaf drama
// anders altijd de hoogste affiniteit, en elk drama dezelfde reden.
//   rijen: [{ sleutels, w }] per beoordeelde film; extra: { sleutel: [verschil] }
//   (feedback, al als verschil met je gemiddelde)
// Per sleutel het gemiddelde verschil, gedempt naar 0 alsof er nog
// VOORKEUR_K films op je gemiddelde bij zaten: twee toevalstreffers maken
// geen voorkeur. Een halve ster boven je gemiddelde is het maximum (1).
const VOORKEUR_K = 4;
const VOORKEUR_VLOER = 0.5;
function voorkeurUit(rijen, extra = {}) {
  if (!rijen.length) return null;
  const gem = rijen.reduce((s, r) => s + r.w, 0) / rijen.length;
  const som = {}; const n = {};
  const tel = (k, v) => { som[k] = (som[k] || 0) + v; n[k] = (n[k] || 0) + 1; };
  rijen.forEach((r) => r.sleutels.forEach((k) => tel(k, r.w - gem)));
  Object.entries(extra).forEach(([k, lijst]) => lijst.forEach((v) => tel(k, v)));
  const ruw = Object.fromEntries(Object.keys(som).map((k) => [k, som[k] / (n[k] + VOORKEUR_K)]));
  const max = Math.max(VOORKEUR_VLOER, ...Object.values(ruw).map(Math.abs));
  return Object.fromEntries(Object.entries(ruw).map(([k, v]) => [k, v / max]));
}
// De voorkeur weegt zwaarder naarmate je meer beoordeelde (tot `max`, bij
// genres 90%, vanaf 30 films); de rest blijft hoe vaak je het kijkt of op je
// watchlist zet. Bij genres tilt meer dan 10% drama, dat in bijna elke lijst
// het vaakst staat, toch weer boven de rest. Met alleen een watchlist is er
// niets te vergelijken en telt alleen dat.
function mengVoorkeur(voorkeur, volume, n, max = 0.9) {
  if (!voorkeur) return volume;
  const a = max * Math.min(1, n / 30);
  const uit = {};
  new Set([...Object.keys(voorkeur), ...Object.keys(volume)]).forEach((k) => {
    uit[k] = Math.max(-1, Math.min(1, a * (voorkeur[k] ?? 0) + (1 - a) * (volume[k] ?? 0)));
  });
  return uit;
}

// Hoe elk smaakprofiel gebouwd wordt, overal in de tool (Vanavond, Programma,
// Jaarboek, de zaal en de gasten van Filmavond): trefwoorden naar zeldzaamheid
// (idf), en taal en bekendheid uit je 4★+-films in plaats van uit alles wat
// je bewaarde. Zo geeft dezelfde film overal dezelfde match.
export const SMAAK_OPTIES = { idf: true, profielUitFavorieten: true };

// Bij het tijdperk telt hoe vaak je een decennium kijkt voor de helft mee
// (bij genres 10%). Gemeten op een echt profiel (558 beoordelingen, 83% van
// de favorieten uit 2010 of later): met alleen de voorkeur bleef een
// decennium dat je nooit kijkt neutraal, en stonden er klassiekers uit de
// jaren '40 en '50 boven films uit de tijd die je wel kijkt.
const TIJDPERK_VOORKEUR = 0.5;

function huidigJaar() {
  const d = new Date();
  return d.getFullYear() + d.getMonth() / 12;
}

// Jouw eigen scheefheid naar leeftijd. De bijsturing (lib/bijsturen.js) haalt
// het TMDB-cijfer van nieuwe films omlaag, omdat filmliefhebbers elders (IMDb)
// ze lager geven. Of dat ook voor jóu geldt, staat in je sterren. Per
// leeftijdsgroep: hoeveel je sterren (op tien) boven wat het cijfer van de
// tool voorspelt liggen. Voorspeld met een rechte lijn door al je films,
// want je sterren lopen minder ver uiteen dan de cijfers: een klassieker met
// een 8,4 geef je bijna altijd minder dan 8,4, hoe oud hij ook is. Zonder die
// lijn leek dat een afkeer van oude films en werd de top 50 voor 90% nieuw.
// Gedempt naar 0 bij weinig films (alsof er LEEFTIJD_K films zonder verschil
// bij zaten) en begrensd.
// De match telt het op bij het cijfer; wat je ziet blijft het cijfer zelf.
// Gemeten op een echt profiel (558 beoordelingen): films van 2 tot 10 jaar
// oud kregen 0,4 meer dan TMDB, films van 20+ jaar 0,1 minder, terwijl de
// bijsturing nieuwe films juist 0,5 omlaag haalde. De sterren liepen beter
// gelijk met het kale cijfer (0,47) dan met het bijgestuurde (0,44). Na de
// lijn: +0,2 voor films van 2 tot 10 jaar, -0,4 voor 20+. Samen met het
// tijdperk en de taal (matchScore) kwamen 28 in plaats van 21 van de 96
// verborgen favorieten terug in de top 50 (de meetlat).
export const LEEFTIJD_GRENZEN = [2, 5, 10, 20]; // jaren; daarna 20+
const LEEFTIJD_K = 15;
const LEEFTIJD_MAX = 0.8;
const LEEFTIJD_MIN_FILMS = 20;
export const leeftijdGroep = (year, nu) => {
  const l = nu - (year + 0.5);
  let i = 0;
  while (i < LEEFTIJD_GRENZEN.length && l >= LEEFTIJD_GRENZEN[i]) i++;
  return i;
};
//   ratedFilms: [{ key, year, rating, ster? }]; meta: filmdata per key
// Geeft { nu, per: [verschuiving per groep] }, of null met te weinig films.
export function leeftijdScheefheid(ratedFilms, meta, nu = huidigJaar()) {
  const rijen = [];
  ratedFilms.forEach((f) => {
    const m = meta[f.key];
    const year = m?.year ?? f.year;
    if (!m?.vote || !m.votes || !year) return;
    const { cijfer } = beoordeelCijfer({ ...m, year });
    if (cijfer == null) return;
    rijen.push({ groep: leeftijdGroep(year, nu), x: cijfer, y: 2 * (f.ster ?? f.rating) });
  });
  if (rijen.length < LEEFTIJD_MIN_FILMS) return null;
  const mx = rijen.reduce((s, r) => s + r.x, 0) / rijen.length;
  const my = rijen.reduce((s, r) => s + r.y, 0) / rijen.length;
  let sxy = 0; let sxx = 0;
  rijen.forEach((r) => { sxy += (r.x - mx) * (r.y - my); sxx += (r.x - mx) ** 2; });
  const helling = sxx > 0 ? sxy / sxx : 0;
  const som = new Array(LEEFTIJD_GRENZEN.length + 1).fill(0);
  const n = [...som];
  rijen.forEach((r) => { som[r.groep] += r.y - (my + helling * (r.x - mx)); n[r.groep] += 1; });
  const per = som.map((s, i) => Math.round(100 * Math.max(-LEEFTIJD_MAX, Math.min(LEEFTIJD_MAX, s / (n[i] + LEEFTIJD_K)))) / 100);
  return { nu, per };
}

export function buildTaste({ watchlist, ratedFilms, meta, shortlist = [], skipped = [], idf = false, profielUitFavorieten = false, nu = huidigJaar() }) {
  const gRaw = {}; const dRaw = {}; const kRaw = {}; const kName = {}; const kFilms = {};
  const add = (obj, k, v) => { obj[k] = (obj[k] || 0) + v; };
  // Zeldzaamheid (idf): een trefwoord dat op een groot deel van je hele
  // bibliotheek staat, zegt weinig over jóuw smaak en weegt als thema tot de
  // helft minder. Pas zinvol met een bibliotheek van enige omvang.
  let idfFactor = () => 1;
  if (idf) {
    const df = {}; let n = 0;
    Object.values(meta).forEach((m) => {
      if (!m?.keywords?.length) return;
      n++;
      m.keywords.forEach((k) => { df[k.id] = (df[k.id] || 0) + 1; });
    });
    if (n >= 20) {
      const hoogste = Math.log((n + 1) / 2); // een trefwoord op één film
      idfFactor = (id) => 0.5 + 0.5 * Math.min(1, Math.log((n + 1) / ((df[id] || 0) + 1)) / hoogste);
    }
  }
  // Thema's tellen we ALLEEN uit films die je echt beoordeeld hebt (bewezen smaak),
  // niet uit je watchlist (dat is 'wil ik zien'). En we houden bij op hoeveel films
  // een thema voorkomt, zodat een toevallig trefwoord uit één film niet domineert.
  const addKw = (list, w, filmKey) => (list || []).forEach((kw) => {
    if (!kw?.name || KEYWORD_STOPLIST.has(kw.name.toLowerCase())) return;
    add(kRaw, kw.id, w * idfFactor(kw.id)); kName[kw.id] = kw.name;
    (kFilms[kw.id] = kFilms[kw.id] || new Set()).add(filmKey);
  });
  const idNaam = Object.fromEntries(GENRES.map((g) => [g.id, g.en]));
  let signaal = 0;
  // Voor de voorkeur (hieronder): per beoordeelde film zijn genres of
  // decennium en hoe hoog je hem gaf, plus de feedback per genre
  const gRijen = []; const dRijen = []; const gFeedback = {};
  const feedback = (naam, v) => { (gFeedback[naam] = gFeedback[naam] || []).push(v); };

  watchlist.forEach((f) => {
    meta[f.key]?.genres?.forEach((g) => add(gRaw, g, 0.35));
    const d = decadeOf(f.year); if (d) add(dRaw, d, 0.35);
  });
  ratedFilms.forEach((f) => {
    // 5★ = +2, 3★ = 0, 1★ = -2; `gewicht`: recent telt zwaarder (lib/oordeel.js)
    const w = (f.rating - 3) * (f.gewicht ?? 1);
    // hoeveel je zelf uitsprak (je eigen sterren, niet de omgerekende)
    signaal += Math.abs((f.ster ?? f.rating) - 3);
    const genres = meta[f.key]?.genres;
    genres?.forEach((g) => add(gRaw, g, w));
    if (genres?.length) gRijen.push({ sleutels: genres, w });
    // alleen films die je positief waardeerde vormen je thema's (w > 0)
    if (w > 0) addKw(meta[f.key]?.keywords, w, f.key);
    const d = decadeOf(f.year);
    if (d) { add(dRaw, d, w); dRijen.push({ sleutels: [d], w }); }
  });
  // Feedback-lus: shortlist/'niet voor mij' stuurt genres licht bij (thema's laten
  // we hier ongemoeid — die light-objecten dragen toch geen keywords).
  shortlist.forEach((s) => {
    (s.genre_ids || []).forEach((id) => { if (idNaam[id]) { add(gRaw, idNaam[id], 0.5); feedback(idNaam[id], 0.5); } });
  });
  // De reden bij 'niet voor mij' bepaalt hoe hard het genre zakt: "niet mijn
  // genre" drie keer zo hard, "te mainstream" of "de regisseur" nauwelijks
  // (dan lag het niet aan het genre).
  const skipGewicht = { genre: -1.5, mainstream: -0.15, regisseur: -0.15 };
  skipped.forEach((s) => {
    if (typeof s !== 'object') return;
    const w = skipGewicht[s.reden] ?? -0.5;
    (s.genre_ids || []).forEach((id) => { if (idNaam[id]) { add(gRaw, idNaam[id], w); feedback(idNaam[id], w); } });
  });

  const normalize = (raw) => {
    const max = Math.max(...Object.values(raw).map(Math.abs), 1);
    const out = {};
    Object.entries(raw).forEach(([k, v]) => { out[k] = v / max; });
    return out;
  };

  // Taal en bekendheid: uit de films die je hoog gaf als dat er genoeg zijn
  // (bewezen smaak), anders uit alles. Een grote watchlist vol wensen trok
  // het profiel anders richting obscuur, terwijl je favorieten bekender zijn.
  // Alleen films: een tv-serie heeft geen filmdata
  const alleMetas = Object.values(meta).filter((m) => m?.id);
  const hoogMetas = ratedFilms.filter((f) => f.rating >= 4).map((f) => meta[f.key]).filter((m) => m?.id);
  const metas = profielUitFavorieten && hoogMetas.length >= 20 ? hoogMetas : alleMetas;
  const nonEn = metas.filter((m) => m.country && !['US', 'GB'].includes(m.country)).length;
  const votesSorted = metas.map((m) => m.votes).filter(Boolean).sort((a, b) => a - b);

  // Alleen thema's die op MINSTENS 2 van je gewaardeerde films voorkomen tellen mee.
  // Zo verdwijnen toevallige eenmalige trefwoorden en houd je herkenbare patronen.
  const MIN_FILMS = 2;
  const kFiltered = {};
  Object.entries(kRaw).forEach(([id, v]) => {
    if ((kFilms[id]?.size || 0) >= MIN_FILMS) kFiltered[id] = v;
  });
  const themes = normalize(kFiltered);
  const topThemes = Object.entries(themes)
    .filter(([, v]) => v > 0.3)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([id, v]) => ({ id: +id, name: kName[id], score: v, films: kFilms[id]?.size || 0 }));

  const genres = normalize(gRaw);
  const decades = normalize(dRaw);
  return {
    // Wat je veel kijkt en hoog geeft (het Jaarboek, de rijen naar genre)
    genres,
    decades,
    // Waar je meer van houdt dan van je gemiddelde film (het matchpercentage
    // en de redenen op de kaart)
    genreVoorkeur: mengVoorkeur(voorkeurUit(gRijen, gFeedback), genres, gRijen.length),
    decadeVoorkeur: mengVoorkeur(voorkeurUit(dRijen), decades, dRijen.length, TIJDPERK_VOORKEUR),
    themes,
    themeName: kName,
    topThemes,
    nietEngels: metas.length >= 10 ? nonEn / metas.length : 0.2,
    medianVotes: votesSorted[Math.floor(votesSorted.length / 2)] || 20000,
    // De mix van bekend en onbekend onder je 4★+-films (lib/bekendheid.js)
    bekendheid: doelVerdeling(hoogMetas.map((m) => m.votes)),
    // Hoe jij nieuwe en oude films geeft tegen het cijfer van de tool
    leeftijd: leeftijdScheefheid(ratedFilms, meta, nu),
    sterk: signaal >= 20, // genoeg ratings om het profiel serieus te nemen
  };
}

const idToEn = Object.fromEntries(GENRES.map((g) => [g.id, g.en]));
import { t as tt, getLang } from './i18n.js';
import { genreLabel } from './tmdb.js';
import { themaNamen } from './trefwoorden.js';
const lblFromEn = (gn) => { const g = GENRES.find((x) => x.en === gn); return g ? genreLabel(g) : gn; };

// Thema-nadruk is instelbaar (net als de weging van de app-score). 0 = thema's tellen niet
// mee (klassiek gedrag), 1 = standaard, tot 2 = sterk themagedreven. De weging
// wordt in matchScore verrekend zodat de componenten samen altijd 1 zijn.
export const DEFAULT_THEME_EMPHASIS = 1;
let THEME_EMPHASIS = DEFAULT_THEME_EMPHASIS;
export const setThemeEmphasis = (v) => { THEME_EMPHASIS = (v == null || isNaN(v)) ? DEFAULT_THEME_EMPHASIS : Math.max(0, Math.min(2, v)); };
export const getThemeEmphasis = () => THEME_EMPHASIS;

// Kandidaat: { vote, votes, year, lang?, genres? (namen) of genre_ids? (TMDB-ids), keywords? }
// Geeft { score: 0-100, redenen: [string] } — transparant, geen black box.
export function matchScore(cand, taste) {
  const genreNames = cand.genres?.length
    ? cand.genres
    : (cand.genre_ids || []).map((id) => idToEn[id]).filter(Boolean);

  // 1. Kwaliteit (40%): Bayesiaans gedempt — een 10 met 5 stemmen is geen 10.
  // Het cijfer wordt naar de prior (6,2) getrokken naarmate er minder stemmen
  // zijn (zelfde principe als IMDb's Top 250-formule).
  const n = cand.votes ?? 60; // onbekend aantal: voorzichtig lage aanname
  // C geijkt op TMDB-schaal (veel lagere aantallen dan IMDb): bij ~120 stemmen
  // weegt het eigen cijfer half mee, bij 3k (Nomadland) vrijwel volledig.
  const PRIOR = 6.2; const C = 120;
  const adj = cand.vote ? (cand.vote * n + PRIOR * C) / (n + C) : PRIOR;
  // plus jouw eigen scheefheid naar leeftijd (leeftijdScheefheid); niet bij
  // een neutraal cijfer dat voor een onzeker cijfer in de plaats kwam
  const eigen = cand.vote && cand.year && taste.leeftijd && !cand.onbetrouwbaar
    ? taste.leeftijd.per[leeftijdGroep(cand.year, taste.leeftijd.nu)] ?? 0
    : 0;
  const adjEigen = eigen ? ((cand.vote + eigen) * n + PRIOR * C) / (n + C) : adj;
  const q = Math.min(Math.max((adjEigen - 5) / 3.5, 0), 1);

  // 2. Genre-affiniteit: gemiddelde voorkeur voor de genres (buildTaste);
  // een met de hand gemaakt profiel zonder voorkeur gebruikt de affiniteit
  const gKaart = taste.genreVoorkeur || taste.genres || {};
  const dKaart = taste.decadeVoorkeur || taste.decades || {};
  const affs = genreNames.map((g) => gKaart[g] ?? 0);
  const gAff = affs.length ? affs.reduce((a, b) => a + b, 0) / affs.length : 0;
  const g = gAff * 0.5 + 0.5;

  // 2b. Thema-affiniteit: gemiddelde affiniteit van de TMDB-keywords van de film
  const themeAffs = (cand.keywords || []).map((kw) => taste.themes?.[kw.id] ?? 0).filter((v) => v !== 0);
  const tAff = themeAffs.length ? themeAffs.reduce((a, b) => a + b, 0) / themeAffs.length : 0;
  const th = tAff * 0.5 + 0.5;

  // 3. Tijdperk
  const d = cand.year ? ((dKaart[decadeOf(cand.year)] ?? 0) * 0.5 + 0.5) : 0.5;

  // 4. Taal: naar jouw aandeel niet-Engels. Kijk je beide flink (tot 50/50),
  // dan scoren beide vol; pas wat je zelden kiest, zakt. Vroeger kreeg
  // niet-Engels pas vanaf tweederde niet-Engels kijken geen aftrek: bij een
  // profiel met 40% niet-Engelse favorieten kostte elke niet-Engelse film
  // zo'n drie punten.
  const t = cand.lang
    ? Math.min(1, 2 * (cand.lang !== 'en' ? taste.nietEngels : 1 - taste.nietEngels))
    : 0.6;

  // 5. Obscuriteit: hoe dichter bij jouw gebruikelijke bekendheidsniveau
  let o = 0.5;
  if (cand.votes && taste.medianVotes) {
    const afstand = Math.abs(Math.log10(cand.votes) - Math.log10(taste.medianVotes));
    o = Math.max(0, 1 - afstand / 2.5);
  }

  // Weging: thema's zijn instelbaar (emphasis). Bij emphasis 1 is thema 20%.
  // De thema-weging schaalt met emphasis; als er geen keywords/thema-signaal is,
  // vervalt thema naar 0 en herverdelen we over de rest (geen straf voor films
  // zonder tags). De overige gewichten schalen mee zodat de som altijd 1 is.
  const emphasis = getThemeEmphasis();
  const heeftThema = themeAffs.length > 0 && (taste.topThemes?.length || 0) > 0;
  const wTheme = heeftThema ? 0.20 * emphasis : 0;
  const base = { q: 0.35, g: 0.20, d: 0.12, t: 0.08, o: 0.05 };
  const baseSum = base.q + base.g + base.d + base.t + base.o; // 0.80
  const rest = 1 - wTheme;
  const k = rest / baseSum;
  const score = Math.round(100 * (
    base.q * k * q + wTheme * th + base.g * k * g + base.d * k * d + base.t * k * t + base.o * k * o
  ));

  const redenen = [];
  const topGenres = genreNames.filter((gn) => (gKaart[gn] ?? 0) > 0.35).map(lblFromEn);
  if (topGenres.length) redenen.push(tt('taste.matchGenres', { genres: topGenres.slice(0, 2).join(' & ') }));
  // Thema's die deze film deelt met jouw smaakprofiel
  if (heeftThema) {
    const raakThemas = themaNamen((cand.keywords || [])
      .filter((kw) => (taste.themes?.[kw.id] ?? 0) > 0.3)
      .map((kw) => kw.name), 2);
    if (raakThemas.length) redenen.push(tt('taste.aboutThemes', { themes: raakThemas.join(tt('taste.and')) }));
  }
  const negGenres = genreNames.filter((gn) => (gKaart[gn] ?? 0) < -0.35).map(lblFromEn);
  if (negGenres.length) redenen.push(tt('taste.negGenre', { genre: negGenres[0] }));
  if (cand.year && (dKaart[decadeOf(cand.year)] ?? 0) > 0.35) redenen.push(tt('taste.yourEra', { era: String(decadeOf(cand.year)).slice(2) }));
  if (cand.lang && cand.lang !== 'en' && taste.nietEngels >= 0.35) redenen.push(tt('taste.nonEnglish'));
  // Gerekend met het bijgestuurde cijfer (vote), in de tekst het getal dat je
  // ziet: het TMDB-cijfer zelf (tmdbVote), of dat van IMDb als het rechtgezet is
  const toon = cand.opgeblazen ? cand.vote : (cand.tmdbVote ?? cand.vote);
  if (cand.vote && adj >= 7.3) redenen.push(tt('taste.strongRated', { score: getLang() === 'nl' ? String(toon).replace('.', ',') : String(toon), n: n >= 1000 ? `${Math.round(n / 1000)}k` : n }));
  // Zonder cijfer valt er niets met een korrel zout te nemen
  if (cand.vote && cand.votes != null && cand.votes > 0 && cand.votes < 40) redenen.push(tt('taste.barelyRated', { count: cand.votes }));
  if (cand.votes && cand.votes < 3000 && taste.medianVotes < 8000) redenen.push(tt('taste.obscure'));

  // Het transparante recept: per component de genormaliseerde waarde (0..1),
  // het effectieve gewicht en de bijdrage in punten. De som van de punten is
  // (op afronding na) de score — geen black box.
  const recept = [
    { id: 'quality', v: q, w: base.q * k, pts: Math.round(100 * base.q * k * q) },
    ...(wTheme > 0 ? [{ id: 'theme', v: th, w: wTheme, pts: Math.round(100 * wTheme * th) }] : []),
    { id: 'genre', v: g, w: base.g * k, pts: Math.round(100 * base.g * k * g) },
    { id: 'era', v: d, w: base.d * k, pts: Math.round(100 * base.d * k * d) },
    { id: 'lang', v: t, w: base.t * k, pts: Math.round(100 * base.t * k * t) },
    { id: 'obscurity', v: o, w: base.o * k, pts: Math.round(100 * base.o * k * o) },
  ];

  return { score: Math.min(score, 99), redenen, recept };
}
