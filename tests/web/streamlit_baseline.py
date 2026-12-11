"""The Streamlit side of the parity check (feature 039, FR-043, FR-047; research R-08; tasks T025).

    python -m tests.web.streamlit_baseline [--out DIR]

Drives the Streamlit path as tests/api/test_e2e_sample.py's `page_store` does: "Load sample invoice" and "Check all
lines" through the page's own controls in the harness's AppTest, the recorded check job run inline under the scripted
agent. The harness's JobRecorder takes the place of `ui.jobs.start` without pytest's monkeypatch and is taken out again
in a `finally`; the run stops unless it recorded exactly one job, of kind `check`. The baseline holds, per line, the
route, the badge, the status text, the code and the confidence; the counts; the settings the shipment carries; and the
CSV. The entry point installs the offline guard first and writes `streamlit-sample.json` and `streamlit-sample.csv` to
web/test-results/ (or DIR), which Playwright's global setup runs before the browser tests. Importing it does nothing."""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "web" / "test-results"


def page_store(kb: Any) -> Any:
    """The store the Streamlit page built for the sample invoice, through its own controls."""
    from agent.store import LineStore
    from tests.ui import harness as h
    from ui import jobs

    store = LineStore(backend={}, index=h.small_index())
    recorder = h.JobRecorder()
    real = jobs.start
    jobs.start = recorder.start
    try:
        at = h.app(store, kb).run()
        at.button(key="sample").click().run()
        at.button(key="check_all").click().run()
        if at.exception or [j.kind for j in recorder.jobs] != ["check"]:
            raise RuntimeError(f"the page did not start one check job: {[j.kind for j in recorder.jobs]}, {at.exception}")
        job = recorder.jobs[-1]
        with h.ModelGuard(script=h.sample_script(job.file_ref)):
            jobs.run_job(job, store, kb)
        job.done = True
        at.run()
    finally:
        jobs.start = real
    return store


def baseline(store: Any) -> dict:
    """Per line its route, badge, status text, code and confidence; the three counts; the five settings; the CSV."""
    from ui import view

    statuses = {line.line_no: view.line_status(store, line) for line in store.lines}
    rows = []
    for line in sorted(store.lines, key=lambda l: l.line_no):
        status = statuses[line.line_no]
        cells = view.row_cells(store, line, status)
        rows.append({"line_no": line.line_no, "route": store.effective_route(line), "badge": cells.badge,
                     "status_text": status.text, "code": cells.code, "confidence": cells.conf})
    cards = view.count_cards(view.summary(store, statuses))
    s = store.shipment
    return {"lines": rows,
            "counts": {"ready_to_accept": cards[0][2], "needs_review": cards[1][2], "ask_shipper": cards[2][2]},
            "settings": {"threshold": s.threshold, "hybrid_search": s.hybrid_search, "hs6_override_min": s.hs6_override_min,
                         "auto_accept_floor": s.auto_accept_floor, "taric_origin": s.taric_origin},
            "csv": view.export_csv(store).decode("utf-8")}


def build() -> dict:
    from tests.ui import harness as h

    return baseline(page_store(h.make_kb("sample")))


def main(argv: list[str] | None = None) -> int:
    from tests.web import offline_guard

    guard = offline_guard.install()                   # first: no key and no real client in this process
    parser = argparse.ArgumentParser(prog="python -m tests.web.streamlit_baseline")
    parser.add_argument("--out", type=Path, default=RESULTS)
    args = parser.parse_args(argv)
    base = build()
    args.out.mkdir(parents=True, exist_ok=True)
    (args.out / "streamlit-sample.json").write_text(json.dumps(base, ensure_ascii=False, indent=2) + "\n",
                                                    encoding="utf-8", newline="\n")
    (args.out / "streamlit-sample.csv").write_bytes(base["csv"].encode("utf-8"))
    removed = "OPENROUTER_API_KEY" not in os.environ
    print(f"Streamlit baseline: {len(base['lines'])} lines written to {args.out}; OPENROUTER_API_KEY removed: {removed}; "
          f"real clients reached: {guard.calls}")
    return 1 if guard.calls else 0


if __name__ == "__main__":
    sys.exit(main())
