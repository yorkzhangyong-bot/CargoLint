"""The React suite's rules, on its files' text (contracts/suites.md §3, §4): all 53 kept tests are in the spec file
(FR-032, SC-002); no focused or skipped test, `test.fixme` only under the comment that names its issue (FR-033); no
fixed sleep, no time limit above 60 000 ms, no try or catch near an assertion, no test.slow and no
test.describe.configure, counted as the platform's anti-cheat script counts them (FR-034); no day count of the
freshness warning (FR-035); every test resets the offline API's delay and password and drops its session (FR-034);
and the traceability check reads the folder and the kept tests' requirements (FR-036). Each rule is also run on a
planted copy that breaks it. The ids the kept tests cite are another feature's, so this file computes them and never
writes one out."""
from __future__ import annotations

import re
import shutil
import sys
from pathlib import Path

import pytest

pytestmark = pytest.mark.unit

FEATURE = "038"
ROOT = Path(__file__).resolve().parents[2]
SUITE = ROOT / "tests" / "e2e-react"
SPEC = "react-ui.spec.ts"
KEPT = set(range(1, 58)) - {17, 30, 31, 53}             # the 53 tests of pull request #32, numbered 1 to 57 with gaps

# As the platform's scripts/anti-cheat.sh reads a line: comment lines are skipped, strings blanked, a trailing comment
# cut; an assertion is an expect(…) call.
STRING = re.compile(r"""'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`""")
ASSERTION = re.compile(r"\bexpect(?:\.soft|\.poll)?\s*\(")
TRY_CATCH = re.compile(r"\btry\b|\bcatch\b")
TRY_WINDOW = 5
FREE = r"(?<![\w$.])"
NUMBER = r"(\d[\d_]*(?:\s*\*\s*\d[\d_]*)*)"
RULES = [
    ("focused or skipped test", re.compile(r"\.(?:skip|only)\b")),
    ("fixed sleep", re.compile(r"\bwaitForTimeout\s*\(")),
    ("fixed sleep", re.compile(FREE + r"setTimeout\s*\(|\b(?:window|globalThis)\.setTimeout\s*\(")),
    ("test config", re.compile(r"\btest\.slow\s*\(")),
    ("test config", re.compile(r"\btest\.describe\.configure\s*\(")),
]
TIMEOUTS = [re.compile(r"\btimeout\s*:\s*" + NUMBER),
            re.compile(r"\b(?:setDefaultTimeout|setDefaultNavigationTimeout)\s*\(\s*" + NUMBER),
            re.compile(r"(?<=\.)setTimeout\s*\(\s*" + NUMBER)]
FIXME = re.compile(r"\btest\.fixme\b")
BLOCKED = re.compile(r"^\s*//\s*blocked by #\d+: \S")
DAY_COUNT = re.compile(r"\d+\s+days?\s+old")              # the freshness warning's day count changes every day


def code_of(line: str) -> tuple[str, str]:
    """(code, code with its strings blanked), without a comment; ("", "") for a blank or comment-only line."""
    stripped = line.strip()
    if not stripped or stripped.startswith(("//", "/*", "*")):
        return "", ""
    masked = STRING.sub(lambda m: m.group(0)[0] + "_" * (len(m.group(0)) - 2) + m.group(0)[-1], line)
    cut = masked.find("//")
    if cut >= 0:
        line, masked = line[:cut], masked[:cut]
    return line.strip(), masked.strip()


def milliseconds(value: str) -> int:
    total = 1
    for part in value.split("*"):
        total *= int(part.strip().replace("_", ""))
    return total


def rule_problems(folder: Path) -> list[str]:
    """Every break of rules 1, 2 and 4 in the folder's .ts files, as "file:line: rule"."""
    problems = []
    for path in sorted(folder.rglob("*.ts")):
        lines = path.read_text(encoding="utf-8").splitlines()
        name = path.relative_to(folder).as_posix()
        coded = [code_of(line) for line in lines]
        asserts = [bool(code) and bool(ASSERTION.search(masked)) for code, masked in coded]
        for n, (line, (code, masked)) in enumerate(zip(lines, coded)):
            for rule, pattern in RULES:
                if pattern.search(masked):
                    problems.append(f"{name}:{n + 1}: {rule}")
            if FIXME.search(masked) and not (n and BLOCKED.match(lines[n - 1])):
                problems.append(f"{name}:{n + 1}: test.fixme without its issue comment above")
            if any(milliseconds(m.group(1)) > 60_000 for rx in TIMEOUTS for m in rx.finditer(masked)):
                problems.append(f"{name}:{n + 1}: time limit above 60 000 ms")
            if TRY_CATCH.search(masked) and any(asserts[max(0, n - TRY_WINDOW):n + TRY_WINDOW + 1]):
                problems.append(f"{name}:{n + 1}: try or catch within {TRY_WINDOW} lines of an assertion")
            if DAY_COUNT.search(line):
                problems.append(f"{name}:{n + 1}: a day count of the freshness warning")
    return problems


