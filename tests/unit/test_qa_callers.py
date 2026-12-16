"""The callers of the agentic QA platform (docs/qa-platform.md), after the pin pull request of this feature: every
caller names the platform by one full commit SHA with its date (FR-010); the Streamlit callers switch Python's
bytecode off (FR-011) and name the demo knowledge base's two fixed paths as scratch paths (FR-012); and nothing else
of theirs changes (FR-013). Written before the callers change (FR-016). The helpers take the workflows' folder as a
parameter, so that a planted copy of the folder shows what each check refuses. The root Playwright setup picks the
suite by TEST_DIR, and the React suite retries nothing, with or without CI set (FR-031, FR-044). The two React callers
of the feature pull request (contracts/callers.md §2 to §4 and §6): their names, triggers and permissions (FR-020,
FR-021, FR-029), the start command of the offline API and the built React UI (FR-022, FR-024), its addresses and time
limit (FR-023), the React suite's folder (FR-030), no secret of the app (FR-025, SC-005), the check
browser-tests-react (FR-026), the heal label of their own (FR-027) and no scratch path but fixed ones (FR-028)."""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
from pathlib import Path

import pytest
import yaml

pytestmark = pytest.mark.unit

FEATURE = "038"
WORKFLOWS = Path(__file__).resolve().parents[2] / ".github" / "workflows"
PLATFORM = "yorkzhangyong-bot/agentic-qa-platform/.github/workflows/"
PLATFORM_WORKFLOWS = ("test-and-heal.yml", "generate-tests.yml")
STREAMLIT_CALLERS = ("test-and-heal.yml", "generate-tests.yml")
REACT_CALLERS = ("test-and-heal-react.yml", "generate-tests-react.yml")
CALLER_FILES = {*STREAMLIT_CALLERS, *REACT_CALLERS}                 # every workflow here that calls the platform
SWITCH = "PYTHONDONTWRITEBYTECODE=1"
SCRATCH_PATHS = ["store/", "data/taric.jsonl"]       # the demo knowledge base, which the app fetches at its first load
ROOT = Path(__file__).resolve().parents[2]
CONFIG = ROOT / "playwright.config.ts"
PLAYWRIGHT_CLI = ROOT / "node_modules" / "@playwright" / "test" / "cli.js"      # the root's Playwright (npm ci)
REPORTER = "reporter: [['list'], ['junit', { outputFile: 'results/junit.xml' }]],"
STREAMLIT_LINES = ("testDir: 'tests/e2e-browser',", "globalSetup: './playwright.global-setup.ts',", REPORTER,
                   "use: { baseURL: streamlitURL },",
                   "projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],",
                   "command: `streamlit run app.py --server.headless true --server.port "
                   "${new URL(streamlitURL).port || '8501'}`,", "url: streamlitURL,", "reuseExistingServer: true,")

# The Streamlit callers as they were on main at 70cb51d, but for the pin and the two new settings: the start command
# before the bytecode switch, and every other setting of the workflow.
COMMAND = (
    "CARGOLINT_DEMO_STORE_URL=https://github.com/yorkzhangyong-bot/CargoLint/releases/download/demo-store-v1/"
    "cargolint-demo-store-v1.zip "
    "CARGOLINT_DEMO_STORE_SHA256=be92f0f446dd39326175abd81f417578c37d1799f714271ec8f9dab2c59b05d4 "
    "ANONYMIZED_TELEMETRY=False "
    'OPENROUTER_API_KEY="${OPENROUTER_API_KEY:-ci-placeholder-not-a-key}" '
    "pipx run --spec uv==0.13.9 uv run --frozen --python 3.13 "
    "streamlit run app.py --server.headless true --server.address 127.0.0.1 --server.port 8501 "
    "--browser.gatherUsageStats false"
)
SECRETS = {"DEEPSEEK_API_KEY": "${{ secrets.DEEPSEEK_API_KEY }}",
           "APP_ENV": "OPENROUTER_API_KEY=${{ secrets.CI_APP_OPENROUTER_API_KEY }}\n"}
