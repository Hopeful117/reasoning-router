// $.state contract of the Reasoning Router mod (Story 0013). Values are prompt-free.
export type RouterMode = 'manual' | 'advisor' | 'auto'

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
  targetEffort?: 'low' | 'medium' | 'high' | 'xhigh'
  stepsSeen: number
  stepsOverridden: number
  lastStep?:
    | 'OVERRIDE_REQUESTED'
    | 'ALREADY_MATCHING'
    | 'MODEL_CHANGED'
    | 'NATIVE_EFFORT_UNKNOWN'
    | 'EXPLICIT_MAX'
    | 'MODE_CHANGED'
  ended?: 'answer' | 'aborted' | 'error' | 'refusal' | 'unknown'
  answeringModel?: string
  stepsWithUsage?: number
  cacheReadTokens?: number
  cacheCreationTokens?: number
  correlation?: 'in-flight' | 'queued'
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
    }
  }
}
