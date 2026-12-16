# Proof spec: three things the React UI shows

This is not a feature. It is the input of one run of the React generate caller, the generate proof of feature 038
(`specs/038-qa-platform-react-ui/spec.md`, FR-054): a spec small enough for a short run, on things the React UI
shows with recorded answers. Its requirements have ids of their own, `P-1` to `P-3`.

## The app under test

CargoLint's React UI: the screen "Check shipment" at `/` and the screen "Admin" at `/admin`. The workflow serves it
at the app address, over an API that answers from recordings: no model is called and no key exists. Tests go in
`tests/e2e-react/`, beside the existing ones; `react-fixtures.ts` and the page objects under `pages/` there show how
the existing tests reach the screens.

## Requirements

- **P-1**: Before any shipment is checked, the screen "Check shipment" shows its empty state with the text "No
  lines checked yet", and shows no count card and no table of lines.
- **P-2**: When the clerk types the two goods descriptions "Ceramic coffee mugs" and "Wooden chopsticks", one per
  line, into the goods-description box and presses "Check lines", the table shows two rows, one with each
  description, and the card "All lines" shows 2.
- **P-3**: The screen "Admin" shows its four sections, Rules, Data, Cost and Quality, and a link back to "Check
  shipment".

## Known behaviour

- **Recorded answers.** The API under test knows the two descriptions of P-2 and the sample invoice. Any other
  description is shown as vague, with no code. Do not assert a code or a route for a description that is not named
  here.
- **One check at a time.** The API runs one check at a time for all sessions, so the tests run in order, in one
  worker.
- **Each test cleans up.** Import `test` and `expect` from `tests/e2e-react/react-fixtures.ts`, never from
  `@playwright/test`: its automatic fixture clears the demo password, resets the delay and drops the tab's session
  after every test, so a test needs no cleanup of its own.
- **Dates.** The screen may show a warning that counts the days since the knowledge base was built. The number
  changes every day; do not assert it.
- **Not part of this spec**: uploading a file, the password gate, a line's detail panel, accepting a line, the
  email draft and the CSV download. The existing tests cover them.
