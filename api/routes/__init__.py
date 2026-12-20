"""The routers, in the order the application includes them (feature 035, contracts/api.md)."""
from __future__ import annotations

from api.routes import admin, chat, checks, exports, lines, sessions

ROUTERS = [sessions.router, checks.router, lines.router, exports.router, admin.router, chat.router]
