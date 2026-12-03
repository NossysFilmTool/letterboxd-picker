// Zoeken, los van het scherm: wat de tool met de films van TMDB doet.
//   maakBeoordelaar: per film de cijfers, de match en of je hem kent; één
//                    keer per film, niet bij elke toetsaanslag opnieuw
//   zeef:            de eigen filters van de tool (al gezien, minimumscore,
//                    je lijsten, en bij een titelzoektocht de criteria)
//   sorteer:         de volgorde, en in een filmografie de kleine titels
//   vulAan:          meer TMDB-pagina's ophalen als de zeef er veel weghaalt
// Losse functies, zodat ze zonder de hele app te testen zijn
// (components: tabs/Zoekmachine.jsx).
import { matchScore } from './taste.js';
import { aantalBronnen } from './pick.js';
import { beoordeelCijfer, NEUTRAAL_CIJFER } from './opgeblazen.js';
import { filmKey } from './storage.js';

// Beste score: niet het kale TMDB-gemiddelde, maar de ShutterScore met TMDB
// bijgestuurd (lib/bijsturen.js). Beste match: TMDB levert de sterke films
// (zoals bij beste score), de tool zet ze op jouw matchpercentage.
export const OP_SCORE = 'vote_average.desc';
export const OP_MATCH = 'match';

// In een filmografie: kortfilms, making-ofs en wat bijna niemand zag
export const isKlein = (f) => !!f.zelf || (f.votes ?? 0) < 25;

// Per film één keer: de ShutterScore met TMDB bijgestuurd (lib/opgeblazen.js;
// onzeker is een cijfer dat zonder IMDb nog niet te vertrouwen is), de match
// zoals Voor jou hem rekent, en of je hem zag of op een lijst hebt.
//   extVan(id):           IMDb/Metacritic die de tool al kent, of null
//   isGezien(film, key):  gezien of beoordeeld (key: filmKey van de film)
//   isBekend(film, key):  op je watchlist of in je collectie
//   ratings:              { filmKey: sterren }
// De uitkomst wordt per filmobject onthouden; een nieuwe beoordelaar (andere
// smaak, nieuwe scores) begint opnieuw.
export function maakBeoordelaar({ taste, extVan = () => null, isGezien = () => false, isBekend = () => false, ratings = {} } = {}) {
  const onthouden = new WeakMap();
  return (r) => {
    const al = onthouden.get(r);
    if (al) return al;
    const ext = extVan(r.id);
    const metExt = ext ? { ...r, ext } : r;
    const oordeel = beoordeelCijfer(metExt);
    const cijfer = oordeel.cijfer;
    const key = filmKey(r.title, r.year);
    const gezien = !!isGezien(r, key);
    const bekend = gezien || !!isBekend(r, key);
    // de match rekent zoals Voor jou: bijgestuurd, een onzeker cijfer neutraal
    const match = matchScore({ ...r, vote: oordeel.ongetoetst ? NEUTRAAL_CIJFER : (cijfer ?? r.vote), tmdbVote: r.vote, opgeblazen: oordeel.opgeblazen, onbetrouwbaar: oordeel.ongetoetst }, taste);
    const uit = {
      ...metExt, ...match, appScore: cijfer, onzeker: oordeel.ongetoetst, bronnen: aantalBronnen(metExt),
      bekend, gezien, jouwScore: gezien ? ratings[key] ?? null : null,
    };
    onthouden.set(r, uit);
    return uit;
  };
}

// Of er criteria zijn die bij een titelzoektocht als zeef dienen (TMDB kan
// tekst en filters niet combineren)
export const heeftCriteria = ({ genres = [], excl = [], jaarVan = '', jaarTot = '', lang = 'alle', minVotes = '', maxVotes = '' } = {}) => !!(
  genres.length || excl.length || jaarVan !== '' || jaarTot !== '' || lang !== 'alle' || minVotes !== '' || maxVotes !== ''
);

function pastBijCriteria(r, { genres = [], excl = [], jaarVan = '', jaarTot = '', lang = 'alle', minVotes = '', maxVotes = '' }) {
  if (genres.length && !genres.some((g) => (r.genre_ids || []).includes(g))) return false;
  if (excl.length && excl.some((g) => (r.genre_ids || []).includes(g))) return false;
  if (jaarVan !== '' && (!r.year || r.year < +jaarVan)) return false;
  if (jaarTot !== '' && (!r.year || r.year > +jaarTot)) return false;
  if (lang === 'niet-en' && r.lang === 'en') return false;
  if (lang !== 'alle' && lang !== 'niet-en' && r.lang !== lang) return false;
  if (minVotes !== '' && (r.votes == null || r.votes < +minVotes)) return false;
  if (maxVotes !== '' && (r.votes == null || r.votes > +maxVotes)) return false;
  return true;
}

