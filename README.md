# ShutterBox

Can't decide what to watch tonight? Load your Letterboxd watchlist and let the
tool pick. By mood, together with friends (veto rounds and brackets), or
weighted by score and your own taste profile.

Everything runs in your browser, and your data stays on your device. A few
optional features use a small server; see Privacy for exactly what they send.

## Features

- **The guided tour**: Guide, top right, walks you through the tool in seven
  short chapters, from loading your export to the house vote and sync. Each
  chapter keeps to the essentials, with "More about this" when you want the
  details. The light falls on the real button, the examples use your own
  films (or the demo list), and you can let the tour show you or tap it
  yourself. It leaves no trace by itself: a real pick or a real house
  is your choice, and it never erases anything. Search it ("export", "code", "sync"), or tap
  How does this work? next to the cards with the most setup.
- **Tonight**: the box office. Choose a mood ("short evening", "hidden gem"),
  see how many films are in the pot, decide what goes on the table (length,
  genres, language, period, score, your streaming services) and pick. Your
  film gets a trailer, then its ticket slides out of the box office. Above
  it, the main feature: one feature film a day from your list, chosen on a
  score you can trust and your taste, with the reason and a short film to
  go before it. A smart
  mode favours higher-rated films and avoids recent picks. You can also pick
  from your own Letterboxd lists.
- **Archive**: your watchlist, watch history and tickets, filtered with a
  sentence ("show drama from the '90s, up to 120 minutes") and laid out per
  decade, with scores and streaming availability for your region.
- **Programme**: recommendations from outside your list, based on a taste
  profile built from your own ratings. Plus a full search engine over the
  TMDB catalogue.
- **Movie night**: pick together. Pass-the-phone veto rounds, where the
  lights go down and every film first gets a trailer (shots, title card,
  story, cast, scores, projector sound), or a bracket tournament. Decide
  what goes on the table first: no short films, a maximum length, genres
  you're in the mood for or rather skip, language, period, score. Load a
  friend's watchlist to play on your overlap.
- **For us**: everyone opens a link on their own phone, their taste is scored
  there, and the tool picks the film the whole group will like.
- **House vote**: one screen is the cinema, everyone votes on their own phone
  with a four-letter code or by scanning the QR code. Everyone picks a 1st
  and 2nd genre, the smart pick puts five films from the list on the table
  plus three recommendations from outside it, the room watches their YouTube
  trailers, and everyone picks a 1st and 2nd film. Ties settle themselves.
  The host chooses how the room plays (a genre round or straight to the
  films, how many films, how many recommendations, whether guests may
  nominate a film of their own, closing by hand), and guests can let their
  own Letterboxd count: films someone has seen are left out and the room's
  taste weighs in. Optional, in three guided steps, or one tap on a phone
  that already knows you. During the trailers every phone shows which one
  is playing and you can vote early; afterwards everyone takes the ticket
  home, to keep in their own ticket box or share as an image.
- **Tickets**: every pick prints a cinema ticket. Once you have really
  watched it (logged on Letterboxd, answered the tool, or rated it), the stub
  is torn off and goes into your ticket box, with a film year to share.
  Films the tool helped you find count too.
- **Letterboxd live**: enter your Letterboxd username and the tool reads your
  public diary, so a film you log shows up within minutes.
- **Yearbook**: your taste, read from your list. Genres, decades, directors,
  your watching rhythm, and how obscure you really are.
- **Just arrived**: films from your list that recently landed on your
  streaming services.
- **Sync** between your laptop, computer and phone, encrypted on your device.
- Multiple profiles on one device: housemates each get their own
  watchlist, history and taste profile.
- Fully bilingual (Dutch/English), streaming region selectable, installable
  as an app, JSON backup and restore.

## New in version 6

Version 6 gets the tool ready to be hosted for everyone.

- **A new name**: ShutterBox, with the ShutterScore as its own score. Your
  list, tickets and settings move along by themselves, and if you already
  used the tool, it tells you once.
- **Every screen has its own address** (`#archive`, `#programme`,
  `#movie-night`, `#yearbook`, `#setup`), so Back, bookmarks and shared
  links work.
- **Movie night asks how you choose**: on the couch with one phone, in the
  room with a screen and everyone's phone, or by link, each at home.
- **Lighter to load**: a guest who scans the QR code loads only the voting
  screen, and everyone loads only their own language. After the first
  visit, the installed app also starts without a network.
- **What went wrong**: Setup lists what failed in the background, on this
  device only, ready to copy when you ask for help.
