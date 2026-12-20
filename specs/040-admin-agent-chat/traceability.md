# Traceability: feature 040

The requirements of [spec.md](spec.md) that no test marked for this feature can read: that nothing was paid, the
documents, the traceability check itself, and the criterion that every element of the Streamlit chat has its place
(docs/qa-platform.md, "Traceability"). Every other requirement and criterion is named by a test, as `040/FR-###` or
`040/SC-###`, or in a file marked `FEATURE = "040"`: the moved rules (tests/unit/test_agent_chat.py,
tests/unit/test_conversation.py), the Streamlit chat's characterization test (tests/ui/test_chat_page.py), the chat's
endpoints (tests/api/test_chat.py), the Python side of the React chat's tests (tests/web/test_offline_question.py,
tests/web/test_chat_fixtures.py, tests/web/test_chat_static.py), the component tests (web/src/api/chatTypes.test.ts,
web/src/api/chatQueries.test.tsx, web/src/features/admin/chat/\*.test.tsx) and the React suite's file
(tests/e2e-react/agent-chat.spec.ts), whose last test reads the offline API's state for SC-007. Three existing tests
that the author allowed to change name their requirement with the feature's label:
tests/adversarial/test_fencing_coverage.py (040/FR-021), web/src/features/admin/AdminScreen.test.tsx and kept test 41
of tests/e2e-react/react-ui.spec.ts (both 040/FR-012).

- 040/FR-019: nothing in this feature calls a model or spends credits, and no test can read what was not run: no live
  test (`pytest -m live` is deselected by default and was not started), no evaluation and no QA generate run. The
  record is the run's own: every test run of this feature is offline, the fixtures' generator and the offline API run
  behind the guard that removes the key and makes the real clients refuse, and the offline API reports
  `{"has_key": false, "real_client_calls": 0}` after the React suite (tasks T035, T039; the pull request's results).
- 040/FR-020: the documents: feature 035's API contract (`specs/035-api-layer/contracts/api.md`: §1, §4 and the new
  §12, each change marked "(feature 040)"; tasks T018); the README (the question on the process-wide slot, what is
  refused while a job runs, the three endpoints, the API's tests, the React UI's section and the repository layout;
  tasks T036); docs/backlog.md (item 40, item 33's stage 2 and stage 3, item 36 and the new item 44; tasks T037); and
  the React suite's README (the question's scripted answer and the pointers, the sentence on the one agent turn at a
  time, and kept test 41's line 695; tasks T023, T025). No test reads prose; the review does.
- 040/FR-022: the traceability check itself: `scripts/check_traceability.py`, which `traceability.yml` runs on every
  pull request to main and again when its description is edited, with this file among its inputs (tasks T038, T039).
- 040/SC-008: no test names it. Its record is the table below: every row of the plan's parity table with what the
  React chat does and the test files that reach it. The rows marked "not offered" are the spec's recorded exceptions
  (the author's answers 1A and 5d of 2026-12-19); a test pins what the chat does in their place.

## The parity table and its tests (SC-008)

The rows are the plan's ("Parity table"). "API" is tests/api/test_chat.py; "rules" is tests/unit/test_agent_chat.py and
tests/unit/test_conversation.py; the component tests are named by their file under web/src/features/admin/chat/, and
"suite" is tests/e2e-react/agent-chat.spec.ts.

| # | The Streamlit chat | The React chat | Tests |
|---|---|---|---|
| 1 | "Ask the agent", fifth section of the Admin switch | fifth entry of the Admin side list (same) | web/src/features/admin/AdminScreen.test.tsx; suite; tests/e2e-react/react-ui.spec.ts, kept test 41 |
| 2 | The welcome with no line, the route words bold | the same text at the card's top (same) | rules; API; AgentChat, Segments; suite |
| 3 | The caption once the shipment has lines | "Ask about any line." (new, answer 5b) | rules; API; AgentChat; suite |
| 4 | "Which terms does customs reject?" with its hint and "Go" | the same, under the welcome (same) | rules; API; QuickAction, AgentChat; suite |
| 5 | "What I can and cannot do", folded | the same, folded (same) | rules; API; AgentChat, Segments; suite |
| 6 | The input under the welcome; its two placeholders | the input at the card's foot, "Message the agent", "Ask about a line…", "Send"; Enter, Shift+Enter, an Enter during an IME composition (new, answers 5a, 5c) | ChatInput, AgentChat; tests/web/test_chat_static.py; suite |
| 7 | The input and "Go" disabled while a job runs | disabled with "Wait for the running check" (new reason shown, answer 5f) | API; ChatInput, QuickAction, AgentChat; suite |
| 8 | A question: an agent turn with history and the main page's selected line | an agent turn with history and the line the question names (new selection, answer 3A) | rules; API; web/src/api/chatQueries.test.tsx; AgentChat; suite |
| 9 | Pasted descriptions added and checked | the pointer to Check shipment (not offered, answer 1A) | rules; API; AgentChat; suite |
| 10 | A shipper's reply applied by an agent turn | the pointer to Check shipment (not offered, answer 1A); a reply applied there shows in the chat | rules; API; AgentChat, RecordParts; suite |
| 11 | The 50-line refusal | none: a paste gets the pointer (not offered) | rules; API |
| 12 | The hint under a question | none (not offered, answer 5d) | rules; API |
| 13 | The conversation, newest turn first | oldest entry first (new order, answer 5a) | API; AgentChat; suite |
| 14 | The clerk's entries with the file's name or the pasted text | the same (same) | rules; API; AgentChat; suite |
| 15 | A record's label and steps, folded | the same (same) | rules; API; RecordParts, ChatProgress; suite |
| 16 | The five counts and "Lines that need you" | five figure cards and the list (same) | rules; API; RecordParts; suite |
| 17 | The line cards of a typed check, open on the latest record, else under "Line results · n" | the same, the badges in the React chips' looks (same) | rules; API; LineCards, RecordParts; suite |
| 18 | "Assistant notes", folded; the agent's text | the same, as plain text with its line breaks (same) | rules; API; RecordParts, AgentChat; tests/web/test_chat_static.py; suite |
| 19 | Sources, grouped, folded | the same (same) | rules; API; SourcesList; suite |
| 20 | Retrieval steps of a line, folded | the same (same) | rules; API; RetrievalSteps; suite |
| 21 | "I could not finish this: …" in an error box | a destructive box (same) | rules; API; RecordParts |
| 22 | The terms answer and its searchable table | the same, with a search field (same) | rules; API; TermsTable; suite |
| 23 | A running job's progress, with "k / n lines classified" | at the end of the conversation (same, another place, answer 5a) | rules; API; ChatProgress, AgentChat; web/src/api/chatQueries.test.tsx; suite |
| 24 | none | a question that waits for another session's turn shows its label (new, answers 4b, 5g) | API; ChatProgress; web/src/api/chatQueries.test.tsx |
| 25 | none | the view moves to the conversation's end after the operator's own send or quick action, and never on its own (new) | AgentChat |

The Streamlit page itself is pinned by tests/ui/test_chat_page.py, which passes unchanged before and after the move
(SC-002).
