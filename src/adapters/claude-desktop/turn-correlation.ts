import { assessTask, type TaskAssessment } from "../../core/task-assessment.ts"
import type { ConversationLayers } from "./session-context.ts"
import { isAnthropicEffort, type AnthropicTargetEffort } from "../../core/anthropic-effort-policy.ts"
import {
  DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT,
  decideAnthropicProfile,
  decideRaisedProfile,
  recommendAnthropicProfile,
  resolveTierVersion,
  type AnthropicModelID,
  type AnthropicProfile,
  type AnthropicProfileDecision,
  type AnthropicProfileRecommendation,
  type ModelSwitchBlock,
  type ProfilePreserveReason,
} from "../../core/anthropic-profile-policy.ts"
import type { ReasoningMode } from "../../core/mode-policy.ts"
import type { ContextMessage, ReasoningLevel } from "../../core/classification.ts"
import { raiseDemand } from "../../core/semantic-assessment.ts"
import type { SemanticTurnSummary } from "./semantic-shadow.ts"
import type { ReasoningDemand } from "../../core/task-assessment.ts"
import {
  emptySessionStats,
  foldObservation,
  type CompletionStatus,
  type GapBucket,
  type SessionStats,
  type TransitionClass,
  type TurnObservation,
} from "../../core/routing-observation.ts"

/**
 * Story 0024 Increment 1: the answering-model sequence of completed main-loop turns. Model IDs only.
 * `broken` follows a manual turn or a reset: the sequence cannot be known across it.
 */
type SequenceCarry = { answered: string | undefined; beforeAnswered: string | undefined }

const FIVE_MINUTES_MS = 5 * 60_000
const ONE_HOUR_MS = 60 * 60_000

/** Story 0023: per-turn observation facts that are not part of the display summary. Numbers and flags only. */
type ObservationAccumulator = {
  input: number
  output: number
  usedSteps: Set<number>
  duplicates: number
  answeredSeen: boolean
}

/**
 * Story 0013 Section 5.1 / D2 (owner decision 2026-12-08, option a): `composer` and `sdk` are
 * qualified. The Q4 probe showed Desktop composer prompts arrive as `sdk`; app-generated Desktop
 * deliveries may share that origin and be indistinguishable from typed prompts (accepted caveat).
 */
export const QUALIFIED_ORIGINS: ReadonlySet<string> = new Set(["composer", "sdk"])
/** Section 5 amendment (0.1.3): a queued admission stays correlatable for at most this long. */
export const ADMISSION_TTL_MS = 60_000

export type IneligibleReason =
  | "NO_ADMISSION"
  | "AMBIGUOUS_ASSOCIATION"
  | "UNQUALIFIED_ORIGIN"
  | "QUEUED_OR_DELIVERED"
  | "META_OR_COMMAND"
  | "TEXT_CHANGED"
  | "CONTINUATION"

export type AbstentionReason = "NON_TEXT_CONTENT" | "EXPLICIT_EFFORT_REQUEST" | "UNCERTAIN" | "INVALID_CLASSIFICATION"

export type StepPreserveReason =
  | ProfilePreserveReason
  | "MODEL_CHANGED"
  | "FALLBACK_OBSERVED"

export type TurnDecisionKind = "PROFILE" | "EFFORT_ONLY" | "PRESERVE"

/** Volatile, process-local session counters for cache observation (Story 0014 Section 9). */
export type SessionCounters = {
  modelSwitchTurns: number
  effortOnlyTurns: number
  cacheCreationOnSwitchTurns: number
  cacheCreationOnOtherTurns: number
  unavailableTargets: string[]
}

