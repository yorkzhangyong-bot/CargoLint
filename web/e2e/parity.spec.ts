// The parity check (tasks T070; spec FR-043, SC-002): the sample invoice checked through the React UI against the
// Streamlit page's run of the same sample, which the global setup wrote to web/test-results/ (T026): each of the 12
// rows (route, chip word, status text, code, confidence), the three counts, the five settings both sides ran with, and
// every column of the downloaded CSV except the time-dependent ones named below.
import { readFile } from "node:fs/promises"
import { resolve } from "node:path"

import { checkSample, expect, test } from "./fixtures.ts"

export const FEATURE = "039"

const RESULTS = resolve(import.meta.dirname, "..", "test-results")

/** Columns that hold the time of the run: they differ between any two runs and are left out of the comparison. */
const TIME_COLUMNS = ["last_change"]

interface StreamlitRow { line_no: number; route: string; badge: string; status_text: string; code: string; confidence: string }
interface Baseline { lines: StreamlitRow[]; counts: Record<string, number>; settings: Record<string, unknown> }

async function readJson<T>(name: string): Promise<T> {
  return JSON.parse(await readFile(resolve(RESULTS, name), "utf8")) as T
}

/** RFC 4180 records: quoted fields may hold commas, doubled quotes and line breaks. */
function parseCsv(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let field = ""
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++ }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ",") { record.push(field); field = "" }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++
      record.push(field); records.push(record); record = []; field = ""
    } else field += c
  }
  if (field !== "" || record.length > 0) { record.push(field); records.push(record) }
  return records
}

function withoutTime(records: string[][]): string[][] {
  const keep = records[0].map((name, i) => (TIME_COLUMNS.includes(name) ? -1 : i)).filter((i) => i >= 0)
  return records.map((record) => keep.map((i) => record[i]))
}

test("the sample in React reads as in Streamlit: rows, counts, settings and the CSV (FR-043, SC-002)", async ({ page }) => {
  const streamlit = await readJson<Baseline>("streamlit-sample.json")
  const opening = await readJson<Record<string, unknown>>("offline-api-8010.json")
  expect(streamlit.settings).toEqual(opening)                              // both sides ran with the same five settings
  expect(Object.keys(opening)).toHaveLength(5)

  await page.goto("/")
  await checkSample(page)
  const rows = await page.getByTestId("line-row").evaluateAll((trs) => trs.map((tr) => {
    const chip = tr.querySelector('[data-testid="status-chip"]')
    const code = tr.querySelectorAll("td")[3].querySelectorAll("span")
    return {
      line_no: Number(tr.getAttribute("data-line-no")),
      route: tr.getAttribute("data-route"),
      badge: chip?.textContent?.trim(),
      status_text: chip?.getAttribute("title"),
      code: code[0]?.textContent,
      confidence: code[1]?.textContent,
    }
  }))
  expect(rows).toHaveLength(12)
  // The table shows the API's order (contracts/ui.md §6) and the baseline lists the lines by number: compared per line.
  expect(rows.sort((a, b) => a.line_no - b.line_no)).toEqual(streamlit.lines)

  await expect(page.getByTestId("card-ready")).toContainText(String(streamlit.counts.ready_to_accept))
  await expect(page.getByTestId("card-review")).toContainText(String(streamlit.counts.needs_review))
  await expect(page.getByTestId("card-ask")).toContainText(String(streamlit.counts.ask_shipper))

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByTestId("download-csv").click()])
  const react = await readFile((await download.path())!, "utf8")
  const reference = await readFile(resolve(RESULTS, "streamlit-sample.csv"), "utf8")
  expect(react.startsWith("﻿")).toBe(reference.startsWith("﻿"))
  const [reactRecords, referenceRecords] = [parseCsv(react.replace(/^﻿/, "")), parseCsv(reference.replace(/^﻿/, ""))]
  expect(reactRecords[0]).toEqual(referenceRecords[0])                     // the same columns in the same order
  expect(TIME_COLUMNS.every((name) => referenceRecords[0].includes(name))).toBe(true)
  expect(reactRecords).toHaveLength(13)
  expect(withoutTime(reactRecords)).toEqual(withoutTime(referenceRecords))
})
