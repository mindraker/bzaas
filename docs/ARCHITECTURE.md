# BZAAS system design

## The shape of the problem

Three things happen in this app, and they have very different costs:

1. **Computing a chart.** Pure, deterministic, ~1ms. Depends only on birth data.
2. **Comparing two charts.** Pure, deterministic, sub-millisecond. Depends only on
   the two charts.
3. **Writing prose about it.** A network call to a model, seconds, and it costs money.

The whole design follows from keeping those separate and never redoing (1) or (2),
and never repeating (3) for input it has already seen.

## Data flow

```
SUMMON                    DRAG                        AI (optional)
  |                        |                            |
  v                        v                            v
POST /api/people      PATCH /api/party            POST /api/reading/[id]
  |                        |                       POST /api/brief
computeChart()        reorder() in one txn             |
  |                        |                      cache hit? -> return
store chart JSON      analyzeCurrentParty()            |
  + chart_hash             |                      Sonnet 5 / Opus 5
  |                   getPairCompat() per pair          |
  v                     (memoised in SQLite)       store by hash
 people row                 |                           |
                            v                           v
                    party + pair detail            phrased text
                    in one response
```

## Storage

One SQLite file (`data/bzaas.db`) through Node 24's built-in `node:sqlite`. No
native build step, no separate server process, and queries run in-process so a drag
does not pay network latency to reach its own data.

```sql
people       (id PK, name, birth_date, birth_time, gender,
              chart_json, chart_hash, zone, position, created_at,
              engine_version, computed_year)
             INDEX (zone, position), INDEX (chart_hash)
pair_compat  (pair_key PK, json, created_at)
readings     (chart_hash PK, model, json, created_at)
party_briefs (party_hash PK, model, json, created_at)
```

`PRAGMA journal_mode = WAL` so the reads behind a re-render never block the write
behind a drop. `synchronous = NORMAL` because a lost roster position after a crash
is not worth an fsync per drag.

### Staleness, and the one case where a stored chart is wrong

A stored chart has two ways to go stale, and both are handled on read:

- **The engine changed.** `ENGINE_VERSION` is stamped on every row. A row carrying an
  older stamp is recomputed once, written back, and read normally from then on.
- **The year turned over.** The annual pillar (流年) and the "current decade" flag are
  both read against today, so a chart computed last year is wrong today. Rows carry
  `computed_year` and are refreshed the first time they are read in a new year.

The engine version is also folded into `chart_hash`, so a changed engine or a changed
prompt retires the cached readings that were written against the old one rather than
serving them beside a new chart shape.

### Why the chart is stored, not recomputed

`computeChart` is cheap but not free, and it pulls in the solar-term calendar. It
runs **exactly once**, when a person is created, and the result is stored as JSON on
the row. Every later read — the board, a character sheet, a pair comparison, a party
analysis — is a single indexed row fetch and a `JSON.parse`. Adding a seventh person
does not re-derive the first six.

### Three content-addressed caches

Birth data fully determines everything downstream, so the hash of birth data is the
cache key for everything downstream.

| Cache | Key | Why it holds |
|---|---|---|
| `pair_compat` | the two chart hashes, sorted | a pair result is a pure function of two charts |
| `readings` | one chart hash | the same birth data always reads the same |
| `party_briefs` | the sorted set of member chart hashes | reordering a party does not change what it is |

Sorting the key in each case is what makes it work. A pair is stored once and served
in either direction — the directional fields (`a_produces_b`, `a_covers_b`) are
flipped on read when the caller asks in the opposite order. Two people born at the
same moment share every cached row, and re-adding someone you deleted costs nothing.

## The cost of each action

| Action | Chart computations | DB writes | Model calls |
|---|---|---|---|
| Add a person | 1 | 1 insert | 0 |
| First read after an engine bump or a new year | 1 per person, once | 1 update per person | 0 |
| Drag anywhere | 0 | 1 update, 1 txn | 0 |
| Add the nth party member | 0 | 1 update | 0 |
| Open a character sheet | 0 | 0 | 0 |
| Press "Rewrite with AI" (first time for that birth data) | 0 | 1 insert | 1 (Sonnet 5) |
| Press it again, ever | 0 | 0 | 0 |
| Generate a party brief (first time for that party) | 0 | 1 insert | 1 (Opus 5) |

The pair count is quadratic in party size, but the party is capped at six, so the
worst case is fifteen comparisons of already-computed data, each of which is a cache
hit after the first time it is asked. Dropping one new member into a party of five
computes five new pairs, not fifteen.

## Request budget per interaction

