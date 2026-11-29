# Roadmap

Phases express direction, not a promise or schedule. Each implementation phase requires scope and acceptance criteria before work begins.

| Phase | Status | Intent |
|---|---|---|
| 0 — Feasibility investigation | Completed; CONDITIONAL GO | Preliminary investigation reported native hook feasibility with important unresolved questions. The original report could not be recovered for this repository; see [feasibility note](feasibility/README.md). |
| 1 — Project bootstrap | Current | Establish the public repository, governance baseline, documentation, and validation workflow. |
| 2 — Native reasoning override proof of concept | PARTIAL PASS — ACCEPTED | Owner-led diagnostics confirmed the OpenAI-direct GPT-6 Luna `session.context` hook and `medium` → `high` request-option mutation. Serialization, provider acceptance, actual reasoning behavior, and full Code Mode runtime compatibility remain outstanding. |
| 3 — Reasoning classification engine ([Story 0002](stories/0002-deterministic-reasoning-classification-engine.md)) | ACCEPTED WITH DOCUMENTED LIMITATIONS; integration authorized | Six provider-independent levels, separate uncertain result, bounded FR/EN/context-aware deterministic classifier. Per-turn reuse is deferred pending lifecycle/privacy design. No provider mapping or runtime routing is implemented. |
| 4 — Adaptive reasoning routing ([Story 0003 proposal](stories/0003-adaptive-reasoning-routing.md)) | Gate 1 proposal | Connect Story 0002 classification to Story 0001's native OpenCode override with capability-aware mapping, fail-open behavior, and a bounded turn-lifecycle design. No implementation is authorized. |
| 5 — Real-world calibration | Future | Evaluate quality, latency, token consumption, and engineering outcomes using an agreed method. |
| 6 — Future extensions | Exploratory | Potential Claude Code support, richer classification, adaptive escalation, or native UI. No commitment. |

Completion of a phase does not imply measured benefits unless those benefits have been evaluated and documented.
