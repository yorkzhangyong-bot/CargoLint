"""The application factory (feature 035; research R-06, R-09, R-17, R-20): the knowledge base loaded once per process
in the lifespan through rag.loader.load_knowledge_base, the session registry, the host check, the gate on every path,
the body limit, the documentation pages off with the schema behind the gate, and the scrub of the two secret values
from every response body and header and every log record of the process."""
from __future__ import annotations

import json
import logging
import re
import traceback
from collections.abc import Mapping
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Callable
from urllib.parse import quote

from fastapi import Depends, FastAPI, Request
from starlette.middleware.trustedhost import TrustedHostMiddleware

from agent.config import MAX_JSON_BYTES, get_settings
from api import routes
from api.auth import PasswordGate, advance_check_slot, password_header
from api.schemas import Detail, Health
from api.sessions import Registry
from ui import view

REDACTED = "[redacted]"
MISSING_KEY = ("OPENROUTER_API_KEY is not set. Set it as an operating-system environment variable and start the API "
               "again.")


# --------------------------------------------------------------------------- the scrub (research R-20)
def _secret_values() -> list[str]:
    """The two secret values, read by name, empty ones skipped."""
    settings = get_settings()
    return [value for value in (settings.api_key or "", settings.app_password or "") if value]


def _secret_forms() -> list[str]:
    """The two secret values in their raw, JSON-escaped, CSV-quoted and percent-encoded forms, longest first."""
    forms: set[str] = set()
    for value in _secret_values():
        forms.update({value, json.dumps(value, ensure_ascii=False)[1:-1], value.replace('"', '""'), quote(value, safe="")})
    return sorted(forms, key=len, reverse=True)


def scrub(text: str) -> str:
    """Every form of OPENROUTER_API_KEY and CARGOLINT_APP_PASSWORD replaced by [redacted]."""
    for form in _secret_forms():
        text = text.replace(form, REDACTED)
    return text


def scrub_bytes(body: bytes) -> bytes:
    text = body.decode("utf-8", errors="surrogateescape")
    scrubbed = scrub(text)
    return body if scrubbed == text else scrubbed.encode("utf-8", errors="surrogateescape")


_STRUCTURAL = (b"content-type", b"content-length")           # no client data: left alone, a short password cannot break them
_EXT_VALUE = re.compile(r"(filename\*=\s*[^']*'[^']*')([^;]*)", re.IGNORECASE)   # RFC 8187: charset'language'value-chars


def _scrub_ext_value(text: str) -> str:
    """Inside `filename*`, a value's percent-encoded form becomes the percent-encoded replacement, so the ext-value
    stays valid (brackets are not attr-chars)."""
    for value in _secret_values():
        text = text.replace(quote(value, safe=""), quote(REDACTED, safe=""))
    return text


def scrub_header(name: bytes, value: bytes) -> bytes:
    """A header value (latin-1, as HTTP carries it): the download's file name holds a client's reference."""
    if name.lower() in _STRUCTURAL:
        return value
    text = value.decode("latin-1")
    scrubbed = scrub(_EXT_VALUE.sub(lambda m: m.group(1) + _scrub_ext_value(m.group(2)), text))
    return value if scrubbed == text else scrubbed.encode("latin-1", errors="replace")


