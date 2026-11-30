export type ReasoningMode = "auto" | "manual"

export function parseModeArgument(input: unknown): ReasoningMode | undefined {
  if (typeof input !== "string") return undefined

  const argument = input.trim()
  if (argument === "auto" || argument === "manual") return argument
  return undefined
}

export function modeFromAutoMembership(isAuto: unknown): ReasoningMode {
  return isAuto === true ? "auto" : "manual"
}

export function shouldRoute(mode: unknown): boolean {
  return mode === "auto"
}
