#!/usr/bin/env bash
# Story 0044, Increment 2: one owner-run live check of `semanticRouting`, from inside a clone of the repository.
# At most 4 real requests and 3 Haiku calls, once, on the owner's Claude subscription. It loads the qualified
# build from a temporary folder with a dedicated sign-in, so the installed plugin, Claude Desktop and ~/.claude
# are not changed. Messages are in French, the owner's language.
set -euo pipefail

REPO=$(git rev-parse --show-toplevel)
COMMIT=fb463f307f0dfbd1b4580108d871e0170c57f6cc
BUNDLE_SHA256=972566a2724ac4eeda485be38d57341ce2c3a604537cd9a31864cc5342888474
REPORT="$HOME/.reasoning-router/rapport-essai-0044.txt"
export CLAUDE_CONFIG_DIR="$HOME/.reasoning-router/claude-login"
unset ANTHROPIC_API_KEY ANTHROPIC_AUTH_TOKEN ANTHROPIC_BASE_URL CLAUDE_CODE_OAUTH_TOKEN

if [ -e "$REPORT" ]; then echo "Arrêt : l'essai a déjà été lancé, voir $REPORT"; exit 1; fi

# Node 22.18 or later: the terminal's, else the latest one installed by nvm.
node_ok() { node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 22 || (a === 22 && b >= 18) ? 0 : 1)' 2>/dev/null; }
if ! node_ok; then
  latest=$(ls -d "$HOME"/.nvm/versions/node/*/bin 2>/dev/null | sort -V | tail -1 || true)
  PATH="${latest:-/nonexistent}:$PATH"
  node_ok || { echo "Arrêt : Node 22.18 ou plus récent est nécessaire (trouvé : $(node --version 2>/dev/null || echo aucun))"; exit 1; }
fi

# Claude Code: the terminal's, else a known installation, else the Claude app's own copy.
if [ -z "${CLAUDE_BIN:-}" ]; then
  CLAUDE_BIN=$(command -v claude || true)
  for candidate in "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" "$HOME"/.nvm/versions/node/*/bin/claude; do
    if [ -z "$CLAUDE_BIN" ] && [ -x "$candidate" ]; then CLAUDE_BIN=$candidate; fi
  done
  if [ -z "$CLAUDE_BIN" ]; then
    CLAUDE_BIN=$(find "$HOME/.config/Claude" -maxdepth 5 -path '*/claude-code/*' -name claude -type f -perm -u+x 2>/dev/null | sort -V | tail -1 || true)
  fi
fi
if [ -z "$CLAUDE_BIN" ]; then echo "Arrêt : Claude Code est introuvable sur cette machine. Aucun appel n'a été fait."; exit 1; fi
export CLAUDE_BIN
echo "Claude Code : $CLAUDE_BIN ($("$CLAUDE_BIN" --version))"
signed_in() { "$CLAUDE_BIN" auth status 2>/dev/null | grep -q '"authMethod": *"claude.ai"'; }
if ! signed_in; then
  echo "Connectez-vous avec votre compte Claude Pro dans la page qui s'ouvre."
  mkdir -p -m 700 "$CLAUDE_CONFIG_DIR"
  "$CLAUDE_BIN" auth login --claudeai || true
  signed_in || { echo "Arrêt : la connexion au compte Claude n'a pas abouti. Aucun appel n'a été fait."; exit 1; }
fi

T=$(mktemp -d)
trap 'rm -rf "$T"' EXIT
git clone -q "$(git -C "$REPO" remote get-url origin)" "$T/rr"
git -C "$T/rr" checkout -q "$COMMIT"
echo "Construction du plugin (aucun appel réel)…"
(cd "$T/rr" && npm ci --no-audit --no-fund --loglevel=error >/dev/null && npm run --silent build:claude >/dev/null) || { echo "Arrêt : la construction a échoué. Aucun appel n'a été fait."; exit 1; }
PLUGIN="$T/rr/dist/claude-desktop/reasoning-router"
echo "$BUNDLE_SHA256  $PLUGIN/hooks/register.js" | sha256sum -c --quiet || { echo "Arrêt : le code construit n'est pas celui qui a été testé."; exit 1; }
mkdir "$T/work"
cat > "$T/essai.mjs" <<'JS'
import { spawn } from "node:child_process"
const [plugin, cwd, rehearsal] = process.argv.slice(2)
// Variables of a surrounding Claude Code session can keep the plugin from loading.
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => name === "CLAUDE_CONFIG_DIR" || !/^(CLAUDE|ANTHROPIC)/.test(name)))
let api
if (rehearsal) {
  // An unloaded plugin would turn its commands into real requests, so loading is first proven on the local fake API.
  const { startFakeMessagesApi } = await import(rehearsal)
  api = await startFakeMessagesApi({ readmePath: cwd })
  Object.assign(env, { ANTHROPIC_BASE_URL: api.url, ANTHROPIC_API_KEY: "sk-ant-test-local-fake-key" })
}
const options = { enableHaiku55: true, enableSonnet55: true, enableOpus55: true, semanticRouting: true }
const settings = { pluginConfigs: { "reasoning-router": { options }, "reasoning-router@inline": { options } } }
const child = spawn(process.env.CLAUDE_BIN, [
  "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
  "--model", "claude-opus-5-5", "--effort", "medium", "--tools", "", "--no-session-persistence",
  "--plugin-dir", plugin, "--settings", JSON.stringify(settings),
], { cwd, env, stdio: ["pipe", "pipe", "inherit"] })
const events = []
let buffer = "", exited = false
child.on("close", () => { exited = true })
child.stdout.setEncoding("utf8").on("data", (chunk) => {
  buffer += chunk
  for (let end; (end = buffer.indexOf("\n")) >= 0; buffer = buffer.slice(end + 1)) {
    try { events.push({ at: Date.now(), ...JSON.parse(buffer.slice(0, end)) }) } catch { /* not JSON */ }
  }
})
const fail = (text) => { console.log(`Arrêt : ${text}`); child.kill(); process.exit(1) }
async function send(content) {
  const from = events.length, start = Date.now()
  child.stdin.write(`${JSON.stringify({ type: "user", message: { role: "user", content } })}\n`)
  for (;;) {
    const result = events.slice(from).find((e) => e.type === "result")
    if (result) return { start, result, events: events.slice(from) }
    if (exited) fail("Claude Code s'est fermé")
    if (Date.now() - start > 300_000) fail("pas de réponse en 5 minutes")
    await new Promise((done) => setTimeout(done, 20))
  }
}
const COMMAND = "/reasoning-router"
const status = async () => (await send(`${COMMAND} status`)).result.result ?? ""
await send(`${COMMAND} auto`)
const ready = await status()
if (!/mode: AUTO/.test(ready) || !/Semantic routing: on/.test(ready)) fail(`le plugin n'est pas prêt\n${ready}`)
if (rehearsal) {
  child.stdin.end()
  await api.close()
  process.exit(0)
}
for (const text of [
  "Bonjour",
  "Implement a function that returns the initials of a full name.",
  "Write a rate limiter that stays fair between customers when traffic comes in bursts.",
  "Implémente un planificateur qui place les réunions en tenant compte des fuseaux horaires et des changements d'heure.",
]) {
  const turn = await send(text)
  const first = turn.events.find((e) => e.type === "stream_event" && e.event?.type === "message_start")
  console.log(`\n=== ${text}`)
  console.log(`premier signe de réponse : ${first ? `${first.at - turn.start} ms` : "?"} ; total : ${turn.result.at - turn.start} ms ; erreur : ${turn.result.is_error}`)
  console.log(await status())
  if (turn.result.is_error) fail(`la demande a échoué : ${turn.result.result}`)
}
child.stdin.end()
JS
node "$T/essai.mjs" "$PLUGIN" "$T/work" "$T/rr/scripts/claude-desktop/fake-messages-api.mjs" || { echo "Aucun appel réel n'a été fait."; exit 1; }
echo "Essai réel, 4 demandes…"
CLAUDE_CODE_VERSION=$("$CLAUDE_BIN" --version)
{ echo "Claude Code $CLAUDE_CODE_VERSION"; node "$T/essai.mjs" "$PLUGIN" "$T/work"; } 2>&1 | tee "$REPORT" || {
  # Nothing was sent: the check may be started again.
  grep -q "^===" "$REPORT" || mv "$REPORT" "$REPORT.echec"
  exit 1
}
echo "Terminé. Rapport : $REPORT"
