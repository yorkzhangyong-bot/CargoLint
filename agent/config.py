"""Settings and named constants.

Caps, thresholds and model options are named here so that guardrails are enforced by
configuration constants, never by prompt text (constitution Principles I and II).
"""
from __future__ import annotations

import hmac
import logging
import os
import re
import sys
from dataclasses import dataclass, field
from datetime import date
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
STORE_DIR = ROOT / "store"
RULES_DIR = DATA_DIR / "rules"

# Input caps (FR-001, FR-002, FR-006)
MAX_FILE_BYTES = 20_971_520          # 20 MB
MAX_LINES = 200                      # lines per shipment
MAX_DESC_CHARS = 300                 # characters per description (truncated beyond)
MAX_PASTED_LINES = 50                # lines per pasted chat message
MAX_QUESTION_CHARS = 1500            # feature 040 (answer 5h): characters of a question sent to the chat through the API
WORDING_MAX_CHARS = 300              # feature 014a: the customs-wording rewrite's length, stated in its prompt and checked
                                     # after the recorded call (rag/translate.py), never in the schema the provider sees
WORDING_MAX_TOKENS = 512             # feature 014a: the rewrite call's output cap (WordingOut), its only capped call
SUPPORTED_FILE_KINDS = ("xlsx", "csv", "pdf", "jpg", "jpeg", "png")
# Feature 035 (research R-17): the API's request bodies are bounded as they are read. An upload may be MAX_FILE_BYTES
# plus the multipart framing (the boundaries, the part headers and the small form fields); every other body is JSON.
MULTIPART_ALLOWANCE_BYTES = 65_536
MAX_JSON_BYTES = 1_048_576

# Routing (FR-020, FR-021)
DEFAULT_THRESHOLD = 85              # auto-accept at either layer, only when no eligible ruling votes (feature 006)
THRESHOLD_MIN = 60
THRESHOLD_MAX = 99
ASK_FLOOR = 50                      # kept, but no longer routes: a vague line always asks the shipper (2026-11-19)
DEFAULT_AUTO_ACCEPT_FLOOR = 95      # feature 026 (constitution 1.12.0): an HS-6 auto-accept by the ruling vote or the
                                    # override also needs the decided candidate's confidence at or above it (exactly it
                                    # passes); CARGOLINT_AUTO_ACCEPT_FLOOR overrides it, 0 to 100. 95, not 92: two wrong
                                    # auto-accepts sat at exactly 92 in iteration 34 (step 3, 2026-12-10)
AUTO_ACCEPT_FLOOR_MAX = 100

# CN-8 gate (feature 006, constitution 1.4.0): the vote of the nearest eligible EBTI rulings, each counted once. It is
# unweighted by design: the product is not tied to one entry country.
CN8_VOTE_K = 5                     # the nearest eligible rulings that vote
CN8_VOTE_SHARE = 0.5               # the majority's share the model's CN-8 needs; exactly the share passes

# HS-6 gate (feature 006): the same vote on the first six digits of the nearest eligible rulings. A ruling less similar
# to the line than the floor (cosine similarity, 1 - distance) does not vote; with none left, no ruling votes.
HS6_VOTE_K = 5                     # the nearest eligible rulings that vote
HS6_VOTE_SHARE = 0.5               # the majority's share the model's top HS-6 needs; exactly the share passes
HS6_VOTE_MIN_SIMILARITY = 0.40     # below every nearest eligible ruling in the HS-6 eval set (lowest 0.436)
OVERRIDE_MIN = 5                   # feature 008: the rulings at the model's candidate 2 or 3 that override its top HS-6;
                                   # 1 ≤ OVERRIDE_MIN ≤ HS6_VOTE_K. 5 of 5 since the evals (T027): at 4, 3 more wrong
                                   # auto-accepts on the HS-6 eval

# Agent and model behaviour (FR-044, FR-049)
MAX_SCHEMA_RETRIES = 2
MAX_TOOL_CALLS = 8
PER_LINE_TIMEOUT_S = 60
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"
DEFAULT_CHAT_MODEL = "google/gemini-3.8-flash"   # CARGOLINT_CHAT_MODEL overrides it
DEFAULT_REASONING = "low"                        # the lowest effort Gemini 3.8 Flash accepts: it always reasons, at low,
                                                 # medium or high (OpenRouter's model list, 2026-12-08)
