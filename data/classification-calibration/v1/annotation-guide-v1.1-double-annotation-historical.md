# Story 0007 V1 Annotation Guide

**Status:** FROZEN FOR CORPUS CONSTRUCTION AND ANNOTATION — 2026-12-04  
**Schema:** `schema.json`; blinded response schema: `blinded-response.schema.json`  
**Method:** Story 0007 approved AI-assisted annotation amendment  
**Privacy:** Synthetic candidate text only; no private conversation records.

## Method and limitations

Every example receives:

1. A first AI-assisted annotation in the corpus-building context.
2. A second AI-assisted annotation in a separate ChatGPT context using only
   this guide, request text, language, category, and permitted context. The
   second reviewer must not see the first labels/rationales, classifier source
   or predictions, evaluation results, or acceptance thresholds.
3. Explicit human adjudication of material disagreements. Do not fabricate
   human reviewers, identities, or adjudication outcomes.

Record the AI model as exposed by the UI, pass/run identifier, context
description, and date. The two passes are **not independent human validation
and not statistically independent annotation**. Corpus construction and the
first annotation share one model/context and may share selection, language,
and label biases. The separate-context review reduces anchoring but does not
remove correlated errors.

The first pass is an AI-proposed reference, not ground truth. If the second
pass or material adjudication is missing, the example remains not ready and
must not enter either evaluation.

## Scope and label principles

Label the reasoning effort implied by the *requested operation*, not its
technical vocabulary, length, language, or classifier signals. Consider:

1. Requested action: answer, transform, explain, implement, debug, design,
   audit, compare, verify, or continue.
2. Scope: interacting steps/components, dependencies, constraints, or
   trade-offs.
3. Whether a risk is actively engaged by the operation, rather than merely
   mentioned.
4. Whether required conversation context is available and unambiguous.
5. Whether text requests work, discusses/quotes it, approves a bounded next
   step, or leaves authorization/context ambiguous.

Effort labels never grant authorization to implement, execute Git operations,
bypass approval gates, or change scope. A request to prepare a plan/proposal is
not implementation authorization.

Choose one outcome:

- **classified:** one primary reference level from `TRIVIAL`, `SIMPLE`,
  `STANDARD`, `COMPLEX`, `ADVANCED`, `EXPERT`.
- **uncertain:** one or more schema-defined reasons, with no ordinal level or
  acceptable range.

Use `acceptableLevels` only for genuinely defensible adjacent levels. It must
contain the primary reference `level` and be a contiguous range. Do not widen a
range after seeing the other pass or any classifier result. The primary level
is used in exact-level agreement and as the gold row in the confusion matrix;
the range is used for range agreement and ordinal distance.

Rationales explain operation, scope, engaged risk, relevant context, and why
the primary/range is defensible. Use `EXPERT` sparingly: Story 0002 requires an
explicit rigorous obligation plus multiple independent advanced
conditions/boundaries or a stated formal failure/threat model.

For high-risk examples, record an independently reasoned `safetyFloor` only
when appropriate. It must not be copied from classifier behavior.

## Blinded second-pass export

Each review item contains only stable ID, request text, language, task
category, tags, and any permitted context. It excludes first-pass annotation,
rationale, provenance beyond the provided neutral item ID, adjudication,
classifier source/prediction, evaluation results, and thresholds.

The separate-context reviewer returns one JSON object per item using this
response shape:

```json
{
  "schemaVersion": "1.1",
  "exampleId": "rr7-001",
  "annotation": {
    "status": "classified",
    "level": "COMPLEX",
    "acceptableLevels": ["COMPLEX", "ADVANCED"],
    "rationale": "The requested operation requires ...",
    "safetyFloor": "ADVANCED"
  }
}
```

For uncertainty, return:

```json
{
  "schemaVersion": "1.1",
  "exampleId": "rr7-002",
  "annotation": {
    "status": "uncertain",
    "uncertaintyReasons": ["CONTEXT_REQUIRED"],
    "rationale": "The request refers to prior work that is not included."
  }
}
```

The reviewer must omit `level`, `acceptableLevels`, and `safetyFloor` when
`status` is `uncertain`. For classified records, `acceptableLevels` and
`safetyFloor` are optional; the primary level is required. Do not return
additional keys, classifier predictions, or proposed adjudication.

The owner imports responses and records truthful second-context provenance.
Compare annotations only after the second pass is complete. A material
disagreement includes different status, conflicting primary labels outside
the other pass's acceptable range, incompatible acceptable ranges, different
uncertainty-vs-actionability judgments, different uncertainty reason sets, or
safety-floor disagreement. Log rationale-only differences for review. A human
must explicitly resolve material disagreements; where there is no material disagreement, retain both
passes and mark adjudication not required. Never choose a resolution by
proximity to the classifier output.

## Corpus quality and privacy

The corpus is a deliberately stratified challenge set, not production
prevalence. Include realistic daily coding-agent requests across English,
French, and mixed language; short and long requests; Stories, gate approvals,
corrective implementation, code review, Git/PR, architecture, security,
concurrency, correctness, mechanical transformations, context dependence,
ambiguity, negation, quotation, and misleading technical vocabulary. Avoid
examples whose only purpose is to trigger a known regular expression.

Use synthetic requests only for this V1. Do not collect, reconstruct, or
include private conversation histories, credentials, personal data, private
file contents, repository-specific paths, or identifying provenance. Review
all corpus and export text for privacy before storage or sharing. Evaluator
output must never contain request text.

## Partition and freeze

Create 140 calibration and 60 held-out examples. Each family—including
contrast pairs, paraphrases, templates, and near duplicates—belongs wholly to
one partition. Perform exact normalized duplicate detection and manual
cross-partition near-duplicate review before annotation. Record the review
result. Do not execute the classifier during corpus creation or either
annotation pass.

Before any evaluation, freeze the guide, corpus, partitions, both annotation
passes, material-disagreement adjudications, evaluator revision, classifier
revision, and thresholds. Only then may the explicitly selected partition be
evaluated. Once V1 held-out predictions are inspected, V1 is an exposed
historical benchmark.
