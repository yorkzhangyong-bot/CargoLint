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
  names this specification's pull request.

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

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: With nothing set, every chat call names `google/gemini-3.8-flash` and carries
  `{"effort": "low", "exclude": true}`; with `CARGOLINT_CHAT_MODEL` set, it names that model.
- **SC-002**: Every accepted `CARGOLINT_REASONING` value sends the parameter FR-003 gives it, and every other value
  stops the settings with the error of FR-004.
- **SC-003**: The single-line check on the new defaults finishes without a model error, with the line flagged,
  classified and routed, for at most $0.05.
- **SC-004**: In the re-baseline the per-line majority right is at least iteration 23's 75 of 120, and the wrong
  auto-accepts counted per line by majority (a line auto-accepted with a wrong top-1 in at least 2 of its 3 runs) are at
  most iteration 23's 2. Pass or fail is judged with the precedent override off, against 75 and 2; the override-on
  numbers (78 and 2 in iteration 23) are computed the same way and reported alongside.
- **SC-005**: The re-baseline's spend stays within the approved amount ($2.80 over the three sets), and the approval
  precedes its first paid call.
- **SC-006**: The offline suite passes without an API key, with the tests of FR-008 in it.
- **SC-007**: In the re-baseline's coolant runs, 冷却液 (coolant-8), coolant-1 and coolant-2 are flagged vague and routed
  to the shipper in every one of the three runs, as feature 017's SC-002 required on Gemini 2.5 Flash.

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
- **The constitution needs no amendment.** No principle names the chat model or its reasoning; Gemini 2.5 Flash appears
  only in the 1.5.0 entry of the amendment log, which records why the default moved then.
- **Out of scope**: checking an effort against the model's own list (it would need the model list at start-up); passing
  the reasoning back between the agent's steps; the customs-wording cap; backlog item 16's error messages; re-running
  the CN-8 and end-to-end evaluations.
