# Contract: the platform's change (the platform PR)

Repository `yorkzhangyong-bot/agentic-qa-platform`, on top of its `main` at c82a2ae. It serves spec FR-001 to FR-008.
The platform has no Spec Kit: this file is its specification for the change, and its pull request names CargoLint's
spec pull request. Facts and reasons are in [research.md](../research.md) R-06 and R-07.

## 1. The setting `heal_label`

A new optional input of `.github/workflows/test-and-heal.yml`, beside `healer`:

```yaml
      heal_label:
        description: "Label of this caller's heal pull requests, and the start of their branch names (<heal_label>/<run_id>). The heal job reuses an open pull request only when it has this label and the same base branch. Create a label other than auto-heal in the repository before the first heal run: the heal job checks it early, right after the platform's checkout, before anything is installed and before any agent runs, and without it the job fails and opens no pull request. Give each test-and-heal caller of a repository its own label, so that their heal pull requests never mix. Lowercase letters, digits and hyphens, at most 50, and not the name of a branch of the repository; empty means auto-heal."
        type: string
        default: auto-heal
```

The value every step uses is `${{ inputs.heal_label || 'auto-heal' }}`, so an empty value counts as left out.

| | `heal_label` left out or empty | `heal_label: auto-heal-react` |
|---|---|---|
| The search for an open heal pull request | `gh pr list --repo <repository> --label auto-heal --state open --base <base>`, the lowest number, as at c82a2ae | the same with `--label auto-heal-react` |
| A pull request labelled otherwise | never reused | never reused, one labelled `auto-heal` included |
| The label on a pull request the job opens | `auto-heal` | `auto-heal-react` |
| The branch of a new pull request | `auto-heal/<run_id>` | `auto-heal-react/<run_id>` |
| Title, description, commit message, the comment on an updated pull request, draft rule, `delete-branch` | as at c82a2ae | as at c82a2ae |
| The step that checks the label | does not run: the job reads no label, as at c82a2ae | runs early, right after the platform's checkout, before anything is installed and before any agent runs; when the repository does not have the label, or its labels cannot be read, the job fails there with an `::error::` message and opens no pull request |

The last row is the author's answer of 2026-12-15: a caller that does not use the setting behaves exactly as today.
The same holds for a caller that writes `heal_label: auto-heal` out or passes an empty value.

`generate-tests.yml` gets no such input: its pull requests are never reused.

## 2. The steps of `test-and-heal.yml`

**The test job**, a new second step. The first stays "Check the healer input", which the platform's own test requires
to be first:

```yaml
      - name: Check the heal label
        env:
          HEAL_LABEL: ${{ inputs.heal_label || 'auto-heal' }}
        run: |
          label_ok() ( LC_ALL=C; [[ "$1" =~ ^[a-z0-9][a-z0-9-]{0,49}$ ]] )   # byte by byte, whatever the locale
          label_ok "$HEAL_LABEL" || { echo "::error::heal_label must be 1 to 50 lowercase letters, digits and hyphens and must not start with a hyphen, because it starts a branch name; got '$HEAL_LABEL'."; exit 1; }
```

The comparison runs with `LC_ALL=C`, as `scripts/load-app-env.sh` checks its keys: in some locales `[a-z]` also
matches capital letters.

**The heal job**: its `env` gains `HEAL_LABEL: ${{ inputs.heal_label || 'auto-heal' }}`.

A new step for a caller that set a label of its own. It comes early, right after the platform's checkout, before
anything is installed and before any agent runs: right after the step "Check the platform checkout". Its `if` is false
for the default label: there the step does not run, and the job reads no label, as at c82a2ae. Where it runs, it fails
the job with an `::error::` message when the repository does not have the label or its labels cannot be read. So the
pull-request step never meets a missing label, and no pull request is opened without its label:

```yaml
      - name: Check that the heal label exists
        if: (inputs.heal_label || 'auto-heal') != 'auto-heal'
        env:
          GH_TOKEN: ${{ github.token }}
        run: |
          if ! labels="$(gh label list --repo "$GITHUB_REPOSITORY" --limit 1000 --json name --jq '.[].name')"; then
            echo "::error::Could not read the labels of $GITHUB_REPOSITORY, so the heal job cannot tell whether the label $HEAL_LABEL (heal_label) exists. It opens no pull request without that label."
            exit 1
          fi
          if ! grep -qixF -- "$HEAL_LABEL" <<< "$labels"; then
            echo "::error::The label $HEAL_LABEL (heal_label) does not exist in $GITHUB_REPOSITORY. Create it once, for example with: gh label create $HEAL_LABEL --repo $GITHUB_REPOSITORY. The heal job opens no pull request without it."
            exit 1
          fi
          echo "The label $HEAL_LABEL exists."
```

The heal job creates no label: GitHub refuses that to a token without `issues: write` (research R-07), and the heal
job's token has `contents: write` and `pull-requests: write` only. Reading the labels needs `issues: read` or
`pull-requests: read`, and neither for a public repository; adding a label that exists to a pull request needs
`pull-requests: write`. So no caller has to grant more. The step comes after the checkout because the job's `always()`
steps that stop the app need the platform's script. GitHub compares the two strings of the `if` without regard to
case; by then the test job's check has refused every label with a capital letter.

