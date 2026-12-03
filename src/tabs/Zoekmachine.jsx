import { useState, useMemo } from 'react';
import { useT, decimaal } from '../lib/i18n.js';
import { lbLink, jwLink } from '../lib/links.js';
import ImdbA from '../components/ImdbA.jsx';
import { Search, Clapperboard, Plus, X, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { IMG, GENRES, genreLabelById, genreLabel, discover, searchMovies, searchPersons, personFilms, zoekOnderwerpen } from '../lib/tmdb.js';
import { themaNaam, onderwerpLabel } from '../lib/trefwoorden.js';
import { matchScore } from '../lib/taste.js';
import { fmtScore, aantalBronnen } from '../lib/pick.js';
import { beoordeelCijfer, NEUTRAAL_CIJFER } from '../lib/opgeblazen.js';
import { fetchExtRatings } from '../lib/omdb.js';
import { fetchDetailById } from '../lib/tmdb.js';
import { filmKey } from '../lib/storage.js';
import { meld } from '../lib/melding.js';

// Snelknoppen voor de periode; vullen de vrije van/tot-velden
const DECADE_PRESETS = [[2020, 2029, "'20"], [2010, 2019, "'10"], [2000, 2009, "'00"], [1990, 1999, "'90"], [1980, 1989, "'80"], [1970, 1979, "'70"], [1960, 1969, "'60"], ['', 1959, '<1960']];
// Ruime talenlijst (ISO 639-1). Bovenaan de snelfilters, daaronder alfabetisch
// op Nederlandse naam — zodat je ook Noors, Tsjechisch, Thai enz. kunt kiezen.
// Taalcodes (ISO 639-1); namen komen runtime uit Intl.DisplayNames in de UI-taal.
const LANG_CODES = ['en', 'nl', 'ar', 'bn', 'bs', 'bg', 'ca', 'zh', 'cn', 'da', 'de', 'et', 'fi', 'fr', 'ka', 'el', 'he', 'hi', 'hu', 'ga', 'is', 'id', 'it', 'ja', 'ko', 'hr', 'lv', 'lt', 'ml', 'no', 'fa', 'pl', 'pt', 'ro', 'ru', 'sr', 'sk', 'sl', 'es', 'ta', 'te', 'th', 'cs', 'tr', 'uk', 'vi', 'sv'];

const SORTS = [['vote_average.desc', 'bestScore'], ['popularity.desc', 'popular'], ['primary_release_date.desc', 'newest'], ['primary_release_date.asc', 'oldest']];
// Beste match: TMDB levert de sterke films (zoals bij Beste score), de tool
// zet ze op jouw matchpercentage
const OP_MATCH = 'match';
// Beste score: niet het kale TMDB-gemiddelde (daar staan films met een
// handvol stemmen en opgeblazen cijfers bovenaan), maar de ShutterScore met
// TMDB bijgestuurd (lib/bijsturen.js). TMDB levert de kandidaten op zijn
// eigen volgorde, met een ondergrens aan stemmen; de tool haalt er drie
// pagina's tegelijk van en zet ze op volgorde.
const OP_SCORE = 'vote_average.desc';
const ZOEK_SCORE = { minStemmen: 100, paginas: 3, ruimte: 0.5 };
// Wat de tool zelf na het ophalen zeeft (minimumscore, al gezien, je lijsten)
// kan een TMDB-pagina van twintig tot één film terugbrengen. Dan haalt hij
// meteen verder tot er een volle lijst te zien is, in plaats van je door
// pagina's met één film (of geen) te laten bladeren: tot `doel` nieuwe films
// (bij een milde zeef, die minder dan de helft weghaalt, al bij `min`), per
// keer hooguit `maxPaginas` pagina's, `tegelijk` tegelijk, zoveel als bij hoe
// streng de zeef tot nu toe was.
const AANVUL = { min: 10, doel: 20, maxPaginas: 10, tegelijk: 5, perPagina: 20 };
// Speelduur: een minimum (60+) of een maximum ('max105' is kort, zoals in Voor jou)
const RUNTIMES = [['', 'anyDuration'], ['max90', 'runtimeMax90'], ['max105', 'runtimeKort'], ['max120', 'runtimeMax120'], [60, 'runtime60'], [90, 'runtime90'], [120, 'runtime120']];
const maxDuur = (r) => (typeof r === 'string' && r.startsWith('max') ? +r.slice(3) : null);
// Zonder hoofdletters, accenten en leestekens: "wong kar wai" is Wong Kar-wai
const plat = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// In een filmografie: kortfilms, making-ofs en wat bijna niemand zag, ingeklapt
const isKlein = (f) => !!f.zelf || (f.votes ?? 0) < 25;
// Snelkoppelingen voor de stemmen-band; vullen simpelweg de twee invulvelden
// Geijkt op TMDB, waar veel minder gestemd wordt dan op IMDb: Inception ~40k
// is zowat het plafond, Shawshank 31k, Blade Runner 15k, Nomadland/Eraserhead
// 3k (volwaardig beoordeeld), Limbo 121 (echt niche).
const FAME_PRESETS = [
  ['diep', 'diep', 30, 400],
  ['radar', 'radar', 400, 2500],
  ['degelijk', 'degelijk', 2500, 10000],
  ['breed', 'breed', 10000, ''],
];

export default function Zoekmachine({ app, taste, openDetail, bekendeScores, addToShortlist, shortIds, ownIdsAll, ownKeysAll, seenIds, isGezien, isBekend, verbergGezien = false, onBewaarRij, mijnDiensten = [], providerIdsVoor = () => [] }) {
  const { t: tr, lang: uiLang } = useT();
  // Taalnamen in de UI-taal via de browser (Intl); geen woordenboek nodig.
  // TMDB's eigen 'cn' (Kantonees) kent Intl als 'yue'; een code die Intl niet
  // kent, komt terug zoals hij erin ging en wordt dan hoofdletters
  const langName = useMemo(() => {
    let dn; try { dn = new Intl.DisplayNames([uiLang], { type: 'language' }); } catch { dn = null; }
    return (code) => {
      const iso = code === 'cn' ? 'yue' : code;
      try { const naam = dn && dn.of(iso); return naam && naam !== iso ? naam : code.toUpperCase(); } catch { return code.toUpperCase(); }
    };
  }, [uiLang]);
  const langOptions = useMemo(() => ([
    ['alle', tr('zoek.allLangs')],
    ['niet-en', tr('zoek.notEnglish')],
    ...LANG_CODES.map((code) => [code, langName(code)]).sort((a, b) => a[1].localeCompare(b[1], uiLang)),
  ]), [uiLang, langName, tr]);
  const { tmdbKey } = app;
  const [tekst, setTekst] = useState('');
  const [genres, setGenres] = useState([]);
  const [excl, setExcl] = useState([]);
  const [jaarVan, setJaarVan] = useState('');
  const [jaarTot, setJaarTot] = useState('');
  const [lang, setLang] = useState('alle');
  const [minVotes, setMinVotes] = useState('');
  const [maxVotes, setMaxVotes] = useState('');
  const [minScore, setMinScore] = useState(0);
  const [runtime, setRuntime] = useState('');
  const [sortBy, setSortBy] = useState('popularity.desc');
  const [hideKnown, setHideKnown] = useState(false);
  // Streaming: '' (maakt niet uit), '*' (een abonnement in jouw regio), '~mijn' of een dienst
  const [stream, setStream] = useState('');
  // Onderwerpen (TMDB-trefwoorden), ook in het Nederlands te zoeken
  const [themas, setThemas] = useState([]);
  const [themaTekst, setThemaTekst] = useState('');
  const [themaRes, setThemaRes] = useState(null);
  // Een filmografie: bekendste eerst, kleine titels ingeklapt
  const [makerSort, setMakerSort] = useState('bekend');
  const [toonKlein, setToonKlein] = useState(false);
  // Filters standaard ingeklapt: eerst zoeken, dan pas verfijnen
  const [toonFilters, setToonFilters] = useState(false);

  const [res, setRes] = useState(null); // { films, totalResults, totalPages, tekstZoek }
  const [personen, setPersonen] = useState([]);
  const [maker, setMaker] = useState(null);
  const [loading, setLoading] = useState(false);
  const [scores, setScores] = useState({}); // tmdbId -> ext (op verzoek, voor de app-score)
  const [scoresLaden, setScoresLaden] = useState(false);

  // App-scores voor de zichtbare resultaten ophalen (kost OMDb-calls, dus opt-in)
  const laadScores = async () => {
    if (!app.tmdbKey || !app.omdbKeys.length || scoresLaden) return;
    setScoresLaden(true);
    const teDoen = lijst.filter((r) => !(r.id in scores) && !bekendeScores?.(r.id)).slice(0, 20);
    for (const r of teDoen) {
      try {
        const d = await fetchDetailById(r.id, app.tmdbKey);
        let ext;
        for (const k of app.omdbKeys) {
          try { ext = await fetchExtRatings(d, { name: r.title, year: r.year }, k); if (ext) break; } catch { /* volgende */ }
        }
        if (ext) setScores((prev) => ({ ...prev, [r.id]: ext }));
      } catch { /* sla over */ }
    }
    setScoresLaden(false);
  };

  // Welke diensten de streamingfilter kent: jouw diensten alleen als hun
  // TMDB-nummer bekend is (Voor jou haalt de lijst op)
  const mijnIds = providerIdsVoor('~mijn');
  const losseDiensten = mijnDiensten.filter((n) => providerIdsVoor(n).length);
  const opScore = sortBy === OP_SCORE || sortBy === OP_MATCH;
  const criteria = () => {
    const max = maxDuur(runtime);
    return {
      // TMDB zeeft ruimer: bijgestuurd kan een cijfer een halve punt hoger
      // uitvallen (oude drama's, documentaires); de tool zeeft daarna op de
      // ShutterScore zelf
      minScore: minScore ? minScore - ZOEK_SCORE.ruimte : undefined,
      minVotes: minVotes !== '' ? +minVotes : opScore ? ZOEK_SCORE.minStemmen : undefined,
      maxVotes: maxVotes !== '' ? +maxVotes : undefined,
      genreIds: genres,
      excludeGenreIds: excl,
      keywordIds: themas.map((t) => t.id),
      yearFrom: jaarVan !== '' ? +jaarVan : undefined,
      yearTo: jaarTot !== '' ? +jaarTot : undefined,
      lang,
      // een maximum: kort, maar geen kortfilm
      minRuntime: max ? 60 : runtime || undefined,
      maxRuntime: max || undefined,
      providerIds: stream && stream !== '*' ? providerIdsVoor(stream) : undefined,
      opStreaming: stream === '*',
      sortBy: sortBy === OP_MATCH ? OP_SCORE : sortBy,
    };
  };

  // Query-omschrijving voor de transparantieregel
  const queryTekst = () => {
    const d = [];
    if (tekst.trim()) d.push(`"${tekst.trim()}"`);
    if (genres.length) d.push(genres.map((id) => genreLabelById(id)).filter(Boolean).join(' + '));
    if (excl.length) d.push(tr('zoek.qWithout', { genres: excl.map((id) => genreLabelById(id)).filter(Boolean).join('/') }));
    if (jaarVan !== '' || jaarTot !== '') d.push(`${jaarVan || '…'}–${jaarTot || tr('zoek.qNow')}`);
    if (lang !== 'alle') d.push(langOptions.find((x) => x[0] === lang)?.[1]);
    if (minVotes !== '' || maxVotes !== '') {
      const a = minVotes !== '' ? (+minVotes).toLocaleString('nl-NL') : '0';
      const b = maxVotes !== '' ? (+maxVotes).toLocaleString('nl-NL') : '∞';
      d.push(tr('zoek.qVotesRange', { a, b }));
    }
    if (themas.length) d.push(tr('zoek.qOver', { themas: [...new Set(themas.map((t) => themaNaam(t.name) || t.name))].join(tr('taste.and')) }));
    if (minScore) d.push(`${decimaal(minScore)}+`);
    if (runtime) d.push(maxDuur(runtime) ? tr('zoek.qTot', { n: maxDuur(runtime) }) : `${runtime}+ min`);
    if (stream) d.push(stream === '*' ? tr('zoek.streamElke') : stream === '~mijn' ? tr('zoek.streamMijn') : stream);
    return d.length ? d.join(' · ') : tr('zoek.qAll');
  };

  // q en over: een voorbeeldzoekopdracht geeft zijn eigen tekst en criteria
  // mee (de nieuwe stand is er pas bij de volgende render)
  const zoek = async ({ q = tekst.trim(), over = {} } = {}) => {
    if (!tmdbKey) { meld(tr('zoek.needKey')); return; }
    setLoading(true);
    setMaker(null);
    try {
      if (q) {
        // TMDB kan tekst + filters niet combineren: tekst → search, criteria
        // als zeef. Met filters zeeft de tool uit honderd titels, niet twaalf.
        const zeef = genres.length || excl.length || jaarVan !== '' || jaarTot !== '' || lang !== 'alle' || minVotes !== '' || maxVotes !== '';
        const [films, ppl] = await Promise.all([
          searchMovies(tmdbKey, q, { paginas: zeef ? 5 : 1 }),
          searchPersons(tmdbKey, q),
        ]);
        setRes({ films, totalResults: films.length, totalPages: 1, tekstZoek: true, term: q });
        setPersonen(ppl);
        // Een naam: meteen de filmografie (de titels blijven een tik verder),
        // tenzij er ook een film precies zo heet
        const persoon = ppl.find((p) => plat(p.name) === plat(q));
        if (persoon && !films.some((f) => plat(f.title) === plat(q))) await openMaker(persoon);
      } else {
        setRes({ ...(await haalAan(1, [], over)), tekstZoek: false });
        setPersonen([]);
      }
    } catch (e) { meld(tr('zoek.zoekenMislukt', { msg: e.message }), { soort: 'fout' }); }
    setLoading(false);
  };

  // TMDB-pagina's ophalen vanaf `vanaf`, achter de films die er al staan.
  // Op score of match eerst een paar tegelijk, zodat het bijsturen en de
  // match iets te ordenen hebben; zeven de eigen filters veel weg, dan meteen
  // verder (AANVUL)
  const haalAan = async (vanaf, al, over = {}) => {
    const crit = { ...criteria(), ...over };
    const zichtbaar = (films) => verwerk(films, { tekstZoek: false, filmografie: false }).lijst.length;
    const ids = new Set(al.map((f) => f.id));
    const start = zichtbaar(al);
    let films = al;
    let p = vanaf - 1;
    let info = null;
    for (;;) {
      const nieuw = films.length - al.length;
      const erbij = zichtbaar(films) - start;
      let n;
      if (!info) n = opScore ? ZOEK_SCORE.paginas : 1;
      else {
        // alleen verder als de eigen filters iets wegzeefden, en dan zoveel
        // pagina's als bij deze strengheid nodig lijkt
        if (erbij >= AANVUL.doel || erbij === nieuw || (erbij >= AANVUL.min && erbij * 2 >= nieuw)) break;
        const per = (erbij / Math.max(1, nieuw)) * AANVUL.perPagina;
        n = Math.min(AANVUL.tegelijk, Math.max(1, Math.ceil((AANVUL.doel - erbij) / Math.max(per, 1))));
      }
      n = Math.min(n, (info?.totalPages ?? Infinity) - p, AANVUL.maxPaginas - (p - vanaf + 1));
      if (n <= 0) break;
      const eerste = !info;
      const delen = await Promise.all(Array.from({ length: n }, (_, i) => discover(tmdbKey, { ...crit, page: p + 1 + i })
        .catch((e) => (eerste && i === 0 ? Promise.reject(e) : null))));
      info = info || delen[0];
      p += n;
      films = [...films, ...delen.flatMap((d) => d?.results || []).filter((r) => !ids.has(r.id) && ids.add(r.id))];
    }
    return { films, geladen: Math.min(p, info.totalPages), totalResults: info.totalResults, totalPages: info.totalPages };
  };

  // Meer laden: de volgende TMDB-pagina's onder wat er al staat
  const meer = async () => {
    if (!res || res.tekstZoek || loading) return;
    setLoading(true);
    try {
      const verder = await haalAan(res.geladen + 1, res.films);
      setRes((oud) => ({ ...oud, ...verder }));
    } catch (e) { meld(tr('zoek.zoekenMislukt', { msg: e.message }), { soort: 'fout' }); }
    setLoading(false);
  };

  // De titels en de andere namen blijven staan: één tik terug
  const openMaker = async (p) => {
    setLoading(true);
    try {
      const films = await personFilms(tmdbKey, p.id);
      setMaker({ id: p.id, naam: p.name, dept: p.dept, films });
      setMakerSort('bekend'); setToonKlein(false);
    } catch (e) { meld(tr('zoek.filmografieMislukt', { msg: e.message }), { soort: 'fout' }); }
    setLoading(false);
  };

  // Voorbeelden op een lege zoekpagina: een naam, een onderwerp, criteria
  const voorbeeldNaam = () => { const naam = tr('zoek.vbNaamWaarde'); setTekst(naam); zoek({ q: naam }); };
  const voorbeeldThema = async () => {
    if (!tmdbKey) { meld(tr('zoek.needKey')); return; }
    const gevonden = await zoekOnderwerpen(tmdbKey, tr('zoek.vbThemaWaarde')).catch(() => []);
    if (!gevonden.length) return;
    const gekozen = gevonden.slice(0, 2);
    setTekst(''); setThemas(gekozen); setToonFilters(true);
    zoek({ q: '', over: { keywordIds: gekozen.map((t) => t.id) } });
  };
  const voorbeeldCriteria = () => {
    setTekst(''); setLang('ko'); setGenres([53]); setJaarVan(2000); setJaarTot(2009); setToonFilters(true);
    zoek({ q: '', over: { lang: 'ko', genreIds: [53], yearFrom: 2000, yearTo: 2009 } });
  };

  // Onderwerpen zoeken: "rouw" vindt ook grief en mourning
  const zoekThema = async () => {
    if (!tmdbKey || !themaTekst.trim()) return;
    try { setThemaRes(await zoekOnderwerpen(tmdbKey, themaTekst.trim())); } catch { setThemaRes([]); }
  };
  const kiesThema = (t) => { setThemas((a) => (a.some((x) => x.id === t.id) ? a : [...a, t].slice(-3))); setThemaRes(null); setThemaTekst(''); };

  // Deze zoekopdracht (of filmografie) bewaren als eigen rij in Voor jou
  const bewaarAlsRij = () => {
    if (maker) onBewaarRij({ basis: 'maker', maker: { id: maker.id, naam: maker.naam, rol: maker.dept === 'Acting' ? 'cast' : 'regie' } });
    else onBewaarRij({ basis: 'criteria', genres, themas, jaarVan, jaarTot, taal: lang === 'alle' ? '' : lang, minScore, minVotes, maxVotes, kort: runtime === 'max105', dienst: stream });
  };

  const wis = () => { setTekst(''); setGenres([]); setExcl([]); setJaarVan(''); setJaarTot(''); setLang('alle'); setMinVotes(''); setMaxVotes(''); setMinScore(0); setRuntime(''); setSortBy('popularity.desc'); setStream(''); setThemas([]); setThemaRes(null); setRes(null); setMaker(null); setPersonen([]); };

  const toggle = (setter, max) => (id) => setter((a) => (a.includes(id) ? a.filter((x) => x !== id) : (max ? [...a, id].slice(-max) : [...a, id])));

  // Client-side: bij tekstzoek de criteria als zeef; overal match-score + bekend/verberg.
  // Geeft ook hoeveel "Verberg al gezien" en de minimumscore weglieten.
  const verwerk = (films, { tekstZoek = !!res?.tekstZoek, filmografie = !!maker } = {}) => {
    let verborgenGezien = 0;
    let onderScore = 0;
    let list = films.map((r) => {
      // de scores die hier geladen zijn, of die de tool al kent (een geopende
      // filmpagina, Voor jou, je bibliotheek)
      const ext = scores[r.id] || bekendeScores?.(r.id) || (app.meta && Object.values(app.meta).find((m) => m && m.id === r.id)?.ext);
      const withExt = ext ? { ...r, ext } : r;
      // De ShutterScore met TMDB bijgestuurd (lib/opgeblazen.js); onzeker:
      // een cijfer dat zonder IMDb nog niet te vertrouwen is
      const oordeel = beoordeelCijfer(withExt);
      const ns = oordeel.cijfer;
      const key = filmKey(r.title, r.year);
      const gezien = app.seenSet.has(key) || seenIds.has(r.id) || !!isGezien?.(r);
      const bekend = gezien || ownIdsAll.has(r.id) || ownKeysAll.has(key) || !!isBekend?.(r);
      // de match rekent zoals Voor jou: bijgestuurd, een onzeker cijfer neutraal
      const match = matchScore({ ...r, vote: oordeel.ongetoetst ? NEUTRAAL_CIJFER : (ns ?? r.vote), tmdbVote: r.vote, opgeblazen: oordeel.opgeblazen }, taste);
      return { ...withExt, ...match, appScore: ns, onzeker: oordeel.ongetoetst, bronnen: aantalBronnen(withExt), bekend, gezien, jouwScore: gezien ? app.ratings[key] : null };
    });
    if (verbergGezien) {
      const voor = list.length;
      list = list.filter((r) => !r.gezien);
      verborgenGezien = voor - list.length;
    }
    if (tekstZoek) {
      list = list.filter((r) => {
        if (genres.length && !genres.some((g) => (r.genre_ids || []).includes(g))) return false;
        if (excl.length && excl.some((g) => (r.genre_ids || []).includes(g))) return false;
        if (jaarVan !== '' && (!r.year || r.year < +jaarVan)) return false;
        if (jaarTot !== '' && (!r.year || r.year > +jaarTot)) return false;
        if (lang === 'niet-en' && r.lang === 'en') return false;
        if (lang !== 'alle' && lang !== 'niet-en' && r.lang !== lang) return false;
        if (minVotes !== '' && (r.votes == null || r.votes < +minVotes)) return false;
        if (maxVotes !== '' && (r.votes == null || r.votes > +maxVotes)) return false;
        return true;
      });
    }
    // Een minimumscore geldt voor de ShutterScore (TMDB bijgestuurd), niet
    // voor het kale TMDB-cijfer
    if (minScore && !filmografie) {
      const voor = list.length;
      list = list.filter((r) => (r.appScore ?? 0) >= minScore);
      onderScore = voor - list.length;
    }
    // je lijsten (watchlist, collectie); wat je al zag regelt "Verberg al gezien"
    if (hideKnown) list = list.filter((r) => !r.bekend || r.gezien);
    return { lijst: list, verborgenGezien, onderScore };
  };

  const verwerkt = maker ? verwerk(maker.films) : res ? verwerk(res.films) : { lijst: [], verborgenGezien: 0, onderScore: 0 };
  let { lijst } = verwerkt;
  const { verborgenGezien, onderScore } = verwerkt;
  let kleinAantal = 0;
  if (maker) {
    // Een filmografie: standaard de bekendste eerst; kortfilms, making-ofs en
    // wat bijna niemand zag ingeklapt (tenzij er niets anders is)
    const volgorde = {
      bekend: (a, b) => (b.votes || 0) - (a.votes || 0),
      nieuw: (a, b) => (b.year || 0) - (a.year || 0),
      oud: (a, b) => (a.year || 9999) - (b.year || 9999),
      match: (a, b) => (b.score || 0) - (a.score || 0),
    }[makerSort];
    lijst = [...lijst].sort(volgorde);
    kleinAantal = lijst.filter(isKlein).length;
    if (!toonKlein && kleinAantal < lijst.length) lijst = lijst.filter((f) => !isKlein(f));
    else if (kleinAantal >= lijst.length) kleinAantal = 0;
  } else if (sortBy === OP_SCORE) {
    // Op score: een onzeker cijfer zonder IMDb krijgt geen voorsprong (zoals
    // in Voor jou), dus achter de zekere; laad je de scores, dan schuift hij op
    const sleutel = (r) => (r.appScore == null ? -1 : r.onzeker ? NEUTRAAL_CIJFER : r.appScore);
    lijst = [...lijst].sort((a, b) => sleutel(b) - sleutel(a));
  } else if (sortBy === OP_MATCH && !res?.tekstZoek) {
    lijst = [...lijst].sort((a, b) => (b.score || 0) - (a.score || 0));
  }
  // Wat er van de opgehaalde films overbleef na de filters van de tool zelf
  // (minimumscore, verberg bekende); "al gezien" telt apart
  const opgehaald = maker ? 0 : res ? res.films.length : 0;
  const naEigenFilters = !maker && res && !res.tekstZoek && opgehaald - lijst.length > verborgenGezien;
  const zeefTekst = res?.tekstZoek && (genres.length || excl.length || jaarVan !== '' || jaarTot !== '' || lang !== 'alle' || minVotes !== '' || maxVotes !== '');
  const nietBijTitel = res?.tekstZoek && !maker && (runtime || stream || themas.length);
  const chip = (on) => `chip ${on ? 'on' : ''}`;

  return (
    <div data-uitleg="zoekmachine">
      <div className="card" style={{ marginBottom: 18 }}>
        <div style={{ position: 'relative', marginBottom: 12 }}>
          <Search size={16} style={{ position: 'absolute', left: 12, top: 13, color: 'var(--fog-dim)' }} aria-hidden="true" />
          <input
            className="field" style={{ paddingLeft: 38, fontSize: 15 }}
            placeholder={tr('zoek.placeholder')}
            value={tekst} aria-label={tr('zoek.searchLabel')} data-uitleg="zoek-veld"
            onChange={(e) => setTekst(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && zoek()}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: toonFilters ? 14 : 0, alignItems: 'center' }}>
          <button className="btn primary" onClick={() => zoek()} disabled={loading}><Search size={15} /> {loading ? tr('zoek.searching') : tr('common.search')}</button>
          <button className="btn ghost" onClick={() => setToonFilters(!toonFilters)} aria-expanded={toonFilters} data-uitleg="zoek-filters-knop"><SlidersHorizontal size={14} /> {toonFilters ? tr('common.hideFilters') : tr('common.showFilters')}</button>
          <button className="btn ghost" onClick={wis}><X size={14} /> {tr('common.clear')}</button>
        </div>

        {toonFilters && (
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }} data-uitleg="zoek-filters">
            <p className="label" style={{ marginBottom: 8 }}>{tr('zoek.genres')}</p>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 12 }}>
              {GENRES.map((g) => (
                <button key={g.id} className={chip(genres.includes(g.id))} style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => toggle(setGenres, 3)(g.id)}>{genreLabel(g)}</button>
              ))}
            </div>
            <p className="label" style={{ marginBottom: 8 }}>{tr('zoek.onderwerp')}</p>
            <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 12, alignItems: 'center' }}>
              {themas.map((t) => (
                <span key={t.id} className="chip on-b" style={{ fontSize: 12, padding: '5px 10px' }}>
                  {onderwerpLabel(t.name)}
                  <button type="button" aria-label={tr('zoek.wisOnderwerp', { naam: onderwerpLabel(t.name) })} onClick={() => setThemas((a) => a.filter((x) => x.id !== t.id))} style={{ background: 'none', border: 'none', color: 'inherit', padding: 0, marginLeft: 4, display: 'inline-flex', cursor: 'pointer' }}><X size={12} /></button>
                </span>
              ))}
              <input
                className="field" style={{ width: 230 }} value={themaTekst} placeholder={tr('verken.eigenZoekThema')} aria-label={tr('zoek.onderwerp')}
                onChange={(e) => setThemaTekst(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && zoekThema()}
              />
              <button type="button" className="btn ghost" style={{ fontSize: 12 }} onClick={zoekThema}><Search size={13} /> {tr('zoek.zoekOnderwerp')}</button>
            </div>
            {themaRes && (
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', marginBottom: 12 }}>
                {themaRes.length
                  ? themaRes.map((t) => <button key={t.id} type="button" className="chip" style={{ fontSize: 12, padding: '5px 10px' }} onClick={() => kiesThema(t)}>{onderwerpLabel(t.name)}</button>)
                  : <span style={{ fontSize: 12, color: 'var(--fog-dim)' }}>{tr('zoek.geenOnderwerp')}</span>}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ fontSize: 13, color: 'var(--fog)' }}>{tr('zoek.periodLabel')}</span>
              <input
                className="field" type="number" min="1880" max="2100" style={{ width: 90 }} placeholder={tr('avond.from')}
                value={jaarVan} aria-label={tr('avond.yearFrom')}
                onChange={(e) => setJaarVan(e.target.value === '' ? '' : +e.target.value)}
              />
              <span style={{ color: 'var(--fog-dim)' }}>–</span>
              <input
                className="field" type="number" min="1880" max="2100" style={{ width: 90 }} placeholder={tr('avond.to')}
                value={jaarTot} aria-label={tr('avond.yearTot')}
                onChange={(e) => setJaarTot(e.target.value === '' ? '' : +e.target.value)}
              />
              {DECADE_PRESETS.map(([lo, hi, label]) => (
                <button key={label} className="chip" style={{ fontSize: 12, padding: '4px 9px' }} onClick={() => { setJaarVan(lo); setJaarTot(hi); }}>{label}</button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <select className="field" style={{ width: 'auto' }} value={lang} onChange={(e) => setLang(e.target.value)} aria-label={tr('zoek.language')}>
                {langOptions.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              <select className="field" style={{ width: 'auto' }} value={minScore} onChange={(e) => setMinScore(+e.target.value)} aria-label={tr('zoek.minScoreLabel')}>
                <option value={0}>{tr('common.anyScore')}</option>
                {[6.0, 6.5, 7.0, 7.5, 8.0].map((s) => <option key={s} value={s}>{decimaal(s)}+</option>)}
              </select>
              <select className="field" style={{ width: 'auto' }} value={runtime} onChange={(e) => setRuntime(e.target.value === '' ? '' : maxDuur(e.target.value) ? e.target.value : +e.target.value)} aria-label={tr('zoek.runtime')}>
                {RUNTIMES.map(([v, l]) => <option key={l} value={v}>{l === 'anyDuration' ? tr('common.anyDuration') : tr(`zoek.${l}`)}</option>)}
              </select>
              <select className="field" style={{ width: 'auto' }} value={stream} onChange={(e) => setStream(e.target.value)} aria-label={tr('zoek.streaming')}>
                <option value="">{tr('zoek.streamAlles')}</option>
                <option value="*">{tr('zoek.streamElke')}</option>
                {mijnIds.length > 0 && <option value="~mijn">{tr('zoek.streamMijn')}</option>}
                {losseDiensten.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
              <select className="field" style={{ width: 'auto' }} value={sortBy} onChange={(e) => setSortBy(e.target.value)} aria-label={tr('bieb.sortLabel')}>
                {SORTS.map(([v, l]) => <option key={v} value={v}>{tr(`sort.${l}`)}</option>)}
                {taste.sterk && <option value={OP_MATCH}>{tr('sort.bestMatch')}</option>}
              </select>
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              <span style={{ fontSize: 13, color: 'var(--fog)' }}>{tr('zoek.votesLabel')}</span>
              <input
                className="field" type="number" min="0" style={{ width: 110 }} placeholder={tr('zoek.min')}
                value={minVotes} aria-label={tr('zoek.minVotes')}
                onChange={(e) => setMinVotes(e.target.value === '' ? '' : Math.max(0, +e.target.value))}
              />
              <span style={{ color: 'var(--fog-dim)' }}>–</span>
              <input
                className="field" type="number" min="0" style={{ width: 110 }} placeholder={tr('zoek.max')}
                value={maxVotes} aria-label={tr('zoek.maxVotes')}
                onChange={(e) => setMaxVotes(e.target.value === '' ? '' : Math.max(0, +e.target.value))}
              />
              <span style={{ fontSize: 12, color: 'var(--fog-dim)' }}>·</span>
              {FAME_PRESETS.map(([id, label, lo, hi]) => (
                <button key={id} className="chip" style={{ fontSize: 12, padding: '4px 9px' }} onClick={() => { setMinVotes(lo); setMaxVotes(hi); }} title={`${lo.toLocaleString()}${hi ? `–${(+hi).toLocaleString()}` : '+'}`}>{tr(`zoek.${label}`)}</button>
              ))}
            </div>
            {excl.length > 0 && (
              <p style={{ fontSize: 12, color: 'var(--fog-dim)', marginTop: 10 }}>{tr('zoek.excluded', { genres: excl.map((id) => genreLabelById(id)).join(', ') })}{' \u00b7 '}<button className="linkbtn" onClick={() => setExcl([])}>{tr('zoek.wis')}</button></p>
            )}
          </div>
        )}
      </div>

      {personen.length > 0 && res?.tekstZoek && (
        // De titels en de namen bij je zoekterm: één tik om te wisselen
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, alignItems: 'center' }}>
          {res.films.length > 0 && (
            <button type="button" className={chip(!maker)} aria-pressed={!maker} onClick={() => setMaker(null)}>{tr('zoek.titelsMet', { term: res.term, count: res.films.length })}</button>
          )}
          <span style={{ fontSize: 12, color: 'var(--fog-dim)' }}>{tr('zoek.makers')}</span>
          {personen.map((p) => (
            <button key={p.id} type="button" className={`chip ${maker?.id === p.id ? 'on' : 'on-b'}`} aria-pressed={maker?.id === p.id} onClick={() => openMaker(p)}>{p.name}{p.dept === 'Directing' ? ` (${tr('zoek.director')})` : p.dept === 'Acting' ? ` (${tr('zoek.actor')})` : ''}</button>
          ))}
        </div>
      )}

      {!res && !maker && !loading && (
        // Een lege zoekpagina: drie soorten zoekopdrachten om mee te beginnen
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 16 }}>
          <span style={{ fontSize: 12, color: 'var(--fog-dim)' }}>{tr('zoek.probeer')}</span>
          <button type="button" className="chip" onClick={voorbeeldNaam}>{tr('zoek.vbNaamWaarde')}</button>
          <button type="button" className="chip" onClick={voorbeeldThema}>{tr('zoek.vbThema')}</button>
          <button type="button" className="chip" onClick={voorbeeldCriteria}>{tr('zoek.vbCriteria')}</button>
        </div>
      )}

      {(res || maker) && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }} data-uitleg="zoek-resultaten">
          <p style={{ fontSize: 13, color: 'var(--fog)' }}>
            {maker ? (
              <><strong style={{ color: 'var(--paper)' }}>{tr('zoek.filmsByLine', { naam: maker.naam })}</strong>{' \u00b7 '}{tr('zoek.ofCount', { shown: lijst.length, total: maker.films.length })}</>
            ) : (
              <><strong style={{ color: 'var(--paper)' }}>{queryTekst()}</strong>{' \u00b7 '}{res.tekstZoek
                ? (zeefTekst ? tr('zoek.resTekstZeef', { shown: lijst.length, total: res.films.length }) : tr('zoek.resCount', { count: lijst.length }))
                : res.geladen >= res.totalPages
                  ? tr('zoek.resTotaal', { count: res.totalResults, total: res.totalResults.toLocaleString() })
                  : tr('zoek.resOpgehaald', { total: res.totalResults.toLocaleString(), fetched: opgehaald.toLocaleString() })}
              {naEigenFilters && <>{' \u00b7 '}{tr('zoek.hierNaFilters', { shown: lijst.length, fetched: opgehaald.toLocaleString() })}</>}
              {onderScore > 0 && <>{' \u00b7 '}{tr('zoek.onderScore', { count: onderScore, score: decimaal(minScore) })}</>}
              {nietBijTitel && <>{' \u00b7 '}{tr('zoek.nietBijTitel')}</>}</>
            )}
            {verborgenGezien > 0 && <span className="gezien-verborgen">{' \u00b7 '}{tr('zoek.gezienVerborgen', { count: verborgenGezien })}</span>}
          </p>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            {maker && (
              <select className="field" style={{ width: 'auto', fontSize: 12 }} value={makerSort} onChange={(e) => setMakerSort(e.target.value)} aria-label={tr('bieb.sortLabel')}>
                <option value="bekend">{tr('zoek.sortBekend')}</option>
                <option value="nieuw">{tr('sort.newest')}</option>
                <option value="oud">{tr('sort.oldest')}</option>
                {taste.sterk && <option value="match">{tr('sort.bestMatch')}</option>}
              </select>
            )}
            {app.omdbKeys.length > 0 && (
              <button className="btn ghost" style={{ fontSize: 12 }} onClick={laadScores} disabled={scoresLaden} title={tr('zoek.loadScoresTitle')}>
                {scoresLaden ? tr('zoek.loadingScores') : tr('zoek.loadScores')}
              </button>
            )}
            <button className={chip(hideKnown ? 'on-g' : '')} style={{ fontSize: 12 }} onClick={() => setHideKnown(!hideKnown)}>{tr('zoek.hideKnown')}</button>
            {onBewaarRij && (maker || (res && !res.tekstZoek)) && (
              <button className="btn ghost" style={{ fontSize: 12 }} onClick={bewaarAlsRij}><Plus size={13} /> {tr('zoek.saveAsRow')}</button>
            )}
          </div>
        </div>
      )}

      {res && !maker && lijst.length === 0 && !loading && (() => {
        const actief = [];
        if (genres.length) actief.push(tr('zoek.fGenre'));
        if (excl.length) actief.push(tr('zoek.fExcl'));
        if (jaarVan !== '' || jaarTot !== '') actief.push(tr('zoek.fPeriod'));
        if (lang !== 'alle') actief.push(tr('zoek.fLang'));
        if (minVotes !== '' || maxVotes !== '') actief.push(tr('zoek.fVotes'));
        if (minScore) actief.push(tr('zoek.fScore'));
        if (runtime) actief.push(tr('zoek.fDuur'));
        if (stream) actief.push(tr('zoek.fStream'));
        if (themas.length) actief.push(tr('zoek.fOnderwerp'));
        if (hideKnown) actief.push(tr('zoek.fHide'));
        if (verborgenGezien > 0) actief.push(tr('zoek.fGezien'));
        const raw = res.totalResults || 0;
        // Wat TMDB gaf, viel helemaal weg door de eigen filters van de tool
        const eigen = [minScore ? tr('zoek.fScore') : null, hideKnown ? tr('zoek.fHide') : null, verborgenGezien > 0 ? tr('zoek.fGezien') : null].filter(Boolean);
        return (
          <div className="empty card">
            <p className="big">{tr('zoek.nothingFound')}</p>
            {res.tekstZoek && raw > 0 && actief.length
              ? <p>{tr('zoek.emptyTextFiltered', { count: raw, filters: actief.join(', ') })}</p>
              : !res.tekstZoek && opgehaald > 0 && eigen.length
                ? <p>{tr('zoek.emptyNaZeef', { fetched: opgehaald.toLocaleString(), filters: eigen.join(', ') })}</p>
                : actief.length
                  ? <p>{tr('zoek.emptyFiltered', { filters: actief.join(', ') })}</p>
                  : <p>{tr('zoek.emptyRetry')}</p>}
            {actief.length > 0 && <button className="btn" style={{ marginTop: 12 }} onClick={wis}>{tr('zoek.clearFilters')}</button>}
          </div>
        );
      })()}

      <div style={{ display: 'grid', gap: 12 }}>
        {lijst.map((r, i) => (
          <div key={r.id} className="card rec rise-in" style={{ padding: 14, '--i': Math.min(i, 16) }}>
            <button className="rposter" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }} onClick={() => openDetail(r)} aria-label={tr('common.openAria', { title: r.title })}>
              <div className="poster">
                {r.poster ? <img src={IMG(r.poster, 'w342')} alt="" loading="lazy" /> : <Clapperboard size={20} strokeWidth={1.4} aria-hidden="true" />}
              </div>
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <button style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', color: 'var(--paper)' }} onClick={() => openDetail(r)}>
                <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 23, fontWeight: 700, lineHeight: 1.1 }}>{r.title}</h2>
              </button>
              <p className="meta" style={{ color: 'var(--fog)', fontSize: 13, marginTop: 4 }}>
                {[r.year, r.rol === 'regie' ? tr('winner.regie') : null, r.lang ? langName(r.lang) : null].filter(Boolean).map((x) => <span key={x}>{x}</span>)}
                {r.vote ? (
                  <span>
                    TMDB {r.onzeker
                      ? <span className="verdacht" title={tr('verken.onzekerKort')}>{fmtScore(r.vote)}?</span>
                      : fmtScore(r.vote)}
                    {r.votes != null && <span style={{ color: 'var(--fog-dim)' }}> ({r.votes >= 1000 ? `${Math.round(r.votes / 1000)}k` : r.votes})</span>}
                  </span>
                ) : null}
                {r.appScore != null && r.bronnen >= 2 && <span style={{ color: 'var(--paper)', fontWeight: 600 }} title={`${tr('winner.appScore')} (IMDb/Metacritic/TMDB)`}>{tr('winner.appScore')} {fmtScore(r.appScore)}</span>}
                {taste.sterk && !r.bekend && <span className="chip on-b" style={{ padding: '2px 8px', fontSize: 11 }}>{tr('zoek.matchPct', { pct: r.score })}</span>}
                {r.bekend && (
                  <span className="chip on-g" style={{ padding: '2px 8px', fontSize: 11 }}>
                    {r.gezien ? (r.jouwScore ? tr('zoek.seenGave', { score: fmtScore(r.jouwScore) }) : tr('zoek.seenBadge')) : tr('zoek.inCollection')}
                  </span>
                )}
              </p>
              {r.redenen?.length > 0 && !r.bekend && <p className="why meta" style={{ marginTop: 6 }}>{r.redenen.slice(0, 2).map((x) => <span key={x}>{x}</span>)}</p>}
              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button className="btn ghost" onClick={() => openDetail(r)}>{tr('verken.viewCard')}</button>
                {!r.bekend && !shortIds.has(r.id) && <button className="btn green" onClick={() => addToShortlist({ ...r, seeds: [], count: 0 })}><Plus size={14} /> Shortlist</button>}
                <span style={{ display: 'inline-flex', gap: 12, marginLeft: 4, fontSize: 12.5 }}>
                  <a href={lbLink({ name: r.title }, r.id)} target="_blank" rel="noreferrer">Letterboxd</a>
                  <ImdbA tmdbId={r.id} tmdbKey={tmdbKey} film={{ name: r.title, year: r.year }} />
                  <a href={jwLink(null, { name: r.title })} target="_blank" rel="noreferrer">JustWatch</a>
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {maker && kleinAantal > 0 && (
        <button type="button" className="btn ghost" style={{ justifyContent: 'center', width: '100%', marginTop: 14 }} onClick={() => setToonKlein(!toonKlein)} aria-expanded={toonKlein}>
          {toonKlein ? tr('zoek.verbergKlein') : tr('zoek.toonKlein', { count: kleinAantal })}
        </button>
      )}

      {res && !maker && !res.tekstZoek && res.geladen < res.totalPages && (
        <button className="btn" style={{ justifyContent: 'center', width: '100%', marginTop: 14 }} onClick={meer} disabled={loading}>
          <RefreshCw size={14} /> {loading ? tr('common.loading') : tr('zoek.meerLaden')}
        </button>
      )}
    </div>
  );
}
