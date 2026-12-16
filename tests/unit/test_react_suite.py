"""The React suite's rules, on its files' text (contracts/suites.md §3, §4): all 53 kept tests are in the spec file
(FR-032, SC-002); no focused or skipped test, `test.fixme` only under the comment that names its issue (FR-033); no
fixed sleep, no time limit above 60 000 ms, no try or catch near an assertion, no test.slow and no
test.describe.configure, counted as the platform's anti-cheat script counts them (FR-034); no day count of the
freshness warning (FR-035); every test leaves the offline API as it found it: the fixture file's automatic cleanup
clears the password first, then resets the delay and drops the session, and every spec file imports `test` from the
fixture file, not from @playwright/test (FR-034); and the traceability check reads the folder and the kept tests'
requirements (FR-036). Each rule is also run on a planted copy that breaks it. The ids the kept tests cite are another
feature's, so this file computes them and never writes one out."""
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
FIXTURES = "react-fixtures.ts"
GATE = "await setGate(null);"                           # the first statement after `await use();`
CLEANUP = {"the password cleared": "await setGate(null)",
           "the delay reset": "await setDelay({ step: 0, call: 0 })",
           "the session dropped": "await deleteSession("}
IMPORT = re.compile(r"""import\s+(type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]""")
# Playwright's default testMatch, **/*.@(spec|test).?(c|m)[jt]s?(x): the files it runs as tests under the folder
TEST_FILE = re.compile(r"\.(?:spec|test)\.[cm]?[jt]sx?$")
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


def cleanup_block(fixtures_text: str) -> tuple[int, int]:
    """Where the fixture file's cleanup fixture, `apiCleanup: [ … ],`, starts and ends; (-1, -1) when it has none."""
    start = fixtures_text.find("apiCleanup: [")
    return (start, fixtures_text.find("\n  ],", start)) if start >= 0 else (-1, -1)


def cleanup_problems(fixtures_text: str) -> list[str]:
    """What the fixture file's cleanup leaves out of rule 3: an automatic fixture whose teardown, after `await use();`,
    clears the password as its first statement, while the module still knows it and before the page is read, then
    resets the delay and drops the session. Comment lines do not count."""
    start, end = cleanup_block(fixtures_text)
    if start < 0:
        return ["no cleanup fixture"]
    block = "\n".join(line for line in fixtures_text[start:end].splitlines() if not line.strip().startswith("//"))
    problems = [] if "{ auto: true }" in block else ["not automatic"]
    teardown = block.partition("await use();")[2] if "await use();" in block else ""
    problems += [what for what, call in CLEANUP.items() if call not in teardown]
    if CLEANUP["the password cleared"] in teardown and not teardown.lstrip().startswith(GATE):
        problems.append("the password cleared first")
    return problems


def import_problems(folder: Path) -> list[str]:
    """Each file of the folder that Playwright runs as tests and that does not import `test` from the fixture file, with
    or without an extension, or that imports it from @playwright/test, and so would run without the fixtures."""
    problems = []
    for path in sorted(path for path in folder.rglob("*") if path.is_file() and TEST_FILE.search(path.name)):
        name = path.relative_to(folder).as_posix()
        sources = {source for type_only, names, source in IMPORT.findall(path.read_text(encoding="utf-8"))
                   if not type_only and "test" in {part.split(" as ")[0].strip() for part in names.split(",")}}
        if "@playwright/test" in sources:
            problems.append(f"{name}: test imported from @playwright/test")
        if not any(re.sub(r"\.[cm]?[jt]s$", "", source).endswith("react-fixtures") for source in sources):
            problems.append(f"{name}: test not imported from react-fixtures.ts")
    return problems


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


def test_every_test_leaves_the_api_as_it_found_it_by_the_fixture_files_automatic_cleanup():
    assert cleanup_problems((SUITE / FIXTURES).read_text(encoding="utf-8")) == []


@pytest.mark.parametrize("old, new, problem", [
    ("{ auto: true }", "{ auto: false }", "not automatic"),
    ("await setGate(null);\n      await setDelay({ step: 0, call: 0 });",
     "await setDelay({ step: 0, call: 0 });\n      await setGate(null);", "the password cleared first"),
    ("      await setDelay({ step: 0, call: 0 });\n", "", "the delay reset"),
    ("if (ref) await deleteSession(ref);", "", "the session dropped"),
    ("await setGate(null);\n      await setDelay({ step: 0, call: 0 });\n      const ref = await sessionRef(page);",
     "const ref = await sessionRef(page);\n      await setGate(null);\n      await setDelay({ step: 0, call: 0 });",
     "the password cleared first"),
    ("      await setGate(null);\n", "      // await setGate(null);\n", "the password cleared"),
])
def test_the_cleanup_check_refuses_a_planted_copy(old, new, problem):
    text = (SUITE / FIXTURES).read_text(encoding="utf-8")
    start, end = cleanup_block(text)
    assert start >= 0 and text[start:end].count(old) == 1
    assert cleanup_problems(text[:start] + text[start:end].replace(old, new) + text[end:]) == [problem]


def test_every_spec_file_imports_test_from_the_fixture_file():
    assert [path for path in SUITE.rglob("*") if TEST_FILE.search(path.name)] and import_problems(SUITE) == []


@pytest.mark.parametrize("name, content, problems", [
    ("extra.spec.ts", "import { test, expect } from '@playwright/test';\n",
     ["extra.spec.ts: test imported from @playwright/test", "extra.spec.ts: test not imported from react-fixtures.ts"]),
    ("nested/other.spec.ts", "import { expect } from '../react-fixtures';\n",
     ["nested/other.spec.ts: test not imported from react-fixtures.ts"]),
    ("other.test.ts", "import { test } from '@playwright/test';\n",
     ["other.test.ts: test imported from @playwright/test", "other.test.ts: test not imported from react-fixtures.ts"]),
    ("with-extension.spec.ts", "import { test, expect } from './react-fixtures.js';\n", []),
])
def test_the_import_check_refuses_a_planted_spec_file(tmp_path, name, content, problems):
    folder = tmp_path / "e2e-react"
    shutil.copytree(SUITE, folder)
    (folder / name).parent.mkdir(parents=True, exist_ok=True)
    (folder / name).write_text(content, encoding="utf-8", newline="\n")
    assert import_problems(folder) == problems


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
