import assert from "node:assert/strict"
import test from "node:test"
import plugin, {
  applyReasoningOverride,
  OVERRIDE_EFFORT,
  SUPPORTED_EFFORTS,
  TARGET_MODEL_ID,
  TARGET_PROVIDER_ID,
} from "../src/adapters/opencode/reasoning-override.ts"

const selectedModel = { providerID: TARGET_PROVIDER_ID, id: TARGET_MODEL_ID }

test("overrides an eligible model and preserves identity and unrelated options", () => {
  const options = { reasoningEffort: "medium", temperature: 0.25, custom: { keep: true } }
  const model = { ...selectedModel }

  assert.equal(applyReasoningOverride(model, options), true)
  assert.equal(options.reasoningEffort, OVERRIDE_EFFORT)
  assert.deepEqual(options, {
    reasoningEffort: OVERRIDE_EFFORT,
    temperature: 0.25,
    custom: { keep: true },
  })
  assert.deepEqual(model, selectedModel)
})

test("overrides when the host leaves effort unset", () => {
  const options: { reasoningEffort?: unknown; temperature: number } = { temperature: 0.25 }
  assert.equal(applyReasoningOverride(selectedModel, options), true)
  assert.equal(options.reasoningEffort, OVERRIDE_EFFORT)
  assert.equal(options.temperature, 0.25)
})

test("leaves unsupported providers and models unchanged", () => {
  for (const model of [
    { providerID: "openrouter", id: TARGET_MODEL_ID },
    { providerID: TARGET_PROVIDER_ID, id: "another-model" },
  ]) {
    const options = { reasoningEffort: "medium", temperature: 0.25 }
    const before = structuredClone(options)
    assert.equal(applyReasoningOverride(model, options), false)
    assert.deepEqual(options, before)
  }
})

test("leaves unknown or unsupported existing effort values unchanged", () => {
  for (const reasoningEffort of ["experimental", "minimal", 3, null]) {
    const options = { reasoningEffort, temperature: 0.25 }
    const before = structuredClone(options)
    assert.equal(applyReasoningOverride(selectedModel, options), false)
    assert.deepEqual(options, before)
  }
  assert.ok(SUPPORTED_EFFORTS.includes("medium"))
  assert.ok(SUPPORTED_EFFORTS.includes("high"))
})

test("plugin registers only the primary context hook and fails open on hook errors", async () => {
  const hooks: string[] = []
  let callback: ((request: {
    model: typeof selectedModel
    options: { reasoningEffort: unknown; temperature: number }
  }) => void) | undefined
  await plugin.setup({
    session: {
      hook: async (name: string, fn: typeof callback) => {
        hooks.push(name)
        callback = fn
        return { dispose: async () => undefined }
      },
    },
  } as never)

  assert.deepEqual(hooks, ["context"])
  assert.ok(callback)

  const request = {
    model: { ...selectedModel, variant: "medium" },
    options: { reasoningEffort: "medium", temperature: 0.25 },
  }
  callback({ ...request, messages: [{ text: "sensitive prompt sentinel" }] } as never)
  assert.equal(request.options.reasoningEffort, OVERRIDE_EFFORT)
  assert.equal(request.options.temperature, 0.25)

  const throwingOptions = Object.defineProperty({}, "reasoningEffort", {
    get() {
      throw new Error("synthetic hook failure")
    },
  })
  assert.doesNotThrow(() => callback?.({ model: selectedModel, options: throwingOptions as never }))
})