/** Coarse, prompt-free turn summary: the only decision data that leaves this module. */
export type TurnSummary = {
  modeAtStart: Exclude<ReasoningMode, "manual">
  eligibility: "ELIGIBLE" | IneligibleReason
  abstention?: AbstentionReason
  level?: ReasoningLevel
  confidence?: "MEDIUM" | "HIGH"
  /** Story 0021 D7: the assessment's reasoning demand behind the recommendation (an enum, never text). */
  reasoningDemand?: ReasoningDemand
  /** Story 0021 recommended profile. */
  recommendedModel?: AnthropicModelID
  recommendedEffort?: AnthropicTargetEffort
  /** Opus effort for the same demand: the effort-only fallback target (Story 0021 D5). */
  targetEffort?: AnthropicTargetEffort
  /** Decided at the turn's first main-loop step; for ADVISOR, what AUTO would have done. */
  decision?: TurnDecisionKind
  decisionReason?: ProfilePreserveReason
  blocked?: ModelSwitchBlock
  nativeModel?: string
  nativeEffort?: string
  requestedModel?: AnthropicModelID
  requestedEffort?: AnthropicTargetEffort
  contextEstimateAtDecision?: number
  stepsSeen: number
  stepsOverridden: number
  lastStep?: "OVERRIDE_REQUESTED" | StepPreserveReason
  ended?: "answer" | "aborted" | "error" | "refusal" | "unknown"
  /** Volatile per-turn observation: the model the API reported and cache token sums. */
  answeringModel?: string
  stepsWithUsage?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  /** Story 0024 Increment 1: relation of this turn's answering model to the previous observed turn's. */
  transition?: TransitionClass
  /** Story 0024 Increment 1: time since the previous main-loop turn completed. */
  gap?: GapBucket
  firstTurn?: boolean
  /** Story 0024 Increment 1: a main-conversation compaction was observed since the previous main-loop turn. */
  compacted?: boolean
  /** Story 0017 D8: availability of the conversation layer used; never its content. */
  conversation?: "provided" | "partial" | "unavailable"
  /** How the admission was matched: while `prompt.submit` was pending, or after it queued. */
  correlation?: "in-flight" | "queued"
  /** Story 0035: a finite outcome and dimension-level comparison. Only `demandRaise` below can affect routing. */
  semantic?: SemanticTurnSummary
  /** Story 0044: present when `semanticRouting` applied the candidate's higher demand to this turn. */
  demandRaise?: DemandRaise
  session?: SessionCounters
}

/** Story 0044: the deterministic values a raise replaced. The raised ones are the turn's own recommendation. */
export type DemandRaise = {
  fromDemand: ReasoningDemand
  fromProfile: AnthropicProfile
  /** The raise would have led to a less capable model on this turn, so the deterministic decision was used. */
  withheld?: true
}

type TurnRecord = TurnSummary & {
  turnId: string
  /** Story 0044: the recommendation without the candidate, kept only for a raised turn. */
  deterministic?: Extract<AnthropicProfileRecommendation, { kind: "recommend" }>
  recommendation?: Extract<AnthropicProfileRecommendation, { kind: "recommend" }>
  pinned?: AnthropicProfileDecision
  stepModel?: unknown
  stopped: boolean
}

type Slot = {
  owner: symbol
  digest: string
  status: "candidate" | "ambiguous" | "rejected"
  reason?: IneligibleReason
  hasAttachments: boolean
  admittedAt: number
  queued: boolean
}

/** How `prompt.submit`'s `next` settled: the prompt entered or queued, a hook dropped it, or it failed. */
export type AdmissionOutcome = "entered" | "dropped" | "failed"

export type AdmissionInput = {
  text: unknown
  originKind: unknown
  isMeta: unknown
  command: unknown
  turnId: unknown
  hasAttachments: boolean
  mode: ReasoningMode
  now: number
}

export type StepInput = {
  turnId: unknown
  agentId: unknown
  model: unknown
  effort: unknown
}

export type StepDecision =
  | { kind: "override"; model?: AnthropicModelID; effort: AnthropicTargetEffort }
  | { kind: "pass" }

/** Owner configuration (Story 0014 D3/D4), validated by the adapter from `userConfig`. */
export type RoutingConfig = {
  enabledTargets: ReadonlySet<string>
  contextLimit: number
  /** Story 0044: absent or false keeps the candidate out of routing. */
  semanticRouting?: boolean
}

export const DEFAULT_ROUTING_CONFIG: RoutingConfig = {
  enabledTargets: new Set(),
  contextLimit: DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT,
}