class ScrubBody:
    """A pure ASGI middleware: every response the API sends, JSON and CSV alike and whatever wrote the text, has its
    headers scrubbed and its body buffered, scrubbed and sent with its new length (a response that declared no
    length, a 204, keeps none). The API streams nothing."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: Callable, send: Callable) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        start: dict = {"type": "http.response.start", "status": 200, "headers": []}
        body = bytearray()

        async def send_scrubbed(message: dict) -> None:
            nonlocal start
            if message["type"] == "http.response.start":
                start = {**message, "headers": [(k, scrub_header(k, v)) for k, v in message.get("headers", [])]}
                return
            if message["type"] == "http.response.body":
                body.extend(message.get("body", b""))
                if message.get("more_body"):
                    return
                scrubbed = scrub_bytes(bytes(body))
                headers = [(k, v) for k, v in start["headers"] if k.lower() != b"content-length"]
                if len(headers) != len(start["headers"]):
                    headers.append((b"content-length", str(len(scrubbed)).encode()))
                await send({**start, "headers": headers})
                await send({"type": "http.response.body", "body": scrubbed, "more_body": False})
                return
            await send(message)

        await self.app(scope, receive, send_scrubbed)


_original_factory: Callable | None = None


def _message_of(record: logging.LogRecord) -> str:
    """The formatted message; a format that fails is rendered as the format string with its arguments, so a value
    inside an argument is still seen (logging's handleError would print the arguments to stderr otherwise)."""
    try:
        return record.getMessage()
    except Exception:  # noqa: BLE001 - a bad format string must not break logging
        return f"{record.msg} {record.args!r}"


def _scrub_record(record: logging.LogRecord) -> None:
    """When the formatted message holds a value: the message and the string arguments are scrubbed in place, the
    arguments' number kept (uvicorn's access formatter unpacks five of its own records' arguments); only a value that
    remains, inside a non-string argument, flattens the record to the scrubbed text with no arguments."""
    message = _message_of(record)
    if scrub(message) == message:
        return
    args = record.args
    if isinstance(args, tuple):
        record.args = tuple(scrub(a) if isinstance(a, str) else a for a in args)
    elif isinstance(args, Mapping):
        record.args = {k: scrub(v) if isinstance(v, str) else v for k, v in args.items()}
    if isinstance(record.msg, str):
        record.msg = scrub(record.msg)
    remaining = _message_of(record)
    if scrub(remaining) != remaining:
        record.msg, record.args = scrub(remaining), ()


def install_log_scrub() -> None:
    """Wraps the log record factory of the process, once: each record's message is formatted first and scrubbed; when a
    value was found, the message and the arguments are scrubbed in place (`_scrub_record`), and a traceback holding a
    value is scrubbed into `exc_text`, so no handler ever sees a value. A clean record is left as it is."""
    global _original_factory
    current = logging.getLogRecordFactory()
    if getattr(current, "_cargolint_scrub", False):
        return
    _original_factory = current

    def factory(*args: Any, **kwargs: Any) -> logging.LogRecord:
        record = current(*args, **kwargs)
        _scrub_record(record)
        if record.exc_info:
            text = "".join(traceback.format_exception(*record.exc_info))
            cleaned = scrub(text)
            if cleaned != text:
                record.exc_text = cleaned
                record.exc_info = None
        return record

    factory._cargolint_scrub = True  # type: ignore[attr-defined]
    logging.setLogRecordFactory(factory)


def remove_log_scrub() -> None:
    """Restores the factory found at the install; a no-op when the scrub is not installed."""
    global _original_factory
    if _original_factory is not None and getattr(logging.getLogRecordFactory(), "_cargolint_scrub", False):
        logging.setLogRecordFactory(_original_factory)
    _original_factory = None


# --------------------------------------------------------------------------- the application
def create_app(kb: Any = None) -> FastAPI:
    """The FastAPI application. `kb` given (tests) skips the load; otherwise the lifespan loads the knowledge base
    through rag.loader.load_knowledge_base, and stops with the key's name when OPENROUTER_API_KEY is not set."""

    @asynccontextmanager
    async def lifespan(app: FastAPI) -> AsyncIterator[None]:
        install_log_scrub()
        try:
            loaded = kb
            if loaded is None:
                from rag.loader import load_knowledge_base

                if not get_settings().api_key:
                    raise RuntimeError(MISSING_KEY)
                loaded = load_knowledge_base(get_settings())
            app.state.kb = loaded
            app.state.registry = Registry(loaded)
            yield
        finally:
            remove_log_scrub()

    app = FastAPI(title="CargoLint API", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None,
                  max_body_size=MAX_JSON_BYTES, responses={"4XX": {"model": Detail, "description": "a refusal (contracts/api.md §1)"}},
                  dependencies=[Depends(advance_check_slot), Depends(password_header)])   # the header documented; the gate is the middleware
    app.add_middleware(ScrubBody)
    app.add_middleware(PasswordGate)         # outside the scrub: before routing and the body
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])   # added last: the outermost, before the gate (FR-037)

    @app.get("/health", response_model=Health)
    def health(request: Request) -> dict:
        settings = get_settings()
        loaded = request.app.state.kb
        return {"status": "ok", "model": settings.chat_model, "has_key": settings.has_key,
                "snapshot_caption": view.snapshot_caption(loaded), "freshness_warning": view.freshness_warning(loaded),
                "fetch_failures": dict(loaded.fetch_failures), "sessions": request.app.state.registry.count()}

    @app.get("/openapi.json", include_in_schema=False)
    def openapi_schema(request: Request) -> dict:
        return request.app.openapi()

    for router in routes.ROUTERS:
        app.include_router(router)
    return app
