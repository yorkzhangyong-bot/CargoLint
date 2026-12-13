"""The Streamlit side of the parity check (feature 039, FR-043, FR-047, SC-005; research R-08): the sample invoice
checked through the Streamlit page's own controls, the recorded job run inline under the scripted agent, gives 12 lines
with their route, badge, status text, code and confidence, the counts 1, 7 and 4, the five settings and the CSV; the
module run with `python -m` and a dummy key writes the two files and reaches no real client."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from tests.ui import harness as h
from ui import jobs, view

ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.integration

FEATURE = "039"
DUMMY_KEY = "sk-or-v1-dummy-key-for-the-baseline-test"


def test_the_baseline_reads_the_page_paths_store():
    from tests.web import streamlit_baseline as sb

    before = jobs.start
    kb = h.make_kb("sample")
    store = sb.page_store(kb)
    assert jobs.start is before
    base = sb.baseline(store)
    assert len(base["lines"]) == 12 and base["counts"] == {"ready_to_accept": 1, "needs_review": 7, "ask_shipper": 4}
    for row in base["lines"]:
        line = store.get_line(row["line_no"])
        status = view.line_status(store, line)
        cells = view.row_cells(store, line, status)
        assert row == {"line_no": line.line_no, "route": store.effective_route(line), "badge": cells.badge,
                       "status_text": status.text, "code": cells.code, "confidence": cells.conf}
    s = store.shipment
    assert base["settings"] == {"threshold": s.threshold, "hybrid_search": s.hybrid_search,
                                "hs6_override_min": s.hs6_override_min, "auto_accept_floor": s.auto_accept_floor,
                                "taric_origin": s.taric_origin}
    assert base["csv"] == view.export_csv(store).decode("utf-8")
    built = sb.build()
    assert jobs.start is before and [r["route"] for r in built["lines"]] == [r["route"] for r in base["lines"]]


def test_the_module_writes_the_baseline_with_no_key_and_no_real_client(tmp_path):
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY}
    done = subprocess.run([sys.executable, "-m", "tests.web.streamlit_baseline", "--out", str(tmp_path)], cwd=ROOT, env=env,
                          capture_output=True, text=True, timeout=600)
    assert done.returncode == 0, done.stdout[-2000:] + done.stderr[-3000:]
    last = done.stdout.strip().splitlines()[-1]
    assert "OPENROUTER_API_KEY removed" in last and "real clients reached: 0" in last, last
    base = json.loads((tmp_path / "streamlit-sample.json").read_text(encoding="utf-8"))
    assert len(base["lines"]) == 12 and base["counts"] == {"ready_to_accept": 1, "needs_review": 7, "ask_shipper": 4}
    csv = (tmp_path / "streamlit-sample.csv").read_bytes().decode("utf-8-sig")
    assert len(csv.strip().splitlines()) == 13 and csv.startswith("line_no,")


def test_importing_the_baseline_module_runs_nothing():
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY}
    code = "import os, tests.web.streamlit_baseline; print(os.environ.get('OPENROUTER_API_KEY') == %r)" % DUMMY_KEY
    done = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True, text=True, timeout=120)
    assert done.returncode == 0 and done.stdout.strip() == "True", done.stderr[-2000:]