def after_each_problems(spec_text: str) -> list[str]:
    """What the spec file's afterEach leaves out of rule 3: the delay reset, the session dropped, the password
    cleared."""
    start = spec_text.find("test.afterEach(")
    if start < 0:
        return ["no test.afterEach"]
    block = spec_text[start:spec_text.find("\n});", start)]
    wanted = {"the delay reset": "setDelay({ step: 0, call: 0 })", "the session dropped": "await deleteSession(ref)",
              "the password cleared": "setGate(null)"}
    return [what for what, text in wanted.items() if text not in block]


def kept_numbers(spec_text: str) -> set[int]:
    return {int(n) for n in re.findall(r"\btest\(\s*'(\d+)\. ", spec_text)}


def planted(tmp_path: Path, snippet: str) -> Path:
    """A copy of the suite's folder with `snippet` added at the end of the spec file."""
    folder = tmp_path / "e2e-react"
    shutil.copytree(SUITE, folder)
    path = folder / SPEC
    path.write_text(path.read_text(encoding="utf-8") + "\n" + snippet + "\n", encoding="utf-8", newline="\n")
    return folder


def test_all_53_kept_tests_are_in_the_spec_file():
    assert KEPT - kept_numbers((SUITE / SPEC).read_text(encoding="utf-8")) == set()
    assert len(KEPT) == 53


def test_the_suites_files_keep_the_rules():
    assert rule_problems(SUITE) == []


@pytest.mark.parametrize("snippet, rule", [
    ("test.only('x', async () => {});", "focused or skipped test"),
    ("test.skip('x', async () => {});", "focused or skipped test"),
    ("test.fixme('x', async () => {});", "test.fixme without its issue comment above"),
    ("test('x', async ({ page }) => { await page.waitForTimeout(500); });", "fixed sleep"),
    ("test('x', async () => { await new Promise((r) => setTimeout(r, 100)); });", "fixed sleep"),
    ("test('x', async () => { test.slow(); });", "test config"),
    ("test.describe.configure({ retries: 2 });", "test config"),
    ("test('x', async ({ page }) => { await expect(page).toHaveURL('/', { timeout: 90_000 }); });",
     "time limit above 60 000 ms"),
    ("test('x', async ({ page }) => {\n  try {\n    await expect(page).toHaveURL('/');\n  } catch {}\n});",
     "try or catch within 5 lines of an assertion"),
    ("test('x', async ({ page }) => { await expect(page.getByText('19 days old')).toBeVisible(); });",
     "a day count of the freshness warning"),
])
def test_each_rule_refuses_a_planted_copy(tmp_path, snippet, rule):
    found = rule_problems(planted(tmp_path, snippet))
    assert [problem for problem in found if problem.endswith(rule)], found


def test_a_marked_test_with_its_issue_and_a_string_with_try_in_it_are_no_hits(tmp_path):
    folder = planted(tmp_path, "// blocked by #12: the panel opens late\n"
                               "test.fixme('x', async ({ page }) => {\n"
                               "  await page.getByTestId('try-chip').click();\n"
                               "  await expect(page).toHaveURL('/');\n});")
    assert rule_problems(folder) == []


def test_every_test_resets_the_delay_and_the_password_and_drops_its_session():
    text = (SUITE / SPEC).read_text(encoding="utf-8")
    assert after_each_problems(text) == []
    assert after_each_problems(text.replace("setGate(null)", "setGate(gatePassword)", 1)) == ["the password cleared"]


def test_the_traceability_check_scans_the_folder_and_reads_the_kept_tests_ids(tmp_path):
    sys.path.insert(0, str(ROOT / "scripts"))
    import check_traceability as ct

    scanned = ct.scanned_files(ROOT)
    assert [path for path in sorted(SUITE.rglob("*.ts")) if path not in scanned] == []
    text = (SUITE / SPEC).read_text(encoding="utf-8")
    titles = "\n".join(re.findall(r"(?m)^\s*test(?:\.fixme)?\((.*)$", text))     # the lines that open a test
    cited = set(re.findall(r"\[((?:FR|SC)-\d+)\]", titles))
    label = "039"                                        # the kept tests' feature, the label in their marker
    assert cited and ct.traced_ids(label, [SUITE / SPEC]) >= cited
    unmarked = tmp_path / SPEC
    unmarked.write_text(text.replace("const FEATURE", "const NOT_THE_MARKER"), encoding="utf-8", newline="\n")
    assert ct.traced_ids(label, [unmarked]) == set()
