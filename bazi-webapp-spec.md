# BaZi (八字/ปาจื่อ) Reading Web App — Build Spec

Hand this whole file to a code-gen AI (Claude, Cursor, etc.) as the spec.
It's split into: input contract → calculation engine → reading/tone layer →
relationship module → suggested architecture → ready-to-paste prompt.

---

## 1. Goal

A web app where a user enters **only name + birth date + birth time** (no
timezone picker — always Bangkok time) and gets back:
1. Their Four Pillars (BaZi) chart
2. A Gen-Z-toned Thai reading (money / career / what to strengthen)
3. If multiple people are entered, a relationship/compatibility map between them

---

## 2. Input Contract

```json
{
  "people": [
    {
      "id": "string (uuid, client-generated)",
      "name": "string, optional",
      "birth_date": "YYYY-MM-DD",
      "birth_time": "HH:mm, 24h",
      "gender": "male | female"   // required only for Da Yun direction (step 3.2.9)
    }
  ]
}
```

- **Timezone is always fixed to `Asia/Bangkok` (UTC+7).** Never ask the user
  for timezone. Internally convert to Beijing time (**+1 hour**, i.e. UTC+8)
  before any solar-term / Li Chun boundary lookup — this is the traditional
  reference frame the Chinese calendar's solar terms are computed against.
  This conversion only changes the result near a year/month/day boundary
  (Li Chun ~Feb 4, or local time near midnight/23:00); for the vast majority
  of inputs it's a formality, but implement it, don't skip it.
- `gender` is only needed to compute the direction (forward/reverse) of the
  Da Yun (luck pillar) timeline — see 3.2.9. It's not used anywhere else.

---

## 3. Calculation Engine

### 3.1 Dependency decision (pick one)

- **Option A — JS-only (recommended for a single deployable web app):**
  Use a JS solar-term-aware Chinese calendar library (e.g. `lunar-javascript`)
  purely to resolve month-pillar / Li Chun boundaries. Everything else
  (stems, branches, hidden stems, Ten Gods, element tally) is just lookup
  tables — port them directly to TypeScript (see 3.3 for the exact tables).
  No backend needed.
- **Option B — Python microservice:** Wrap `sxtwl` (pip install
  `sxtwl --break-system-packages`) in a small FastAPI/Flask service exposing
  one POST endpoint that takes the input JSON and returns the chart JSON
  (3.3). Frontend calls it over REST. Use this only if a JS solar-term
  library isn't acceptable for accuracy reasons.

### 3.2 Steps

1. Parse `birth_date` + `birth_time` as Bangkok civil time.
2. Convert to Beijing frame (+1h) for solar-term lookups only — display
   everything to the user in the original Bangkok time.
3. Get Year / Month / Day / Hour Ganzhi (stem+branch) pillars from the
   solar-term-aware calendar.
4. **Late-Zi-hour patch:** if birth hour == 23, the Day pillar belongs to
   the *next* calendar day (traditional day-change-at-23:00 rule) — the Hour
   pillar itself does not need this patch if your library already handles
   the five-rat-rule hour-stem rollover.
5. Day Master = the Day pillar's stem.
6. Five-element tally: count stem element + branch **main-qi** element for
   all 4 pillars (8 characters total, simple unweighted tally).
7. Hidden stems (地支藏干) per branch — static lookup table (3.3).
8. Ten Gods for each pillar's stem, relative to the Day Master — computed
   from the Wu Xing generation/control cycle + yin-yang polarity match
   (formula + full lookup table in 3.3). Day pillar's own stem has no Ten
   God (it IS the Day Master).
9. **Boundary warning:** flag if birth time is within 15 minutes of a
   two-hour branch boundary (civil-time vs true-solar-time could flip the
   Hour pillar).
