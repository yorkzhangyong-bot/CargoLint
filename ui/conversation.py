"""The chat's conversation, free of Streamlit (feature 040, data-model §2; research R-01 to R-04, R-07, R-08): the
entries the clerk's actions add, the record of a finished job, the chat's texts, the dispatch of a message the API
takes, and the parts an entry shows. The Admin page (ui/chat.py, ui/runner.py, ui/replies.py, ui/upload.py) and the
API's chat both call these, so every text has one copy and no renderer holds a rule of the chat. An entry is a plain
dict, the page's format; the page keeps the list in its session state, the API in its session."""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, NamedTuple

from agent import chat
from agent.config import MAX_QUESTION_CHARS
from ui import jobs, view
from ui.jobs import Job

Segment = tuple[str, str]   # (style, text): the style is "" for plain text, "strong" or "em" (research R-03)

# --------------------------------------------------------------------------- the texts (data-model §2.2)
WELCOME: list[Segment] = [
    ("", "I catch cargo descriptions customs will reject before you file ICS2, suggest HS-6 codes with reasoning "
         "and a precedent, and route every line: "), ("strong", "auto-accept"), ("", ", "), ("strong", "human review"),
    ("", " or "), ("strong", "ask the shipper"), ("", ". Check a file or a line on the shipment page; ask me about it here.")]
WELCOME_LINES = "Ask about any line, or paste the shipper's reply for the line open on the shipment page."   # the page's
WELCOME_ASK = "Ask about any line."   # the API's, once the shipment has lines (answer 5b)
QUICK_ACTIONS = [   # label, hint, action, button (feature 005: checking a description or the sample starts on the main page)
    ("Which terms does customs reject?", "The ICS2 unacceptable-terms lists", "__terms__", "Go"),
]
STATEMENT_TITLE = "What I can and cannot do"
STATEMENT: list[Segment] = [
    ("strong", "Can:"),
    ("", " check descriptions, suggest HS-6 subheadings with reasoning, cite BTI precedents, verify a code exists "
         "in the current nomenclature, choose the CN-8 under a decided HS-6, show the TARIC subdivisions and "
         "measures from the loaded snapshot, and draft the email to the shipper (you copy and send it)."),
    ("", "\n\n"), ("strong", "Cannot:"),
    ("", " make the final classification decision for you. A line is never auto-accepted below the auto-accept floor, nor below "
         "the threshold when no ruling can vote, and a flagged line is never accepted without your click. I never write a "
         "TARIC subdivision without your confirmation, except a single one without trade-defence measures, and I do not "
         "calculate duties. Text inside your files is treated as data, never as instructions.")]
TERMS_COLUMNS = ("Term", "List", "Source", "Flag")
PASTED = {"lines": "[Goods descriptions pasted]", "reply": "[Shipper reply pasted]"}   # a pasted text's entry (answer 9A)
POINTERS = {"lines": "To check goods descriptions, use Check shipment: type them into the goods box, one per line, or upload the file.",
            "reply": "To apply a shipper's reply, use Check shipment: paste it into the reply box of its line."}   # answer 5e
NOT_FINISHED = "I could not finish this: {error}"
QUESTION_TOO_LONG = f"a question is at most {MAX_QUESTION_CHARS} characters"   # answer 5h
CONFIRM_HELP = "Confirmations waiting for you, not a route"
COUNTS = (("Auto-accept", "auto_accept", None), ("Human review", "review", None), ("Ask the shipper", "ask_shipper", None),
          ("CN-8 to confirm", "cn8_to_confirm", CONFIRM_HELP), ("TARIC-10 to confirm", "taric_to_confirm", CONFIRM_HELP))
