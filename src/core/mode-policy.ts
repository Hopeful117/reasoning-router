export type ReasoningMode = "auto" | "advisor" | "manual"

export function parseModeArgument(input: unknown): ReasoningMode | undefined {
  if (typeof input !== "string") return undefined

  const argument = input.trim()
  if (argument === "auto" || argument === "advisor" || argument === "manual") return argument
  return undefined
}

export function modeFromStoredMode(mode: unknown): ReasoningMode {
  return mode === "auto" || mode === "advisor" ? mode : "manual"
}

export function shouldRoute(mode: unknown): boolean {
  return mode === "auto"
}
