import { DEFAULT_MODEL_SWITCH_CONTEXT_LIMIT, type AnthropicModelID } from "../../core/anthropic-profile-policy.ts"
import type { RoutingConfig } from "./turn-correlation.ts"

/** `userConfig` field per routing target (Story 0014 D4). Every target is off unless set to `true`. */
export const TARGET_OPTION_FIELDS: Readonly<Record<AnthropicModelID, string>> = {
  "claude-haiku-5-5": "enableHaiku55",
  "claude-sonnet-5-5": "enableSonnet55",
  "claude-sonnet-5-6": "enableSonnet56",
  "claude-opus-5-5": "enableOpus55",
  "claude-opus-5-6": "enableOpus56",
}
export const CONTEXT_LIMIT_FIELD = "modelSwitchContextLimit"
/** Story 0035 O-5: SHADOW observation is off unless the owner enables it. */
export const SEMANTIC_SHADOW_FIELD = "semanticShadow"
/** Story 0044: a candidate's higher demand reaches routing only when the owner enables it. */
export const SEMANTIC_ROUTING_FIELD = "semanticRouting"
const MAX_CONTEXT_LIMIT = 1_000_000

/** Story 0035: only an explicit `true` enables SHADOW; anything else is off. */
export function semanticShadowFromOptions(options: unknown): boolean {
  return typeof options === "object" && options !== null && (options as Record<string, unknown>)[SEMANTIC_SHADOW_FIELD] === true
}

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
  return { enabledTargets, contextLimit, semanticRouting: values[SEMANTIC_ROUTING_FIELD] === true }
}
