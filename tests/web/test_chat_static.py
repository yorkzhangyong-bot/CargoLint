"""Static checks of the React chat (feature 040; spec FR-013, FR-015, FR-018, SC-005). The chat shows the API's texts.
The front end's own copy is the design reference's ("Message the agent", "Ask about a line…", "Send"), the search
field's label of contracts/ui.md ("Search the table") and one label of Python's that the answer does not carry:
"Assistant notes", the folded row of a record's notes. The answer holds the notes' text only, so the row's label is kept
equal to ui.conversation.NOTES here, as tests/web/test_web_static.py keeps feature 039's shared values. No other text
of ui/conversation.py stands in a component. Feature 039's scan for markup sinks reads the chat's components, and the
front end has no Markdown renderer and no HTML parser, so a text of the API can only be drawn as text. And the two
existing tests the author allowed to change stand as approved."""
from __future__ import annotations

import json
import re
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "web"
CHAT = WEB / "src" / "features" / "admin" / "chat"
pytestmark = pytest.mark.unit

FEATURE = "040"
RENDERERS = ("markdown", "marked", "remark", "rehype", "micromark", "showdown", "mdx", "snarkdown", "commonmark",
             "dompurify", "html-react-parser", "sanitize-html")
IMPORTED = re.compile(r"""\bfrom\s+["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']|\bimport\s+["']([^"']+)["']""")


def chat_sources() -> list[Path]:
    """The chat's components, without their tests."""
    return sorted(p for p in CHAT.glob("*.tsx") if not p.name.endswith(".test.tsx"))


def code_of(path: Path) -> str:
    """A component's lines without its comment lines."""
    return "\n".join(line for line in path.read_text(encoding="utf-8").splitlines() if not line.lstrip().startswith(("//", "{/*")))


# FR-015
def test_the_notes_label_is_pythons_and_the_chats_other_copy_is_the_design_references():
    from ui import conversation

    copy = (WEB / "src" / "lib" / "copy.ts").read_text(encoding="utf-8")
    assert f"export const CHAT_NOTES = {json.dumps(conversation.NOTES)}" in copy
    for name, text in (("CHAT_INPUT_LABEL", "Message the agent"), ("CHAT_PLACEHOLDER", "Ask about a line…"), ("CHAT_SEND", "Send"),
                       ("CHAT_SEARCH", "Search the table")):
        assert f"export const {name} = {json.dumps(text, ensure_ascii=False)}" in copy, name


# FR-015
def test_no_text_of_the_conversation_module_is_copied_into_the_chats_components():
    """The welcome, the statement's title, the quick action, the pointers, the labels of the parts and the refusals are
    read from the answer: none of ui/conversation.py's texts stands in a component, and no component reads the reason
    "Wait for the running check" from the front end's own copy."""
    from ui import conversation, view

    texts = [conversation.WELCOME_ASK, conversation.STATEMENT_TITLE, conversation.QUESTION_TOO_LONG, view.WAIT,
             *conversation.POINTERS.values(), *conversation.PASTED.values(), *(label for label, _, _, _ in conversation.QUICK_ACTIONS),
             conversation.NOTES, conversation.NEEDS_YOU, conversation.NEEDS_NONE, conversation.LINE_RESULTS.split(" ·")[0],
             conversation.RETRIEVAL.split(" ·")[0], conversation.SOURCES.split("{")[0], conversation.PROGRESS.rsplit("} ", 1)[-1]]
    assert texts[-4:] == ["Line results", "Retrieval steps", "Sources · ", "lines classified"]
    sources = chat_sources()
    assert len(sources) >= 13 and CHAT / "AgentChat.tsx" in sources
    for path in sources:
        code = code_of(path)
        assert "WAIT" not in re.findall(r"\b[A-Z][A-Z_]+\b", code), path.name
        for text in texts:
            assert text not in code, f"{path.name}: {text}"


# FR-013, SC-005
def test_feature_039s_scan_for_markup_sinks_reads_the_chats_components():
    from tests.web import test_web_static as static

    assert set(chat_sources()) <= set(static.front_end_sources())


# FR-013, SC-005
def test_the_front_end_has_no_markdown_renderer_and_no_html_parser():
    package = json.loads((WEB / "package.json").read_text(encoding="utf-8"))
    names = [*package["dependencies"], *package["devDependencies"]]
    assert names and [name for name in names if any(word in name.lower() for word in RENDERERS)] == []
    files = sorted(p for p in (WEB / "src").rglob("*") if p.suffix in (".ts", ".tsx"))
    assert len(files) > 20
    for path in files:
        for found in IMPORTED.finditer(path.read_text(encoding="utf-8")):
            source = next(group for group in found.groups() if group).lower()
            assert not any(word in source for word in RENDERERS), f"{path.relative_to(ROOT)}: {source}"


# FR-018
def test_the_two_existing_tests_the_author_allowed_to_change_stand_as_approved():
    """Kept test 41 of the React suite asserts one "Ask the agent" button under the comment that names 040/FR-012 (the
    author's answer 6b of 2026-12-19), and the Admin screen's component test lists five sections and stays feature
    039's (answer 6a)."""
    kept = (ROOT / "tests" / "e2e-react" / "react-ui.spec.ts").read_text(encoding="utf-8").splitlines()
    asserted = [n for n, line in enumerate(kept) if "Ask the agent" in line and "expect(" in line]
    assert len(asserted) == 1
    assert kept[asserted[0]].strip() == "await expect(admin.nav.getByRole('button', { name: /Ask the agent/i })).toHaveCount(1);"
    assert kept[asserted[0] - 1].strip() == \
        '// 040/FR-012: the side list offers "Ask the agent" (the author\'s answer 6b of 2026-12-19)'
    admin = (WEB / "src" / "features" / "admin" / "AdminScreen.test.tsx").read_text(encoding="utf-8")
    assert '.toEqual(["Rules", "Data", "Cost", "Quality", "Ask the agent"])' in admin
    assert "040/FR-012" in admin and 'export const FEATURE = "039"' in admin
