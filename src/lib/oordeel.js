// Hoe de motor van Voor jou jouw oordeel over een film leest. Je sterren
// zelf blijven zoals ze zijn (in het archief, op je kaartjes, in het
// jaarboek); dit is alleen wat de aanbevelingen, het smaakprofiel en de
// meetlat ermee doen. Elk onderdeel staat los aan of uit, zodat de meetlat
// ze een voor een kan uitzetten om te zien wat ze opleveren:
//   relatief:  je sterren tegen je eigen gemiddelde. Wie zijn sterren geeft
//              zoals de meeste mensen, merkt niets; wie duidelijk ruimer
//              geeft, krijgt voor een 4★ geen film-die-je-goed-vond meer, en
//              wie duidelijk strenger is, voor een 2★ geen tegenvaller.
//   hartjes:   een hartje op Letterboxd (likes/films.csv uit je export) duwt
//              een film omhoog, en maakt een film zonder sterren een favoriet
//   herkijken: een film die je opnieuw keek (je dagboek) ook
//   recent:    wat je de laatste jaren keek of beoordeelde, weegt zwaarder
//              dan wat lang geleden is: smaak schuift
// Puur en zonder afhankelijkheden: de app, de meetlat en het leren rekenen
// er allemaal mee.

export const OORDEEL_OPTIES = { relatief: true, hartjes: true, herkijken: true, recent: true };

// Een doorsnee-gemiddelde: ongeveer 3,5 ster. Binnen een kwart ster daarvan
// ben je doorsnee en verandert er niets; daarbuiten schuift je schaal mee.
export const MIDDEN = 3.5;
const MARGE = 0.25;
// Met weinig beoordelingen weten we je gemiddelde nog niet goed: dan trekken
// we het naar de doorsnee, alsof je er nog 15 doorsnee-sterren bij gaf
const DEMPING = 15;
const JAAR = 365.25 * 864e5;

const klem = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Je eigen schaal: je gemiddelde (gedempt) en hoeveel de motor je sterren
// verschuift. ruw: je echte gemiddelde, voor de uitleg in het jaarboek.
export function schaalVan(sterren) {
  const n = sterren.length;
  if (!n) return { gemiddeld: MIDDEN, verschuiving: 0, n: 0, ruw: null };
  const ruw = sterren.reduce((a, b) => a + b, 0) / n;
  const gemiddeld = (n * ruw + DEMPING * MIDDEN) / (n + DEMPING);
  const d = gemiddeld - MIDDEN;
  return { gemiddeld, verschuiving: Math.sign(d) * Math.max(0, Math.abs(d) - MARGE), n, ruw };
}

// Een ster op jouw schaal, zoals de motor hem leest. De uitersten blijven
// staan: bij een ruime gever blijft een 5★ zijn beste film, bij een strenge
// een ½★ zijn slechtste. Daartussen schuift het mee, rond het midden het meest.
export function relatiefCijfer(ster, schaal) {
  const v = schaal.verschuiving || 0;
  if (!v) return ster;
  let deel = 1;
  if (v > 0 && ster > MIDDEN) deel = (5 - ster) / (5 - MIDDEN);
  if (v < 0 && ster < MIDDEN) deel = (ster - 0.5) / (MIDDEN - 0.5);
  return klem(ster - v * deel, 0.5, 5);
}

// Vanaf welke ster een film een favoriet is (4,5 voor de motor), en tot welke
// ster een tegenvaller (2 voor de motor): voor de uitleg in het jaarboek
export function favorietVanaf(schaal) {
  for (const s of [3, 3.5, 4, 4.5, 5]) if (relatiefCijfer(s, schaal) >= 4.5) return s;
  return 5;
}
export function tegenvallerTot(schaal) {
  let tot = null;
  for (const s of [0.5, 1, 1.5, 2, 2.5, 3]) if (relatiefCijfer(s, schaal) <= 2) tot = s;
  return tot;
}

// Hoe zwaar een oordeel weegt naar hoe lang geleden het is: 1,2 voor wat je
// net keek, 0,9 na drie jaar, naar 0,6 voor heel oud. Zonder datum: 0,9.
// Daarna gedeeld door het gemiddelde, zodat alleen de verhouding telt.
export function tijdGewicht(datum, nu = Date.now()) {
  const t = typeof datum === 'number' ? datum : Date.parse(datum || '');
  if (!t) return 0.9;
  const jaren = Math.max(0, (nu - t) / JAAR);
  return 0.6 + 0.6 * 2 ** (-jaren / 3);
}

