// De kandidatenmotor als pure functies: seeds bepalen, kandidaten wegen en
// scoren, en de meetlat. Los van React, zodat de app en de meetlat precies
// dezelfde berekening gebruiken.
import { filmKey } from './storage.js';
import { maakHerkenner } from './gezien.js';
import { kenmerken, scoorMetModel, modelGeldig, STRAF_GEWICHT } from './kenmerken.js';
import { beoordeelCijfer, signaal, NEUTRAAL_CIJFER } from './opgeblazen.js';
import { getLang } from './i18n.js';
import { themaNamen } from './trefwoorden.js';
import { buildTaste, matchScore, SMAAK_OPTIES } from './taste.js';
import { plekGewicht, rangschikRegisseurs, rangschikMakers, pastInOeuvre, sorteerOpSterkte } from './rows.js';
import { degelijk } from './foryou.js';
import { motorOordelen } from './oordeel.js';
import { alomtegenwoordig, kalibreer } from './bekendheid.js';

export const DETAIL_TTL = 14 * 24 * 3600e3; // streamingaanbod wisselt; twee weken is vers genoeg
// Versie 2: met lijsten, bioscooprelease en reeks (voor opgeblazen cijfers).
// Versie 3: plus het actuele cijfer en aantal stemmen, en bij een verdacht
// cijfer het IMDb-cijfer als tweede mening. Versie 4: plus jaar en taal, om
// het cijfer bij te sturen (lib/bijsturen.js). Oudere details: opnieuw ophalen.
export const DETAIL_VERSIE = 4;
export const detailVers = (d, regio, nu = Date.now()) => !!d && d.regio === regio && (d.v || 1) >= DETAIL_VERSIE && nu - (d.at || 0) < DETAIL_TTL;

// Standaard staan alle onderdelen aan; de meetlat kan ze los uitzetten om te
// zien wat elk onderdeel oplevert.
// watchlist: gewicht van je watchlist als bron; profielFav: taal en bekendheid
// van je smaak uit je hoog beoordelde films (beide gemeten op een echt profiel).
// relatief, hartjes, herkijken, recent: hoe de motor je oordeel leest (lib/oordeel.js);
// lift en kalibratie: de rem op bekende films (lib/bekendheid.js); makers:
// schrijvers, camera, muziek en acteurs achter je favorieten; bijsturen: het
// TMDB-cijfer bijgestuurd voor leeftijd, stemmen, taal en genre, en een
// onzeker cijfer telt pas met IMDb (lib/bijsturen.js, lib/opgeblazen.js).
// Uit: het kale TMDB-cijfer, alleen de signalen wekken twijfel.
export const STANDAARD_OPTIES = {
  kruis: true, anti: true, idf: SMAAK_OPTIES.idf, regisseur: true, regisseurs: 12, watchlist: 0.4, profielFav: SMAAK_OPTIES.profielUitFavorieten,
  relatief: true, hartjes: true, herkijken: true, recent: true, lift: true, kalibratie: true, makers: true, bijsturen: true,
};
// De onderdelen die de meetlat een voor een kan uitzetten (Jaarboek)
export const ONDERDELEN = ['relatief', 'hartjes', 'herkijken', 'recent', 'lift', 'kalibratie', 'makers', 'bijsturen'];

// Al je beoordelingen op één hoop: Letterboxd-ratings van films op je
// watchlist plus je ratings.csv (die laatste wint bij dubbel).
export function alleRatings({ watchlist, ratings = {}, ratedFilms }) {
  const uit = new Map();
  watchlist.forEach((f) => { if (ratings[f.key] != null) uit.set(f.key, { ...f, rating: ratings[f.key] }); });
  ratedFilms.forEach((f) => { if (f.rating != null) uit.set(f.key, f); });
  return [...uit.values()];
}

// Seeds: films die jij 4+ gaf en waarvan we filmdata hebben (5★ duwt harder)
export function bepaalSeeds({ watchlist, ratings, ratedFilms, meta }) {
  return alleRatings({ watchlist, ratings, ratedFilms })
    .filter((f) => f.rating >= 4 && meta[f.key])
    .sort((a, b) => b.rating - a.rating);
}

