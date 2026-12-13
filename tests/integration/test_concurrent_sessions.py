"""Two sessions' agent turns at the same time (issue #34, backlog item 36): every tool call of an agent turn acts on its
own session's line store, through the turn's own tool context. Offline: each turn is a job as the app starts it
(`ui.jobs.start`), each turn has its own scripted model, and the interleaving is forced: session A's agent calls its
tools only after session B's turn has set its own tool context. In that order a tool context shared by the process
sent session A's tool calls to session B's store. The cases: two file checks; two checks of typed lines in which each
model message carries several tool calls, which LangGraph runs as tasks of their own; and a shipper's reply applied in
one session while the other asks a question.

Traceability: 001/FR-003, 001/FR-036, 001/FR-039, 001/FR-040, 001/SC-009, 035/FR-001, and the half of 035/SC-012 that
needs no check slot (each check "ends with its lines in its own store")."""
import threading
from typing import Any

import pytest
from langchain_core.messages import AIMessage
from pydantic import Field

from agent.agent import apply_reply_line
from agent.llm import set_chat_model_factory
from agent.schemas import CreatedBy, FlagKind, LineStatus
from agent.store import LineStore
from rag.bti import BTIStore
from rag.loader import KnowledgeBase
from rag.retriever import BM25Index, HybridRetriever, InMemoryVectorSearch
from tests.fakes import ScriptedChatModel, ai_tool_call
from ui import jobs

pytestmark = pytest.mark.integration

WAIT_S = 20   # far longer than a turn on the fakes takes; every wait below is bounded by it


class HeldModel(ScriptedChatModel):
    """One turn's own scripted model. Its first call comes after `run_turn` has set the turn's tool context: it reports
    that the turn got there, then holds the turn until the test lets it go."""

    holding: Any = Field(default_factory=threading.Event)
    go: Any = Field(default_factory=threading.Event)

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        if self.cursor == 0:
            self.holding.set()
            assert self.go.wait(WAIT_S), "the test never let this turn go on"
        return super()._generate(messages, stop, run_manager, **kwargs)


@pytest.fixture
def kb(small_index, fake_embeddings, rules):
    bm25 = BM25Index([(c.id, c.text) for c in small_index.chunks])
    vectors = InMemoryVectorSearch([(c.id, c.text, c.metadata) for c in small_index.chunks], fake_embeddings)
    return KnowledgeBase(small_index, HybridRetriever(bm25=bm25, vectors=vectors, chunks=small_index), BTIStore([]), rules,
                         {"embedding_model": "fake", "built_at": "2026-10-14T00:00:00"}, fake_embeddings)


@pytest.fixture
def turn_models():
    """One held model per turn, handed out in the order the turns start: `run_turn` asks for its model once."""
    def install(*scripts: list) -> list[HeldModel]:
        models = [HeldModel(responses=script, seen=[]) for script in scripts]
        waiting = iter(models)
        set_chat_model_factory(lambda: next(waiting))
        return models

    yield install
    set_chat_model_factory(None)


def session(index: Any, reference: str, description: str) -> tuple[LineStore, str]:
    """A session as the upload tab leaves it when its check starts: its own store, holding an empty shipment and the
    uploaded file with one goods line."""
    store = LineStore(backend={}, index=index)
    store.new_shipment(reference=reference, threshold=85)
    file_ref = store.register_file(f'Description,Quantity\n"{description}",10\n'.encode(), f"{reference}.csv")
    return store, file_ref


def check_script(file_ref: str) -> list:
    """The agent's six tool calls for a file check, then its closing answer."""
    calls: list[tuple[str, dict]] = [
        ("parse_packing_list", {"file_ref": file_ref}), ("check_description", {"all_pending": True}),
        ("classify_hs6", {"all_pending": True}), ("lookup_precedent", {"all_pending": True}),
        ("classify_cn8", {}), ("lookup_taric", {})]
    return [ai_tool_call(name, args, f"c{i}") for i, (name, args) in enumerate(calls, 1)] + [AIMessage(content="All lines checked.")]


def checked_lines(store: LineStore) -> list[tuple[str, str | None]]:
    """What a store holds: each line's English text and its top HS-6 code."""
    return [(line.current.text_en, line.current.top_code) for line in store.lines]


def typed_session(index: Any, reference: str, *descriptions: str) -> LineStore:
    """A session's own store with the lines its clerk typed, none checked yet."""
    store = LineStore(backend={}, index=index)
    store.new_shipment(reference=reference, threshold=85)
    jobs.add_typed_lines(store, list(descriptions))
    return store


