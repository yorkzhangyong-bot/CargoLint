# Feature Specification: Gemini 3.8 Flash as the Default Chat Model

**Feature Branch**: `026-gemini-3-8-flash-default`

**Created**: 2026-12-08

**Status**: Draft

**Input**: User description: "Model switch: default chat model google/gemini-3.8-flash (2.5 Flash retired on OpenRouter),
CARGOLINT_REASONING default "low" with exclude: true, validated values, and a re-baseline on the 120-line set as
acceptance (paid, separate approval)."

## Background

What the app does today, checked against `public/main` at 53b79af on 2026-12-08:

- **One chat model for every model call.** The clerk's turn (the agent and its tool loop) and every structured call
  (the vagueness judgement, the HS-6 ranking, the CN-8 step and, when switched on, query expansion and the
  customs-wording rewrite) go to one configured chat model through OpenRouter. The default is `google/gemini-2.5-flash`;
  `CARGOLINT_CHAT_MODEL` overrides it. Feature 006 chose it after a five-model comparison on the HS-6 evaluation
  (constitution 1.5.0, amendment log).
- **Reasoning.** Every chat call carries OpenRouter's `reasoning: {"enabled": false}` (feature 006: thinking off).
  `CARGOLINT_REASONING` set to any value other than `off` sends no reasoning parameter; the README names `model` for a
  model without one. The value is not validated: `OFF` or a typo silently sends no parameter.
- **The model is gone.** OpenRouter's model list of 2026-12-08 no longer has `google/gemini-2.5-flash`. On 2026-12-07
  the browser tests of pull request #21 failed on "Error code: 404 - google/gemini-2.5-flash is no longer available on
  OpenRouter: no provider serves this model anymore". With its default model the app cannot check a line.
- **The successor.** The same list has `google/gemini-3.8-flash`. Its reasoning is mandatory (it cannot be switched
  off), at effort low, medium or high, medium by default. It costs $0.825 per million input tokens and $4.125 per
  million output tokens, reasoning tokens billed as output (Gemini 2.5 Flash: $0.30 and $2.50), with 1,048,576 tokens
  of context. Its six endpoints (Google AI Studio and Google Vertex) all list the reasoning parameter, structured
  outputs and tools. OpenRouter's `exclude: true` keeps the reasoning out of the answer: the model still reasons, and
  its reasoning tokens are billed and count against the call's output cap.
- **The baseline to re-measure** (backlog item 21, `docs/reports/021-family-excl.md`; iteration 23 of
  `tests/eval/hs6_eval.md`, tag `021-family-excl`, 2026-11-25): the 120-line set, three runs, family exclusion on,
  Gemini 2.5 Flash with reasoning off, query expansion off, customs wording off, threshold 85, floor 0.40. Per-line
  majority right 75 / 78 of 120 (precedent override off / on), per run 75 / 74 / 75 with the override off; chapter
  95 / 97 and heading 83 / 86 by majority; family metric 59.7167 / 61.7167 of 97 units; wrong auto-accepts counted per
  line by majority 2 / 2 (`MTBTI2024-002`, `MTBTI2025-011`), per run 1 / 2 / 2; $0.5306, 455 s, 1,166,365 tokens over
  1,077 calls.
- **The coolant and outside baselines** (feature 017's after-runs, tag `017-after`, 2026-11-23: Gemini 2.5 Flash with
  reasoning off, three runs, query expansion off, customs wording off, threshold 85, floor 0.40). The coolant set,
  iteration 10 of `tests/eval/hs6_eval_coolant.md`: 9 of 9 right by majority (the original eight and coolant-9), no
  wrong auto-accept; coolant-1, coolant-2 and coolant-8 (冷却液) flagged vague and routed to the shipper in every run,
  the six others flagged OK in every run. The outside set, iteration 3 of `tests/eval/hs6_eval_outside.md`: 12 of 14
  right by majority, one wrong auto-accept by majority per line (`FRBTIFR-BTI-2026-00308`, in every run). The
  precedent override changes neither set's numbers.
