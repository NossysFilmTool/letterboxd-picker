// Bekendheid: hoeveel mensen een film beoordeelden (TMDB-stemmen). De
// aanbevelingen van TMDB trekken naar bekende films: die worden het meest
// bekeken, dus duiken ze overal op. Twee remmen daarop:
//   - alomtegenwoordig: een kandidaat die bij bijna al je films opduikt,
//     zegt weinig over jou en telt minder zwaar mee
//   - kalibreren: de top van Voor jou krijgt dezelfde mix van bekend en
//     onbekend als je eigen favorieten. Wie van bekende films houdt, krijgt
//     bekende films; wie diep graaft, krijgt diepe.
// Puur, zodat de app en de meetlat precies hetzelfde doen.

// Vijf bakken op TMDB-stemmen: een handvol, weinig, middel, veel, iedereen
export const GRENZEN = [300, 1500, 6000, 25000];
const B = GRENZEN.length + 1;
export const bakVan = (votes) => {
  let i = 0;
  while (i < GRENZEN.length && (votes || 0) >= GRENZEN[i]) i++;
  return i;
};

// Een verborgen parel: weinig stemmen voor zijn leeftijd. Oudere films
// verzamelden op TMDB veel minder stemmen (Late Spring ~700, Amarcord ~1.500,
// tegen tienduizenden voor een bekende nieuwe film); daar ligt de grens lager.
// Zonder jaar: het midden.
export const parelGrens = (year) => (!year ? 800 : year < 1980 ? 300 : year < 2000 ? 500 : year < 2015 ? 900 : 1200);
export const isVerborgen = (votes, year) => votes != null && votes <= parelGrens(year);

// De mix van je favorieten (minstens tien met een aantal stemmen), anders null
export function doelVerdeling(votesLijst) {
  const v = (votesLijst || []).filter((x) => x > 0);
  if (v.length < 10) return null;
  const tel = Array(B).fill(0);
  v.forEach((x) => { tel[bakVan(x)]++; });
  return tel.map((t) => t / v.length);
}

// Hoe zwaar een kandidaat telt naar hoe vaak hij opduikt bij al je films:
// tot 3% van je films is gewoon, daarboven telt hij minder (bij 12% half).
// Pas met minstens dertig films met aanbevelingen.
export function alomtegenwoordig(meta) {
  const df = new Map();
  let n = 0;
  Object.values(meta || {}).forEach((m) => {
    if (!m?.recs?.length) return;
    n++;
    m.recs.forEach((r) => df.set(r.id, (df.get(r.id) || 0) + 1));
  });
  if (n < 30) return () => 1;
  return (id) => {
    const aandeel = (df.get(id) || 0) / n;
    return aandeel > 0.03 ? Math.sqrt(0.03 / aandeel) : 1;
  };
}

// De gesorteerde lijst zo herschikken dat de eerste `n` films qua bekendheid
// lijken op `doel`, zonder ver af te dwalen van de volgorde: we kiezen alleen
// uit de eerste `ruimte` keer n films, en binnen een bak blijft de volgorde.
// `gewicht` bepaalt hoe zwaar de mix weegt tegen de plek in de lijst. De
// afstand telt keer het aantal gekozen films: anders zou één film meer of
// minder bij film veertig bijna niets meer uitmaken en schoof alleen de
// bovenkant. Zo schuift een film hooguit een stuk of tien plekken op.
export function kalibreer(gesorteerd, doel, { n = 50, gewicht = 0.15, ruimte = 3 } = {}) {
  if (!doel || gesorteerd.length < 2 || n < 2) return gesorteerd;
  const m = Math.min(gesorteerd.length, n * ruimte);
  const poel = gesorteerd.slice(0, m).map((f, i) => ({ f, s: 1 - i / m, b: bakVan(f.votes), weg: false }));
  const tel = Array(B).fill(0);
  // Kullback-Leibler: hoe ver de mix tot nu toe van het doel af ligt
  const afstand = (k) => {
    let som = 0;
    for (let j = 0; j < B; j++) {
      if (!doel[j]) continue;
      const q = 0.99 * (tel[j] / k) + 0.01 * doel[j];
      som += doel[j] * Math.log(doel[j] / q);
    }
    return som;
  };
  const gekozen = [];
  for (let k = 1; k <= Math.min(n, m); k++) {
    let beste = -1;
    let besteScore = -Infinity;
    // per bak alleen de eerste die nog vrij is: binnen een bak blijft de volgorde
    const gezienBak = new Set();
    for (let i = 0; i < poel.length; i++) {
      const p = poel[i];
      if (p.weg || gezienBak.has(p.b)) continue;
      gezienBak.add(p.b);
      tel[p.b]++;
      const score = (1 - gewicht) * p.s - gewicht * k * afstand(k);
      tel[p.b]--;
      if (score > besteScore) { besteScore = score; beste = i; }
    }
    if (beste < 0) break;
    poel[beste].weg = true;
    tel[poel[beste].b]++;
    gekozen.push(poel[beste].f);
  }
  const ids = new Set(gekozen.map((f) => f.id));
  return [...gekozen, ...gesorteerd.filter((f) => !ids.has(f.id))];
}
