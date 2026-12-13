"""The offline guard of the modules run with `python -m` (feature 039, FR-047, SC-005; research R-08): importing them
changes nothing, and `install()` takes the key out of the process and makes the three real clients raise, counting each
attempt. Run in a subprocess with a dummy key, so that this process keeps its own clients."""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
pytestmark = pytest.mark.unit

FEATURE = "039"
DUMMY_KEY = "sk-or-v1-dummy-key-for-the-offline-guard-test"

PROBE = """
import json, os
import agent.llm, langchain_openai, rag.embeddings
clients = (agent.llm.OpenRouterRawClient, langchain_openai.ChatOpenAI, rag.embeddings.OpenRouterEmbeddings)
import tests.web.offline_guard as offline_guard
import tests.web.offline_api
untouched = (os.environ.get("OPENROUTER_API_KEY") == DUMMY and
             (agent.llm.OpenRouterRawClient, langchain_openai.ChatOpenAI, rag.embeddings.OpenRouterEmbeddings) == clients)
guard = offline_guard.install()
from agent.config import get_settings
refused = 0
for build in (lambda: agent.llm.OpenRouterRawClient(get_settings()), lambda: langchain_openai.ChatOpenAI(),
              lambda: rag.embeddings.OpenRouterEmbeddings()):
    try:
        build()
    except RuntimeError:
        refused += 1
print(json.dumps({"untouched": untouched, "key_gone": "OPENROUTER_API_KEY" not in os.environ,
                  "settings_key": bool(get_settings().api_key), "refused": refused, "calls": guard.calls}))
"""


def run_probe() -> dict:
    env = {**os.environ, "OPENROUTER_API_KEY": DUMMY_KEY}
    code = f"DUMMY = {DUMMY_KEY!r}\n" + PROBE
    done = subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=env, capture_output=True, text=True, timeout=300)
    assert done.returncode == 0, done.stderr[-3000:]
    return json.loads(done.stdout.strip().splitlines()[-1])


def test_importing_changes_nothing_and_install_takes_the_key_and_the_clients_away():
    result = run_probe()
    assert result == {"untouched": True, "key_gone": True, "settings_key": False, "refused": 3, "calls": 3}
