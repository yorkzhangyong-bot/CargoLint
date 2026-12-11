"""Static checks of the React UI (feature 039): the traceability script treats web/ as app code and reads the front
end's tests (FR-045); the front end holds no markup sink and no address of another host (FR-036, FR-006); the values it
shares with Python are the Python ones (FR-034, FR-030, FR-011, FR-013); web/ stays apart from the Streamlit app, and
its package pins every version (FR-040)."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts"))
import check_traceability as ct  # noqa: E402

pytestmark = pytest.mark.unit

FEATURE = "039"


def write(root: Path, rel: str, text: str = "") -> Path:
    path = root / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return path


# --------------------------------------------------------------------------- the traceability script (FR-045)
def test_web_is_app_code_and_its_tests_are_read_by_the_traceability_check(tmp_path):
    assert "web/" in ct.APP_PATHS
    tests = [write(tmp_path, "web/src/lib/format.test.ts"), write(tmp_path, "web/src/App.test.tsx"),
             write(tmp_path, "web/e2e/guard.spec.ts")]
    for other in ("web/src/App.tsx", "web/src/lib/format.ts", "web/src/test/fixtures/health.json", "web/vite.config.ts",
                  "web/playwright.config.ts", "web/index.html", "web/e2e/notes.md"):
        write(tmp_path, other)
    found = [p for p in ct.scanned_files(tmp_path) if "web" in p.relative_to(tmp_path).parts]
    assert sorted(found) == sorted(tests)


# --------------------------------------------------------------------------- what the front end may hold (FR-036, FR-006, FR-034)
import json  # noqa: E402
import re  # noqa: E402
import subprocess  # noqa: E402

WEB = ROOT / "web"
SINKS = ("dangerouslySetInnerHTML", "innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function(")
URL = re.compile(r"https?://[^\s\"'`)]*")


def front_end_sources() -> list[Path]:
    """web/src without the tests and the fixtures, and web/index.html."""
    found = [p for p in (WEB / "src").rglob("*") if p.is_file() and p.suffix in (".ts", ".tsx", ".css")
             and not p.name.endswith((".test.ts", ".test.tsx")) and "test" not in p.relative_to(WEB / "src").parts[:1]]
    return sorted(found) + [WEB / "index.html"]


def test_the_front_end_holds_no_markup_sink_and_no_address_of_another_host():
    sources = front_end_sources()
    assert len(sources) > 5 and WEB / "src" / "main.tsx" in sources
    for path in sources:
        text = path.read_text(encoding="utf-8")
        for sink in SINKS:
            assert sink not in text, f"{path.relative_to(ROOT)}: {sink}"
        for url in URL.findall(text):
            assert url.startswith("http://www.w3.org/"), f"{path.relative_to(ROOT)}: {url}"


def const_of(path: Path, name: str) -> str:
    found = re.search(rf"export const {name}\s*=\s*([^\n;]+)", path.read_text(encoding="utf-8"))
    assert found, f"{name} is not in {path.relative_to(ROOT)}"
    return found.group(1).strip()


def test_the_values_shared_with_python_are_the_python_ones():
    from agent.config import THRESHOLD_MAX, THRESHOLD_MIN
    from ui import view

    limits = WEB / "src" / "lib" / "limits.ts"
    assert int(const_of(limits, "THRESHOLD_MIN")) == THRESHOLD_MIN
    assert int(const_of(limits, "THRESHOLD_MAX")) == THRESHOLD_MAX
    copy = (WEB / "src" / "lib" / "copy.ts").read_text(encoding="utf-8")
    labels = [label for label, _, _ in view.count_cards(view.Summary(lines=0, seconds=0.0))]
    for text in (view.WAIT, *labels):
        assert json.dumps(text) in copy, text


def test_web_stays_apart_from_the_streamlit_app_and_pins_every_version():
    listed = subprocess.run(["git", "ls-files", "--cached", "--others", "--exclude-standard"], cwd=ROOT,
                            capture_output=True, text=True, check=True).stdout.splitlines()
    assert [f for f in listed if f.endswith(".tsx") and not f.startswith("web/")] == []
    for path in [ROOT / "app.py", *sorted((ROOT / "ui").rglob("*.py"))]:
        assert "web/" not in path.read_text(encoding="utf-8"), path.relative_to(ROOT)
    package = json.loads((WEB / "package.json").read_text(encoding="utf-8"))
    versions = {**package["dependencies"], **package["devDependencies"]}
    assert versions and all(re.fullmatch(r"\d+\.\d+\.\d+", v) for v in versions.values()), versions
