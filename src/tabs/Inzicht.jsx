import { useMemo, useState } from 'react';
import { History, X, Sparkles } from 'lucide-react';
import Winner from '../components/Winner.jsx';
import { buildTaste } from '../lib/taste.js';
import { GENRES, genreLabel, genreNaam, getRegion } from '../lib/tmdb.js';
import { themaNamen } from '../lib/trefwoorden.js';
import { meetlat, meetOnderdelen, STANDAARD_OPTIES } from '../lib/kandidaten.js';
import { favorietVanaf, tegenvallerTot } from '../lib/oordeel.js';
import { verzamelVoorbeelden, leerEnToets, watGeleerd } from '../lib/model.js';
import { useLS } from '../lib/storage.js';

function BarList({ items, color, max }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {items.map(([label, n]) => (
        <div className="bar-row" key={label}>
          <span className="bar-label">{label}</span>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(n / max) * 100}%`, background: color }} /></div>
          <span className="bar-num">{n}</span>
        </div>
      ))}
    </div>
  );
}

const top = (counter, n) => Object.entries(counter).sort((a, b) => b[1] - a[1]).slice(0, n);
// Een landcode (FR) als naam (Frankrijk), in de taal van de tool
const landNaam = (code, lang) => {
  try { return new Intl.DisplayNames([lang], { type: 'region' }).of(code) || code; } catch { return code; }
};
import { useT, esc, decimaal } from '../lib/i18n.js';
import HoeWerktDit from '../components/HoeWerktDit.jsx';

export default function Inzicht({ app }) {
  const { t: tr, lang } = useT();
  const { watchlist, meta, ratings, ratedFilms, shortlist, skipped, history, seenSet, diary } = app;

  // Kijkritme uit het Letterboxd-dagboek: telling per maand, laatste 12 maanden.
  const ritme = useMemo(() => {
    if (!diary?.length) return null;
    const nu = new Date();
    const maanden = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(nu.getFullYear(), nu.getMonth() - i, 1);
      maanden.push({ y: d.getFullYear(), m: d.getMonth(), count: 0 });
    }
    let herkijk = 0;
    diary.forEach((e) => {
      const d = new Date(e.watchedDate);
      if (Number.isNaN(d.getTime())) return;
      const slot = maanden.find((x) => x.y === d.getFullYear() && x.m === d.getMonth());
      if (slot) { slot.count += 1; if (e.rewatch) herkijk += 1; }
    });
    const totaal = maanden.reduce((n, x) => n + x.count, 0);
    if (!totaal) return null;
    const piek = maanden.reduce((a, b) => (b.count > a.count ? b : a));
    const maandNaam = (m, y) => { try { return new Intl.DateTimeFormat(lang, { month: 'long' }).format(new Date(y, m, 1)); } catch { return `${m + 1}`; } };
    return { maanden, totaal, herkijk, piekNaam: maandNaam(piek.m, piek.y), max: Math.max(...maanden.map((x) => x.count)) };
  }, [diary, lang]);

  const [sel, setSel] = useState(null);

  const openPick = (h) => {
    const film = watchlist.find((f) => f.key === h.key) || { key: h.key, name: h.name, year: h.year, uri: '' };
    setSel(film);
    app.ensureDetail(film);
    app.freshenProviders(h.key);
  };

  const stats = useMemo(() => {
    const genres = {}; const decades = {}; const directors = {}; const countries = {};
    let runtimeSum = 0; let runtimeN = 0; let voteSum = 0; let voteN = 0;
    watchlist.forEach((f) => {
      const m = meta[f.key];
      if (f.year) { const d = `${Math.floor(f.year / 10) * 10}s`; decades[d] = (decades[d] || 0) + 1; }
      if (!m) return;
      m.genres?.forEach((g) => { genres[g] = (genres[g] || 0) + 1; });
      if (m.director) directors[m.director] = (directors[m.director] || 0) + 1;
      if (m.country) countries[m.country] = (countries[m.country] || 0) + 1;
      if (m.runtime) { runtimeSum += m.runtime; runtimeN++; }
      if (m.vote) { voteSum += m.vote; voteN++; }
    });
    const ratingVals = Object.values(ratings);
    return {
      genres: top(genres, 8).map(([g, n]) => [genreNaam(g), n]),
      decades: Object.entries(decades).sort((a, b) => a[0].localeCompare(b[0])),
      directors: top(directors, 5).filter(([, n]) => n > 1),
      countries: top(countries, 5).map(([c, n]) => [landNaam(c, lang), n]),
      avgRuntime: runtimeN ? Math.round(runtimeSum / runtimeN) : null,
      avgVote: voteN ? decimaal((voteSum / voteN).toFixed(1)) : null,
      avgOwn: ratingVals.length ? decimaal((ratingVals.reduce((a, b) => a + b, 0) / ratingVals.length).toFixed(2)) : null,
      ratingCount: ratingVals.length,
      totalHours: runtimeN ? Math.round((runtimeSum / runtimeN) * watchlist.length / 60) : null,
    };
  }, [watchlist, meta, ratings, lang]);

  
  // De meetlat van Voor jou: draait lokaal op wat al gecachet is
  const [oeuvres] = useLS('oeuvres', {});
  const [makerOeuvres] = useLS('makerOeuvres', {});
  const [kandDetails] = useLS('kandDetails', {});
  const [meting, setMeting] = useState(null);
  const actiefModel = app.smaakModel?.aan ? app.smaakModel : null;
  // Wat de meetlat en het leren nodig hebben: je eigen sterren (de motor
  // rekent ze zelf om, lib/oordeel.js), je hartjes, je dagboek en de caches
  const meetData = () => ({
    watchlist, meta, ratedFilms: ratedFilms || [], ratings: ratings || {}, seenSet, oeuvres, makerOeuvres, details: kandDetails, regio: getRegion(),
    likes: app.likes || [], diary: app.diary || [],
  });
  const meet = () => setMeting(meetlat({ ...meetData(), model: actiefModel }));
  // Wat levert elk onderdeel op? Telkens één uit, de rest gelijk
  const [onderdelen, setOnderdelen] = useState(null); // { bezig: { n, totaal, wat } } of de uitkomst
  const meetElkOnderdeel = async () => {
    if (onderdelen?.bezig) return;
    setOnderdelen({ bezig: { n: 0, totaal: 1, wat: null } });
    try {
      const uit = await meetOnderdelen(meetData(), {
        model: actiefModel,
        onVoortgang: (n, totaal, wat) => setOnderdelen({ bezig: { n, totaal, wat } }),
      });
      setOnderdelen(uit);
      if (uit.genoeg) setMeting(uit.basis);
    } catch {
      setOnderdelen(null);
    }
  };

  // Fase 8: leren van je beoordelingen. Dezelfde rondes als de meetlat, dus
  // een paar seconden rekenwerk; tussen de rondes krijgt het scherm lucht.
  const [leren, setLeren] = useState(null); // { n, totaal } tijdens het leren
  const [leerMelding, setLeerMelding] = useState(null);
  const leerSmaak = async () => {
    if (leren) return;
    setLeerMelding(null);
    setLeren({ n: 0, totaal: 1 });
    try {
      const data = { ...meetData(), shortlist: shortlist || [], skipped: skipped || [] };
      const v = await verzamelVoorbeelden(data, { onVoortgang: (n, totaal) => setLeren({ n, totaal }) });
      if (!v.genoeg) { setLeerMelding(tr('inzicht.meetTeWeinig', { count: v.favorieten })); return; }
      const m = leerEnToets(v.records);
      if (!m) { setLeerMelding(tr('inzicht.leerTeWeinig')); return; }
      app.setSmaakModel(m);
      setMeting(null); // een oude meting gold voor de vorige rangschikking
    } finally {
      setLeren(null);
    }
  };
  const geleerd = app.smaakModel?.toets ? app.smaakModel : null;
  const fmtDatum = (ms) => { try { return new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'long' }).format(new Date(ms)); } catch { return ''; } };

  const smaak = useMemo(() => {
    const tp = buildTaste({ watchlist, ratedFilms: app.motorRatedFilms || ratedFilms || [], meta, shortlist: shortlist || [], skipped: skipped || [], idf: STANDAARD_OPTIES.idf, profielUitFavorieten: STANDAARD_OPTIES.profielFav });
    const lblFromEn = (en) => { const gg = GENRES.find((x) => x.en === en); return gg ? genreLabel(gg) : en; };
    const g = Object.entries(tp.genres).map(([en, v]) => [lblFromEn(en), v]).sort((a, b) => b[1] - a[1]);
    const d = Object.entries(tp.decades).sort((a, b) => b[1] - a[1]);
    return {
      sterk: tp.sterk,
      houdtVan: g.filter(([, v]) => v > 0.25).slice(0, 4),
      houdtNietVan: g.filter(([, v]) => v < -0.25).slice(-3).reverse(),
      tijdperk: d[0] && d[0][1] > 0.3 ? `${d[0][0]}s` : null,
      themes: themaNamen((tp.topThemes || []).map((x) => x.name), 5),
      nietEngels: tp.nietEngels,
      medianVotes: tp.medianVotes,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- de genre- en themanamen volgen de taal
  }, [watchlist, ratedFilms, meta, shortlist, skipped, lang]);

  if (!watchlist.length) {
    return (
      <div>
        <h1 className="page-title">{tr('inzicht.title')}</h1>
        <div className="empty card" style={{ marginTop: 20 }}>
          <p className="big">{tr('inzicht.empty')}</p>
          <p>{tr('inzicht.emptyHint')}</p>
        </div>
      </div>
    );
  }

  const maxG = stats.genres[0]?.[1] || 1;
  const maxD = Math.max(...stats.decades.map(([, n]) => n), 1);
  const unseen = watchlist.filter((f) => !seenSet.has(f.key)).length;

  const metrics = [
    [tr('inzicht.onWatchlist'), watchlist.length],
    [tr('inzicht.toWatch'), unseen],
    stats.avgRuntime ? [tr('inzicht.avgRuntime'), tr('inzicht.min', { m: stats.avgRuntime })] : null,
    stats.totalHours ? [tr('inzicht.totalTime'), tr('inzicht.hours', { h: stats.totalHours })] : null,
    stats.avgVote ? [tr('inzicht.avgTmdb'), stats.avgVote] : null,
    stats.avgOwn ? [tr('inzicht.avgOwn', { n: stats.ratingCount }), `${stats.avgOwn} ★`] : null,
  ].filter(Boolean);

  return (
    <div>
      <div className="toprow">
        <div>
          <h1 className="page-title">{tr('inzicht.title')}</h1>
          <p className="page-sub">{tr('inzicht.subtitle', { extra: stats.avgOwn ? tr('inzicht.andRatings') : '' })}</p>
        </div>
      </div>

      {sel && (
        <div style={{ marginBottom: 18 }}>
          <button className="btn ghost" style={{ marginBottom: 10 }} onClick={() => setSel(null)}><X size={14} /> {tr('common.close')}</button>
          <Winner film={sel} meta={meta[sel.key]} context={tr('inzicht.prevPick')} seen={seenSet.has(sel.key)} onToggleSeen={() => app.toggleSeen(sel.key)} />
        </div>
      )}

      {/* Eerst de getallen, dan je ritme en je smaak */}
      <div
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 18 }}
        data-uitleg="jaarboek-cijfers" data-uitleg-n={watchlist.length} data-uitleg-nog={unseen}
      >
        {metrics.map(([label, val]) => (
          <div className="card" key={label} style={{ padding: '14px 16px' }}>
            <p style={{ color: 'var(--fog-dim)', fontSize: 12 }}>{label}</p>
            <p style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, fontVariantNumeric: 'tabular-nums', marginTop: 2 }}>{val}</p>
          </div>
        ))}
      </div>

      {ritme && (
        <div className="card" style={{ marginBottom: 18 }} data-uitleg="jaarboek-ritme">
          <p className="label" style={{ marginBottom: 10 }}>{tr('inzicht.rhythm')}</p>
          <div style={{ display: 'flex', gap: 5, alignItems: 'flex-end', height: 56, marginBottom: 10 }} aria-hidden="true">
            {ritme.maanden.map((x) => (
              <div key={`${x.y}-${x.m}`} title={`${x.count}`} style={{ flex: 1, minWidth: 8, height: `${x.count ? Math.max(12, (x.count / ritme.max) * 100) : 4}%`, borderRadius: 1, background: x.count === ritme.max && x.count ? 'var(--paper)' : 'var(--line-strong)' }} />
            ))}
          </div>
          <p style={{ color: 'var(--fog)', fontSize: 13.5 }}>
            {tr('inzicht.rhythmLine', { count: ritme.totaal, month: ritme.piekNaam })}
            {ritme.herkijk ? ` · ${tr('inzicht.rewatchLine', { count: ritme.herkijk })}` : ''}
          </p>
        </div>
      )}
      <div className="card" style={{ marginBottom: 18 }} data-uitleg="jaarboek-profiel">
        <p className="label" style={{ marginBottom: 10 }}><Sparkles size={14} style={{ verticalAlign: -2 }} /> {tr('inzicht.profileTitle')}</p>
        {!smaak.sterk && (
          <p style={{ color: 'var(--fog)', fontSize: 13, marginBottom: 10 }}>
            {tr('inzicht.profileYoung')}
          </p>
        )}
        <div style={{ display: 'grid', gap: 12 }}>
          {smaak.houdtVan.length > 0 && (
            <p style={{ fontSize: 14, color: 'var(--fog)' }}>
<span dangerouslySetInnerHTML={{ __html: tr('inzicht.lovesLine', { genres: esc(smaak.houdtVan.map(([g]) => g).join(', ')) }) + (smaak.tijdperk ? tr('inzicht.lovesEra', { era: esc(smaak.tijdperk) }) : '') + '.' }} />
            </p>
          )}
          {smaak.houdtNietVan.length > 0 && (
            <p style={{ fontSize: 14, color: 'var(--fog)' }}>
<span dangerouslySetInnerHTML={{ __html: tr('inzicht.dislikesLine', { genres: esc(smaak.houdtNietVan.map(([g]) => g).join(', ')) }) }} />
            </p>
          )}
          {smaak.themes.length > 0 && (
            <p style={{ fontSize: 14, color: 'var(--fog)' }}>
<span dangerouslySetInnerHTML={{ __html: tr('inzicht.themesLine', { themes: esc(smaak.themes.join(', ')) }) }} />
            </p>
          )}
          <p style={{ fontSize: 14, color: 'var(--fog)' }} dangerouslySetInnerHTML={{ __html: tr('inzicht.langFamLine', {
            watch: smaak.nietEngels >= 0.5 ? tr('inzicht.watchMostly') : smaak.nietEngels >= 0.3 ? tr('inzicht.watchAlso') : tr('inzicht.watchMainlyEn'),
            pct: Math.round(smaak.nietEngels * 100),
            votes: smaak.medianVotes >= 1000 ? `${Math.round(smaak.medianVotes / 1000)}k` : smaak.medianVotes,
            verdict: esc(smaak.medianVotes < 2000 ? tr('inzicht.famDeep') : smaak.medianVotes < 10000 ? tr('inzicht.famMix') : tr('inzicht.famEstablished')),
          }) }} />
          {/* Hoe Voor jou je sterren leest: tegen je eigen gemiddelde (lib/oordeel.js) */}
          {app.schaal?.n >= 20 && (
            <p style={{ fontSize: 14, color: 'var(--fog)' }}>
              {tr(app.schaal.verschuiving > 0 ? 'inzicht.schaalRuim' : app.schaal.verschuiving < 0 ? 'inzicht.schaalStreng' : 'inzicht.schaalGewoon', {
                gem: decimaal(app.schaal.ruw.toFixed(1)), fav: decimaal(favorietVanaf(app.schaal)), laag: decimaal(tegenvallerTot(app.schaal) ?? 0.5),
              })}
              {(app.likes || []).length > 0 && ` ${tr('inzicht.schaalHartjes', { count: app.likes.length })}`}
            </p>
          )}
        </div>
      </div>

      <div className="card meetlat" style={{ marginBottom: 18 }}>
        <div data-uitleg="jaarboek-meten">
        <p className="label" style={{ marginBottom: 8 }}>{tr('inzicht.meetTitle')}</p>
        <p style={{ fontSize: 13.5, color: 'var(--fog)' }}>{tr('inzicht.meetUitleg')}</p>
        {meting && (
        <div data-uitleg="jaarboek-meting" data-uitleg-pct={meting.genoeg ? meting.pct : undefined}>
        {!meting.genoeg && (
          <p style={{ fontSize: 13.5, color: 'var(--fog)', marginTop: 10 }}>{tr('inzicht.meetTeWeinig', { count: meting.favorieten })}</p>
        )}
        {meting.genoeg && (
          <div style={{ marginTop: 12 }}>
            <p className="meet-score">
              <strong>{meting.pct}%</strong>
              <span>{tr('inzicht.meetResultaat', { found: meting.gevonden, total: meting.perFilm.length, top: meting.topN })}</span>
            </p>
            {meting.gevonden > 0 && (
              <p style={{ fontSize: 12.5, color: 'var(--fog-dim)', marginTop: 6 }}>
                {tr('inzicht.meetGevonden')} {meting.perFilm.filter((p) => p.positie != null && p.positie <= meting.topN).slice(0, 6).map((p) => `${p.name} (#${p.positie})`).join(', ')}
              </p>
            )}
            {meting.diagnose && (() => {
              const d = meting.diagnose;
              const n = (v) => (v == null ? '?' : Number(v).toLocaleString(lang));
              return (
                <div className="meet-diagnose">
                  <p className="label" style={{ marginBottom: 6 }}>{tr('inzicht.meetDiagnose')}</p>
                  <ul>
                    <li>{tr('inzicht.meetDekking', { fav: n(d.favorietenMetData), favTotaal: n(d.favorietenTotaal), seeds: n(d.seedsMetData), seedsTotaal: n(d.seedsTotaal) })}</li>
                    <li>{tr('inzicht.meetBereik', { inPoel: meting.inPoel, n: d.proef })}</li>
                    <li>{tr('inzicht.meetMediaan', { pos: n(d.mediaanPositie), poel: n(d.poel) })}</li>
                    <li>{tr('inzicht.meetBronnen', { recs: n(d.metAanbevelingen), sims: n(d.metVergelijkbaar), oeuvres: n(d.regisseursMetOeuvre), regisseurs: n(d.regisseurs) })}</li>
                    <li>{tr('inzicht.meetBekendheid', { top: n(d.stemmenTop), fav: n(d.stemmenFavorieten) })}</li>
                    {meting.perBekendheid && (
                      <li>{tr('inzicht.meetPerBekendheid', {
                        bekend: meting.perBekendheid.bekend.gevonden, nBekend: meting.perBekendheid.bekend.n,
                        minder: meting.perBekendheid.minder.gevonden, nMinder: meting.perBekendheid.minder.n, grens: n(meting.perBekendheid.grens),
                      })}</li>
                    )}
                  </ul>
                </div>
              );
            })()}
          </div>
        )}
        </div>
        )}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
          <button className="btn" onClick={meet} data-uitleg="jaarboek-meet-knop">{meting ? tr('inzicht.meetOpnieuw') : tr('inzicht.meetKnop')}</button>
          <button className="btn" onClick={meetElkOnderdeel} disabled={!!onderdelen?.bezig}>{tr('inzicht.ondKnop')}</button>
          <span style={{ fontSize: 12, color: 'var(--fog-dim)' }}>{actiefModel ? tr('inzicht.meetMetModel') : tr('inzicht.meetCache')}</span>
        </div>
        {onderdelen?.bezig && (
          <div style={{ marginTop: 12 }} role="status">
            <div className="progressbar"><div style={{ width: `${Math.round((100 * onderdelen.bezig.n) / onderdelen.bezig.totaal)}%` }} /></div>
            <p style={{ fontSize: 12.5, color: 'var(--fog-dim)', marginTop: 6 }}>
              {onderdelen.bezig.wat ? tr('inzicht.ondBezig', { wat: tr(`inzicht.ond_${onderdelen.bezig.wat}`) }) : tr('inzicht.ondBasis')}
            </p>
          </div>
        )}
        {onderdelen && !onderdelen.bezig && !onderdelen.genoeg && (
          <p style={{ fontSize: 13.5, color: 'var(--fog)', marginTop: 10 }}>{tr('inzicht.meetTeWeinig', { count: onderdelen.favorieten })}</p>
        )}
        {onderdelen?.genoeg && (
          <div className="meet-diagnose">
            <p className="label" style={{ marginBottom: 6 }}>{tr('inzicht.ondTitel')}</p>
            <p style={{ fontSize: 12.5, color: 'var(--fog-dim)', marginBottom: 6 }}>{tr('inzicht.ondUitleg', { top: onderdelen.basis.topN })}</p>
            <ul>
              {onderdelen.onderdelen.map((o) => (
                <li key={o.onderdeel}>
                  {tr('inzicht.ondRegel', {
                    wat: tr(`inzicht.ond_${o.onderdeel}`),
                    effect: o.verschil > 0 ? tr('inzicht.ondHelpt', { count: o.verschil })
                      : o.verschil < 0 ? tr('inzicht.ondKost', { count: -o.verschil }) : tr('inzicht.ondGelijk'),
                  })}
                </li>
              ))}
            </ul>
          </div>
        )}
        </div>

        {/* Fase 8: het geleerde model */}
        <div className="leer" data-uitleg="jaarboek-leren">
          <p className="label" style={{ marginBottom: 6 }}>{tr('inzicht.leerTitel')}</p>
          <p style={{ fontSize: 13.5, color: 'var(--fog)' }}>{tr('inzicht.leerUitleg')} <HoeWerktDit app={app} h="jaarboek" stap="leren" /></p>
          {geleerd && !leren && (() => {
            const { basis, model: mt } = geleerd.toets;
            const g = geleerd.gegevens || {};
            const lessen = watGeleerd(geleerd);
            return (
              <div style={{ marginTop: 12 }}>
                <p className="meet-score">
                  <strong>{mt.top12}</strong>
                  <span>{tr('inzicht.leerToets', { m12: mt.top12, m50: mt.top50, b12: basis.top12, b50: basis.top50, n: mt.proef })}</span>
                </p>
                <p style={{ fontSize: 13, color: geleerd.beter ? 'var(--dot-g)' : 'var(--fog)', marginTop: 6 }}>
                  {geleerd.beter ? tr('inzicht.leerBeter') : tr('inzicht.leerNietBeter')}
                </p>
                {lessen.length > 0 && (
                  <div className="meet-diagnose">
                    <p className="label" style={{ marginBottom: 6 }}>{tr('inzicht.leerWat')}</p>
                    <ul>
                      {lessen.map((l) => (
                        <li key={l.kenmerk}>{tr(l.richting === 'meer' ? 'inzicht.leerZwaarder' : 'inzicht.leerLichter', { wat: tr(`inzicht.km${l.kenmerk.charAt(0).toUpperCase()}${l.kenmerk.slice(1)}`) })}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <button
                  type="button" className={`switch-row ${geleerd.aan ? 'on' : ''}`} style={{ marginTop: 12 }}
                  onClick={() => app.setSmaakModel({ ...geleerd, aan: !geleerd.aan })} aria-pressed={!!geleerd.aan}
                >
                  <span className="switch" aria-hidden="true"><span className="knob" /></span>
                  {tr('inzicht.leerGebruik')} <span className="state">{geleerd.aan ? tr('inzicht.leerAan') : tr('inzicht.leerUit')}</span>
                </button>
                <p style={{ fontSize: 12, color: 'var(--fog-dim)', marginTop: 8 }}>
                  {/* Alleen wat er was, met het juiste meervoud: geen "1 films" of "0 lage beoordelingen" */}
                  {tr('inzicht.leerBron', {
                    datum: fmtDatum(geleerd.at),
                    delen: new Intl.ListFormat(lang, { type: 'conjunction' }).format(
                      [['fav', g.favorieten], ['hoog', g.hoog], ['laag', g.laag], ['keuzes', (g.ja ?? 0) + (g.nee ?? 0)]]
                        .filter(([, n]) => n > 0).map(([soort, n]) => tr(`inzicht.leerDeel.${soort}`, { count: n, n })),
                    ),
                  })}
                </p>
              </div>
            );
          })()}
          {leren && (
            <div style={{ marginTop: 12 }}>
              <div className="progressbar"><div style={{ width: `${Math.round((100 * leren.n) / leren.totaal)}%` }} /></div>
              <p style={{ fontSize: 12.5, color: 'var(--fog-dim)', marginTop: 6 }}>{tr('inzicht.leerBezig', { n: leren.n, totaal: leren.totaal })}</p>
            </div>
          )}
          {leerMelding && <p style={{ fontSize: 13.5, color: 'var(--fog)', marginTop: 10 }}>{leerMelding}</p>}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 12 }}>
            <button className="btn" onClick={leerSmaak} disabled={!!leren}>{geleerd ? tr('inzicht.leerOpnieuw') : tr('inzicht.leerKnop')}</button>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }} data-uitleg="jaarboek-lijstjes">
        {stats.genres.length > 0 && (
          <div className="card">
            <p className="label" style={{ marginBottom: 12 }}>{tr('inzicht.genres')}</p>
            <BarList items={stats.genres} color="var(--paper)" max={maxG} />
          </div>
        )}
        {stats.decades.length > 0 && (
          <div className="card">
            <p className="label" style={{ marginBottom: 12 }}>{tr('inzicht.decades')}</p>
            <BarList items={stats.decades} color="var(--fog)" max={maxD} />
          </div>
        )}
        {stats.directors.length > 0 && (
          <div className="card">
            <p className="label" style={{ marginBottom: 12 }}>{tr('inzicht.directorsMulti')}</p>
            <BarList items={stats.directors} color="var(--fog)" max={stats.directors[0][1]} />
          </div>
        )}
        {stats.countries.length > 0 && (
          <div className="card">
            <p className="label" style={{ marginBottom: 12 }}>{tr('inzicht.countries')}</p>
            <BarList items={stats.countries} color="var(--fog)" max={stats.countries[0][1]} />
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="card" style={{ marginTop: 16 }} data-uitleg="jaarboek-picks">
          <p className="label" style={{ marginBottom: 12 }}><History size={13} style={{ verticalAlign: -2 }} /> {tr('inzicht.laatstePicks')}</p>
          <div style={{ display: 'grid', gap: 4 }}>
            {history.slice(0, 12).map((h, i) => (
              <button
                key={`${h.key}-${i}`} onClick={() => openPick(h)}
                style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13.5, background: 'none', border: 'none', borderBottom: i < Math.min(history.length, 12) - 1 ? '1px solid var(--line)' : 'none', padding: '6px 2px 8px', color: 'var(--paper)', textAlign: 'left', cursor: 'pointer' }}
              >
                <span>{h.name} <span style={{ color: 'var(--fog-dim)' }}>({h.year || '?'})</span>{h.context ? <span style={{ color: 'var(--fog-dim)', fontSize: 12 }}>, {h.context.toLowerCase()}</span> : null}</span>
                <span style={{ color: 'var(--fog-dim)', flexShrink: 0 }}>{new Date(h.date).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</span>
              </button>
            ))}
          </div>
        </div>
      )}

    </div>
  );
}
