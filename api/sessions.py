"""Sessions and the process-wide check slot (feature 035; research R-01, R-05, R-16; data-model §1, §2, §5).

A session is one client's working space, what a browser session holds today: one line store on a plain dict backend,
the kept origin, threshold and hybrid switch, the session's usage total, one job slot with its queue, and its jobs by
reference. The queue holds the page's entries as data; ui/jobs.py's rules start them, so the API runs the same rules as
the page's runner. The registry keeps the sessions by token and the one check slot of the process: a check job, or a
question of the chat (feature 040), is an agent turn whose tool context is a process global, so at most one runs at a
time (backlog item 36 removes the slot).

Exactly one lock nesting order: a session's lock, then the registry's lock; never the reverse, and session locks never
nested. The registry's lock may be taken alone. Every lock is used as a context manager only."""
from __future__ import annotations

import secrets
import threading
from contextlib import contextmanager
from dataclasses import dataclass, field
from typing import Any, Iterator

from agent import agent
from agent.config import DEFAULT_THRESHOLD, MAX_LINES
from agent.schemas import Shipment, Usage
from agent.store import LineStore
from ui import conversation, jobs
from ui.jobs import Job

RESERVED = object()   # the check slot is claimed or handed over, and the started job is not recorded yet
QUEUED = "Queued: {kind}"
QUEUED_CROSS = "Queued: check, waiting for another session's check"
QUEUED_QUESTION = "Queued: question, waiting for another session's turn"   # feature 040 (answer 5g)
NOT_STARTED = "Not started"
SHIPMENT_FULL = "the shipment would have more than {cap} lines"


@dataclass
class Placeholder(Job):
    """A job that never started: a queued edit the store refused, a thread that could not start, a typed check over
    the shipment cap as it would start. Done and failed from the start; its label is its reason."""


def _is_check(entry: tuple) -> bool:
    """A queue entry that needs the process-wide check slot: typed lines, or a prepared file or sample check."""
    return entry[0] == "check" or (entry[0] == "job" and entry[1].kind == "check")


def _entry_kind(entry: tuple) -> str:
    return entry[1].kind if entry[0] == "job" else entry[0]


def _needs_slot(entry: tuple) -> bool:
    """A queue entry that is an agent turn and so needs the process-wide slot: a check, or a prepared question of the
    chat (feature 040)."""
    return _is_check(entry) or _entry_kind(entry) == "question"


def _entry_line(entry: tuple) -> int | None:
    if entry[0] in ("recheck", "finer_codes"):
        return entry[1]
    return entry[1].line_no if entry[0] == "job" else None


def elapsed_of(job: Job) -> float:
    """A job's seconds: from its start to its end once the thread ended (ui.jobs.start sets `ended`), else so far."""
    return job.ended - job.started if job.ended is not None else job.elapsed


@dataclass
class Session:
    """One client's working space (data-model §1)."""

    session_id: str
    backend: dict
    store: LineStore
    origin: str = "CN"                                  # the kept origin for the next shipment
    threshold: int = DEFAULT_THRESHOLD                  # the kept threshold
    hybrid: bool = True                                 # the kept hybrid switch
    session_usage: Usage = field(default_factory=Usage)   # the replaced shipments' tokens and cost
    job: Job | None = None                              # the slot: running, or done and not finished yet
    queue: list = field(default_factory=list)           # the entries waiting, in order (data-model §5)
    queue_refs: list = field(default_factory=list)      # their job references, in the same order
    conversation: list = field(default_factory=list)    # feature 040: the chat's entries, the page's format, in order
    jobs: dict = field(default_factory=dict)            # reference → the Job (a Placeholder for a refused start)
    errors: dict = field(default_factory=dict)          # reference → the page's error sentence, once finished
    lock: Any = field(default_factory=threading.Lock)
    counter: int = 0

    def slot_taken(self) -> bool:
        """Taken while a job runs, while a finished job waits to be finished, and while an entry waits at the head."""
        return self.job is not None or bool(self.queue)

    def next_ref(self) -> str:
        self.counter += 1
        return f"j{self.counter}"

    def ref_of(self, job: Job) -> str | None:
        return next((ref for ref, j in self.jobs.items() if j is job), None)