// Anti-seeds: films die jij 2★ of lager gaf. Wat TMDB daarbij aanraadt,
// schuift omlaag ("Omdat je The Notebook 2★ gaf, liever niet dit").
export function bepaalAntiSeeds({ watchlist, ratings, ratedFilms, meta }) {
  return alleRatings({ watchlist, ratings, ratedFilms })
    .filter((f) => f.rating <= 2 && meta[f.key]?.recs?.length)
    .sort((a, b) => a.rating - b.rating);
}

// Alle kandidaten, gewogen per bron en gescoord op jouw smaak.
//   uitleg(key, vars): vertaalfunctie voor redenen (de meetlat geeft een dummy)
export function scoorKandidaten({
  watchlist, meta, ratedFilms, ratings = {}, seenSet = new Set(), shortlist = [], skipped = [],
  oeuvres = {}, profielCands = [], themeCands = [], dienstCands = [], canonCands = [], prijsLijsten = [], eigenCands = {}, details = {}, regio = 'NL',
  makers = [], makerOeuvres = {},
  taste, seeds, regisseurs, uitleg = (k) => k, opties = STANDAARD_OPTIES, model = null,
}) {
  const geleerd = modelGeldig(model) ? model : null;
  const ownKeys = new Set([...watchlist.map((f) => f.key), ...seenSet, ...ratedFilms.map((f) => f.key)]);
  const ownIds = new Set(Object.values(meta).filter(Boolean).map((m) => m.id));
  // Geziene films apart op TMDB-id: vangt titelverschillen tussen Letterboxd
  // en TMDB. Een film die je al zag mag nooit als aanbeveling terugkomen.
  const seenIds = new Set([...seenSet].map((k) => meta[k]?.id).filter(Boolean));
  // En op titel met speling (leestekens, accenten, festivaljaar)
  const kenIk = maakHerkenner(ownKeys);
  const skippedSet = new Set(skipped.map((s) => (typeof s === 'object' ? s.id : s)));
  const shortIds = new Set(shortlist.map((s) => s.id));

  // Zonder minstens drie favorieten leunen we op de aanbevelingen bij je watchlist
  let gewogenSeeds = seeds;
  const onRatings = gewogenSeeds.length >= 3;
  if (!onRatings) gewogenSeeds = watchlist.filter((f) => meta[f.key]?.recs?.length).map((f) => ({ ...f, rating: 3.5 }));

  const agg = new Map();
  const voegToe = (r, waarde, bron, seedNaam) => {
    if (r.votes != null && r.votes < 20) return; // te weinig stemmen om iets over te zeggen (TMDB-schaal)
    if (ownIds.has(r.id) || seenIds.has(r.id) || shortIds.has(r.id) || skippedSet.has(r.id)) return;
    if (ownKeys.has(filmKey(r.title, r.year)) || kenIk(r)) return;
    const cur = agg.get(r.id) || { ...r, count: 0, waarde: 0, seeds: [], bronnen: [], seedSet: new Set() };
    cur.count++;
    cur.waarde += waarde;
    if (seedNaam) {
      // Voor de kruisbevestiging tellen alleen echte aanbevelingen (kijkgedrag):
      // /similar is te ruis om als bevestiging te gelden (gemeten met de meetlat)
      if (bron === 'aanbevolen') cur.seedSet.add(seedNaam);
      if (cur.seeds.length < 3 && !cur.seeds.includes(seedNaam)) cur.seeds.push(seedNaam);
    }
    if (!cur.bronnen.includes(bron)) cur.bronnen.push(bron);
    // vollediger data wint (similar/discover dragen soms meer velden dan recs)
    if (!cur.genre_ids?.length && r.genre_ids?.length) cur.genre_ids = r.genre_ids;
    agg.set(r.id, cur);
  };

  gewogenSeeds.forEach((seed) => {
    // 4★ = 1, 5★ = 2; recent beoordeeld telt zwaarder (lib/oordeel.js)
    const w = ((seed.rating || 3.5) - 3) * (seed.gewicht ?? 1);
    // /recommendations (kijkgedrag) is de hoofdbron; /similar (metadata) is
    // veel ruiser en weegt daarom half zo zwaar. De plek in TMDB's lijst telt mee.
    const recsS = meta[seed.key]?.recs || [];
    recsS.forEach((r, i) => voegToe(r, (1 + w) * plekGewicht(i, recsS.length), 'aanbevolen', seed.name));
    const sims = opties.sims === false ? [] : (meta[seed.key]?.sims || []);
    sims.forEach((r, i) => voegToe(r, (0.4 + w * 0.4) * plekGewicht(i, sims.length), 'vergelijkbaar', seed.name));
  });
  // Je watchlist als zwakke bron: wat jij wilt zien zegt ook iets over je
  // smaak, en de aanbevelingen bij die films staan al in de cache. Alleen
  // films die je (nog) niet beoordeelde; met een laag gewicht per film, maar
  // een kandidaat die bij veel watchlistfilms opduikt, telt flink op.
  if (onRatings && opties.watchlist) {
    const beoordeeld = new Set(alleRatings({ watchlist, ratings, ratedFilms }).map((f) => f.key));
    watchlist.forEach((f) => {
      if (beoordeeld.has(f.key)) return;
      const recsW = meta[f.key]?.recs || [];
      recsW.forEach((r, i) => voegToe(r, opties.watchlist * plekGewicht(i, recsW.length), 'watchlist', null));
    });
  }
  // Alleen oeuvres van je huidige favoriete regisseurs (de cache kan oude
  // bevatten), en alleen films die een genre delen met wat jij van ze waardeert.
  // Hoe meer films van een regisseur jij hoog gaf, hoe zwaarder zijn oeuvre
  // telt: vier keer 5★ voor Wong Kar-wai zegt meer dan één losse favoriet.
  regisseurs.forEach((reg) => {
    const gewicht = opties.regisseur ? Math.min(4, 0.8 + 0.4 * reg.score) : 1.6;
    oeuvres[reg.naam]?.films?.forEach((r) => {
      if (pastInOeuvre(r, reg.genres)) voegToe(r, gewicht, `oeuvre:${reg.naam}`, null);
    });
  });
  // De andere makers achter je favorieten (schrijver, camera, muziek, de
  // hoofdrollen): lichter dan een regisseur, en ook alleen in het genre van
  // wat jij van ze waardeert
  if (opties.makers !== false) {
    makers.forEach((mk) => {
      const gewicht = Math.min(2.5, 0.5 + 0.3 * mk.score);
      makerOeuvres[mk.id]?.films?.forEach((r) => {
        if (!pastInOeuvre(r, mk.genres)) return;
        voegToe(r, gewicht, `maker:${mk.id}`, null);
        const cur = agg.get(r.id);
        if (cur && !cur.maker) cur.maker = { naam: mk.naam, rol: mk.rol };
      });
    });
  }
  profielCands.forEach((r) => voegToe(r, 0.7, 'profiel', null));
  themeCands.forEach((r) => voegToe(r, 0.85, 'thema', null));
  dienstCands.forEach((r) => voegToe(r, 0.8, 'dienst', null));
  // Klassiekers en prijslijsten: zwak gewicht, ze moeten het van je smaak hebben
  canonCands.forEach((r) => voegToe(r, 0.5, 'canon', null));
  prijsLijsten.forEach((l) => l.films.forEach((r) => voegToe(r, 0.4, `lijst:${l.id}`, null)));
  // Eigen rijen: elke rij is een eigen bron (eigen:<id>), zodat de rij precies
  // weet welke films bij hem horen
  Object.entries(eigenCands).forEach(([id, films]) => (films || []).forEach((r) => voegToe(r, 0.6, `eigen:${id}`, null)));

  // Anti-favorieten: hoe sterk een kandidaat wordt aangeraden bij films die
  // jij laag gaf (1★ telt dubbel zo zwaar als 2★, bovenaan de lijst zwaarder)
  const anti = new Map();
  if (opties.anti) {
    bepaalAntiSeeds({ watchlist, ratings, ratedFilms, meta }).forEach((a) => {
      const zwaarte = (3 - a.rating) * (a.gewicht ?? 1);
      const recsA = meta[a.key].recs;
      recsA.forEach((r, i) => {
        const cur = anti.get(r.id) || { score: 0, namen: [] };
        cur.score += zwaarte * plekGewicht(i, recsA.length);
        if (cur.namen.length < 2 && !cur.namen.includes(a.name)) cur.namen.push(a.name);
        anti.set(r.id, cur);
      });
    });
  }

  // Wat je met een reden afwees: "te mainstream" zet een grens op bekendheid
  // (70% van de minst bekende film die je zo afwees), "de regisseur" zet die
  // regisseur flink lager.
  const metReden = (reden) => skipped.filter((s) => typeof s === 'object' && s.reden === reden);
  const mainstreamStemmen = metReden('mainstream').map((s) => s.votes).filter((v) => v > 0);
  const mainstreamGrens = mainstreamStemmen.length ? Math.min(...mainstreamStemmen) * 0.7 : null;
  const afgewezenRegisseurs = new Set(metReden('regisseur').map((s) => s.director).filter(Boolean));

  const topThemaNamen = new Map((taste.topThemes || []).map((t) => [t.id, t.name]));
  // Een kandidaat die bij bijna al je films opduikt (de bekende titels), zegt
  // weinig over jou: hij telt minder zwaar mee (lib/bekendheid.js)
  const alom = opties.lift === false ? () => 1 : alomtegenwoordig(meta);
  // Met details: echte looptijd, genres, trefwoorden (thema-match), aanbod,
  // en wat nodig is om een opgeblazen cijfer te herkennen
  const samengevoegd = [...agg.values()].map(({ seedSet, ...kaal }) => {
    const d = detailVers(details[kaal.id], regio) ? details[kaal.id] : null;
    const r = d ? {
      ...kaal,
      runtime: d.runtime, keywords: d.keywords, flat: d.flat, jwLink: d.jwLink, imdbId: d.imdbId, director: d.director,
      genres: d.genres?.length ? d.genres : kaal.genres,
      lijsten: d.lijsten, bios: d.bios, collectie: d.collectie,
      // het actuele cijfer uit de details, en IMDb als tweede mening
      vote: d.vote || kaal.vote, votes: d.votes || kaal.votes, imdb: d.imdb, mc: d.mc,
    } : kaal;
    return { r, seedSet };
  });
  // Een reeks gaat samen: zette IMDb één deel recht, of heeft één deel een
  // signaal dat IMDb niet bevestigde, dan zijn de andere delen ook verdacht
  // (Gabriel's Inferno II draaide in één land in de bioscoop). En wees je
  // één deel af, dan verdwijnen de andere delen ook.
  const bijsturen = opties.bijsturen !== false;
  const verdacht = (r) => {
    const o = beoordeelCijfer(r, { bijsturen });
    return o.opgeblazen === 'oneens' || (!!signaal(r) && !o.bevestigd);
  };
  const verdachteReeksen = new Set(samengevoegd.filter(({ r }) => r.collectie && verdacht(r)).map(({ r }) => r.collectie));
  const afgewezenReeksen = new Set(skipped.filter((s) => typeof s === 'object' && s.collectie && s.reden !== 'gezien').map((s) => s.collectie));
  const recs = samengevoegd.filter(({ r }) => !(r.collectie && afgewezenReeksen.has(r.collectie))).map(({ r: r0, seedSet }) => {
    const oordeel = beoordeelCijfer(r0, { reeksVerdacht: !!(r0.collectie && verdachteReeksen.has(r0.collectie)), bijsturen });
    const { opgeblazen } = oordeel;
    // Voor jou rekent met het bijgestuurde cijfer (met een tweede mening: het
    // gemiddelde met IMDb en Metacritic, of zonder TMDB als IMDb het
    // rechtzette). tmdbVote is het kale TMDB-cijfer, voor de tegel. Een
    // onzeker cijfer dat niemand kon toetsen: de film blijft, maar het cijfer
    // geeft geen voorsprong.
    const r = r0.vote && oordeel.cijfer != null
      ? { ...r0, vote: oordeel.cijfer, tmdbVote: r0.vote, ...(opgeblazen ? { opgeblazen } : {}), ...(oordeel.ongetoetst ? { onbetrouwbaar: true } : {}) }
      : r0;
    // Kruisbevestiging: het aantal onafhankelijke routes naar deze film
    // (elke favoriet telt apart, plus oeuvre, profiel, thema en dienst).
    // Eén lijst is ruis; de overlap tussen lijsten is signaal.
    const routes = seedSet.size + r.bronnen.filter((b) => b.startsWith('oeuvre:') || b.startsWith('maker:') || b === 'profiel' || b === 'thema' || b === 'dienst').length;
    let waarde = r.waarde * alom(r.id);
    if (opties.kruis && routes > 1) waarde *= 1 + 0.3 * (routes - 1);
    const a = anti.get(r.id);
    if (a) waarde /= 1 + a.score;
    // Een onbetrouwbaar cijfer telt neutraal: geen voorsprong door fans of bots
    const m = matchScore(r.onbetrouwbaar ? { ...r, vote: NEUTRAAL_CIJFER } : r, taste);
    let redenen = m.redenen;
    if (r.onbetrouwbaar) redenen = [...redenen, uitleg('verken.onzekerUitleg')];
    else if (opgeblazen) redenen = [...redenen, uitleg('verken.opgeblazenImdb', { cijfer: getLang() === 'nl' ? String(r.vote).replace('.', ',') : String(r.vote) })];
    // Via de thema-jacht gevonden en de score gaf zelf geen thema-reden
    // (light-object zonder keywords): leg het alsnog uit.
    const viaThemas = themaNamen(r.viaTheme, 3);
    if (viaThemas.length && !redenen.some((x) => /thema/i.test(x))) {
      redenen = [uitleg('verken.foundOnThemes', { themes: viaThemas.join(', ') }), ...redenen];
    }
    if (a) redenen = [...redenen, uitleg('verken.antiReason', { names: a.namen.join(', ') })];
    let match = m.score;
    let straf = 0;
    if (mainstreamGrens && (r.votes || 0) >= mainstreamGrens) {
      match = Math.max(0, match - 12);
      straf += 0.12;
      redenen = [...redenen, uitleg('verken.redenMainstreamUitleg')];
    }
    const regisseurWeg = (r.director && afgewezenRegisseurs.has(r.director))
      || r.bronnen.some((b) => b.startsWith('oeuvre:') && afgewezenRegisseurs.has(b.slice(7)));
    if (regisseurWeg) {
      waarde *= 0.2;
      match = Math.max(0, match - 25);
      straf += 0.25;
    }
    // Welke van jouw top-thema's deze film aantoonbaar deelt (alleen met details)
    const gedeeldeThemas = r.keywords ? r.keywords.filter((k) => topThemaNamen.has(k.id)).map((k) => topThemaNamen.get(k.id)) : null;
    const uit = { ...r, waarde, routes, bevestigd: routes >= 2, anti: a ? a.namen : null, match, redenen, recept: m.recept, gedeeldeThemas };
    // Kenmerken voor het geleerde model (en de training ervan)
    uit.km = kenmerken(uit, taste);
    if (geleerd) uit.modelScore = scoorMetModel(geleerd, uit.km) - STRAF_GEWICHT * straf * (geleerd.spreiding || 1);
    return uit;
  });

  return {
    recs,
    seededOnRatings: onRatings,
    seedFilms: gewogenSeeds.filter((s) => (s.rating || 0) >= 4.5),
  };
}

