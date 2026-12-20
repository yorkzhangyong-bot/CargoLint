# Contract: "Ask the agent" on the React Admin screen

What the chat section shows, its copy, the states of its controls and the names the tests use. Feature 039's tokens,
shell, notices and request rules (`specs/039-react-frontend/contracts/ui.md` §1, §2) hold as they are. "API" in a cell
means the API's own text or value, shown as it comes (contracts/api-chat.md); everything quoted is the front end's
static copy, the design reference's. Untrusted and API texts are always rendered as text.

## 1. The side list

| Element | Content | Test name |
|---|---|---|
| Side list | "Rules", "Data", "Cost", "Quality", "Ask the agent"; Rules open at the start | `admin-nav` |
| The section | one card, white, 16 px corners, border `#E4E4E7`, at least 420 px high (the design reference's chat card) | `agent-chat` |

## 2. The card, top to bottom

| Element | Content and states | Test name |
|---|---|---|
| Welcome | an agent's bubble (left, `#F4F4F5`, 16 px corners, at most 80 % wide): the API's `welcome` segments, strong as bold and em as italic | `chat-welcome` |
| Quick action | a row under the welcome: the API's `label` in bold, its `hint` muted, and its `button` ("Go"); the button disabled with the API's `reason` while `can_send` is false | `chat-quick-action`, `chat-go` |
| … a refused or failed "Go" | in the quick action's row, under its label, hint and button, after a "Go" that the API refused or whose request failed while the API still answers: the API's `detail`, or feature 039's sentence for a request that failed. It goes with the next click on "Go" and when the section is left; a poll, an edit of the input or a send does not take it away. The view does not move | `chat-go-refusal` |
| Statement | a folded row with the API's `title`; opened, the API's segments with their line break, "Can:" and "Cannot:" bold | `chat-statement` |
| Conversation | the API's `entries` in their order, oldest first | |
| … a clerk's entry | a bubble on the right in the accent colour `#4F46E5`, white text, at most 80 % wide: the API's `text`; under it, smaller, the file's name or the pasted text, as the API returns them, with their line breaks | `chat-entry` (`data-role="user"`) |
| … an agent's entry | a bubble on the left in grey `#F4F4F5`, at most 80 % wide, holding the parts below in this order | `chat-entry` (`data-role="assistant"`, `data-kind`) |
| … label and steps | a folded row with the API's `label`; opened, one row per step: "✓", or "✗" when `ok` is false, the tool, " (app)" when `run_by` is "app", the summary and the seconds with one decimal (feature 039's progress row) | `chat-steps` |
| … counts | five small figure cards: the API's label over its value; the help as the card's description | `chat-counts` |
| … lines that need you | the API's `title`, then per item the line number in bold, the text, the flag's badge and the API's `ask`; the `more` text, or the `none` text alone | `chat-needs-you` |
| … terms | the API's segments, em as italic; a table of the API's columns and rows, 300 px high with its own scroll; above it a search field, label "Search the table", that narrows the rows to those holding the typed text in any column | `chat-terms`, `chat-terms-search` |
| … error | a destructive box (`#FEF2F2`, border `#FECACA`, text `#B91C1C`) with the API's `error` | `chat-error` |
| … notes | a folded row "Assistant notes" (the front end's copy, `web/src/lib/copy.ts: CHAT_NOTES`, kept equal to `ui/conversation.py`'s `NOTES` by `tests/web/test_chat_static.py`); opened, the API's `notes` as plain text with its line breaks | `chat-notes` |
| … text | the API's `text` as plain text with its line breaks | `chat-text` |
| … line cards | open when `folded` is false; else a folded row with the API's `label` ("Line results · 3"); only a typed check's record has cards. Each card: "Line {n} · " and the API's text, the flag's and the route's badges; the flag note, the failed note and the no-candidate note (API) muted; per candidate a bar of its confidence with "{code} {label} · {confidence}%" and the API's extras joined by " · "; the route note (API); under the cards the API's `estimate` | `chat-cards`, `chat-card` |
| … sources | a folded row with the API's `label`; opened, per group its name in bold and one row per item, "{id} — {title}", then the group's `more` text | `chat-sources` |
| … retrieval steps | a folded row with the API's `label`; opened, one row per item: the name in bold, the qualifier, ": " and the text | `chat-retrieval` |
| Progress | after the last entry, while the API's `progress` is set: an agent's bubble with a pulsing dot and the API's `label`, the steps as above, and, when `classified` is set, a bar of `done / of` with the API's text | `chat-progress` |
| Input | at the card's foot, above a top border: a text area of one row that grows with its text, labelled "Message the agent", placeholder "Ask about a line…", and the primary button "Send". Enter sends; Shift+Enter breaks the line; an Enter while an input method composes (`isComposing`, Chinese typed through an IME) confirms the character and sends nothing. WebKit (Safari) reports that Enter after the composition has ended, not marked as composing, so the text area also ignores an Enter whose `keyCode` is 229, and any Enter while a flag is set that `compositionstart` sets and that clears one tick after `compositionend`: the Enter in the same event turn as `compositionend` sends nothing, whatever its `keyCode`. The flag also clears when the text area loses focus or is disabled. "Send" is disabled while the text area holds no text other than white space. While `can_send` is false, the text area and "Send" are disabled, and the API's `reason` shows under them | `chat-input`, `chat-send`, `chat-reason` |
| Refusal | under the input after a refused send, or a send that failed while the API still answers: the API's `detail`, or feature 039's sentence for a request that failed; the text area keeps its text. One exception: after a `202` whose body broke off on its way the question runs, so the text area empties, and feature 039's sentence for that answer shows here, under the empty text area (§3, Sending) | `chat-refusal` |

