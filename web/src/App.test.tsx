// The shell (tasks T036; contracts/ui.md §2): the screen from the address, the header with no Admin entry on Check
// shipment, one session for both screens.
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { resetClient } from "@/api/client"
import { resetQueries } from "@/api/queries"
import costChecked from "@/test/fixtures/cost.checked.json"
import costEmpty from "@/test/fixtures/cost.empty.json"
import health from "@/test/fixtures/health.json"
import jobDone from "@/test/fixtures/job.done.json"
import linesEmpty from "@/test/fixtures/lines.empty.json"
import origins from "@/test/fixtures/origins.json"
import rulesSession from "@/test/fixtures/rules.session.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import sessionRunning from "@/test/fixtures/session.running.json"
import { json, mockApi, sequence } from "@/test/mockApi"

import App from "./App"

export const FEATURE = "039"

function shellApi() {
  return mockApi({
    "GET /api/health": json(health),
    "POST /api/sessions": json({ session_id: "s".repeat(32) }, 201),
    "GET /api/session": json(sessionEmpty),
    "GET /api/session/lines": json(linesEmpty),
    "GET /api/origins": json(origins),
    "GET /api/session/rules": json(rulesSession),
  })
}

beforeEach(() => {
  sessionStorage.clear()
  resetClient()
  resetQueries()
  window.history.pushState(null, "", "/")
})

describe("the two screens at their addresses (FR-001)", () => {
  it("shows Check shipment at / with no Admin entry, Admin at /admin with the way back, on one session", async () => {
    const mock = shellApi()
    render(<App />)
    expect(await screen.findByTestId("check-screen")).toBeInTheDocument()
    const header = screen.getByTestId("header")
    expect(header).toHaveTextContent("CargoLint")
    expect(screen.getByTestId("nav-check")).toHaveTextContent("Check shipment")
    expect(screen.queryByTestId("nav-admin")).toBeNull()
    expect(header).not.toHaveTextContent("Admin")
    window.history.pushState(null, "", "/admin")
    window.dispatchEvent(new PopStateEvent("popstate"))
    expect(await screen.findByTestId("admin-screen")).toBeInTheDocument()
    expect(screen.getByTestId("nav-admin")).toHaveAttribute("aria-current", "page")
    await userEvent.click(screen.getByTestId("nav-check"))
    expect(await screen.findByTestId("check-screen")).toBeInTheDocument()
    expect(window.location.pathname).toBe("/")
    expect(mock.calls("POST /api/sessions")).toHaveLength(1)
  })

  it("opens /admin directly", async () => {
    shellApi()
    window.history.pushState(null, "", "/admin")
    render(<App />)
    expect(await screen.findByTestId("admin-screen")).toBeInTheDocument()
    expect(screen.queryByTestId("check-screen")).toBeNull()
  })
})

describe("a job seen from the Admin screen (FR-012; plan parity row A9)", () => {
  it("reads the session every second while a job runs, then the cost again and the job once when it has ended", async () => {
    const mock = mockApi({
      "GET /api/health": json(health),
      "POST /api/sessions": json({ session_id: "s".repeat(32) }, 201),
      "GET /api/session": sequence(json(sessionRunning), json(sessionChecked)),
      "GET /api/origins": json(origins),
      "GET /api/session/rules": json(rulesSession),
      "GET /api/session/cost": sequence(json(costEmpty), json(costChecked)),
      [`GET /api/session/jobs/${sessionRunning.job.job_id}`]: json({ ...jobDone, job_id: sessionRunning.job.job_id }),
    })
    window.history.pushState(null, "", "/admin")
    render(<App />)
    await userEvent.click(await screen.findByRole("button", { name: "Cost" }))
    expect(await screen.findByTestId("cost-shipment")).toHaveTextContent("Lines—")
    await waitFor(() => expect(screen.getByTestId("cost-shipment")).toHaveTextContent(`Lines${costChecked.shipment.lines}`),
      { timeout: 3000 })
    expect(mock.calls("GET /api/session").length).toBeGreaterThanOrEqual(2)
    expect(mock.calls("GET /api/session/cost")).toHaveLength(2)
    expect(mock.calls(`GET /api/session/jobs/${sessionRunning.job.job_id}`)).toHaveLength(1)
  })
})
