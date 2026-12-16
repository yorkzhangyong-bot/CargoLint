# Traceability: feature 038

The requirements and criteria of [spec.md](spec.md) that no test of CargoLint can check (plan.md, "Traceability"): the
platform pull request's requirements, which the platform's own suite proves in its repository; the approvals and the
paid runs; the documents; the comparisons with `main`; the traceability check itself; and the runs in CI. The tests
name what they cover in the files marked `FEATURE = "038"`: `tests/unit/test_qa_callers.py` (FR-010 to FR-013, FR-016,
FR-020 to FR-031, FR-044, SC-005), `tests/unit/test_react_suite.py` (FR-032 to FR-036, SC-002) and
`tests/api/test_test_routes.py` (FR-040, FR-041, SC-009).

The platform pull request is agentic-qa-platform#20, merged as b0748c1 on 2026-12-15 with its checks green; its suite
is `tests/run-tests.sh`, with the sections "test-and-heal.yml, heal_label input" and "TEST_DIR (both workflows give the
test folder to every test run and every agent step)", and `tests/engine-permissions/check.py`. The approvals and the
paid runs are listed in the descriptions of pull requests #42 (the pin PR) and #43 (this feature's pull request), with
C = $2.26, the author's per-run figure for one generate run at peak prices (2026-12-15).

- 038/FR-001: the input `heal_label`, default `auto-heal`, and the heal job's search, reuse and new pull request by
  it, are proven by the platform's suite, section "test-and-heal.yml, heal_label input" (its replays of the heal job
  for the default, a written-out `auto-heal` and `auto-heal-react`, with both kinds of pull request open), in
  agentic-qa-platform#20; CargoLint's tests cannot read the platform's repository. On CargoLint the heal proof's run
  49744217184 searched for `auto-heal-react` only and opened pull request #46 with that label.
- 038/FR-002: the default path as at c82a2ae and the branch `<label>/<run_id>` for another label: the same section
  (the cases "left-out", "empty" and "written-out", whose `gh` calls equal the search of c82a2ae word for word, with no
  label call), agentic-qa-platform#20; on CargoLint every Streamlit run after the pin kept the default, and the heal
  proof's branch was `auto-heal-react/49744217184`.
- 038/FR-003: the label's characters and length, and the stop before any test with a message that names the setting:
  the platform's suite, the cases of the step "Check the heal label" (`::error::heal_label must be …`),
  agentic-qa-platform#20.
- 038/FR-004: no label created, and the early check of a caller's own label with its two error messages and no pull
  request opened: the platform's suite, the cases of the step "Check that the heal label exists" (one `gh` label list
  call, its exit codes and messages), agentic-qa-platform#20 and its review rounds 1 and 2; on CargoLint the heal
  proof's step said "The label auto-heal-react exists." (run 49744217184), the label created by hand by the coordinator
  on 2026-12-16, before the key's commit.
- 038/FR-005: the platform's suite itself, green in agentic-qa-platform#20 with the cases of FR-001 to FR-004 and no
  assertion of its existing tests changed (its reviews).
- 038/FR-006: `TEST_DIR` for every test run and agent step of both workflows, and the README's paragraph: the
  platform's suite, section "TEST_DIR (both workflows give the test folder to every test run and every agent step)",
  and the README of agentic-qa-platform#20; on CargoLint the React runs chose the React suite by it (run 49739141680,
  "Running 53 tests using 1 worker").
- 038/FR-007: the proof of FR-006 on both engines with a fake model: the same section and
  `tests/engine-permissions/check.py`, the cases marked TEST_DIR (through the shell tool and through Playwright's test
  server), agentic-qa-platform#20.
- 038/FR-008: the input's description, the platform's README (the workflow reference, the heal pull request, the
  onboarding steps on labels, the exported values) and the caller template: the documentation of
  agentic-qa-platform#20, read in its review rounds 1 and 2; its diff leaves `generate-tests.yml` and the other jobs
  unchanged.