LINE_STEPS = ["check_description", "classify_hs6", "lookup_precedent", "classify_cn8", "lookup_taric"]   # of a check, in order


def per_line_script(line_nos: list[int]) -> list:
    """The agent's check of typed lines in five model messages, each with one tool call per line, then its closing
    answer. `create_agent` sends the tool calls of one message as tasks of their own, which LangGraph runs on pool
    threads, each in a copy of the turn's context variables."""
    return [AIMessage(content="", tool_calls=[{"name": tool, "args": {"line_nos": [n]}, "id": f"{tool}-{n}", "type": "tool_call"}
                                              for n in line_nos])
            for tool in LINE_STEPS] + [AIMessage(content="All lines checked.")]


def versions(store: LineStore) -> dict[int, list[dict]]:
    """Every line's kept versions, in full."""
    return {line.line_no: [version.model_dump() for version in line.versions] for line in store.lines}


def version_texts(store: LineStore) -> list[list[str]]:
    """Every line's kept versions, by their English text."""
    return [[version.text_en for version in line.versions] for line in store.lines]


def test_two_sessions_checks_at_the_same_time_each_act_on_their_own_store(fake_llm, kb, small_index, turn_models):
    store_a, file_a = session(small_index, "SHIP-A", "不锈钢保温杯 / Stainless steel vacuum flask, 500 ml")
    store_b, file_b = session(small_index, "SHIP-B", "铝合金自行车架 / Aluminium alloy bicycle frames")
    assert file_a == file_b == "f1"            # each store counts its own files, so the two references are the same text
    model_a, model_b = turn_models(check_script(file_a), check_script(file_b))

    job_a = jobs.start(jobs.check_job_for_file(store_a, file_a), store_a, kb)
    assert model_a.holding.wait(WAIT_S)        # session A's turn has set its tool context and waits for its model
    job_b = jobs.start(jobs.check_job_for_file(store_b, file_b), store_b, kb)
    assert model_b.holding.wait(WAIT_S)        # session B's turn has set its own, after session A's
    model_a.go.set()
    job_a.thread.join(WAIT_S)                  # session A's agent makes its six tool calls, and its turn ends
    b_after_a = (checked_lines(store_b), store_b.shipment.usage.calls)   # session B's agent has called no tool yet
    model_b.go.set()
    job_b.thread.join(WAIT_S)
    assert (job_a.done, job_a.error, job_b.done, job_b.error) == (True, None, True, None)

    # 035/FR-001: a session's store is its own; session A's tool calls left session B's store as it was
    assert b_after_a == ([], 0)
    # 001/FR-003, 035/SC-012: each uploaded file was read into its own session's shipment, and each check ended with
    # its lines there
    assert checked_lines(store_a) == [("Stainless steel vacuum flask, 500 ml", "9617.00")]
    assert checked_lines(store_b) == [("Aluminium alloy bicycle frames", "8714.91")]
    # 001/FR-040: each shipment counts the model calls of its own check: the judgement and the ranking for the flask;
    # those two and the CN-8 choice for the bicycle frames
    assert (store_a.shipment.usage.calls, store_b.shipment.usage.calls) == (2, 3)


def test_several_tool_calls_in_one_model_message_each_act_on_their_own_sessions_store(fake_llm, kb, small_index, turn_models):
    store_a = typed_session(small_index, "SHIP-A", "不锈钢保温杯 / Stainless steel vacuum flask, 500 ml",
                            "铝合金自行车架 / Aluminium alloy bicycle frames")
    store_b = typed_session(small_index, "SHIP-B", "塑料玩具车 / Plastic toy cars", "无线蓝牙耳机 / Wireless Bluetooth earphones")
    model_a, model_b = turn_models(per_line_script([1, 2]), per_line_script([1, 2]))

    job_a = jobs.start(jobs.check_job_for_lines([1, 2]), store_a, kb)
    assert model_a.holding.wait(WAIT_S)        # session A's turn has set its tool context and waits for its model
    job_b = jobs.start(jobs.check_job_for_lines([1, 2]), store_b, kb)
    assert model_b.holding.wait(WAIT_S)        # session B's turn has set its own, after session A's
    model_a.go.set()
    job_a.thread.join(WAIT_S)                  # session A's agent makes its ten tool calls, two a message, and its turn ends
    b_after_a = (checked_lines(store_b), store_b.shipment.usage.calls)   # session B's agent has called no tool yet
    model_b.go.set()
    job_b.thread.join(WAIT_S)
    assert (job_a.done, job_a.error, job_b.done, job_b.error) == (True, None, True, None)

    # 035/FR-001: session A's ten tool calls left session B's store as it was, its two lines unchecked and no model
    # call counted
    assert b_after_a == ([("Plastic toy cars", None), ("Wireless Bluetooth earphones", None)], 0)
    # each of the ten calls had its own run's tool context: none failed, and the completeness guard had no step to run
    steps_a = [(step.tool, step.run_by, step.ok) for step in job_a.result.check_run.steps]
    assert steps_a == [(tool, "agent", True) for tool in LINE_STEPS for _ in (1, 2)]
    # 035/SC-012: each check ended with its lines in its own store
    assert checked_lines(store_a) == [("Stainless steel vacuum flask, 500 ml", "9617.00"), ("Aluminium alloy bicycle frames", "8714.91")]
    assert checked_lines(store_b) == [("Plastic toy cars", "9503.00"), ("Wireless Bluetooth earphones", "8518.30")]