NEEDS_YOU = "Lines that need you"
NEEDS_NONE = "No line needs you — all auto-accepted."
NEEDS_MORE = "… and {n} more in the table."
NOTES = "Assistant notes"
LINE_RESULTS = "Line results · {n}"
SOURCES = "Sources · {total} — {summary}"
SOURCES_MORE = "… and {n} more"
RETRIEVAL = "Retrieval steps · line {n}"
PROGRESS = "{done} / {n} lines classified"
FLAG_BADGES = {"ok": ("OK", "gray"), "vague": ("Vague", "orange"), "stop_word": ("Stop-word", "red"), "failed": ("Failed", "red"),
               "pending": ("…", "gray")}   # key: (word, colour)
ROUTE_BADGES = {"auto_accept": ("Auto-accept", "green"), "accepted": ("Accepted", "green"), "review": ("Review", "orange"),
                "ask_shipper": ("Ask shipper", "blue")}
ROUTE_LABEL = {"auto_accept": "Auto-accept", "accepted": "Accepted", "review": "Human review", "ask_shipper": "Ask the shipper"}
SOURCE_GROUP = {"nomenclature": "Nomenclature", "bti": "BTI rulings", "ics2_rule": "ICS2 rules", "firm_rule": "Firm list",
                "generic_rule": "Generic product nouns", "shipper_history": "Shipper history"}   # generic_rule: feature 026


def as_markdown(segments: list[Segment]) -> str:
    """The segments as the page's Markdown: strong as **text**, em as *text*."""
    marks = {"strong": "**", "em": "*"}
    return "".join(f"{marks.get(style, '')}{text}{marks.get(style, '')}" for style, text in segments)


# --------------------------------------------------------------------------- the entries (data-model §2.1)
def question_entry(text: str, hint: str | None = None) -> dict:
    """The clerk's question as typed; the page adds its hint, the API stores none (answer 5d)."""
    return {"role": "user", "content": text, "hint": hint}


def question_job(text: str, entries: list[dict], selected_line_no: int | None) -> Job:
    """A question's agent turn (from ui/chat._start): the history of the conversation, in which the question's own
    entry already stands, and the selected line."""
    return Job(kind="question", message=text, is_check=False, selected_line_no=selected_line_no, history=chat.history_of(entries))


def check_entry(job: Any, file_name: str | None = None, raw: str = "") -> dict:
    """The clerk's entry for a check (from ui/runner.start_check): the job's message with the file's name, or the
    bracketed summary of the typed lines with their text beside it, for display only."""
    if job.file_ref:
        return {"role": "user", "content": job.message, "file": file_name}
    nos = job.new_line_nos or []
    return {"role": "user", "content": f"[{len(nos)} description{'s' if len(nos) != 1 else ''} added as line"
                                       f"{'s' if len(nos) != 1 else ''} {nos[0]}{'–' + str(nos[-1]) if len(nos) > 1 else ''}]",
            "raw": raw}


def typed_check_entry(job: Any, descriptions: str | list[str]) -> dict:
    """The clerk's entry for a typed check that starts from a queue entry `("check", texts)` (ui/jobs.py: start_entry),
    as the API's does: the bracketed summary with the descriptions beside it, one per line. The entry holds one text or
    a list of them."""
    texts = [descriptions] if isinstance(descriptions, str) else list(descriptions)
    return check_entry(job, raw="\n".join(texts))


def open_file_check(entries: list[dict], job: Any, file_name: str | None) -> None:
    """A file or sample check opens a new shipment: the conversation is emptied, in place, then holds the clerk's entry
    (from ui/upload.begin and ui/runner.start_check)."""
    entries.clear()
    entries.append(check_entry(job, file_name=file_name))


def reply_entry(line_no: int, text: str) -> dict:
    """The clerk's entry for a shipper's reply for a named line (from ui/replies.handle); the reply's text is kept
    beside the summary, for display only."""
    return {"role": "user", "content": f"[Shipper reply pasted for line {line_no}]", "raw": text}


def reply_pasted_entry(text: str) -> dict:
    """The clerk's entry for a reply with no line to apply it to (from ui/replies.handle)."""
    return {"role": "user", "content": PASTED["reply"], "raw": text}