// De meetlat: hoe goed kent Voor jou je smaak? We verbergen één 4,5★-film
// tegelijk alsof je hem nooit zag, bouwen de aanbevelingen opnieuw op uit de
// rest, en kijken of hij uit zichzelf in de top `topN` terugkomt. Eén tegelijk,
// want met groepen verdwenen soms alle films van één regisseur tegelijk (en
// daarmee zijn hele oeuvre-route). Bij veel favorieten een gelijkmatige
// steekproef. Alleen met gecachete data: geen netwerk.
export const MEET_MIN = 5;
// Gelijkmatige steekproef van hooguit `max` films uit een lijst
export const steekproef = (lijst, max) => (lijst.length <= max
  ? lijst
  : Array.from({ length: max }, (_, i) => lijst[Math.floor(i * (lijst.length / max))]));

// Eén ronde van de meetlat (en de training): de aanbevelingen opbouwen alsof
// je de films in `weg` nooit zag. Alleen met gecachete data, geen netwerk.
//   likes, diary: je hartjes en je dagboek (lib/oordeel.js); makerOeuvres: de
//   films van de andere makers, per persoon (de cache van Voor jou)
export function bouwRonde({
  watchlist, meta, ratedFilms, ratings = {}, seenSet = new Set(), oeuvres = {}, makerOeuvres = {}, details = {}, regio = 'NL',
  likes = [], diary = [],
}, weg, { opties = STANDAARD_OPTIES, model = null } = {}) {
  const o = { ...STANDAARD_OPTIES, ...opties };
  const metaZonder = weg.size ? Object.fromEntries(Object.entries(meta).filter(([k]) => !weg.has(k))) : meta;
  const wl = watchlist.filter((f) => !weg.has(f.key));
  const rf = ratedFilms.filter((f) => !weg.has(f.key));
  const rt = Object.fromEntries(Object.entries(ratings).filter(([k]) => !weg.has(k)));
  const seen = new Set([...seenSet].filter((k) => !weg.has(k)));
  // Zoals de motor je oordeel leest, zonder de verborgen films
  const oordeel = motorOordelen({
    watchlist: wl, ratedFilms: rf, ratings: rt,
    likes: likes.filter((f) => !weg.has(f.key)), diary: diary.filter((d) => !weg.has(d.key)),
  }, o);
  const taste = buildTaste({ watchlist: wl, ratedFilms: oordeel.ratedFilms, meta: metaZonder, idf: o.idf, profielUitFavorieten: o.profielFav });
  const seeds = bepaalSeeds({ watchlist: wl, ratings: oordeel.ratings, ratedFilms: oordeel.ratedFilms, meta: metaZonder });
  const regisseurs = rangschikRegisseurs(seeds, metaZonder, o.regisseurs || 12, o.regisseurMin ?? 4.5);
  const makers = o.makers ? rangschikMakers(seeds, metaZonder, { regisseurs }) : [];
  const { recs } = scoorKandidaten({
    watchlist: wl, meta: metaZonder, ratedFilms: oordeel.ratedFilms, ratings: oordeel.ratings, seenSet: seen, oeuvres, makers, makerOeuvres, details, regio,
    taste, seeds, regisseurs, opties: o, model,
  });
  const gesorteerd = sorteerOpSterkte(recs.filter(degelijk));
  return { gerangschikt: o.kalibratie ? kalibreer(gesorteerd, taste.bekendheid, { n: 50 }) : gesorteerd, seeds, regisseurs, makers };
}

