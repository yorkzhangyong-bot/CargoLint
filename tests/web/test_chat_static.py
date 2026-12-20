"""Static checks of the React chat (feature 040; spec FR-015). The chat shows the API's texts. The front end's own
copy is the design reference's ("Message the agent", "Ask about a line…", "Send"), the search field's label of
contracts/ui.md ("Search the table") and one label of Python's that the answer does not carry: "Assistant notes", the
folded row of a record's notes. The answer holds the notes' text only, so the row's label is kept equal to
ui.conversation.NOTES here, as tests/web/test_web_static.py keeps feature 039's shared values."""
from __future__ import annotations

import json
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
pytestmark = pytest.mark.unit

FEATURE = "040"


# FR-015
def test_the_notes_label_is_pythons_and_the_chats_other_copy_is_the_design_references():
    from ui import conversation

    copy = (WEB / "src" / "lib" / "copy.ts").read_text(encoding="utf-8")
    assert f"export const CHAT_NOTES = {json.dumps(conversation.NOTES)}" in copy
    for name, text in (("CHAT_INPUT_LABEL", "Message the agent"), ("CHAT_PLACEHOLDER", "Ask about a line…"), ("CHAT_SEND", "Send"),
                       ("CHAT_SEARCH", "Search the table")):
        assert f"export const {name} = {json.dumps(text, ensure_ascii=False)}" in copy, name
