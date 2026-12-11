"""Background agent turns: the agent runs in a worker thread, the script thread polls the job and
renders live progress (FR-027) and the filling review table. The worker never calls Streamlit.

Feature 035 (research R-05): the queue rules of the page's runner live here too, pure over `(job, queue)` values and the
store, so that ui/runner.py (on the session state) and the API (on its own session) run one set of rules: which lines a
job covers, what a failed job leaves pending, the error texts, the check jobs with their messages, the typed lines, the
finer-codes merge, how a queued entry starts, and the running-check test."""
from __future__ import annotations

import threading
import time
from dataclasses import dataclass, field
from typing import Any

from agent.agent import ProgressEvent, TurnResult, after_hs6_decision, apply_reply_line, recheck_line, run_turn
from agent.llm import classify_error
from agent.schemas import CreatedBy, ParsedLine
from ui.view import split_description


@dataclass
class Job:
    kind: str                                  # check | reply | question | finer_codes (004) | recheck (005) | reply_line (035)
    message: str
    is_check: bool
    file_ref: str | None = None
    reply_ref: str | None = None
    new_line_nos: list[int] | None = None
    label_prefix: str | None = None
    selected_line_no: int | None = None
    history: list[tuple[str, str]] = field(default_factory=list)
    note: str | None = None                    # prepended to the assistant text (e.g. "Applied to line 3 (selected).")
    events: list[ProgressEvent] = field(default_factory=list)
    started: float = field(default_factory=time.perf_counter)
    ended: float | None = None                 # feature 035: set as the thread ends, so a finished job's time stays fixed
    done: bool = False
    result: TurnResult | None = None
    error: str | None = None
    thread: threading.Thread | None = None
    line_no: int | None = None                 # finer_codes: the line whose CN-8 and TARIC steps run; recheck: its line
    taric_only: bool = False                   # finer_codes after a CN-8 confirmation: the TARIC step alone

    @property
    def elapsed(self) -> float:
        return time.perf_counter() - self.started

    @property
    def current_tool(self) -> str | None:
        running = [e.tool for e in self.events if e.phase == "start"]
        finished = [e.tool for e in self.events if e.phase in ("end", "error")]
        for t in running:
            if t not in finished:
                return t
        return None

    def step_lines(self) -> list[str]:
        out = []
        for ev in self.events:
            if ev.phase == "start":
                continue
            who = " (app)" if ev.run_by == "app" else ""
            mark = "✓" if ev.phase == "end" else "✗"
            out.append(f"{mark} **{ev.tool}**{who} — {ev.summary} · {ev.elapsed_s:.1f} s")
        return out


def run_job(job: Job, store: Any, kb: Any) -> None:
    """The job's work on the calling thread: the worker's target, and inline in the page tests (feature 005)."""
    if job.kind == "finer_codes":   # feature 004: no agent turn, just the steps for one line
        job.note = after_hs6_decision(store, kb, job.line_no, taric_only=job.taric_only)
        return
    if job.kind == "recheck":       # feature 005: the clerk's edited line, from the stop-word check onwards
        job.note = recheck_line(store, kb, job.line_no)
        return
    if job.kind == "reply_line":    # feature 035: the API's reply, by the reply tool's plain function; no agent turn
        job.note = apply_reply_line(store, kb, job.line_no, job.reply_ref)
        return
    job.result = run_turn(job.message, store, kb, selected_line_no=job.selected_line_no, on_progress=job.events.append,
                          file_ref=job.file_ref, reply_ref=job.reply_ref, history=job.history, is_check=job.is_check,
                          reply_line_no=job.new_line_nos[0] if job.reply_ref and job.new_line_nos else None)


