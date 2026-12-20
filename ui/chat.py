"""Admin › Ask the agent (feature 005): today's chat, unchanged in behaviour. Welcome with the terms quick action and
the "What I can and cannot do" statement, message history, live progress for a running chat turn, structured check
summaries, line cards, grouped sources and retrieval steps, chat input. Checks start on the main page."""
from __future__ import annotations

import re

import pandas as pd
import streamlit as st

from agent.chat import ADD_LINES_RE, classify_message, history_of  # noqa: F401 - feature 040: moved; the page's names
from agent.config import MAX_PASTED_LINES
from agent.schemas import CreatedBy, ParsedLine
from tools.apply_shipper_reply import looks_like_shipper_reply
from ui import conversation, jobs, runner
from ui.conversation import QUICK_ACTIONS  # feature 040: moved; the page's name
from ui.view import md_escape

NOT_APPLIED_HINT = ("Answered, not applied: to update a line with this text start with “line N is …”; to add it as a new line "
                    "start with “add:”.")


# --------------------------------------------------------------------------- message classification
def _not_applied_hint(text: str, store) -> str | None:
    """Caption under a message that mentions a line or states something about goods but was answered, not applied."""
    has_lines = store.has_shipment() and bool(store.lines)
    intent = looks_like_shipper_reply(text.strip(), has_lines=has_lines)
    if not has_lines or intent.is_reply or intent.reason in ("question", "command") or not (intent.line_no or intent.cues):
        return None
    return NOT_APPLIED_HINT


# --------------------------------------------------------------------------- starting turns (background)
def _ensure_shipment(store) -> None:
    if not store.has_shipment():
        from ui import upload

        upload.open_shipment(store)   # feature 005: one way to open a shipment, with the Admin values and the origin


def _start(message: str, store, kb, *, file_ref=None, reply_ref=None, is_check=None, new_line_nos=None, label_prefix=None, note=None,
           kind: str = "question") -> None:
    history = history_of(st.session_state["chat"])
    job = jobs.Job(kind=kind, message=message, is_check=bool(is_check), file_ref=file_ref, reply_ref=reply_ref, new_line_nos=new_line_nos,
                   label_prefix=label_prefix, selected_line_no=st.session_state.get("selected_line_no"), history=history, note=note)
    st.session_state["job"] = jobs.start(job, store, kb)
    return None


def handle_message(text: str, store, kb) -> None:
    kind, payload = classify_message(text, store)
    chat = st.session_state["chat"]
    if kind == "lines":
        lines = payload
        if len(lines) > MAX_PASTED_LINES:
            chat.append({"role": "user", "content": conversation.PASTED["lines"], "raw": text})
            chat.append({"role": "assistant", "content": f"That is {len(lines)} lines; I can take up to {MAX_PASTED_LINES} pasted lines per "
                                                        "message. Please upload the list as a file instead."})
            return
        _ensure_shipment(store)
        parsed = [ParsedLine(text_zh=_zh(l), text_en=_en(l), qty=_qty(l), source_ref=f"pasted line {i + 1}") for i, l in enumerate(lines)]
        added = store.add_lines(parsed, CreatedBy.paste)
        nos = [l.line_no for l in added]
        chat.append({"role": "user", "content": f"[{len(nos)} description{'s' if len(nos) != 1 else ''} added as line{'s' if len(nos) != 1 else ''} "
                                                f"{nos[0]}{'–' + str(nos[-1]) if len(nos) > 1 else ''}]", "raw": text})
        req = f"Check lines {nos[0]}–{nos[-1]}" if len(nos) > 1 else f"Check line {nos[0]}"
        _start(req, store, kb, is_check=True, new_line_nos=nos, kind="check")
    elif kind == "reply":
        from ui import replies

        replies.handle(payload[0], payload[1], store, kb, chat, _start)
    else:
        chat.append(conversation.question_entry(text, hint=_not_applied_hint(text, store)))
        st.session_state["job"] = jobs.start(conversation.question_job(text, chat, st.session_state.get("selected_line_no")), store, kb)


def _split(line: str) -> list[str]:
    from tools.parsers import split_mixed

    zh, en = split_mixed(line)
    return [zh, en] if zh and en else [zh or en or line]   # one language: the split text, its quantity taken out


def _qty(line: str) -> str | None:
    from tools.parsers import split_mixed

    return split_mixed(line).qty


def _zh(line: str) -> str:
    parts = _split(line)
    return parts[0].strip() if re.search(r"[一-鿿]", parts[0]) else ""


def _en(line: str) -> str:
    parts = _split(line)
    if len(parts) > 1:
        return parts[1].strip()
    return "" if re.search(r"[一-鿿]", parts[0]) else parts[0].strip()


# --------------------------------------------------------------------------- rendering
def _welcome(store, kb, compact: bool) -> None:
    busy = st.session_state.get("job") is not None
    with st.chat_message("assistant"):
        if compact:
            st.caption(conversation.WELCOME_LINES)
        else:
            st.markdown(conversation.as_markdown(conversation.WELCOME))
        for label, hint, action, button in QUICK_ACTIONS:
            with st.container(border=True):
                c1, c2 = st.columns([4, 1.3], vertical_alignment="center")
                c1.markdown(f"**{label}**  \n:gray[{hint}]")
                if c2.button(button, key=f"qa_{action}", width="stretch", disabled=busy):
                    st.session_state["quick_action"] = action
        with st.expander(conversation.STATEMENT_TITLE):
            st.markdown(conversation.as_markdown(conversation.STATEMENT))


def _badge(badge) -> str:
    """Streamlit's badge markup for a status: its word in its colour; nothing for a status with no badge."""
    return f":{badge.colour}-badge[{badge.word}]" if badge is not None else ""