REASONING_EFFORTS = ("minimal", "low", "medium", "high", "xhigh", "max")   # OpenRouter's reasoning efforts

# Retrieval
RETRIEVAL_K = 6
RRF_K = 60
# Feature 014a: the names of the EU languages EBTI rulings are written in, by the code the extract records; the customs
# wording is asked for, and shown, in the store's main language
LANGUAGE_NAMES = {"bg": "Bulgarian", "cs": "Czech", "da": "Danish", "de": "German", "el": "Greek", "en": "English",
                  "es": "Spanish", "et": "Estonian", "fi": "Finnish", "fr": "French", "ga": "Irish", "hr": "Croatian",
                  "hu": "Hungarian", "it": "Italian", "lt": "Lithuanian", "lv": "Latvian", "mt": "Maltese", "nl": "Dutch",
                  "pl": "Polish", "pt": "Portuguese", "ro": "Romanian", "sk": "Slovak", "sl": "Slovenian", "sv": "Swedish"}

# TARIC snapshot (feature 002): digits 9-10 and measures, never embedded or indexed
TARIC_RAW_DIR = DATA_DIR / "raw" / "taric"
TARIC_SNAPSHOT = DATA_DIR / "taric.jsonl"
TARIC_KEY = DATA_DIR / "Tulltaxan_Fildistribution.asc"
TARIC_KEY_FINGERPRINT = "410160CE25CEC2FF322784E7302AC3C1D0E3E1C9"   # Swedish Customs "Taric Fildistribution" key
TARIC_OBJECTS = ("GoodsNomenclature", "Measure", "MeasureType", "GeographicalArea", "DutyExpression", "Regulation")
TARIC_SCHEMA = 2
TARIC_LOG_DIR = STORE_DIR / "logs"
GPG_ENV = "CARGOLINT_GPG"            # optional full path to gpg

# Knowledge base releases (feature 013): the two kinds and their release names, <kind>-YYYY-MM-DD (data-model §1)
RELEASE_KINDS = ("ebti", "taric")
RELEASE_NAME_RE = re.compile(r"^(?P<kind>ebti|taric)-(?P<date>\d{4}-\d{2}-\d{2})$")
# Freshness of the knowledge base (feature 013, FR-020): a part is old when its age in whole days is greater than its
# limit ("older than"); at exactly the limit there is no warning
TARIC_STALE_DAYS = 40                # the TARIC snapshot date; the full extract is published about monthly
EBTI_STALE_DAYS = 45                 # the EBTI rulings' extract date (or the build date of a store without one)