def pointer_entries(kind: str, text: str) -> list[dict]:
    """A message the API does not send to the agent (answers 1A, 9A): stored as a paste is, its first 300 characters
    beside the summary (all that is ever shown of it), then the pointer to Check shipment."""
    return [{"role": "user", "content": PASTED[kind], "raw": text[:300]},
            {"role": "assistant", "kind": "pointer", "content": POINTERS[kind]}]


# --------------------------------------------------------------------------- the terms (the quick action)
def terms_rows(kb: Any) -> list[dict]:
    """One row per term customs rejects: the ICS2 lists, then the firm list (from ui/chat.terms_table)."""
    rows = []
    for rl in kb.rules.ics2_lists:
        for e in rl.entries:
            rows.append({"Term": e.term, "List": "ICS2 stop words" if rl.list == "ics2_stop_words" else "ICS2 unacceptable terms",
                         "Source": rl.source_doc[:60], "Flag": "Vague"})
    for e in kb.rules.firm.entries:
        rows.append({"Term": e.term, "List": "Firm stop-words", "Source": kb.rules.firm.source_doc[:60], "Flag": "Stop-word"})
    return rows


def terms_answer(kb: Any) -> list[Segment]:
    facts = kb.rules.caption_facts()
    return [("", f"Customs rejects descriptions that are only a generic term. {facts['ics2_terms']} ICS2 terms (→ "), ("em", "Vague"),
            ("", f") and {facts['firm_terms']} firm stop-words (→ "), ("em", "Stop-word"), ("", "). Search the table:")]


def terms_entries(kb: Any) -> list[dict]:
    """The quick action's two entries (from ui/chat.render): the clerk's question and the answer, with no model call."""
    return [{"role": "user", "content": QUICK_ACTIONS[0][0]},
            {"role": "assistant", "kind": "terms", "content": as_markdown(terms_answer(kb))}]


# --------------------------------------------------------------------------- the record of a finished job
def step_items(job: Any) -> list[dict]:
    """A job's finished steps as plain values (research R-02), for a renderer that draws no Markdown."""
    return [{"tool": e.tool, "summary": e.summary, "elapsed_s": round(e.elapsed_s, 2), "ok": e.phase == "end", "run_by": e.run_by}
            for e in job.events if e.phase in ("end", "error")]


def record_of(job: Any, store: Any, elapsed: float | None = None) -> dict | None:
    """The assistant's entry for a finished job (from ui/runner._chat_record); None for the steps after a decision.
    The page passes no time and the label reads the job's clock; the API passes the job's final time."""
    if job.kind == "finer_codes":
        return None
    if job.error:
        content = NOT_FINISHED.format(error=job.error)
    else:
        content = "\n\n".join(part for part in (job.note, job.result.text if job.result else "") if part)
    msg = {"role": "assistant", "content": content, "agent_text": job.result.text if job.result else "",
           "label": jobs.finish_label(job, store, elapsed), "steps": job.step_lines(), "step_items": step_items(job),
           "line_nos": job.new_line_nos,
           "counts": (job.result.counts if (job.result and job.is_check and (job.file_ref or len(job.new_line_nos or []) >= 3)) else None),
           "is_check": job.is_check, "kind": job.kind, "error": bool(job.error)}
    if job.kind == "check" and job.file_ref and store.has_shipment():
        msg["source_lines"] = [l.line_no for l in store.lines]
    if job.kind == "reply" and job.new_line_nos:
        msg["trace_from"] = job.new_line_nos[0]
        msg["source_lines"] = job.new_line_nos
    if job.kind == "question":
        msg["trace_from"] = job.selected_line_no
    if job.kind == "recheck":   # feature 005: "Line {n} re-checked", with that line's sources and retrieval steps
        msg["source_lines"] = [job.line_no]
        msg["trace_from"] = job.line_no
    return msg


# --------------------------------------------------------------------------- the dispatch of a message (the API only)
class Taken(NamedTuple):
    """What became of a message: its kind, a question's job, or the refusal's text."""

    kind: str
    job: Job | None = None
    refusal: str | None = None


