"""The chat's contract fixtures are what the API answers today (feature 040, tasks T020; spec FR-017, SC-006; research
R-10): `python -m tests.web.chat_fixtures --write --out DIR`, run in a subprocess with a dummy key and a dummy demo
password, writes every fixture and reaches no real client; each file under web/src/test/fixtures/chat/ equals the one
it wrote; no file holds a time, a session reference or a secret that was not replaced; and importing the module runs
nothing. Feature 039's fixtures, one folder up, keep their own generator and their own test, unchanged."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "web" / "src" / "test" / "fixtures" / "chat"
pytestmark = pytest.mark.integration

FEATURE = "040"
DUMMY_KEY = "sk-or-v1-dummy-key-for-the-chat-fixtures-test"
DUMMY_PASSWORD = "dummy-demo-password-040"
REWRITE = "python -m tests.web.chat_fixtures --write"
NAMES = ["chat.empty", "chat.lines", "chat.sample", "chat.typed", "chat.history", "chat.question", "chat.running",
         "chat.check-running", "chat.queued", "chat.pointers", "chat.terms", "chat.failed", "chat.reply", "chat.hostile",
         "sent.question", "sent.pointer", "refusal.chat-wait", "refusal.chat-long"]
FIXED_SESSION = "0123456789abcdef0123456789abcdef"
FIXED_TIME = "2026-12-01T09:00:00+00:00"
WAIT = "Wait for the running check"
QUEUED = "Queued: question, waiting for another session's turn"


def run_generator(out: Path) -> subprocess.CompletedProcess:
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY, "CARGOLINT_APP_PASSWORD": DUMMY_PASSWORD}
    return subprocess.run([sys.executable, "-m", "tests.web.chat_fixtures", "--write", "--out", str(out)], cwd=ROOT,
                          env=env, capture_output=True, text=True, timeout=110)


@pytest.fixture(scope="module")
def written(tmp_path_factory) -> Path:
    out = tmp_path_factory.mktemp("chat-fixtures")
    done = run_generator(out)
    assert done.returncode == 0, done.stdout[-2000:] + done.stderr[-3000:]
    last = done.stdout.strip().splitlines()[-1]
    assert "OPENROUTER_API_KEY removed" in last and "real clients reached: 0" in last, last
    return out


def load(folder: Path, name: str) -> dict:
    return json.loads((folder / f"{name}.json").read_text(encoding="utf-8"))


def agent_entries(view: dict) -> list[dict]:
    return [entry for entry in view["entries"] if entry["role"] == "assistant"]


# FR-017, SC-006
def test_every_chat_fixture_is_written_and_the_committed_ones_are_current(written):
    assert sorted(p.stem for p in written.glob("*.json")) == sorted(NAMES)
    for name in NAMES:
        committed = FIXTURES / f"{name}.json"
        assert committed.exists(), f"{committed} is missing: rewrite the fixtures with `{REWRITE}`"
        assert load(FIXTURES, name) == load(written, name), \
            f"chat/{name}.json is not what the API answers today: rewrite the fixtures with `{REWRITE}`"
    extra = sorted(p.stem for p in FIXTURES.glob("*.json") if p.stem not in NAMES)
    assert extra == [], f"chat fixtures no generator writes: {extra}"


def test_no_chat_fixture_holds_a_time_a_session_reference_or_a_secret(written):
    iso = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}")
    hex32 = re.compile(r"\b[0-9a-f]{32}\b")
    for path in sorted(written.glob("*.json")):
        text = path.read_text(encoding="utf-8")
        assert DUMMY_KEY not in text and DUMMY_PASSWORD not in text, path.name
        assert set(iso.findall(text)) <= {FIXED_TIME[:19]}, (path.name, iso.findall(text))
        assert set(hex32.findall(text)) <= {FIXED_SESSION}, (path.name, hex32.findall(text))
        assert text.endswith("}\n") and "\r" not in text, path.name
        assert not re.search(r"· (?!4 s)\d+ s\"", text), path.name                     # every label's seconds are the fixed ones


def test_the_chat_fixtures_hold_the_states_the_component_tests_need(written):
    empty, lines = load(written, "chat.empty"), load(written, "chat.lines")
    assert (empty["compact"], empty["entries"], empty["can_send"], empty["reason"], empty["progress"]) == (False, [], True, None, None)
    assert [s["style"] for s in empty["welcome"]["segments"]].count("strong") == 3
    assert lines["compact"] is True and lines["welcome"] == {"segments": [{"style": "", "text": "Ask about any line."}]}
    assert empty["quick_actions"] == [{"id": "terms", "label": "Which terms does customs reject?",
                                       "hint": "The ICS2 unacceptable-terms lists", "button": "Go"}]
    assert empty["statement"]["title"] == "What I can and cannot do"

    sample = load(written, "chat.sample")
    assert sample["entries"][0] == {"role": "user", "text": "Check the packing list for HOL-2026-10-0472.",
                                    "file": "sample_packing_list.xlsx", "pasted": None}
    record = sample["entries"][1]
    assert record["label"] == "12 lines checked · 6 tools · 4 s" and len(record["steps"]) == 6 and len(record["counts"]) == 5
    assert record["needs_you"]["items"] and record["notes"] and record["sources"]["groups"] and record["cards"] is None

    typed = load(written, "chat.typed")["entries"][1]
    assert (typed["cards"]["folded"], typed["cards"]["label"], len(typed["cards"]["items"])) == (False, None, 3)
    assert typed["counts"] and typed["needs_you"] and typed["notes"] and typed["sources"] and typed["latest"] is True

    history = load(written, "chat.history")["entries"]
    assert (history[1]["cards"]["folded"], history[1]["cards"]["label"], history[1]["needs_you"]) == (True, "Line results · 3", None)
    assert (history[3]["kind"], history[3]["latest"]) == ("question", True) and history[3]["retrieval"]["label"] == "Retrieval steps · line 2"
    assert len(history[3]["retrieval"]["items"]) == 4 and history[3]["text"]

    question = load(written, "chat.question")["entries"]
    assert [e["role"] for e in question] == ["user", "assistant"] and question[1]["retrieval"]["label"] == "Retrieval steps · line 2"
    assert question[1]["label"] == "Answered · 0 tools · 4 s"

    running = load(written, "chat.running")
    assert (running["can_send"], running["reason"]) == (False, WAIT)
    assert (running["progress"]["state"], running["progress"]["label"], running["progress"]["classified"]) == ("running", "Thinking · lookup_precedent… · 4 s", None)
    assert [s["ok"] for s in running["progress"]["steps"]] == [True, False] and running["progress"]["steps"][1]["run_by"] == "app"
    assert load(written, "sent.question") == {"kind": "question", "job_id": "j1", "state": "running"}

    checking = load(written, "chat.check-running")["progress"]
    assert checking["classified"] == {"done": 2, "of": 3, "text": "2 / 3 lines classified"} and checking["label"].startswith("Checking 3 lines")

    queued = load(written, "chat.queued")
    assert queued["progress"] == {"job_id": "j1", "state": "queued", "label": QUEUED, "steps": [], "classified": None}
    assert (queued["can_send"], queued["reason"]) == (False, WAIT)

    pointers = load(written, "chat.pointers")["entries"]
    assert [e.get("kind") for e in pointers] == [None, "check", None, "pointer", None, "pointer"]
    assert pointers[1]["cards"]["folded"] is True and pointers[5]["latest"] is True and pointers[3]["latest"] is False
    assert pointers[2]["text"] == "[Goods descriptions pasted]" and pointers[4]["text"] == "[Shipper reply pasted]"
    assert pointers[2]["pasted"] and pointers[4]["pasted"]
    assert load(written, "sent.pointer") == {"kind": "lines", "job_id": None, "state": None}

    terms = load(written, "chat.terms")["entries"]
    assert terms[0]["text"] == "Which terms does customs reject?" and terms[1]["terms"]["columns"] == ["Term", "List", "Source", "Flag"]
    assert len(terms[1]["terms"]["rows"]) > 20 and [s["style"] for s in terms[1]["terms"]["segments"]].count("em") == 2

    failed = load(written, "chat.failed")["entries"][1]
    assert failed["error"].startswith("I could not finish this: ") and failed["text"] is None and failed["notes"] is None

    reply = load(written, "chat.reply")["entries"]
    assert re.fullmatch(r"\[Shipper reply pasted for line \d+\]", reply[0]["text"]) and reply[0]["pasted"]
    assert (reply[1]["kind"], reply[1]["cards"], reply[1]["retrieval"]) == ("reply_line", None, None) and reply[1]["sources"]

    hostile = json.dumps(load(written, "chat.hostile"), ensure_ascii=False)
    assert hostile.count("<img src=x onerror=alert(1)>") >= 5 and "<script>alert(1)</script>" in hostile

    assert load(written, "refusal.chat-wait") == {"detail": WAIT}
    assert load(written, "refusal.chat-long") == {"detail": "a question is at most 1500 characters"}


def test_importing_the_chat_generator_runs_nothing():
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY}
    code = "import os, tests.web.chat_fixtures; print(os.environ.get('OPENROUTER_API_KEY') == %r)" % DUMMY_KEY
    done = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True, text=True, timeout=110)
    assert done.returncode == 0 and done.stdout.strip() == "True", done.stderr[-2000:]
