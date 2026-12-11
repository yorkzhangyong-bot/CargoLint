"""The cost guard of the live smoke (feature 035, research R-13; spec FR-035, SC-011): a hard cap enforced by code on
both paths a check spends through. Installed through `agent.llm.set_client_factory` it wraps the structured client the
tools call, adding each call's cost from its reported usage and the price table and refusing the next call once the
shared total reaches the cap; installed through `agent.llm.set_chat_model_factory` it attaches a LangChain callback
handler to the agent's chat model, which adds each call's cost from its usage metadata and refuses the next call the
same way. A refusal raises CostCapReached, which fails the line through the tools' per-line isolation or stops the
agent loop, so nothing more is spent beyond the one call in flight. Test code: the product reads no cap."""
from __future__ import annotations

import threading
from typing import Any

from langchain_core.callbacks import BaseCallbackHandler

from agent.llm import PriceTable, compute_cost


class CostCapReached(RuntimeError):
    """The shared spend reached the cap: the call that would have followed was refused."""


class CostGuard:
    def __init__(self, cap_usd: float, prices: PriceTable, usd_eur: float, model: str) -> None:
        self.cap_usd = cap_usd
        self.prices = prices
        self.usd_eur = usd_eur
        self.model = model
        self.total_usd = 0.0
        self.calls = 0
        self.refused = 0
        self._lock = threading.Lock()

    # ------------------------------------------------------------------ the shared total
    def add(self, prompt_tokens: int, completion_tokens: int) -> None:
        usd, _ = compute_cost(self.model, prompt_tokens, completion_tokens, self.prices, self.usd_eur)
        with self._lock:
            self.total_usd += usd
            self.calls += 1

    def check(self) -> None:
        """Before a call: refuse it once the total is at or over the cap."""
        with self._lock:
            if self.total_usd >= self.cap_usd:
                self.refused += 1
                raise CostCapReached(f"cost cap reached: ${self.total_usd:.4f} of ${self.cap_usd:.2f} after {self.calls} calls")

    @property
    def stopped(self) -> bool:
        return self.refused > 0

    # ------------------------------------------------------------------ the two paths
    def structured_client(self, real: Any) -> "GuardedRawClient":
        return GuardedRawClient(real, self)

    def chat_model(self, real: Any) -> Any:
        """The real chat model with the guard's handler attached, so that `bind_tools` keeps it."""
        real.callbacks = [CostGuardHandler(self)]
        return real


class GuardedRawClient:
    """The raw structured backend behind `agent.llm.StructuredCaller`, guarded."""

    def __init__(self, real: Any, guard: CostGuard) -> None:
        self.real = real
        self.guard = guard

    @property
    def last_usage(self) -> dict:
        return getattr(self.real, "last_usage", {}) or {}

    def raw_structured(self, schema: Any, system: str, user: str) -> Any:
        self.guard.check()
        out = self.real.raw_structured(schema, system, user)
        usage = self.last_usage
        self.guard.add(int(usage.get("input_tokens") or usage.get("prompt_tokens") or 0),
                       int(usage.get("output_tokens") or usage.get("completion_tokens") or 0))
        return out


class CostGuardHandler(BaseCallbackHandler):
    """The chat path: LangChain's callback manager swallows a handler's exception unless `raise_error` is set."""

    raise_error = True

    def __init__(self, guard: CostGuard) -> None:
        super().__init__()
        self.guard = guard

    def on_chat_model_start(self, serialized: Any, messages: Any, **kwargs: Any) -> None:
        self.guard.check()

    def on_llm_start(self, serialized: Any, prompts: Any, **kwargs: Any) -> None:
        self.guard.check()

    def on_llm_end(self, response: Any, **kwargs: Any) -> None:
        prompt = completion = 0
        for generations in getattr(response, "generations", []) or []:
            for generation in generations:
                meta = getattr(getattr(generation, "message", None), "usage_metadata", None) or {}
                prompt += int(meta.get("input_tokens") or 0)
                completion += int(meta.get("output_tokens") or 0)
        if prompt or completion:
            self.guard.add(prompt, completion)
