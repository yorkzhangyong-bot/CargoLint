"""The response bodies assembled from the view, the jobs module and the store (feature 035, contracts/api.md §2, §4):
nothing here is reconstructed from model prose, and no rule is decided here."""
from __future__ import annotations

from dataclasses import asdict
from typing import Any

from agent import agent, decisions
from agent.taric_rules import EZT_ONLINE_URL, GROUPS, eu_taric_url
from api.sessions import Registry, Session, _entry_kind, _entry_line, elapsed_of
from ui import conversation, jobs, view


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
    return {"job_id": ref, "kind": kind, "state": state, "elapsed_s": 0.0 if job is None or queued else round(elapsed_of(job), 1),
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


def entry_texts(entry: tuple) -> list[str] | None:
    """What a queue entry waits with (feature 039, contracts/api-additions.md §4): a typed check's descriptions, an edit's
    Chinese and English parts as they are stored, None for the steps after a decision and a prepared file check."""
    if entry[0] == "check":
        return [entry[1]] if isinstance(entry[1], str) else list(entry[1])
    if entry[0] == "recheck":
        return [entry[2], entry[3]]
    return None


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
            "queue": [{"job_id": ref, "kind": _entry_kind(entry), "line_no": _entry_line(entry), "texts": entry_texts(entry)}
                      for entry, ref in zip(session.queue, session.queue_refs)],
            "cost": {"total_tokens": cost.session.total_tokens, "cost_eur": cost.session.cost_eur}}


# --------------------------------------------------------------------------- §5 the list
def line_row(session: Session, line: Any, status: view.LineStatus, selected: str | None = None) -> dict:
    """One row of the list: the page's row cells and status, the store's route, the line's activity. `selected` is the
    open line's chosen HS-6 (feature 039), shown with its confidence before anything is written, as the page's row."""
    store = session.store
    cells = view.row_cells(store, line, status, selected)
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


# --------------------------------------------------------------------------- §6 the detail
JOB_RUNNING = "a job is running on this line"


def _precedent(p: Any) -> dict | None:
    if p is None:
        return None
    return {"reference": p.reference, "member_state": p.member_state, "code": p.code,
            "valid_from": p.valid_from.isoformat() if p.valid_from else None,
            "valid_to": p.valid_to.isoformat() if p.valid_to else None, "description": p.description, "url": p.url}


def _candidate(r: view.CandidateRow) -> dict:
    return {"code": r.code, "value": r.value, "description": r.description, "label": view.candidate_label(r),
            "confidence": r.confidence, "rationale": r.rationale,
            "reasoning_text": view.reasoning_text(r.rationale, r.notes, r.value) if r.rationale else None,
            "citation_notes": [{"reference": n.reference, "kind": n.kind, "ruling_hs6": n.ruling_hs6} for n in r.notes],
            "history_only": r.history_only, "precedent": _precedent(r.precedent)}


def _cn8_row(r: view.CandidateRow) -> dict:
    return {"code": r.code, "value": r.value, "description": r.description, "confidence": r.confidence,
            "rationale": r.rationale, "history_only": r.history_only, "precedent": _precedent(r.precedent)}


def _measure(m: Any) -> dict:
    return {"sid": m.sid, "measure_type": m.measure_type, "measure_type_label": m.measure_type_label, "geo_area": m.geo_area,
            "geo_area_name": m.geo_area_name, "additional_code": m.additional_code, "duty": m.duty,
            "regulation_id": m.regulation_id, "regulation_ref": m.regulation_ref}


