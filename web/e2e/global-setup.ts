// Playwright's global setup (feature 039; tasks T026; research R-08): the Streamlit side of the parity check, written
// before the browser tests by `python -m tests.web.streamlit_baseline` in the repository root (no key, no model: the
// module installs the offline guard first). The run fails when the command fails.
import { spawnSync } from "node:child_process"
import { resolve } from "node:path"

export default function globalSetup(): void {
  const root = resolve(import.meta.dirname, "..", "..")
  const exe = process.env.PYTHON ?? "python"
  const python = /[\\/]/.test(exe) ? resolve(root, exe) : exe
  const done = spawnSync(python, ["-m", "tests.web.streamlit_baseline"], { cwd: root, stdio: "inherit" })
  if (done.status !== 0) {
    throw new Error(`python -m tests.web.streamlit_baseline failed (exit ${done.status ?? done.signal})`)
  }
}
