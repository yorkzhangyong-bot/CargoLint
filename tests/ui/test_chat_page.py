"""The characterization test of the Streamlit chat (feature 040, tasks T003; spec FR-002, SC-002; research R-12).

Written on the unchanged code and committed before any rule of the chat moved: what Admin › "Ask the agent" shows for a
conversation of every entry and record kind, and what a sent message and "Go" start and add. One script drives the two
pages through their own controls (the buttons, the chat input, the description field), with the page harness's
knowledge base, `JobRecorder` and `ModelGuard`; a recorded job's work is `ui.jobs.run_job` inline, with a scripted
agent. Two things are written by hand, since no page control can make them: a failed job's error text, and the record
of the API's reply job (kind `reply_line`), which no page starts.

`chat_page_snapshot.json` holds what the script saw: under "pages" the chat section's elements at eleven moments, in
their order and nesting (Markdown texts, captions, the error box, each status with its label, state and steps, each
expander with its label and content, each metric with its label, value and help, the terms table, the candidates' bars,
the buttons and the chat input with their state); under "sent" what each sent message and "Go" started and added (the
recorded jobs, the lines, the entries). Seconds are normalized. The test compares and never writes;

    python -m tests.ui.test_chat_page --write

writes the snapshot, and is run only on purpose: the snapshot stays as it was taken, so that the move of the chat's
rules is proven to change nothing the page shows or starts. It was rewritten on purpose for issues #48 and #49: the
entry of a refused paste and the Cannot sentence of the statement."""
from __future__ import annotations

import copy
import json
import re
import sys
from pathlib import Path
from typing import Any

import pytest
from langchain_core.messages import AIMessage

from tests.fakes import ai_tool_call
from tests.ui import harness as h

pytestmark = pytest.mark.integration

FEATURE = "040"
SNAPSHOT = Path(__file__).with_name("chat_page_snapshot.json")
SECTION = "Ask the agent"
SECONDS = (re.compile(r"(?<![\d.])\d+\.\d s\b"), "N.N s"), (re.compile(r"(?<![\d.])\d+ s\b"), "N s")

THREE_LINES = "硅胶手机壳 Silicone mobile phone cases 2000 PCS\nSpare parts\nGift"
TWO_LINES = "Ceramic coffee mugs\nWooden chopsticks"
REPLY_FOR_LINE_3 = "line 3 is steel bobbin cases for industrial sewing machines"
REPLY_WITH_NO_LINE = "the material is stainless steel"
QUESTION = "line 2 looks wrong"
ANSWER = "Line 2 is in **review**: the nearest rulings do not agree with the model.\n\nNothing was changed."
FAILING_QUESTION = "Why is line 5 in review?"
FAILURE = "The model did not answer in time (TimeoutError: timed out)"
FIFTY_ONE_LINES = "\n".join(f"Ceramic coffee mugs, lot {i}" for i in range(1, 52))
RECHECKED = "Brake pads for bicycles, steel"
API_REPLY = [{"role": "user", "content": "[Shipper reply pasted for line 2]", "raw": "the lamp is an LED desk lamp with a USB plug"},
             {"role": "assistant", "content": "Applied to line 2: version 2", "agent_text": "",
              "label": "Line 2 updated from the shipper's reply · 4 s", "steps": [], "line_nos": [2], "counts": None,
              "is_check": False, "kind": "reply_line", "error": False}]


