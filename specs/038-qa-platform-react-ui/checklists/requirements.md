# Specification Quality Checklist: The QA Platform Starts the API and the React UI

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-14
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Validation run 1 (2026-12-14, the draft before the clarify answers): one item failed. Nine questions were open and
  were sent to the author through the coordinator; each part they touched carried the proposed answer, marked
  "(proposed, question n)", in place of a [NEEDS CLARIFICATION] marker. That is more than the three markers
  `/speckit-specify` allows: the author's rule is that every open point goes to the author and none is settled by a
  guess.
- Validation run 2 (2026-12-14, after the author's answers 1A 2B 3A 4A 5A 6A 7A 8A 9A, with additions to 1, 5, 6, 7,
  8 and 9, and the seventh assumption replaced): all items pass, 15/16 to 16/16. No marker remains. The condition of
  answer 2, that the agents' own test runs see `TEST_DIR`, was checked before the plan and held in that local check
  (reworded in run 5: the platform's CI decides, and a failing case there stops the work). The sections touched were
  the Background, the Clarifications, User Stories 2, 3, 5 and 6, the Edge Cases,
  FR-001 to FR-008 (three new: the label's creation, `TEST_DIR` as a documented value and its test), FR-014, FR-016,
  FR-021, FR-025 to FR-027, FR-030 to FR-034, FR-036, FR-044, FR-050 to FR-052, FR-054, the Key Entities, SC-002,
  SC-004, SC-006 to SC-008 and the Assumptions. The spec has 43 FR and 11 SC.
- Validation run 3 (2026-12-14, after the plan): all items pass. The plan's facts changed five sentences: FR-003
  says that an empty label counts as left out; FR-008 and SC-004 say "no assertion of the platform's existing tests
  changes", since three stand-ins of its suite gain output; FR-033 and User Story 6 count a wrong input with a wrong
  expectation, as kept test 6 sends a file the parser refuses (narrowed in run 4); FR-050 and the Background say what
  the Streamlit run of every pull request keeps costing; and the Background counts ten platform pull requests since
  the pin, not nine. No requirement or criterion was added or removed: 43 FR and 11 SC.
- Validation run 4 (2026-12-15, after the author's answers on the plan's seven choices: five accepted, two
  changed): all items pass. The sections touched were the Clarifications (a session of 2026-12-15), User Story 1
  (a seventh scenario: no second attempt), User Story 6 (the input rule as a scenario of its own), the Edge Cases (a
  test that passes only on a second try), FR-031 (no retry in the React suite, with or without `CI` set), FR-032
  (the list names the clause of each corrected expectation and each corrected input), FR-033 (a test's input is
  corrected only where the test's own purpose is not the refusal of that input), the Key Entities and SC-002. No
  requirement or criterion was added or removed: 43 FR and 11 SC.
- Validation run 5 (2026-12-15, after the spec's first review: no must-fix finding, 13 should-fix, 17 nits; the
  author answered the five findings that were theirs, and the other 25 were corrected as the review directed): all
  items pass. The sections touched were the Background (the Streamlit run keeps the agents' key), the
  Clarifications (the five answers; notes at decision 2 and at answers 1, 2, 7 and 9), User Story 1 (scenarios 1
  and 5), User Story 2 (no label step on the default path; "with their comments"), User Story 5 (the watched
  pushes), the Edge Cases (a heal label of the caller's own, a generated test with a long wait, a Streamlit test
  that fails on a watched push), the paragraph before the requirements (the documents PR), FR-002, FR-004 and
  FR-005 (the label is created only for a label other than `auto-heal`), FR-013, FR-014 (one approval for every
  push of the pin PR), FR-033 (a wait whose limit is the asserted requirement counts as an expectation), FR-045,
  FR-047, FR-050 (the Streamlit run's exposure and the watch rule), FR-051, FR-052 (the worst case of one push),
  FR-054 (the stand-in with `[skip ci]`, the generate proof at the agents' limits, the documents PR), SC-001,
  SC-003, SC-004, SC-005 (what is checked, and by which tests), SC-007 (only the React runs are free), SC-008,
  SC-010 (where the 15 minutes come from) and the Assumptions. No requirement or criterion was added or removed:
  43 FR and 11 SC.
- Validation run 6 (2026-12-15, after the author's answers on the readings that run 5 had marked, in two rounds):
  all items pass. The sections touched were the Clarifications (a block with the author's words), User Story 5
  (scenario 3), FR-050 (no approval gate of its own for the feature PR's pushes: the author's answer and the figure
  approved for the pin PR's pushes cover them, and the author is asked again only if C changes or a push would pass
  the cap) and FR-051 (the React run watched from the key's commit until the merge; the heal proof keeps its own
  approval; after the merge the approved cost statement applies, except the fifth docs PR (T061), whose two runs
  stay watched).
  Outside spec.md: the tasks have four gates again (T044 cites the approval and asks nothing), and the run of the
  start command under Linux installs Node 24, `uv` and `pipx` in WSL at user level only. No requirement or
  criterion was added or removed: 43 FR and 11 SC.
- Validation run 7 (2026-12-15, after the platform pull request's first review: GitHub refuses to create a label for a
  token without `issues: write`, and the author dropped the label's creation): all items pass. The sections touched
  were the Clarifications (the answer and its three points, with notes at answer 1, the seventh assumption and the
  answer on the default path), User Story 2 (its introduction and scenario 2), User Story 3 (its Independent Test: the
  label created beforehand), the Edge Cases (a heal label the repository does not have), FR-004 (the heal job creates
  no label; for a label of the caller's own it checks early, right after the platform's checkout, before anything is
  installed and before any agent runs, that the repository has it, and a missing or unreadable label fails the job
  with an `::error::` message and opens no pull request), FR-005, FR-008 (the documents say that the caller creates
  its label) and the Assumptions (the coordinator creates `auto-heal-react` once, before the key's commit). Outside
  spec.md: contracts/platform.md §1, §2, §4 and §6, research R-07, plan.md, data-model.md §3 and §6, and tasks T004,
  T007, T008, T011, T041, T050, T053 and T057. No requirement or criterion was added or removed: 43 FR and 11 SC.
- "No implementation details": the feature is about build and test tooling, and the author's requirement, four
  decisions and nine answers name it (the two repositories, the offline API's command, `npm run build`,
  `vite preview`, the ports, the pin, `PYTHONDONTWRITEBYTECODE=1`, scratch paths, `heal_label`, `TEST_DIR`,
  `tests/e2e-react/`, `tests/unit/test_qa_callers.py`, `test.fixme`). The spec quotes these and names the workflow
  files, the test folders and the checks, as the specs of features 035 and 039 name theirs. How the start command is
  written, how the root Playwright setup reads `TEST_DIR` and where each test lives are the plan's.
- "Technology-agnostic success criteria": the criteria name the checks, the suites and the pull requests, which are
  what the author sees; none names a library or a language.
