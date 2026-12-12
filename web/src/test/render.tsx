// Rendering a part of the screen in a component test: a fresh query client, the tooltip provider, the clerk's unsent
// input, the mock API with the health answer the reads wait for, and an open session in the tab's storage. `rerender`
// keeps the same providers around the next element.
import { QueryClientProvider } from "@tanstack/react-query"
import { render } from "@testing-library/react"
import type { ReactElement } from "react"

import { resetClient } from "@/api/client"
import { createQueryClient, resetQueries } from "@/api/queries"
import { TooltipProvider } from "@/components/ui/tooltip"
import { UnsentInputProvider } from "@/features/check/unsentInput"
import health from "@/test/fixtures/health.json"
import { json, mockApi, type MockTable } from "@/test/mockApi"

export const SESSION_REF = "o".repeat(32)

export function renderWithApi(ui: ReactElement, table: MockTable = {}) {
  sessionStorage.clear()
  sessionStorage.setItem("cargolint.session", SESSION_REF)
  resetClient()
  resetQueries()
  const mock = mockApi({ "GET /api/health": json(health), ...table })
  const client = createQueryClient()
  const wrap = (element: ReactElement) => (
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <UnsentInputProvider>{element}</UnsentInputProvider>
      </TooltipProvider>
    </QueryClientProvider>
  )
  const utils = render(wrap(ui))
  return { mock, client, ...utils, rerender: (next: ReactElement) => utils.rerender(wrap(next)) }
}