@dataclass(frozen=True)
class Settings:
    api_key: str | None
    http_referer: str | None
    app_title: str
    chat_model: str
    embed_model: str
    structured_method: str
    usd_eur: float
    workers: int
    ocr_min_score: float
    reasoning: str = DEFAULT_REASONING   # CARGOLINT_REASONING: an effort of REASONING_EFFORTS, "off" or "model"; what the
                                         # chat calls send is reasoning_parameter
    hs6_override: bool = True    # feature 008: the precedent override at the HS-6, on since the evals (T027);
                                 # CARGOLINT_HS6_OVERRIDE "off" or "false" turns it off
    query_expansion: bool = False   # feature 009: CARGOLINT_QUERY_EXPANSION "on" adds the model's English queries to
                                    # every line's raw text (rag/translate.py)
    app_password: str = field(default="", repr=False)   # feature 011: CARGOLINT_APP_PASSWORD; empty: no password gate
    demo_store_url: str = ""        # feature 011: CARGOLINT_DEMO_STORE_URL, the demo store's archive, fetched when the
                                    # store is missing; empty: never fetched (rag/demo_store.py)
    demo_store_sha256: str = ""     # feature 011: CARGOLINT_DEMO_STORE_SHA256, the archive's checksum, checked before
                                    # anything is unpacked
    demo_notice: bool = False       # feature 011: CARGOLINT_DEMO_NOTICE "on" shows the "Before you upload" notice
    release_repo: str = ""          # feature 013: CARGOLINT_RELEASE_REPO, owner/name of the repository whose releases
                                    # hold the knowledge base, fetched at a cold start; empty: no release fetch
    ebti_release: str = ""          # feature 013: CARGOLINT_EBTI_RELEASE, a pinned EBTI release (a rollback); empty:
                                    # the newest of the kind
    taric_release: str = ""         # feature 013: CARGOLINT_TARIC_RELEASE, the same for the TARIC kind
    ebti_rulings: str = "5000"      # feature 013: CARGOLINT_EBTI_RULINGS, the EBTI store size of a refresh: a positive
                                    # integer, or "all" for every valid ruling; --rulings overrides it for one run
    ebti_chapters: str = "all"      # feature 014a: CARGOLINT_EBTI_CHAPTERS, the chapters whose rulings a build or refresh
                                    # keeps: "all", or chapters and ranges (parse_chapter_setting); the scripts' chapter
                                    # options override it for one run
    customs_wording: bool = False   # feature 014a: CARGOLINT_CUSTOMS_WORDING "on" adds the line's customs wording in the
                                    # store's main language to the HS-6 step's ruling searches (rag/translate.py); off by
                                    # default, and off when feature 014a merges (its spec, FR-026)
    auto_accept_floor: int = DEFAULT_AUTO_ACCEPT_FLOOR   # feature 026: CARGOLINT_AUTO_ACCEPT_FLOOR, the confidence floor a
                                                         # new shipment is routed with

    @property
    def has_key(self) -> bool:
        return bool(self.api_key)

    @property
    def reasoning_parameter(self) -> dict | None:
        """OpenRouter's reasoning parameter on every chat call. An effort sends {"effort": <it>, "exclude": true}: the
        model reasons, the answer carries no reasoning text, and the reasoning tokens are billed as output. "off" sends
        {"enabled": false}, for a model that can turn thinking off (feature 006: Gemini 2.5 Flash). "model" sends none,
        for a model without the parameter, which OpenRouter's require_parameters refuses."""
        if self.reasoning == "model":
            return None
        return {"enabled": False} if self.reasoning == "off" else {"effort": self.reasoning, "exclude": True}


def release_name_ok(name: str, kind: str | None = None) -> bool:
    """True for a release name of the form <kind>-YYYY-MM-DD with a valid date, and of `kind` when one is given."""
    m = RELEASE_NAME_RE.match(name or "")
    if m is None or (kind is not None and m["kind"] != kind):
        return False
    try:
        date.fromisoformat(m["date"])
    except ValueError:
        return False
    return True


_CHAPTER_ITEM = re.compile(r"(\d{1,2})(?:-(\d{1,2}))?")


def parse_chapter_setting(value: str) -> frozenset[str] | None:
    """Feature 014a (spec FR-006): `all` in any case is every chapter (None); otherwise a comma-separated list of chapters
    01-99 and ascending ranges ("27,34,38", "61-64"), spaces around items allowed, one-digit chapters padded ("1" is
    "01"), as two-digit chapters. Anything else raises ValueError."""
    text = (value or "").strip().lower()
    if text == "all":
        return None
    chapters: set[str] = set()
    for item in text.split(","):
        m = _CHAPTER_ITEM.fullmatch(item.strip())
        first, last = (int(m[1]), int(m[2] or m[1])) if m else (0, 0)
        if not 1 <= first <= last <= 99:
            raise ValueError(f"{item.strip()!r} is neither a chapter 01-99 nor an ascending range of them")
        chapters.update(f"{c:02d}" for c in range(first, last + 1))
    return frozenset(chapters)


def _release_pin(e: dict, kind: str) -> str:
    """A pin names a release of its kind, or is empty; anything else is refused when the settings are read (FR-014)."""
    variable = f"CARGOLINT_{kind.upper()}_RELEASE"
    value = (e.get(variable) or "").strip()
    if value and not release_name_ok(value, kind):
        raise ValueError(f"{variable} must name a release of the form {kind}-YYYY-MM-DD, not {value!r}")
    return value