BEFORE = {
    "test-and-heal.yml": {
        "name": "Test & heal",
        "on": {"push": {"branches": ["main"]}, "pull_request": None},
        "jobs": ["qa", "browser-tests"],
        "permissions": {"contents": "write", "pull-requests": "write", "issues": "write"},
        "with": {"framework": "playwright", "test_dir": "tests/e2e-browser", "app_url": "http://localhost:8501",
                 "app_ready_timeout": 600, "engine": "opencode"},
    },
    "generate-tests.yml": {
        "name": "Generate tests",
        "on": {"workflow_dispatch": {"inputs": {"spec_path": {
            "description": "Spec Kit feature folder or spec markdown file (e.g. specs/014a-retrieval-evidence)",
            "required": True}}}},
        "jobs": ["generate"],
        "permissions": {"contents": "write", "pull-requests": "write", "issues": "read"},
        "with": {"framework": "playwright", "test_dir": "tests/e2e-browser", "app_url": "http://localhost:8501",
                 "spec_path": "${{ inputs.spec_path }}", "app_ready_timeout": 600, "engine": "opencode"},
    },
}
BROWSER_TESTS = {
    "needs": "qa", "if": "always()", "runs-on": "ubuntu-latest", "permissions": {},
    "steps": [{"name": "The browser tests ran and passed",
               "env": {"RESULT": "${{ needs.qa.result }}", "FAILED": "${{ needs.qa.outputs.failed }}"},
               "run": 'test "$RESULT" = success && test "$FAILED" = false'}],
}

# The React callers (contracts/callers.md §2 to §4): one start command, its parts in this order and nothing else.
REACT_COMMAND = (
    "export PYTHONDONTWRITEBYTECODE=1 ANONYMIZED_TELEMETRY=False CI=true",
    "&& { [ -d web/node_modules ] || npm --prefix web ci; }",
    "&& { [ -d web/dist ] || npm --prefix web run build; }",
    "&& { pipx run --spec uv==0.13.9 uv run --frozen --python 3.13 python -m tests.web.offline_api --port 8010",
    "& CARGOLINT_API_URL=http://127.0.0.1:8010 npm --prefix web run preview",
    "& wait -n; kill 0; }",
)
FORBIDDEN = ("${{", "secret", "key", "python -m api", "streamlit")    # matched without regard to case
REACT_SETTINGS = {"framework": "playwright", "test_dir": "tests/e2e-react", "app_url": "http://127.0.0.1:4173",
                  "app_ready_url": "http://127.0.0.1:4173/api/health", "app_ready_timeout": 600, "node_version": "24",
                  "engine": "opencode"}
REACT = {
    "test-and-heal-react.yml": {
        "name": "Test & heal (React)",
        "on": {"push": {"branches": ["main"]}, "pull_request": None},
        "jobs": ["qa-react", "browser-tests-react"],
        "permissions": {"contents": "write", "pull-requests": "write", "issues": "write"},
        "with": {"app_start_command", "heal_label", *REACT_SETTINGS},
    },
    "generate-tests-react.yml": {
        "name": "Generate tests (React)",
        "on": ["workflow_dispatch"],
        "jobs": ["generate-react"],
        "permissions": {"contents": "write", "pull-requests": "write", "issues": "read"},
        "with": {"app_start_command", "spec_path", *REACT_SETTINGS},
    },
}
BROWSER_TESTS_REACT = {
    "needs": "qa-react", "if": "always()", "runs-on": "ubuntu-latest", "permissions": {},
    "steps": [{"name": "The React browser tests ran and passed",
               "env": {"RESULT": "${{ needs.qa-react.result }}", "FAILED": "${{ needs.qa-react.outputs.failed }}"},
               "run": 'test "$RESULT" = success && test "$FAILED" = false'}],
}


def load(folder: Path, name: str) -> dict:
    return yaml.safe_load((folder / name).read_text(encoding="utf-8"))


