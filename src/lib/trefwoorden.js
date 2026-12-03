// Thema's (TMDB-trefwoorden) op het scherm. TMDB kent ze alleen in het
// Engels ("coming of age", "nonlinear timeline"). In het Engels tonen we ze
// zoals ze zijn; in het Nederlands vertaald, en een trefwoord zonder
// vertaling laten we weg: liever geen reden dan een kale Engelse.
import { getLang } from './i18n.js';

const NL = {
  'coming of age': 'opgroeien', 'semi autobiographical': 'deels autobiografisch', autobiography: 'autobiografie',
  heartbreak: 'liefdesverdriet', gangster: 'gangsters', mafia: 'maffia', loneliness: 'eenzaamheid', grief: 'rouw',
  mourning: 'rouw', 'nonlinear timeline': 'niet-lineair verteld', 'dark comedy': 'zwarte komedie', satire: 'satire',
  surrealism: 'surrealisme', surreal: 'surrealisme', 'neo-noir': 'neo-noir', 'film noir': 'film noir', dystopia: 'dystopie',
  'time travel': 'tijdreizen', 'artificial intelligence': 'kunstmatige intelligentie', alien: 'buitenaards leven',
  space: 'de ruimte', 'outer space': 'de ruimte', 'road trip': 'roadtrip', 'road movie': 'roadmovie', summer: 'zomer',
  childhood: 'jeugd', youth: 'jeugd', memory: 'herinneringen', nostalgia: 'nostalgie', 'loss of loved one': 'verlies',
  loss: 'verlies', 'dysfunctional family': 'disfunctioneel gezin', divorce: 'scheiding', marriage: 'huwelijk',
  infidelity: 'ontrouw', adultery: 'overspel', 'unrequited love': 'onbeantwoorde liefde', 'first love': 'eerste liefde',
  'forbidden love': 'verboden liefde', 'love triangle': 'liefdesdriehoek', 'falling in love': 'verliefd worden',
  lgbt: 'lhbti', 'gay theme': 'homothema', 'lesbian relationship': 'lesbische liefde', 'gay relationship': 'homoliefde',
  queer: 'queer', transgender: 'transgender', 'coming out': 'uit de kast komen', identity: 'identiteit',
  'self-discovery': 'zelfontdekking', 'search for identity': 'zoeken naar jezelf', existentialism: 'existentialisme',
  philosophy: 'filosofie', religion: 'religie', faith: 'geloof', catholicism: 'katholicisme', spirituality: 'spiritualiteit',
  war: 'oorlog', 'world war ii': 'Tweede Wereldoorlog', 'world war i': 'Eerste Wereldoorlog', 'vietnam war': 'Vietnamoorlog',
  'cold war': 'Koude Oorlog', holocaust: 'Holocaust', nazi: "nazi's", 'nazi germany': 'nazi-Duitsland', resistance: 'verzet',
  politics: 'politiek', 'political thriller': 'politieke thriller', dictatorship: 'dictatuur', revolution: 'revolutie',
  protest: 'protest', immigration: 'immigratie', immigrant: 'migranten', refugee: 'vluchtelingen', racism: 'racisme',
  'class differences': 'klassenverschil', 'social class': 'klassenverschil', poverty: 'armoede', 'working class': 'arbeidersklasse',
  'slice of life': 'het gewone leven', 'everyday life': 'het dagelijks leven', 'urban life': 'stadsleven',
  countryside: 'platteland', 'rural area': 'platteland', village: 'dorpsleven', farm: 'boerderij', nature: 'natuur',
  dog: 'honden', cat: 'katten', horse: 'paarden', music: 'muziek', musician: 'muzikanten', jazz: 'jazz', band: 'bands',
  singer: 'zangers', dance: 'dans', dancer: 'dansers', dancing: 'dans', ballet: 'ballet', art: 'kunst', artist: 'kunstenaars',
  painter: 'schilders', painting: 'schilderkunst', photography: 'fotografie', photographer: 'fotografen', writer: 'schrijvers',
  novelist: 'schrijvers', poet: 'dichters', poetry: 'poëzie', filmmaking: 'filmmaken', 'film in film': 'film in een film',
  'film making': 'filmmaken', hollywood: 'Hollywood', actor: 'acteurs', actress: 'actrices', theater: 'theater', theatre: 'theater',
  fashion: 'mode', food: 'eten', cooking: 'koken', chef: 'koks', restaurant: 'restaurants', sports: 'sport', sport: 'sport',
  boxing: 'boksen', football: 'voetbal', 'soccer': 'voetbal', basketball: 'basketbal', crime: 'misdaad', heist: 'een kraak',
  robbery: 'overvallen', 'bank robbery': 'bankoverval', detective: 'detectives', investigation: 'onderzoek', police: 'politie',
  'police corruption': 'corrupte politie', corruption: 'corruptie', 'drug dealer': 'drugsdealers', 'drug addiction': 'drugsverslaving',
  addiction: 'verslaving', alcoholism: 'alcoholisme', prison: 'gevangenis', revenge: 'wraak', 'serial killer': 'seriemoordenaars',
  psychopath: 'psychopaten', kidnapping: 'ontvoering', hitman: 'huurmoordenaars', assassin: 'huurmoordenaars',
  survival: 'overleven', isolation: 'isolement', paranoia: 'paranoia', 'mental illness': 'psychische ziekte',
  depression: 'depressie', suicide: 'zelfmoord', psychological: 'psychologisch', 'psychological thriller': 'psychologische thriller',
  'psychological drama': 'psychologisch drama', obsession: 'obsessie', madness: 'waanzin', hallucination: 'hallucinaties',
  ghost: 'geesten', 'haunted house': 'spookhuizen', supernatural: 'bovennatuurlijk', witch: 'heksen', vampire: 'vampiers',
  zombie: 'zombies', monster: 'monsters', 'folk horror': 'folkhorror', 'body horror': 'bodyhorror', slasher: 'slashers',
  'fairy tale': 'sprookjes', magic: 'magie', mythology: 'mythologie', 'teenage girl': 'tienermeisjes', 'teenage boy': 'tienerjongens',
  'high school': 'de middelbare school', school: 'school', teacher: 'leraren', student: 'studenten', university: 'de universiteit',
  college: 'de universiteit', 'boarding school': 'kostschool', 'male friendship': 'mannenvriendschap',
  'female friendship': 'vriendschap tussen vrouwen', siblings: 'broers en zussen', twins: 'tweelingen', motherhood: 'moederschap',
  fatherhood: 'vaderschap', parenthood: 'ouderschap', pregnancy: 'zwangerschap', 'single mother': 'alleenstaande moeders',
  'single father': 'alleenstaande vaders', 'grandparent grandchild relationship': 'grootouders en kleinkinderen',
  'old age': 'ouderdom', aging: 'ouder worden', elderly: 'ouderen', illness: 'ziekte', cancer: 'kanker',
  'terminal illness': 'terminale ziekte', disability: 'een handicap', hospital: 'het ziekenhuis', doctor: 'artsen',
  melancholy: 'melancholie', regret: 'spijt', redemption: 'verlossing', forgiveness: 'vergeving', guilt: 'schuld',
  secret: 'geheimen', 'family secrets': 'familiegeheimen', betrayal: 'verraad', homecoming: 'thuiskomen', journey: 'een reis',
  travel: 'reizen', vacation: 'vakantie', holiday: 'vakantie', christmas: 'kerst', wedding: 'bruiloften', funeral: 'begrafenissen',
  party: 'feesten', night: 'de nacht', 'one night': 'één nacht', rain: 'regen', snow: 'sneeuw', winter: 'winter', sea: 'de zee',
  beach: 'het strand', island: 'eilanden', desert: 'de woestijn', mountain: 'de bergen', forest: 'het bos', train: 'treinen',
  car: "auto's", taxi: 'taxi', hotel: 'hotels', apartment: 'appartementen', neighbor: 'buren', technology: 'technologie',
  internet: 'internet', 'social media': 'sociale media', 'video game': 'games', computer: 'computers', robot: 'robots',
  science: 'wetenschap', scientist: 'wetenschappers', experiment: 'experimenten', pandemic: 'pandemie', virus: 'virussen',
  apocalypse: 'apocalyps', 'post-apocalyptic future': 'postapocalyptisch', 'end of the world': 'het einde van de wereld',
  'climate change': 'klimaatverandering', journalism: 'journalistiek', journalist: 'journalisten', lawyer: 'advocaten',
  courtroom: 'de rechtszaal', trial: 'een proces', justice: 'gerechtigheid', military: 'het leger', soldier: 'soldaten',
  spy: 'spionage', espionage: 'spionage', terrorism: 'terrorisme', samurai: 'samoerai', 'martial arts': 'vechtsport',
  'kung fu': 'kungfu', cowboy: 'cowboys', '19th century': '19e eeuw', 'victorian england': 'Victoriaans Engeland',
  'middle ages': 'middeleeuwen', 'ancient rome': 'het oude Rome', monarchy: 'monarchie', royalty: 'het koningshuis',
  queen: 'koninginnen', king: 'koningen', aristocracy: 'aristocratie', wealth: 'rijkdom', money: 'geld', greed: 'hebzucht',
  capitalism: 'kapitalisme', business: 'de zakenwereld', office: 'kantoor', workplace: 'de werkvloer',
  unemployment: 'werkloosheid', feminism: 'feminisme', sexism: 'seksisme', misogyny: 'vrouwenhaat',
  'toxic masculinity': 'giftige mannelijkheid', masculinity: 'mannelijkheid', 'gender roles': 'genderrollen',
  sexuality: 'seksualiteit', desire: 'verlangen', 'romantic comedy': 'romantische komedie', musical: 'musical',
  mockumentary: 'mockumentary', 'found footage': 'found footage', anthology: 'losse verhalen', experimental: 'experimenteel',
  'avant-garde': 'avant-garde', minimalism: 'minimalisme', 'slow cinema': 'slow cinema', 'long take': 'lange shots',
  'voice-over': 'voice-over', 'breaking the fourth wall': 'de vierde wand doorbreken', 'twist ending': 'een plotwending',
  'unreliable narrator': 'een onbetrouwbare verteller', flashback: 'flashbacks', conspiracy: 'samenzwering', cult: 'sektes',
  'dark fantasy': 'duistere fantasy', absurdism: 'absurdisme', absurd: 'het absurde', parody: 'parodie', slapstick: 'slapstick',
  'stop motion': 'stop-motion', 'hand drawn animation': 'handgetekende animatie', 'coming-of-age': 'opgroeien',
  'mother daughter relationship': 'moeders en dochters', 'father son relationship': 'vaders en zonen',
  'father daughter relationship': 'vaders en dochters', 'mother son relationship': 'moeders en zonen',
  'family relationships': 'familiebanden', friendship: 'vriendschap', love: 'liefde', jealousy: 'jaloezie', death: 'de dood',
  'small town': 'een klein stadje', murder: 'moord', violence: 'geweld', 'based on true story': 'een waargebeurd verhaal',
  'based on novel or book': 'een boekverfilming', biography: 'een levensverhaal', teenager: 'tieners', 'period drama': 'kostuumdrama',
  'woman director': 'een regisseuse', 'independent film': 'onafhankelijke film', 'black and white': 'zwart-wit',
  'silent film': 'stomme film', anime: 'anime', remake: 'een remake', sequel: 'een vervolg',
};

