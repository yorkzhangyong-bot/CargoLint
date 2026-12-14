// A write that gets no answer within its time limit, at its control (issue #37; the author's decisions of 2026-12-13 and
// 2026-12-14; contracts/ui.md §2, §3.1; data-model.md §5). The front end ends the request, and it shows as every request
// that got no answer: "The request failed: no answer came back.". A file's upload shows that sentence too, not its own,
// which names the upload limit, and the file stays waiting; the goods box keeps its text.
import { act, fireEvent, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { UPLOAD_TIMEOUT_MS, WRITE_TIMEOUT_MS } from "@/api/client"
import type { SessionView } from "@/api/types"
import origins from "@/test/fixtures/origins.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import { json, type MockTable } from "@/test/mockApi"
import { renderWithApi } from "@/test/render"

import { InputCard } from "./InputCard"

export const FEATURE = "039"

const NO_ANSWER = "The request failed: no answer came back."
const never = () => new Promise<never>(() => {})

function renderCard(table: MockTable) {
  return renderWithApi(<InputCard session={sessionEmpty as SessionView} snapshotCaption="TARIC snapshot 2026-10-01" />,
    { "GET /api/origins": json(origins), ...table })
}

/** Lets `ms` of the test's clock pass, with what the screen makes of it. */
async function pass(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}

/** Lets the test's clock pass a millisecond at a time, 50 at most, until `done` holds: the answers that have arrived
 * are taken, and what the query client then tells the screen, which it does a moment later, reaches it. */
async function until(done: () => boolean) {
  for (let turn = 0; turn < 50 && !done(); turn++) await pass(1)
}

describe("a write that gets no answer within its time limit, at its control (FR-007, FR-008, FR-037)", () => {
  it("shows a file's upload as a request that got no answer, not with the upload limit's sentence, and keeps the file waiting", async () => {
    const { mock } = renderCard({ "POST /api/session/checks/file": never })
    await userEvent.click(screen.getByTestId("tab-upload"))
    await userEvent.upload(screen.getByTestId("upload-input"), new File(["a,b\n1,2\n"], "packing.csv", { type: "text/csv" }))
    vi.useFakeTimers()                                    // from the click on, the clock is the test's
    fireEvent.click(screen.getByTestId("check-all"))
    await pass(UPLOAD_TIMEOUT_MS - 1)
    expect(mock.calls("POST /api/session/checks/file")).toHaveLength(1)
    expect(screen.getByTestId("check-all")).toBeDisabled()
    expect(screen.queryByTestId("upload-error")).toBeNull()
    await pass(1)                                         // /api/health is read and answered: the failure is the upload's
    await until(() => screen.queryByTestId("upload-error") !== null && !screen.getByTestId<HTMLButtonElement>("check-all").disabled)
    expect(screen.getByTestId("upload-error").textContent).toBe(NO_ANSWER)
    expect(screen.getByTestId("ready-to-check")).toHaveTextContent("Ready to check: packing.csv")
    expect(screen.getByTestId("check-all")).toBeEnabled()
  })

  it("shows a typed check the same way under the goods box, which keeps its text", async () => {
    const { mock } = renderCard({ "POST /api/session/checks/text": never })
    await userEvent.type(screen.getByTestId("goods-box"), "Wooden chopsticks")
    vi.useFakeTimers()
    fireEvent.click(screen.getByTestId("check-lines"))
    await pass(WRITE_TIMEOUT_MS - 1)
    expect(mock.calls("POST /api/session/checks/text")).toHaveLength(1)
    expect(screen.getByTestId("check-lines")).toBeDisabled()
    expect(screen.queryByTestId("goods-error")).toBeNull()
    await pass(1)
    await until(() => screen.queryByTestId("goods-error") !== null && !screen.getByTestId<HTMLButtonElement>("check-lines").disabled)
    expect(screen.getByTestId("goods-error").textContent).toBe(NO_ANSWER)
    expect(screen.getByTestId("goods-box")).toHaveValue("Wooden chopsticks")
    expect(screen.getByTestId("check-lines")).toBeEnabled()
  })
})
