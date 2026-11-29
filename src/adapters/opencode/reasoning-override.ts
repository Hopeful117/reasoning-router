import { Plugin } from "@opencode/plugin"

export const TARGET_PROVIDER_ID = "openai"
export const TARGET_MODEL_ID = "gpt-6-luna"
export const SUPPORTED_EFFORTS = ["none", "low", "medium", "high", "xhigh", "max"] as const
export type ReasoningEffort = (typeof SUPPORTED_EFFORTS)[number]
export const OVERRIDE_EFFORT: ReasoningEffort = "high"

export interface RequestOptions {
  reasoningEffort?: unknown
  [key: string]: unknown
}

export interface ModelRef {
  providerID: string
  id: string
  variant?: string | undefined
}

/** Mutates only the request-scoped effort when the selected target and current value are supported. */
export function applyReasoningOverride(model: ModelRef, options: RequestOptions): boolean {
  if (model.providerID !== TARGET_PROVIDER_ID || model.id !== TARGET_MODEL_ID) return false

  const current = options.reasoningEffort
  if (
    current !== undefined &&
    (typeof current !== "string" || !SUPPORTED_EFFORTS.includes(current as ReasoningEffort))
  ) {
    return false
  }

  options.reasoningEffort = OVERRIDE_EFFORT
  return true
}

export default Plugin.define({
  id: "reasoning-router",
  async setup(ctx) {
    await ctx.session.hook("context", (request) => {
      try {
        applyReasoningOverride(request.model, request.options)
      } catch {
        // Fail open: a hook failure must not abort or replace the host request.
      }
    })
  },
})