**Badges**: a pill with the API's `word`, in feature 039's chip looks by the API's `colour`: `green` ready, `orange`
review, `blue` ask shipper, `red` destructive (`#FEF2F2` / `#B91C1C` / `#FECACA`), `gray` checking; any other colour
neutral, the word still shown. The word always shows, so no status is told by colour alone.

## 3. Behaviour

- **Reading**: the chat is read when the section opens; while the answer's `can_send` is false it is read again every
  second, and not otherwise; after "Send" or "Go" settles, answered or failed, it is read once more.
- **Sending**: "Send" or Enter posts the text area's text. A `202` or a `200` empties the text area, and so does a
  `202` whose body breaks off on its way: the question runs, as feature 039's other controls take a broken 202
  (`web/src/lib/errors.ts: startedAnyway`). After that broken `202`, feature 039's sentence "The answer broke off on its
  way. The page shows what the API stored." shows under the emptied text area, as it does under the goods box (§2,
  Refusal). It stays while the question runs and the text area is disabled, and goes with the next edit of the text
  area, with the next send, or when the section is left. A `400` or `409` shows its `detail` under the input and keeps
  the text. A request that fails while the API still answers shows feature 039's sentence there, keeps the text, and
  the chat is read again. "The API cannot be reached" and the lost session are the shell's (feature 039): while the API
  cannot be reached the shell shows its notice alone (`web/src/App.tsx:68`), so the unsent text is lost and the Admin
  screen opens on Rules again when the API answers.
- **Order and scroll**: the entries keep the API's order. The conversation scrolls to its end only after the
  operator's own send or quick action (new, the author's yes of 2026-12-19); an entry that arrives on its own, such as
  the record of a check started on Check shipment, does not move the view, and the answer to the operator's own
  question is such an entry: the view stays where the send left it.
- **Keyboard**: every folded row is a button with `aria-expanded`; the text area, "Send", "Go" and the search field are
  labelled and reachable with Tab; the focus is visible (feature 039's focus ring).

## 4. What differs from the design reference

| Reference | The React chat | Why |
|---|---|---|
| The greeting "Ask about any line, or paste the shipper's reply for the line open on the shipment page." | the API's welcome: today's full sentence with no line, "Ask about any line." with lines | answer 5b; with questions only (answer 1A) the second half would invite what the chat refuses |
| Sample bubbles of the clerk and the agent | the conversation as the API returns it | sample data only |
| An `input` | a text area of one row that grows, with the same look | a paste keeps its line breaks, as in the Streamlit chat's input, so that the sorting sees several descriptions (research R-09) |
| Nothing above the conversation but the greeting | the quick action and the folded statement under the welcome | today's chat (the Streamlit page) |
| Nothing under the input | the reason while no message can be sent, or a refusal | answer 5f |
