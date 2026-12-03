import { bijgestuurd, onzeker as groteCorrectie } from './bijsturen.js';
import { mcOpTien } from './metacritic.js';

// Het TMDB-cijfer waarmee de tool rekent. Sinds versie 6.5 is dat het
// bijgestuurde cijfer (lib/bijsturen.js): het TMDB-cijfer min wat het naar
// verwachting te hoog staat voor zijn leeftijd, aantal stemmen, taal en
// genre. Dat verving een reeks losse regels die maar een derde van de
// opgeblazen cijfers vingen, met veel vals alarm.
//
// Twijfel blijft er bij twee soorten films:
//   - de correctie is groot (0,8 of meer): nieuwe films met weinig stemmen,
//     Spaanstalig, een 8+ van een jonge film. Daar zitten de door fans of
//     bots opgeblazen cijfers (Succubus, Colony);
//   - met de details erbij, drie signalen die na het bijsturen nog steeds
//     vaker mis zijn (gemeten op dezelfde 6408 films, IMDb als meetlat):
//       onmogelijk  een 9 of hoger bij minder dan 2000 stemmen
//       lijsten     een 7,8 of hoger, maar nauwelijks in lijsten van TMDB-
//                   gebruikers (Gabriel's Inferno)
//       streaming   nooit in bioscoop of op een festival, een 7,5 of hoger,
//                   en weinig lijsten
// Zo'n film heet onzeker: Voor jou en de zaal vragen er IMDb bij (als dat
// kan), en zonder IMDb krijgt hij geen voorsprong door zijn cijfer.

export function signaal(f) {
  const vote = f?.vote ?? 0;
  const votes = f?.votes ?? 0;
  if (vote >= 9 && votes > 0 && votes < 2000) return 'onmogelijk';
  if (f?.lijsten == null || votes < 100) return null;
  const verhouding = Math.log10(Math.max(1, f.lijsten)) / Math.log10(votes);
  if (vote >= 7.8 && verhouding < 0.6) return 'lijsten';
  if (f.bios === false && vote >= 7.5 && verhouding < 0.7) return 'streaming';
  return null;
}

// Heeft dit cijfer een tweede mening nodig?
export const onzeker = (f) => groteCorrectie(f) || !!signaal(f);
// Moet de tool IMDb erbij vragen? Precies dan.
export const vraagImdb = onzeker;

// Het cijfer waarmee de match (taste.js matchScore) rekent, overal hetzelfde:
// het cijfer van de tool (bijgestuurd, met IMDb en Metacritic als die er
// zijn), en een onzeker cijfer zonder tweede mening telt als neutraal. Dan
// ook geen leeftijdsscheefheid (onbetrouwbaar). Voor jou doet in
// scoorKandidaten hetzelfde, met daarbij het signaal van een verdachte reeks.
//   f: { vote, votes, year, lang, genre_ids/genres, imdb?, mc?, ext? }
export function matchCijfer(f) {
  const o = beoordeelCijfer(f);
  if (o.ongetoetst) return { vote: NEUTRAAL_CIJFER, onbetrouwbaar: true };
  return { vote: o.cijfer ?? f?.vote ?? null, onbetrouwbaar: false };
}

// Het cijfer waarmee een onzekere film meetelt als er geen tweede mening is:
// het neutrale vertrekpunt van de match (zelfde als de prior in taste.js)
export const NEUTRAAL_CIJFER = 6.2;

// De tweede mening: IMDb, en Metacritic als dat er is (op dezelfde schaal,
// lib/metacritic.js). Met een tweede mening rekent de tool met het
// gemiddelde van IMDb, Metacritic en het bijgestuurde TMDB-cijfer: de
// ShutterScore (lib/pick.js appScore). Ligt het bijgestuurde cijfer een punt
// of meer boven IMDb, dan telt TMDB niet mee (oneens; Succubus: 7,3
// bijgestuurd, IMDb 4,7).
export const IMDB_MARGE = 1;

const gemiddeld = (xs) => Math.round((xs.reduce((a, v) => a + v, 0) / xs.length + Number.EPSILON) * 10) / 10;

//   f: { vote, votes, year, lang, genre_ids/genres, lijsten?, bios?,
//        imdb?, mc? } (IMDb en Metacritic ook in f.ext)
//   reeksVerdacht: een ander deel van dezelfde reeks is verdacht
//   bijsturen: false rekent met het kale TMDB-cijfer (alleen de signalen
//   wekken dan twijfel); voor de meetlat
// Geeft { cijfer: het cijfer om mee te rekenen (null zonder enig cijfer),
//   tmdb: het TMDB-deel (bijgestuurd), telt: of TMDB meetelt,
//   opgeblazen: 'oneens' als IMDb het rechtzette, ongetoetst: onzeker en
//   geen IMDb, bevestigd: onzeker maar IMDb bevestigde het }
export function beoordeelCijfer(f, { reeksVerdacht = false, bijsturen = true } = {}) {
  const tmdb = f?.vote ? (bijsturen ? bijgestuurd(f) : f.vote) : null;
  const imdb = f?.imdb ?? f?.ext?.imdb ?? null;
  const mc = f?.mc ?? f?.ext?.mc ?? null;
  const anderen = [imdb, mc != null ? mcOpTien(mc) : null].filter((v) => v != null);
  const twijfel = tmdb != null && (reeksVerdacht || (bijsturen ? onzeker(f) : !!signaal(f)));
  const oneens = tmdb != null && imdb != null && tmdb - imdb >= IMDB_MARGE;
  const telt = tmdb != null && !oneens;
  const delen = telt ? [...anderen, tmdb] : anderen;
  return {
    cijfer: delen.length ? gemiddeld(delen) : null,
    tmdb,
    telt,
    opgeblazen: oneens ? 'oneens' : null,
    ongetoetst: twijfel && imdb == null,
    bevestigd: twijfel && imdb != null && !oneens,
  };
}
