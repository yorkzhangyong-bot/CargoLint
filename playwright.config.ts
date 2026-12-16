import { defineConfig, devices } from '@playwright/test';

// Browser tests for the agentic QA platform (docs/qa-platform.md): two suites, one per screen, each with callers of
// its own. The platform runs `npx playwright test` from the repository root for every caller and gives each run, and
// each test run its agents start, the caller's test folder as TEST_DIR. This file picks the suite by it: the React
// UI's (tests/e2e-react) when TEST_DIR names that folder, the Streamlit pages' (tests/e2e-browser) otherwise, also
// when TEST_DIR is not set, as on a developer's machine. The address comes from BASE_URL or APP_URL in both.
const REACT_SUITE = 'tests/e2e-react';
const reactSuite = (process.env.TEST_DIR ?? '').replace(/\/+$/, '') === REACT_SUITE;
const address = process.env.BASE_URL || process.env.APP_URL;

// The Streamlit pages. The workflows start the app themselves; locally the webServer below starts it when nothing
// answers there yet.
const streamlitURL = address || 'http://localhost:8501';
const streamlit = defineConfig({
  testDir: 'tests/e2e-browser',
  globalSetup: './playwright.global-setup.ts', // waits for the app's first page load: the knowledge base
  // results/junit.xml is the report the platform reads (frameworks/playwright.json: report_glob results/*.xml)
  reporter: [['list'], ['junit', { outputFile: 'results/junit.xml' }]],
  use: { baseURL: streamlitURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `streamlit run app.py --server.headless true --server.port ${new URL(streamlitURL).port || '8501'}`,
    url: streamlitURL,
    reuseExistingServer: true, // the agentic-qa workflows start the app themselves
  },
});

// The React UI over the offline API (python -m tests.web.offline_api). The workflow starts both programs; on a
// developer's machine they are started by hand (docs/qa-platform.md). One worker: the offline API runs one check at a
// time for all sessions, and its test controls, the delay and the password, are shared. No global setup and no
// webServer: nothing here starts a program. No retry, with or without CI set: the report the platform reads shows
// a test that passed on a second try as a plain pass, so such a test must fail the run.
const react = defineConfig({
  testDir: REACT_SUITE,
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['junit', { outputFile: 'results/junit.xml' }]],
  use: { baseURL: address || 'http://127.0.0.1:4173' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});

export default reactSuite ? react : streamlit;