"Look for an open auto-heal pull request" keeps its name, its `id`, its `if`, its `GH_TOKEN` and its outputs; in its
`run` block the literal label becomes the variable, here and in the two messages:

```bash
pr="$(gh pr list --repo "$GITHUB_REPOSITORY" --label "$HEAL_LABEL" --state open --base "$PR_BASE" \
  --json number,headRefName,url --jq 'sort_by(.number) | first | select(. != null) | "\(.number) \(.headRefName) \(.url)"')"
```

```bash
echo "Open $HEAL_LABEL PR #$number ($url): pushing this run to $branch instead of opening a new PR."
echo "No open $HEAL_LABEL PR targets $PR_BASE; a new one will be opened."
```

"Open or update pull request": two values change, nothing else in the step.

```yaml
          branch: ${{ steps.existing.outputs.branch || format('{0}/{1}', inputs.heal_label || 'auto-heal', github.run_id) }}
          labels: ${{ inputs.heal_label || 'auto-heal' }}
```

No other job reads the input. The verdict job, triage, the defect reports and the summaries are as they are.

**What a caller without the setting can notice**: in the heal job, one more step in its list, shown as skipped. The
label check does not run for the default label, so no label is read and no failure can come from it. The test job has
one more step, "Check the heal label", which passes for the default label.

## 3. `TEST_DIR`

No workflow line changes. The platform already sets, at job level,

```yaml
      TEST_DIR: ${{ inputs.test_dir || needs.config.outputs.default_test_dir }}
```

in the test, triage, heal and report-defects jobs of `test-and-heal.yml` and in the generate job of
`generate-tests.yml`. The change makes it a documented value with tests (§4, §5):

- every test run the workflows start ("Run tests", "Verify healed tests") has it;
- every agent step has it, and so has a test run an agent starts: through the engine's shell tool, and through
  Playwright's test server when the caller chose Playwright's own healer, planner or generator;
- on both engines.

A consumer's `APP_ENV` should not set `TEST_DIR`: it would change the workflow's own test runs only, and the agents'
runs would differ from them. The platform does not refuse it, because that would change behaviour for existing
callers.

## 4. Tests added to the platform

All in the platform's suite, `bash tests/run-tests.sh`, which its CI runs with the real engines and a fake model
(`REQUIRE_ENGINES=1`, no key). No assertion of an existing test changes.

| Test | Kind | What it proves |
|---|---|---|
| `heal-label-wiring` | static: Python and PyYAML on `test-and-heal.yml`, like `healer-input-wiring` | the input is a string with the default `auto-heal`; "Check the heal label" is the test job's second step, before the checkout, and its `run` text sets `LC_ALL=C` inside the function that compares; the heal job's `HEAL_LABEL`; the label check comes right after "Check the platform checkout", its `if` is, word for word, the expression of §2, its `env` is the `GH_TOKEN` alone, and it has no `continue-on-error`; no later step that opens, updates or comments on a pull request has `always()`, `failure()` or `cancelled()` in its `if`; `gh label` stands in no `run` block of the workflow but the check's; the search has `--label "$HEAL_LABEL"` and no literal label; the pull-request step, as a whole, is the one of c82a2ae with the two expressions of §2 for `branch` and `labels`; the comment step is unchanged; no other job reads the input, and in the test job neither the job's own keys nor any step but the check read it |
| `heal-label-default-search` | replay of the default path: the label check and the search step, each run only when its `if` holds, with a stand-in `gh` on the path | with `HEAL_LABEL=auto-heal` the arguments `gh` gets are those of c82a2ae's command, word for word; an open pull request with that label and base is found and written to the step's outputs; and the default path runs no label step: for a caller without the setting, for an empty value and for `auto-heal` written out, the label check's `if` is false, and the stand-in `gh` gets the one `pr list` call and no `label` call |
| `heal-label-own-search` | replay, the same stand-in | with `HEAL_LABEL=auto-heal-react` the search asks for that label only: with one open pull request labelled `auto-heal` and one labelled `auto-heal-react` for the same base, each label finds its own and not the other's; with only the other's open, none is found |
| `heal-label-exists` | replay of "Check that the heal label exists" with the stand-in, for `auto-heal-react` | the step's `if` holds for that label; the label is in the list, also written with capitals: exit code 0, and `gh` gets the one `label list` call; it is not: exit code 1 with the `::error::` message that names the label and the command that creates it; the list fails: exit code 1 with its own `::error::` message; never a `label create` or a `pr` call; and after the step fails, none of the job's later steps that opens, updates or comments on a pull request would run, computed from their `if` as GitHub does |
| `heal-label-check` | replay of "Check the heal label" | `auto-heal`, `auto-heal-react`, `a`, `0-9` and a value of 50 characters pass; `Auto-Heal`, `-heal`, `auto heal`, `auto_heal`, `auto/heal`, `auto.heal` and a value of 51 characters stop with the message that names `heal_label`. The replay needs no particular locale on the runner: the comparison is byte by byte because the step's own text sets `LC_ALL=C`, which `heal-label-wiring` pins |
| `test-dir-wiring` | static, both workflows | every job that holds a test run (`RUN_CMD`) or an agent step (`run-agent.sh`) sets `TEST_DIR` at job level to the expression of §3, and no step of such a job sets another |
| engine cases | `tests/engine-permissions/check.py`, real engines, fake model | §5 |

