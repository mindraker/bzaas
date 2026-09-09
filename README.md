# BZAAS — BaZi as a Service

A Final Fantasy styled party builder on top of a real BaZi (八字 / ปาจื่อ) engine.
Add people by name, birth date, and birth time; each one becomes a pixel-art
character with a Four Pillars chart, a ten-year luck timeline, a life reading across
eight areas, an element tally, a six-axis stat spread, and a Gen-Z Thai reading.
Sign in with Google. Everyone lives in the shared **Roster**. Create as many named **parties** as you like, drag
characters in, and the compatibility, relationships, and synergies recompute on the
drop. A character can sit in several parties at once — dragging from the roster
copies them in rather than moving them out, so the same person can anchor your work
party and your family party at the same time. Parties are saved, renameable, and the
one you had selected is the one you come back to.

Sign in with a **username and password** — register once and a profile is created for
you. Google sign-in (One Tap plus the redirect flow) is built and tested but
temporarily switched off; `BZAAS_AUTH_MODE=google` turns it back on without a code
change. See **[docs/AUTH.md](docs/AUTH.md)**.

**The roster is shared; parties are not.** Any character you add is visible to every
signed-in user, and they can drop it into their own party. Nobody sees the parties
you build. Setup is in **[docs/AUTH.md](docs/AUTH.md)**.

![Board](docs/board.png)

## Run it

```bash
npm install
npm run dev              # http://localhost:3579
```

Sign-in needs a Google OAuth client. Without one the app boots and says so on the
sign-in screen rather than failing; follow **[docs/AUTH.md](docs/AUTH.md)** to get
`GOOGLE_CLIENT_ID` and a client secret in place.

Or in a container, with the credential delivered as a Docker secret:

```bash
npm run init:secrets        # creates the files Compose mounts; never overwrites

printf '%s' 'sk-ant-...' > secrets/anthropic_api_key
printf '%s' 'GOCSPX-...' > secrets/google_client_secret
chmod 400 secrets/anthropic_api_key secrets/google_client_secret

GOOGLE_CLIENT_ID=...apps.googleusercontent.com \
BZAAS_BASE_URL=https://your-domain.example.com \
docker compose up --build
```

Node 24+ is required: the database uses the built-in `node:sqlite`, so there is no
native module to compile and no server to install.

Deploying to a server: **[docs/DEPLOY.md](docs/DEPLOY.md)** — including why sign-in
silently fails over plain http, and how to put HTTPS in front.

```bash
npm run build && npm run start   # production
npm run typecheck
```

## What is deterministic and what is not

The split matters, so it is enforced by the module boundary:

| Layer | Module | Source of truth |
|---|---|---|
| Four Pillars, Day Master, hidden stems, Ten Gods, element tally, Da Yun, 流年 | `src/lib/bazi/engine.ts` | pure TypeScript + `lunar-javascript` for solar terms only |
| Partner, children, family, character, study, health, timing, 驛馬 | `src/lib/bazi/life.ts` | pure reads of the computed chart, each carrying its evidence |
| Stats, wealth/authority elements, strongest/weakest | `src/lib/bazi/engine.ts` | pure functions of the tally |
| Pair scores, party rating, synergies, frictions | `src/lib/bazi/relations.ts` | pure functions of two or more charts |
| Reading wording | `src/lib/bazi/reading.ts` | templates that phrase facts, never recompute them |
| Reading wording, upgraded | `src/app/api/reading/[id]` | Claude Sonnet 5, given the computed facts |
| Party brief | `src/app/api/brief` | Claude Opus 5, given the computed facts and pair results |

**No number on screen comes from a model.** The two LLM routes receive the finished
chart and are instructed that they may only rephrase it. Turn the AI off entirely
and every score, chart, and graph is unchanged; only the prose gets plainer.

Verified against the worked example in `bazi-webapp-spec.md` (1986-01-30 06:23,
Bangkok): pillars `乙丑 己丑 甲戌 丁卯`, tally `Wood 3, Fire 1, Earth 4`, Ten Gods
`劫财 / 正财 / null / 伤官` — an exact match.

## The character sheet

Four tabs, deep-linkable as `?c=<id>&tab=<chart\|timeline\|life\|reading>`:

**ผังปาจื่อ** renders the Four Pillars the way published charts do: a stem row over a
branch row, columns running Hour · Day · Month · Year so the Day Master sits second
from the left and is filled with its own element colour. Each branch lists its animal,
its own polarity and element, and its hidden stems at decreasing weight for
decreasing qi, each with its Ten God.

