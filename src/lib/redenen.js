// De hoofdreden waarom een film in Voor jou staat, in één zin: via welke
// route kwam hij binnen. Gedeeld door de kaart en het snelbeoordeelscherm.
import { themaNamen } from './trefwoorden.js';

export function hoofdreden(r, tr, seededOnRatings = true) {
  const oeuvreBron = (r.bronnen || []).find((b) => b.startsWith('oeuvre:'));
  if (oeuvreBron) return tr('verken.fromOeuvre', { name: oeuvreBron.slice(7) });
  if (r.seeds?.length) {
    const names = `${r.seeds.slice(0, 2).join(tr('verken.and'))}${r.seeds.length > 2 ? tr('verken.andOthers', { count: r.seeds.length - 2 }) : ''}`;
    // Hele zinnen per taal (Engels heeft een andere woordvolgorde)
    if (r.bronnen.includes('vergelijkbaar') && !r.bronnen.includes('aanbevolen')) return tr('verken.redenLijkt', { names });
    if (r.bronnen.includes('aanbevolen') && seededOnRatings) return tr('verken.redenHoog', { names });
    return tr('verken.redenLijst', { names, count: r.seeds.length });
  }
  // Via een andere maker van je favorieten: schrijver, camera, muziek, acteur
  if (r.maker) return tr(`verken.fromMaker${hoofdletter(r.maker.rol)}`, { name: r.maker.naam });
  const themas = themaNamen(r.viaTheme, 3);
  if (themas.length) return tr('verken.foundOnThemes', { themes: themas.join(', ') });
  return tr('verken.viaProfile');
}

const hoofdletter = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

// De kop van een rij in Voor jou: "Omdat je X hoog waardeerde", "Meer van Y",
// "Over politie, detectives en platteland" (een gewone opsomming in de taal
// van de app). Een eigen rij heet zoals je hem noemde.
export function rijTitel(rij, tr, lang = 'nl') {
  switch (rij.type) {
    case 'top': return tr('verken.rowTop');
    case 'seed': return tr('verken.rowSeed', { name: rij.naam });
    case 'oeuvre': return tr('verken.rowOeuvre', { name: rij.naam });
    case 'maker': return tr(`verken.rowMaker${hoofdletter(rij.rol)}`, { name: rij.naam });
    case 'parels': return tr('verken.rowGems');
    case 'canon': return tr('verken.rowCanon');
    case 'lijst': return tr('verken.rowLijst', { lijst: tr(`verken.lijst${hoofdletter(rij.lijst)}`) });
    case 'thema': {
      const th = themaNamen(rij.themas, 3);
      return th.length ? tr('verken.rowTheme', { themes: new Intl.ListFormat(lang, { type: 'conjunction' }).format(th) }) : tr('verken.rowThemePlain');
    }
    case 'bubbel': return tr('verken.rowBubble');
    case 'dienst': {
      const d = rij.diensten || [];
      return tr('verken.rowServices', { services: d.length > 2 ? `${d.slice(0, 2).join(', ')} +${d.length - 2}` : d.join(tr('verken.and')) });
    }
    case 'eigen': return rij.naam;
    default: return tr('verken.rowProfile');
  }
}

// Hoe vaak dezelfde favoriet in één rij als reden mag terugkomen, voordat
// een andere reden (een andere favoriet, een thema) voorgaat
const ZELFDE_MAX = 2;

// De korte reden onder een tegel: wat de rij-kop nog niet zegt. In Top voor
// jou wordt dat "Lijkt op Aftersun" of "Van Kore-eda"; in "Meer van Y" zeggen
// we niet nog eens "van Y" maar op welke favoriet hij lijkt. Geen goede reden:
// null (liever niets dan een vage reden).
//   gebruikt: een Map die de rij meegeeft (favoriet -> hoe vaak al genoemd),
//   zodat niet elke tegel "Lijkt op Mulholland Drive" zegt
export function kortReden(r, rij, tr, gebruikt = null) {
  const regisseur = (r.bronnen || []).find((b) => b.startsWith('oeuvre:'))?.slice(7);
  const rijRegisseur = rij?.type === 'oeuvre' ? rij.naam
    : (rij?.type === 'eigen' && rij.rij?.basis === 'maker' ? rij.rij.maker?.naam : null);
  if (regisseur && regisseur !== rijRegisseur) return tr('verken.kortVan', { name: regisseur });
  const seeds = (r.seeds || []).filter((s) => !(rij?.type === 'seed' && s === rij.naam));
  const keer = (s) => gebruikt?.get(s) || 0;
  // De minst genoemde favoriet eerst; bij gelijkspel de volgorde van de film
  const seed = [...seeds].sort((a, b) => keer(a) - keer(b))[0];
  const thema = rij?.type !== 'thema' ? themaNamen([...(r.gedeeldeThemas || []), ...(r.viaTheme || [])], 1)[0] : null;
  // In "Omdat je X hoog waardeerde" botst "Lijkt op Y" met de kop: daar gaat
  // een thema voor, en heet een andere favoriet "Lijkt ook op Y"
  const inSeedRij = rij?.type === 'seed';
  if (seed && !inSeedRij && (keer(seed) < ZELFDE_MAX || !thema)) {
    gebruikt?.set(seed, keer(seed) + 1);
    return tr('verken.kortLijktOp', { name: seed });
  }
  if (thema) return tr('verken.kortOver', { thema });
  if (seed && inSeedRij && keer(seed) < ZELFDE_MAX) {
    gebruikt?.set(seed, keer(seed) + 1);
    return tr('verken.kortLijktOokOp', { name: seed });
  }
  // Een andere maker, als de rij die zelf niet al noemt, en niet onder elke
  // tegel ("Muziek: Joe Hisaishi" in heel "Meer van Hayao Miyazaki")
  const makerSleutel = r.maker ? `maker:${r.maker.naam}` : null;
  if (r.maker && !(rij?.type === 'maker' && rij.naam === r.maker.naam) && keer(makerSleutel) < ZELFDE_MAX) {
    gebruikt?.set(makerSleutel, keer(makerSleutel) + 1);
    return tr(`verken.kortMaker${hoofdletter(r.maker.rol)}`, { name: r.maker.naam });
  }
  return null;
}
