/**
 * Story 0016 / ADR 0002 decision 1: import boundaries between shared task understanding, provider
 * policy, and platform adapters, plus a provider-identifier check for task modules. Uses a plain
 * specifier scan (no dependency); a negative control proves the checker can fail.
 */
import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
import test from "node:test"

const ROOT = resolve(import.meta.dirname, "..")

const TASK = new Set([
  "src/core/classification.ts",
  "src/core/language-gate.ts",
  "src/core/task-assessment.ts",
  "src/core/semantic-assessment.ts",
  "src/core/semantic-activation.ts",
])
const NEUTRAL = new Set(["src/core/mode-policy.ts", "src/core/routing-observation.ts"])
const OPENAI_POLICY = new Set([
  "src/core/routing-policy.ts",
  "src/core/advisor-policy.ts",
  "src/core/openai-advisor-catalog.ts",
])
const ANTHROPIC_POLICY = new Set(["src/core/anthropic-effort-policy.ts", "src/core/anthropic-profile-policy.ts"])
const PROVIDER_IDENTIFIER = /claude-|gpt-|openai|anthropic|fable/iu

function sourceFiles(directory: string): string[] {
  return readdirSync(join(ROOT, directory), { withFileTypes: true }).flatMap((entry) => {
    const path = `${directory}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.(?:ts|cts|mts|cjs|mjs)$/u.test(entry.name) ? [path] : []
  })
}

/** Repository-relative targets of every relative static, dynamic, side-effect, or `require` import. */
function importTargets(file: string, source: string): string[] {
  const pattern = /\bfrom\s+["']([^"']+)["']|\bimport\s*\(\s*["']([^"']+)["']\s*\)|^\s*import\s+["']([^"']+)["']|\brequire\(\s*["']([^"']+)["']\s*\)/gmu
  const targets: string[] = []
  for (const match of source.matchAll(pattern)) {
    const specifier = match[1] ?? match[2] ?? match[3] ?? match[4]!
    if (!specifier.startsWith(".")) continue
    targets.push(relative(ROOT, resolve(ROOT, dirname(file), specifier)).replaceAll("\\", "/"))
  }
  return targets
}

/** Boundary violations for one source file. */
function violations(file: string, source: string): string[] {
  const found: string[] = []
  for (const target of importTargets(file, source)) {
    if (TASK.has(file) && !TASK.has(target)) found.push(`task module ${file} imports ${target}`)
    if (file.startsWith("src/core/") && target.startsWith("src/adapters/")) found.push(`core ${file} imports adapter ${target}`)
    if (OPENAI_POLICY.has(file) && ANTHROPIC_POLICY.has(target)) found.push(`${file} imports another provider's ${target}`)
    if (ANTHROPIC_POLICY.has(file) && OPENAI_POLICY.has(target)) found.push(`${file} imports another provider's ${target}`)
    if (file.startsWith("src/adapters/opencode/") && target.startsWith("src/adapters/claude-desktop/")) found.push(`${file} imports ${target}`)
    if (file.startsWith("src/adapters/claude-desktop/") && target.startsWith("src/adapters/opencode/")) found.push(`${file} imports ${target}`)
  }
  if (TASK.has(file) && PROVIDER_IDENTIFIER.test(source)) found.push(`task module ${file} contains a provider or model identifier`)
  return found
}

test("every core module is classified as task understanding, neutral, or provider policy", () => {
  for (const file of sourceFiles("src/core")) {
    assert.ok(
      TASK.has(file) || NEUTRAL.has(file) || OPENAI_POLICY.has(file) || ANTHROPIC_POLICY.has(file),
      `${file} must be classified in tests/architecture-boundaries.test.ts`,
    )
  }
})

test("task understanding, provider policy, and adapters respect their import boundaries", () => {
  const all = [...sourceFiles("src/core"), ...sourceFiles("src/adapters")]
  assert.ok(all.length > 10)
  const found = all.flatMap((file) => violations(file, readFileSync(join(ROOT, file), "utf8")))
  assert.deepEqual(found, [])
})

test("negative control: the boundary checker reports violations", () => {
  assert.equal(violations("src/core/classification.ts", `import { x } from "../adapters/opencode/index.ts"`).length, 2)
  assert.equal(violations("src/core/task-assessment.ts", `import { y } from "./routing-policy.ts"`).length, 1)
  assert.equal(violations("src/core/task-assessment.ts", `export const target = "claude-opus-5-5"`).length, 1)
  assert.equal(violations("src/core/anthropic-profile-policy.ts", `import { z } from "./advisor-policy.ts"`).length, 1)
  assert.equal(violations("src/adapters/claude-desktop/register.ts", `const m = require("../opencode/tui.ts")`).length, 1)
  assert.deepEqual(violations("src/core/routing-policy.ts", `import type { A } from "./classification.ts"`), [])
})
