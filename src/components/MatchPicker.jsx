import { useState, useEffect } from 'react';
import { Clapperboard, Check, X, ArrowRight, Search } from 'lucide-react';
import { IMG, searchMovies, fetchKandidaat, zoekSerie, isSerie } from '../lib/tmdb.js';
import { useT } from '../lib/i18n.js';

// Toont per twijfelfilm de TMDB-zoekresultaten als posters, zodat je zélf
// de juiste kiest. Eerst de films uit het jaar dat Letterboxd noemt, met de
// regisseur en de eerste vertoning erbij; vind je hem niet, zoek dan op een
// andere titel. Is het een tv-serie (Letterboxd neemt miniseries op), dan
// zegt de zoeker dat.
//   Deze klopt:  de huidige koppeling is goed; de twijfel gaat eraf
//   Sla over:    later nog eens
//   Geen film:   van je watchlist: hoort er niet op; anders: koppeling eraf
//                (bij een serie onthoudt de tool dat het een serie is)
export default function MatchPicker({ films, app, onClose }) {
  const { t: tr } = useT();
  const [idx, setIdx] = useState(0);
  const [kandidaten, setKandidaten] = useState([]);
  const [laden, setLaden] = useState(false);
  const [zoek, setZoek] = useState(films[0]?.name || '');
  const [vraag, setVraag] = useState(null); // { tekst, jaar }: de zoekopdracht die nu loopt
  const [info, setInfo] = useState({}); // { tmdbId: { regie: ['naam'], eersteJaar } }
  const [serie, setSerie] = useState(null); // de tv-serie met deze titel en dit jaar

  const film = films[idx];
  const huidige = film ? app.meta[film.key] : null;

  // Een nieuwe film: zoek op zijn titel en jaar, en kijk of het een serie is
  useEffect(() => {
    if (!film) return undefined;
    setZoek(film.name);
    setVraag({ tekst: film.name, jaar: film.year || null });
    const bekend = app.meta[film.key]?.serie;
    setSerie(bekend || null);
    if (bekend) return undefined;
    let stop = false;
    zoekSerie(film.name, film.year, app.tmdbKey)
      .then((s) => { if (!stop) setSerie(s); })
      .catch(() => {});
    return () => { stop = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, film]);

  useEffect(() => {
    if (!vraag) return undefined;
    let stop = false;
    setLaden(true);
    setKandidaten([]);
    searchMovies(app.tmdbKey, vraag.tekst, { jaar: vraag.jaar })
      .then((r) => {
        if (stop) return;
        setKandidaten(r);
        // De regisseurs en de eerste vertoning erbij, zonder erop te wachten
        r.forEach((k) => {
          fetchKandidaat(k.id, app.tmdbKey)
            .then((d) => { if (!stop) setInfo((x) => ({ ...x, [k.id]: d })); })
            .catch(() => {});
        });
      })
      .catch(() => { if (!stop) setKandidaten([]); })
      .finally(() => { if (!stop) setLaden(false); });
    return () => { stop = true; };
  }, [vraag, app.tmdbKey]);

  const volgende = () => {
    if (idx + 1 < films.length) setIdx(idx + 1);
    else onClose();
  };

  const kies = async (kandidaat) => {
    await app.pickMatch(film.key, kandidaat.id);
    volgende();
  };
  const klopt = () => {
    app.bevestigMatch(film.key);
    volgende();
  };
  const geenFilm = () => {
    if ((app.watchlistAll || []).some((f) => f.key === film.key)) {
      app.ignoreFilm(film.key);
      if (serie) app.wisKoppeling(film.key, serie);
    } else app.wisKoppeling(film.key, serie);
    volgende();
  };
  const zoekOpnieuw = (e) => {
    e.preventDefault();
    if (zoek.trim()) setVraag({ tekst: zoek.trim(), jaar: null });
  };

  // Klopt het jaar van een kandidaat met Letterboxd? Ook de eerste vertoning
  // telt (een festival), en een jaar ernaast mag.
  const jaarPast = (k) => [k.year, info[k.id]?.eersteJaar].some((j) => j && film?.year && Math.abs(j - film.year) <= 1);
  const huidigeKandidaat = kandidaten.find((k) => k.id === huidige?.id);
  // De huidige koppeling ging in het jaar van Letterboxd in première
  const premiereKlopt = !serie && huidigeKandidaat && film?.year && info[huidigeKandidaat.id]?.eersteJaar
    && Math.abs(info[huidigeKandidaat.id].eersteJaar - film.year) <= 1;
  // Geen enkele film uit dat jaar: een serie, of een andere titel
  const nietsUitJaar = !serie && !laden && vraag?.jaar && film?.year && kandidaten.length > 0 && !kandidaten.some(jaarPast);
  // De huidige koppeling vooraan
  const getoond = huidigeKandidaat ? [huidigeKandidaat, ...kandidaten.filter((k) => k !== huidigeKandidaat)] : kandidaten;

  if (!film) {
    return (
      <div className="card" style={{ marginTop: 14 }}>
        <p className="big" style={{ fontFamily: 'var(--font-display)', fontSize: 24, fontWeight: 700 }}>{tr('match.allDone')}</p>
        <p style={{ color: 'var(--fog)', fontSize: 13.5, marginTop: 6 }}>{tr('match.allChecked')}</p>
        <button className="btn" style={{ marginTop: 12 }} onClick={onClose}>{tr('match.close')}</button>
      </div>
    );
  }

  return (
    <div className="card" style={{ marginTop: 14, borderColor: 'var(--line-strong)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <p className="label" style={{ marginBottom: 4 }}>{tr('match.title', { i: idx + 1, n: films.length })}</p>
          <p style={{ fontSize: 14, color: 'var(--fog)' }}>
            {tr('match.listSays', { name: film.name })}{film.year ? tr('match.fromYear', { year: film.year }) : ''}.{huidige?.year && !isSerie(huidige) ? tr('match.nowLinked', { year: huidige.year }) : ''}{tr('match.chooseBelow')}
          </p>
        </div>
        <button className="btn ghost" onClick={onClose}><X size={14} /> {tr('match.stopBtn')}</button>
      </div>

      {serie && (
        <p className="notice warn" style={{ marginTop: 14 }}>
          {tr('match.serie', { naam: serie.naam, jaar: serie.jaar })}
        </p>
      )}
      {premiereKlopt && (
        <p className="notice" style={{ marginTop: 14 }}>
          {tr('match.premiereKlopt', { jaar: info[huidigeKandidaat.id].eersteJaar })}
        </p>
      )}

      <form onSubmit={zoekOpnieuw} style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <input className="field" style={{ maxWidth: 320 }} value={zoek} onChange={(e) => setZoek(e.target.value)} aria-label={tr('match.zoekLabel')} />
        <button type="submit" className="btn" disabled={laden || !zoek.trim()}><Search size={14} /> {tr('match.zoek')}</button>
      </form>

      {laden ? (
        <p style={{ color: 'var(--fog-dim)', fontSize: 13, marginTop: 16 }}>{tr('match.searching')}</p>
      ) : kandidaten.length === 0 ? (
        <p style={{ color: 'var(--fog)', fontSize: 13.5, marginTop: 16 }}>{tr('match.noneFound', { name: vraag?.tekst || film.name })}</p>
      ) : (
        <>
          {nietsUitJaar && (
            <p className="notice warn" style={{ marginTop: 16 }}>
              {tr('match.geenUitJaar', { jaar: film.year })}
            </p>
          )}
          <div className="match-grid" style={{ marginTop: 16 }}>
            {getoond.map((k) => {
              const isHuidige = huidige?.id === k.id;
              const regie = info[k.id]?.regie;
              const eerste = info[k.id]?.eersteJaar;
              // xx is TMDB's code voor "geen taal" (een film zonder dialoog)
              const taal = k.lang && k.lang !== 'xx' ? k.lang.toUpperCase() : null;
              return (
                <button key={k.id} className="match-tile" onClick={() => kies(k)} aria-label={`Kies ${k.title} (${k.year || tr('match.yearUnknown')})`}>
                  <div className="poster">
                    {k.poster ? <img src={IMG(k.poster, 'w342')} alt="" loading="lazy" /> : <Clapperboard size={20} strokeWidth={1.4} aria-hidden="true" />}
                    {isHuidige && <span className="match-current" title={tr('match.current')}><Check size={11} strokeWidth={3} /></span>}
                  </div>
                  <div className="match-meta">
                    <span className="mt">{k.title}</span>
                    {k.orig && <span className="my">{k.orig}</span>}
                    <span className="my">{k.year || tr('match.yearUnknown')}{eerste ? ` (${tr('match.premiere', { jaar: eerste })})` : ''}{taal ? `, ${taal}` : ''}{k.votes != null ? `, ${tr('match.votesShort', { count: k.votes, n: k.votes >= 1000 ? `${Math.round(k.votes / 1000)}k` : k.votes })}` : ''}</span>
                    {regie?.length > 0 && <span className="my">{tr('match.regie', { namen: regie.join(', ') })}</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        {/* Bij een serie ligt Hoort niet op mijn filmlijst voor de hand */}
        {serie && <button className="btn" onClick={geenFilm}>{tr('match.notAFilm')}</button>}
        {huidige?.id && <button className={serie ? 'btn ghost' : 'btn'} onClick={klopt}><Check size={14} /> {tr('match.thisIsRight')}</button>}
        <button className="btn ghost" onClick={volgende}>{tr('match.skip')} <ArrowRight size={14} /></button>
        {!serie && <button className="btn ghost" style={{ color: 'var(--dot-o)' }} onClick={geenFilm}>{tr('match.notAFilm')}</button>}
      </div>
    </div>
  );
}
