"""The contract fixtures of the React UI's component tests are what the API answers today (feature 039, FR-041, FR-047,
SC-004, SC-005; data-model.md §7; research R-05): `python -m tests.web.fixtures --write --out DIR`, run in a subprocess
with a dummy key and a dummy demo password, writes every fixture, reaches no real client, and each file under
web/src/test/fixtures/ equals the one it wrote; no file holds a time, a session reference or a secret that was not
replaced, and importing the module runs nothing."""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

import pytest

from tests.ui.harness import CN_STATES

ROOT = Path(__file__).resolve().parents[2]
FIXTURES = ROOT / "web" / "src" / "test" / "fixtures"
pytestmark = pytest.mark.integration

FEATURE = "039"
DUMMY_KEY = "sk-or-v1-dummy-key-for-the-fixtures-test"
DUMMY_PASSWORD = "dummy-demo-password-039"
REWRITE = "python -m tests.web.fixtures --write"

STATES = [*CN_STATES, "ready_taric", "hs6_override", "hs6_override_cn8", "hs6_veto", "edited_ever_flagged",
          "edited_never_flagged"]
PICKS = ["review.hs6-second", "hs6_veto.hs6-second", "review.hs6-typed", "taric_two.hs6-typed", "review.hs6-empty",
         "accepted_taric.level-cn8", "accepted_taric.level-taric10", "cn8_pending.picked", "taric_two.picked"]
NAMES = ["health", "session.empty", "session.checked", "session.running", "session.queued", "job.running", "job.done",
         "job.failed", "job.queued-cross", "lines.empty", "lines.states", "lines.sample",
         *[f"detail.{s}" for s in STATES], *[f"detail.{p}" for p in PICKS], "detail.covered", "rules.session",
         "rules.shipment", "cost.empty", "cost.checked", "data", "quality.rows", "quality.empty", "origins", "email.en",
         "email.zh", "refusal.replace", "refusal.wait", "refusal.locked", "refusal.session", "refusal.password"]
FIXED_SESSION = "0123456789abcdef0123456789abcdef"
FIXED_TIME = "2026-12-01T09:00:00+00:00"


def run_generator(out: Path) -> subprocess.CompletedProcess:
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY, "CARGOLINT_APP_PASSWORD": DUMMY_PASSWORD}
    return subprocess.run([sys.executable, "-m", "tests.web.fixtures", "--write", "--out", str(out)], cwd=ROOT, env=env,
                          capture_output=True, text=True, timeout=900)


@pytest.fixture(scope="module")
def written(tmp_path_factory) -> Path:
    out = tmp_path_factory.mktemp("fixtures")
    done = run_generator(out)
    assert done.returncode == 0, done.stdout[-2000:] + done.stderr[-3000:]
    last = done.stdout.strip().splitlines()[-1]
    assert "OPENROUTER_API_KEY removed" in last and "real clients reached: 0" in last, last
    return out


def test_every_fixture_is_written_and_the_committed_ones_are_current(written):
    assert sorted(p.stem for p in written.glob("*.json")) == sorted(NAMES)
    for name in NAMES:
        committed = FIXTURES / f"{name}.json"
        assert committed.exists(), f"{committed} is missing: rewrite the fixtures with `{REWRITE}`"
        fresh = json.loads((written / f"{name}.json").read_text(encoding="utf-8"))
        assert json.loads(committed.read_text(encoding="utf-8")) == fresh, \
            f"{name}.json is not what the API answers today: rewrite the fixtures with `{REWRITE}`"
    extra = sorted(p.stem for p in FIXTURES.glob("*.json") if p.stem not in NAMES)
    assert extra == [], f"fixtures no generator writes: {extra}"


def test_no_fixture_holds_a_time_a_session_reference_or_a_secret(written):
    iso = re.compile(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}")
    hex32 = re.compile(r"\b[0-9a-f]{32}\b")
    for path in sorted(written.glob("*.json")):
        text = path.read_text(encoding="utf-8")
        assert DUMMY_KEY not in text and DUMMY_PASSWORD not in text, path.name
        assert set(iso.findall(text)) <= {FIXED_TIME[:19]}, (path.name, iso.findall(text))
        assert set(hex32.findall(text)) <= {FIXED_SESSION}, (path.name, hex32.findall(text))
        assert text.endswith("}\n") and "\r" not in text, path.name


def test_the_fixtures_hold_the_states_the_component_tests_need(written):
    def load(name):
        return json.loads((written / f"{name}.json").read_text(encoding="utf-8"))
    running = load("session.running")["job"]
    assert running["state"] == "running" and running["steps"] and running["current_tool"]
    queue = load("session.queued")["queue"]
    assert [e["texts"] for e in queue] == [["", "Brake pads for bicycles, steel"], ["Wooden chopsticks"], None]
    assert load("job.failed")["state"] == "failed" and load("job.failed")["error"].startswith("The check did not finish")
    assert load("job.done")["line_nos"] == [1] and load("job.done")["file_name"] is None
    assert load("job.queued-cross")["label"] == "Queued: check, waiting for another session's check"
    assert load("detail.covered")["actions"]["accept_reason"] == "a job is running on this line"
    assert load("detail.covered")["status"]["badge"] == "Ask shipper"
    assert load("detail.taric_two.hs6-typed")["actions"]["accept_action"] == "decide_hs6"
    assert load("refusal.replace")["confirm"]["lines"] == 12 and load("refusal.password") == {"detail": "Wrong password."}
    assert load("quality.empty")["empty"] == "No evaluation run yet." and load("quality.rows")["rows"]
    assert len(load("lines.sample")["lines"]) == 12 and load("rules.shipment")["source"] == "shipment"


def test_importing_the_generator_runs_nothing():
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY}
    code = "import os, tests.web.fixtures; print(os.environ.get('OPENROUTER_API_KEY') == %r)" % DUMMY_KEY
    done = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True, text=True, timeout=120)
    assert done.returncode == 0 and done.stdout.strip() == "True", done.stderr[-2000:]
