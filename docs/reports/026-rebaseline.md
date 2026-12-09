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
