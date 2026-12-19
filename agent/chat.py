"""The chat's rules about what reaches the agent (feature 040, data-model §1; research R-01, R-06): how a message is
sorted, the history a question carries, and the line a question names. Decided in code, never by the model. No
Streamlit and nothing from ui/: the Admin page (ui/chat.py) and the API's chat (ui/conversation.py) both call these."""
from __future__ import annotations

import re
from typing import Any

from tools.apply_shipper_reply import QUESTION_RE, looks_like_shipper_reply, parse_line_ref

ADD_LINES_RE = re.compile(r"^\s*(?:add|check|new)\s*(?:lines?|descriptions?)?\s*[:：]\s*(.+)$|^\s*(?:添加|新增|检查)\s*[:：]\s*(.+)$", re.I | re.S)


def classify_message(text: str, store) -> tuple[str, Any]:
    """('lines', [...]) | ('reply', (line_no|None, text)) | ('question', text) — decided in code, never by the model.

    Once the shipment has lines, a message updates a line only when `looks_like_shipper_reply` says so; pasted
    descriptions need several lines or an explicit "add:" / "check:" prefix; everything else is answered."""
    stripped = text.strip()
    lines = [l.strip() for l in stripped.splitlines() if l.strip()]
    has_lines = store.has_shipment() and bool(store.lines)
    intent = looks_like_shipper_reply(stripped, has_lines=has_lines)
    if intent.is_reply and (len(lines) == 1 or intent.line_no is not None):
        return "reply", (intent.line_no, stripped)
    m = ADD_LINES_RE.match(stripped) if has_lines else None
    if m:
        body = [l.strip() for l in (m.group(1) or m.group(2) or "").splitlines() if l.strip()]
        if body:
            return "lines", body
    if len(lines) > 1 and not QUESTION_RE.search(lines[0]):
        return "lines", lines
    if not has_lines and not QUESTION_RE.search(stripped) and len(stripped) <= 300:
        return "lines", lines
    return "question", stripped


def history_of(entries: list[dict]) -> list[tuple[str, str]]:
    """The history a question carries: the conversation's last six entries, the clerk's and the assistant's only, an
    assistant's own text before its entry's content. A pasted text is kept beside its bracketed summary, never in the
    content, so it does not reach the agent here."""
    history = [(m["role"], m.get("agent_text") or m["content"]) for m in entries[-6:] if m.get("role") in ("user", "assistant")]
    return history


def selected_line_of(text: str, store) -> int | None:
    """The line a question names (the author's answer 3A): the one line number written in it, found by the rule for a
    reply's line (`parse_line_ref`), when the shipment holds a live line of that number; None when it names no line,
    several different lines, a line the shipment does not hold or a deleted one, and with no shipment."""
    line_no = parse_line_ref(text)
    if line_no is None or not store.has_shipment():
        return None
    try:
        store.get_line(line_no)
    except KeyError:
        return None
    return line_no