def triggers(workflow: dict):
    return workflow.get(True) or workflow.get("on")                   # YAML 1.1 reads the `on` key as True


def caller(folder: Path, name: str) -> dict:
    return next(job for job in load(folder, name)["jobs"].values() if "uses" in job)


def platform_pins(folder: Path) -> dict[str, tuple[str, str]]:
    """Each workflow of the folder with a job that calls the platform: {file: (SHA, date)}. Refuses a call that names
    no workflow of the platform's, no full SHA, or no `# main YYYY-MM-DD` beside it on the same line."""
    pins = {}
    for path in sorted([*folder.glob("*.yml"), *folder.glob("*.yaml")]):
        text = path.read_text(encoding="utf-8")
        for job in (yaml.safe_load(text).get("jobs") or {}).values():
            uses = str(job.get("uses", ""))
            if not uses.startswith(PLATFORM):
                continue
            workflow, _, sha = uses[len(PLATFORM):].partition("@")
            assert workflow in PLATFORM_WORKFLOWS and re.fullmatch(r"[0-9a-f]{40}", sha), f"{path.name}: {uses}"
            line = re.search(rf"^\s*uses: {re.escape(uses)} # main (\d{{4}}-\d{{2}}-\d{{2}})$", text, re.MULTILINE)
            assert line, f"{path.name}: no '# main YYYY-MM-DD' beside {uses}"
            assert pins.get(path.name, (sha, line[1])) == (sha, line[1]), f"{path.name}: two pins"
            pins[path.name] = (sha, line[1])
    return pins


def one_pin(folder: Path) -> tuple[str, str]:
    """The one SHA and date every caller names; refuses two."""
    pins = set(platform_pins(folder).values())
    assert len(pins) == 1, f"the callers name more than one commit of the platform: {sorted(pins)}"
    return pins.pop()


def variables_before_pipx(command: str) -> list[str]:
    """The variables the start command sets for `pipx run`: the words before it, each NAME=value."""
    words = command.split()
    end = next(n for n, word in enumerate(words) if word == "pipx" and words[n + 1] == "run")
    assert all(re.fullmatch(r"[A-Z_][A-Z0-9_]*=.*", word) for word in words[:end]), words[:end]
    return words[:end]


def differences(folder: Path) -> list[str]:
    """What differs in the Streamlit callers from main at 70cb51d, the pin, the bytecode switch and the scratch paths
    left out; an empty list when nothing does."""
    found = []
    for name in STREAMLIT_CALLERS:
        workflow, before = load(folder, name), BEFORE[name]
        job = caller(folder, name)
        settings = {key: value for key, value in job["with"].items()
                    if key not in ("app_start_command", "scratch_paths")}
        command = job["with"]["app_start_command"].replace(f"{SWITCH} ", "", 1)
        for what, now, then in (
                ("the workflow's keys", sorted(map(str, workflow)), sorted(["name", "True", "jobs"])),
                ("the name", workflow.get("name"), before["name"]),
                ("the triggers", triggers(workflow), before["on"]),
                ("the jobs", list(workflow["jobs"]), before["jobs"]),
                ("the job's keys", sorted(job), ["permissions", "secrets", "uses", "with"]),
                ("the platform's workflow", job["uses"].partition("@")[0], PLATFORM + name),
                ("the permissions", job.get("permissions"), before["permissions"]),
                ("the secrets", job.get("secrets"), SECRETS),
                ("the settings", settings, before["with"]),
                ("the start command", command, COMMAND)):
            if now != then:
                found.append(f"{name}: {what}: {now!r} where it was {then!r}")
        if name == "test-and-heal.yml" and workflow["jobs"].get("browser-tests") != BROWSER_TESTS:
            found.append(f"{name}: the job browser-tests: {workflow['jobs'].get('browser-tests')!r}")
    return found


def test_every_caller_names_the_platform_by_one_full_sha_with_its_date():
    # FR-010: one commit of the platform's main for every caller, by its full SHA, with that commit's date beside it
    assert set(platform_pins(WORKFLOWS)) == CALLER_FILES
    sha, date = one_pin(WORKFLOWS)
    assert re.fullmatch(r"[0-9a-f]{40}", sha) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", date)