class Registry:
    """The sessions by token, and the process-wide check slot (data-model §2)."""

    def __init__(self, kb: Any) -> None:
        self.kb = kb
        self.sessions: dict[str, Session] = {}
        self.lock: Any = threading.Lock()
        self.check_running: Session | None = None       # the session that holds the check slot
        self.check_job: Any = None                      # its running job, RESERVED, or None
        self.check_waiting: list[Session] = []          # the sessions whose head entry is a check, first come first

    # ------------------------------------------------------------------ the sessions
    def create(self) -> Session:
        backend: dict = {}
        session = Session(secrets.token_hex(16), backend, LineStore(backend=backend, index=self.kb.index))
        with self.lock:
            self.sessions[session.session_id] = session
        return session

    def get(self, session_id: str | None) -> Session | None:
        with self.lock:
            return self.sessions.get(session_id or "")

    def count(self) -> int:
        with self.lock:
            return len(self.sessions)

    def drop(self, session_id: str) -> bool:
        """Removes the session and its place in the line; a running check of its ends on its own, and the slot is handed
        on afterwards through the registry's own references."""
        with self.lock:
            session = self.sessions.pop(session_id, None)
            if session is None:
                return False
            if session in self.check_waiting:
                self.check_waiting.remove(session)
            return True

    def open_for_session(self, session: Session, reference: str, request_origin: str | None) -> Shipment:
        """Opens a shipment with the session's kept values (contracts/api.md §3.1): a refused origin raises ValueError
        with the store's reason and opens nothing; the origin the shipment opens with becomes the kept origin."""
        origin = agent.check_origin(request_origin or session.origin)
        shipment = agent.open_shipment(session.store, reference=reference, threshold=session.threshold,
                                       hybrid=session.hybrid, origin=origin, session_usage=session.session_usage)
        session.origin = origin
        return shipment

    # ------------------------------------------------------------------ the session's slot and queue (under its lock)
    def start_or_queue(self, session: Session, entry: tuple) -> tuple[str, str]:
        """Queues the entry and starts what can start; returns the entry's job reference and its state (running,
        queued, or failed when its start was refused). A finer-codes entry for a line that waits already merges into
        that entry (ui.jobs.merge_finer_codes) and shares its reference."""
        if entry[0] == "finer_codes":
            # The page's merge rule (contracts/api.md §7, data-model §5), kept for the rule's completeness: over HTTP the
            # branch is not reached, since the decision routes refuse a line a queued entry covers (jobs.activity).
            at = next((i for i, e in enumerate(session.queue) if e[0] == "finer_codes" and e[1] == entry[1]), None)
            if at is not None:
                jobs.merge_finer_codes(session.queue, entry[1], entry[2])
                return session.queue_refs[at], "queued"
        ref = session.next_ref()
        session.queue.append(entry)
        session.queue_refs.append(ref)
        self.start_next(session)
        return ref, self.job_state(session, ref) or "queued"

    def finish_if_done(self, session: Session) -> None:
        """The finishing step of the page's runner, on the next request: fail what an errored job left pending, record
        the page's error sentence, free the slot and start the next entries; clearing `job` makes it idempotent. A
        deleted session starts nothing more (its store is unreachable) and only passes the check slot on."""
        job = session.job
        if job is None or not job.done:
            return
        ref = session.ref_of(job)
        jobs.fail_pending(session.store, job)
        if job.error:
            session.errors[ref] = jobs.error_text(job)
        record = conversation.record_of(job, session.store, elapsed=elapsed_of(job))   # feature 040: the chat's record
        if record is not None:
            session.conversation.append(record)
        session.job = None
        with self.lock:
            alive = session.session_id in self.sessions
        if alive:
            self.start_next(session)             # a next check of this session joins the line like any other
        with self.lock:
            if self.check_job is job:            # the finished job held the process-wide slot: it passes on
                self._hand_on_locked()

    def start_next(self, session: Session) -> None:
        """Starts the queued entries in order until one holds the session's slot; a check entry only once the session
        claims the process-wide slot, else it waits at the head."""
        while session.queue and session.job is None:
            entry, ref = session.queue[0], session.queue_refs[0]
            if _needs_slot(entry):
                if not self._claim(session):
                    return
                session.queue.pop(0)
                session.queue_refs.pop(0)
                self._start_check(session, entry, ref)
                continue
            session.queue.pop(0)
            session.queue_refs.pop(0)
            started = jobs.start_entry(entry, session.store, self.kb)
            if isinstance(started, str):
                self._fail(session, ref, entry, started)
                continue
            self._record(session, ref, started)

    def _record(self, session: Session, ref: str, job: Job) -> None:
        session.job = job
        session.jobs[ref] = job

    def _fail(self, session: Session, ref: str, entry: tuple, text: str, line_nos: list[int] | None = None) -> None:
        """A start the store or the thread refused: a placeholder job, failed, with the sentence as its error and the
        numbers of the typed lines it had added."""
        kind = _entry_kind(entry)
        placeholder = Placeholder(kind=kind, message="", is_check=kind == "check", line_no=_entry_line(entry),
                                  new_line_nos=line_nos)
        placeholder.done, placeholder.error, placeholder.ended = True, text, placeholder.started
        session.jobs[ref] = placeholder
        session.errors[ref] = text

    def _claim(self, session: Session) -> bool:
        """Under the registry's lock, nested in the session's: takes the free slot, or the reservation handed to this
        session (its own request runs before step 4, which then finds the check started), else joins the line."""
        with self.lock:
            if self.check_running is None or (self.check_running is session and self.check_job is RESERVED):
                self.check_running, self.check_job = session, RESERVED
                return True
            if session not in self.check_waiting:
                self.check_waiting.append(session)
            return False

    def _start_check(self, session: Session, entry: tuple, ref: str) -> None:
        """Starts a check entry while the session holds the reservation and records its job; a start that raises drops
        the entry, marks its job failed with the error text, fails the lines it added and hands the reservation on, so
        no later check waits. Typed lines are counted against the shipment cap again here: a file check parsed while
        they waited may have filled the shipment (contracts/api.md §3)."""
        store = session.store
        present = len(store.shipment.lines) if store.has_shipment() else 0
        try:
            if entry[0] == "check" and (len(store.lines) if store.has_shipment() else 0) + len(entry[1]) > MAX_LINES:
                raise ValueError(SHIPMENT_FULL.format(cap=MAX_LINES))
            job = jobs.start_entry(entry, store, self.kb)
        except Exception as exc:  # noqa: BLE001 - a thread that cannot start, a store error: the client reads it
            kind = _entry_kind(entry)                                      # a question's failed start finalizes no check
            failed = Job(kind=kind, message="", is_check=kind == "check")
            failed.error = str(exc)
            jobs.fail_pending(store, failed)                               # the typed lines added before the failure
            added = [l.line_no for l in store.shipment.lines[present:]] if store.has_shipment() else []
            self._fail(session, ref, entry, jobs.error_text(failed), line_nos=added or None)
            with self.lock:
                self._hand_on_locked()
            return
        with self.lock:
            self.check_job = job
        self._record(session, ref, job)
        if entry[0] == "check":                                            # feature 040: the clerk's entry of a typed check
            texts = [entry[1]] if isinstance(entry[1], str) else list(entry[1])
            session.conversation.append(conversation.check_entry(job, raw="\n".join(texts)))

    def _hand_on_locked(self) -> None:
        """Under the registry's lock: the slot passes to the first waiting session, or is cleared."""
        if self.check_waiting:
            self.check_running, self.check_job = self.check_waiting.pop(0), RESERVED
        else:
            self.check_running, self.check_job = None, None

    # ------------------------------------------------------------------ the hand-over (never under a session lock)
    def hand_over(self) -> None:
        """Steps 1 to 3 of the hand-over (data-model §2): a done check of the holding session is finished under that
        session's lock, which passes the slot on; the request that still sees the same job afterwards passes it on
        itself, so one finish and one hand-over happen whatever the race."""
        with self.lock:
            holder, job = self.check_running, self.check_job
        if holder is None or job is None or job is RESERVED or not job.done:
            return
        with holder.lock:
            self.finish_if_done(holder)
        with self.lock:
            if self.check_job is job:
                self._hand_on_locked()

    def start_handed_over(self) -> None:
        """Step 4: the session the reservation went to starts the check at the head of its queue; a deleted session or
        one with no check at its head hands the reservation on, and the step repeats for the next session."""
        while True:
            with self.lock:
                if self.check_job is not RESERVED:
                    return
                waiting = self.check_running
            with waiting.lock:
                with self.lock:
                    if self.check_running is not waiting or self.check_job is not RESERVED:
                        return                                       # another request did this step
                    alive = waiting.session_id in self.sessions
                if alive and waiting.job is None and waiting.queue and _needs_slot(waiting.queue[0]):
                    entry, ref = waiting.queue.pop(0), waiting.queue_refs.pop(0)
                    self._start_check(waiting, entry, ref)
                else:
                    with self.lock:
                        self._hand_on_locked()

    def advance_check_slot(self) -> None:
        """On every request, before it takes its own session's lock."""
        self.hand_over()
        self.start_handed_over()

    # ------------------------------------------------------------------ what a job reference reads
    def job_state(self, session: Session, ref: str) -> str | None:
        if ref in session.queue_refs:
            return "queued"
        job = session.jobs.get(ref)
        if job is None:
            return None
        if not job.done:
            return "running"
        return "failed" if job.error else "done"

    def job_error(self, session: Session, ref: str) -> str | None:
        return session.errors.get(ref)

    def job_label(self, session: Session, ref: str) -> str:
        if ref in session.queue_refs:
            at = session.queue_refs.index(ref)
            entry = session.queue[at]
            if at == 0 and session.job is None and _needs_slot(entry):   # waiting for the process-wide slot
                return QUEUED_CROSS if _is_check(entry) else QUEUED_QUESTION
            return QUEUED.format(kind=_entry_kind(entry))
        job = session.jobs[ref]
        if isinstance(job, Placeholder):
            return session.errors.get(ref) or NOT_STARTED
        if job.done:
            return jobs.finish_label(job, session.store, elapsed=elapsed_of(job))
        return jobs.running_label(job, session.store)

    def queued_entry(self, session: Session, ref: str) -> tuple | None:
        return session.queue[session.queue_refs.index(ref)] if ref in session.queue_refs else None


@contextmanager
def session_scope(registry: Registry, session: Session) -> Iterator[Session]:
    """A request's work on its session: under the session's lock, with the finishing step first; afterwards, outside
    the lock and whether or not the route raised, a reservation the request handed on is started."""
    try:
        with session.lock:
            registry.finish_if_done(session)
            yield session
    finally:
        registry.start_handed_over()
