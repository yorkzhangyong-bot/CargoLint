import { resolve } from "node:path"

import { defineConfig, devices } from "@playwright/test"

// The React UI's browser tests (feature 039; tasks T017, T026; research R-08): three programs started here, all on
// 127.0.0.1 — the offline API (the page harness's knowledge base, the recorded outputs, a scripted agent; no key and no
// model), `vite preview` in front of it, and a second `vite preview` whose proxy points at a port where nothing listens
// until the outage test starts an API there. One worker: the API runs one check at a time for all sessions.
// PYTHON may name the interpreter by a path relative to the repository root (.venv/Scripts/python on Windows): it is made
// absolute and quoted, since the command runs through the shell.
const exe = process.env.PYTHON ?? "python"
const python = /[\\/]/.test(exe) ? `"${resolve(import.meta.dirname, "..", exe)}"` : exe
const API_PORT = 8010
const OUTAGE_PORT = 8019
const BROWSER = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } }

function envWith(extra: Record<string, string>): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) env[key] = value
  }
  return { ...env, ...extra }
}

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  workers: 1,
  fullyParallel: false,
  reporter: [["list"], ["junit", { outputFile: "test-results/junit.xml" }]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
  },
  // The real outage's test (tagged @outage in guard.spec.ts) runs in a project of its own, so in a worker of its own,
  // after every other test: on Windows its worker has exited with 0xC0000409 during the test, and such a crash must not
  // hide the other results. "outage" is the teardown project of "chromium": it runs after that project whatever its
  // results, where a dependent project would be skipped after any failure. `playwright test` runs both.
  projects: [
    { name: "chromium", grepInvert: /@outage/, teardown: "outage", use: BROWSER },
    { name: "outage", grep: /@outage/, use: BROWSER },
  ],
  webServer: [
    {
      name: "offline-api",
      command: `${python} -m tests.web.offline_api --port ${API_PORT}`,
      cwd: "..",
      url: `http://127.0.0.1:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      name: "preview",
      command: "npm run preview",
      url: "http://127.0.0.1:4173",
      env: envWith({ CARGOLINT_API_URL: `http://127.0.0.1:${API_PORT}` }),
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      name: "preview-outage",
      // Vite 8 refuses a second preview process of one project unless the lock is bypassed
      command: "npm run preview -- --port 4174 --bypass-lock",
      url: "http://127.0.0.1:4174",
      env: envWith({ CARGOLINT_API_URL: `http://127.0.0.1:${OUTAGE_PORT}` }),
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
})