def take_message(entries: list[dict], text: str, store: Any) -> Taken:
    """A message sent through the API (data-model §2.4; research R-07): sorted in code by the page's rule. A question
    gets its entry and its job, with the line it names; one over the cap is refused, and nothing is stored. Goods
    descriptions and a shipper's reply get their pointer and no job: their text never reaches the agent. The page never
    calls this: its own paths for pasted lines and replies stay in ui/chat.py and ui/replies.py."""
    kind, _ = chat.classify_message(text, store)
    if kind != "question":
        entries.extend(pointer_entries(kind, text))
        return Taken(kind)
    if len(text) > MAX_QUESTION_CHARS:
        return Taken(kind, refusal=QUESTION_TOO_LONG)
    entries.append(question_entry(text))
    return Taken(kind, job=question_job(text, entries, chat.selected_line_of(text, store)))


# --------------------------------------------------------------------------- the parts an entry shows (data-model §2.3)
@dataclass(frozen=True)
class Badge:
    """A status told by its word; the colour is the renderer's hint."""

    key: str
    word: str
    colour: str


@dataclass(frozen=True)
class Count:
    label: str
    value: int
    help: str | None


@dataclass(frozen=True)
class NeedItem:
    line_no: int
    text: str
    flag: Badge | None
    ask: str


@dataclass(frozen=True)
class NeedsYou:
    """The lines that need the clerk: up to twelve items and the text for the rest, or the text for none."""

    title: str
    items: list[NeedItem]
    more: str | None
    none: str | None


@dataclass(frozen=True)
class Candidate:
    code: str
    label: str
    confidence: int
    extras: list[str]


@dataclass(frozen=True)
class LineCard:
    line_no: int
    text: str
    flag: Badge | None
    route: Badge | None
    flag_note: str | None
    failed_note: str | None
    candidates: list[Candidate]
    no_candidate: str | None
    route_note: str


@dataclass(frozen=True)
class Cards:
    """A record's line cards: open on the latest record, else folded under the label."""

    folded: bool
    label: str | None
    estimate: str
    items: list[LineCard]


@dataclass(frozen=True)
class SourceGroup:
    name: str
    items: list[tuple[str, str]]   # (id, title)
    more: str | None


@dataclass(frozen=True)
class Sources:
    label: str
    groups: list[SourceGroup]


@dataclass(frozen=True)
class RetrievalItem:
    """One retrieval step. `wording` is the end of `text` that names the customs wording (feature 014a): the one part
    the page escapes for Markdown."""

    name: str
    qualifier: str | None
    text: str
    wording: str = ""


@dataclass(frozen=True)
class Retrieval:
    label: str
    items: list[RetrievalItem]


@dataclass(frozen=True)
class Terms:
    segments: list[Segment]
    columns: tuple[str, ...]
    rows: list[dict]


@dataclass(frozen=True)
class Progress:
    """A running job in the chat: its label, its finished steps (Markdown lines for the page, plain values for the
    API) and, for a check, the lines classified so far as (done, n, text)."""

    label: str
    steps: list[str]
    step_items: list[dict]
    classified: tuple[int, int, str] | None


@dataclass
class Parts:
    """What one entry shows, as the page's `_render_message` decided it: a renderer draws the parts that are set, in
    this order, and decides nothing."""

    role: str
    text: str | None = None                 # the clerk's text, or the agent's plain text
    file: str | None = None                 # a clerk's entry: the checked file's name
    raw: str | None = None                  # a clerk's entry: the pasted text, cut, under a bracketed summary
    hint: str | None = None                 # a clerk's entry: the page's hint under a question
    kind: str | None = None
    latest: bool = False
    label: str | None = None
    steps: list[str] = field(default_factory=list)
    step_items: list[dict] = field(default_factory=list)
    counts: list[Count] | None = None
    needs_you: NeedsYou | None = None
    terms: Terms | None = None
    error: str | None = None
    notes: str | None = None
    cards: Cards | None = None
    sources: Sources | None = None
    retrieval: Retrieval | None = None


