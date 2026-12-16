# The 53 Kept Tests

**Feature**: 038 · **File**: `tests/e2e-react/react-ui.spec.ts` · **Written**: 2026-12-15, tasks.md T033 (FR-032,
SC-002)

The 53 tests that the generate run 49033728049 wrote against feature 039's React UI (research R-10), kept in
`tests/e2e-react/`, and how each came through the runs against the offline API behind the built React UI
(quickstart.md §3). Each test that failed was handled by hand as FR-033 says (contracts/suites.md §3): its locator
or its wait corrected; or its expectation or its input corrected, with the clause it follows in a comment at the
corrected line; or, where the React UI contradicts feature 039's spec, an issue and `test.fixme`. No assertion was
removed or weakened, except kept test 4's exact count, which follows feature 039's SC-007's wording as "at least", by
the author's answer of 2026-12-16, and no test was taken out.

## The runs

All on the author's machine (Windows, the root's Playwright 1.65.1, one worker, no retry), with the offline API on
8010 behind `vite preview` on 4173.

- **The first run (T031)**: 43 passed and 10 failed, in 3.2 minutes: tests 3, 4, 6, 13, 15, 29, 33, 49, 55 and 57,
  each with the error that research R-10 records for it. Test 16, the eleventh of R-10, passed this time.
- **While correcting**: two more lines of test 13 failed once the line before them passed. Its snapshot caption
  was found twice, once in each tab. And in two runs it measured the places while the other tab's panel still
  showed, for a moment after the click, so the first picker shown was that panel's; run alone 30 times after the
  correction, test 13 passed each time. Two runs broke off for the machine and count for nothing: the preview server
  stopped in the middle of one, and the run after it found the offline API's password still set by the test that
  the stop had broken.
- **Three runs in a row after the last correction**: 53 passed each time, each test on its first attempt, in 2.1,
  2.0 and 2.0 minutes.

## The tests