- **The first sign on Gemini 3.8 Flash.** In pull request #21's browser tests of 2026-12-08, the first run on the new
  defaults, the plain coolant line 冷却液 was routed to review instead of the shipper: the vagueness judgement did not
  flag it, against feature 014a's FR-019 and feature 017's SC-002 (issue #23). That was one run; the coolant set
  measures it.
- **The implementation** is on branch `feat/22-note-text-upper-bound`, commit 95cdb8a, in pull request #21, which
  names this specification's pull request. The confidence floor and the Chinese examples (User Stories 4 and 5) follow
  on the same branch.
- **The re-baseline** (2026-12-09, tag `026-rebaseline`, three runs per set, reasoning low;
  `docs/reports/026-rebaseline.md`). The 120-line set, iteration 32: per-line majority right 88 / 88 of 120 (precedent
  override off / on), chapter 101 / 100 and heading 92 / 92 by majority, family metric 71.05 / 71.05 of 97 units; wrong
  auto-accepts counted per line by majority 5 / 6 (`IEBTIIENEN004-2023-BTI561`, `IEBTIIENEN004-2024-BTI352`,
  `IEBTIIENEN004-2025-BTI351`, `MTBTI2024-002` and `MTBTI2025-011`; with the override on also
  `IEBTIIENEN004-2024-BTI132`), so SC-004 failed. The coolant set, iteration 11: no line flagged vague in any run,
  coolant-1, coolant-2 and coolant-8 routed to review in every run, so SC-007 failed in all nine of its line-runs;
  majority right 7 of 9. The outside set, iteration 4: 12 of 14 right by majority, no wrong auto-accept by majority.
  $1.3202 by the key's usage. The coolant set at reasoning medium (iteration 12, $0.1387) gave the same flags and
  routes as at low.
- **The threshold analysis** (2026-12-09, offline, from iteration 32's stored answers). Every line of the 120-line set
  had an eligible ruling vote (none of 360 rows without one), so the threshold of 85 routed no line, and moving it
  changes nothing. In all six wrong auto-accepts the rulings' majority sits at the wrong code: Gemini 2.5 Flash had
  gone against that majority on four of them and sent them to review, Gemini 3.8 Flash follows it. With the precedent
  override off, Gemini 2.5 Flash gave every HS-6 it auto-accepted a confidence of 95 or 98 (171 rows over three runs),
  so no floor could separate right from wrong; Gemini 3.8 Flash spreads its confidence from 55 to 98, and 7 of its 15
  wrong auto-accepted rows sat below 85, against 9 of its 196 right ones. The table requires the decided candidate's
  confidence to reach a floor, with the override off (counted per line by majority, per run in brackets; the override
  adds `IEBTIIENEN004-2024-BTI132`, whose chosen candidates had a confidence of 15 to 20, so any floor above 20 sends it
  to review). This is the test with another model that constitution Principle I called for ("Whether the fallback stays
  is decided after confidence has been tested with another model").

| Floor | Wrong auto-accepts | Right auto-accepts | Lines sent to review |
|---|---|---|---|
| none | 5 (5 / 5 / 5) | 66 | 0 |
| 85 | 3 (3 / 2 / 3) | 62 | 6 |
| 90 | 2 (2 / 2 / 3) | 59 | 10 |
| 92 | 1 (1 / 1 / 2) | 55 | 15 |
| 95 | 1 (1 / 1 / 1) | 48 | 22 |

- **The vagueness check's Chinese examples.** Feature 017 gave the vagueness judgement four Chinese pairs: complete
  lines that name the use ("铝合金折叠梯，家用", "陶瓷地砖，室内地面用", "儿童用的塑料餐具，不含双酚A",
  "橡胶密封垫片，水管接头用") as acceptable, and bare category terms ("金属件", "建材", "日用百货", "零部件") as vague.
  None is a product noun whose code depends on what the goods are made of or used for, and none a composition without
  its use. On Gemini 3.8 Flash the judgement flags 冷却液 OK, with or without its oil content.
- **The author's decision** (2026-12-09): a confidence floor of 92 on the auto-accepts that the ruling vote or the
  precedent override decides (constitution amendment 1.12.0), and Chinese examples of the two patterns the coolant lines
  show, with the coolant set run once more at reasoning low (paid, approved with a hard cap of $0.20).
- **What that run found** (iteration 14 of `tests/eval/hs6_eval_coolant.md`, $0.0877): 冷却液 (coolant-8) was flagged
  vague and routed to the shipper in every run; coolant-1 and coolant-2 stayed OK and went to review in every run;
  majority right 8 of 9. The floor replayed on the re-baseline's stored answers left 1 wrong auto-accept by majority on
  the 120-line set (iteration 33), at most 2 in any run.
- **The author's second decision** (2026-12-09, step 1b): coolant-1 leaves SC-007, as its HS-6 does not depend on its
  use (SC-007); when no eligible ruling votes, the fallback's threshold is never below the floor; one more example pair,
  a negative composition with no use where the use decides the code; the constitution amendment is made again through
  `/speckit-constitution`; and the coolant set is run once more at reasoning low (paid, approved with a hard cap of
  $0.20).
- **What step 1b found** (iteration 15, $0.0929): coolant-8 was flagged vague in two of three runs, coolant-2 in none,
  and coolant-1 was OK with 2710.19 in every run; majority right 8 of 9. The floor and the new fallback, replayed
  offline on every stored run, changed no route, as every line had a ruling vote.
- **The author's third decision** (2026-12-09, step 2): step 1b's example pair is reverted; a deterministic
  rule flags a line that is only a generic product noun of a list in `data/rules/`, starting with 冷却液 (FR-019);
  SC-007 covers coolant-8 only, and coolant-2 is a known limitation; the 120-line set's acceptance takes its majority
  figures from iteration 33 and confirms the new code with one run (SC-010); and the 120-line set runs once, the
  coolant and outside sets three times each (FR-020; paid, approved with a hard cap of $1.15 in total).
- **What step 2 found** ($0.6958; `docs/reports/026-rebaseline.md`): the rule flagged coolant-8 vague and sent it to
  the shipper in every run (coolant iteration 16), so SC-007 passed; the outside set kept 12 of 14 right with no wrong
  auto-accept (iteration 6). The 120-line run (iteration 34) had 88 right but 3 wrong auto-accepts, two of them at
  exactly the floor of 92 (`IEBTIIENEN004-2025-BTI351`, `MTBTI2024-002`; the third, `MTBTI2025-011`, at 95), so SC-010
  failed.
- **The author's fourth decision** (2026-12-10, step 3, offline only): the default floor becomes 95 (FR-013), and
  SC-004 and SC-010 are measured at 95 by replaying the stored answers with no model call (FR-021).
- **What step 3 found** (iterations 35 and 36, coolant iteration 17, outside iteration 7; no model call): at 95 the
  re-baseline's answers keep 1 wrong auto-accept by majority and 1 in every run, override off and on
  (`MTBTI2025-011`), with 48 right auto-accepts by majority (55 at 92) and 70 to 71 lines in review per run (62 to 63
  at 92); step 2's run keeps 1 (46 right auto-accepts, 72 in review); the coolant set auto-accepts no line, as
  coolant-5, right at 92, goes to review; the outside set is unchanged (7 right auto-accepts, none wrong).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - A check runs on a model OpenRouter serves (Priority: P1)

The clerk checks a typed line or a file without anyone setting a model. Every model call goes to
`google/gemini-3.8-flash` at its lowest reasoning effort, low, with the reasoning left out of the answer, and the check
finishes as it did on Gemini 2.5 Flash: flag, HS-6 candidates, CN-8 and route.

**Why this priority**: with the retired default the app cannot check a single line.

**Independent Test**: offline, the settings with nothing set and the request a chat call sends with them; live, one
single-line check on the new defaults, which finishes and reports its latency, tokens and cost.

**Acceptance Scenarios**:

1. **Given** neither `CARGOLINT_CHAT_MODEL` nor `CARGOLINT_REASONING` is set, **When** the app makes a chat call,
   **Then** the call names `google/gemini-3.8-flash` and carries `reasoning: {"effort": "low", "exclude": true}`.
2. **Given** the new defaults and a valid key, **When** the clerk checks one typed line, **Then** the check finishes
   without a model error and the line has its flag, its HS-6 candidates and its route.
3. **Given** `CARGOLINT_CHAT_MODEL` names another model, **When** the app makes a chat call, **Then** the call names
   that model and carries the configured reasoning.

---

### User Story 2 - The operator sets the reasoning, and a wrong value is refused (Priority: P1)

The operator sets `CARGOLINT_REASONING` to another effort, to `off` for a model that can switch reasoning off, or to
`model` for a model without the reasoning parameter. Any other value stops the app when it reads its settings, with a
message that names the accepted values, instead of silently sending no parameter.

**Why this priority**: today a typo silently changes what every call sends; on a model whose reasoning is mandatory
and billed, the setting decides cost and latency.

**Independent Test**: offline, each kind of accepted value and the parameter it sends, and each refused value with its
error.

**Acceptance Scenarios**:

1. **Given** `CARGOLINT_REASONING=medium` (or ` High `), **When** a chat call is made, **Then** it carries
   `{"effort": "medium", "exclude": true}` (or `"high"`).
2. **Given** `CARGOLINT_REASONING=off`, **When** a chat call is made, **Then** it carries `{"enabled": false}`.
3. **Given** `CARGOLINT_REASONING=model`, **When** a chat call is made, **Then** it carries no reasoning parameter.
4. **Given** `CARGOLINT_REASONING=on` (or `true`, or `lowest`), **When** the settings are read, **Then** they are
   refused with an error that names `off`, `model` and the efforts.

---

### User Story 3 - The switch is measured against the 2.5 Flash baselines (Priority: P2)

Before relying on the switch, the author sees what it does to the HS-6 results and to the vague flags: the 120-line,
coolant and outside sets re-run on the new defaults and set against their Gemini 2.5 Flash baselines (item 21's
iteration 23; feature 017's after-runs), the cost estimated from the single-line check and approved before any paid
run.

**Why this priority**: a model change is measured, never assumed (constitution Principle VII); the recorded results
stay as history, measured on Gemini 2.5 Flash.

**Independent Test**: the re-baseline's entries in the HS-6 evaluation histories and reports of the three sets,
compared with iteration 23 and feature 017's after-runs.

**Acceptance Scenarios**:

1. **Given** the author's approval of the estimate, **When** the 120-line set runs three times with family exclusion
   on and the coolant and outside sets three times each, **Then** the results meet SC-004 and SC-007 and the spend
   stays within the approval.
2. **Given** the re-baseline misses SC-004 or SC-007, **When** its results are in, **Then** nothing more is run and the
   author decides between another effort, another model and the numbers as the new baseline; the default does not go
   back to a model OpenRouter no longer serves.

---

### User Story 4 - An auto-accept the model is unsure of goes to review (Priority: P1)

When the nearest rulings agree with the model's top candidate, or the precedent override chooses its second or third,
the line is auto-accepted only when the model's confidence in the decided code reaches the confidence floor, 95 by
default. Below it the line goes to review, and the clerk sees why: the rulings' agreement, the confidence and the
floor. When no eligible ruling votes, the line needs the higher of the threshold and the floor.

**Why this priority**: on Gemini 3.8 Flash the vote gate auto-accepts 5 wrong HS-6 codes per line by majority on the
120-line set, where Gemini 2.5 Flash auto-accepted 2, and an auto-accepted line gets no human look.

**Independent Test**: offline, the gate and the route at, above and below the floor, with the vote and with the
override, and the setting; the floor replayed on the re-baseline's stored answers, with no model call.

**Acceptance Scenarios**:

1. **Given** an unflagged line whose top candidate the nearest rulings agree on and a floor of 95, **When** the top
   candidate's confidence is 94, **Then** the line goes to review with a reason that names the confidence and the
   floor; at 95 it is auto-accepted.
2. **Given** the precedent override chooses candidate 2, **When** candidate 2's confidence is below the floor, **Then**
   the line goes to review, whatever the top candidate's confidence; at or above the floor it is auto-accepted with
   candidate 2 decided.
3. **Given** no eligible ruling votes on a line, a threshold of 85 and a floor of 95, **When** its confidence is 94,
   **Then** it goes to review with a reason that names the floor; at 95 it is auto-accepted. **Given** a threshold of
   98 above the floor, **when** the confidence is 97, **then** it goes to review below the threshold, as before.
4. **Given** `CARGOLINT_AUTO_ACCEPT_FLOOR=90`, **When** a shipment is created, **Then** its lines are routed with the
   floor 90; **given** `CARGOLINT_AUTO_ACCEPT_FLOOR=ninety` (or `101`), **when** the settings are read, **then** they
   are refused with an error that names the accepted range.

---

### User Story 5 - A Chinese line that does not say what the goods are made of or for is asked about (Priority: P1)

The clerk checks 冷却液 (coolant-8). A deterministic rule flags it vague as a generic product noun of the list in
`data/rules/` (FR-019), and the line goes to the shipper, as it did on Gemini 2.5 Flash, whatever the model judges. The
vagueness check's Chinese examples also show as vague a bare product noun and a product with its composition but not
its use, each beside a complete counterpart. A coolant with 70 % or more mineral oil and no use (coolant-1) is not
vague: its HS-6 does not depend on its use (SC-007). A coolant without mineral base oil and with no use (coolant-2) is
a known limitation: the judgement does not flag it on Gemini 3.8 Flash, and it goes to review (Assumptions).

**Why this priority**: SC-007 failed in every coolant run on Gemini 3.8 Flash; an unflagged coolant line goes to review
with a code its text cannot decide.

**Independent Test**: offline, the rule, the examples and the examples' independence from the evaluation lines; paid,
the coolant set run three times on the new defaults.

**Acceptance Scenarios**:

1. **Given** the rule and the examples, **When** the coolant set runs three times at reasoning low, **Then** coolant-8
   is flagged vague and routed to the shipper in every run, and coolant-1 keeps its OK flag.
2. **Given** a line that is only 冷却液, spaces and punctuation aside, **When** it is checked, **Then** the rule flags it
   vague, citing the list and the noun, with no model call; a line in which anything else qualifies the noun goes to
   the judgement.
3. **Given** any line of the four evaluation files, **When** it is compared with each Chinese example, **Then** no
   example copies or paraphrases it, by the checks of FR-017.

---

### Edge Cases

- **`off` on Gemini 3.8 Flash.** The model's reasoning is mandatory, so it cannot honour `{"enabled": false}`; `off`
  stays for models that can switch reasoning off. Whether OpenRouter refuses such a call or ignores the parameter is
  not measured.
- **An effort the model does not list.** `minimal`, `xhigh` and `max` are accepted values (OpenRouter's efforts) that
  Gemini 3.8 Flash does not list. The app sends the value as set and does not check it against the model; OpenRouter
  maps it or refuses the call.
- **A model without the reasoning parameter.** OpenRouter's `require_parameters` finds no endpoint for a call that
  carries a parameter the model lacks; the operator sets `model`.
- **Output caps.** Reasoning tokens count against a call's output cap even when they are left out of the answer. The
  customs-wording rewrite caps its answer at 512 tokens (off by default); its reasoning may use part of that cap, and an
  answer cut at the cap is an invalid answer for that line, as today.
- **The agent's tool loop.** A clerk's turn is a loop of model steps and tool calls. With the reasoning left out of the
  answers, no step's reasoning is passed on to the next. The single-line check runs one such loop; the HS-6 evaluation
  runs none, as it calls the tools directly.
- **Another model for one evaluation run.** The evaluation scripts' `--model` keeps the configured reasoning, unless
  the model has no reasoning parameter; then they send none, as they do today with `{"enabled": false}`.
- **Old evaluation entries** record `"reasoning": {"enabled": false}`; new entries record the parameter their calls
  carried.
- **A vague flag that differs between runs.** SC-007 is judged on every run: a coolant line that loses its flag in one
  run of three misses it, as feature 017's SC-002 was judged.
- **The fallback and the floor.** A line no eligible ruling votes on needs the higher of the threshold and the floor
  (the author's decision of 2026-12-09, step 1b): 95 with the defaults. A threshold set above the floor on the Admin
  page decides instead; one set below it changes nothing at the HS-6. The CN-8's fallback keeps the threshold. On the
  120-line set every line has a vote, so the case does not arise there.
- **An override with a confident top candidate.** The chosen candidate's confidence decides: a top candidate at 95
  does not carry an override's candidate 2 at 60 over the floor.
- **A line flagged or updated before.** As before it is never auto-accepted without the clerk's click; below the floor
  it is not ready to accept either, and the clerk picks.
- **A floor of 0.** Every confidence passes the floor and the fallback is the threshold alone, which is the routing of
  constitution 1.11.0.
- **Examples that over-flag.** The new examples could make the judgement flag complete lines. Step 2's runs measure it
  on the coolant and outside sets (three runs) and the 120-line set (one run); the 30 Chinese renderings are not
  re-run.
- **A listed noun with more.** The rule flags a line only when nothing but the noun is in it: "冷却液，乙二醇型" and
  "发动机冷却液" go to the judgement, and so does a bilingual "冷却液 / Coolant" until an English noun is listed.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: The default chat model MUST be `google/gemini-3.8-flash`, a named configuration default.
  `CARGOLINT_CHAT_MODEL` MUST still override it, and no call site names a model.
- **FR-002**: The default reasoning MUST be the lowest effort the default model accepts, `low`, with the reasoning left
  out of the answer: OpenRouter's `reasoning: {"effort": "low", "exclude": true}` on every chat call, the agent's steps
  and every structured call alike. It is a named configuration default; the call site sends what the settings give and
  sets no reasoning of its own.
- **FR-003**: `CARGOLINT_REASONING` MUST accept, in any case and with surrounding spaces ignored: an effort of
  OpenRouter's list (`minimal`, `low`, `medium`, `high`, `xhigh`, `max`), sent as `{"effort": <value>, "exclude": true}`;
  `off`, sent as `{"enabled": false}`; and `model`, which sends no reasoning parameter. Unset or empty means the default
  of FR-002.
- **FR-004**: Any other `CARGOLINT_REASONING` value MUST be refused when the settings are read, with an error that
  names the accepted values; no call is made with it.
- **FR-005**: The price table MUST hold the default model's list price ($0.825 input, $4.125 output per million tokens;
  OpenRouter, 2026-12-08), so that its calls are costed; reasoning tokens are costed as output tokens.
- **FR-006**: The evaluation scripts MUST record, with each run, the reasoning parameter its calls carried, read from
  the settings rather than written as a fixed value.
- **FR-007**: The README and `.env.example` MUST state the new defaults and the accepted values, and the README that
  the recorded evaluation results were measured on Gemini 2.5 Flash with reasoning off. The recorded results, histories
  and reports MUST stay unchanged.
- **FR-008**: Offline tests, with no API key and no model call, MUST cover the defaults and the request body a chat call
  sends with them; each kind of accepted value (an effort, an effort in mixed case with spaces, `off`, `model`) and what
  it sends; the refusal of unknown values; and the default model's price entry.
- **FR-009**: One single-line check on the new defaults, approved separately with a cap of $0.05, MUST report whether
  the check finished, its latency, its prompt, completion and reasoning tokens and its cost. The re-baseline's estimate
  MUST be derived from it.
- **FR-010**: The re-baseline MUST run the HS-6 evaluation three times on each of three sets with the new defaults: the
  120-line set with family exclusion on and iteration 23's settings (query expansion off, customs wording off,
  threshold 85, floor 0.40, the precedent override off and on as recorded); the coolant set and the outside set with
  feature 017's settings (the same, without family exclusion). It is paid: it MUST NOT start before the author approves
  its estimate, separately from this specification (approved on 2026-12-09 with a hard cap of $2.80 over the three
  sets; the runs stop if the spend passes it), and its spend MUST be read from the key's usage and reported against
  the approval.
- **FR-011**: The re-baseline's report MUST set the 120-line set's results against iteration 23 (per-line majority
  right, chapter and heading accuracy, the family metric and the wrong auto-accepts counted per line by majority), and
  the coolant and outside sets' against feature 017's after-runs (coolant iteration 10, outside iteration 3: majority
  right and the wrong auto-accepts counted per line by majority), each with the precedent override off and on and the
  per-run numbers next to them; the vague flag and the route of every coolant line in every run; and the cost, the time
  and the tokens (prompt, completion, reasoning). The coolant result MUST be linked to issue #23.
- **FR-012**: An HS-6 auto-accept that the ruling vote decided (the rulings' majority agrees on the top candidate) or
  the precedent override decided (it chose candidate 2 or 3) MUST also have the decided candidate's confidence at or
  above the confidence floor: the top candidate's confidence for the vote, the chosen candidate's for the override. A
  confidence exactly at the floor passes. Below the floor the line goes to review, with a reason that gives the
  rulings' agreement, the confidence and the floor, and the gate it records names the floor. When no eligible ruling
  votes, the fallback MUST auto-accept only at a confidence at or above the higher of the threshold and the floor (the
  threshold can't be lower than the floor there; exactly that bar passes), and its review reason names the bar. The
  floor never auto-accepts a line on its own and is not used at the CN-8, whose fallback keeps the threshold.
- **FR-013**: The floor MUST be a named configuration default of 95, overridden by `CARGOLINT_AUTO_ACCEPT_FLOOR`: an
  integer from 0 to 100, surrounding spaces ignored, unset or empty meaning the default. Any other value MUST be
  refused when the settings are read, with an error that names the accepted range. A shipment is routed with the floor
  read when it was created, as it keeps its threshold. The default was 92 until step 3 (the author's decision of
  2026-12-10): in step 2's run (iteration 34) two of the three wrong auto-accepts sat at exactly 92. Gemini 3.8
  Flash's confidences are discrete, so a floor of 93 or 94 would route its answers as 95 does (Assumptions).
- **FR-014**: Offline tests, with no API key and no model call, MUST cover the floor: at a floor of 95, a line the vote
  decides at confidence 94 goes to review and at 95 is auto-accepted; with the override, the chosen candidate's
  confidence decides, whatever the top candidate's; a line no ruling votes on goes to review at 94 and is
  auto-accepted at 95 with the threshold at 85, and needs the threshold when it is above the floor; the review reason; the store's route, recorded gate and ready-to-accept state; the clerk's explanation; and the setting's
  default, accepted values and refusals.
- **FR-015**: The HS-6 evaluation MUST route every run with the configured floor and record the floor with the run, and
  MUST be able to apply a floor to a stored run's answers with no model call, the precedent override off and on, for
  the 120-line, coolant and outside sets, recorded in the set's history and report as a replay. The floor of 92 MUST be
  replayed on the re-baseline's stored answers (iteration 32; coolant iteration 11; outside iteration 4), reporting per
  set the wrong and right auto-accepts and the lines sent to review, off and on.
- **FR-016**: The vagueness check's Chinese examples MUST show as vague a bare product noun whose code depends on what
  the goods are made of ("涂料") and a product with its composition but not its use where the use decides the code
  ("维生素C片，每片500毫克"), each beside a complete counterpart shown as acceptable ("水性丙烯酸内墙涂料",
  "维生素C片，每片500毫克，膳食补充剂"), added to feature 017's four pairs. No example is about coolants, oils or
  lubricants. Step 1b's third pair, a negative composition ("不含酒精的喷雾"), did not move coolant-2 in iteration 15
  and is reverted in step 2. The English instructions and examples, the data-block declaration and the answer format
  stay as they are.
- **FR-017**: No Chinese example may copy or paraphrase a line of the four evaluation files (the 120-line set, its 30
  Chinese renderings, the coolant set and the outside set): no example equals or contains one of their texts; the
  character-pair (bigram) Jaccard similarity of an example and a text is below 0.2; no example contains a coolant word;
  no evaluation text names the new examples' goods (paint, lacquer, varnish, vitamin, supplement; 涂料, 维生素); and
  no firm, ICS2 or alias rule matches an example, so the judgement sees each one. An offline test MUST check this.
- **FR-018**: The coolant set MUST be run three times on the new defaults with the examples and the floor, and again
  after step 1b's example pair and fallback. Each is paid: approved on 2026-12-09 as one run with a hard cap of $0.20,
  stopped if the spend passes it. Its report MUST give each coolant line's flag, route and code in every run, the
  majority right and the cost.
- **FR-019**: A line whose description is only a generic product noun of the list in
  `data/rules/generic_product_nouns.json` (each language half empty or a listed noun, spaces and punctuation aside)
  MUST be flagged Vague by rule before any model judgement, citing the list and the noun, as feature 001's FR-008 to
  FR-010 do for their lists. The firm and ICS2 lists keep their precedence, and a noun the rest of the line qualifies
  is left to the judgement. The list starts with 冷却液 alone; another noun joins it only by the author's decision.
  Offline tests MUST cover the match, the lines left to the judgement, the citation and that no model call is made.
- **FR-020**: Step 2's runs MUST use reasoning low and the floor of 92: the 120-line set once, family exclusion on,
  the precedent override off and on; the coolant and outside sets three times each. They are paid: approved on
  2026-12-09 with a hard cap of $1.15 in total, stopped if the spend passes it. The report MUST set the 120-line run
  against iteration 32's per-run figures (right, chapter, heading, wrong auto-accepts and the lines that changed), the
  coolant set against iterations 14 and 15 and the outside set against iteration 5 (majority right, wrong
  auto-accepts, the coolant flags per line per run), and give the cost; the coolant result MUST be posted on issue #23.
- **FR-021**: Step 3 MUST make no model call: the default floor of 95 MUST be replayed, as FR-015 replays a floor, on
  the re-baseline's stored answers of the 120-line set (iteration 32) and on step 2's runs (iteration 34; coolant
  iteration 16; outside iteration 6), each recorded in its set's history and report as a replay. The report MUST give
  per set the wrong and right auto-accepts and the lines in review, by majority and per run, with the precedent
  override off and on, and check every success criterion.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With nothing set, every chat call names `google/gemini-3.8-flash` and carries
  `{"effort": "low", "exclude": true}`; with `CARGOLINT_CHAT_MODEL` set, it names that model.
- **SC-002**: Every accepted `CARGOLINT_REASONING` value sends the parameter FR-003 gives it, and every other value
  stops the settings with the error of FR-004.
- **SC-003**: The single-line check on the new defaults finishes without a model error, with the line flagged,
  classified and routed, for at most $0.05.
- **SC-004**: On the re-baseline's stored answers of the 120-line set, routed with the confidence floor at its default
  of 95 by offline replay (FR-012, FR-015, FR-021; iteration 35, the replay of iteration 32 at 95), the wrong
  auto-accepts counted per line by majority (a line auto-accepted with a wrong top-1 in at least 2 of its 3 runs) are
  at most iteration 23's 2, and the per-line majority right is at least iteration 23's 75 of 120. Pass or fail is
  judged with the precedent override off, against 75 and 2; the override-on numbers (78 and 2 in iteration 23) are
  computed the same way and reported alongside, with the right auto-accepts and the lines the floor sends to review.
  (Without the floor the re-baseline had 5 and 6; at 92, iteration 33, 1 and 1.)
- **SC-005**: The re-baseline's spend stays within the approved amount ($2.80 over the three sets), and the approval
  precedes its first paid call.
- **SC-006**: The offline suite passes without an API key, with the tests of FR-008 in it.
- **SC-007**: In the coolant set's three runs on the new defaults (FR-018, FR-020), 冷却液 (coolant-8) is flagged vague
  and routed to the shipper in every run, as feature 017's SC-002 required on Gemini 2.5 Flash. Coolant-2
  (没有矿物基础油的冷却液) is not part of it (the author's decision of 2026-12-09, step 2): a known limitation, recorded
  in the Assumptions with issue #23 and backlog item 4. Coolant-1 (冷却液 矿物油含量大于70%) is not part of it (the author's decision of 2026-12-09):
  heading 3403 excludes preparations containing, as basic constituents, 70 % or more by weight of petroleum oils, so
  coolant-1 is 2710.19 at HS-6 whatever its use, which decides only the CN subdivision. The coolant set has always
  expected 2710.19 for it (backlog item 10), and asking the shipper for its use would ask a question its HS-6 does not
  need. (The re-baseline's coolant runs, before the examples, flagged none of the three; with the examples, iteration
  14 flagged coolant-8 in every run and iteration 15 in two of three.)
- **SC-008**: Offline, at a floor of 95: a line the rulings' vote auto-accepts stays auto-accepted at confidence 95
  and goes to review at 94; an override goes to review when its chosen candidate's confidence is below the floor,
  whatever the top candidate's; and a line no ruling votes on goes to review at 94 and is auto-accepted at 95 with the
  threshold at 85.
- **SC-009**: Offline, no Chinese example of the vagueness check copies or paraphrases a line of the evaluation files,
  by the checks of FR-017.
- **SC-010**: In step 2's one run of the 120-line set (FR-020), routed at the default floor of 95 by offline replay
  (iteration 36, the replay of iteration 34; FR-021), with the precedent override off, the right count is within
  iteration 32's per-run range widened by 3 on each side (87 to 89, so 84 to 92), and the wrong auto-accepts in that
  run are at most 2; the override-on numbers are reported alongside. The majority figures stay SC-004's (iteration
  35); one run confirms that the new code does not move the set, a deliberate cost choice (Assumptions). (At the floor
  of 92 the run itself, iteration 34, had 3 wrong auto-accepts, two of them at exactly 92.)

## Assumptions

- **The lowest effort is low.** OpenRouter lists low, medium and high for Gemini 3.8 Flash (2026-12-08); `minimal` is
  OpenRouter's lowest value but not one this model lists.
- **Leaving the reasoning out loses nothing the clerk sees.** The app reads the answer only. The reasoning text the
  clerk sees beside each HS-6 candidate (constitution Principle III) is a field of the model's answer, not the model's
  internal reasoning.
- **The acceptance bar.** The input names the re-baseline as the acceptance without a bar. The default here is no
  regression against the 2.5 Flash baseline (SC-004), set the way feature 017's SC-003 set its own; on a miss the
  author decides, since the old model cannot come back.
- **The re-baseline is the HS-6 evaluation on the 120-line, coolant and outside sets.** The author added the coolant and
  outside sets and SC-007 on 2026-12-09, after issue #23. The CN-8 and end-to-end evaluations and the 30 Chinese
  renderings are not re-run here; their recorded numbers stay Gemini 2.5 Flash history. Feature 001's SC-010 (the
  12-line sample shipment and two follow-up questions under €0.10) is measured by the live budget test, which is not
  run here either.
- **Cost.** At list prices Gemini 3.8 Flash costs 2.75 times Gemini 2.5 Flash per input token and 1.65 times per output
  token, and its reasoning tokens are output tokens that Gemini 2.5 Flash, with reasoning off, did not produce.
- **The floor needs a constitution amendment; the switch did not.** No principle names the chat model or its reasoning;
  Gemini 2.5 Flash appears only in the 1.5.0 entry of the amendment log, which records why the default moved then. But
  Principle I allowed the model's confidence as a routing input only as the fallback when no eligible ruling votes, and
  left open whether that stays until confidence was tested with another model. Amendment 1.12.0 adds the floor, keeps
  the fallback with a threshold never below the floor at the HS-6, and cites the threshold analysis as that test. It
  was made again through `/speckit-constitution` in step 1b, as the governance section requires, and its entry's
  default was corrected to 95 through it in step 3; 1.12.0 is not on main yet, so the correction stays within it.
- **The default floor, 95,** is the author's choice of 2026-12-10 (step 3). The first default, 92, was the lowest
  floor that kept the wrong auto-accepts at 2 or fewer in every run as well as by majority (90 meets the count by
  majority but leaves 3 in one run); step 2's run then had 3 at 92, two of them at exactly 92, so 92 left no margin of
  one confidence step. At 95 the replays keep 1 by majority and 1 in every run; the price is fewer right auto-accepts
  (48 by majority on the 120-line set, against 55 at 92 and 66 with no floor) and more lines in review.
- **Gemini 3.8 Flash's confidences are discrete.** In every stored Gemini 3.8 Flash run of this feature (120-line
  iterations 32 and 34, coolant iterations 11, 12 and 14 to 16, outside iterations 4 and 6), every confidence of 80 or
  more was 80, 85, 88, 90, 92, 95 or 98, and none was 93 or 94. On these answers a floor of 93 or 94 routes as 95
  does, so 95 is the next step above 92. The ranking prompt allows any integer from 0 to 100, so this describes how
  the model answers, not a rule the app relies on: a 93 or 94 would go to review at the floor of 95.
- **The floor is configuration.** The Admin page keeps the threshold only, as the UI Design Contract lists it; at the
  HS-6 a threshold below the floor has no effect.
- **Where the examples and the rule are measured.** Step 2 runs the coolant and outside sets three times and the
  120-line set once (FR-020); the 30 Chinese renderings are not re-run.
- **Coolant-2 is a known limitation.** 没有矿物基础油的冷却液 states a negative composition and no use, and its HS-6 depends
  on the use (3820.00 for an engine coolant, 3403.99 for a metal-working one). On Gemini 3.8 Flash the judgement reads
  it as a specified coolant in every run measured (iterations 11, 12, 14 and 15), and no example moved it; it is not a
  bare noun, so FR-019's rule does not take it. It has gone to review in every run, as the rulings disagree with the
  model's code, and never auto-accepted, so a clerk sees it. Asking the shipper for the use is backlog item 4's
  line-specific question; issue #23 tracks it.
- **One run confirms the 120-line set, a deliberate cost choice.** The majority figures come from iteration 35
  (iteration 33 at the first default of 92), the floor replayed on iteration 32's stored answers with no model call.
  Step 2 runs the set once, about a third of a three-run re-baseline (about $0.38 against $1.12), to confirm that the
  new code (the floor, the fallback, the rule and the examples) does not move it; one run's right count varied from 87
  to 89 in iteration 32, so a band of 3 around that range tells a regression from run-to-run noise. The author chose
  this on 2026-12-09.
- **Coolant-1's HS-6 does not depend on its use.** Heading 3403 excludes preparations containing, as basic
  constituents, 70 % or more by weight of petroleum oils, and heading 2710 takes them, so 冷却液 矿物油含量大于70% is
  2710.19 whatever it is used for; the use decides only its CN subdivision, a CN-8 question, not a vague line. Backlog
  item 17 said it "still needs the intended use to choose between 2710.19 and 3403.99", against item 10's label of
  2710.19; item 17 is corrected.
- **Out of scope**: checking an effort against the model's own list (it would need the model list at start-up); passing
  the reasoning back between the agent's steps; the customs-wording cap; backlog item 16's error messages; re-running
  the CN-8 and end-to-end evaluations; the floor on the Admin page or at the CN-8; re-running the 30 Chinese renderings;
  more than one run of the 120-line set in step 2; any model call in step 3; tuning the examples with further paid
  runs; generic nouns beyond 冷却液 (backlog item 27).