- 038/FR-014: the pin pull request #42 merged (9e38257, 2026-12-15) after the Test & heal run of its last push passed
  (run 49639929982, attempt 2: 6 passed, `browser-tests` green); the author's one approval for its pushes, given before
  the first push (T020: up to about $1.33 per push, cap $2.67), and its watched run (attempt 1 cancelled in "qa /
  Triage" before any agent: $0) are in #42's description.
- 038/FR-015: the documents themselves: `docs/qa-platform.md`, "The app in CI" (the workspace check and what it
  stops, the bytecode switch, the scratch paths, the demo knowledge base fetched again) and "Updating the platform"
  (the pin b0748c1), written in #42 and completed in #43 (the five points of #42's review, T062).
- 038/FR-016: `tests/unit/test_qa_callers.py`, new in #42 and written before its callers changed; the comparison with
  `main`, in which `tests/unit/test_qa_workflows.py` shows no line and no existing assertion changed (#42's and #43's
  descriptions).
- 038/FR-044: the React callers' tests of `tests/unit/test_qa_callers.py`, written before the callers (seen failing,
  9 tests, before 64cf66f) and before the key (T049's test, seen failing in both callers, before 4cf7b53), and the
  test of the root Playwright setup; `git diff public/main -- tests/unit/test_qa_workflows.py` shows no line.
- 038/FR-045: the documents themselves: `docs/qa-platform.md` (what runs when, the checks to require, the React UI in
  CI, the React suite and how to run it, generating tests for the React UI, the label `auto-heal-react`, the cost of a
  React run), `README.md`, `CLAUDE.md` and backlog items 38 and 33, in #43; item 38 is marked done only in the
  documents pull request.
- 038/FR-046: this file and the tests named above; the check `traceability` (`traceability.yml`,
  `scripts/check_traceability.py`) passes on #43 with it.
- 038/FR-047: the line `Spec-PR: #41` in #42 and #43; #42 from the branch `pin-qa-platform`, without a feature label,
  and #43 from `038-qa-platform-react-ui`, whose tests-traceability check passes; agentic-qa-platform#20 names #41 in
  its description.
- 038/FR-050: every paid run approved before it started, with its event, its estimate and a cap of twice the
  estimate, from C = $2.26: the pin PR's pushes (T020, 2026-12-15), the feature PR's pushes (T044, the author's answer
  of 2026-12-15), the cost statement for after the key (T048, 2026-12-16) and the heal proof (T051, 2026-12-16), each
  with its runs and their own costs in #42's and #43's descriptions.
- 038/FR-051: the React callers pushed without the key first (64cf66f, pushed in b4a307a; React run 49739141680 green),
  the author shown the React suite green on Linux and the cost statement, the key in a commit of its own after the
  approval (4cf7b53, pushed in 55d3714, 2026-12-16; React run 49742118752 green), and the React run of every push from
  then on watched with the Streamlit run (#43's description).
- 038/FR-052: the cost statement shown to the author before the key, on 2026-12-16: triage plus heal 2.96 × C ≈
  $6.69, triage plus defect report 1.38 × C ≈ $3.12, both after one triage 3.75 × C ≈ $8.48, one generate run
  4.74 × C ≈ $10.71, at the agents' time limits, with the note that stage 3 and item 40 bring more red runs (#43's
  description).
- 038/FR-053: the first React run's times, reported to the author on 2026-12-16 (run 49739141680: the ready address
  answered 17 s after the start command, the React UI's install, build and preview start within about 14 s of it; the
  suite 1.7 min; the test job 2 min 46 s; the run 3 min 5 s), in #43's description and `docs/qa-platform.md`.
- 038/FR-054: the heal proof, approved on 2026-12-16: the planted locator on `proof/038-heal`, pull request #45, React
  run 49744217184; triage read the one failure as selector drift; the healer's repair in draft pull request #46,
  labelled `auto-heal-react`, on `auto-heal-react/49744217184`; the stand-in #44, labelled `auto-heal` for the same
  base, untouched; the run's own cost next to its estimate in #43's description and in backlog item 38. The generate
  proof follows the merge, in the documents pull request.
- 038/SC-001: the React runs of #43's pushes: 49739141680 (b4a307a) and 49742118752 (55d3714), each 53 passed with
  `browser-tests-react` green and no agent job run, and the runs of the later pushes, listed in #43's description.
- 038/SC-003: `browser-tests` green on #42 (run 49639929982, attempt 2: 6 passed) and on #43 (runs 49739141494 and
  49742118534: 6 passed), with the tests of `main`; after #42 the two Streamlit callers differ from `main` by the pin,
  the scratch paths and the bytecode switch only, and #43 does not change them
  (`git diff public/main -- .github/workflows/test-and-heal.yml .github/workflows/generate-tests.yml` shows no line).
- 038/SC-004: the platform's suite and agentic-qa-platform#20, as for FR-002, FR-005 and FR-007; with the default
  path unchanged, no other consumer's caller had to change.
- 038/SC-006: the offline suite green in CI (the `tests` runs of #43, 49739140557 and 49742117248) and on the
  author's machine (2348 passed, 5 deselected, at 4cf7b53 and again at abfe505); `tests/unit/test_qa_workflows.py` as on `main`; no
  existing assertion changed.
- 038/SC-007: the React runs before the key cost nothing (the platform's triage job stops at its credentials check
  without a key, and none started); every Streamlit run of #42 and #43 was watched and none spent beyond its approval;
  every paid run is listed with its estimate, cap, approval and own cost in its pull request's description.
- 038/SC-008: the heal proof, as for FR-054: the plant came back repaired in #46, labelled `auto-heal-react`, while
  the stand-in #44, labelled `auto-heal` for the same base branch, got no commit and no comment. The generate proof
  and its cost follow in the documents pull request.
- 038/SC-010: the first React run took 3 min 5 s in all, within the 15 minutes, and the author has its build and
  start times (FR-053).
- 038/SC-011: the check `traceability` itself, which passes on #43 with this file.
