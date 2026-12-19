"""The chat's conversation, free of Streamlit (feature 040, data-model §2; research R-01 to R-04, R-07, R-08): the
entries the clerk's actions add, the record of a finished job, the chat's texts, and the dispatch of a message the API
takes. The Admin page (ui/chat.py, ui/runner.py, ui/replies.py, ui/upload.py) and the API's chat both call these, so
every text has one copy and no renderer holds a rule of the chat. An entry is a plain dict, the page's format; the page
keeps the list in its session state, the API in its session."""
from __future__ import annotations

from typing import Any, NamedTuple

from agent import chat
from agent.config import MAX_QUESTION_CHARS
from ui import jobs
from ui.jobs import Job

Segment = tuple[str, str]   # (style, text): the style is "" for plain text, "strong" or "em" (research R-03)

# --------------------------------------------------------------------------- the texts (data-model §2.2)
QUICK_ACTIONS = [   # label, hint, action, button (feature 005: checking a description or the sample starts on the main page)
    ("Which terms does customs reject?", "The ICS2 unacceptable-terms lists", "__terms__", "Go"),
]
TERMS_COLUMNS = ("Term", "List", "Source", "Flag")
PASTED = {"lines": "[Goods descriptions pasted]", "reply": "[Shipper reply pasted]"}   # a pasted text's entry (answer 9A)
POINTERS = {"lines": "To check goods descriptions, use Check shipment: type them into the goods box, one per line, or upload the file.",
            "reply": "To apply a shipper's reply, use Check shipment: paste it into the reply box of its line."}   # answer 5e
NOT_FINISHED = "I could not finish this: {error}"
QUESTION_TOO_LONG = f"a question is at most {MAX_QUESTION_CHARS} characters"   # answer 5h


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