- **A fairer ShutterScore** (6.1): Metacritic is first converted to the same
  scale as IMDb and TMDB, so a film no longer drops just because critics
  score out of a hundred. The score is the same for everyone (the adjustable
  recipe is gone), and with fewer than a thousand votes behind it, it says
  "provisional".
- **Reliable reloads** (6.2): a new Letterboxd export now also brings your
  diary along, whether you load the ZIP or the loose files. Setup shows how
  old your watchlist is and asks first when an export is older, or from
  another account. Films that Letterboxd live found since then stay, and
  sync keeps a new export on one device and a fresh log on another.
- **A better wrong-film finder** (6.2): it searches in the year Letterboxd
  gives, shows the director and the original title, and lets you search
  for another title. "This one is right" is remembered, short films are no
  longer suspect, films you only rated are checked too, and fetching the
  film data again keeps what you linked yourself and your scores.
- **TV series and festival years** (6.2.1): Letterboxd also lists
  miniseries, which TMDB keeps with its TV shows. The tool now recognises
  them instead of linking a film with the same name, keeps them out of the
  pot, and lists the ones on your watchlist in Setup. A film whose first
  screening (often a festival) falls in the year Letterboxd gives is no
  longer flagged.
- **Your genres on the table** (6.2.1): in the lobby of the house vote, the
  host can put any genre with at least three films in the pot on the table,
  such as Family, instead of only the eight biggest.
- **Read about a film while you vote** (6.3): in the house vote, For us and
  Remote, tap a film (or the i on its poster) for the story, the director,
  the cast and the trailer. Your vote stays as it was.
- **In your own language** (6.3): with the tool in Dutch, genres, themes and
  the story of a film are Dutch too: in the box office, the archive, the
  yearbook (countries as well), the reasons in For you and the house vote.
  The Dutch story comes from TMDB wherever it has one.
- **Film data by itself** (6.3): new films on your watchlist get their film
  data without a button, and when some don't come through, the tool says so
  and Setup lists them.
- **Smaller fixes** (6.3): undo the last veto, a label for TV series in the
  archive, For you no longer names the same film behind every reason, films
  you linked yourself travel along with sync, and the footer says plainly
  what goes through the server.
- **Ready to host** (6.3): the Worker reads its own site from `SITE_URL` and
  `ALLOWED_ORIGINS`, turns away requests from other sites and can use the
  rate limiting of Cloudflare; the app takes its Worker address from
  `VITE_PROXY_URL` when it is built. The house vote asks the Worker less
  often while everyone waits in the lobby. See `worker/README.md`.
- **Your stars, read your way** (6.4): if you give stars more generously or
  more strictly than most people, For you takes that into account. For a
  generous rater a 4★ no longer counts as a film you liked; for a strict one
  a 2★ is no longer a letdown. Your 5★ stays your best film, and your stars
  themselves stay as they are. The yearbook says how For you reads yours.
- **Hearts, rewatches and recent taste** (6.4): films you gave a heart on
  Letterboxd (from the ZIP export) and films you watched again count too,
  and what you watched or rated in recent years weighs more than what you
  saw long ago.
- **Less pull towards famous films** (6.4): a film that turns up next to
  almost all of your films says little about you and counts for less, and
  the top of For you gets the same mix of well-known and lesser-known films
  as your favourites.
- **The other makers** (6.4): besides directors, For you looks at the
  writers, cinematographers, composers and lead actors of your favourites,
  with a row such as "Shot by ...".
- **Measure each part** (6.4): in the yearbook, "What does each part add?"
  turns these parts off one at a time and counts how many hidden favourites
  For you still finds. The measurement also shows well-known and
  lesser-known favourites apart.
- **The screen of the house vote** (6.4): tap a film on the big screen for
  the story, the director and the trailer, as on the phones.
- **A high score from few votes has to prove itself** (6.4.1): below 1000
  votes, a TMDB score of 7 or more is an average of whoever happened to
  vote, often fans. For you and the house vote now ask IMDb for every such
  film (with an OMDb key), not only for the ones that already looked
  suspect; when TMDB is one and a half points or more above IMDb, IMDb
  counts. Without IMDb, such a score from the last three years gives no
  head start in For you, and the house vote leaves the film out. Older
  small films keep their score. What a film page fetches from IMDb now
  counts in For you straight away, and the page of the film in Tonight gets
  its IMDb score too.