def taric_block(store: Any, line: Any, tv: Any, *, with_explanation: bool, picked: str | None) -> dict | None:
    """Block 4's tariff: the subdivisions of agent.line_taric_view with their measures as returned (feature 004
    FR-013), the links, the duty line of the written subdivision."""
    if tv is None:
        return None
    rows = view.subdivision_rows(tv)
    taric10 = store.decided_taric10(line)
    shown = taric10 or picked
    return {"snapshot_date": tv.snapshot_date.isoformat() if tv.snapshot_date else None, "origin": tv.origin,
            "rule": tv.rule.value if tv.rule is not None else None,
            "suggestion": {"code": tv.suggestion.code, "confidence": tv.suggestion.confidence} if tv.suggestion else None,
            "suggestion_error": tv.suggestion_error, "taric10": tv.taric10,
            "explain_b": list(view.explain_b(store, line, tv)) if with_explanation else None,
            "rows": [{"code": r.code, "value": r.value, "description": r.description, "duty": r.duty,
                      "anti_dumping": r.anti_dumping, "has_trade_defence": r.has_trade_defence, "suggested": r.suggested}
                     for r in rows],
            "measures": {sv.code: {g: [_measure(m) for m in sv.groups[g]] for g in GROUPS} for sv in tv.subdivisions},
            "requirements_text": {sv.code: view.requirements_text(sv) for sv in tv.subdivisions},
            "eu_taric_url": ({sv.code: eu_taric_url(sv.code, tv.origin, tv.snapshot_date) for sv in tv.subdivisions}
                             if tv.snapshot_date else {}),
            "ezt_url": EZT_ONLINE_URL, "ezt_code": f"{shown} {tv.origin}" if shown else None,
            "duty_line": view.duty_line(tv, taric10), "caption": view.tariff_caption(tv),
            "suggested_caption": view.SUGGESTED_CAPTION if any(r.suggested for r in rows) else None}


CHANGE_LEVELS = {"cn8": "CN-8", "taric10": "TARIC-10"}   # the detail's `level` → the page's "Change the code at" value