The stand-in `gh` is a script written into the test's work folder: it appends its arguments to a log and answers
`pr list` and `label list` from files the test prepares, by the `--label` it was given.

A replay cannot ask GitHub to evaluate an `if`. So `heal-label-wiring` pins the label check's `if` word for word,
and the two replays that depend on it compute that one expression for their case as GitHub does: an empty
`heal_label` falls back to `auto-heal`, and the two strings are compared without regard to case. A change of the
expression in the workflow fails the wiring test before a replay can read it wrongly.

## 5. The engine cases for `TEST_DIR`

`tests/engine-permissions/check.py` runs the real Claude Code and OpenCode through `scripts/run-agent.sh`, in a
workspace staged by `scripts/stage-agents.sh`, with a fake model that asks for one tool call. Three small changes to
its stand-ins, which leave every existing case's marker in place, and four new cases per engine:

- the engine is started with `TEST_DIR=tests` in its environment, as the workflows' jobs start it (today only the
  staging gets it);
- the stand-in for `npx playwright` prints a second line, `TEST_DIR=<its value, or unset>`;
- the stand-in test server (`tests/playwright-healer/fake_mcp.py`) answers `FAKE-MCP-RAN <tool> TEST_DIR=<value>`.

| Case | Agent | Must show |
|---|---|---|
| `npx playwright test x.spec.ts` through the shell tool | the platform's triage agent | `TEST_DIR=tests` |
| `test_run` of Playwright's test server | Playwright's healer | `FAKE-MCP-RAN test_run TEST_DIR=tests` |
| `planner_setup_page` | Playwright's planner | `FAKE-MCP-RAN planner_setup_page TEST_DIR=tests` |
| `generator_write_test` | Playwright's generator | `FAKE-MCP-RAN generator_write_test TEST_DIR=tests` |

On 2026-12-14 these passed on a copy of the platform at c82a2ae, on Windows, with OpenCode 1.19.5 and Claude Code
2.1.345 (research R-06); the platform's CI installs Claude Code 2.1.283 and OpenCode 1.19.5. The local check holds
so far; the platform's CI, on Linux with the engine versions the workflows install, decides. If a case fails there,
the work stops and the author is asked (the fallback of answer 2: the choice by the app's address).

## 6. Documents

- `README.md`, "Workflow reference", the table of `test-and-heal.yml`: a row for `heal_label`, which says that a
  caller creates a label other than `auto-heal` before the first heal run and that the label is not the name of a
  branch. The rows of `test_dir` in both tables say that the folder is given to every test run and agent step as
  `TEST_DIR`.
- `README.md`, "How it runs", "Pull request.": the heal job reuses an open pull request with its `heal_label` and
  the same base branch, and opens a new one on `<heal_label>/<run_id>` otherwise; by default the label is
  `auto-heal`.
- `README.md`, "Onboard a consumer repository": step 4 keeps `auto-heal` among the labels a consumer creates, as
  today, and adds that a caller with a heal label of its own creates that label too, before its first heal run, since
  the heal job creates none and fails without it; step 7 names `TEST_DIR` beside `APP_URL` and `BASE_URL`.
- `README.md`, the diagram of "How it works" and onboarding step 9, and the header comment of `test-and-heal.yml`: a
  new heal pull request's branch is `<heal_label>/<run_id>` (default `auto-heal`), and the pull request that is
  updated is the open one with the caller's heal label.
- `README.md`, a short part "Two suites in one repository" after "Starting the app in the workflow": one caller per
  suite, each with its own `test_dir`, its own `heal_label`, created in the repository first, and its own workflow
  name (the runs queue by that name); a test setup that runs from the repository root picks its suite by `TEST_DIR`;
  `APP_ENV` should not set it.
- `README.md`, "Development": the list of what `bash tests/run-tests.sh` checks gains the `heal_label` tests (the
  wiring test and the four replays) and `test-dir-wiring`, and its entry on the agent permissions names the
  `TEST_DIR` cases.
- `templates/caller-test-and-heal.yml`: a commented `heal_label` line with one sentence, which says that the label is
  created in the repository first, and a comment on its `test_dir` line that the folder is given to every test run and
  agent step as `TEST_DIR`.
- `BACKLOG.md`: one ticked line for the change.

## 7. What does not change

Not one line of `generate-tests.yml`; the other jobs and steps of `test-and-heal.yml`; every script under `scripts/`;
the agents; `settings/`; `frameworks/`; the existing tests' assertions; and the callers of Kestrel,
agentic-qa-benchmark and agentic-qa-benchmark-runner, which use the platform at `@main` and set no `heal_label`. The
platform's CI (`ci.yml`, and `browser-install.yml`, which runs when a workflow changes) passes.