const laatste = (a, b) => {
  const ta = typeof a === 'number' ? a : Date.parse(a || '') || 0;
  const tb = typeof b === 'number' ? b : Date.parse(b || '') || 0;
  return ta >= tb ? a : b;
};

//   ratedFilms: [{ key, name, year, rating, datum? (ratings.csv), at? (eigen sterren) }]
//   ratings:    { key: ster } (ook voor films op je watchlist)
//   likes:      [{ key, name, year, datum? }] uit likes/films.csv
//   diary:      [{ key, name, year, watchedDate, rewatch, rating }]
// Geeft ratedFilms en ratings zoals de motor ze leest: `rating` is het
// omgerekende oordeel, `ster` je eigen ster (null bij alleen een hartje of
// herkijken), `gewicht` de tijd. Plus je schaal, voor de uitleg.
export function motorOordelen({ watchlist = [], ratedFilms = [], ratings = {}, likes = [], diary = [] } = {}, opties = OORDEEL_OPTIES, nu = Date.now()) {
  const o = { ...OORDEEL_OPTIES, ...opties };
  const basis = new Map();
  watchlist.forEach((f) => { if (ratings[f.key] != null) basis.set(f.key, { ...f, rating: ratings[f.key] }); });
  ratedFilms.forEach((f) => { if (f.rating != null) basis.set(f.key, f); });
  const schaal = schaalVan([...basis.values()].map((f) => f.rating));

  // Je dagboek per film: de laatste kijkdatum en hoe vaak je hem herkeek
  const dagboek = new Map();
  diary.forEach((d) => {
    const cur = dagboek.get(d.key) || { n: 0, herkeken: 0, datum: null, name: d.name, year: d.year };
    cur.n++;
    if (d.rewatch) cur.herkeken++;
    cur.datum = cur.datum ? laatste(cur.datum, d.watchedDate) : d.watchedDate;
    dagboek.set(d.key, cur);
  });
  const herhaald = (key) => { const d = dagboek.get(key); return d ? Math.max(d.herkeken, d.n - 1) : 0; };
  const hartjes = new Map(likes.map((l) => [l.key, l]));
  // Een hartje zegt minder bij wie bijna alles een hartje geeft
  const beoordeeldMetHartje = [...basis.keys()].filter((k) => hartjes.has(k)).length;
  const aandeel = basis.size >= 20 ? beoordeeldMetHartje / basis.size : 0.3;
  const hartBonus = 0.5 * Math.min(1, 0.3 / Math.max(aandeel, 0.01));

  const uit = new Map();
  basis.forEach((f) => {
    let r = o.relatief ? relatiefCijfer(f.rating, schaal) : f.rating;
    if (o.hartjes && hartjes.has(f.key)) r += hartBonus;
    if (o.herkijken) r += 0.25 * Math.min(2, herhaald(f.key));
    const datum = [f.datum, f.at, dagboek.get(f.key)?.datum].filter(Boolean).reduce((a, b) => laatste(a, b), null);
    uit.set(f.key, { ...f, ster: f.rating, rating: Math.min(5, r), datum });
  });
  // Films zonder sterren: een hartje maakt een favoriet, herkijken een goede film
  if (o.hartjes) {
    hartjes.forEach((l) => {
      if (uit.has(l.key)) return;
      const extra = o.herkijken ? 0.25 * Math.min(2, herhaald(l.key)) : 0;
      uit.set(l.key, { key: l.key, name: l.name, year: l.year, ster: null, rating: Math.min(5, 4 + hartBonus + extra), datum: dagboek.get(l.key)?.datum || l.datum || null, via: 'hartje' });
    });
  }
  if (o.herkijken) {
    dagboek.forEach((d, key) => {
      if (uit.has(key) || herhaald(key) < 1) return;
      uit.set(key, { key, name: d.name, year: d.year, ster: null, rating: Math.min(5, 3.75 + 0.25 * Math.min(2, herhaald(key))), datum: d.datum, via: 'herkeken' });
    });
  }

  const lijst = [...uit.values()];
  if (o.recent) {
    const ruw = lijst.map((f) => tijdGewicht(f.datum, nu));
    const gem = ruw.reduce((a, b) => a + b, 0) / (ruw.length || 1);
    lijst.forEach((f, i) => { f.gewicht = Math.round((ruw[i] / gem) * 1000) / 1000; });
  }
  return {
    ratedFilms: lijst,
    ratings: Object.fromEntries(lijst.map((f) => [f.key, f.rating])),
    schaal,
    hartjes: likes.length,
  };
}
