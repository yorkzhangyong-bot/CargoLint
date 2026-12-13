// Every contract fixture assigned to its wire type (tasks T031; research R-05): the type check fails when a hand-written
// type of src/api/types.ts disagrees with what the API answers today (the fixtures are tests/web/fixtures.py's).
import { describe, expect, it } from "vitest"

import type { ConfirmRefused, CostView, DataView, Detail, EmailView, Health, JobView, LineDetail, LinesView, Origins, QualityView, RulesView, SessionView } from "./types"
import costChecked from "@/test/fixtures/cost.checked.json"
import costEmpty from "@/test/fixtures/cost.empty.json"
import data from "@/test/fixtures/data.json"
import detailAccepted from "@/test/fixtures/detail.accepted.json"
import detailAcceptedtaric from "@/test/fixtures/detail.accepted_taric.json"
import detailAcceptedtaricLevelCn8 from "@/test/fixtures/detail.accepted_taric.level-cn8.json"
import detailAcceptedtaricLevelTaric10 from "@/test/fixtures/detail.accepted_taric.level-taric10.json"
import detailCn8error from "@/test/fixtures/detail.cn8_error.json"
import detailCn8missing from "@/test/fixtures/detail.cn8_missing.json"
import detailCn8pending from "@/test/fixtures/detail.cn8_pending.json"
import detailCn8pendingPicked from "@/test/fixtures/detail.cn8_pending.picked.json"
import detailCn8question from "@/test/fixtures/detail.cn8_question.json"
import detailCovered from "@/test/fixtures/detail.covered.json"
import detailEditedeverflagged from "@/test/fixtures/detail.edited_ever_flagged.json"
import detailEditedneverflagged from "@/test/fixtures/detail.edited_never_flagged.json"
import detailFailed from "@/test/fixtures/detail.failed.json"
import detailFirmstopword from "@/test/fixtures/detail.firm_stop_word.json"
import detailHs6override from "@/test/fixtures/detail.hs6_override.json"
import detailHs6overridecn8 from "@/test/fixtures/detail.hs6_override_cn8.json"
import detailHs6veto from "@/test/fixtures/detail.hs6_veto.json"
import detailHs6vetoHs6Second from "@/test/fixtures/detail.hs6_veto.hs6-second.json"
import detailIcs2term from "@/test/fixtures/detail.ics2_term.json"
import detailNocandidate from "@/test/fixtures/detail.no_candidate.json"
import detailPending from "@/test/fixtures/detail.pending.json"
import detailReady from "@/test/fixtures/detail.ready.json"
import detailReadynotloaded from "@/test/fixtures/detail.ready_not_loaded.json"
import detailReadytaric from "@/test/fixtures/detail.ready_taric.json"
import detailReadytoaccept from "@/test/fixtures/detail.ready_to_accept.json"
import detailReview from "@/test/fixtures/detail.review.json"
import detailReviewHs6Empty from "@/test/fixtures/detail.review.hs6-empty.json"
import detailReviewHs6Second from "@/test/fixtures/detail.review.hs6-second.json"
import detailReviewHs6Typed from "@/test/fixtures/detail.review.hs6-typed.json"
import detailSent from "@/test/fixtures/detail.sent.json"
import detailTaricmany from "@/test/fixtures/detail.taric_many.json"
import detailTaricmissing from "@/test/fixtures/detail.taric_missing.json"
import detailTariconetd from "@/test/fixtures/detail.taric_one_td.json"
import detailTaricquestion from "@/test/fixtures/detail.taric_question.json"
import detailTarictwo from "@/test/fixtures/detail.taric_two.json"
import detailTarictwoHs6Typed from "@/test/fixtures/detail.taric_two.hs6-typed.json"
import detailTarictwoPicked from "@/test/fixtures/detail.taric_two.picked.json"
import detailUnreadable from "@/test/fixtures/detail.unreadable.json"
import detailVagueapart from "@/test/fixtures/detail.vague_apart.json"
import detailVagueclose from "@/test/fixtures/detail.vague_close.json"
import detailVaguehigh from "@/test/fixtures/detail.vague_high.json"
import emailEn from "@/test/fixtures/email.en.json"
import emailZh from "@/test/fixtures/email.zh.json"
import health from "@/test/fixtures/health.json"
import jobDone from "@/test/fixtures/job.done.json"
import jobFailed from "@/test/fixtures/job.failed.json"
import jobQueuedCross from "@/test/fixtures/job.queued-cross.json"
import jobRunning from "@/test/fixtures/job.running.json"
import linesEmpty from "@/test/fixtures/lines.empty.json"
import linesSample from "@/test/fixtures/lines.sample.json"
import linesStates from "@/test/fixtures/lines.states.json"
import origins from "@/test/fixtures/origins.json"
import qualityEmpty from "@/test/fixtures/quality.empty.json"
import qualityRows from "@/test/fixtures/quality.rows.json"
import refusalLocked from "@/test/fixtures/refusal.locked.json"
import refusalPassword from "@/test/fixtures/refusal.password.json"
import refusalReplace from "@/test/fixtures/refusal.replace.json"
import refusalSession from "@/test/fixtures/refusal.session.json"
import refusalWait from "@/test/fixtures/refusal.wait.json"
import rulesSession from "@/test/fixtures/rules.session.json"
import rulesShipment from "@/test/fixtures/rules.shipment.json"
import sessionChecked from "@/test/fixtures/session.checked.json"
import sessionEmpty from "@/test/fixtures/session.empty.json"
import sessionQueued from "@/test/fixtures/session.queued.json"
import sessionRunning from "@/test/fixtures/session.running.json"

