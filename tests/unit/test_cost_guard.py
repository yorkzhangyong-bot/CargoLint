"""The live smoke's cost guard, offline with fakes (feature 035, 035/FR-035, 035/SC-011; research R-13): both model
paths stop at the cap, the total is shared, a refusal fails one line without stopping the others, and the overshoot is
at most one call's cost."""
from __future__ import annotations

import pytest
from langchain_core.messages import AIMessage, HumanMessage

from agent.config import get_settings
from agent.llm import StructuredCaller, compute_cost, load_prices
from agent.schemas import JudgementOut
from tests.cost_guard import CostCapReached, CostGuard
from tests.fakes import FakeRawClient, ScriptedChatModel
from tests.ui import harness as h

pytestmark = pytest.mark.unit

MODEL = "google/gemini-3.8-flash"


@pytest.fixture
def prices():
    return load_prices()


def per_call(prices) -> float:
    """What FakeRawClient's fixed 120 input and 30 output tokens cost on the price table."""
    return compute_cost(MODEL, 120, 30, prices, 0.92)[0]


def caller(guard, fake) -> StructuredCaller:
    return StructuredCaller(raw=guard.structured_client(fake), model_name=MODEL, prices=None, usd_eur=0.92)


def test_the_structured_path_stops_at_the_cap(prices):
    guard = CostGuard(2 * per_call(prices), prices, 0.92, MODEL)
    fake = FakeRawClient()
    structured = caller(guard, fake)
    for _ in range(2):
        assert structured.call(JudgementOut, "judge", '<data line="1">x</data>').vague is True
    assert guard.calls == 2 and guard.total_usd == pytest.approx(2 * per_call(prices)) and not guard.stopped
    with pytest.raises(CostCapReached, match=r"cost cap reached: \$0\.\d+ of \$0\.\d+ after 2 calls"):
        structured.call(JudgementOut, "judge", '<data line="1">y</data>')
    assert guard.stopped and len(fake.calls) == 2                                    # the third call never reached the client
    assert guard.total_usd <= guard.cap_usd + per_call(prices)                        # the overshoot is at most one call


def test_the_chat_path_stops_at_the_cap_and_the_total_is_shared(prices):
    guard = CostGuard(2 * per_call(prices), prices, 0.92, MODEL)
    answer = AIMessage(content="ok", usage_metadata={"input_tokens": 120, "output_tokens": 30, "total_tokens": 150})
    model = guard.chat_model(ScriptedChatModel(responses=[answer, answer, answer], seen=[]))
    assert model.invoke([HumanMessage(content="first")]).content == "ok"
    assert guard.calls == 1 and guard.total_usd == pytest.approx(per_call(prices))
    structured = caller(guard, FakeRawClient())                                        # the other path adds to the same total
    structured.call(JudgementOut, "judge", '<data line="1">x</data>')
    assert guard.calls == 2
    with pytest.raises(CostCapReached):
        model.invoke([HumanMessage(content="second")])                                 # raise_error: not swallowed
    assert guard.stopped and len(model.seen) == 1
    with pytest.raises(CostCapReached):
        structured.call(JudgementOut, "judge", '<data line="1">z</data>')


def test_a_refusal_fails_one_line_without_stopping_the_others(prices, monkeypatch):
    from tools.check_description import check_descriptions
    from tools.common import LineText

    guard = CostGuard(1 * per_call(prices), prices, 0.92, MODEL)
    fake = h.fake_client()
    structured = caller(guard, fake)
    kb = h.make_kb()
    lines = [LineText(line_no=i, text_en=t) for i, t in enumerate(("LED desk lamp, USB powered", "Wooden chopsticks", "Ceramic coffee mugs"), 1)]
    results = check_descriptions(lines, kb.rules, structured, workers=1)
    assert [r.status.value for r in results] == ["checked", "failed", "failed"]
    assert all("cost cap reached" in (r.error_reason or "") for r in results[1:])
    assert guard.calls == 1 and guard.refused == 2 and len(fake.calls) == 1


def test_the_guard_wraps_the_real_factories_shape(prices):
    """The live smoke installs the guard through agent.llm's two factories; the structured path exposes the usage the
    StructuredCaller records."""
    settings = get_settings()
    guard = CostGuard(0.03, prices, settings.usd_eur, MODEL)
    client = guard.structured_client(FakeRawClient())
    client.raw_structured(JudgementOut, "judge", '<data line="1">x</data>')
    assert client.last_usage == {"input_tokens": 120, "output_tokens": 30, "total_tokens": 150}
    assert guard.cap_usd == 0.03 and guard.total_usd == pytest.approx(per_call(prices))
