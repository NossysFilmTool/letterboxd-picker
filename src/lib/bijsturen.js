// Het TMDB-cijfer bijsturen naar wat filmliefhebbers elders geven.
//
// Onderzoek (november 2026): 6408 films met hun TMDB-gegevens naast het
// IMDb-cijfer (200+ stemmen) als meetlat. TMDB blijkt meestal eerlijk (de
// helft scheelt minder dan 0,04, 89% minder dan een punt), maar het wijkt
// voorspelbaar af:
//   - nieuwe films staan te hoog (het eerste jaar 0,6 tot 0,9), na tien jaar
//     niet meer: vroeg stemmen vooral fans;
//   - hoe minder stemmen, hoe hoger;
//   - Spaanstalige films een halve punt (31% anderhalve punt of meer),
//     Koreaanse en Chinese een beetje;
//   - horror en familiefilms te hoog, drama en documentaires te laag;
//   - een 8 of hoger van een jonge film of van weinig stemmen nog wat extra.
// De tabel hieronder (leeftijd maal stemmen) en de toeslagen zijn geschat met
// ridge-regressie en vijfvoudig kruisgevalideerd. Resultaat, op films die de
// formule niet zag:
//   rangorde gelijk aan IMDb        0,80 -> 0,88
//   slechte films (IMDb < 6,5) tussen de 7,3+    6,9% -> 2,2%
//   de beste 10% die echt goed is (IMDb 7,3+)   88% -> 98%
// Geen soort film houdt daarna een vaste scheefheid (oud, nieuw, groot, klein,
// Japans, Frans, horror: allemaal binnen 0,1).
//
// Wat de tabel niet kan: één film die bots of een fanbase opbliezen
// herkennen (Succubus 8,3 wordt 7,3, IMDb 4,7; Colony 8,2 wordt 7,1, IMDb
// 6,5). Daarom is een film met een grote correctie onzeker: zonder IMDb als
// tweede mening krijgt hij geen voorsprong (lib/opgeblazen.js). Die grens
// (0,8) vangt de helft van de opgeblazen cijfers bij 7% van de films.
//
// Alleen TMDB-gegevens die elk zoekresultaat al heeft: cijfer, stemmen, jaar,
// taal, genres. Werkt dus ook in Zoeken zonder extra aanvragen.

const LEEFTIJD = [1, 2, 3, 5, 10, 20]; // grenzen in jaren, daarna 20+
const STEMMEN = [150, 300, 600, 1000, 2000, 4000, 10000]; // daarna 10.000+
// Rijen: leeftijd (0-1, 1-2, 2-3, 3-5, 5-10, 10-20, 20+ jaar)
// Kolommen: stemmen (<150, <300, <600, <1000, <2000, <4000, <10.000, meer)
const TABEL = [
  [0.8, 0.82, 0.62, 0.97, 0.77, 0.7, 0.46, 0.37],
  [0.79, 0.58, 0.63, 0.42, 0.38, 0.32, 0.19, 0.37],
  [0.48, 0.6, 0.44, 0.36, 0.4, 0.36, 0.2, 0.37],
  [0.8, 0.68, 0.52, 0.46, 0.48, 0.38, 0.36, 0.2],
  [0.82, 0.51, 0.56, 0.38, 0.36, 0.36, 0.33, 0.1],
  [0.37, 0.23, 0.12, 0.1, 0.14, 0.1, -0.03, -0.09],
  [0.02, 0.07, 0.05, 0.07, -0.01, 0.01, -0.04, -0.14],
];
export const TOESLAG = {
  spaans: 0.58,
  koreaansChinees: 0.11,
  horror: 0.13,
  drama: -0.17,
  documentaire: -0.5,
  familie: 0.21,
  // per punt boven de 8, voor een jonge film (sterk tot 2 jaar, weg na 10)
  hoogJong: 0.55,
  // per punt boven de 8, bij minder dan 1000 stemmen
  hoogWeinig: 0.49,
};
// Vanaf hier is de correctie zo groot dat het cijfer onzeker is
export const ONZEKER = 0.8;

// TMDB-genre-ids, en de namen zoals de details ze geven (Engels; Nederlands
// voor de zekerheid)
const GENRE = {
  horror: [27, 'Horror'],
  drama: [18, 'Drama'],
  documentaire: [99, 'Documentary', 'Documentaire'],
  familie: [10751, 'Family', 'Familie'],
};
const heeftGenre = (f, soort) => {
  const [id, ...namen] = GENRE[soort];
  return !!(f.genre_ids?.includes(id) || f.genres?.some((g) => namen.includes(g)));
};

const vak = (grenzen, x) => {
  let i = 0;
  while (i < grenzen.length && x >= grenzen[i]) i++;
  return i;
};

// Hoeveel het TMDB-cijfer naar verwachting te hoog staat (negatief: te laag).
// null zonder cijfer of stemmen.
//   f: { vote, votes, year, lang, genre_ids of genres }
//   nu: het huidige moment als jaartal met fractie (voor tests)
export function opblazing(f, nu = huidigJaar()) {
  if (!f?.vote || !f.votes) return null;
  // Alleen het jaar is bekend: reken vanaf het midden ervan. Zonder jaar
  // (zeldzaam, vaak nog niet uit): als een film van vijf jaar oud.
  const leeftijd = f.year ? Math.max(0, nu - (f.year + 0.5)) : 5;
  let o = TABEL[vak(LEEFTIJD, leeftijd)][vak(STEMMEN, f.votes)];
  if (f.lang === 'es') o += TOESLAG.spaans;
  if (f.lang === 'ko' || f.lang === 'zh') o += TOESLAG.koreaansChinees;
  for (const soort of Object.keys(GENRE)) if (heeftGenre(f, soort)) o += TOESLAG[soort];
  const hoog = Math.max(0, f.vote - 8);
  if (hoog) {
    const jong = Math.min(1, Math.max(0, (10 - leeftijd) / 8));
    o += hoog * jong * TOESLAG.hoogJong;
    if (f.votes < 1000) o += hoog * TOESLAG.hoogWeinig;
  }
  return o;
}

// Het bijgestuurde cijfer, op één decimaal (null zonder cijfer)
export function bijgestuurd(f, nu) {
  if (!f?.vote) return null;
  const o = opblazing(f, nu);
  if (o == null) return f.vote;
  return Math.round(Math.min(10, Math.max(1, f.vote - o)) * 10) / 10;
}

// Is de correctie zo groot dat dit cijfer een tweede mening nodig heeft?
export const onzeker = (f, nu) => (opblazing(f, nu) ?? 0) >= ONZEKER;

function huidigJaar() {
  const d = new Date();
  return d.getFullYear() + d.getMonth() / 12;
}