def start(job: Job, store: Any, kb: Any) -> Job:
    def target() -> None:
        try:
            run_job(job, store, kb)
        except Exception as exc:  # noqa: BLE001 - surfaced to the clerk, never swallowed
            _retry, message = classify_error(exc)
            job.error = f"{message} ({type(exc).__name__}: {str(exc)[:160]})"
        finally:
            job.ended = time.perf_counter()
            job.done = True

    job.started = time.perf_counter()   # feature 035: a job prepared earlier counts its time from its start
    job.thread = threading.Thread(target=target, daemon=True, name=f"cargolint-{job.kind}")
    job.thread.start()
    return job


def finish_label(job: Job, store: Any, elapsed: float | None = None) -> str:
    """The page reads it once, as the job ends (ui/runner.finish); the API (feature 035) passes the job's final time
    on every later read, so the label never grows."""
    seconds = job.elapsed if elapsed is None else elapsed
    if job.kind == "finer_codes":
        return f"Line {job.line_no}: {'TARIC' if job.taric_only else 'CN-8 and TARIC'} updated · {seconds:.0f} s"
    if job.kind == "recheck":
        return f"Line {job.line_no} re-checked · {seconds:.0f} s"
    if job.kind == "reply_line":
        return f"Line {job.line_no} updated from the shipper's reply · {seconds:.0f} s"
    tools = job.result.tool_calls if job.result else sum(1 for e in job.events if e.phase in ("end", "error"))
    tools_txt = f"{tools} tool{'s' if tools != 1 else ''}"
    if job.is_check:
        n = len(store.lines) if store.has_shipment() else 0
        return f"{n} line{'s' if n != 1 else ''} checked · {tools_txt} · {seconds:.0f} s"
    return f"{job.label_prefix or 'Answered'} · {tools_txt} · {seconds:.0f} s"


def running_label(job: Job, store: Any) -> str:
    if job.kind == "finer_codes":
        return f"{'Looking up TARIC' if job.taric_only else 'Choosing the CN-8'} for line {job.line_no}… · {job.elapsed:.0f} s"
    if job.kind == "recheck":
        return f"Re-checking line {job.line_no}… · {job.elapsed:.0f} s"
    if job.kind == "reply_line":
        return f"Re-checking line {job.line_no} from the shipper's reply… · {job.elapsed:.0f} s"
    tool = job.current_tool
    if job.is_check:
        n = len(store.lines) if store.has_shipment() else 0
        base = f"Checking {n} line{'s' if n != 1 else ''}" if n else "Checking"
    else:
        base = job.label_prefix.replace(" updated", "") + " — updating" if job.label_prefix else "Thinking"
    return f"{base} · {tool}… · {job.elapsed:.0f} s" if tool else f"{base}… · {job.elapsed:.0f} s"


# --------------------------------------------------------------------------- feature 035: the queue rules (from ui/runner.py)
def activity(job: Any, queue: list, line_no: int) -> str | None:
    """Whether a background job covers this line: "running", "queued", "recheck_queued" or None."""
    for entry in queue:
        if entry[0] == "recheck" and entry[1] == line_no:
            return "recheck_queued"
    if job is not None and not job.done:
        if job.kind == "check":
            return "running"
        if job.kind in ("finer_codes", "recheck", "reply_line") and job.line_no == line_no:
            return "running"
        if job.kind == "reply" and job.new_line_nos and job.new_line_nos[0] == line_no:
            return "running"
    for entry in queue:
        if entry[0] == "finer_codes" and entry[1] == line_no:
            return "queued"
    return None


def fail_pending(store: Any, job: Any) -> None:
    """A job that ended with an error fails what it left pending, through the store (Principle V)."""
    if not job.error or not store.has_shipment():
        return
    if job.kind == "check":
        store.finalize_check()
    elif job.kind == "recheck" and job.line_no is not None:
        try:
            line = store.get_line(job.line_no)
        except KeyError:
            return
        if line.current.status.value == "pending":
            store.mark_failed(job.line_no, f"re-check failed: {job.error}")