def flag_badge(key: str) -> Badge | None:
    return Badge(key, *FLAG_BADGES[key]) if key in FLAG_BADGES else None


def route_badge(key: str) -> Badge | None:
    return Badge(key, *ROUTE_BADGES[key]) if key in ROUTE_BADGES else None


def _flag_key(version: Any) -> str:
    return "failed" if version.status.value == "failed" else (version.flag.kind.value if version.flag else "ok")


def compact_welcome(store: Any) -> bool:
    """The short welcome once the shipment has lines."""
    return store.has_shipment() and bool(store.lines)


def latest_assistant(entries: list[dict]) -> int:
    """The index of the latest record: the last assistant entry of any kind (a record, the terms answer or a pointer),
    -1 when there is none. Only it shows its line cards open and "Lines that need you"."""
    return max((i for i, m in enumerate(entries) if m["role"] == "assistant"), default=-1)


def counts_of(counts: dict) -> list[Count]:
    return [Count(label, counts.get(key, 0), tip) for label, key, tip in COUNTS]


def needs_you(store: Any) -> NeedsYou:
    lines = [l for l in store.lines if store.needs_action(l)]
    if not lines:
        return NeedsYou(NEEDS_YOU, [], None, NEEDS_NONE)
    items = []
    for line in lines[:12]:
        v = line.current
        if v.flag and v.flag.kind.value != "ok":
            ask = " → ask for " + ", ".join(a.replace("_", " ") for a in v.flag.ask_for[:3])
        elif v.status.value == "failed":
            ask = f" → {v.error_reason}"
        else:
            ask = f" → {v.route_reason}"
        items.append(NeedItem(line.line_no, v.display_text[:48], flag_badge(_flag_key(v)), ask))
    return NeedsYou(NEEDS_YOU, items, NEEDS_MORE.format(n=len(lines) - 12) if len(lines) > 12 else None, None)


def line_cards(store: Any, line_nos: list[int]) -> list[LineCard]:
    """One card per line the store still gives, in the given order."""
    cards = []
    for n in line_nos:
        try:
            line = store.get_line(n)
        except KeyError:
            continue
        v = line.current
        route = store.effective_route(line)
        flagged = bool(v.flag and v.flag.kind.value != "ok")
        candidates = [Candidate(c.code, c.subheading_text[:56], c.confidence,
                                (["history only"] if c.history_only else [])
                                + ([f"BTI {c.precedent.member_state} {c.precedent.reference}"] if c.precedent else []))
                      for c in v.candidates[:3]]
        cards.append(LineCard(
            line_no=line.line_no, text=v.display_text, flag=flag_badge(_flag_key(v)), route=route_badge(route),
            flag_note=(f"{v.flag.reason}. Ask the shipper for: {', '.join(a.replace('_', ' ') for a in v.flag.ask_for)}."
                       if flagged else None),
            failed_note=f"Check failed: {v.error_reason}" if v.status.value == "failed" else None,
            candidates=candidates,
            no_candidate=("No candidate" + (" (no valid candidate)" if v.no_valid_candidate else "") + " — " + v.route_reason
                          if v.status.value == "checked" and not v.candidates else None),
            route_note=f"{ROUTE_LABEL.get(route, route)} — {v.route_reason}"))
    return cards


def source_groups(store: Any, line_nos: list[int]) -> Sources | None:
    """The sources of the lines, grouped by kind in first-seen order, each source once; None when there is none."""
    groups: dict[str, dict[str, str]] = {}
    for n in line_nos:
        try:
            v = store.get_line(n).current
        except KeyError:
            continue
        for s in v.sources:
            groups.setdefault(SOURCE_GROUP.get(s.kind.value, s.kind.value), {}).setdefault(s.id, s.title)
    total = sum(len(g) for g in groups.values())
    if not total:
        return None
    summary = " · ".join(f"{name} {len(items)}" for name, items in groups.items())
    return Sources(SOURCES.format(total=total, summary=summary),
                   [SourceGroup(name, list(items.items())[:40], SOURCES_MORE.format(n=len(items) - 40) if len(items) > 40 else None)
                    for name, items in groups.items()])


