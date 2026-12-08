import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import test from "node:test"

test("README accurately describes the released Claude Desktop package and the unreleased OpenCode adapter", async () => {
  const readme = await readFile(new URL("../README.md", import.meta.url), "utf8")
  assert.match(readme, /Stories 0002–0004 implement/)
  assert.match(readme, /The plugin is not permanently installed/)
  assert.match(readme, /success notifications failed/)
  assert.match(readme, /TUI plugin activation is blocked/)
  assert.match(readme, /Claude Code/)
  assert.match(readme, /first package released/)
  assert.match(readme, /Claude Desktop plugin 0\.2\.0/)
  assert.match(readme, /not on npm or a public marketplace/)
})

test("feasibility documentation preserves the report recovery limitation", async () => {
  const note = await readFile(new URL("../docs/feasibility/README.md", import.meta.url), "utf8")
  assert.match(note, /could not be recovered/)
  assert.match(note, /not runtime validation/)
})
