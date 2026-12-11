"""What the API package must never hold (feature 035, 035/FR-027, 035/FR-034, 035/SC-009; research R-15): no Streamlit,
no routing or gate function, no Streamlit-bound page module, checked by a parsed import scan with a self-test on a
planted package, and a fresh process that imports the API's application without loading Streamlit. The dynamic part
(the adversarial fixtures, the response time) is added in Phase 9 (T044)."""
from __future__ import annotations

import ast
import subprocess
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

ROOT = Path(__file__).resolve().parents[2]
API = ROOT / "api"
FORBIDDEN_MODULES = ("streamlit", "agent.routing", "ui.runner", "ui.upload", "ui.expand", "ui.main_page", "ui.admin",
                     "ui.chat", "ui.replies", "ui.table", "ui.theme", "app")
FORBIDDEN_NAMES = ("routing", "hs6_gate", "cn8_gate", "route_line", "can_accept", "validate_code", "validate_cn8",
                   "validate_taric10", "lookup_taric")


def package_of(path: Path, root: Path) -> str:
    """The dotted package a file belongs to, under `root`: api/routes/lines.py is `api.routes`."""
    return ".".join(path.relative_to(root).parent.parts)


def imports_of(path: Path, package: str) -> set[str]:
    """Every module and name a file imports, a relative import resolved against the file's package first: `from .app
    import create_app` in api/__main__.py reads `api.app`, not `app`."""
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    found: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            module = node.module or ""
            if node.level:
                parts = package.split(".") if package else []
                base = parts[:len(parts) - (node.level - 1)]
                module = ".".join([*base, module]) if module else ".".join(base)
            found.add(module)
            found.update(f"{module}.{alias.name}" for alias in node.names)
    return found


def violations(root: Path, package_root: Path | None = None) -> list[str]:
    """The forbidden imports under `root` (every *.py), as "file: import"."""
    package_root = package_root or root.parent
    out = []
    for path in sorted(root.rglob("*.py")):
        for name in sorted(imports_of(path, package_of(path, package_root))):
            if any(name == m or name.startswith(m + ".") for m in FORBIDDEN_MODULES) or name.rsplit(".", 1)[-1] in FORBIDDEN_NAMES:
                out.append(f"{path.relative_to(package_root).as_posix()}: {name}")
    return out


def test_the_scanner_fails_on_a_planted_file_and_resolves_relative_imports(tmp_path):
    planted = tmp_path / "planted"
    planted.mkdir()
    (planted / "__init__.py").write_text("", encoding="utf-8")
    (planted / "app.py").write_text("def create_app():\n    return None\n", encoding="utf-8")
    (planted / "bad.py").write_text("import streamlit\nfrom agent import routing\nfrom agent.store import LineStore\n",
                                    encoding="utf-8")
    (planted / "good.py").write_text("from .app import create_app\nfrom ui import view\n", encoding="utf-8")
    found = violations(planted, tmp_path)
    assert found == ["planted/bad.py: agent.routing", "planted/bad.py: streamlit"]
    assert imports_of(planted / "good.py", "planted") == {"planted.app", "planted.app.create_app", "ui", "ui.view"}
    nested = planted / "routes"
    nested.mkdir()
    (nested / "x.py").write_text("from ..sessions import Session\nfrom . import lines\n", encoding="utf-8")
    assert imports_of(nested / "x.py", "planted.routes") == {"planted.sessions", "planted.sessions.Session", "planted.routes",
                                                             "planted.routes.lines"}


def test_the_api_package_imports_no_streamlit_routing_gate_or_page_module():
    assert API.is_dir() and (API / "app.py").exists()
    assert violations(API, ROOT) == []


def test_importing_the_application_in_a_fresh_process_loads_no_streamlit():
    code = "import api.app, sys; assert 'streamlit' not in sys.modules, sorted(m for m in sys.modules if 'streamlit' in m)"
    done = subprocess.run([sys.executable, "-c", code], cwd=ROOT, capture_output=True, text=True, timeout=120)
    assert done.returncode == 0, done.stderr[-2000:]
