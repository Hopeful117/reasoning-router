// $.state contract of the Reasoning Router mod (Stories 0013 and 0014). Values are prompt-free.
export type RouterMode = 'manual' | 'advisor' | 'auto'

export type RouterModel = 'claude-haiku-5-5' | 'claude-sonnet-5-5' | 'claude-sonnet-5-6' | 'claude-opus-5-5' | 'claude-opus-5-6'
export type RouterEffort = 'low' | 'medium' | 'high' | 'xhigh'
export type RouterPreserveReason =
  | 'NATIVE_MODEL_UNSUPPORTED'
  | 'NATIVE_EFFORT_UNKNOWN'
  | 'EXPLICIT_MAX'
  | 'ALREADY_MATCHING'
  | 'EFFORT_ONLY_UNQUALIFIED'

export type RouterTurnSummary = {
  modeAtStart: 'advisor' | 'auto'
  eligibility:
    | 'ELIGIBLE'
    | 'NO_ADMISSION'
    | 'AMBIGUOUS_ASSOCIATION'
    | 'UNQUALIFIED_ORIGIN'
    | 'QUEUED_OR_DELIVERED'
    | 'META_OR_COMMAND'
    | 'TEXT_CHANGED'
    | 'CONTINUATION'
  abstention?: 'NON_TEXT_CONTENT' | 'EXPLICIT_EFFORT_REQUEST' | 'UNCERTAIN' | 'INVALID_CLASSIFICATION'
  level?: 'TRIVIAL' | 'SIMPLE' | 'STANDARD' | 'COMPLEX' | 'ADVANCED' | 'EXPERT'
  confidence?: 'MEDIUM' | 'HIGH'
  recommendedModel?: RouterModel
  recommendedEffort?: RouterEffort
  targetEffort?: RouterEffort
  decision?: 'PROFILE' | 'EFFORT_ONLY' | 'PRESERVE'
  decisionReason?: RouterPreserveReason
  blocked?: 'TARGET_NOT_ENABLED' | 'TARGET_UNAVAILABLE' | 'SERVER_TOOL_SEEN' | 'CONTEXT_UNKNOWN' | 'CONTEXT_ABOVE_LIMIT'
  nativeModel?: string
  nativeEffort?: string
  requestedModel?: RouterModel
  requestedEffort?: RouterEffort
  contextEstimateAtDecision?: number
  stepsSeen: number
  stepsOverridden: number
  lastStep?: 'OVERRIDE_REQUESTED' | 'MODEL_CHANGED' | 'FALLBACK_OBSERVED' | RouterPreserveReason
  ended?: 'answer' | 'aborted' | 'error' | 'refusal' | 'unknown'
  answeringModel?: string
  stepsWithUsage?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  correlation?: 'in-flight' | 'queued'
  session?: {
    modelSwitchTurns: number
    effortOnlyTurns: number
    cacheCreationOnSwitchTurns: number
    cacheCreationOnOtherTurns: number
    unavailableTargets: string[]
  }
}

export type RouterProbeResult = {
  originKind: string
  isMeta: boolean
  hasAttachments: boolean
}

declare module 'claude-code' {
  interface PluginState {
    'reasoning-router': {
      mode: RouterMode
      latest: RouterTurnSummary | null
      probe: RouterProbeResult | null
      isProbeArmed: boolean
      section: 'overview' | 'efficiency' | 'activity'
    }
  }
}
