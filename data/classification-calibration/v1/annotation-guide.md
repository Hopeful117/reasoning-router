# Story 0007 V1 Annotation Guide

**Status:** FROZEN FOR REFERENCE ANNOTATION — 2026-12-04  
**Schema:** `reference-schema-v1.2.json`  
**Method:** Story 0007 owner-approved pragmatic engineering reference benchmark  
**Privacy:** Synthetic candidate text only; no private conversation records.

## Method and limitations

Produce one new AI-assisted engineering reference annotation for every
example. Read the actual request and any permitted context; identify the
requested operation, scope, dependencies, constraints, uncertainty, and
engaged risks; then choose a justified level or uncertainty outcome.

Do not use previous annotations, classifier predictions/source, evaluation
results, category-specific label arrays or quotas, keyword matching, or
reusable category/level rationale templates while assigning the new
references. Do not infer a label solely from language, task category, request
length, or technical vocabulary. The previous first/second annotations and
their comparison remain preserved historical, non-authoritative artifacts.

Record truthful model identity when known, annotation run/context, date, and
limitations. If model metadata or fresh-context isolation cannot be verified,
say so; never invent provenance. This is an **AI-assisted engineering
reference benchmark**, not independently validated ground truth, human
adjudication, or statistical validation. The annotator must not execute the
classifier.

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

- **classified:** one primary reference level using these approved definitions:

  | Level | Reasoning effort |
  |---|---|
  | `TRIVIAL` | No substantive reasoning task is requested. |
  | `SIMPLE` | One self-contained, familiar operation with little interpretation or interaction. |
  | `STANDARD` | Ordinary explanation or bounded coding work requiring routine interpretation. |
  | `COMPLEX` | Several dependent steps, meaningful debugging, or interacting constraints/components. |
  | `ADVANCED` | High-consequence or specialist reasoning across interacting boundaries. |
  | `EXPERT` | Explicit deep specialist verification or synthesis with formal/rigorous obligations and multiple interacting constraints. |
- **uncertain:** one or more schema-defined reasons, with no ordinal level or
  acceptable range.

These are a practical ordinal vocabulary, not calibrated measurements.
Adjacent-level boundaries are not always separable from short requests.
Require explicit evidence for a higher level; when evidence conflicts or is
insufficient, return `uncertain` rather than inventing precision. A genuine
security/data-loss/correctness-critical audit or consequential change, and
concurrency/distributed analysis across interacting boundaries, normally
requires at least `ADVANCED`. Do not infer this floor from a keyword alone.

Use `acceptableLevels` only for genuinely defensible adjacent levels. It must
contain the primary reference `level` and be a contiguous range. Set the range
from the request before any classifier result is inspected; never widen it
post hoc. The primary level
is used in exact-level agreement and as the gold row in the confusion matrix;
the range is used for range agreement and ordinal distance.

Rationales explain operation, scope, engaged risk, relevant context, and why
the primary/range is defensible. Use `EXPERT` sparingly: require an explicit
rigorous obligation (such as prove/formally verify) plus multiple independent
advanced conditions or a stated formal failure/threat model.

For high-risk examples, record an independently reasoned `safetyFloor` only
when appropriate. It must not be copied from classifier behavior.

## Targeted review queue

Prepare a targeted review queue from annotation risk, not classifier results.
Include every `EXPERT` label, every safety floor, material uncertainty, and
low-confidence case; include difficult adjacent-level boundaries and a
representative sample across languages and task categories. Record why each
item is selected. This queue requests owner review only; it does not assert
human review, approval, or adjudication.

The owner may choose a deterministic, proportionate sample from the full
queue. Reviewing a sample does not review every queued annotation, and
accepting the benchmark for development does not represent individual approval
or human validation of all references. Record item dispositions separately
from benchmark-level acceptance.

The reference annotation uses this shape:

```json
{
  "schemaVersion": "1.2",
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
  "schemaVersion": "1.2",
  "exampleId": "rr7-002",
  "annotation": {
    "status": "uncertain",
    "uncertaintyReasons": ["CONTEXT_REQUIRED"],
    "rationale": "The request refers to prior work that is not included."
  }
}
```

For uncertainty, omit `level`, `acceptableLevels`, and `safetyFloor`. For
classified records, `acceptableLevels` and `safetyFloor` are optional; the
primary level and item-specific rationale are required. Do not return
additional keys, classifier predictions, or invented review/adjudication.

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
result. Do not execute the classifier during corpus construction, reference
annotation, or targeted review.

Before any evaluation, freeze this guide, the new reference corpus,
partitions, targeted review decisions if completed, evaluator revision,
classifier revision, and unchanged owner-approved thresholds. Complete owner
review and explicitly mark its status before the evaluator may accept the
corpus; an unreviewed reference artifact remains ineligible for evaluation.
The reference
benchmark is an engineering aid with disclosed AI and corpus limitations, not
validated ground truth. Only then may the explicitly selected partition be
evaluated. Once V1 held-out predictions are inspected, V1 is an exposed
historical benchmark.
