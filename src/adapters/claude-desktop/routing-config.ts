import { DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT, type AnthropicModelID } from "../../core/anthropic-profile-policy.ts"
import type { RoutingConfig } from "./turn-correlation.ts"

/** `userConfig` field per routing target (Story 0014 D4). Every target is off unless set to `true`. */
export const TARGET_OPTION_FIELDS: Readonly<Record<AnthropicModelID, string>> = {
  "claude-haiku-5-5": "enableHaiku55",
  "claude-sonnet-5-5": "enableSonnet55",
  "claude-opus-5-5": "enableOpus55",
}
export const CONTEXT_LIMIT_FIELD = "modelSwitchContextLimit"
const MAX_CONTEXT_LIMIT = 1_000_000

/** Validates the engine-supplied plugin options at the adapter boundary; anything malformed is off or default. */
export function routingConfigFromOptions(options: unknown): RoutingConfig {
  const values = typeof options === "object" && options !== null ? (options as Record<string, unknown>) : {}
  const enabledTargets = new Set<string>()
  for (const [model, field] of Object.entries(TARGET_OPTION_FIELDS)) if (values[field] === true) enabledTargets.add(model)
  const limit = values[CONTEXT_LIMIT_FIELD]
  const contextLimit =
    typeof limit === "number" && Number.isInteger(limit) && limit >= 0 && limit <= MAX_CONTEXT_LIMIT
      ? limit
      : DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT
  return { enabledTargets, contextLimit }
}