- **Lighter on the servers** (6.4.2): when TMDB or the Worker says it is
  busy, the tool waits as long as asked and gives up after three tries
  instead of knocking forever. Sync writes at most once every five minutes
  per device while you use it, and once when you leave the tab. A film page
  reuses the scores For you already saved, so it does not ask OMDb again.
- **A quieter house vote** (6.4.3): the screen and the phones still check
  every three or four seconds right after something changes, but slow down
  to once every eight seconds while nothing happens. A new round starts fast
  again. An evening costs the server about a third fewer requests.
- **TMDB scores, adjusted** (6.5): a study of 6,408 films set the TMDB score
  next to the IMDb score. TMDB is mostly honest, but predictably too high
  for new films, films with few votes, Spanish-language films, horror and
  family films, and too low for dramas and documentaries. The tool now
  corrects for that before a TMDB score counts: in the ShutterScore, For
  you, the house vote and Search. Ranked this way, the order matches IMDb
  far better (0.80 to 0.88), and among films scoring 7.3 or more the share
  of weak films (below 6.5 on IMDb) drops from 7% to 2%. Where the
  correction is large, or a film is barely on anyone's lists or never
  reached a cinema, the score is uncertain: For you and the house vote ask
  IMDb first and give it no head start without. On screen, TMDB still
  shows TMDB's own number; the ShutterScore appears from two sources on.
- **Search by best score** (6.5): sorts on the adjusted score instead of
  TMDB's raw average, needs at least 100 votes unless you set your own
  minimum, and fetches three TMDB pages at a time. An uncertain score without
  IMDb gets a question mark and sorts after the certain ones. A minimum
  score applies to the adjusted score. The separate "ShutterScore (after
  loading)" sort is gone: best score does that now.

## New in version 5

Version 5 turns the tool into a cinema around your watchlist.

- **The cinema**: a dark design where the posters and the film on screen
  carry the page.
- **The box office and your tickets**: every pick prints a real cinema
  ticket, and what you really watched goes into your ticket box, with your
  film year to share.
- **For you**: recommendations from beyond your list, in rows with a
  reason, tuned on your own ratings.
- **Movie night**: trailers with sound before the veto, and one card for
  what goes on the table.
- **For us, Letterboxd live and sync**: choose together on everyone's
  taste, see your diary come in by itself, keep your devices in step.
- **Calm messages**: no more browser pop-ups.
- **A premiere**: the first time you open version 5, your ticket is torn at
  the door and a trailer of your own time with the tool plays.

## Getting started

New here? The first time you open the tool, it offers a guided tour. It is
always under Guide, top right.

1. Export your Letterboxd data: Letterboxd → Settings → Data → Export.
   You get a ZIP. Drop the whole thing onto the tool.
