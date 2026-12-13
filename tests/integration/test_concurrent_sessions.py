"""Two sessions' checks at the same time (issue #34, backlog item 36): every tool call of an agent turn acts on its own
session's line store, through the turn's own tool context. Offline: each check is the job both front ends start
(`ui.jobs.start`), each turn has its own scripted model, and the interleaving is forced: session A's agent calls its
tools only after session B's turn has set its own tool context. In that order a tool context shared by the process
sent session A's tool calls to session B's store.

Traceability: 001/FR-003, 001/FR-040, 035/FR-001, and the half of 035/SC-012 that needs no check slot (each check
"ends with its lines in its own store")."""
import threading
from typing import Any

import pytest
from langchain_core.messages import AIMessage
from pydantic import Field

from agent.llm import set_chat_model_factory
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