10. **Da Yun (luck pillars), one 10-year pillar per decade:**
    - Direction: Yang year-stem + male → forward; Yin year-stem + male →
      reverse; and the opposite for female (Yang year-stem + female →
      reverse; Yin year-stem + female → forward).
    - Starting age offset: traditional "3 days = 1 year" rule — count days
      from birth to the nearest solar-term boundary (forward or backward per
      direction above), divide by 3 to get starting age in years (keep the
      remainder for months/days precision if you want it, optional for MVP).
    - From the Month pillar, step the 60-term sexagenary cycle forward or
      backward by one full pillar per decade to generate the sequence.
    - Mark which decade pillar is "current" by comparing today's date to
      the person's birth date + starting age.

### 3.3 Output JSON Schema

```json
{
  "input": { "year": 1986, "month": 1, "day": 30, "hour": 6, "minute": 23 },
  "pillars": {
    "year":  { "ganzhi_zh": "乙丑", "ganzhi_pinyin": "Yi Chou",
               "stem": { "zh": "乙", "pinyin": "Yi", "element": "Wood", "polarity": "Yin" },
               "branch": { "zh": "丑", "pinyin": "Chou", "animal": "Ox", "element": "Earth", "polarity": "Yin" },
               "hidden_stems": [ { "zh": "己", "pinyin": "Ji", "element": "Earth" } ] },
    "month": { "...": "same shape" },
    "day":   { "...": "same shape" },
    "hour":  { "...": "same shape" }
  },
  "day_master": { "zh": "甲", "pinyin": "Jia", "element": "Wood", "polarity": "Yang" },
  "element_count": { "Wood": 3, "Fire": 1, "Earth": 4, "Metal": 0, "Water": 0 },
  "ten_gods": { "year": "劫财", "month": "正财", "day": null, "hour": "伤官" },
  "warnings": [],
  "da_yun": [
    { "start_age": 5, "start_year": 1991, "ganzhi_zh": "癸巳",
      "stem_element": "Water", "branch_element": "Fire" }
  ]
}
```

**Static tables to port verbatim** (all length-10 or length-12, index-based —
no need to invent anything, just copy):
- `TIANGAN` (10 stems, zh/pinyin/element/polarity — element repeats every 2:
  Wood,Wood,Fire,Fire,Earth,Earth,Metal,Metal,Water,Water)
- `DIZHI` (12 branches, zh/pinyin/animal/element — element pattern:
  Water,Earth,Wood,Wood,Earth,Fire,Fire,Earth,Metal,Metal,Earth,Water)
- `HIDDEN_STEMS` — fixed map of branch index → list of stem indices (main
  qi first, then residual qi)
- `TEN_GODS` — a 10-entry table keyed by (relation, same/diff-polarity)
  where relation ∈ {same, produces, controls, controlled_by, produced_by}
  relative to the Day Master's element, computed via the standard Wu Xing
  cycle offsets (`+1`=produces, `+2`=controls, mod 5)

---

## 4. Reading / Interpretation Layer

Keep this **separate from the calculation layer** — facts (JSON above) feed
a templating function that never recomputes anything, only phrases it.

### 4.1 Wealth & Career element lookup (by Day Master element)

| Day Master element | Wealth (財) element | Career/Authority (官殺) element |
|---|---|---|
| Wood | Earth | Metal |
| Fire | Metal | Water |
| Earth | Water | Wood |
| Metal | Wood | Fire |
| Water | Fire | Earth |

### 4.2 "What to strengthen" table (element that's missing/low → generic advice)

| Missing element | Lifestyle nudge | Color | Direction |
|---|---|---|---|
| Water | rest, study, mentors, quiet time | black, dark blue | North |
| Wood | growth activities, new skills, flexibility | green | East |
| Fire | creative output, visibility, expression | red, orange | South |
| Earth | stability, routine, saving | brown, yellow | Center |
| Metal | structure, discipline, rules/systems | white, gold | West |

### 4.3 Tone layer (Gen Z Thai — content vs. phrasing are separate configs)