// De eigen zeef over beoordeelde films. Geeft ook hoeveel "Verberg al
// gezien" en de minimumscore weglieten, voor de regel boven de lijst.
//   filters: { verbergGezien, tekstZoek, filmografie, minScore, hideKnown,
//              en de criteria van heeftCriteria }
export function zeef(films, filters = {}) {
  const { verbergGezien = false, tekstZoek = false, filmografie = false, minScore = 0, hideKnown = false } = filters;
  let lijst = films;
  let verborgenGezien = 0;
  let onderScore = 0;
  if (verbergGezien) {
    const voor = lijst.length;
    lijst = lijst.filter((r) => !r.gezien);
    verborgenGezien = voor - lijst.length;
  }
  if (tekstZoek) lijst = lijst.filter((r) => pastBijCriteria(r, filters));
  // Een minimumscore geldt voor de ShutterScore (TMDB bijgestuurd), niet voor
  // het kale TMDB-cijfer; een filmografie toont alles van de maker
  if (minScore && !filmografie) {
    const voor = lijst.length;
    lijst = lijst.filter((r) => (r.appScore ?? 0) >= minScore);
    onderScore = voor - lijst.length;
  }
  // je lijsten (watchlist, collectie); wat je al zag regelt "Verberg al gezien"
  if (hideKnown) lijst = lijst.filter((r) => !r.bekend || r.gezien);
  return { lijst, verborgenGezien, onderScore };
}

const MAKER_VOLGORDE = {
  bekend: (a, b) => (b.votes || 0) - (a.votes || 0),
  nieuw: (a, b) => (b.year || 0) - (a.year || 0),
  oud: (a, b) => (a.year || 9999) - (b.year || 9999),
  match: (a, b) => (b.score || 0) - (a.score || 0),
};

// De volgorde. Een filmografie: standaard de bekendste eerst, kortfilms,
// making-ofs en wat bijna niemand zag ingeklapt (tenzij er niets anders is).
// Op score krijgt een onzeker cijfer zonder IMDb geen voorsprong (zoals in
// Voor jou): achter de zekere; laad je de scores, dan schuift hij op.
export function sorteer(lijst, { filmografie = false, makerSort = 'bekend', toonKlein = false, sortBy = '', tekstZoek = false } = {}) {
  if (filmografie) {
    let uit = [...lijst].sort(MAKER_VOLGORDE[makerSort] || MAKER_VOLGORDE.bekend);
    let kleinAantal = uit.filter(isKlein).length;
    if (!toonKlein && kleinAantal < uit.length) uit = uit.filter((f) => !isKlein(f));
    else if (kleinAantal >= uit.length) kleinAantal = 0;
    return { lijst: uit, kleinAantal };
  }
  if (sortBy === OP_SCORE) {
    const sleutel = (r) => (r.appScore == null ? -1 : r.onzeker ? NEUTRAAL_CIJFER : r.appScore);
    return { lijst: [...lijst].sort((a, b) => sleutel(b) - sleutel(a)), kleinAantal: 0 };
  }
  if (sortBy === OP_MATCH && !tekstZoek) return { lijst: [...lijst].sort((a, b) => (b.score || 0) - (a.score || 0)), kleinAantal: 0 };
  return { lijst, kleinAantal: 0 };
}

// Wat de eigen zeef (minimumscore, al gezien, je lijsten) wegneemt, kan een
// TMDB-pagina van twintig tot één film terugbrengen. Dan haalt de tool
// meteen verder tot er een volle lijst te zien is, in plaats van je door
// pagina's met één film (of geen) te laten bladeren: tot `doel` nieuwe films
// (bij een milde zeef, die minder dan de helft weghaalt, al bij `min`), per
// keer hooguit `maxPaginas` pagina's, `tegelijk` tegelijk, zoveel als bij hoe
// streng de zeef tot nu toe was.
export const AANVUL = { min: 10, doel: 20, maxPaginas: 10, tegelijk: 5, perPagina: 20 };

// TMDB-pagina's ophalen vanaf `vanaf`, achter de films die er al staan (`al`).
//   haalPagina(p):    Promise van { results, totalPages, totalResults }
//   zichtbaar(films): hoeveel van deze films na de eigen zeef te zien zijn
//   eerstePaginas:    hoeveel de eerste keer tegelijk (op score: een paar,
//                     zodat het bijsturen en de match iets te ordenen hebben)
// Mislukt de allereerste pagina, dan mislukt het geheel; een latere pagina
// die mislukt, slaat hij over.
export async function vulAan({ haalPagina, zichtbaar, vanaf = 1, al = [], eerstePaginas = 1 }) {
  const ids = new Set(al.map((f) => f.id));
  const start = zichtbaar(al);
  let films = al;
  let p = vanaf - 1;
  let info = null;
  for (;;) {
    let n;
    if (!info) n = eerstePaginas;
    else {
      // alleen verder als de zeef iets wegnam, en dan zoveel pagina's als bij
      // deze strengheid nodig lijkt
      const nieuw = films.length - al.length;
      const erbij = zichtbaar(films) - start;
      if (erbij >= AANVUL.doel || erbij === nieuw || (erbij >= AANVUL.min && erbij * 2 >= nieuw)) break;
      const perPagina = (erbij / Math.max(1, nieuw)) * AANVUL.perPagina;
      n = Math.min(AANVUL.tegelijk, Math.max(1, Math.ceil((AANVUL.doel - erbij) / Math.max(perPagina, 1))));
    }
    n = Math.min(n, (info?.totalPages ?? Infinity) - p, AANVUL.maxPaginas - (p - vanaf + 1));
    if (n <= 0) break;
    const eerste = !info;
    const delen = await Promise.all(Array.from({ length: n }, (_, i) => haalPagina(p + 1 + i)
      .catch((e) => (eerste && i === 0 ? Promise.reject(e) : null))));
    info = info || delen[0];
    p += n;
    films = [...films, ...delen.flatMap((d) => d?.results || []).filter((r) => !ids.has(r.id) && ids.add(r.id))];
  }
  return { films, geladen: Math.min(p, info.totalPages), totalResults: info.totalResults, totalPages: info.totalPages };
}