export const FEATURE = "039"

const typed: Array<[string, unknown]> = [
  ["cost.checked", costChecked satisfies CostView],
  ["cost.empty", costEmpty satisfies CostView],
  ["data", data satisfies DataView],
  ["detail.accepted", detailAccepted satisfies LineDetail],
  ["detail.accepted_taric", detailAcceptedtaric satisfies LineDetail],
  ["detail.accepted_taric.level-cn8", detailAcceptedtaricLevelCn8 satisfies LineDetail],
  ["detail.accepted_taric.level-taric10", detailAcceptedtaricLevelTaric10 satisfies LineDetail],
  ["detail.cn8_error", detailCn8error satisfies LineDetail],
  ["detail.cn8_missing", detailCn8missing satisfies LineDetail],
  ["detail.cn8_pending", detailCn8pending satisfies LineDetail],
  ["detail.cn8_pending.picked", detailCn8pendingPicked satisfies LineDetail],
  ["detail.cn8_question", detailCn8question satisfies LineDetail],
  ["detail.covered", detailCovered satisfies LineDetail],
  ["detail.edited_ever_flagged", detailEditedeverflagged satisfies LineDetail],
  ["detail.edited_never_flagged", detailEditedneverflagged satisfies LineDetail],
  ["detail.failed", detailFailed satisfies LineDetail],
  ["detail.firm_stop_word", detailFirmstopword satisfies LineDetail],
  ["detail.hs6_override", detailHs6override satisfies LineDetail],
  ["detail.hs6_override_cn8", detailHs6overridecn8 satisfies LineDetail],
  ["detail.hs6_veto", detailHs6veto satisfies LineDetail],
  ["detail.hs6_veto.hs6-second", detailHs6vetoHs6Second satisfies LineDetail],
  ["detail.ics2_term", detailIcs2term satisfies LineDetail],
  ["detail.no_candidate", detailNocandidate satisfies LineDetail],
  ["detail.pending", detailPending satisfies LineDetail],
  ["detail.ready", detailReady satisfies LineDetail],
  ["detail.ready_not_loaded", detailReadynotloaded satisfies LineDetail],
  ["detail.ready_taric", detailReadytaric satisfies LineDetail],
  ["detail.ready_to_accept", detailReadytoaccept satisfies LineDetail],
  ["detail.review", detailReview satisfies LineDetail],
  ["detail.review.hs6-empty", detailReviewHs6Empty satisfies LineDetail],
  ["detail.review.hs6-second", detailReviewHs6Second satisfies LineDetail],
  ["detail.review.hs6-typed", detailReviewHs6Typed satisfies LineDetail],
  ["detail.sent", detailSent satisfies LineDetail],
  ["detail.taric_many", detailTaricmany satisfies LineDetail],
  ["detail.taric_missing", detailTaricmissing satisfies LineDetail],
  ["detail.taric_one_td", detailTariconetd satisfies LineDetail],
  ["detail.taric_question", detailTaricquestion satisfies LineDetail],
  ["detail.taric_two", detailTarictwo satisfies LineDetail],
  ["detail.taric_two.hs6-typed", detailTarictwoHs6Typed satisfies LineDetail],
  ["detail.taric_two.picked", detailTarictwoPicked satisfies LineDetail],
  ["detail.unreadable", detailUnreadable satisfies LineDetail],
  ["detail.vague_apart", detailVagueapart satisfies LineDetail],
  ["detail.vague_close", detailVagueclose satisfies LineDetail],
  ["detail.vague_high", detailVaguehigh satisfies LineDetail],
  ["email.en", emailEn satisfies EmailView],
  ["email.zh", emailZh satisfies EmailView],
  ["health", health satisfies Health],
  ["job.done", jobDone satisfies JobView],
  ["job.failed", jobFailed satisfies JobView],
  ["job.queued-cross", jobQueuedCross satisfies JobView],
  ["job.running", jobRunning satisfies JobView],
  ["lines.empty", linesEmpty satisfies LinesView],
  ["lines.sample", linesSample satisfies LinesView],
  ["lines.states", linesStates satisfies LinesView],
  ["origins", origins satisfies Origins],
  ["quality.empty", qualityEmpty satisfies QualityView],
  ["quality.rows", qualityRows satisfies QualityView],
  ["refusal.locked", refusalLocked satisfies Detail],
  ["refusal.password", refusalPassword satisfies Detail],
  ["refusal.replace", refusalReplace satisfies ConfirmRefused],
  ["refusal.session", refusalSession satisfies Detail],
  ["refusal.wait", refusalWait satisfies Detail],
  ["rules.session", rulesSession satisfies RulesView],
  ["rules.shipment", rulesShipment satisfies RulesView],
  ["session.checked", sessionChecked satisfies SessionView],
  ["session.empty", sessionEmpty satisfies SessionView],
  ["session.queued", sessionQueued satisfies SessionView],
  ["session.running", sessionRunning satisfies SessionView],
]

describe("the wire types (FR-035, SC-004)", () => {
  it("hold every contract fixture", () => {
    expect(typed).toHaveLength(68)
    for (const [, value] of typed) expect(value).toBeTruthy()
  })
})
