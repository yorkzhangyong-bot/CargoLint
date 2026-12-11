"""The application factory (feature 035; research R-06, R-09, R-17, R-20): the knowledge base loaded once per process
in the lifespan through rag.loader.load_knowledge_base, the session registry, the gate on every route, the body limit,
the documentation pages off with the schema behind the gate, and the scrub of the two secret values from every
response body and every log record of the process."""
from __future__ import annotations

import json
import logging
import traceback
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator, Callable

from fastapi import Depends, FastAPI, Request

from agent.config import MAX_JSON_BYTES, get_settings
from api import routes
from api.auth import advance_check_slot, require_password
from api.schemas import Detail, Health
from api.sessions import Registry
from ui import view

REDACTED = "[redacted]"
MISSING_KEY = ("OPENROUTER_API_KEY is not set. Set it as an operating-system environment variable and start the API "
               "again.")


# --------------------------------------------------------------------------- the scrub (research R-20)
def _secret_forms() -> list[str]:
    """The two secret values in their raw, JSON-escaped and CSV-quoted forms, longest first, empty values skipped."""
    settings = get_settings()
    forms: set[str] = set()
    for value in (settings.api_key or "", settings.app_password or ""):
        if not value:
            continue
        forms.update({value, json.dumps(value, ensure_ascii=False)[1:-1], value.replace('"', '""')})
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


class ScrubBody:
    """A pure ASGI middleware: every response body the API sends, JSON and CSV alike and whatever wrote the text, is
    buffered, scrubbed and sent with its new length. The API streams nothing."""

    def __init__(self, app: Any) -> None:
        self.app = app

    async def __call__(self, scope: dict, receive: Callable, send: Callable) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        start: dict | None = None
        body = bytearray()

        async def send_scrubbed(message: dict) -> None:
            nonlocal start
            if message["type"] == "http.response.start":
                start = message
                return
            if message["type"] == "http.response.body":
                body.extend(message.get("body", b""))
                if message.get("more_body"):
                    return
                scrubbed = scrub_bytes(bytes(body))
                headers = [(k, v) for k, v in (start or {}).get("headers", []) if k.lower() != b"content-length"]
                headers.append((b"content-length", str(len(scrubbed)).encode()))
                await send({**(start or {"type": "http.response.start", "status": 200}), "headers": headers})
                await send({"type": "http.response.body", "body": scrubbed, "more_body": False})
                return
            await send(message)

        await self.app(scope, receive, send_scrubbed)


_original_factory: Callable | None = None


def install_log_scrub() -> None:
    """Wraps the log record factory of the process, once: each record's message is formatted first and scrubbed; when a
    value was found, the scrubbed text replaces the message with no arguments left, and a traceback holding a value is
    scrubbed into `exc_text`, so no handler ever sees a value. A clean record keeps its arguments: uvicorn's access
    formatter reads the arguments of its own records."""
    global _original_factory
    current = logging.getLogRecordFactory()
    if getattr(current, "_cargolint_scrub", False):
        return
    _original_factory = current

    def factory(*args: Any, **kwargs: Any) -> logging.LogRecord:
        record = current(*args, **kwargs)
        try:
            message = record.getMessage()
        except Exception:  # noqa: BLE001 - a bad format string must not break logging
            message = str(record.msg)
        scrubbed = scrub(message)
        if scrubbed != message:
            record.msg = scrubbed
            record.args = ()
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
                  dependencies=[Depends(require_password), Depends(advance_check_slot)])
    app.add_middleware(ScrubBody)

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