def retrieval_steps(store: Any, line_no: int | None) -> Retrieval | None:
    """The retrieval steps stored with a line's classification; None for no line, a line the store no longer gives or
    one with no trace."""
    if not line_no:
        return None
    try:
        v = store.get_line(line_no).current
    except KeyError:
        return None
    t = v.retrieval_trace
    if t is None:
        return None
    hist = f" (+{t.history_chunks} from the shipper's past codes)" if t.history_chunks else ""
    if t.precedent_codes:
        hist += f" (+{t.precedent_chunks} from BTI precedents; precedent codes {', '.join(t.precedent_codes)})"
    wording = view.wording_queries_text(v)
    return Retrieval(RETRIEVAL.format(n=line_no), [
        RetrievalItem("Original", None, t.original),
        RetrievalItem("Queries", f"(expansion {'on' if t.expansion else 'off'})", ", ".join(t.queries) + wording, wording),
        RetrievalItem("Metadata filter", None,
                      ("chapters " + ", ".join(t.chapter_filter) + " — " + t.filter_reason) if t.chapter_filter else "none"),
        RetrievalItem("Hits", None, f"BM25 {t.bm25_hits} + vectors {t.vector_hits} → RRF {t.fused} → {t.sent_to_model} "
                                    f"chunks to the model{hist} ({t.mode.value})")])


def parts_of(entry: dict, store: Any, kb: Any, latest: bool) -> Parts:
    """What the entry shows now: the counts, the lines that need the clerk, the cards, the sources and the retrieval
    steps are read from the store at this moment, as the page reads them when it renders."""
    if entry["role"] == "user":
        raw = entry.get("raw")
        return Parts(role="user", text=entry["content"], file=entry.get("file") or None, hint=entry.get("hint") or None,
                     raw=raw[:300] if raw and entry.get("content", "").startswith("[") else None)
    parts = Parts(role=entry["role"], kind=entry.get("kind"), latest=latest)
    if entry.get("label") is not None:
        parts.label, parts.steps, parts.step_items = entry["label"], list(entry.get("steps") or []), list(entry.get("step_items") or [])
    if entry.get("counts"):
        open_shipment = store.has_shipment()
        parts.counts = counts_of(store.counts() if open_shipment else entry["counts"])
        if latest and open_shipment:
            parts.needs_you = needs_you(store)
    if entry.get("kind") == "terms":
        parts.terms = Terms(terms_answer(kb), TERMS_COLUMNS, terms_rows(kb))
        return parts
    text = entry.get("content") or ""
    if entry.get("error"):
        parts.error = text
    elif text and entry.get("kind") == "check" and (entry.get("line_nos") or entry.get("counts")):
        parts.notes = text   # the cards and the counts are the structured summary
    elif text:
        parts.text = text
    if entry.get("line_nos") and entry.get("kind") in ("check", "reply"):
        parts.cards = Cards(folded=not latest, label=None if latest else LINE_RESULTS.format(n=len(entry["line_nos"])),
                            estimate=view.ESTIMATE, items=line_cards(store, entry["line_nos"]))
    if entry.get("source_lines") or entry.get("line_nos"):
        parts.sources = source_groups(store, entry.get("source_lines") or entry["line_nos"])
    if entry.get("trace_from"):
        parts.retrieval = retrieval_steps(store, entry["trace_from"])
    return parts


def progress_of(job: Any, store: Any) -> Progress | None:
    """A running job as the chat shows it; None with no job, for a done job, and for the steps after a decision and a
    re-check, whose progress shows on the shipment page."""
    if job is None or job.done or job.kind in ("finer_codes", "recheck"):
        return None
    classified = None
    if job.is_check and store.has_shipment():
        n = len(store.lines)
        done = sum(1 for l in store.lines if l.current.status.value != "pending")
        if n:
            classified = (done, n, PROGRESS.format(done=done, n=n))
    return Progress(jobs.running_label(job, store), job.step_lines(), step_items(job), classified)