export function meetlat({
  watchlist, meta, ratedFilms, ratings = {}, seenSet = new Set(), oeuvres = {}, makerOeuvres = {}, details = {}, regio = 'NL',
  likes = [], diary = [],
  opties = STANDAARD_OPTIES, topN = 50, maxProef = 40, model = null,
}) {
  // Welke films verborgen worden, hangt alleen af van je eigen sterren (niet
  // van de opties): zo meet elke variant op precies dezelfde favorieten
  const favorieten = alleRatings({ watchlist, ratings, ratedFilms }).filter((f) => f.rating >= 4.5 && meta[f.key]?.id);
  if (favorieten.length < MEET_MIN) return { genoeg: false, favorieten: favorieten.length };
  const proef = steekproef(favorieten, maxProef);
  const data = { watchlist, meta, ratedFilms, ratings, seenSet, oeuvres, makerOeuvres, details, regio, likes, diary };
  const ronde = (weg) => bouwRonde(data, weg, { opties, model });
  const perFilm = [];
  let poelTotaal = 0;
  for (const film of proef) {
    const { gerangschikt } = ronde(new Set([film.key]));
    poelTotaal += gerangschikt.length;
    const rang = new Map(gerangschikt.map((f, i) => [f.id, i]));
    const id = meta[film.key].id;
    perFilm.push({ name: film.name, year: film.year, votes: meta[film.key].votes ?? null, positie: rang.has(id) ? rang.get(id) + 1 : null });
  }
  const gevonden = perFilm.filter((p) => p.positie != null && p.positie <= topN).length;
  // Bekende favorieten zijn makkelijker terug te vinden (TMDB raadt ze overal
  // aan). Daarom apart: de bekendste helft en de minder bekende helft.
  const stemmenProef = perFilm.map((p) => p.votes).filter((v) => v != null).sort((a, b) => a - b);
  const grens = stemmenProef.length >= 4 ? stemmenProef[Math.floor(stemmenProef.length / 2)] : null;
  const groep = (bekend) => {
    const g = perFilm.filter((p) => p.votes != null && (p.votes >= grens) === bekend);
    return { n: g.length, gevonden: g.filter((p) => p.positie != null && p.positie <= topN).length };
  };
  const perBekendheid = grens == null ? null : { grens, bekend: groep(true), minder: groep(false) };

  // Diagnose: waar zit het, bij het bereik of bij de rangschikking?
  const mediaan = (lijst) => {
    const s = lijst.filter((v) => v != null).sort((a, b) => a - b);
    return s.length ? s[Math.floor(s.length / 2)] : null;
  };
  const alles = alleRatings({ watchlist, ratings, ratedFilms });
  const volledig = ronde(new Set());
  const diagnose = {
    favorietenTotaal: alles.filter((f) => f.rating >= 4.5).length,
    favorietenMetData: favorieten.length,
    seedsTotaal: alles.filter((f) => f.rating >= 4).length,
    seedsMetData: volledig.seeds.length,
    metAanbevelingen: volledig.seeds.filter((s) => meta[s.key]?.recs?.length).length,
    metVergelijkbaar: volledig.seeds.filter((s) => meta[s.key]?.sims?.length).length,
    regisseurs: volledig.regisseurs.length,
    regisseursMetOeuvre: volledig.regisseurs.filter((r) => oeuvres[r.naam]?.films?.length).length,
    mediaanPositie: mediaan(perFilm.map((p) => p.positie)),
    poel: Math.round(poelTotaal / proef.length),
    // Bekendheid: hoeveel TMDB-stemmen de top van Voor jou heeft, tegen je favorieten.
    // Veel hoger = de motor trekt naar populaire films.
    stemmenTop: mediaan(volledig.gerangschikt.slice(0, topN).map((f) => f.votes)),
    stemmenFavorieten: mediaan(favorieten.map((f) => meta[f.key].votes)),
    proef: proef.length,
  };
  return {
    genoeg: true,
    favorieten: favorieten.length,
    gevonden,
    pct: Math.round((100 * gevonden) / perFilm.length),
    perBekendheid,
    inPoel: perFilm.filter((p) => p.positie != null).length,
    topN,
    diagnose,
    perFilm: perFilm.sort((a, b) => (a.positie ?? 1e9) - (b.positie ?? 1e9)),
  };
}