def line_detail(registry: Registry, session: Session, kb: Any, line: Any, *, hs6: str | None = None,
                level: str | None = None, picked: str | None = None) -> dict:
    """The open line's four blocks (contracts/api.md §6) and the two actions, for the clerk's pick when the request names
    one (feature 039, contracts/api-additions.md §1: the page's own mapping in ui/expand.render), else for the page's
    default pick. `hs6` is block 2's chosen code, `level` the open level of "Change the code at", `picked` the open
    form's pick; no code is checked here."""
    store = session.store
    n = line.line_no
    activity = jobs.activity(session.job, session.queue, n)
    status = view.line_status(store, line, activity)
    v = line.current
    pick = view.default_pick(store, line, status)
    decided_hs6 = store.decided_code(line)[0]
    code = hs6.strip() if hs6 is not None else pick.code
    plan = view.block4_plan(store, line, status, code, change_level=CHANGE_LEVELS.get(level))
    opened = view.preselect(store, line, status.kind, plan.form)[0] if plan.form else None
    chosen = picked.strip() if picked is not None else opened
    extracted = v.extracted
    top = {"contradiction_note": v.contradiction_note,
           "extracted": ({"material": extracted.material, "part_name": extracted.part_name, "use": extracted.use}
                         if extracted is not None and any((extracted.material, extracted.part_name, extracted.use)) else None)}
    block1 = {"original": line.versions[0].display_text, "stop_word_check": view.stop_word_result(line),
              "reason_is_stop_word": view.reason_is_stop_word(line), "wording_caption": view.wording_caption(line),
              "reason_line": view.reason_line(store, line) if status.colour == "red" else None,
              "question": view.question(store, line, "en"), "description": v.display_text}
    rows = view.hs6_rows(store, line)
    values = [r.value for r in rows]
    held = view.preselect(store, line, "a_change" if decided_hs6 else "a_hs6", "hs6")[1]
    block2 = {"candidates": [_candidate(r) for r in rows], "preselected": pick.code if pick.code in values else None,
              "held_code": held, "other_preselected": pick.code not in values, "estimate_caption": view.ESTIMATE}
    vote = v.hs6_vote
    block3 = {"votes": ([{"chosen": same, "code": c, "countries": countries}
                         for same, c, countries in view.vote_lines(vote, code)] if vote is not None else []),
              "captions": view.rulings_captions(line, code or None),
              "explanation": view.explain_a(store, line, "a_hs6")[1] if status.kind == "a_hs6" else None}
    tv = agent.line_taric_view(store, kb, n)
    default_plan = plan if hs6 is None and level is None else view.block4_plan(store, line, status, pick.code)
    default_forms = view.change_forms(store, line) if default_plan.show_decided else []
    offered = () if activity is not None else decisions.offered_levels(status.colour, status.kind, default_plan.form,
                                                                       default_forms)
    change_forms = view.change_forms(store, line) if plan.show_decided else []
    decided_cn8, decided_taric10 = store.decided_cn8(line), store.decided_taric10(line)
    block4: dict = {"origin": store.shipment.taric_origin,
                    "plan": {"form": plan.form, "show_cn8_lines": plan.show_cn8_lines, "show_follow": plan.show_follow,
                             "show_decided": plan.show_decided, "show_tariff": plan.show_tariff, "caption": plan.caption},
                    "cn8_lines": None, "follow": None, "explain_a": None, "cn8_rows": None, "preselected_cn8": None,
                    "taric": None, "preselected_taric10": None, "cn8_precedent": None, "decided_line": None,
                    "change_forms": change_forms, "change_note": None, "offered_levels": list(offered),
                    "note_8_digits": view.code_display(store, line).note if decided_cn8 else None}
    if plan.show_cn8_lines:
        block4["cn8_lines"] = [{"code": c, "label": label} for c, label in view.cn8_lines(store, line, code)]
        block4["follow"] = view.FOLLOW if plan.show_follow else None
    if plan.form == "cn8":
        if status.kind == "a_cn8":                  # a decided line shows the change note instead, as the page does
            block4["explain_a"] = list(view.explain_a(store, line, "a_cn8"))
        block4["cn8_rows"] = [_cn8_row(r) for r in view.cn8_rows(store, line)]
        block4["preselected_cn8"] = opened
    if plan.form == "taric10":
        block4["taric"] = taric_block(store, line, tv, with_explanation=True, picked=chosen)
        if block4["taric"] is not None and chosen:
            block4["taric"]["ezt_code"] = f"{chosen} {tv.origin}"       # the subdivision the open form shows
        block4["preselected_taric10"] = opened
        block4["cn8_precedent"] = _precedent(v.cn8.precedent) if v.cn8 is not None else None   # feature 039, §3
    if plan.show_decided:
        block4["decided_line"] = view.explain_a(store, line, "a_change")[0]
        block4["change_note"] = view.CHANGE_NOTE
        if "CN-8" in change_forms:
            block4["cn8_rows"] = [_cn8_row(r) for r in view.cn8_rows(store, line)]
            block4["preselected_cn8"] = decided_cn8
        if decided_cn8 and plan.form != "taric10":   # the tariff box; the TARIC-10 level's form shows its subdivision
            block4["taric"] = taric_block(store, line, tv, with_explanation=False, picked=decided_taric10)
            block4["preselected_taric10"] = decided_taric10 if "TARIC-10" in change_forms else None
    elif plan.show_tariff:
        block4["taric"] = taric_block(store, line, tv, with_explanation=False, picked=decided_taric10)
    if activity is not None:
        actions = {"accept_action": None, "accept_label": "Accept", "accept_reason": JOB_RUNNING, "ask_action": None,
                   "ask_reason": JOB_RUNNING}
    else:
        a = decisions.availability(status.colour, status.kind, status.accepted, status.lock_reason, code=code,
                                   decided_hs6=decided_hs6, form=plan.form, picked=chosen, decided_cn8=decided_cn8,
                                   decided_taric10=decided_taric10, has_taric_view=tv is not None, level=level,
                                   offered_levels=offered)
        actions = {"accept_action": a.accept_action, "accept_label": a.accept_label, "accept_reason": a.accept_reason,
                   "ask_action": a.ask_action, "ask_reason": a.ask_reason}
    return {"line_no": n, "version_no": v.version_no,
            "decided": {"hs6": decided_hs6, "cn8": decided_cn8, "taric10": decided_taric10},
            "status": line_row(session, line, status, code if hs6 is not None else None), "top": top, "block1": block1,
            "block2": block2, "block3": block3, "block4": block4, "actions": actions}