| # | Title | Outcome | Clause the corrected expectation or input follows |
|---|---|---|---|
| 1 | `1. shows the empty state before any shipment [FR-015] [FR-001]` | unchanged |  |
| 2 | `2. creates two rows from two typed descriptions [FR-007] [FR-013]` | unchanged |  |
| 3 | `3. checks the sample invoice to 12 lines and the four cards [FR-008] [FR-013] [SC-002]` | corrected (expectation): the rows' `data-route` values are `ask_shipper`, `review` and `auto_accept`, line 10 `auto_accept` among the review lines; the order is unchanged | feature 039's `contracts/ui.md` §3.2, Table: "Each row carries `data-line-no` and `data-route` (API)"; feature 035's `contracts/api.md` §5: `route` is `store.effective_route(line)` |
| 4 | `4. shows progress and disables the running-check controls [FR-012] [FR-014] [SC-007]` | corrected (expectation): within two seconds of the moment the API's job lists step n, at least n steps show on screen (`expect.poll` on their count, `toBeGreaterThanOrEqual`), no longer exactly n within two seconds of the step before it, whose own 1.5 s that window included; the 2 000 ms stay ("at least": the author's answer of 2026-12-16, code review round 1) | feature 039's SC-007: "During a check, a finished step shows on screen within two seconds"; the job's `steps`, feature 035's `contracts/api.md` §4 |
| 5 | `5. asks before replacing a checked shipment and Cancel keeps it [FR-010]` | unchanged |  |
| 6 | `6. replaces the shipment only on Replace [FR-010] [FR-028]` | corrected (input): the file `description,quantity`, `Ceramic coffee mugs,10`, `Wooden chopsticks,20` in place of a file with the one column `description`; the test is about the replacement, not a refusal (research R-10) | feature 001's `contracts/tools.md` §1.1: a row is the header only when at least two known column names match; feature 035's `contracts/api.md` §3: the check of an uploaded file reads it with that parser |
| 7 | `7. shows the API's file refusals beside the upload [FR-008] [FR-037]` | unchanged |  |
| 8 | `8. accepts either size sentence for a 25 MB upload [FR-008]` | unchanged |  |
| 9 | `9. queues a typed line behind the running check [FR-011] [FR-012]` | unchanged |  |
| 10 | `10. fills the goods box from a Try example without sending [FR-007]` | unchanged |  |
| 11 | `11. refuses empty and over-limit descriptions and keeps the text [FR-007]` | unchanged |  |
| 12 | `12. opens a single typed line when its check ends [FR-015]` | unchanged |  |
| 13 | `13. shows the origin picker beside the check button in both tabs [FR-009]` | corrected (expectation, locator, wait): the picker's value `CN · China`; the snapshot caption of the open tab, since each tab has its own; the places measured once only the open tab's picker shows, since the other tab's panel still shows for a moment after the click | the value: feature 039's `contracts/ui.md` §3.1, Origin picker: each code shows as "{code} · {English name}" |
| 14 | `14. shows the permanent notice and the one-per-line placeholder [FR-007]` | unchanged |  |
| 15 | `15. opens a review line with its summary and four blocks [FR-016] [FR-017] [FR-018]` | corrected (locator): each level box found by its whole label, since "Subheading" holds "heading" |  |
| 16 | `16. shows solid and dashed levels and copies the code digits [FR-017]` | corrected (wait): the five level boxes read until the opened line's panel shows them; failed on 2026-12-14, passed in the first run of T031 |  |
| 18 | `18. accepts a typed HS-6 and sends the code in the field [FR-020] [FR-023]` | unchanged |  |
| 19 | `19. picks and confirms a TARIC-10 subdivision [FR-022] [FR-023]` | unchanged |  |
| 20 | `20. accepts a Ready auto-completed line [FR-022] [FR-023] [SC-007]` | unchanged |  |
| 21 | `21. locks an ICS2 line and shows the API's reasons [FR-023] [FR-025]` | unchanged |  |
| 22 | `22. changes the decided CN-8 and re-runs TARIC [FR-022] [FR-023]` | unchanged |  |
| 23 | `23. accepts all ready lines [FR-013]` | unchanged |  |
| 24 | `24. asks the shipper from a review line [FR-023] [FR-027]` | unchanged |  |
| 25 | `25. refuses a malformed typed HS-6 without changing the line [FR-023]` | unchanged |  |
| 26 | `26. deletes a line after its confirm and updates every surface [FR-024]` | unchanged |  |
| 27 | `27. disables a covered line's controls with the API's reason [FR-025]` | unchanged |  |
| 28 | `28. jumps inside the panel and keeps the foot fixed [FR-018]` | unchanged |  |
| 29 | `29. shows a failed Accept's sentence and re-reads the line [FR-037]` | corrected (input, expectation): the aborted request is `…/lines/3/accept`, not `…/lines/3/decision`; the sentence is expected at the foot, in the place of `not-confirmed`, not in `request-failed` | the input: feature 039's `contracts/ui.md` §4, "'Accept' sends what the API names": `accept_ready` → the plain acceptance, `POST /session/lines/{n}/accept` in feature 035's `contracts/api.md` §7; the expectation: feature 039's `contracts/ui.md` §4, Foot: "after a click whose request failed, the sentence of §2 by itself in its place", and §2, A request that failed: `request-failed` is the box of a read |
| 32 | `32. re-checks an edited line into review [FR-026]` | unchanged |  |
| 33 | `33. refuses an empty description re-check [FR-026]` | corrected (expectation): one request is sent, not none; the refusal at the field and the input stay | feature 039's FR-026: "Re-check this line" sends the description field's text, and the API's refusals show at the field |
| 34 | `34. re-checks one line from the shipper's reply [FR-016] [FR-026]` | unchanged |  |
| 35 | `35. disables the reply while another line's job runs [FR-026]` | unchanged |  |
| 36 | `36. re-applies the tariff on an origin change [FR-009]` | unchanged |  |
| 37 | `37. keeps the origin for the next shipment [FR-009]` | unchanged |  |
| 38 | `38. shows and copies the email in English and Chinese [FR-027] [FR-039]` | unchanged |  |
| 39 | `39. hides the email card when no line asks the shipper [FR-027]` | unchanged |  |
| 40 | `40. downloads the API's CSV from the page and the confirm [FR-028]` | unchanged |  |
| 41 | `41. shows the Admin sections, the threshold, the floor and the switch [FR-029] [FR-030]` | unchanged |  |
| 42 | `42. keeps a threshold change and routes lines by the API [FR-030]` | unchanged |  |
| 43 | `43. writes the hybrid switch through the API [FR-030]` | unchanged |  |
| 44 | `44. shows the API's data statements and the disabled Refresh [FR-031]` | unchanged |  |
| 45 | `45. shows the shipment's and session's cost in euros [FR-032]` | unchanged |  |
| 46 | `46. shows the quality rows and exports the audit trail [FR-033]` | unchanged |  |
| 47 | `47. navigates between the screens without losing the shipment [FR-001]` | unchanged |  |
| 48 | `48. gates the UI with a memory-only password [FR-003] [SC-010]` | unchanged |  |
| 49 | `49. recovers from a lost session and keeps the unsent input [FR-004]` | corrected (locator): the sentence read inside the notice, without the label of its "Dismiss" button |  |
| 50 | `50. keeps the shipment through a reload [FR-004]` | unchanged |  |
| 51 | `51. renders hostile text as text everywhere [FR-036] [SC-006]` | unchanged |  |
| 52 | `52. sends only same-origin requests [FR-006] [SC-008]` | unchanged |  |
| 54 | `54. is keyboard operable with focus taken and returned [FR-038]` | unchanged |  |
| 55 | `55. reports a failed clipboard copy [FR-017]` | corrected (expectation): the box shows the sentence and the digits to copy by hand, `Copying failed. Select the text and copy it by hand. 9617000000` | the sentence: feature 039's `contracts/ui.md` §2, Short messages; the digits: the box `copy-failed` of feature 039's `web/src/features/detail/Summary.tsx`, pinned by its component test `Summary.test.tsx`; feature 039's FR-017 names which digits |
| 56 | `56. omits the mockup-only elements and footer [FR-002]` | unchanged |  |
| 57 | `57. reflows the panel under the table in a narrow window [FR-002]` | corrected (expectation): at 1024 px the "Origin" header is cut and ends in "…"; at 1440 and 1280 px it still shows whole | feature 039's `contracts/ui.md` §6: with the panel open, the "Origin" header ends in "…" in a window narrower than about 1120 px (the author's answer of 2026-12-12) |

## Totals

53 tests: 42 unchanged, 11 corrected, none marked `test.fixme`, so no issue was opened. Among
the 11: 7 corrected expectations (tests 3, 4, 13, 29, 33, 55 and 57), 2 corrected inputs (tests 6 and
29), 3 corrected locators (tests 13, 15 and 49) and 2 corrected waits (tests 13 and 16).
