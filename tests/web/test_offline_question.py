"""The offline API's scripted agent answers a question of the chat (feature 040, tasks T019; spec FR-017; research
R-11): a turn whose request names no file reference and no pending line is a question, and gets one fixed answer with
no tool call; a file turn keeps the sample's six steps and a turn with pending lines the five steps after parsing. The
turns are real ones (`agent.run_turn`), so the request is the one the agent's own builder writes. The tests of the
offline API as a process, tests/web/test_offline_api.py, pass unchanged."""
from __future__ import annotations

import pytest
from langchain_core.messages import HumanMessage

from agent.agent import run_turn
from agent.schemas import CreatedBy, ParsedLine
from tests.ui import harness as h
from tests.web import offline_api

pytestmark = pytest.mark.integration

FEATURE = "040"


@pytest.fixture(scope="module")
def kb():
    return h.make_kb("sample")


@pytest.fixture
def turn_model():
    """The offline API's scripted agent, one model for the turn, on the harness's recorded client."""
    from agent import llm

    with h.ModelGuard():
        model = offline_api._turn_model_class()(responses=[], seen=[])
        llm.set_chat_model_factory(lambda: model)
        yield model


def test_a_question_gets_the_one_scripted_answer_and_calls_no_tool(kb, turn_model):
    store = h.sample_store(kb)
    before = [line.model_dump() for line in store.shipment.lines]
    result = run_turn("Why is line 2 in review?", store, kb, selected_line_no=2, is_check=False,
                      history=[("user", "Why is line 2 in review?")])
    assert result.text == offline_api.QUESTION_ANSWER == "This is the offline API's scripted answer; no model was called."
    assert result.tool_calls == 0 and len(turn_model.seen) == 1
    assert [line.model_dump() for line in store.shipment.lines] == before


def test_a_question_with_no_shipment_gets_the_same_answer(kb, turn_model):
    from agent.store import LineStore

    store = LineStore(backend={}, index=h.small_index())
    result = run_turn("Which terms does customs reject?", store, kb, is_check=False)
    assert (result.text, result.tool_calls) == (offline_api.QUESTION_ANSWER, 0)


def test_a_turn_with_pending_lines_keeps_the_five_steps_after_parsing(kb, turn_model):
    store = h.sample_store(kb)
    added = store.add_lines([ParsedLine(text_zh="", text_en="Ceramic coffee mugs", source_ref="typed line 13")], CreatedBy.paste)
    result = run_turn("Check line 13", store, kb, is_check=True)
    assert (result.text, result.tool_calls) == ("All lines checked.", 5)
    assert store.get_line(added[0].line_no).current.status.value == "checked"


def test_a_file_turn_keeps_the_samples_six_steps(kb, turn_model):
    from agent.store import LineStore

    store = LineStore(backend={}, index=h.small_index())
    store.new_shipment(reference=h.SAMPLE_REFERENCE, threshold=85)
    ref = store.register_file(h.SAMPLE_XLSX.read_bytes(), h.SAMPLE_XLSX.name)
    result = run_turn("Check the packing list.", store, kb, file_ref=ref)
    assert (result.text, result.tool_calls, len(store.lines)) == ("All 12 lines checked.", 6, 12)


def test_the_script_is_chosen_by_the_request_and_no_message_keeps_the_five_steps():
    question = [HumanMessage(content="CONTEXT: no shipment loaded yet.\n\nCLERK REQUEST: Check why line 2 is in review")]
    assert [m.content for m in offline_api.turn_script(question)] == [offline_api.QUESTION_ANSWER]
    assert not offline_api.turn_script(question)[0].tool_calls
    pending = [HumanMessage(content="CONTEXT …\n\nCLERK REQUEST: Check line 13\nPENDING LINES: [13]")]
    assert [m.tool_calls[0]["name"] for m in offline_api.turn_script(pending)[:-1]] == [name for name, _ in h.SAMPLE_SCRIPT[1:]]
    filed = [HumanMessage(content="CLERK REQUEST: Check the packing list.\nFILE REFERENCE: f7 (pass it to parse_packing_list)")]
    assert offline_api.turn_script(filed)[0].tool_calls[0]["args"] == {"file_ref": "f7"}
    # with no message there is no request to read: the five steps, as feature 039's fixture generator asks for them
    assert len(offline_api.turn_script([])) == 6 and offline_api.turn_script([])[-1].content == "All lines checked."