// Plaatsen ("tokyo, japan") met een Nederlandse naam; de rest schrijven we
// met een hoofdletter zoals hij is
const PLAATS = {
  tokyo: 'Tokio', berlin: 'Berlijn', moscow: 'Moskou', vienna: 'Wenen', lisbon: 'Lissabon', brussels: 'Brussel',
  copenhagen: 'Kopenhagen', athens: 'Athene', venice: 'Venetië', naples: 'Napels', prague: 'Praag', warsaw: 'Warschau',
  'hong kong': 'Hongkong', beijing: 'Peking', seoul: 'Seoel', 'mexico city': 'Mexico-Stad', paris: 'Parijs', rome: 'Rome',
  london: 'Londen', 'new york city': 'New York', japan: 'Japan', france: 'Frankrijk', italy: 'Italië', germany: 'Duitsland',
  spain: 'Spanje', iran: 'Iran', india: 'India', china: 'China', 'south korea': 'Zuid-Korea', mexico: 'Mexico',
  ireland: 'Ierland', scotland: 'Schotland', england: 'Engeland', russia: 'Rusland', poland: 'Polen', greece: 'Griekenland',
  turkey: 'Turkije', africa: 'Afrika', belgium: 'België', netherlands: 'Nederland', amsterdam: 'Amsterdam',
  'soviet union': 'de Sovjet-Unie', 'east germany': 'Oost-Duitsland', usa: 'Amerika',
};
const hoofdletter = (s) => s.replace(/(^|[\s-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

export function themaNaam(naam) {
  const s = String(naam || '').trim();
  if (!s) return null;
  if (getLang() !== 'nl') return s;
  const k = s.toLowerCase();
  if (NL[k]) return NL[k];
  const decennium = k.match(/^(1[89]|20)(\d)0s$/);
  if (decennium) return +k.slice(0, 4) < 2000 ? `jaren ${k.slice(2, 4)}` : `jaren ${k.slice(0, 4)}`;
  const eeuw = k.match(/^(\d{1,2})(st|nd|rd|th) century$/);
  if (eeuw) return `${eeuw[1]}e eeuw`;
  // "tokyo, japan": de plaats
  const plaats = k.split(',')[0].trim();
  if (PLAATS[plaats]) return PLAATS[plaats];
  if (k.includes(',')) return hoofdletter(plaats);
  return null;
}

// Andersom: de Engelse trefwoorden achter een Nederlands woord ("rouw" geeft
// grief en mourning), zonder hoofdletters en accenten. Eerst wat precies zo
// heet, dan wat ermee begint ("oorlog" vindt ook "oorlogsfilm" niet, wel
// "oorlog"). In het Engels typ je de trefwoorden zelf.
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export function engelsVoor(tekst) {
  const q = plat(tekst).replace(/^(de|het|een) /, '');
  if (q.length < 3) return [];
  const exact = []; const begin = [];
  Object.entries(NL).forEach(([en, nl]) => {
    // zonder lidwoord: "een kraak", "de ruimte"
    const n = plat(nl).replace(/^(de|het|een) /, '');
    if (n === q) exact.push(en);
    else if (n.startsWith(q)) begin.push(en);
  });
  return [...exact, ...begin].filter((en) => plat(en) !== q);
}

// Een gevonden trefwoord als keuze: vertaald, met het Engels erachter zodat
// "rouw (grief)" en "rouw (mourning)" niet hetzelfde lijken
export function onderwerpLabel(naam) {
  const vertaald = themaNaam(naam);
  return vertaald && vertaald.toLowerCase() !== String(naam).toLowerCase() ? `${vertaald} (${naam})` : naam;
}

// Een lijst thema's voor op het scherm: vertaald, zonder dubbele, hooguit max
export function themaNamen(namen, max = Infinity) {
  const uit = [];
  (namen || []).forEach((n) => {
    const t = themaNaam(n);
    if (t && !uit.includes(t) && uit.length < max) uit.push(t);
  });
  return uit;
}