def load_settings(env: dict | None = None) -> Settings:
    """Read settings from the environment (a `.env` at the repo root is loaded if present)."""
    load_dotenv(ROOT / ".env", override=False)
    e = env if env is not None else os.environ
    expansion = (e.get("CARGOLINT_QUERY_EXPANSION") or "off").strip().lower()
    if expansion not in ("on", "off"):
        raise ValueError(f"CARGOLINT_QUERY_EXPANSION must be on or off, not {expansion!r}")
    rulings = (e.get("CARGOLINT_EBTI_RULINGS") or "5000").strip().lower()
    if rulings != "all" and not (re.fullmatch(r"[0-9]+", rulings) and int(rulings) > 0):
        raise ValueError(f"CARGOLINT_EBTI_RULINGS must be a positive integer or all, not {rulings!r}")
    reasoning = (e.get("CARGOLINT_REASONING") or "").strip().lower() or DEFAULT_REASONING
    if reasoning not in ("off", "model") + REASONING_EFFORTS:
        raise ValueError(f"CARGOLINT_REASONING must be off, model or an effort ({', '.join(REASONING_EFFORTS)}), "
                         f"not {reasoning!r}")
    wording = (e.get("CARGOLINT_CUSTOMS_WORDING") or "").strip().lower() or "off"
    if wording not in ("on", "off"):
        raise ValueError(f"CARGOLINT_CUSTOMS_WORDING must be on or off, not {wording!r}")
    floor = (e.get("CARGOLINT_AUTO_ACCEPT_FLOOR") or "").strip() or str(DEFAULT_AUTO_ACCEPT_FLOOR)
    if not (re.fullmatch(r"[0-9]+", floor) and int(floor) <= AUTO_ACCEPT_FLOOR_MAX):
        raise ValueError(f"CARGOLINT_AUTO_ACCEPT_FLOOR must be an integer from 0 to {AUTO_ACCEPT_FLOOR_MAX}, "
                         f"not {floor!r}")
    chapters = (e.get("CARGOLINT_EBTI_CHAPTERS") or "").strip().lower() or "all"
    try:
        parse_chapter_setting(chapters)
    except ValueError as exc:
        raise ValueError(f"CARGOLINT_EBTI_CHAPTERS must be all or a comma-separated list of chapters 01-99 and ascending "
                         f"ranges such as 27,34,38 or 61-64, not {chapters!r}: {exc}") from None
    return Settings(
        api_key=e.get("OPENROUTER_API_KEY") or None,
        http_referer=e.get("OPENROUTER_HTTP_REFERER") or None,
        app_title=e.get("OPENROUTER_APP_TITLE") or "CargoLint",
        chat_model=e.get("CARGOLINT_CHAT_MODEL") or DEFAULT_CHAT_MODEL,
        embed_model=e.get("CARGOLINT_EMBED_MODEL") or "qwen/qwen3-embedding-8b",
        structured_method=e.get("CARGOLINT_STRUCTURED_METHOD") or "json_schema",
        usd_eur=float(e.get("CARGOLINT_USD_EUR") or 0.92),
        workers=int(e.get("CARGOLINT_WORKERS") or 6),
        ocr_min_score=float(e.get("CARGOLINT_OCR_MIN_SCORE") or 0.6),
        reasoning=reasoning,
        hs6_override=(e.get("CARGOLINT_HS6_OVERRIDE") or "on").strip().lower() not in ("off", "false"),
        query_expansion=expansion == "on",
        app_password=e.get("CARGOLINT_APP_PASSWORD") or "",
        demo_store_url=(e.get("CARGOLINT_DEMO_STORE_URL") or "").strip(),
        demo_store_sha256=(e.get("CARGOLINT_DEMO_STORE_SHA256") or "").strip().lower(),
        demo_notice=(e.get("CARGOLINT_DEMO_NOTICE") or "off").strip().lower() == "on",
        release_repo=(e.get("CARGOLINT_RELEASE_REPO") or "").strip(),
        ebti_release=_release_pin(e, "ebti"),
        taric_release=_release_pin(e, "taric"),
        ebti_rulings=rulings,
        ebti_chapters=chapters,
        customs_wording=wording == "on",
        auto_accept_floor=int(floor),
    )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return load_settings()


# Feature 011's demo password gate, Streamlit-free (feature 035): the page and the API compare the same way and show
# the same text. The comparison takes constant time; the value is never logged or returned.
WRONG_PASSWORD = "Wrong password."


def password_matches(entered: str, expected: str) -> bool:
    return hmac.compare_digest((entered or "").encode(), (expected or "").encode())


def configure_logging(level: int = logging.INFO) -> None:
    """Plain stderr logging. Handlers never receive description or reply text (FR-046)."""
    root = logging.getLogger()
    if root.handlers:
        return
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
    root.addHandler(handler)
    root.setLevel(level)
