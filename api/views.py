"""The response bodies assembled from the view, the jobs module and the store (feature 035, contracts/api.md §2, §4):
nothing here is reconstructed from model prose, and no rule is decided here."""
from __future__ import annotations

from typing import Any

from api.sessions import Registry, Session, _entry_kind, _entry_line
from ui import jobs, view


def statuses_of(session: Session) -> dict[int, view.LineStatus]:
    """Every live line's status with its activity, as the main page's fragment computes them."""
    store = session.store
    if not store.has_shipment():
        return {}
    return {l.line_no: view.line_status(store, l, jobs.activity(session.job, session.queue, l.line_no)) for l in store.lines}


def file_name_of(session: Session, job: Any = None) -> str | None:
    """The shipment's file name: the parsed source's, else the uploaded file's of the check job, else None."""
    store = session.store
    if store.has_shipment() and store.shipment.source is not None:
        return store.shipment.source.name
    if job is not None and job.file_ref:
        try:
            return store.get_file(job.file_ref)[1]
        except KeyError:
            return None
    return None


def status_line_of(session: Session, summary: view.Summary) -> str:
    """The main page's status line: the running check, else the lines checked and their file."""
    job = session.job
    if jobs.is_checking(job):
        return view.status_line(summary, checking=len(job.new_line_nos) if job.new_line_nos else summary.lines,
                                elapsed=job.elapsed, file_name=file_name_of(session, job) if job.file_ref else None)
    return view.status_line(summary, file_name=file_name_of(session))


def job_view(registry: Registry, session: Session, ref: str) -> dict:
    """One job by its reference (contracts/api.md §4): its state, elapsed time, label, steps and result."""
    state = registry.job_state(session, ref)
    entry = registry.queued_entry(session, ref)
    job = entry[1] if entry is not None and entry[0] == "job" else session.jobs.get(ref)
    queued = state == "queued"
    kind = _entry_kind(entry) if entry is not None else job.kind
    line_no = _entry_line(entry) if entry is not None else job.line_no
    events = [] if job is None or queued else [e for e in job.events if e.phase in ("end", "error")]
    return {"job_id": ref, "kind": kind, "state": state, "elapsed_s": 0.0 if job is None or queued else round(job.elapsed, 1),
            "label": registry.job_label(session, ref),
            "current_tool": None if job is None or queued else job.current_tool,
            "steps": [{"tool": e.tool, "summary": e.summary, "elapsed_s": round(e.elapsed_s, 2), "ok": e.phase == "end",
                       "run_by": e.run_by} for e in events],
            "step_lines": [] if job is None or queued else job.step_lines(),
            "note": None if job is None else job.note,
            "text": job.result.text if job is not None and job.result is not None else None,
            "error": registry.job_error(session, ref),
            "line_nos": None if job is None else job.new_line_nos, "line_no": line_no,
            "file_name": None if job is None or not job.file_ref else file_name_of(session, job)}


def session_view(registry: Registry, session: Session) -> dict:
    """The session (contracts/api.md §2): its shipment, kept origin, rules, status line, job slot, queue and cost."""
    store = session.store
    shipment = None
    if store.has_shipment():
        s = store.shipment
        shipment = {"reference": s.reference, "file_name": file_name_of(session, session.job), "origin": s.taric_origin,
                    "threshold": s.threshold, "hybrid": s.hybrid_search, "line_count": len(store.lines),
                    "created_at": s.created_at.isoformat()}
    threshold, hybrid, source = view.current_rules(store, session.threshold, session.hybrid)
    cost = view.cost_view(store, session.session_usage)
    job = None
    if session.job is not None:
        job = job_view(registry, session, session.ref_of(session.job))
    return {"session_id": session.session_id, "shipment": shipment, "origin": session.origin,
            "rules": {"threshold": threshold, "hybrid": hybrid, "source": source},
            "status_line": status_line_of(session, view.summary(store, statuses_of(session))), "job": job,
            "queue": [{"job_id": ref, "kind": _entry_kind(entry), "line_no": _entry_line(entry)}
                      for entry, ref in zip(session.queue, session.queue_refs)],
            "cost": {"total_tokens": cost.session.total_tokens, "cost_eur": cost.session.cost_eur}}


# --------------------------------------------------------------------------- §5 the list
def line_row(session: Session, line: Any, status: view.LineStatus) -> dict:
    """One row of the list: the page's row cells and status, the store's route, the line's activity."""
    store = session.store
    cells = view.row_cells(store, line, status)
    return {"line_no": line.line_no, "version_no": line.current.version_no, "route": store.effective_route(line),
            "badge": cells.badge, "colour": cells.colour, "status_text": status.text, "filed": cells.filed,
            "need": cells.need, "code": cells.code, "code_note": cells.note, "confidence": cells.conf,
            "kind": status.kind, "action": status.action, "selectable": status.selectable, "accepted": status.accepted,
            "lock_reason": status.lock_reason, "question": status.question,
            "activity": jobs.activity(session.job, session.queue, line.line_no)}


def lines_view(registry: Registry, session: Session) -> dict:
    """The list and the counts (contracts/api.md §5), in the page's order: ask shipper, review, ready, accepted, then
    the lines still being checked."""
    store = session.store
    statuses = statuses_of(session)
    summary = view.summary(store, statuses)
    cards = view.count_cards(summary)
    rows = []
    if store.has_shipment():
        for line in sorted(store.lines, key=lambda l: (view.sort_group(statuses[l.line_no]), l.line_no)):
            rows.append(line_row(session, line, statuses[line.line_no]))
    return {"lines": rows,
            "counts": {"ready_to_accept": cards[0][2], "needs_review": cards[1][2], "ask_shipper": cards[2][2]},
            "to_accept": summary.to_accept, "accept_all_label": view.accept_all_label(summary.to_accept),
            "summary": {"lines": summary.lines, "seconds": summary.seconds, "ready": summary.ready, "pick": summary.pick,
                        "ask": summary.ask, "failed": summary.failed, "running": summary.running,
                        "to_accept": summary.to_accept},
            "status_line": status_line_of(session, summary), "file_name": file_name_of(session, session.job)}
