"""No key and no real client in a module run with `python -m` (feature 039, FR-047, SC-005; research R-08).

Inside pytest, the autouse fixture of tests/conftest.py replaces the three real clients by functions that raise. The
offline API, the fixtures' generator and the Streamlit baseline run outside pytest, on a machine where
OPENROUTER_API_KEY is set, so the first thing each of them does is `install()`: the key leaves the process, the settings
cache is cleared, and `agent.llm.OpenRouterRawClient`, `langchain_openai.ChatOpenAI` and
`rag.embeddings.OpenRouterEmbeddings` become functions that count the attempt and raise. Importing this module does
nothing, so collecting a live test run leaves its clients as they are."""
from __future__ import annotations

import os
from dataclasses import dataclass


@dataclass
class Guard:
    """The count of attempts to build a real client since `install()`."""

    calls: int = 0


def install() -> Guard:
    import langchain_openai

    import agent.llm
    import rag.embeddings
    from agent.config import get_settings

    os.environ.pop("OPENROUTER_API_KEY", None)
    get_settings.cache_clear()
    guard = Guard()

    def refuse(*args: object, **kwargs: object) -> None:
        guard.calls += 1
        raise RuntimeError("offline: no real model or embedding client in this process")

    agent.llm.OpenRouterRawClient = refuse            # type: ignore[assignment,misc]
    langchain_openai.ChatOpenAI = refuse              # type: ignore[assignment,misc]
    rag.embeddings.OpenRouterEmbeddings = refuse      # type: ignore[assignment,misc]
    return guard