def test_a_shipper_reply_changes_exactly_its_line_in_its_own_session(fake_llm, kb, small_index, turn_models):
    reply = "line 1 is steel bobbin cases for industrial sewing machines"
    store_a = typed_session(small_index, "SHIP-A", "配件 / Parts", "不锈钢保温杯 / Stainless steel vacuum flask, 500 ml")
    reply_a = store_a.register_reply(reply)
    store_b = typed_session(small_index, "SHIP-B", "铝合金自行车架 / Aluminium alloy bicycle frames", "礼品 / Gift")
    reply_b = store_b.register_reply("塑料杯")
    apply_reply_line(store_b, kb, 2, reply_b)  # session B's own earlier reply, applied to its line 2; its store keeps the text
    assert reply_a == reply_b == "r1"          # each store counts its own replies, so the two references are the same text
    a_before, b_before = versions(store_a), versions(store_b)
    model_a, model_b = turn_models(
        [ai_tool_call("apply_shipper_reply", {"reply_ref": reply_a, "line_no": 1}, "c1"), AIMessage(content="Applied.")],
        [AIMessage(content="Line 1 waits for its check.")])

    job_a = jobs.start(jobs.Job(kind="reply", message=f"Apply reply {reply_a} to line 1", is_check=False, reply_ref=reply_a,
                                new_line_nos=[1]), store_a, kb)
    assert model_a.holding.wait(WAIT_S)        # session A's reply turn has set its tool context and waits for its model
    job_b = jobs.start(jobs.Job(kind="question", message="Which lines need action?", is_check=False), store_b, kb)
    assert model_b.holding.wait(WAIT_S)        # session B's question turn has set its own, after session A's
    model_a.go.set()
    job_a.thread.join(WAIT_S)                  # session A's agent calls apply_shipper_reply, and its turn ends
    model_b.go.set()
    job_b.thread.join(WAIT_S)                  # session B's agent answers; it calls no tool
    assert (job_a.done, job_a.error, job_b.done, job_b.error) == (True, None, True, None)

    # 001/SC-009, 001/FR-039: the reply changed no line of session B, whose store holds a reply of the same reference:
    # no line there has a new version, and every version it kept is identical before and after
    assert version_texts(store_b) == [["Aluminium alloy bicycle frames"], ["Gift", "plastic cups for drinking"]]
    assert versions(store_b) == b_before
    # 001/FR-036: in its own session the reply made a new version of the line it names, with the material, part name
    # and use read from the reply, and check, suggestion and precedent ran again for that line
    new = store_a.get_line(1).current
    assert (new.version_no, new.created_by, new.reply_text) == (2, CreatedBy.shipper_reply, reply)
    assert (new.extracted.material, new.extracted.part_name, new.extracted.use) == ("steel", "bobbin cases", "industrial sewing machines")
    assert (new.status, new.flag.kind, new.top_code, new.precedents_checked) == (LineStatus.checked, FlagKind.ok, "8452.90", True)
    # 001/FR-039: that line keeps its first version beside the new one; 001/SC-009: the other line's current version is
    # identical before and after
    assert version_texts(store_a) == [["Parts", "steel bobbin cases for industrial sewing machines"],
                                      ["Stainless steel vacuum flask, 500 ml"]]
    a_after = versions(store_a)
    assert (a_after[1][0], a_after[2]) == (a_before[1][0], a_before[2])