2. That's it. Posters, scores and streaming info work out of the box.
3. Optional: add free [OMDb keys](https://www.omdbapi.com/apikey.aspx) in
   Setup for IMDb, Rotten Tomatoes and Metacritic scores (1000 films per day
   per key; the tool rotates through multiple keys automatically). Don't
   forget the activation link in the confirmation email.

## Privacy

Your watchlist, ratings and history live in your browser. There are no
accounts, no analytics and no tracking. A few features go through a small
server (a Cloudflare Worker, see `worker/`), and each one sends only what it
needs:

- **Film data**: TMDB requests run through it, so you don't need an API key.
  It forwards them and stores nothing.
- **Letterboxd live**: only your Letterboxd username, to read your public
  diary feed.
- **For us and remote voting**: the films on the table, the names you enter,
  and for For us one score per film, worked out on each phone. Never your
  export or your ratings. Deleted after 24 hours.
- **House vote**: the names you enter, your votes, the films guests
  nominate (title, year, TMDB id), and the genres and films on the table. A guest who lets their Letterboxd count sends, per film the
  screen sets out, only: seen or not, on their watchlist or not, and a
  score for how well it fits. Never the export or the ratings; those stay
  on the phone. Deleted after 12 hours.
- **Sync** (off until you turn it on): your data is encrypted on your device
  with a secret code before it is sent. The server only holds unreadable
  data.

Moving between versions? Browser storage is tied to the web address. Use
Setup → Export everything (JSON) on the old version and Restore backup on
the new one. This also applies when you switch from a local file to the
hosted site.

## Development

```bash
npm install
npm run dev        # dev server
npm test           # test suite in tests/ (vitest + jsdom + fake-indexeddb)
npm run lint       # ESLint
npm run build      # the hosted site, in dist/
npm run build:los  # everything in one HTML file, in dist-los/index.html
```

The hosted build is split into files: a guest loads only their own screen,
and everyone loads only their own language. On install, the service worker
stores every file listed in `bestanden.json`, so the installed app starts
offline after the first visit. `build:los` makes one self-contained HTML
file to open without a server or pass along. Pushes to `main` deploy to
GitHub Pages via Actions; lint and tests must pass first. Needs Node 20.19+
or 22.12+.

The name lives in `src/lib/merk.js` (plus `index.html` and
`public/manifest.webmanifest`, which the browser reads before the app
starts). Storage uses its own neutral prefix, so a new name never moves
anyone's data.

## The Worker

The `worker/` folder contains the Cloudflare Worker behind the TMDB proxy,
Letterboxd live, For us, remote voting, house votes and sync. See `worker/README.md` for
what it does, what it keeps and how to run your own. Without it, the tool
asks each user for their own free TMDB key.

## Credits

Fan-made tool, not affiliated with Letterboxd. This product uses the TMDB API
but is not endorsed or certified by TMDB. Streaming availability comes from
TMDB/JustWatch data and may differ. Licensed under MIT.

---

## Nederlands

Geen zin om te kiezen wat je vanavond kijkt? Laad je Letterboxd-watchlist en
laat de tool kiezen. Op mood, samen met vrienden (veto-rondes en brackets),
of gewogen op score en je eigen smaakprofiel. Alles draait in je browser en
je gegevens blijven op je apparaat. Een paar functies gaan via een kleine
server (Letterboxd live, Voor ons, de zaalstemming, sync); onder Privacy
staat precies wat ze versturen. Sync versleutelt alles eerst op je eigen
apparaat.

Zaalstemming: één scherm is de zaal, iedereen stemt op de eigen telefoon met
een code van vier letters of via de QR-code. Iedereen kiest een 1e en 2e
genre, de slimme pick legt vijf films van de lijst op tafel plus drie
aanraders van buiten (gekozen op wat er op tafel ligt, de genrestemming en
je smaak, en niet twee van hetzelfde soort), de zaal kijkt de trailers en
iedereen kiest een 1e en 2e film. Gelijkspel lost zichzelf op. De gastheer
kiest hoe de zaal speelt (ook of gasten zelf een film mogen voordragen), en
gasten kunnen hun eigen Letterboxd laten meetellen: wat iemand al zag gaat
eruit en de smaak van de zaal weegt mee. Het hoeft niet; wie het wil, doet
het in drie stappen, of met één tik op een telefoon die je al kent. Je
export blijft op je telefoon. Tijdens de trailers zie je op je telefoon
welke er draait en kun je alvast stemmen, en na afloop gaat iedereen naar
huis met het kaartje: te bewaren in de eigen kaartjesdoos of te delen als
plaatje.

Nieuw in 6.4: Voor jou leest je sterren zoals jij ze geeft. Geef je ruimer
dan de meeste mensen, dan telt een 4★ niet meer als een film die je goed
vond; ben je strenger, dan is een 2★ geen tegenvaller meer. Je 5★ blijft je
beste film, en je sterren zelf blijven zoals ze zijn; het jaarboek zegt hoe
Voor jou de jouwe leest. Je hartjes op Letterboxd (uit de ZIP-export) en de
films die je opnieuw keek tellen mee, en wat je de laatste jaren keek of
beoordeelde weegt zwaarder dan wat lang geleden is. Een film die naast
bijna al je films opduikt, zegt weinig over jou en telt minder, en de top
van Voor jou krijgt dezelfde mix van bekend en minder bekend als je
favorieten. Naast regisseurs kijkt Voor jou ook naar de schrijvers,
cameramensen, componisten en hoofdrolspelers van je favorieten, met een rij
als "Geschoten door ...". In het jaarboek zet "Wat levert elk onderdeel op?"
deze onderdelen een voor een uit en telt hoeveel verborgen favorieten Voor
jou dan nog terugvindt; de meting laat bekende en minder bekende favorieten
apart zien. En op het grote scherm van de zaal tik je nu ook een film aan
voor het verhaal, de regie en de trailer.

Nieuw in 6.4.1: een hoog cijfer van weinig stemmen moet zich bewijzen.
Onder de 1000 stemmen is een TMDB-cijfer van 7 of hoger het gemiddelde van
wie toevallig stemde, vaak fans. Voor jou en de zaal vragen voor elke zo'n
film IMDb erbij (met een OMDb-sleutel), niet alleen voor films die al
verdacht leken; ligt TMDB anderhalve punt of meer boven IMDb, dan telt
IMDb. Zonder IMDb geeft zo'n cijfer van de laatste drie jaar geen
voorsprong in Voor jou, en laat de zaal de film weg. Oudere kleine films
houden hun cijfer. Wat een filmpagina van IMDb ophaalt, telt nu meteen mee
in Voor jou, en de pagina van de film bij Vanavond krijgt zijn IMDb-cijfer
ook.

Nieuw in 6.4.2: zuiniger met de servers. Zegt TMDB of de Worker dat het
druk is, dan wacht de tool zo lang als gevraagd en stopt na drie pogingen,
in plaats van eindeloos opnieuw te kloppen. Sync schrijft hooguit eens per
vijf minuten per apparaat terwijl je bezig bent, en een keer als je het
tabblad verlaat. Een filmpagina hergebruikt de scores die Voor jou al
bewaarde en vraagt OMDb niet opnieuw.

Nieuw in 6.4.3: een stillere zaal. Het scherm en de telefoons kijken vlak na
een verandering nog steeds om de drie of vier seconden, maar gaan steeds
trager kijken zolang er niets gebeurt, tot eens per acht seconden. Een
nieuwe ronde begint weer snel. Een zaalavond kost de server zo ongeveer een
derde minder verzoeken.

Nieuw in 6.5: het TMDB-cijfer bijgestuurd. Een onderzoek op 6408 films
zette het TMDB-cijfer naast dat van IMDb. TMDB is meestal eerlijk, maar
staat voorspelbaar te hoog bij nieuwe films, films met weinig stemmen,
Spaanstalige films, horror en familiefilms, en te laag bij drama's en
documentaires. De tool rekent dat nu weg voordat een TMDB-cijfer meetelt:
in de ShutterScore, Voor jou, de zaal en Zoeken. Zo komt de volgorde veel
beter overeen met IMDb (0,80 naar 0,88), en tussen de films met een 7,3 of
hoger zakt het aandeel zwakke films (onder de 6,5 bij IMDb) van 7% naar 2%.
Is de correctie groot, of staat de film nauwelijks in lijsten of draaide
hij nooit in de bioscoop, dan is het cijfer onzeker: Voor jou en de zaal
vragen eerst IMDb en geven zonder IMDb geen voorsprong. In beeld blijft
TMDB het eigen cijfer van TMDB; de ShutterScore verschijnt vanaf twee
bronnen. Zoeken op beste score ordent nu op het bijgestuurde cijfer in
plaats van het kale TMDB-gemiddelde, vraagt minstens 100 stemmen (tenzij
je zelf een minimum kiest) en haalt drie TMDB-pagina's tegelijk. Een
onzeker cijfer zonder IMDb krijgt een vraagteken en komt na de zekere, en
een minimumscore geldt voor het bijgestuurde cijfer. De aparte sortering
"ShutterScore (na laden)" is daarin opgegaan.

Nieuw in 6.3: tijdens het samen kiezen, in de zaal, bij Voor ons en Op
afstand, tik je een film aan (of het i-tje op de poster) en lees je waar hij
over gaat, wie hem regisseerde en wie erin speelt, met de trailer erbij. Je
stem blijft zoals hij was. Staat de tool in het Nederlands, dan zijn genres,
thema's en het verhaal van een film dat ook: bij de kassa, in het archief,
in het jaarboek (landen ook), bij de redenen in Voor jou en in de zaal. Het
Nederlandse verhaal komt van TMDB, waar dat er is. Nieuwe films op je
watchlist krijgen vanzelf hun filmdata, en lukt dat bij een paar niet, dan
zegt de tool het en staan ze onder Setup. Verder: de laatste veto maak je
ongedaan, series in het archief krijgen een label, Voor jou noemt niet meer
achter elke reden dezelfde film, wat je zelf koppelde gaat mee met sync, en
de voettekst zegt eerlijk wat er via de server gaat. Wie de tool zelf wil
hosten: de Worker leest zijn site uit SITE_URL en ALLOWED_ORIGINS, weigert
verzoeken van andere sites en kan de rate limiting van Cloudflare
gebruiken, en de app neemt het adres van de Worker uit VITE_PROXY_URL bij
het bouwen. De zaal vraagt de Worker minder vaak om de stand terwijl
iedereen in de lobby wacht. Zie worker/README.md.

Nieuw in 6.2: je Letterboxd-export opnieuw laden werkt nu zoals het hoort.
Je dagboek komt mee, of je nu de ZIP laadt of de losse bestanden. Setup
laat zien van wanneer je watchlist is, en vraagt het eerst als een export
ouder is of van een ander account. Wat Letterboxd live sindsdien vond,
blijft staan, en sync houdt een nieuwe export op het ene apparaat en een
nieuwe log op het andere allebei vast. Verkeerde films opsporen zoekt in
het jaar dat Letterboxd noemt, met de regisseur en de originele titel
erbij, en je kunt zelf op een andere titel zoeken. Deze klopt onthoudt de
tool, korte films zijn niet langer verdacht, ook films die je alleen
beoordeelde komen langs, en de filmdata opnieuw ophalen laat staan wat je
zelf koppelde en je scores.

Nieuw in 6.2.1: Letterboxd neemt ook miniseries op, en die staan bij TMDB
tussen de series. De tool herkent ze nu, in plaats van er een film met
dezelfde naam aan te koppelen. Ze komen niet in de pot, en Setup laat zien
welke er op je watchlist staan. Een film die in het jaar van Letterboxd zijn
eerste vertoning had, vaak op een festival, geldt niet meer als twijfelgeval.
En in de lobby van de zaalstemming kan de gastheer zelf genres op tafel
leggen, zoals Familie: elk genre met minstens drie films in de pot, niet
alleen de grootste acht.

Nieuw in 6.1: een eerlijkere ShutterScore. Metacritic rekent de tool eerst
om naar dezelfde schaal als IMDb en TMDB, zodat een film niet meer zakt
alleen omdat critici op honderd punten rekenen. De score is voor iedereen
hetzelfde (het instelbare recept is weg), en zitten er nog geen duizend
stemmen achter, dan staat er voorlopig bij.

Nieuw in 6.0: de tool heet voortaan ShutterBox, en de eigen score de
ShutterScore. Je lijst, kaartjes en instellingen gaan vanzelf mee, en wie
de tool al gebruikte, hoort het één keer. Elk scherm heeft een eigen adres
(#archive, #setup, ...), zodat Terug en bladwijzers werken. Bij Filmavond
kies je eerst hoe jullie kiezen: op de bank met één telefoon, in de zaal
met een scherm en ieders telefoon, of met een link, ieder thuis. Een gast
die de QR-code scant, laadt alleen het stemscherm, en iedereen alleen de
eigen taal. Na het eerste bezoek start de geïnstalleerde app ook zonder
netwerk. En onder Setup staat wat er op de achtergrond misging, om mee te
sturen als je hulp vraagt.

Nieuw in 5.8: de hoofdfilm van vanavond kiest slimmer, op een betrouwbaar
cijfer en je smaak, nooit meer een korte film (die staat eronder als
voorfilm), en met afwisseling over de dagen. En de rondleiding is dunner.
Onder Uitleg, rechtsboven, neemt de tool je in zeven korte hoofdstukken mee,
van je export laden tot de zaalstemming en sync. Elk hoofdstuk houdt het bij
de kern; onder Meer hierover staat de rest. Het licht valt op de echte knop, de
voorbeelden komen uit je eigen films (of de demo-lijst), en je laat het
voordoen of tikt het zelf. Uit zichzelf laat hij geen sporen na: een echte
pick of een echte zaal is je eigen keuze, en wissen doet hij nooit. Zoek erin ("export", "code",
"sync"), of tik op Hoe werkt dit? bij de kaarten met de meeste opzet. Wie
de tool voor het eerst opent, krijgt hem aangeboden.

Versie 5 maakt er een bioscoop van: een kassa met echte kaartjes, een
kaartjesdoos voor wat je echt keek, Voor jou, trailers bij de filmavond,
Voor ons, Letterboxd live en sync. Wie versie 5 voor het eerst opent,
krijgt een première.

Snel starten: exporteer je data op Letterboxd (Settings → Data → Export) en
sleep de ZIP de tool in. Posters, scores en streaminginfo werken meteen.
Wil je ook IMDb-, Rotten Tomatoes- en Metacritic-scores, haal dan gratis
OMDb-sleutels op via Setup. Vergeet de activatielink in de bevestigingsmail
niet.

Stap je over van de lokale versie naar de site? Je data verhuist niet
vanzelf mee. Maak op de oude versie een back-up via Setup → Exporteer alles
(JSON) en zet die op de nieuwe versie terug via Herstel back-up.