// Wat levert elk onderdeel op? De meetlat met alles aan, en dan telkens één
// onderdeel uit (de rest gelijk). Alleen onderdelen waarvoor je gegevens hebt
// (geen hartjes in je export: dan valt er niets te meten). Tussen de metingen
// krijgt het scherm lucht.
export function heeftGegevens(onderdeel, { likes = [], diary = [], ratedFilms = [], makerOeuvres = {} } = {}) {
  if (onderdeel === 'hartjes') return likes.length > 0;
  if (onderdeel === 'herkijken') {
    const keer = {};
    return diary.some((d) => d.rewatch || (keer[d.key] = (keer[d.key] || 0) + 1) > 1);
  }
  if (onderdeel === 'recent') return diary.length > 0 || ratedFilms.some((f) => f.datum || f.at);
  if (onderdeel === 'makers') return Object.keys(makerOeuvres).length > 0;
  return true;
}

export async function meetOnderdelen(data, {
  opties = STANDAARD_OPTIES, model = null, onVoortgang = () => {}, pauze = () => new Promise((r) => setTimeout(r, 0)),
} = {}) {
  const relevant = ONDERDELEN.filter((k) => opties[k] !== false && heeftGegevens(k, data));
  const totaal = relevant.length + 1;
  onVoortgang(0, totaal, null);
  await pauze();
  const basis = meetlat({ ...data, opties, model });
  if (!basis.genoeg) return { genoeg: false, favorieten: basis.favorieten };
  const onderdelen = [];
  for (let i = 0; i < relevant.length; i++) {
    onVoortgang(i + 1, totaal, relevant[i]);
    await pauze();
    const m = meetlat({ ...data, opties: { ...opties, [relevant[i]]: false }, model });
    // verschil > 0: met dit onderdeel komen er meer favorieten terug
    onderdelen.push({ onderdeel: relevant[i], gevonden: m.gevonden, pct: m.pct, verschil: basis.gevonden - m.gevonden });
  }
  return { genoeg: true, basis, onderdelen };
}