A drop is **one** round trip. `PATCH /api/party` applies the move in a transaction
and returns the recomputed party, the pair scores, and the full pair detail in the
same response — so the client never fires a follow-up `GET`, and never fans out one
request per pair. The client repaints optimistically before the request goes out and
rolls back if it is rejected.

Opening a character sheet is zero requests for the chart (it is already in the
client's `people` list) and one for the template reading.

## What the model calls cost

Prompt sizes below are measured off the running app. Token counts are estimated, not
counted: `count_tokens` rejects the Claude Code credential on this machine
(`jwt auth is not yet supported on count_tokens`), so these come from a
character-class weighted estimate. Latin text runs about 3.4-4.0 characters per
token; Thai runs about 1.0-1.5 and CJK about 0.7-1.2, because the tokenizer is
trained mostly on English. The readings are almost entirely Thai, so that ratio is
what drives the bill.

| | Reading (Sonnet 5) | Party brief (Opus 5) |
|---|---|---|
| Prompt, measured | 2,657 chars (1,289 Thai, 35 CJK) | 3,230 chars (1,215 Thai, 78 CJK), 4 members |
| Input tokens, est. | 1,230-1,740 | 1,370-1,900 |
| Visible output, est. | 970-1,420 | 720-1,050 |
| Thinking tokens, est. | 400-2,000 (effort `medium`) | 1,800-6,000 (effort `high`) |
| **Cost per call** | **$0.016-$0.038** (mid $0.027) | **$0.070-$0.186** (mid $0.128) |

Thinking is billed as output, and at these prompt sizes it is the majority of the
bill on both calls. The party brief's input grows with the square of party size
(n(n-1)/2 pair lines), but even a full six-member party only adds roughly 250 input
tokens over four, so party size barely moves the cost. Effort does.

Per character, amortised:

| Event | Cost |
|---|---|
| Add a character, never press an AI button | $0 |
| First AI reading for that birth data | ~$0.027, then $0 forever (cached by chart hash) |
| Share of one party brief, 4-member party | ~$0.032 each |
| Share of one party brief, 6-member party | ~$0.021 each |
| Re-opening any of it | $0 |

**The cheapest available lever is effort, not model.** The reading is a rephrasing
task over facts that are already computed, and it is running at `effort: "medium"`.
Dropping it to `"low"` cuts the estimated cost about a third, to ~$0.018, because
almost all of the saving comes out of thinking tokens rather than the answer. The
party brief is the one call that genuinely reasons across entities, so its `"high"`
setting is the one worth keeping.

Prompt caching would not help here: the stable prefix (the system prompt) is roughly
400 tokens, well under the 1,024-token minimum cacheable prefix, so there is nothing
to cache. The content-hash caches in SQLite are doing that job instead, and they cache
the finished answer rather than the prefix.

## Failure behaviour

The deterministic layer has no dependency that can fail at request time. The model
layer has several, so every model call is wrapped: on any error the route returns the
template reading (or a null brief) with `llm: false`, and the UI says so. A 401 or
403 additionally marks the credential unusable for the life of the process, so the
header flips from `AI ONLINE` to `AI OFFLINE` instead of offering a button that will
keep failing.

There is no state in which a user sees a wrong number because a model was
unavailable. The worst case is plainer prose.

## Client rendering

- Sprites are ten static PNGs sliced ahead of time from `bazi-characters.png`, served
  unoptimized (resampling pixel art is the one thing an image optimizer must not do)
  and rendered with `image-rendering: pixelated`.
- The radar chart and the relation graph are hand-written SVG, not a chart library:
  two small components instead of a bundle, and the pixel styling has to be exact.
- The relation graph uses a fixed radial layout rather than a force simulation. With
  at most six nodes a circle is stable, deterministic between renders, and never
  animates into a tangle. Edges are bowed away from the centre: a full party is a
  complete graph on six nodes, and fifteen straight chords all pass through the middle.
- The luck-pillar strip is one horizontally scrolling row inside its own
  `overflow-x-auto`, so a ten-column chart never widens the page on a phone.
- Drag transforms come from dnd-kit and touch only `transform`, so a drag never
  triggers layout.
- Animations are `transform`/`opacity` only, all stepped rather than eased to stay in
  the pixel idiom, and all disabled under `prefers-reduced-motion`.

## Accessibility notes

The five element colours were validated with a CVD checker against the dark window
surface: adjacent-pair separation passes for deuteranopia, protanopia, and
tritanopia, and all five pass 3:1 contrast against the surface. Metal is a
low-chroma silver by nature, so **every element mark also carries its glyph**
(木火土金水) and its label — colour is never the only cue. The relation graph
distinguishes its three edge types by arrow head and dash pattern as well as colour,
and carries a legend.
