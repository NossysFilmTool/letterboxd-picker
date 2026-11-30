# The Worker

A few features need something a browser cannot do on its own: keep an API key
secret, read letterboxd.com, or pass data between phones. For that the tool
talks to one small Cloudflare Worker (`worker.js`). It runs on the free tier.

## What it does

| Route | Used for | What it keeps |
| --- | --- | --- |
| `/3/...` | TMDB proxy. Adds the API key server-side, so visitors need no key. | Nothing. Film details are cached at the edge for 5 minutes; searches are never cached. |
| `/lb/<username>` | Letterboxd live. Passes on the public RSS diary feed of one user. | Nothing. The feed is cached for 1 minute. |
| `/session/...` | Remote voting rounds and For us. | The films on the table, player names, votes, and for For us one score (0 to 100) per film plus whether it is on someone's watchlist or already seen. Never an export or ratings. Deleted after 24 hours. |
| `/zaal/...` | House vote: phones vote, one screen runs the evening. | Player names, their votes per round, and what the screen puts on the table (genres, up to twelve films with TMDB id, poster and trailer id, which trailer is playing, the result). Films guests nominate, if the screen allows it: TMDB id, title, year and poster, one per guest, in its own key. Only the screen can set a round, with a secret it got when it opened the house; each phone writes its own key. Guests who let their Letterboxd count: the films the screen asks about (title, year, genres, keyword ids, rating; up to 400) and, per guest, per film only seen or not, on the watchlist or not and a 0 to 100 score. Only the screen reads those. Deleted after 12 hours. |
| `/sync/<id>` | Sync between devices. | Data that each device encrypts itself (AES-GCM) with a key derived from the sync code, which never leaves the devices. The Worker cannot read it. Deleted after six months without a sync. |

## Protection

- Origin allowlist: only the site (`SITE_URL`), `localhost:5173` and any
  extra origins in `ALLOWED_ORIGINS` can call it from a browser. A request
  from another website is refused straight away, so it cannot run on your
  TMDB quota.
- Only GET requests, plus POST for `/session`, `/zaal` and `/sync`.
- A rate limit per IP address (2000 requests a minute). With the
  `RATE_LIMITER` binding (Cloudflare rate limiting, added by the deploy
  workflow) it holds per data centre for all instances together. Without it
  the Worker counts in the memory of one instance, which slows scrapers down
  rather than stopping them.
- The TMDB key exists only as a Cloudflare secret. An `api_key` sent along
  with a request is ignored.
- Writing to a sync copy needs a write key derived from the sync code; the
  Worker keeps only its SHA-256 fingerprint. A revoked code stays closed.

## Running your own

1. Get a TMDB API key (v3): themoviedb.org, Settings, API.
2. In Cloudflare: Workers & Pages, Create, Worker. Replace the sample code
   with `worker.js` and deploy.
3. Settings, Variables and Secrets: add a secret named `TMDB_KEY` holding the
   TMDB key.
4. For voting rounds, For us, house votes and sync: Storage & databases, KV, create a
   namespace, then bind it to the Worker under the name `SESSIONS`.
5. Settings, Variables: set `SITE_URL` to the address of your copy of the
   tool (for example `https://example.org/shutterbox/`). Other origins that
   may call the Worker go in `ALLOWED_ORIGINS`, separated by commas.
6. Build the tool with your Worker's address: `VITE_PROXY_URL=https://<your-worker>.workers.dev npm run build`
   (or set it as a variable for the Pages workflow). An empty
   `VITE_PROXY_URL` turns the proxy off; visitors then need their own TMDB key.
7. Optional, a firmer rate limit: add a rate limiting binding named
   `RATE_LIMITER` (limit 2000, period 60). The deploy workflow below does this.

To check it: `https://<your-worker>.workers.dev/3/movie/550` returns JSON
about Fight Club, and `/lb/<letterboxd-username>` returns the RSS feed.

When `worker.js` changes, the Worker has to be deployed again. The tool
notices when the Worker does not know a feature yet and shows it as
unavailable.

### Deploying automatically

`.github/workflows/worker.yml` deploys the Worker on every push to `main`
that changes `worker/`, after the tests pass. It can also be started by hand
(Actions, "Worker naar Cloudflare", Run workflow). It needs three repository
secrets (Settings, Secrets and variables, Actions, New repository secret):

| Secret | Where to find it |
|---|---|
| `CLOUDFLARE_API_TOKEN` | Cloudflare, My Profile, API Tokens, Create Token, template "Edit Cloudflare Workers". |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare, Workers & Pages: the Account ID on the right. |
| `CLOUDFLARE_KV_ID` | Cloudflare, Storage & databases, KV: the ID of the namespace bound as `SESSIONS`. |

Without them the workflow skips the deploy and says so. The workflow writes
the Wrangler settings itself (Worker name from `PROXY_URL`, the KV binding,
`keep_vars` so variables set in the dashboard stay); the `TMDB_KEY` secret
stays in Cloudflare and is never touched. Running your own Worker under a
different name? Change `name` in the workflow.

Without the workflow: paste the new `worker.js` into the Worker in the
Cloudflare dashboard and deploy.

## Limits

The free tier allows 100,000 requests and 1,000 KV writes a day. Loading
film data for 1,000 films takes about 2,000 requests. Sync only writes when
something changed: at most once every five minutes per device while you use
it, and once when you leave the tab. A house vote with six
phones takes about 40 writes and, over a quarter of an hour, roughly 1,500
reads: the screen checks every four seconds while people join and every
three while they vote (each check reads the house and every player), a
phone every three seconds while voting and every four in the lobby and
during the trailers. When nothing changes for a while, the screen and the
phones slow down step by step to once every eight seconds; a change, a new
round or coming back to the tab makes them fast again. Guests who let their
Letterboxd count add a few writes each, and so does a nomination. Following
the trailers costs one write per trailer.

Hosting the tool for many people, the reads are the first limit: roughly
30 house-vote evenings of half an hour a day fit in the free tier. The Workers paid plan
(10 million reads a month) lifts that.
