"""The Admin page (feature 005, contracts/ui.md §8), for the operator and the course evaluators: the rules, the data,
the cost, the quality and the agent chat, behind a section switch at the top (feature 012, D17). The clerk's work
happens on the main page."""
from __future__ import annotations

from typing import Any

import streamlit as st

from agent.config import THRESHOLD_MAX, THRESHOLD_MIN, get_settings
from ui import chat, runner, view
from ui.view import HISTORY, RESULTS  # noqa: F401 - feature 035: the page's own names, bound from the view's

SECTIONS = ["Rules", "Data", "Cost", "Quality", "Ask the agent"]


def _money(eur: float) -> str:
    return f"€{eur:.3f}" if 0 < eur < 0.01 else f"€{eur:.2f}"


# --------------------------------------------------------------------------- Rules
def _threshold_changed(store: Any) -> None:
    if store.has_shipment():
        store.set_threshold(st.session_state["threshold"])


def _hybrid_changed(store: Any) -> None:
    if store.has_shipment():
        store.set_hybrid(st.session_state["hybrid"])


def _rules(store: Any) -> None:
    """Both values survive a page switch, and every new shipment starts with them (upload.open_shipment). Missing
    values are set before the widgets render: the slider would otherwise start at 60."""
    threshold, hybrid, _ = view.current_rules(store)
    st.session_state.setdefault("threshold", threshold)
    st.session_state.setdefault("hybrid", hybrid)
    st.slider("Auto-accept threshold, when no ruling can vote", THRESHOLD_MIN, THRESHOLD_MAX, key="threshold",
              format="%d %%", persist_state="session", on_change=_threshold_changed, args=(store,))
    st.caption("Re-routes every unconfirmed line, no model call; clerk-confirmed lines are never touched. An HS-6 is "
               "auto-accepted and a CN-8 written when the nearest EBTI rulings agree with the model; at both layers the "
               "threshold applies only when no eligible ruling exists.")
    st.toggle("Hybrid search (BM25 and vectors)", key="hybrid", persist_state="session", on_change=_hybrid_changed,
              args=(store,))


# --------------------------------------------------------------------------- Data, Cost, Quality
def _data(kb: Any) -> None:
    st.markdown(view.rulings_statement(kb))
    st.markdown(view.taric_statement(kb))
    releases = view.release_statement(kb)          # feature 013: only when the app fetched a release
    if releases:
        st.markdown(releases)
    st.markdown(f"Model: {get_settings().chat_model} via OpenRouter")
    st.markdown(view.kb_statement(kb))
    st.button("Refresh (later)", key="refresh_data", disabled=True, help="A later feature refreshes the data from here")


def _cost(store: Any) -> None:
    cost = view.cost_view(store, st.session_state.get("session_usage"))
    st.markdown("**This shipment**")
    c = st.columns(4)
    c[0].metric("Tokens", f"{cost.usage.total_tokens:,}")
    c[1].metric("Cost", _money(cost.usage.cost_eur))
    c[2].metric("Lines", f"{cost.lines}")
    c[3].metric("Check time", f"{cost.seconds:.0f} s")
    st.markdown("**This session**")
    d = st.columns(4)
    d[0].metric("Tokens", f"{cost.session.total_tokens:,}")
    d[1].metric("Cost", _money(cost.session.cost_eur))


def _quality(store: Any) -> None:
    history, results = view.quality_files(HISTORY, RESULTS)
    rows = view.quality_rows(history, results)
    if rows:
        st.table(rows, hide_index=True)
        for caption in view.quality_captions(history):
            st.caption(view.md_escape(caption))
    else:
        st.markdown(view.NO_EVALUATION)
    if store.has_shipment():
        st.download_button("Export audit trail", view.audit_csv(store), key="export_audit", mime="text/csv",
                           file_name=view.audit_filename(store), on_click="ignore")
    st.caption(view.QUALITY_HISTORY)


# --------------------------------------------------------------------------- the page
def render(store: Any, kb: Any, main_page: Any = None) -> None:
    job = runner.current_job()
    if job is not None and job.done:
        runner.finish(store, kb)   # reruns the app; the queue moves on from either page
    head = st.columns([5, 2], vertical_alignment="center")
    head[0].markdown("### CargoLint · Admin")
    if main_page is not None:
        head[1].page_link(main_page, label="← Back to shipment")
    st.caption("For the operator and course evaluators. The clerk's work happens on the shipment page.")
    st.caption(f"Model: {get_settings().chat_model} via OpenRouter")   # here only, not on the main page
    section = st.segmented_control("Section", SECTIONS, key="admin_section", default="Rules", required=True,
                                   persist_state="session", label_visibility="collapsed")
    if section == "Rules":
        _rules(store)
    elif section == "Data":
        _data(kb)
    elif section == "Cost":
        _cost(store)
    elif section == "Quality":
        _quality(store)
    else:
        st.session_state.setdefault("chat", [])
        chat.render(store, kb)