def error_text(job: Any) -> str:
    """The page's sentence for a job that ended with an error (from ui/runner._error_text)."""
    if job.kind == "finer_codes":
        step = "the TARIC step" if job.taric_only else "the CN-8 and TARIC steps"
        return f"Line {job.line_no}: {step} did not finish: {job.error}"
    if job.kind == "check":
        return f"The check did not finish: {job.error}"
    return f"Line {job.line_no}: the re-check did not finish: {job.error}" if job.line_no else f"That did not finish: {job.error}"


def is_checking(job: Any) -> bool:
    """A check job runs (from ui/main_page._checking): the download and the batch acceptance wait for it."""
    return job is not None and not job.done and job.kind == "check"


def check_job_for_file(store: Any, file_ref: str) -> Job:
    """The check of a file (an upload or the sample), as an agent turn with the page's message (from ui/runner.start_check).
    The shipment reference reaches the message unfenced on both paths (feature 035 FR-028; backlog item 37)."""
    ref = store.shipment.reference
    return Job(kind="check", message=f"Check the packing list{(' for ' + ref) if ref else ''}.", is_check=True, file_ref=file_ref)


def check_job_for_lines(line_nos: list[int]) -> Job:
    """The check of typed lines, as an agent turn (from ui/runner.start_check)."""
    nos = list(line_nos)
    message = f"Check lines {nos[0]}–{nos[-1]}" if len(nos) > 1 else f"Check line {nos[0]}"
    return Job(kind="check", message=message, is_check=True, new_line_nos=nos)


def add_typed_lines(store: Any, texts: list[str]) -> list[int]:
    """Typed descriptions added to the open shipment, each split into Chinese and English (from ui/runner._add_and_check);
    the source reference names the new line's number, counted over every line of the shipment, deleted ones included."""
    nos = []
    for text in texts:
        zh, en = split_description(text)
        n = len(store.shipment.lines) + 1
        line = store.add_lines([ParsedLine(text_zh=zh, text_en=en, source_ref=f"typed line {n}")], CreatedBy.paste)[0]
        nos.append(line.line_no)
    return nos


def merge_finer_codes(queue: list, line_no: int, taric_only: bool) -> list:
    """Feature 004's rule (from ui/runner.queue_finer_codes): one finer-codes entry per line; a full run replaces a
    TARIC-only one, never the reverse. The queue is changed in place and returned."""
    idx = next((i for i, e in enumerate(queue) if e[0] == "finer_codes" and e[1] == line_no), None)
    if idx is None:
        queue.append(("finer_codes", line_no, taric_only))
    elif not taric_only:
        queue[idx] = ("finer_codes", line_no, False)   # the full run includes the TARIC step
    return queue


def _reason(exc: Exception) -> str:
    return str(exc.args[0]) if isinstance(exc, KeyError) and exc.args else str(exc)


def start_entry(entry: tuple, store: Any, kb: Any) -> Job | str:
    """One queued entry started as ui/runner.start_next starts it (data-model §5): `("finer_codes", n, taric_only)`;
    `("check", text)` with one typed line (the page) or `("check", [texts])` with several (the API), the lines added
    first; `("job", job)`, a check prepared earlier (the API's file or sample check); `("recheck", n, zh, en)`, the edit
    stored first. A refused edit returns the page's message instead of a job."""
    kind = entry[0]
    if kind == "finer_codes":
        return start(Job(kind="finer_codes", message="", is_check=False, line_no=entry[1], taric_only=entry[2]), store, kb)
    if kind == "check":
        texts = [entry[1]] if isinstance(entry[1], str) else list(entry[1])
        return start(check_job_for_lines(add_typed_lines(store, texts)), store, kb)
    if kind == "job":
        return start(entry[1], store, kb)
    if kind == "recheck":
        _, line_no, text_zh, text_en = entry
        try:
            store.update_description(line_no, text_zh, text_en)
        except (ValueError, KeyError) as exc:
            return f"Line {line_no}: re-check not started: {_reason(exc)}"
        return start(Job(kind="recheck", message="", is_check=False, line_no=line_no), store, kb)
    raise ValueError(f"unknown queue entry {entry!r}")
