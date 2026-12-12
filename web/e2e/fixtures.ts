// The browser tests' shared parts (feature 039; tasks T017; research R-08). Every test's page records its requests and
// fails when one goes to another origin than the one the test opened the page on (spec 039/FR-006, 039/SC-008). The
// helpers call the offline API's test controls, read the session reference, check the sample through the screen, and
// start and stop an offline API of their own for the outage test.
import { type ChildProcess, spawn } from "node:child_process"
import { connect } from "node:net"
import { resolve } from "node:path"

import { test as base, expect, type Page } from "@playwright/test"

export const REPO_ROOT = resolve(import.meta.dirname, "..", "..")
export const API_PORT = 8010
export const OUTAGE_PORT = 8019
export const OUTAGE_URL = "http://127.0.0.1:4174"

interface Processes {
  start(port: number): Promise<void>
  stop(port: number): Promise<void>
}

export const test = base.extend<{ requestGuard: void; processes: Processes }>({
  requestGuard: [
    async ({ page }, use) => {
      let origin: string | null = null
      const foreign: string[] = []
      page.on("request", (request) => {
        const url = request.url()
        if (url.startsWith("data:") || url.startsWith("blob:")) return
        const at = new URL(url).origin
        if (origin === null && request.isNavigationRequest()) origin = at
        if (origin !== null && at !== origin) foreign.push(url)
      })
      await use()
      expect(foreign, "requests to another origin than the page's").toEqual([])
    },
    { auto: true },
  ],
  processes: async ({}, use) => {
    const running = new Map<number, ChildProcess>()
    await use({
      async start(port) {
        running.set(port, await startOfflineApi(port))
      },
      async stop(port) {
        const child = running.get(port)
        running.delete(port)
        if (child) await stopOfflineApi(child, port)
      },
    })
    for (const [port, child] of running) await stopOfflineApi(child, port)   // whatever the test's result
  },
})

export { expect }

// --------------------------------------------------------------------------- the offline API and its test controls
function python(): string {
  const exe = process.env.PYTHON ?? "python"
  return /[\\/]/.test(exe) ? resolve(REPO_ROOT, exe) : exe
}

async function until(check: () => Promise<boolean>, timeoutMs: number, what: string): Promise<void> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await check()) return
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error(`timed out waiting for ${what}`)
}

function portOpen(port: number): Promise<boolean> {
  return new Promise((done) => {
    const socket = connect({ host: "127.0.0.1", port })
    socket.once("connect", () => {
      socket.destroy()
      done(true)
    })
    socket.once("error", () => done(false))
  })
}

async function healthAnswers(port: number): Promise<boolean> {
  try {
    const response = await fetch(`http://127.0.0.1:${port}/health`)
    return response.status === 200 || response.status === 401
  } catch {
    return false
  }
}

/** Starts `python -m tests.web.offline_api --port N` as the Python executable itself, in the repository root (no shell,
 * no npm: a stop on Windows must not leave the Python process holding the port), and waits for its /health. */
export async function startOfflineApi(port: number): Promise<ChildProcess> {
  const child = spawn(python(), ["-m", "tests.web.offline_api", "--port", String(port)], {
    cwd: REPO_ROOT,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  })
  child.stdout?.resume()
  child.stderr?.resume()
  await until(() => healthAnswers(port), 120_000, `the offline API on port ${port}`)
  return child
}

/** Ends the process and waits until the port refuses connections. */
export async function stopOfflineApi(child: ChildProcess, port: number): Promise<void> {
  if (child.exitCode === null && child.signalCode === null) child.kill()
  await until(async () => !(await portOpen(port)), 30_000, `port ${port} to refuse connections`)
}

// The test routes sit behind the gate like every path: once a test set a password, the helpers send it.
const gates = new Map<number, string>()

async function control(path: string, body: unknown, port = API_PORT): Promise<unknown> {
  const password = gates.get(port)
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(password ? { "X-CargoLint-Password": password } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return response.json()
}

/** The demo password of the offline API (null: no gate). */
export async function setGate(password: string | null, port = API_PORT): Promise<unknown> {
  const answer = await control("/__test__/gate", { password }, port)
  if (password) gates.set(port, password)
  else gates.delete(port)
  return answer
}

/** The delay before each step of the scripted agent and before each answer of the recorded client, in seconds. */
export function setDelay(delay: { step?: number; call?: number }, port = API_PORT): Promise<unknown> {
  return control("/__test__/delay", { step: delay.step ?? 0, call: delay.call ?? 0 }, port)
}

/** Whether a key is in the offline API's environment and how many real clients it reached. */
export function apiState(port = API_PORT): Promise<{ has_key: boolean; real_client_calls: number }> {
  return control("/__test__/state", undefined, port) as Promise<{ has_key: boolean; real_client_calls: number }>
}

// --------------------------------------------------------------------------- the screen
export function sessionRef(page: Page): Promise<string | null> {
  return page.evaluate(() => sessionStorage.getItem("cargolint.session"))
}

/** "Load sample invoice" and "Check all lines" through the screen's own buttons, until the 12 lines are checked. */
export async function checkSample(page: Page): Promise<void> {
  await page.getByTestId("tab-upload").click()
  await page.getByTestId("load-sample").click()
  await page.getByTestId("check-all").click()
  await expect(page.getByTestId("line-row")).toHaveCount(12, { timeout: 60_000 })
  await expect(page.getByTestId("progress")).toHaveCount(0, { timeout: 60_000 })
  await expect(page.getByTestId("card-all")).toContainText("12")
}

/** Types descriptions into the goods box and presses "Check lines". */
export async function checkLines(page: Page, ...descriptions: string[]): Promise<void> {
  await page.getByTestId("tab-goods").click()
  await page.getByTestId("goods-box").fill(descriptions.join("\n"))
  await page.getByTestId("check-lines").click()
}

/** The row of line n in the table. */
export function row(page: Page, n: number) {
  return page.locator(`[data-testid="line-row"][data-line-no="${n}"]`)
}

/** Opens line n in the panel and waits for its head. */
export async function openLine(page: Page, n: number): Promise<void> {
  await row(page, n).getByRole("button").first().click()
  await expect(page.getByTestId("detail-head")).toContainText(`Line ${n} ·`)
}