# --------------------------------------------------------------------------- what the page shows
def normalize(value: Any) -> Any:
    """Every string with its seconds replaced, tuples as lists: what the snapshot holds."""
    if isinstance(value, str):
        for pattern, text in SECONDS:
            value = pattern.sub(text, value)
        return value
    if isinstance(value, dict):
        return {key: normalize(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [normalize(item) for item in value]
    return value


def shown(node: Any) -> dict:
    """One element or container as the snapshot keeps it: its kind, what it shows, and a container's content in order."""
    kind = node.type
    children = getattr(node, "children", None)
    if children is not None:
        out: dict = {"block": kind}
        if kind in ("expander", "status"):
            out.update(label=node.label, expanded=node.proto.expanded)
        if kind == "status":
            out["state"] = node.state
        if kind == "chat_message":
            out["name"] = node.name
        out["children"] = [shown(children[i]) for i in sorted(children)]
        return out
    if kind in ("markdown", "caption"):
        return {kind: node.value, "help": node.proto.help} if node.proto.help else {kind: node.value}
    if kind in ("error", "warning", "info", "success"):
        return {kind: node.value, "icon": node.icon}
    if kind == "metric":
        return {"metric": node.label, "value": node.value, "help": node.help}
    if kind == "dataframe":
        table = node.value
        return {"dataframe": [str(c) for c in table.columns], "rows": table.astype(str).values.tolist()}
    if kind == "button":
        return {"button": node.label, "key": node.key, "disabled": node.disabled}
    if kind == "chat_input":
        return {"chat_input": node.placeholder, "disabled": node.disabled}
    if kind == "progress":
        return {"progress": node.proto.text, "value": node.proto.value}
    return {"element": kind}


def chat_section(at: Any) -> list[dict]:
    """The Admin page under its section switch, the chat, and then the chat's input, which Streamlit pins to the bottom
    of the page, outside the page's own container."""
    top = [at.main.children[i] for i in sorted(at.main.children)]
    switch = next(i for i, node in enumerate(top) if node.type == "button_group" and node.key == "admin_section")
    return [shown(node) for node in top[switch + 1:]] + [shown(node) for node in at.chat_input]


# --------------------------------------------------------------------------- the script
class Script:
    """The two pages on one store and one session, driven through their controls."""

    def __init__(self, recorder: h.JobRecorder) -> None:
        from agent.store import LineStore

        self.kb = h.make_kb("sample")
        self.store = LineStore(backend={}, index=h.small_index())
        self.recorder = recorder
        self.at = h.app(self.store, self.kb, page="admin")
        self.pages: dict[str, list] = {}
        self.sent: dict[str, dict] = {}

    # ------------------------------------------------------------------ the pages
    def run(self, action: Any = None) -> None:
        (self.at if action is None else action).run()
        assert not self.at.exception, [e.value for e in self.at.exception]

    def open(self, page: str) -> None:
        self.at.session_state["_harness_page"] = page
        self.run()
        if page == "admin" and self.at.segmented_control(key="admin_section").value != SECTION:
            self.run(self.at.segmented_control(key="admin_section").set_value(SECTION))

    def page(self, name: str) -> None:
        """The chat as it shows now, kept under `name`."""
        self.open("admin")
        self.pages[name] = chat_section(self.at)

    def click(self, key: str, page: str = "main") -> None:
        """A button that sends nothing: the sample, a line's row."""
        self.open(page)
        self.run(self.at.button(key=key).click())

    # ------------------------------------------------------------------ what a control started and added
    def _mark(self) -> tuple[int, int, list]:
        lines = len(self.store.shipment.lines) if self.store.has_shipment() else 0
        return len(self.recorder.jobs), lines, copy.deepcopy(list(self.at.session_state["chat"]))

    def _keep(self, name: str, mark: tuple[int, int, list]) -> None:
        """What the control started and added: the recorded jobs, the lines, and the entries after those the
        conversation held before, or the whole conversation when it was emptied first."""
        jobs_before, lines_before, entries_before = mark
        lines = self.store.shipment.lines[lines_before:] if self.store.has_shipment() else []
        entries = copy.deepcopy(list(self.at.session_state["chat"]))
        emptied = entries[:len(entries_before)] != entries_before
        self.sent[name] = {
            "jobs": [{"kind": j.kind, "message": j.message, "is_check": j.is_check, "history": list(j.history),
                      "selected_line_no": j.selected_line_no, "file_ref": j.file_ref, "reply_ref": j.reply_ref,
                      "label_prefix": j.label_prefix, "note": j.note, "new_line_nos": j.new_line_nos, "line_no": j.line_no}
                     for j in self.recorder.jobs[jobs_before:]],
            "lines": [{"line_no": l.line_no, "text_zh": l.current.text_zh, "text_en": l.current.text_en, "qty": l.qty,
                       "source_ref": l.source_ref, "created_by": l.current.created_by.value} for l in lines],
            "emptied_first": emptied,
            "entries": entries if emptied else entries[len(entries_before):],
        }

    def say(self, name: str, text: str) -> None:
        """A message typed into the chat's input and sent."""
        self.open("admin")
        mark = self._mark()
        self.run(self.at.chat_input[0].set_value(text))
        self._keep(name, mark)

    def press(self, name: str, key: str, page: str = "admin") -> None:
        """A button that starts or adds something: "Check all lines", "Re-check this line", "Go"."""
        self.open(page)
        mark = self._mark()
        self.run(self.at.button(key=key).click())
        self._keep(name, mark)

    # ------------------------------------------------------------------ a recorded job's work, then its end on the page
    def work(self, script: list | None = None, page: str = "admin") -> None:
        from ui import jobs

        job = self.recorder.jobs[-1]
        with h.ModelGuard(script=script):
            jobs.run_job(job, self.store, self.kb)
        job.done = True
        self.open(page)

    def fail(self, error: str) -> None:
        job = self.recorder.jobs[-1]
        job.error, job.done = error, True
        self.open("admin")


def check_steps() -> list:
    """The scripted agent's turn for typed lines: the five steps after parsing, then its closing answer."""
    steps = [ai_tool_call(name, dict(args), f"c{i}") for i, (name, args) in enumerate(h.SAMPLE_SCRIPT[1:], 1)]
    return steps + [AIMessage(content="All lines checked.")]


def reply_steps(reply_ref: str, answer: str) -> list:
    return [ai_tool_call("apply_shipper_reply", {"reply_ref": reply_ref}, "c1"), AIMessage(content=answer)]


def record(recorder: h.JobRecorder) -> dict:
    """The whole script: the pages and what was sent, as the snapshot holds them."""
    s = Script(recorder.keep_running())
    store = s.store
    s.page("no shipment")
    s.press("Go with no shipment", "qa___terms__")

    # the sample, checked from the main page: the conversation is emptied first
    s.click("sample")
    s.press("check all lines", "check_all", page="main")
    s.page("the sample check running")
    s.work(h.sample_script(recorder.jobs[-1].file_ref), page="main")
    s.page("after the sample check")

    # a reply that names no line, with no line open on the main page
    s.say("a reply with no line and no open line", REPLY_WITH_NO_LINE)

    # three pasted descriptions: a typed check with its counts and cards
    s.say("three pasted descriptions", THREE_LINES)
    s.page("three pasted descriptions running")
    s.work(check_steps())
    s.page("after three pasted descriptions")

    # a re-check on the main page, then another line opened there: the chat's selected line
    s.click("open_1")
    version = store.get_line(1).current.version_no
    s.run(s.at.text_area(key=f"edit_1_{version}").set_value(RECHECKED))
    s.press("re-check line 1", f"recheck_1_{version}", page="main")
    s.work(page="main")
    s.click("open_5")

    # a question, with the hint and the line open on the main page
    s.say("a question", QUESTION)
    s.page("a question running")
    s.work([AIMessage(content=ANSWER)])
    s.page("after the question")

    # two pasted descriptions: a typed check without counts
    s.say("two pasted descriptions", TWO_LINES)
    s.work(check_steps())
    s.page("after two pasted descriptions")

    # a reply that names its line, then one that names none and goes to the open line
    s.say("a reply naming line 3", REPLY_FOR_LINE_3)
    s.work(reply_steps(recorder.jobs[-1].reply_ref, "Line 3 is updated."))
    s.page("after the reply naming line 3")
    s.say("a reply with no line and line 5 open", REPLY_WITH_NO_LINE)
    s.work(reply_steps(recorder.jobs[-1].reply_ref, "Line 5 is updated."))

    # a paste of 51 lines, the quick action, a question whose job fails
    s.say("a paste of 51 lines", FIFTY_ONE_LINES)
    s.press("Go", "qa___terms__")
    s.page("after Go")
    s.say("a question that fails", FAILING_QUESTION)
    s.fail(FAILURE)

    # the record of the API's reply job, which no page starts
    s.at.session_state["chat"] = list(s.at.session_state["chat"]) + copy.deepcopy(API_REPLY)
    s.page("the whole conversation")
    return normalize({"pages": s.pages, "sent": s.sent})


# --------------------------------------------------------------------------- the comparison
def difference(seen: Any, kept: Any, path: str = "snapshot") -> str | None:
    """The first place where what the script saw differs from the snapshot, or None."""
    if type(seen) is not type(kept):
        return f"{path}: {seen!r} is not {kept!r}"
    if isinstance(seen, dict):
        for key in list(kept) + [k for k in seen if k not in kept]:
            if key not in seen or key not in kept:
                return f"{path}: the key {key!r} is {'missing' if key not in seen else 'new'}"
            found = difference(seen[key], kept[key], f"{path}[{key!r}]")
            if found:
                return found
        return None
    if isinstance(seen, list):
        for i, (a, b) in enumerate(zip(seen, kept)):
            found = difference(a, b, f"{path}[{i}]")
            if found:
                return found
        return None if len(seen) == len(kept) else f"{path}: {len(seen)} items, the snapshot has {len(kept)}"
    return None if seen == kept else f"{path}: {seen!r} is not {kept!r}"


_RECORDED: dict = {}


@pytest.fixture
def recorded(monkeypatch) -> dict:
    """The script, run once for the module, inside the first test that asks for it (so under the offline fixture)."""
    if not _RECORDED:
        _RECORDED.update(record(h.JobRecorder().install(monkeypatch)))
    return _RECORDED


@pytest.fixture(scope="module")
def snapshot() -> dict:
    return json.loads(SNAPSHOT.read_text(encoding="utf-8"))


# FR-002, SC-002: what the page shows
def test_the_chat_shows_what_its_snapshot_holds(recorded, snapshot):
    assert list(recorded["pages"]) == list(snapshot["pages"])
    for name in snapshot["pages"]:
        found = difference(recorded["pages"][name], snapshot["pages"][name], f"pages[{name!r}]")
        assert found is None, found


# FR-002, SC-002: what a sent question, pasted descriptions, a reply and "Go" start and add
def test_a_sent_message_and_go_start_and_add_what_the_snapshot_holds(recorded, snapshot):
    assert list(recorded["sent"]) == list(snapshot["sent"])
    for name in snapshot["sent"]:
        found = difference(recorded["sent"][name], snapshot["sent"][name], f"sent[{name!r}]")
        assert found is None, found


# FR-002: the snapshot is a file of this repository as the others are
def test_the_snapshot_is_plain_utf8_with_unix_line_endings():
    data = SNAPSHOT.read_bytes()
    assert b"\r" not in data and not data.startswith(b"\xef\xbb\xbf") and data.endswith(b"\n")
    kept = json.loads(data.decode("utf-8"))
    assert normalize(kept) == kept                                # no second of a run is in it


def main(argv: list[str] | None = None) -> int:
    """`--write` writes the snapshot; without it, says whether the snapshot is current."""
    from tests.web import offline_guard

    offline_guard.install()                           # first: no key and no real client in this process
    from ui import jobs

    recorder, real = h.JobRecorder(), jobs.start
    jobs.start = recorder.start
    try:
        data = record(recorder)
    finally:
        jobs.start = real
    if "--write" in (sys.argv[1:] if argv is None else argv):
        SNAPSHOT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
        print(f"wrote {SNAPSHOT.name}: {len(data['pages'])} pages, {len(data['sent'])} sent")
        return 0
    found = difference(data, json.loads(SNAPSHOT.read_text(encoding="utf-8")))
    print(found or "the snapshot is current")
    return 1 if found else 0


if __name__ == "__main__":
    raise SystemExit(main())