- Short punchy sentences, casual particles (มา, โห, จริง, เลย), emoji used
  sparingly for emphasis not decoration (🔥💰💼🌊🌳)
- Structure per section: **hook line → the fact (plain) → what it means for
  daily life → one caveat if relevant**
- Never present the *interpretation* (as opposed to the raw pillars) as
  100%-certain — always leave a "this is one school's technique" caveat
  once per full reading, not once per section
- Keep this as a swappable template/config object so tone can change later
  without touching the calculation engine

---

## 5. Relationship / Generation-Cycle Module (multi-person)

Input: the computed `day_master.element` for each person in `people[]`.

For every pair `(i, j)`, classify the relation of `j`'s element **to** `i`'s
element using the same Wu Xing cycle as Ten Gods (3.3), collapsed to just
the element-to-element relation (ignore polarity here):

- `same` → peer/competitor (same resource pool)
- `i produces j` → i nourishes/supports j
- `j produces i` → j nourishes/supports i
- `i controls j` → i restrains/structures j
- `j controls i` → j restrains/structures i

Output structure:

```json
{
  "pairs": [
    { "a": "person_id_1", "b": "person_id_2", "relation": "a_produces_b" }
  ],
  "graph_summary": {
    "nourish_chains": [ ["person_2", "person_1", "person_4"] ],
    "control_edges": [ { "controller": "person_4", "controlled": ["person_1","person_3","person_5"] } ],
    "peer_clusters": [ ["person_1","person_3","person_5"] ]
  }
}
```

- Render `pairs` as a small force-directed or fixed-layout graph (nodes =
  people, colored by element; edges = relation type, arrow direction =
  who nourishes/controls whom).
- Auto-generate the text summary from `graph_summary`, not free-hand — same
  separation-of-concerns principle as section 4.

---

## 6. Suggested Architecture

- **Frontend:** React (Next.js). One form to add a person (name, date, time,
  gender), a roster list, a chart view per person (pillars table + element
  bars), and — once 2+ people exist — the relationship graph view.
- **Backend:**
  - If Option A (3.1): none needed — all logic runs client-side in
    TypeScript, using a JS solar-term library for month/year boundaries.
  - If Option B (3.1): one FastAPI endpoint `POST /bazi` taking the input
    contract (2) and returning the schema in 3.3; frontend is a thin client.
- **Storage:** not required for MVP (session-only state is fine). Add
  localStorage or a lightweight DB later only if people need saved rosters
  across sessions.
- **No AI/LLM call needed for the calculation** — it's fully deterministic.
  An LLM call is only useful for section 4's free-text phrasing if you want
  dynamic wording instead of templates; the numbers/pillars themselves must
  never be LLM-generated.

---

## 7. Ready-to-paste prompt for a code-gen AI

```
Build a web app for BaZi (Four Pillars of Destiny) readings.

Input: for each person — name (optional), birth_date (YYYY-MM-DD),
birth_time (HH:mm 24h), gender (male/female). Timezone is always fixed to
Asia/Bangkok — no timezone picker in the UI.

Implement the calculation engine exactly as specified in sections 3.1-3.3
of the attached spec (bazi-webapp-spec.md): four pillars, day master,
element tally, hidden stems, ten gods, and Da Yun luck-pillar timeline.
Port the static stem/branch/hidden-stem/ten-god tables verbatim — do not
re-derive them.

Implement the reading layer (section 4) as a templating function fully
separated from the calculation engine — it must take the calculation
engine's JSON output and produce phrased text, and must never recompute
or override any chart fact.

Implement the relationship module (section 5) for when 2+ people are
entered: classify every pair by the Wu Xing generate/control cycle and
render both a relation graph and an auto-generated text summary.

Tech: React/Next.js frontend. [Choose Option A (client-side TS + a JS
solar-term library) or Option B (Python/FastAPI backend with sxtwl) per
section 6.] No database required for MVP.
```