const encoder = new TextEncoder()
const ULTRATHINK = /(^|[^\p{L}\p{N}_])ultrathink($|[^\p{L}\p{N}_])/iu
const MAX_MODEL_ID_LENGTH = 128

export async function digestText(text: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text)))
  let hex = ""
  for (const byte of bytes) hex += byte.toString(16).padStart(2, "0")
  return hex
}

/**
 * Bounded, process-local correlation between one human prompt admission and one main-loop
 * turn (Story 0013 Section 5, amended for 0.1.3), and the Story 0014 per-turn profile decision.
 * Holds at most one digest, never prompt text. A turn is eligible only when its text digest equals
 * a single unambiguous, unexpired admission; any doubt yields an ineligible record, so requests
 * are preserved. Session state beyond the records is numbers and model IDs only.
 */
export class TurnCorrelator {
  private slot: Slot | undefined
  private readonly records = new Map<string, TurnRecord>()
  private readonly config: RoutingConfig
  private readonly unavailable = new Set<string>()
  private contextEstimate: number | undefined
  private serverToolSeen = false
  private counters = zeroCounters()
  /** Story 0023: opt-in, volatile observation. Undefined while observation is off (the default). */
  private stats: SessionStats | undefined
  private readonly accumulators = new Map<string, ObservationAccumulator>()
  /** Story 0025 Increment C: turn start times for the observed duration; kept out of the display summary. */
  private readonly startTimes = new Map<string, number>()
  /** Story 0025 Increment D: the latest completed main-loop turns, newest first; bounded, volatile, prompt-free. */
  private readonly recent: TurnSummary[] = []
  /** Story 0024 Increment 1: undefined before the first main-loop turn of the session. */
  private carry: SequenceCarry | "broken" | undefined
  private lastCompletedAt: number | undefined
  private compactionPending = false

  constructor(config: RoutingConfig = DEFAULT_ROUTING_CONFIG) {
    this.config = config
  }

  /**
   * Returns a settle function to call when `prompt.submit`'s `next` settles. On the Desktop SDK
   * host `next` can resolve when the prompt is queued, before `turn.start`, so an entered
   * candidate stays correlatable until consumed, superseded, expired, or reset.
   */
  async admit(input: AdmissionInput): Promise<(outcome: AdmissionOutcome) => void> {
    if (input.mode === "manual" || typeof input.text !== "string") return noop
    this.expire(input.now)
    if (this.slot !== undefined) {
      this.slot.status = "ambiguous"
      delete this.slot.reason
      return noop
    }
    const owner = Symbol("admission")
    const reason = admissionRejection(input)
    const slot: Slot = {
      owner,
      digest: "",
      status: reason === undefined ? "candidate" : "rejected",
      hasAttachments: input.hasAttachments,
      admittedAt: input.now,
      queued: false,
      ...(reason === undefined ? {} : { reason }),
    }
    this.slot = slot
    try {
      slot.digest = await digestText(input.text)
    } catch {
      slot.status = "ambiguous"
    }
    return (outcome) => {
      if (this.slot?.owner !== owner) return
      if (outcome !== "entered" || this.slot.status !== "candidate") {
        this.slot = undefined
        return
      }
      this.slot.queued = true
    }
  }