def test_the_pin_check_refuses_callers_that_name_two_commits(tmp_path):
    shutil.copytree(WORKFLOWS, tmp_path, dirs_exist_ok=True)
    path = tmp_path / "generate-tests.yml"
    sha, _ = platform_pins(tmp_path)["generate-tests.yml"]
    path.write_text(path.read_text(encoding="utf-8").replace(sha, "0" * 40), encoding="utf-8", newline="\n")
    with pytest.raises(AssertionError, match="more than one commit"):
        one_pin(tmp_path)


@pytest.mark.parametrize("name", STREAMLIT_CALLERS)
def test_the_streamlit_callers_switch_bytecode_off_and_name_their_scratch_paths(name):
    # FR-011: no bytecode file while the agents work; FR-012: the two fixed paths the app writes, and no other
    job = caller(WORKFLOWS, name)
    assert SWITCH in variables_before_pipx(job["with"]["app_start_command"])
    paths = [path.strip() for path in re.split(r"[,\n]", str(job["with"].get("scratch_paths", ""))) if path.strip()]
    assert sorted(paths) == sorted(SCRATCH_PATHS)


def test_the_streamlit_callers_are_otherwise_as_they_were():
    # FR-013: triggers, permissions, test folder, address, the start of Streamlit, time limit, engine, secrets and the
    # job browser-tests as on main at 70cb51d
    assert differences(WORKFLOWS) == []


def test_the_comparison_refuses_a_caller_with_a_changed_trigger(tmp_path):
    shutil.copytree(WORKFLOWS, tmp_path, dirs_exist_ok=True)
    path = tmp_path / "test-and-heal.yml"
    text = path.read_text(encoding="utf-8")
    assert text.count("\n  pull_request:\n") == 1
    path.write_text(text.replace("\n  pull_request:\n", "\n  pull_request:\n    types: [labeled]\n"), encoding="utf-8",
                    newline="\n")
    found = differences(tmp_path)
    assert len(found) == 1 and found[0].startswith("test-and-heal.yml: the triggers:"), found


def command_problems(command: str) -> list[str]:
    """What keeps a React caller's start command from being the one of contracts/callers.md §2: a forbidden word, or
    other words than its parts' in their order; an empty list when it is that command."""
    found = [f"forbidden: {word!r}" for word in FORBIDDEN if word in command.lower()]
    if command.split() != " ".join(REACT_COMMAND).split():
        found.append(f"not the parts of contracts/callers.md §2 in their order: {command!r}")
    return found


def scratch_problems(folder: Path) -> list[str]:
    """The React callers' scratch paths that are no fixed path: a pattern or a bytecode folder."""
    found = []
    for name in REACT_CALLERS:
        paths = re.split(r"[,\n]", str(caller(folder, name)["with"].get("scratch_paths", "")))
        found += [f"{name}: {path.strip()}" for path in paths
                  if any(mark in path for mark in ("*", "?", "__pycache__"))]
    return found


@pytest.mark.parametrize("name", REACT_CALLERS)
def test_the_react_callers_have_their_own_names_jobs_triggers_and_permissions(name):
    # FR-020, FR-021, FR-029: every pull request and every push to main, or by hand only with spec_path required; no
    # condition on the job; the platform's workflow of the same kind as the Streamlit caller's
    workflow, want = load(WORKFLOWS, name), REACT[name]
    job = caller(WORKFLOWS, name)
    assert workflow["name"] == want["name"] and workflow["name"] not in [BEFORE[s]["name"] for s in STREAMLIT_CALLERS]
    on = triggers(workflow)
    if name == "generate-tests-react.yml":
        assert list(on) == want["on"] and list(on["workflow_dispatch"]["inputs"]) == ["spec_path"]
        assert on["workflow_dispatch"]["inputs"]["spec_path"]["required"] is True
    else:
        assert on == want["on"]
    assert list(workflow["jobs"]) == want["jobs"]
    assert job["permissions"] == want["permissions"] and "if" not in job
    assert job["uses"].partition("@")[0] == PLATFORM + STREAMLIT_CALLERS[REACT_CALLERS.index(name)]


