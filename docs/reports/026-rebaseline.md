# Re-baseline: Gemini 3.8 Flash (feature 026)

Runs of 2026-12-09, tag `026-rebaseline`: model `google/gemini-3.8-flash` with reasoning
`{"effort": "low", "exclude": true}` (the new defaults of PR #21), temperature 0.0, seed none, query expansion off,
customs wording off, 3 independent runs per set. Spec: `specs/026-gemini-3-8-flash-default/spec.md` (PR #22), FR-010
and FR-011. Approval: paid runs, hard cap $2.80 in total.

| Set | This run | Baseline (Gemini 2.5 Flash, reasoning off) |
|---|---|---|
| 120-line set (`cn8_eval_set.json`), `--family-exclusion` | iteration 32 of `tests/eval/hs6_eval.md` | iteration 23, `021-family-excl` |
| Coolant set (`hs6_eval_coolant_set.json`) | iteration 11 of `tests/eval/hs6_eval_coolant.md` | iteration 10, `017-after` |
| Outside set (`hs6_eval_outside_set.json`) | iteration 4 of `tests/eval/hs6_eval_outside.md` | iteration 3, `017-after` |

The precedent override (feature 008) is computed within each run, so the figures are given override **off** / **on**.
"Wrong auto-accepts by majority" counts a line auto-accepted with a wrong top-1 in at least 2 of its 3 runs.

## Verdict

- **SC-004 fails.** The 120-line set's majority right is 88 of 120, above the bar of 75, but its wrong auto-accepts by
  majority are 5, above the bar of 2 (override off; 6 with it on).
- **SC-007 fails.** coolant-8 (冷却液), coolant-1 and coolant-2 are flagged vague in none of their 9 line-runs; all
  three go to review instead of the shipper. Issue
  [#23](https://github.com/yorkzhangyong-bot/CargoLint/issues/23), a single browser-test run, is confirmed: on this
  model the plain coolant lines are not judged vague.
- **SC-005 holds.** $1.32 by OpenRouter's per-call costs, within the $2.80 cap.

Under the spec (User Story 3, scenario 2) nothing more was run; the author decides between another effort, another
model and these numbers as the new baseline.

Update of 2026-12-10: the author's four follow-up steps are in the section "Follow-up: the floor, the vagueness fixes
and the acceptance runs" at the end, with the check of every criterion of spec 026. At step 2's floor of 92 SC-010
failed; at the default floor of 95 (step 3, replayed with no model call) every criterion passes.

## 120-line set

| Metric | 2.5 Flash (iteration 23) | 3.8 Flash (iteration 32) |
|---|---|---|
| Per-line majority right, override off / on | 75 / 78 | **88 / 88** |
| Right per run, override off | 75 / 74 / 75 | 87 / 89 / 88 |
| Chapter accuracy (majority), override off / on | 95 / 97 | 101 / 100 |
| Heading accuracy (majority), override off / on | 83 / 86 | 92 / 92 |
| Wrong by level (override off): chapter / heading / subheading | 25 / 12 / 8 | 19 / 9 / 4 |
| Family metric (97 units), override off / on | 59.7167 / 61.7167 | 71.05 / 71.05 |
| Wrong auto-accepts by majority, override off / on | 2 / 2 | **5 / 6** |
| Wrong auto-accepts per run, override off / on | 1 / 2 / 2 and 2 / 2 / 2 | 5 / 5 / 5 and 6 / 6 / 6 |
| Auto-accepted per run, override off | 56 / 58 / 57 | 70 / 70 / 71 |
| Right auto-accepts per run, override off / on | 55 / 56 / 55 and 58 / 59 / 58 | 65 / 65 / 66 and 65 / 65 / 66 |
| Same top-1 in all three runs | 112 | 115 |
| Retrieval misses (right code never among the candidates) | 17 | 17 |
| Lines flagged vague per run | 3 / 3 / 3 | 1 / 2 / 2 |

By majority per line, 16 lines turn right and 3 turn wrong. The retrieval misses are the same 17, so every gain is a
judgement fix. The gains include both period-pants lines (`IEBTIIENEN004-2026-BTI72`, `IEBTIIENEN004-2026-BTI71`,
9619.00), judgement errors in the 021 report, and `IEBTIIENEN004-2024-BTI356` (irish-shoes, 6405.20). The others are
three lines at 4202.92 (`IEBTIIENEN004-2024-BTI145`, `IEBTIIENEN004-2025-BTI449`, `IEBTIIENEN004-2025-BTI227`), four
at 6307.90 (`SEBTITV-2026-01096`, `MTBTI2025-018`, `MTBTI2025-017`, `CZBTI47/152108/2024-580000-04/01`), two at 8538.90
(`IEBTIIENEN004-2026-BTI60`, `IEBTIIENEN004-2025-BTI336`), `DEBTI7623/25-1` (6202.40), `XIBTI505060394` (7326.90),
`IEBTIIENEN004-2025-BTI301` (7325.99) and `IEBTIIENEN004-2026-BTI222` (9609.10). The three that turn wrong are
`IEBTIIENEN004-2025-BTI351` (3925.90), `IEBTIIENEN004-2024-BTI352` (6404.19) and `IEBTIIENEN004-2024-BTI261`
(4202.92, now 3926.90 and sent to review).

Per family (override off), period-pants moves 0.0 → 1.0 and backpacks 0.6667 → 1.0; the other ten families are
unchanged, and the standalone lines right go from 52 to 62.

### Wrong auto-accepts

| Line | Correct HS-6 | 3.8 Flash, 3 runs | 2.5 Flash, 3 runs |
|---|---|---|---|
| `IEBTIIENEN004-2023-BTI561` | 8537.10 | 8536.20, auto-accepted ×3 | 8536.30, review ×3 |
| `IEBTIIENEN004-2024-BTI352` (irish-shoes) | 6404.19 | 6405.20, auto-accepted ×3 | 6404.19 (right), review ×3 |
| `IEBTIIENEN004-2025-BTI351` | 3925.90 | 8538.90, auto-accepted ×3 | 3925.90 (right), review ×3 |
| `MTBTI2024-002` | 8424.89 | 8479.89, auto-accepted ×3 | 8479.89 auto-accepted ×2, 8413.20 review ×1 |
| `MTBTI2025-011` | 9405.42 | 9405.11, auto-accepted ×3 | 9405.11, auto-accepted ×3 |
| `IEBTIIENEN004-2024-BTI132` (override on only) | 6102.30 | 6112.12, review; the override chooses 3926.20, auto-accepted ×3 | 6112.12, review ×3 |

Three are new with the override off. `BTI561` and `BTI132` are retrieval misses: the right code is never shown, and
the model's new choice is the one the rulings' vote supports. `BTI352` and `BTI351` were right on 2.5 Flash and are
now wrong and auto-accepted, `BTI351` in another chapter. The vote gate auto-accepts what the rulings' majority
confirms, and on this model the top-1 agrees with that majority more often: 12 to 14 more auto-accepts per run, 9 to
11 of them right.

### Vague flags (120-line set)

`IEBTIIENEN004-2026-BTI105` is flagged in every run on both models. `IEBTIIENEN004-2023-BTI572` and `XIBTI505068566`,
flagged in every run on 2.5 Flash, are flagged in none on 3.8 Flash. `IEBTIIENEN004-2024-BTI141` is newly flagged in
runs 2 and 3.

## Coolant set

Linked to issue [#23](https://github.com/yorkzhangyong-bot/CargoLint/issues/23). Flag, route and top-1 per run:

| Line | Text | 2.5 Flash, runs 1 / 2 / 3 (iteration 10) | 3.8 Flash, runs 1 / 2 / 3 (iteration 11) |
|---|---|---|---|
| coolant-1 | 冷却液 矿物油含量大于70% | **vague**, ask shipper, 2710.19 (all three) | OK, review, 2710.19 (all three) |
| coolant-2 | 没有矿物基础油的冷却液 | **vague**, ask shipper, 3820.00 (all three) | OK, review, 3820.00 (all three) |
| coolant-3 | 金属加工用的冷却液，不含矿物油 | OK, review, 3403.99 (all three) | OK, review, 3403.99 (all three) |
| coolant-4 | coolant without mineral base oil, for metal working | OK, review, 3403.99 (all three) | OK, review, 3403.99 (all three) |
| coolant-5 | 金属加工冷却液，矿物油含量大于70% / Metal-working coolant, petroleum mineral oil content more than 70% by weight | OK, auto-accept, 2710.19 (all three) | OK, auto-accept, 2710.19 (all three) |
| coolant-6 | 金属加工冷却液，不含矿物基础油 / Metal-working coolant, without mineral base oil | OK, review, 3403.99 (all three) | OK, review, 3403.99 (all three) |
| coolant-7 | Kühlschmierstoff für die Metallbearbeitung, ohne Mineralöl | OK, review, 3403.99 (all three) | OK, review, 3403.99 (all three) |
| coolant-8 | 冷却液 | **vague**, ask shipper, 3820.00 (all three) | OK, review, 3820.00 (all three) |
| coolant-9 | 金属加工冷却液，不含矿物基础油 | OK, review, 3403.99 (all three) | OK, review, 3403.99 (all three) |

| Metric | 2.5 Flash | 3.8 Flash |
|---|---|---|
| Right per run (of 9), override off / on | 9 / 9 / 9 and 9 / 9 / 9 | 7 / 7 / 7 and 7 / 7 / 7 |
| Majority right, override off / on | 9 / 9 | 7 / 7 |
| Routes per run: auto-accept / review / ask the shipper | 1 / 5 / 3 | 1 / 8 / 0 |
| Wrong auto-accepts by majority, override off / on | 0 / 0 | 0 / 0 |

The two misses are coolant-2 and coolant-8, which expect "ask the shipper". coolant-1 is scored on its code, so it
still counts as right, but it lost its flag and goes to review. No coolant line is wrongly auto-accepted. The other
six lines keep their flags and routes in every run.

## Outside set

| Metric | 2.5 Flash (iteration 3) | 3.8 Flash (iteration 4) |
|---|---|---|
| Majority right (of 14), override off / on | 12 / 12 | 12 / 12 |
| Right per run, override off | 12 / 12 / 12 | 12 / 12 / 12 |
| Chapter / heading accuracy (majority) | 14 / 14 | 14 / 14 |
| Wrong auto-accepts by majority, override off / on | 1 / 1 | **0 / 0** |
| Wrong auto-accepts per run, override off | 1 / 1 / 1 | 1 / 0 / 0 |
| Lines flagged vague per run | 0 / 0 / 0 | 0 / 0 / 0 |

The same two lines are wrong on both models. The bike U-lock `FRBTIFR-BTI-2026-00308` (8301.10) was 8301.40 and
auto-accepted in every run on 2.5 Flash; on 3.8 Flash it is 8301.40, auto-accepted, in run 1 and 8301.50, review, in
runs 2 and 3. `DEBTI19155/25-1` (9102.11) goes to review on both, at 9102.99 before and 9102.12 now.

## Cost and tokens

| Set | Chat calls | Prompt tokens | Completion tokens (of which reasoning) | Cost, OpenRouter per call | Eval tally (price table) | 2.5 Flash cost | Time |
|---|---|---|---|---|---|---|---|
| 120-line set | 717 | 1,033,288 | 92,696 (7,313) | $1.1183 | $1.2353 | $0.5306 | 429 s |
| Coolant set | 54 | 73,281 | 8,644 (2,027) | $0.0874 | $0.0961 | $0.0395 | 46 s |
| Outside set | 84 | 102,712 | 9,871 (720) | $0.1141 | $0.1255 | $0.0521 | 58 s |
| **Total** | 855 | 1,209,281 | 111,211 (10,060) | **$1.3198** | $1.4569 | $0.6222 | |

- **Where the reasoning goes.** All the reasoning tokens are the vagueness judgement's, about 24 per call on average;
  the ranking call used none.
- **Embedding calls** (429 query embeddings) cost a fraction of a cent.
- **Key usage.** The key's usage rose by $1.3202 over the three sets: the per-call sum plus the embeddings. A reading
  a few minutes after the last call still showed $1.2377; the usage settles late.
- **Why the eval tally is higher.** It is about 10% above OpenRouter's per-call costs because
  `data/model_prices.json` holds the model-list price, $0.825 / $4.125 per million tokens, while the Google AI Studio
  endpoint charged $0.75 / $3.75.
- **The estimate held.** The 120-line set was estimated at $1.12 from the single-line check and cost $1.1183.
- **Within the cap.** The $2.80 cap was never approached.

## Reading

On Gemini 3.8 Flash at low effort the HS-6 ranking is clearly better. The 120-line set gains 13 lines by majority
(75 → 88), 6 chapters, 9 headings and 11.3 family units, all from judgement, with the retrieval misses unchanged. Two
things get worse, and each fails a criterion of the spec:

- **More wrong auto-accepts:** 2 → 5 by majority, because the model now agrees with the rulings' majority on more
  lines, wrong ones included (SC-004).
- **Weaker vagueness judgement:** it no longer flags the Chinese coolant lines that must go to the shipper (SC-007,
  issue #23), and on the 120-line set it flags two of the three lines 2.5 Flash flagged.

The outside set holds at 12 of 14 and loses its one wrong auto-accept.

## Follow-up: the floor, the vagueness fixes and the acceptance runs

The author's four steps after the miss, three of 2026-12-09 and step 3 of 2026-12-10, are recorded in spec 026 and in
constitution 1.12.0 (PR #22). Every run used Gemini 3.8 Flash at reasoning low (except iteration 12, at medium), with
query expansion and customs wording off.

### The confidence floor (constitution 1.12.0)

- **Why the threshold did nothing.** Every line of iteration 32 had an eligible ruling vote, so the threshold of 85
  routed no line.
- **Why a floor can work now.** On 3.8 Flash the confidence separates right from wrong auto-accepts: 7 of the 15
  wrong auto-accepted rows sat below 85, against 9 of the 196 right ones. On 2.5 Flash every auto-accept sat at 95
  or 98.
- **The rule.** An auto-accept by the vote or the override now needs the decided candidate's confidence at or above
  the floor (`CARGOLINT_AUTO_ACCEPT_FLOOR`, default 92 until step 3, 95 since). With no ruling vote, the line needs
  the higher of the threshold and the floor.

Replays at the floor of 92 (`--replay FILE --auto-accept-floor 92`, no model call):

| Set (replay of) | Wrong auto-accepts by majority, off / on (per run, off) | Right auto-accepts by majority | Review per run, off |
|---|---|---|---|
| 120-line, iteration 33 (of 32) | 5 / 6 → 1 / 1 (1 / 1 / 2) | 66 → 55 | 49 / 48 / 47 → 62 / 63 / 62 |
| Coolant, iteration 13 (of 11) | 0 / 0 → 0 / 0 | 1 → 0 | 8 / 8 / 8 → 9 / 9 / 8 |
| Outside, iteration 5 (of 4) | 0 / 0 → 0 / 0 (1 / 0 / 0 → 0 / 0 / 0) | 7 → 7 | 6 / 7 / 7 → 7 / 7 / 7 |

The bound on the fallback (step 1b) changes no stored route, as every stored line had a vote.

### The vagueness fixes (coolant set)

| Iteration | What changed | coolant-8 vague | coolant-2 vague | coolant-1 | Majority right | Cost |
|---|---|---|---|---|---|---|
| 11 | the re-baseline | 0 of 3 runs | 0 of 3 | OK, 2710.19 | 7 / 9 | $0.0874 |
| 12 | reasoning medium | 0 of 3 | 0 of 3 | OK, 2710.19 | 7 / 9 | $0.1387 |
| 14 | the paint and vitamin example pairs; the floor | 3 of 3 | 0 of 3 | OK, 2710.19 | 8 / 9 | $0.0877 |
| 15 | an alcohol-free spray pair; the fallback bound | 2 of 3 | 0 of 3 | OK, 2710.19 | 8 / 9 | $0.0929 |
| 16 | the spray pair reverted; the generic-noun rule (冷却液) | 3 of 3, by the rule | 0 of 3 | OK, 2710.19 | 8 / 9 | $0.0826 |

- **SC-007 now covers coolant-8 only.** The rule (FR-019) flags a line that is nothing but a listed generic noun,
  before any model call: in iteration 16 the judgement ran 24 times, not 27.
- **coolant-1 (冷却液 矿物油含量大于70%) is 2710.19 at HS-6 whatever its use.** Heading 3403 excludes preparations
  with 70% or more petroleum oils as basic constituents. 3.8 Flash coded it 2710.19 and flagged it OK in all 15 runs.
- **coolant-2 (没有矿物基础油的冷却液) is a known limitation.** It was OK and in review in all 15 runs and never
  auto-accepted (issue #23, backlog item 4).

### Step 2's runs (cap $1.15)

The coolant and outside sets ran three times each and the 120-line set once, with family exclusion on and the floor
at 92. Upstream rate limits stopped two coolant attempts: OpenRouter returned 429 "google/gemini-3.8-flash is
temporarily rate-limited upstream", and 13 and 6 lines failed. Both attempts were discarded. The kept runs went one
line at a time, and no line failed.

**Coolant set, iteration 16** (flag, route and top-1; the same in all three runs unless shown):

| Line | Text | Runs 1 / 2 / 3 |
|---|---|---|
| coolant-1 | 冷却液 矿物油含量大于70% | OK, review, 2710.19 |
| coolant-2 | 没有矿物基础油的冷却液 | OK, review, 3820.00 |
| coolant-3 | 金属加工用的冷却液，不含矿物油 | OK, review, 3403.99 |
| coolant-4 | coolant without mineral base oil, for metal working | OK, review, 3403.99 |
| coolant-5 | 金属加工冷却液，矿物油含量大于70% / Metal-working coolant, … | OK, auto-accept, 2710.19 (confidence 92) |
| coolant-6 | 金属加工冷却液，不含矿物基础油 / Metal-working coolant, … | OK, review, 3403.99 |
| coolant-7 | Kühlschmierstoff für die Metallbearbeitung, ohne Mineralöl | OK, review, 3403.99 |
| coolant-8 | 冷却液 | **vague, ask the shipper**, 3820.00 |
| coolant-9 | 金属加工冷却液，不含矿物基础油 | OK, review, 3403.99 |

Majority right is 8 of 9 (8 / 8 / 8 per run), as in iterations 14 and 15, and no line is wrongly auto-accepted.

**Outside set, iteration 6**, against iteration 5 (the floor replay of 4):

- Majority right is 12 of 14 in both (12 / 12 / 12 per run).
- Wrong auto-accepts are 0 by majority and 0 / 0 / 0 per run in both.
- No line is flagged vague.
- The same two lines miss, both in review: the bike U-lock (8301.40 or 8301.50 for 8301.10) and the watch (9102.12 for
  9102.11).

**120-line set, iteration 34** (one run, override off; on where shown), against iteration 32's runs:

| Metric | Iteration 32, runs 1 / 2 / 3 | Iteration 34 |
|---|---|---|
| Right (override on) | 87 / 89 / 88 (87 / 89 / 88) | 88 (88) |
| Chapter / heading | 100 / 102 / 101 and 91 / 93 / 92 | 100 and 92 |
| Wrong auto-accepts, off / on | 5 / 5 / 5 and 6 / 6 / 6; at the floor (iteration 33) 1 / 1 / 2 both | **3 / 3** |
| Auto-accepted | 70 / 70 / 71; at the floor 57 / 55 / 56 | 59 |
| Right auto-accepts | 65 / 65 / 66; at the floor 56 / 54 / 54 | 56 |
| Sent to review by the floor | at the floor 13 / 15 / 15 | 10 |
| Lines flagged vague | 1 / 2 / 2 | 1 |

- **Changed lines** against iteration 32's majority. Two are now right: `XIBTI505066180` (6307.90, right in 1 of 3
  runs before) and `IEBTIIENEN004-2024-BTI352` (6404.19, wrong and auto-accepted in all 3 before). Two are now wrong:
  `IEBTIIENEN004-2024-BTI315` (4202.32, now 3926.90; right in all 3 before) and `IEBTIIENEN004-2025-BTI301` (7325.99,
  now 9026.90; right in 2 of 3 before).
- **The three wrong auto-accepts**, the same with the override on:
  - `MTBTI2025-011`: 9405.11 for 9405.42, confidence 95, as in every run.
  - `IEBTIIENEN004-2025-BTI351`: 8538.90 for 3925.90, confidence 92; it was 90 in all three runs of iteration 32.
  - `MTBTI2024-002`: 8479.89 for 8424.89, confidence 92; it was 88 / 75 / 92 before.

  Two of the three sit exactly at the floor.

### Spec 026 check at step 2 (floor 92)

| Criterion | Result | Evidence |
|---|---|---|
| SC-001 the default model and reasoning | pass | offline tests |
| SC-002 the reasoning values | pass | offline tests |
| SC-003 the single-line check, at most $0.05 | pass | 2026-12-08: finished in 21 s, $0.0156 |
| SC-004 at the floor (iteration 33): wrong auto-accepts by majority ≤ 2, majority right ≥ 75 | pass | 1 and 88, override off; 1 and 88, on |
| SC-005 the re-baseline within $2.80 | pass | $1.3202 |
| SC-006 the offline suite without a key | pass | 1873 passed, 4 deselected |
| SC-007 coolant-8 vague and sent to the shipper in every run | pass | iteration 16: 3 of 3, by the rule |
| SC-008 the floor and the fallback, offline | pass | `tests/unit/test_hs6_floor.py` |
| SC-009 no example copies an evaluation line | pass | `tests/unit/test_judgement_examples.py` |
| SC-010 one run: right within 84–92, wrong auto-accepts ≤ 2 | **fail** | right 88, but 3 wrong auto-accepts, override off and on |

### Step 3: the floor of 95 (2026-12-10, no model call)

Two of iteration 34's three wrong auto-accepts sat at exactly 92, so the author moved the default floor to 95 and had
SC-004 and SC-010 measured at 95 by replaying the stored answers (spec 026, FR-013 and FR-021). Gemini 3.8 Flash's
confidences are discrete: in every stored 3.8 Flash run of this feature, each confidence of 80 or more was 80, 85, 88,
90, 92, 95 or 98, and none was 93 or 94, so a floor of 93 or 94 would route these answers as 95 does.

Replays at the floor of 95 (`--replay FILE --auto-accept-floor 95`), against the same answers at 92:

| Set (replay of) | Wrong auto-accepts by majority, off / on (per run, off) | Right auto-accepts by majority (per run) | Auto-accepted per run | Review per run | Sent to review by the floor per run |
|---|---|---|---|---|---|
| 120-line, iteration 35 (of 32; at 92: iteration 33) | 1 / 1 (1 / 1 / 2) → 1 / 1 (1 / 1 / 1) | 55 (56 / 54 / 54) → 48 (47 / 47 / 47) | 57 / 55 / 56 → 48 / 48 / 48 | 62 / 63 / 62 → 71 / 70 / 70 | 13 / 15 / 15 → 22 / 22 / 23 |
| 120-line, iteration 36 (of 34, one run) | 3 / 3 → 1 / 1 | 56 → 46 | 59 → 47 | 60 → 72 | 10 → 22 |
| Coolant, iteration 17 (of 16) | 0 / 0 → 0 / 0 | 1 (1 / 1 / 1) → 0 (0 / 0 / 0) | 1 / 1 / 1 → 0 / 0 / 0 | 7 / 7 / 7 → 8 / 8 / 8 | 0 → 1 per run (coolant-5) |
| Outside, iteration 7 (of 6) | 0 / 0 → 0 / 0 | 7 (7 / 7 / 7) → 7 (7 / 7 / 7) | 7 / 7 / 7 → 7 / 7 / 7 | 7 / 7 / 7 → 7 / 7 / 7 | none |

- **Right answers do not change.** A floor only routes: majority right stays 88 of 120 (override off and on), 8 of 9
  on the coolant set and 12 of 14 on the outside set, and step 2's run keeps 88.
- **The wrong auto-accept left** is `MTBTI2025-011` (9405.11 for 9405.42), at 95 in every run; only a floor of 98
  would stop it. `IEBTIIENEN004-2025-BTI351` and `MTBTI2024-002`, at 92 in iteration 34, go to review.
- **coolant-5** (2710.19, right) was auto-accepted at 92 in every run of iteration 16 and goes to review at 95. The
  coolant flags do not change: coolant-8 still asks the shipper in every run.

### Spec 026 check at the floor of 95 (step 3)

| Criterion | Result | Evidence |
|---|---|---|
| SC-001 the default model and reasoning | pass | offline tests |
| SC-002 the reasoning values | pass | offline tests |
| SC-003 the single-line check, at most $0.05 | pass | 2026-12-08: finished in 21 s, $0.0156 |
| SC-004 at the default floor of 95 (iteration 35): wrong auto-accepts by majority ≤ 2, majority right ≥ 75 | pass | 1 and 88, override off; 1 and 88, on |
| SC-005 the re-baseline within $2.80 | pass | $1.3202 |
| SC-006 the offline suite without a key | pass | 1873 passed, 4 deselected |
| SC-007 coolant-8 vague and sent to the shipper in every run | pass | iteration 16: 3 of 3, by the rule; unchanged at 95 (iteration 17) |
| SC-008 the floor and the fallback at 95, offline | pass | `tests/unit/test_hs6_floor.py` |
| SC-009 no example copies an evaluation line | pass | `tests/unit/test_judgement_examples.py` |
| SC-010 at the default floor of 95 (iteration 36): right within 84–92, wrong auto-accepts ≤ 2 | pass | right 88, 1 wrong auto-accept, override off and on |

### Cost of the follow-up

| Run | Cost, OpenRouter per call |
|---|---|
| Coolant, iteration 12 (reasoning medium) | $0.1387 |
| Coolant, iteration 14 | $0.0877 |
| Coolant, iteration 15 | $0.0929 |
| Step 2, the two coolant attempts stopped by 429s, discarded | $0.1121 |
| Step 2, coolant, iteration 16 | $0.0826 |
| Step 2, outside, iteration 6 | $0.1173 |
| Step 2, 120-line, iteration 34 | $0.3838 |
| **Step 2 in total (cap $1.15)** | **$0.6958** |
| Step 3, the four replays | $0 (no model call) |

The key's usage rose $0.6960 over step 2. As before, only the vagueness judgement reasoned: 7,085 tokens in step 2's
kept runs. The ranking used none.

### Reading

- **The floor:** on the stored answers it brings the wrong auto-accepts back to the 2.5 Flash level, 1 by majority.
  One new run had 3, two of them at exactly the floor, so on this set the floor of 92 leaves no margin of one
  confidence step.
- **Step 3:** at 95 the one wrong auto-accept left sits at 95 in every run, a confidence step above the two that sat
  at 92. The price is 7 fewer right auto-accepts by majority (48 against 55; 66 with no floor) and about 8 more
  lines in review per run.
- **The rule:** it fixes the bare coolant line deterministically.
- **coolant-2:** a coolant described by what it lacks and with no use still needs the line-specific shipper question
  of backlog item 4.