def _render_counts(counts: list) -> None:
    for column, count in zip(st.columns(5), counts):
        column.metric(count.label, count.value, help=count.help)


def _needs_action_list(need) -> None:
    if need.none:
        st.caption(need.none)
        return
    st.markdown(f"**{need.title}**")
    for item in need.items:
        st.markdown(f"- **{item.line_no}** {item.text} {_badge(item.flag)}{item.ask}")
    if need.more:
        st.caption(need.more)


def _render_line_cards(cards) -> None:
    for card in cards.items:
        with st.container(border=True):
            st.markdown(f"**Line {card.line_no}** · {card.text}  {_badge(card.flag)} {_badge(card.route)}")
            if card.flag_note:
                st.caption(card.flag_note)
            if card.failed_note:
                st.caption(card.failed_note)
            for c in card.candidates:
                st.progress(c.confidence / 100, text=f"`{c.code}` {c.label} · {c.confidence}%" + "".join(f" · {extra}" for extra in c.extras))
            if card.no_candidate:
                st.caption(card.no_candidate)
            st.caption(card.route_note)
    st.caption(cards.estimate)


def _render_sources(sources) -> None:
    with st.expander(sources.label):
        for group in sources.groups:
            st.markdown(f"**{group.name}**")
            for sid, title in group.items:
                st.markdown(f"- `{sid}` — {title}")
            if group.more:
                st.caption(group.more)


def _render_trace(retrieval) -> None:
    with st.expander(retrieval.label):
        st.markdown("\n".join(f"- **{item.name}**{' ' + item.qualifier if item.qualifier else ''}: "
                              f"{item.text.removesuffix(item.wording)}{md_escape(item.wording)}" for item in retrieval.items))


def terms_table(kb) -> pd.DataFrame:
    return pd.DataFrame(conversation.terms_rows(kb))


def _render_message(msg: dict, store, kb, latest: bool) -> None:
    parts = conversation.parts_of(msg, store, kb, latest)
    with st.chat_message(msg["role"]):
        if parts.role == "user":
            st.markdown(parts.text)
            if parts.file:
                st.caption(f":material/attach_file: {parts.file}")
            if parts.raw:
                st.caption(parts.raw)
            if parts.hint:
                st.caption(f":material/info: {parts.hint}")
            return
        if parts.label is not None:
            with st.status(parts.label, state="complete", expanded=False):
                for s in parts.steps:
                    st.markdown(s)
        if parts.counts:
            _render_counts(parts.counts)
            if parts.needs_you:
                _needs_action_list(parts.needs_you)
        if parts.terms:
            st.markdown(msg["content"])
            st.dataframe(terms_table(kb), hide_index=True, width="stretch", height=300)
            return
        if parts.error is not None:
            st.error(parts.error, icon="⚠️")
        elif parts.notes:
            with st.expander(conversation.NOTES):  # the cards and counts below are the structured summary
                st.markdown(parts.notes)
        elif parts.text:
            st.markdown(parts.text)
        if parts.cards:
            if parts.cards.folded:
                with st.expander(parts.cards.label):
                    _render_line_cards(parts.cards)
            else:
                _render_line_cards(parts.cards)
        if parts.sources:
            _render_sources(parts.sources)
        if parts.retrieval:
            _render_trace(parts.retrieval)


def _live_turn(store) -> None:
    @st.fragment(run_every=0.7)
    def _poll() -> None:
        job = st.session_state.get("job")
        if job is None:
            return
        if job.done:
            st.rerun()  # finished: render() hands the job to runner.finish
            return
        progress = conversation.progress_of(job, store)
        if progress is None:   # the shipment page shows their progress, not the chat
            return
        with st.chat_message("assistant"):
            # not a `with` block: leaving a status context would flip it to "complete" while the job still runs
            status = st.status(progress.label, expanded=True, state="running")
            for line in progress.steps:
                status.markdown(line)
            if progress.classified:
                done, n, text = progress.classified
                status.progress(done / n, text=text)

    _poll()


def _turns(messages: list[dict]) -> list[list[dict]]:
    """Group the history into turns: a clerk message starts a turn, the replies that follow belong to it."""
    turns: list[list[dict]] = []
    for m in messages:
        if m["role"] == "user" or not turns:
            turns.append([m])
        else:
            turns[-1].append(m)
    return turns


def render(store, kb) -> None:
    job = st.session_state.get("job")
    if job is not None and job.done:
        runner.finish(store, kb)   # feature 005: one runner finishes jobs for both pages

    has_lines = conversation.compact_welcome(store)
    _welcome(store, kb, compact=has_lines)
    placeholder = "Ask about any line, or paste the shipper's reply…" if has_lines else "Paste descriptions (one per line) or ask a question…"
    prompt = st.chat_input(placeholder, disabled=job is not None)   # under the welcome, above the history

    messages = st.session_state["chat"]
    last_assistant = conversation.latest_assistant(messages)
    latest_msg = messages[last_assistant] if last_assistant >= 0 else None
    running = job is not None and not job.done
    turns = _turns(messages)
    if running and not turns:
        _live_turn(store)
    for t_idx, turn in enumerate(reversed(turns)):   # newest turn first, chronological inside a turn
        for msg in turn:
            _render_message(msg, store, kb, latest=(msg is latest_msg))
        if t_idx == 0 and running:
            _live_turn(store)   # the running turn's progress sits right under the chat box

    action = st.session_state.pop("quick_action", None)
    if action == "__terms__":
        st.session_state["chat"].extend(conversation.terms_entries(kb))
        st.rerun()
    elif action:
        handle_message(action, store, kb)
        st.rerun()

    if prompt:
        handle_message(prompt, store, kb)
        st.rerun()