  /** Classifies once per eligible main-loop turn. Returns undefined when not tracked. */
  async startTurn(input: {
    turnId: unknown
    agentId: unknown
    text: unknown
    mode: ReasoningMode
    now: number
    /** Story 0017: read only for an eligible, correlated, text-only turn, right before assessment. */
    readConversation?: () => Promise<ConversationLayers>
    /** Story 0035: awaited after the deterministic assessment and before the primary decision is pinned. Only a higher demand may reach routing, and only with `semanticRouting` (Story 0044). */
    shadow?: ((input: { text: string; messages: readonly ContextMessage[] | undefined; assessment: TaskAssessment }) => Promise<SemanticTurnSummary>) | undefined
  }): Promise<TurnSummary | undefined> {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return undefined
    const compacted = this.compactionPending
    this.compactionPending = false
    // Only one main-loop turn runs at a time: an older incomplete record is abandoned (Story 0023: counted as unknown).
    this.finishUnfinished()
    if (input.mode === "manual") {
      // Story 0024: an unobserved turn breaks the answering-model sequence and the gap.
      this.carry = "broken"
      this.lastCompletedAt = undefined
      return undefined
    }
    const firstTurn = this.carry === undefined
    const record: TurnRecord = {
      turnId: input.turnId,
      modeAtStart: input.mode,
      eligibility: "NO_ADMISSION",
      stepsSeen: 0,
      stepsOverridden: 0,
      stopped: false,
      gap: gapBucket(this.lastCompletedAt, input.now),
      ...(firstTurn ? { firstTurn: true } : {}),
      ...(compacted ? { compacted: true } : {}),
    }
    this.records.set(input.turnId, record)
    this.accumulators.set(input.turnId, { input: 0, output: 0, usedSteps: new Set(), duplicates: 0, answeredSeen: false })
    if (Number.isFinite(input.now)) this.startTimes.set(input.turnId, input.now)
    if (typeof input.text !== "string" || input.text.length === 0) {
      record.eligibility = "CONTINUATION"
      return summarize(record)
    }
    this.expire(input.now)
    const slot = this.slot
    if (slot === undefined) return summarize(record)
    // Consumed by this main-loop turn whatever the outcome: it can never correlate another.
    this.slot = undefined
    if (slot.status === "ambiguous" || slot.digest === "") {
      record.eligibility = "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    let digest: string
    try {
      digest = await digestText(input.text)
    } catch {
      record.eligibility = "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    if (digest !== slot.digest) {
      record.eligibility = slot.status === "candidate" ? "TEXT_CHANGED" : "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    record.correlation = slot.queued ? "queued" : "in-flight"
    if (slot.status === "rejected") {
      record.eligibility = slot.reason ?? "AMBIGUOUS_ASSOCIATION"
      return summarize(record)
    }
    record.eligibility = "ELIGIBLE"
    if (slot.hasAttachments) {
      record.abstention = "NON_TEXT_CONTENT"
      return summarize(record)
    }
    if (ULTRATHINK.test(input.text)) {
      record.abstention = "EXPLICIT_EFFORT_REQUEST"
      return summarize(record)
    }
    let layers: ConversationLayers = { conversation: { availability: "unavailable" } }
    if (input.readConversation !== undefined) {
      try {
        layers = await input.readConversation()
      } catch {
        // Fail open: a failed read leaves the request layer alone.
        layers = { conversation: { availability: "unavailable" } }
      }
    }
    record.conversation = layers.conversation?.availability ?? "unavailable"
    const assessment = assessTask({ request: { text: input.text }, ...layers })
    if (input.shadow !== undefined) {
      const conversation = layers.conversation
      const messages = conversation?.availability === "provided" || conversation?.availability === "partial" ? conversation.value : undefined
      record.semantic = await input.shadow({ text: input.text, messages, assessment })
    }
    const deterministic = recommendAnthropicProfile(assessment)
    const candidateDemand = this.config.semanticRouting === true ? record.semantic?.candidateDemand : undefined
    const routed = candidateDemand === undefined ? assessment : raiseDemand(assessment, candidateDemand)
    let recommendation = deterministic
    if (routed !== assessment && deterministic.kind === "recommend") {
      const raised = recommendAnthropicProfile(routed)
      if (raised.kind === "recommend") {
        recommendation = raised
        record.deterministic = deterministic
        record.demandRaise = { fromDemand: deterministic.reasoningDemand, fromProfile: deterministic.profile }
      }
    }
    if (recommendation.kind === "abstain") {
      record.abstention = recommendation.reason
      return summarize(record)
    }
    record.recommendation = recommendation
    record.level = recommendation.level
    record.confidence = recommendation.confidence
    record.reasoningDemand = recommendation.reasoningDemand
    this.nameVersions(record, undefined)
    record.recommendedEffort = recommendation.profile.effort
    record.targetEffort = recommendation.fallbackEffort
    return summarize(record)
  }

  /**
   * Story 0014 Sections 6 and 8: the profile is decided at the turn's first main-loop step and
   * pinned, so the mode in force at turn start completes the turn (D6). Every later step reapplies
   * the same values because a rewrite lasts one step. A native model change, native `max`, or
   * unknown effort stops overriding for the rest of the turn.
   */
  step(input: StepInput): StepDecision {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return pass
    const record = this.records.get(input.turnId)
    if (record === undefined) return pass
    record.stepsSeen += 1
    if (record.eligibility !== "ELIGIBLE" || record.recommendation === undefined || record.stopped) return pass

    if (record.pinned === undefined) {
      record.pinned = this.decide(record, input)
      if (record.modeAtStart !== "auto") return pass
      if (record.pinned.kind === "preserve") return stop(record, record.pinned.reason)
    } else {
      if (record.modeAtStart !== "auto") return pass
      if (input.model !== record.stepModel) return stop(record, "MODEL_CHANGED")
    }

    if (!isAnthropicEffort(input.effort)) return stop(record, "NATIVE_EFFORT_UNKNOWN")
    if (input.effort === "max") return stop(record, "EXPLICIT_MAX")
    const pinned = record.pinned
    if (pinned.kind === "profile") return override(record, { kind: "override", model: pinned.model, effort: pinned.effort })
    if (pinned.kind === "effort-only") {
      if (input.effort === pinned.effort) {
        record.lastStep = "ALREADY_MATCHING"
        return pass
      }
      return override(record, { kind: "override", effort: pinned.effort })
    }
    return pass
  }

  /** Finalizes and deletes the main-loop record; returns its summary for display. */
  complete(input: { turnId: unknown; agentId: unknown; reason: unknown; now?: unknown }): TurnSummary | undefined {
    if (input.agentId !== undefined || typeof input.turnId !== "string") return undefined
    const record = this.records.get(input.turnId)
    if (record === undefined) return undefined
    this.records.delete(input.turnId)
    record.ended = isEndReason(input.reason) ? input.reason : "unknown"
    this.settleSequence(record)
    this.lastCompletedAt = typeof input.now === "number" && Number.isFinite(input.now) ? input.now : undefined
    const startedAt = this.startTimes.get(record.turnId)
    this.startTimes.delete(record.turnId)
    const durationMs =
      this.lastCompletedAt !== undefined && startedAt !== undefined && this.lastCompletedAt >= startedAt
        ? this.lastCompletedAt - startedAt
        : undefined
    const applied = record.modeAtStart === "auto" && record.stepsOverridden > 0
    const switched = applied && record.pinned?.kind === "profile"
    if (switched && (record.ended === "error" || record.ended === "refusal") && record.requestedModel !== undefined) {
      // A routed turn that failed or was refused: never request this target again this session (D5).
      this.unavailable.add(record.requestedModel)
    }
    if (switched) this.counters.modelSwitchTurns += 1
    else if (applied) this.counters.effortOnlyTurns += 1
    const creation = record.cacheCreationTokens ?? 0
    if (switched) this.counters.cacheCreationOnSwitchTurns += creation
    else this.counters.cacheCreationOnOtherTurns += creation
    record.session = this.sessionCounters()
    this.foldRecord(record, completionOf(record.ended), durationMs)
    const summary = summarize(record)
    this.recent.unshift({ ...summary })
    if (this.recent.length > RECENT_TURN_LIMIT) this.recent.length = RECENT_TURN_LIMIT
    return summary
  }

  /** Story 0025 Increment D: the latest completed turns, newest first. Cleared with the session. */
  get recentTurns(): readonly TurnSummary[] {
    return this.recent
  }

  /** Story 0023 opt-in observation. Turning it on starts from zero; turning it off clears the counters. */
  setObserving(on: boolean): void {
    this.stats = on ? emptySessionStats() : undefined
  }

  get observing(): boolean {
    return this.stats !== undefined
  }

  /** The current session's observation counters, or undefined while observation is off. */
  get observation(): SessionStats | undefined {
    return this.stats
  }

  /**
   * Records what the API reported for a main-loop step; never prompt content. Updates the context
   * estimate with the engine's own `context_tokens` formula, notes server-side tool use, and stops
   * a turn whose answering model is not the one it asked for.
   */
  observe(input: { turnId: unknown; agentId: unknown; index?: unknown; usage: unknown; serverToolUses?: unknown }): void {
    if (input.agentId !== undefined) return
    if (Array.isArray(input.serverToolUses) && input.serverToolUses.length > 0) this.serverToolSeen = true
    if (typeof input.usage !== "object" || input.usage === null) return
    const usage = input.usage as Record<string, unknown>
    if (typeof usage.input_tokens === "number" && Number.isFinite(usage.input_tokens)) {
      this.contextEstimate =
        tokenCount(usage.input_tokens) +
        tokenCount(usage.cache_read_input_tokens) +
        tokenCount(usage.cache_creation_input_tokens) +
        tokenCount(usage.output_tokens)
    }
    if (typeof input.turnId !== "string") return
    const record = this.records.get(input.turnId)
    if (record === undefined) return
    const accumulator = this.accumulators.get(input.turnId)
    // Story 0023: a step index reported twice is counted once (the duplicate is only a diagnostic).
    if (typeof input.index === "number" && accumulator !== undefined) {
      if (accumulator.usedSteps.has(input.index)) {
        accumulator.duplicates += 1
        return
      }
      accumulator.usedSteps.add(input.index)
    }
    const answering = typeof usage.model === "string" && usage.model.length <= MAX_MODEL_ID_LENGTH ? usage.model : undefined
    if (answering !== undefined) record.answeringModel = answering
    if (accumulator !== undefined) {
      accumulator.input += tokenCount(usage.input_tokens)
      accumulator.output += tokenCount(usage.output_tokens)
      if (answering !== undefined) accumulator.answeredSeen = true
    }
    record.stepsWithUsage = (record.stepsWithUsage ?? 0) + 1
    record.cacheReadTokens = (record.cacheReadTokens ?? 0) + tokenCount(usage.cache_read_input_tokens)
    record.cacheCreationTokens = (record.cacheCreationTokens ?? 0) + tokenCount(usage.cache_creation_input_tokens)
    if (record.modeAtStart !== "auto" || record.stopped || answering === undefined) return
    const expected =
      record.pinned?.kind === "profile" ? record.pinned.model : record.pinned?.kind === "effort-only" ? record.stepModel : undefined
    if (expected === undefined || answering === expected) return
    stop(record, "FALLBACK_OBSERVED")
    // The engine or provider answered with another model than the profile asked for (an availability
    // substitution, e.g. an `availableModels` restriction): treat the target as failed for the session (D5).
    if (record.pinned?.kind === "profile") this.unavailable.add(record.pinned.model)
  }

  reset(): void {
    this.slot = undefined
    this.records.clear()
    this.accumulators.clear()
    this.startTimes.clear()
    this.recent.length = 0
    this.stats = undefined
    this.unavailable.clear()
    this.contextEstimate = undefined
    this.serverToolSeen = false
    this.counters = zeroCounters()
    this.carry = undefined
    this.lastCompletedAt = undefined
    this.compactionPending = false
  }

  /** Story 0024 Increment 1: a main-conversation compaction, to be carried into the next main-loop turn. */
  noteCompaction(): void {
    this.compactionPending = true
  }

  /** Story 0023: an unfinished record that a new turn replaces is an unknown completion, never an interruption. */
  private finishUnfinished(): void {
    for (const record of this.records.values()) {
      this.settleSequence(record)
      this.foldRecord(record, "unknown")
    }
    this.records.clear()
    this.accumulators.clear()
    this.startTimes.clear()
  }

  private foldRecord(record: TurnRecord, completion: CompletionStatus, durationMs?: number): void {
    if (this.stats === undefined) {
      this.accumulators.delete(record.turnId)
      return
    }
    // Observation never affects routing or the response: a failure here drops only the counters.
    try {
      this.foldRecordInto(record, completion, this.stats, durationMs)
    } catch {
      this.stats = undefined
    }
    this.accumulators.delete(record.turnId)
  }

  private foldRecordInto(record: TurnRecord, completion: CompletionStatus, stats: SessionStats, durationMs: number | undefined): void {
    const accumulator = this.accumulators.get(record.turnId)
    const applied = record.stepsOverridden > 0
    const modelChange = applied && record.modeAtStart === "auto" && record.pinned?.kind === "profile"
    const reported = record.stepsWithUsage ?? 0
    const observation: TurnObservation = {
      correlated: record.correlation !== undefined,
      eligible: record.eligibility === "ELIGIBLE",
      applied,
      modelChange,
      effortOnly: applied && !modelChange,
      fallback: record.lastStep === "FALLBACK_OBSERVED",
      answeringModelUnavailable: reported > 0 && accumulator?.answeredSeen !== true,
      steps: { seen: record.stepsSeen, withUsage: reported, duplicates: accumulator?.duplicates ?? 0 },
      completion,
      transition: record.transition ?? "unknown",
      gap: record.gap ?? "unknown",
      firstTurn: record.firstTurn === true,
      compacted: record.compacted === true,
      ...(record.answeringModel === undefined ? {} : { answeringModel: record.answeringModel }),
      ...(durationMs === undefined ? {} : { durationMs }),
      ...(reported === 0
        ? {}
        : {
            usage: {
              input: accumulator?.input ?? 0,
              output: accumulator?.output ?? 0,
              cacheRead: record.cacheReadTokens ?? 0,
              cacheCreation: record.cacheCreationTokens ?? 0,
            },
          }),
    }
    foldObservation(stats, observation)
  }

  /** Test and status visibility into bounded state; contains no prompt-derived content. */
  get size(): { records: number; slotOpen: boolean } {
    return { records: this.records.size, slotOpen: this.slot !== undefined }
  }

  /**
   * Story 0024 Increment 1: classifies the turn's answering model against the previous observed turn's,
   * then advances the sequence. Runs whether or not observation is on, so enabling it mid-session is exact
   * from that point. Never affects routing.
   */
  private settleSequence(record: TurnRecord): void {
    const answered = record.answeringModel
    const prior = this.carry
    if (prior === undefined) record.transition = "none"
    else if (prior === "broken" || prior.answered === undefined || answered === undefined) record.transition = "unknown"
    else if (answered === prior.answered) record.transition = "preserved"
    else if (prior.beforeAnswered !== undefined && answered === prior.beforeAnswered) record.transition = "switch-back"
    else record.transition = "switch"
    this.carry = { answered, beforeAnswered: prior === undefined || prior === "broken" ? undefined : prior.answered }
  }

  /**
   * Story 0046: names the version of each recommended tier for display. Provisional at turn start, then
   * settled at the first step, once the native model is known, with the rule the decision itself uses.
   */
  private nameVersions(record: TurnRecord, nativeModel: unknown): void {
    if (record.recommendation === undefined) return
    const input = { nativeModel, enabledTargets: this.config.enabledTargets, unavailableTargets: this.unavailable }
    record.recommendedModel = resolveTierVersion(record.recommendation.profile.model, input)
    if (record.demandRaise === undefined) return
    const { fromProfile } = record.demandRaise
    record.demandRaise = { ...record.demandRaise, fromProfile: { ...fromProfile, model: resolveTierVersion(fromProfile.model, input) } }
  }

  private decide(record: TurnRecord, input: StepInput): AnthropicProfileDecision {
    const recommendation = record.recommendation
    if (recommendation === undefined) return { kind: "preserve", reason: "NATIVE_MODEL_UNSUPPORTED" }
    record.stepModel = input.model
    if (typeof input.model === "string") record.nativeModel = input.model.slice(0, MAX_MODEL_ID_LENGTH)
    if (isAnthropicEffort(input.effort)) record.nativeEffort = input.effort
    this.nameVersions(record, input.model)
    if (this.contextEstimate !== undefined) record.contextEstimateAtDecision = this.contextEstimate
    const decisionInput = {
      recommendation,
      nativeModel: input.model,
      nativeEffort: input.effort,
      enabledTargets: this.config.enabledTargets,
      unavailableTargets: this.unavailable,
      contextEstimate: this.contextEstimate,
      contextLimit: this.config.contextLimit,
      serverToolSeen: this.serverToolSeen,
    }
    let decision: AnthropicProfileDecision
    if (record.deterministic === undefined || record.demandRaise === undefined) {
      decision = decideAnthropicProfile(decisionInput)
    } else {
      const raised = decideRaisedProfile(decisionInput, record.deterministic)
      decision = raised.decision
      if (raised.withheld) record.demandRaise = { ...record.demandRaise, withheld: true }
    }
    if (decision.kind === "profile") {
      record.decision = "PROFILE"
      record.requestedModel = decision.model
      record.requestedEffort = decision.effort
    } else if (decision.kind === "effort-only") {
      record.decision = "EFFORT_ONLY"
      record.requestedEffort = decision.effort
    } else {
      record.decision = "PRESERVE"
      record.decisionReason = decision.reason
    }
    if (decision.kind !== "profile" && decision.blocked !== undefined) record.blocked = decision.blocked
    return decision
  }

  private sessionCounters(): SessionCounters {
    return { ...this.counters, unavailableTargets: [...this.unavailable].sort() }
  }

  private expire(now: number): void {
    const slot = this.slot
    if (slot === undefined) return
    if (!Number.isFinite(now) || !Number.isFinite(slot.admittedAt) || now < slot.admittedAt || now - slot.admittedAt > ADMISSION_TTL_MS) {
      this.slot = undefined
    }
  }
}

const noop = () => {}
/** Story 0025 Increment D: the bounded history size shown in the native pane. */
export const RECENT_TURN_LIMIT = 10
const pass: StepDecision = { kind: "pass" }

/** Story 0024 Increment 1: bucket of the wall-clock gap; unknown when either time is missing or non-monotonic. */
function gapBucket(from: number | undefined, to: number): GapBucket {
  if (from === undefined || !Number.isFinite(to) || to < from) return "unknown"
  const elapsed = to - from
  if (elapsed < FIVE_MINUTES_MS) return "under-5m"
  return elapsed <= ONE_HOUR_MS ? "5-60m" : "over-60m"
}

function zeroCounters(): Omit<SessionCounters, "unavailableTargets"> {
  return { modelSwitchTurns: 0, effortOnlyTurns: 0, cacheCreationOnSwitchTurns: 0, cacheCreationOnOtherTurns: 0 }
}

function stop(record: TurnRecord, reason: StepPreserveReason): StepDecision {
  record.stopped = true
  record.lastStep = reason
  return pass
}

function override(record: TurnRecord, decision: Extract<StepDecision, { kind: "override" }>): StepDecision {
  record.stepsOverridden += 1
  record.lastStep = "OVERRIDE_REQUESTED"
  return decision
}

function admissionRejection(input: AdmissionInput): IneligibleReason | undefined {
  if (input.isMeta !== undefined || input.command !== undefined) return "META_OR_COMMAND"
  if (input.turnId !== undefined) return "QUEUED_OR_DELIVERED"
  if (typeof input.originKind !== "string" || !QUALIFIED_ORIGINS.has(input.originKind)) return "UNQUALIFIED_ORIGIN"
  return undefined
}

function tokenCount(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0
}

function isEndReason(value: unknown): value is "answer" | "aborted" | "error" | "refusal" {
  return value === "answer" || value === "aborted" || value === "error" || value === "refusal"
}

/** Story 0023: maps the display end reason to the shared completion status. Absent means no completion event. */
function completionOf(ended: TurnSummary["ended"]): CompletionStatus {
  if (ended === "answer") return "answered"
  if (ended === "aborted") return "aborted"
  if (ended === "error") return "errored"
  if (ended === "refusal") return "refused"
  return "unknown"
}

function summarize(record: TurnRecord): TurnSummary {
  const { turnId: _turnId, recommendation: _recommendation, deterministic: _deterministic, pinned: _pinned, stepModel: _stepModel, stopped: _stopped, ...summary } = record
  return { ...summary }
}
