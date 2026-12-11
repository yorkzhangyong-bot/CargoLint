# Specification Quality Checklist: API Layer over the Check Flow

**Purpose**: Validate specification completeness and quality before proceeding to planning
**Created**: 2026-12-11
**Feature**: [spec.md](../spec.md)

## Content Quality

- [x] No implementation details (languages, frameworks, APIs)
- [x] Focused on user value and business needs
- [x] Written for non-technical stakeholders
- [x] All mandatory sections completed

## Requirement Completeness

- [x] No [NEEDS CLARIFICATION] markers remain
- [x] Requirements are testable and unambiguous
- [x] Success criteria are measurable
- [x] Success criteria are technology-agnostic (no implementation details)
- [x] All acceptance scenarios are defined
- [x] Edge cases are identified
- [x] Scope is clearly bounded
- [x] Dependencies and assumptions identified

## Feature Readiness

- [x] All functional requirements have clear acceptance criteria
- [x] User scenarios cover primary flows
- [x] Feature meets measurable outcomes defined in Success Criteria
- [x] No implementation details leak into specification

## Notes

- Validation run 1 (2026-12-11): all items pass. Validation run 2 (2026-12-11, after the author's clarify answers
  and the answers to the plan's questions): all items pass; the sections touched were the Clarifications, FR-003,
  FR-017, FR-027, FR-030, FR-031, the new FR-035 and SC-011, SC-010 and the Assumptions. Validation run 3
  (2026-12-11, after the spec review of round 1 and the author's decisions on it): all items pass; the sections
  touched were User Stories 2 and 6, the Edge Cases, FR-001 to FR-005, FR-007, FR-008, FR-011, FR-013 to FR-015,
  FR-017 to FR-022, FR-024, FR-027 to FR-032, FR-035, the new FR-036 and SC-012, the Key Entities, SC-002, SC-003,
  SC-006 to SC-011 and the Assumptions; the process-wide check slot, the moved rules and the transport caps are
  product behaviour the clerk's representative can verify, not implementation detail. Validation run 4 (2026-12-11,
    after the spec review of round 2): all items pass; the sections touched were the Edge Cases, FR-004, FR-007,
  FR-011, FR-013, FR-014, FR-027, FR-028, FR-032 and FR-035. Validation run 5 (2026-12-11, after the spec review of
  round 3): all items pass; the sections touched were the Edge Cases, FR-007, FR-011, FR-013, FR-014, FR-015, FR-028,
  SC-007 and SC-011. Validation run 6 (2026-12-11, after the narrow spec review of round 4): all items pass; the
  sections touched were the Edge Cases and FR-007 (a check that fails to start frees the slot), and the re-wrapped
  paragraphs of FR-007, FR-011, FR-013, FR-015, FR-028 and SC-007.
- The feature is itself a programmatic interface, so the spec speaks of sessions, jobs, requests and refusals; it
  names no framework, path or status code (those are the plan's and the contract's). FastAPI appears only in the
  author's input and in the Background, where the plan's Complexity Tracking entry is announced. As in features 006
  to 026, the spec names the product's own settings (`CARGOLINT_APP_PASSWORD`, `OPENROUTER_API_KEY`), its named caps
  (`MAX_DESC_CHARS`, `MAX_LINES`), the modules it wraps (the store, the view, the jobs module) and the sample file:
  the product's contract with the author, not a choice of language or framework.
- The five clarify questions (the password gate, the queue, the reply path, the deletion, the text-input format) were
  answered by the author on 2026-12-11 and are recorded in the Clarifications; the plan's four questions (the session
  design, the moved shipment-opening function, the live smoke with its cap, $0.03 since the review of round 1, host
  and port) are answered in the plan. No marker is left in the text.
- The readers are the author, the stage 2 frontend's builder and the course evaluators; the domain terms (HS-6, CN-8,
  TARIC-10, EBTI ruling, the vote, the floor) are the clerk's own vocabulary and are explained in the Background.
