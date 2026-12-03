import { useEffect, useRef, useState } from 'react';
import { Plus, X, Eye, ArrowLeft, Clapperboard, SkipForward } from 'lucide-react';
import { IMG, fetchVertaling } from '../lib/tmdb.js';
import { useT } from '../lib/i18n.js';
import { fmtScore, bronCijfer } from '../lib/pick.js';
import { hoofdreden } from '../lib/redenen.js';
import Sterren from './Sterren.jsx';

// Snel beoordelen: één film tegelijk. Rechts vegen (of pijl rechts) = wil ik
// zien, links (pijl links) = niet voor mij, pijl omlaag = weet ik niet, G =
// al gezien. Elke keuze leert het profiel meteen; de volgende film schuift
// vanzelf door omdat beoordeelde films uit de kandidaten verdwijnen.
const VEEG = 90; // pixels slepen voor een keuze

export default function SnelBeoordelen({ kandidaten, seededOnRatings, onWil, onNiet, onGezien, onSluit, tmdbKey = null }) {
  const { t: tr, lang } = useT();
  const [overgeslagen, setOvergeslagen] = useState(() => new Set());
  const [gedaan, setGedaan] = useState(0);
  const [sterrenOpen, setSterrenOpen] = useState(false);
  const [dx, setDx] = useState(0);
  const start = useRef(null);
  const film = kandidaten.find((f) => !overgeslagen.has(f.id));
  // het cijfer van de bron, niet het bijgestuurde waarmee Voor jou rekent
  const cijfer = bronCijfer(film);
  // Het verhaal in het Nederlands: de kandidaten dragen alleen TMDB's Engelse
  // tekst, dus de vertaling van de film die je ziet halen we erbij. Zonder
  // vertaling blijft het Engels staan.
  const [nlPlots, setNlPlots] = useState({});
  const filmId = film?.id;
  useEffect(() => {
    if (lang !== 'nl' || !tmdbKey || filmId == null || film?.plotNl !== undefined || filmId in nlPlots) return;
    let weg = false;
    fetchVertaling(filmId, tmdbKey)
      .then((v) => { if (!weg) setNlPlots((p) => ({ ...p, [filmId]: v.plotNl })); })
      .catch(() => { if (!weg) setNlPlots((p) => ({ ...p, [filmId]: null })); });
    return () => { weg = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filmId, lang, tmdbKey]);
  const plot = !film ? '' : lang !== 'nl' ? film.plot
    : film.plotNl || nlPlots[filmId] || (filmId in nlPlots || !tmdbKey || film.plotNl === null ? film.plot : '');

  const kies = (soort) => {
    if (!film) return;
    setDx(0);
    setSterrenOpen(false);
    if (soort === 'wil') { onWil(film); setGedaan((n) => n + 1); }
    else if (soort === 'niet') { onNiet(film); setGedaan((n) => n + 1); }
    else if (soort === 'over') setOvergeslagen((s) => new Set(s).add(film.id));
    else if (soort === 'gezien') setSterrenOpen(true);
  };
  const gezien = (n) => { setSterrenOpen(false); onGezien(film, n); setGedaan((x) => x + 1); };

  // Toetsenbord, behalve als je in een veld typt
  useEffect(() => {
    const opToets = (e) => {
      if (/input|textarea|select/i.test(e.target?.tagName || '')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); kies('wil'); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); kies('niet'); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); kies('over'); }
      else if (e.key === 'g' || e.key === 'G') kies('gezien');
      else if (e.key === 'Escape') onSluit();
    };
    window.addEventListener('keydown', opToets);
    return () => window.removeEventListener('keydown', opToets);
  });

  // Vegen met vinger of muis
  const [sleept, setSleept] = useState(false);
  const neer = (e) => {
    if (e.button != null && e.button !== 0) return;
    start.current = e.clientX;
    setSleept(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const beweeg = (e) => { if (start.current != null) setDx(e.clientX - start.current); };
  const los = () => {
    if (start.current == null) return;
    start.current = null;
    setSleept(false);
    if (dx > VEEG) kies('wil');
    else if (dx < -VEEG) kies('niet');
    else setDx(0);
  };

  return (
    <div className="snel" data-uitleg="snel" data-uitleg-toetsen="">
      <div className="snel-kop">
        <button type="button" className="btn ghost" onClick={onSluit} data-uitleg="snel-klaar"><ArrowLeft size={15} /> {tr('verken.snelKlaar')}</button>
        <span className="snel-teller">{tr('verken.snelTeller', { count: gedaan })}</span>
      </div>
      <p className="snel-uitleg">{tr('verken.snelUitleg')}</p>
      {!film ? (
        <div className="empty card"><p>{tr('verken.snelOp')}</p></div>
      ) : (
        <div className="snel-film">
          <div
            className={`snel-kaart ${sleept ? 'sleept' : ''} ${dx > VEEG / 2 ? 'naar-wil' : dx < -VEEG / 2 ? 'naar-niet' : ''}`}
            style={{ transform: dx ? `translateX(${dx}px) rotate(${dx / 30}deg)` : undefined }}
            onPointerDown={neer} onPointerMove={beweeg} onPointerUp={los} onPointerCancel={los}
          >
            <div className="snel-poster">
              {film.poster ? <img src={IMG(film.poster, 'w500')} alt={tr('common.posterAlt', { name: film.title })} draggable={false} /> : <Clapperboard size={34} strokeWidth={1.4} aria-hidden="true" />}
            </div>
            <div className="snel-info">
              <h2>{film.title}</h2>
              <p className="snel-meta meta">
                {film.year ? <span>{film.year}</span> : null}
                {film.runtime ? <span>{film.runtime} min</span> : null}
                {cijfer ? <span>{cijfer.label} {film.onbetrouwbaar ? <span className="verdacht" title={tr('verken.onzekerKort')}>{fmtScore(cijfer.waarde)}?</span> : fmtScore(cijfer.waarde)}</span> : null}
                {film.flat?.length ? <span>{tr('winner.nowOn', { p: film.flat.slice(0, 2).join(', ') })}</span> : null}
              </p>
              <p className="why">{hoofdreden(film, tr, seededOnRatings)}</p>
              {plot && <p className="snel-plot">{plot}</p>}
            </div>
          </div>
          {sterrenOpen ? (
            <div className="kaart-sterren snel-sterren">
              <span>{tr('verken.welkeSterren')}</span>
              <Sterren onKies={gezien} />
              <button type="button" className="linkbtn" onClick={() => gezien(null)}>{tr('verken.zonderSterren')}</button>
              <button type="button" className="linkbtn" onClick={() => setSterrenOpen(false)}>{tr('verken.eigenAnnuleer')}</button>
            </div>
          ) : (
            <div className="snel-knoppen">
              <button type="button" className="btn snel-niet" onClick={() => kies('niet')}><X size={16} /> {tr('verken.notForMe')}</button>
              <button type="button" className="btn ghost" onClick={() => kies('over')}><SkipForward size={15} /> {tr('verken.snelOverslaan')}</button>
              <button type="button" className="btn ghost" onClick={() => kies('gezien')}><Eye size={15} /> {tr('verken.gezienKort')}</button>
              <button type="button" className="btn green" onClick={() => kies('wil')}><Plus size={16} /> {tr('verken.snelWil')}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