# --------------------------------------------------------------------------- the chat (feature 040, contracts/api-chat.md §2)
def _segments(segments: list) -> list[dict]:
    return [{"style": style, "text": text} for style, text in segments]


def chat_entry(parts: Any) -> dict:
    """One entry of the conversation on the wire: the parts ui.conversation.parts_of decided, as they are. A clerk's
    entry carries no hint (the API stores none); an agent's entry carries its plain steps, never the Markdown lines."""
    if parts.role == "user":
        return {"role": "user", "text": parts.text, "file": parts.file, "pasted": parts.raw}
    terms, sources, retrieval = parts.terms, parts.sources, parts.retrieval
    return {"role": "assistant", "kind": parts.kind, "latest": parts.latest, "label": parts.label, "steps": parts.step_items,
            "text": parts.text, "notes": parts.notes, "error": parts.error,
            "counts": None if parts.counts is None else [asdict(count) for count in parts.counts],
            "needs_you": None if parts.needs_you is None else asdict(parts.needs_you),
            "terms": None if terms is None else {"segments": _segments(terms.segments), "columns": list(terms.columns),
                                                 "rows": [[row[column] for column in terms.columns] for row in terms.rows]},
            "cards": None if parts.cards is None else asdict(parts.cards),
            "sources": None if sources is None else {"label": sources.label, "groups": [
                {"name": group.name, "items": [{"id": sid, "title": title} for sid, title in group.items], "more": group.more}
                for group in sources.groups]},
            "retrieval": None if retrieval is None else {"label": retrieval.label, "items": [
                {"name": item.name, "qualifier": item.qualifier, "text": item.text} for item in retrieval.items]}}


def chat_progress(registry: Registry, session: Session) -> dict | None:
    """What the end of the conversation shows while the session's slot is taken: the running job as the chat shows it
    (ui.conversation.progress_of), or a question that waits at the head of the queue for another session's turn; None
    for a job the chat does not show and for a check that waits, which shows on the shipment's screen."""
    progress = conversation.progress_of(session.job, session.store)
    if progress is not None:
        classified = None
        if progress.classified is not None:
            done, of, text = progress.classified
            classified = {"done": done, "of": of, "text": text}
        return {"job_id": session.ref_of(session.job), "state": "running", "label": progress.label, "steps": progress.step_items,
                "classified": classified}
    if session.job is None and session.queue and _entry_kind(session.queue[0]) == "question":
        ref = session.queue_refs[0]
        return {"job_id": ref, "state": "queued", "label": registry.job_label(session, ref), "steps": [], "classified": None}
    return None


def chat_view(registry: Registry, session: Session, kb: Any) -> dict:
    """The chat (contracts/api-chat.md §2): the welcome for the session's state, the quick action, the statement, the
    conversation with each entry's parts read from the store now, the progress, and whether a message can be sent."""
    store, entries = session.store, session.conversation
    compact = conversation.compact_welcome(store)
    latest = conversation.latest_assistant(entries)
    can_send = not session.slot_taken()
    return {"compact": compact,
            "welcome": {"segments": _segments([("", conversation.WELCOME_ASK)] if compact else conversation.WELCOME)},
            "quick_actions": [{"id": action.strip("_"), "label": label, "hint": hint, "button": button}
                              for label, hint, action, button in conversation.QUICK_ACTIONS],
            "statement": {"title": conversation.STATEMENT_TITLE, "segments": _segments(conversation.STATEMENT)},
            "entries": [chat_entry(conversation.parts_of(entry, store, kb, latest=i == latest)) for i, entry in enumerate(entries)],
            "progress": chat_progress(registry, session),
            "can_send": can_send, "reason": None if can_send else view.WAIT}