def test_the_react_callers_start_the_offline_api_and_the_built_react_ui():
    # FR-022, FR-024: one command in both, the parts of contracts/callers.md §2 in their order, CI=true and
    # "wait -n; kill 0" among them, none of the forbidden words; FR-023: the addresses and the time limit; Node 24 and
    # the engine; FR-030: each suite's folder. No other setting: no APP_ENV, issue_number, report_defects,
    # enable_verdict or healer (scratch_paths: FR-028)
    jobs = {name: caller(WORKFLOWS, name) for name in REACT_CALLERS}
    commands = {job["with"]["app_start_command"] for job in jobs.values()}
    assert len(commands) == 1 and command_problems(commands.pop()) == []
    for name, job in jobs.items():
        assert set(job["with"]) - {"scratch_paths"} == REACT[name]["with"], name
        assert {key: job["with"][key] for key in REACT_SETTINGS} == REACT_SETTINGS, name
    assert [caller(WORKFLOWS, name)["with"]["test_dir"] for name in STREAMLIT_CALLERS] == ["tests/e2e-browser"] * 2


@pytest.mark.parametrize(("old", "new"), [
    (" CI=true", ""),                                                     # a part without CI=true
    ("wait -n; kill 0;", "kill 0; wait -n;"),                             # two words out of their order
    ("--port 8010", "--port 8010 --key ci-placeholder"),                  # a forbidden word
])
def test_the_command_check_refuses_a_changed_command(old, new):
    command = " ".join(REACT_COMMAND)
    assert command_problems(command) == [] and command_problems(command.replace(old, new)) != []


@pytest.mark.parametrize("name", REACT_CALLERS)
def test_the_react_callers_pass_no_secret_of_the_app(name):
    # FR-025, SC-005: no APP_ENV, and the app's key is named nowhere in the file, comments included
    job = caller(WORKFLOWS, name)
    assert "APP_ENV" not in (job.get("secrets") or {}) and "APP_ENV" not in job["with"]
    assert "OPENROUTER" not in (WORKFLOWS / name).read_text(encoding="utf-8").upper()


def test_the_react_check_is_red_unless_the_react_tests_ran_and_passed():
    # FR-026: the check to require, the last job of the React test-and-heal caller
    jobs = load(WORKFLOWS, "test-and-heal-react.yml")["jobs"]
    assert list(jobs)[-1] == "browser-tests-react" and jobs["browser-tests-react"] == BROWSER_TESTS_REACT


def test_the_react_heals_get_a_label_of_their_own():
    # FR-027: auto-heal-react on the React test-and-heal caller; the platform's default on the three others
    labels = {name: caller(WORKFLOWS, name)["with"].get("heal_label") for name in sorted(CALLER_FILES)}
    assert labels == {"generate-tests-react.yml": None, "generate-tests.yml": None,
                      "test-and-heal-react.yml": "auto-heal-react", "test-and-heal.yml": None}


def test_the_react_callers_name_no_scratch_path_or_fixed_ones_only(tmp_path):
    # FR-028: no pattern and no bytecode folder among the scratch paths, which the workspace check deletes; a planted
    # copy with a pattern is refused
    assert scratch_problems(WORKFLOWS) == []
    shutil.copytree(WORKFLOWS, tmp_path, dirs_exist_ok=True)
    path = tmp_path / "test-and-heal-react.yml"
    text = path.read_text(encoding="utf-8")
    assert text.count("\n      engine: opencode\n") == 1
    path.write_text(text.replace("\n      engine: opencode\n",
                                 "\n      engine: opencode\n      scratch_paths: web/dist/, tests/**/__pycache__/\n"),
                    encoding="utf-8", newline="\n")
    assert scratch_problems(tmp_path) == ["test-and-heal-react.yml: tests/**/__pycache__/"]


