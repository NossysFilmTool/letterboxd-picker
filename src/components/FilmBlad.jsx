import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../lib/i18n.js';
import { IMG, fetchDetailById, resolveFilm, effectiveTmdbKey, genreNaam, plotVan } from '../lib/tmdb.js';

// Het filmblad: even lezen waar een film over gaat, zonder de stemming te
// verlaten. Voor gasten die samen kiezen (de zaal, Voor ons, Op afstand):
// zij hebben geen eigen filmdata, dus het blad haalt verhaal, regie en
// trailer op (via de proxy, op het TMDB-nummer of anders op titel en jaar).
// Schuift van onderen open, net als de la bij Vanavond.
//   film: { key, name, year, poster?, id?, runtime?, trailer? (YouTube-id) }
const opgehaald = new Map(); // per film één keer per bezoek

function haalDetail(film) {
  const sleutel = film.id || film.key;
  if (!opgehaald.has(sleutel)) {
    const key = effectiveTmdbKey('');
    const vraag = !key ? Promise.resolve(null)
      : film.id ? fetchDetailById(film.id, key)
        : resolveFilm({ key: film.key, name: film.name, year: film.year }, key);
    opgehaald.set(sleutel, vraag.then((m) => (m?.id ? m : null)).catch(() => {
      opgehaald.delete(sleutel); // een volgende keer opnieuw proberen
      throw new Error('MISLUKT');
    }));
  }
  return opgehaald.get(sleutel);
}

export default function FilmBlad({ film, onSluit }) {
  const { t: tr } = useT();
  const kopId = useId();
  const ref = useRef(null);
  const sluitRef = useRef(onSluit);
  sluitRef.current = onSluit;
  const [m, setM] = useState(null);
  const [stand, setStand] = useState('laden'); // laden | klaar | mislukt

  useEffect(() => {
    let weg = false;
    setStand('laden');
    setM(null);
    haalDetail(film)
      .then((d) => { if (!weg) { setM(d); setStand('klaar'); } })
      .catch(() => { if (!weg) setStand('mislukt'); });
    return () => { weg = true; };
  }, [film.id, film.key]); // eslint-disable-line react-hooks/exhaustive-deps -- een andere film, een ander blad

  useEffect(() => {
    const toets = (e) => { if (e.key === 'Escape') sluitRef.current(); };
    window.addEventListener('keydown', toets);
    const oud = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    ref.current?.focus();
    return () => { window.removeEventListener('keydown', toets); document.body.style.overflow = oud; };
  }, []);

  const poster = m?.poster || film.poster;
  const runtime = m?.runtime || film.runtime;
  const trailer = m?.trailer || (film.trailer ? `https://www.youtube.com/watch?v=${film.trailer}` : null);
  const plot = plotVan(m);
  const gegevens = [film.year, runtime ? tr('filmblad.minuten', { n: runtime }) : null, ...(m?.genres || []).slice(0, 3).map(genreNaam)].filter(Boolean);

  return createPortal(
    <>
      <div className="kassa-la-achter" aria-hidden="true" onClick={onSluit} />
      <div ref={ref} tabIndex={-1} className="kassa-la filmblad" role="dialog" aria-modal="true" aria-labelledby={kopId}>
        <span className="kassa-la-greep" aria-hidden="true" />
        <div className="filmblad-kop">
          {poster && <img className="filmblad-poster" src={IMG(poster, 'w185')} alt="" />}
          <div className="filmblad-tekst">
            <h2 id={kopId} className="filmblad-titel">{film.name}</h2>
            {gegevens.length > 0 && <p className="filmblad-sub">{gegevens.join(' · ')}</p>}
            {m?.director && <p className="filmblad-sub">{tr('filmblad.regie', { naam: m.director })}</p>}
            {m?.cast?.length > 0 && <p className="filmblad-sub">{tr('filmblad.met', { namen: m.cast.slice(0, 3).join(', ') })}</p>}
          </div>
        </div>
        <p className="filmblad-plot" role="status">
          {stand === 'laden' ? tr('filmblad.laden')
            : stand === 'mislukt' ? tr('filmblad.mislukt')
              : plot || tr('filmblad.geenVerhaal')}
        </p>
        <div className="filmblad-knoppen">
          {trailer && <a className="btn" href={trailer} target="_blank" rel="noreferrer">{tr('filmblad.trailer')}</a>}
          <button type="button" className="btn primary" onClick={onSluit}>{tr('filmblad.sluit')}</button>
        </div>
      </div>
    </>,
    document.body,
  );
}
