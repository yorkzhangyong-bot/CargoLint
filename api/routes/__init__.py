"""The routers, in the order the application includes them (feature 035, contracts/api.md)."""
from __future__ import annotations

from api.routes import sessions

ROUTERS = [sessions.router]