@pytest.mark.parametrize("name", REACT_CALLERS)
def test_the_react_callers_pass_only_the_agents_key(name):
    # FR-025, FR-051: from the key's commit, after the author's approval, the agents' key and no other secret
    assert caller(WORKFLOWS, name).get("secrets") == {"DEEPSEEK_API_KEY": SECRETS["DEEPSEEK_API_KEY"]}


def config_block(text: str, name: str) -> str:
    """The text of `const <name> = defineConfig({ ... });` in the root Playwright setup."""
    start = text.index(f"const {name} = defineConfig({{")
    return text[start:text.index("\n});", start) + 4]


def test_the_root_playwright_setup_picks_the_suite_by_test_dir_and_the_react_suite_retries_nothing():
    # FR-031: the React suite when TEST_DIR names its folder, today's Streamlit suite otherwise; the setup reads no CI
    text = CONFIG.read_text(encoding="utf-8")
    assert "process.env.TEST_DIR" in text and "'tests/e2e-react'" in text
    assert text.rstrip().endswith("export default reactSuite ? react : streamlit;")
    streamlit, react = config_block(text, "streamlit"), config_block(text, "react")
    assert [line for line in STREAMLIT_LINES if line not in streamlit] == []
    react_lines = ("workers: 1,", "fullyParallel: false,", "retries: 0,", REPORTER)
    assert [line for line in react_lines if line not in react] == []
    assert "globalSetup" not in react and "webServer" not in react
    assert not re.search(r"env\s*(\.\s*CI\b|\[\s*['\"]CI['\"]\s*\])", text) and text.count("retries") == 1


def playwright_list(**variables: str) -> dict:
    """What the root's Playwright lists and resolves (`playwright test --list --reporter=json`), with TEST_DIR and CI
    taken from `variables` only."""
    env = {key: value for key, value in os.environ.items() if key not in ("TEST_DIR", "CI")}
    env.update(variables)
    done = subprocess.run([shutil.which("node") or "node", str(PLAYWRIGHT_CLI), "test", "--list", "--reporter=json"],
                          cwd=ROOT, env=env, capture_output=True, text=True, encoding="utf-8", timeout=180)
    assert done.returncode == 0, done.stderr[-2000:]
    return json.loads(done.stdout)


def listed_files(report: dict) -> set[str]:
    def walk(suite: dict):
        if suite.get("specs"):
            yield suite["file"]
        for inner in suite.get("suites", []):
            yield from walk(inner)
    return {file for suite in report["suites"] for file in walk(suite)}


def resolved(report: dict) -> list[tuple[str, int]]:
    """Each project's test folder, relative to the repository, and its retries."""
    return [(Path(project["testDir"]).resolve().relative_to(ROOT).as_posix(), project["retries"])
            for project in report["config"]["projects"]]


@pytest.mark.skipif(not PLAYWRIGHT_CLI.exists(), reason="the root's Node packages are not installed (npm ci)")
def test_playwright_runs_one_suite_by_test_dir_with_no_retry_in_the_react_suite_whether_or_not_ci_is_set():
    # FR-031: asked of Playwright itself, where the root's packages are installed (the offline suite's CI job has none)
    streamlit = playwright_list()
    assert resolved(streamlit) == [("tests/e2e-browser", 0)] and listed_files(streamlit)
    assert all((ROOT / "tests" / "e2e-browser" / name).is_file() for name in listed_files(streamlit))
    assert resolved(playwright_list(TEST_DIR="tests/e2e-browser")) == resolved(streamlit)
    with_ci, without_ci = (playwright_list(TEST_DIR="tests/e2e-react", CI=ci) for ci in ("true", ""))
    for report in (with_ci, without_ci):
        assert resolved(report) == [("tests/e2e-react", 0)] and report["config"]["workers"] == 1
        files = listed_files(report)
        assert files and all((ROOT / "tests" / "e2e-react" / name).is_file() for name in files)
    assert listed_files(with_ci) == listed_files(without_ci)
