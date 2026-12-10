"""The chat model and its reasoning are config defaults (agent/config.py), never set at the call site. The default is
Gemini 3.8 Flash at its lowest reasoning effort, low (the model always reasons), with the reasoning left out of the
answer: reasoning {"effort": "low", "exclude": true}. CARGOLINT_REASONING names another effort, "off" sends
{"enabled": false} (feature 006's setting for Gemini 2.5 Flash), and "model" sends no reasoning parameter, as a model
without one needs (OpenRouter's require_parameters refuses it). Feature 008: the precedent override is on by default
(T027); CARGOLINT_HS6_OVERRIDE "off" or "false" turns it off."""
import dataclasses

import pytest

from agent.config import DEFAULT_CHAT_MODEL, DEFAULT_REASONING, get_settings, load_settings
from agent.llm import get_chat_model, load_prices

pytestmark = pytest.mark.unit


@pytest.fixture
def built(monkeypatch):
    import langchain_openai

    kwargs: dict = {}
    monkeypatch.setattr(langchain_openai, "ChatOpenAI", lambda **kw: kwargs.update(kw) or object())
    return kwargs


def test_the_default_is_gemini_3_8_flash_at_low_reasoning_effort(built):
    assert (DEFAULT_CHAT_MODEL, DEFAULT_REASONING) == ("google/gemini-3.8-flash", "low")
    settings = dataclasses.replace(load_settings({}), api_key="test-key-not-real")
    assert (settings.chat_model, settings.reasoning) == (DEFAULT_CHAT_MODEL, DEFAULT_REASONING)
    get_chat_model(settings)
    assert built["model"] == "google/gemini-3.8-flash"
    assert built["extra_body"] == {"provider": {"require_parameters": True},
                                   "reasoning": {"effort": "low", "exclude": True}}


@pytest.mark.parametrize("value, sent", [("medium", {"effort": "medium", "exclude": True}),
                                         (" High ", {"effort": "high", "exclude": True}),
                                         ("off", {"enabled": False})])
def test_the_calls_carry_the_configured_reasoning(built, value, sent):
    settings = dataclasses.replace(load_settings({"CARGOLINT_REASONING": value}), api_key="test-key-not-real")
    get_chat_model(settings)
    assert built["extra_body"]["reasoning"] == sent


def test_a_model_without_the_reasoning_parameter_gets_none(built):
    settings = dataclasses.replace(load_settings({"CARGOLINT_CHAT_MODEL": "openai/gpt-4.1-mini", "CARGOLINT_REASONING": "model"}),
                                   api_key="test-key-not-real")
    assert settings.reasoning_parameter is None
    get_chat_model(settings)
    assert (built["model"], built["extra_body"]) == ("openai/gpt-4.1-mini", {"provider": {"require_parameters": True}})


@pytest.mark.parametrize("value", ["on", "true", "lowest"])
def test_an_unknown_reasoning_value_is_refused(value):
    with pytest.raises(ValueError, match="CARGOLINT_REASONING must be off, model or an effort"):
        load_settings({"CARGOLINT_REASONING": value})


def test_the_default_model_has_a_price():
    assert DEFAULT_CHAT_MODEL in load_prices().models   # else its calls get no cost in the tally


@pytest.fixture
def fresh_settings():
    get_settings.cache_clear()
    yield get_settings
    get_settings.cache_clear()


def test_the_precedent_override_is_on_by_default(monkeypatch, fresh_settings):
    monkeypatch.delenv("CARGOLINT_HS6_OVERRIDE", raising=False)
    assert fresh_settings().hs6_override is True


@pytest.mark.parametrize("value, on", [("on", True), ("true", True), ("off", False), ("false", False), ("False", False)])
def test_off_or_false_turns_the_precedent_override_off(monkeypatch, fresh_settings, value, on):
    monkeypatch.setenv("CARGOLINT_HS6_OVERRIDE", value)
    assert fresh_settings().hs6_override is on
