import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

test("README accurately describes the initial project status", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8")
  assert.match(readme, /Automatic reasoning routing is not implemented/)
  assert.match(readme, /Claude Code/)
  assert.match(readme, /not currently supported/)
})

test("feasibility documentation preserves the report recovery limitation", async () => {
  const note = await readFile(new URL("../docs/feasibility/README.md", import.meta.url), "utf8")
  assert.match(note, /could not be recovered/)
  assert.match(note, /not runtime validation/)
})