**ไทม์ไลน์** shows the ten-year luck pillars in the same card layout, scrollable, with
the pre-luck run on the Month pillar as the leading column. Below it is the age-range
table: for every decade, the years it spans, its ganzhi, the Ten Gods on stem and
branch, its theme, and any clash, harmony, trine, or harm it makes against the natal
branches. Selecting a row expands that decade. The current year's 流年 sits at the
bottom, read against the same chart.

**ชีวิตด้านอื่น** covers the eight areas in `bazi-addon-requirement.md`: partner
(財 for men, 官殺 for women, plus clashes into the spouse palace), children (食傷 and
the Hour pillar), parents and siblings (Year and Month pillars, 比肩/劫財), character,
study (印), health (element excess and deficiency mapped to the traditional organ
correspondences, with a "this is not a diagnosis" caveat), life timing (大運 crossed
with 流年), and travel (驛馬). Every card has a "ดูที่มาจากผัง" toggle listing the
chart facts it was read from, so no claim on the page is unsourced.

**คำอ่าน** is the Gen-Z Thai reading, template by default and rewritable by Sonnet 5.

## Timezone handling

Input is always Bangkok civil time; there is no timezone picker. Internally:

- **Year, month, and day pillars** resolve in the Beijing frame (+1h), which is what
  the solar terms and the 23:00 day change are defined against. This only changes
  anything near Li Chun or near midnight, but it is implemented rather than skipped.
- **The hour pillar** comes from the Bangkok wall clock, via the five-rat rule off
  the resolved day stem. This is what the spec's worked example requires.
- Births within 15 minutes of a two-hour branch boundary, and births in the late
  Zi hour, are flagged on the chart.

## AI credentials

The credential is delivered as a **file** and read at request time. It is never an
environment variable in a deployed configuration, never baked into an image, and
never returned by any endpoint. Resolution order, strongest first:

1. `ANTHROPIC_API_KEY_FILE` (a mounted secret; the preferred form)
2. `ANTHROPIC_AUTH_TOKEN_FILE`
3. `ANTHROPIC_API_KEY` (works, and logs a warning about process visibility)
4. `ANTHROPIC_AUTH_TOKEN` (same)
5. `~/.claude/.credentials.json`, then the macOS keychain — **local development only,
   and disabled entirely when `NODE_ENV=production`**

Only three things ever leave the process: the source label, a `sha256:` fingerprint
with the key length, and the endpoint and model ids. The value itself is never logged
or serialised. Full threat model, platform recipes, rotation, and the verification
that was actually run against the container: [docs/SECURITY.md](docs/SECURITY.md).

`ANTHROPIC_BASE_URL` points calls at a gateway or egress proxy. `BZAAS_MODEL_READING`
and `BZAAS_MODEL_PARTY` pin models without a rebuild. Both are configuration, not
credentials, and live in `docker-compose.yml` in plain sight.

Note that a Claude Code **subscription OAuth token is rejected by the Messages API**
(`401 Invalid bearer token`), so the AI features need a real API key from
console.anthropic.com. Without one the app runs on template readings.

When no usable credential is present the header reads `AI OFFLINE`, the readings
render from templates, and the party analysis is unaffected.

Model routing: **Sonnet 5** writes per-person readings (high volume, mostly
rephrasing), **Opus 5** writes the party brief (every member's chart plus every pair
result held at once). Both are cached in SQLite by content hash, so the same birth
data and the same party are never billed twice.

## Deployment

`Dockerfile` builds a standalone Next server on Node 24 Alpine, with no build
toolchain and no native modules in the runtime layer. `docker-compose.yml` runs it
non-root (`uid 10001`) with a read-only root filesystem, all capabilities dropped,
`no-new-privileges`, the SQLite database on a named volume at `/data`, a healthcheck
on `/api/status`, and the port bound to loopback only.

## Architecture and performance

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the system flows, the caching
model, and the cost of each user action.

## Typography

Press Start 2P is the brand mark only. Everything meant to be read fast wears
IBM Plex Mono (labels, numbers, window titles) or IBM Plex Sans Thai (body), at a 15px
base. Silkscreen was the original label face and was dropped: it looked the part and
was unreadable below 12px.

## Sprites

`bazi-characters.png` is sliced into ten transparent day-master sprites under
`public/sprites/`, one per heavenly stem.
