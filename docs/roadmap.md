# Roadmap

Phases express direction, not a promise or schedule. Proposed refinements below are for owner review; each future implementation requires its own scope and explicit authorization.

| Phase | Status | Intent |
|---|---|---|
| 0 — Feasibility investigation | Completed; CONDITIONAL GO | Preliminary investigation reported native hook feasibility with important unresolved questions. The original report could not be recovered for this repository; see [feasibility note](feasibility/README.md). |
| 1 — Project bootstrap | Completed | Establish the public repository, governance baseline, documentation, and validation workflow. |
| 2 — Native reasoning override proof of concept ([Story 0001](stories/0001-opencode-native-reasoning-override-poc.md)) | PARTIAL PASS — ACCEPTED | Owner-led diagnostics confirmed the OpenAI-direct GPT-6 Luna `session.context` hook and `medium` → `high` request-option mutation. Serialization, provider acceptance, actual reasoning behavior, and full Code Mode runtime compatibility remain outstanding. |
| 3 — Reasoning classification engine ([Story 0002](stories/0002-deterministic-reasoning-classification-engine.md)) | ACCEPTED WITH DOCUMENTED LIMITATIONS | Six provider-independent levels, separate uncertain result, bounded FR/EN/context-aware deterministic classifier. Per-turn reuse is deferred. No real-world calibration is established. |
| 4 — Adaptive reasoning routing ([Story 0003](stories/0003-adaptive-reasoning-routing.md)) | ACCEPTED WITH DOCUMENTED LIMITATIONS | Exact-route catalog-backed six-level mapping and conservative primary-hook integration. Desktop registration/execution and option mutation/preservation were observed. Effective outgoing effort, serialization, provider acceptance, behavior, reliable follow-up exclusion, and Code Mode continuation behavior remain unverified or unevaluated. |
| 5 — AUTO / MANUAL controls ([Story 0004](stories/0004-auto-manual-controls.md)) | GATE 1 PROPOSAL — OWNER REVIEW | Investigate a supported OpenCode control that keeps users in charge of adaptive routing. No implementation authorized. |
| 6 — Conversation & Turn Awareness (proposed Story 0005) | Proposed for owner review | Investigate reliable current-user-turn identification, ordinary multi-message conversations, Code Mode continuations, and consistent per-turn routing where supported. Do not broaden eligibility or add reuse until separately approved. |
| 7 — Calibration & Real Usage (proposed Story 0006) | Proposed for owner review | Evaluate real-world classification quality and remaining effective-effort, serialization, and provider-validation gaps using an owner-approved method. No benefit or quality claim is implied. |
| 8 — OpenCode V1 | Proposed milestone | Define a future release milestone only after the preceding controls, lifecycle, and validation scope is approved and evidence gaps are addressed. This roadmap does not define release criteria. |
| 9 — Future Claude Code adapter | Exploratory proposal | Consider a separate future platform adapter after OpenCode scope is mature. No support, schedule, or implementation commitment. |

Roadmap refinement adding proposed Stories 0005/0006, OpenCode V1, and a future Claude Code adapter is **PROPOSED FOR OWNER REVIEW**, not an approved commitment. Completion of a phase does not imply measured benefits unless those benefits have been evaluated and documented.
