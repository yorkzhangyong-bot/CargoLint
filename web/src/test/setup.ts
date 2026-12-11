// The component tests' setup (tasks T016): the DOM matchers for Vitest, the cleanup after each test, and the check
// that no test let a request through that the mock table of src/test/mockApi.ts does not know.
import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterEach, vi } from "vitest"

import { resetMockApi } from "./mockApi"

afterEach(() => {
  cleanup()
  const unknown = resetMockApi()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  if (unknown.length > 0) {
    throw new Error(`requests the mock table does not know: ${unknown.join(", ")}`)
  }
})
