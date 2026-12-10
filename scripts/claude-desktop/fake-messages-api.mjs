// Story 0013 qualification: a local stand-in for the Messages API. It answers with scripted
// responses (one Read tool call for prompts that name README.md, then text) and records every
// request body it receives, so the effort and model Claude Code actually serialized can be
// asserted. It never forwards anything anywhere. Node built-ins only.
import { createServer } from "node:http"

const encoder = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`

function lastUserContent(body) {
  const messages = Array.isArray(body?.messages) ? body.messages : []
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.role === "user") return messages[index].content
  }
  return undefined
}

function hasToolResult(content) {
  return Array.isArray(content) && content.some((block) => block?.type === "tool_result")
}

function textOf(content) {
  if (typeof content === "string") return content
  if (!Array.isArray(content)) return ""
  return content.map((block) => (block?.type === "text" ? block.text : "")).join("\n")
}

/** Chooses the scripted reply: a Read tool call once for README prompts, otherwise short text. */
export function scriptedReply(body, readmePath) {
  const content = lastUserContent(body)
  if (!hasToolResult(content) && /README\.md/.test(textOf(content))) {
    return { kind: "tool_use", name: "Read", input: { file_path: readmePath } }
  }
  return { kind: "text", text: "Scripted reply." }
}

const FAKE_THINKING = "Synthetic reasoning placeholder for qualification; not model output."

function streamReply(res, model, reply, delayMs, extraUsage) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" })
  const usage = { input_tokens: 12, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...extraUsage }
  const chunks = [encoder("message_start", { type: "message_start", message: { id: `msg_${Date.now()}`, type: "message", role: "assistant", model, content: [], stop_reason: null, stop_sequence: null, usage } })]
  if (reply.kind === "tool_use") {
    chunks.push(encoder("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "tool_use", id: `toolu_${Date.now()}`, name: reply.name, input: {} } }))
    chunks.push(encoder("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "input_json_delta", partial_json: JSON.stringify(reply.input) } }))
  } else {
    // Story 0037 §8: a thinking block precedes the text, as the live API emits it. Its content is
    // never read by the adapter; it only occupies a native row.
    chunks.push(encoder("content_block_start", { type: "content_block_start", index: 0, content_block: { type: "thinking", thinking: "", signature: "" } }))
    chunks.push(encoder("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "thinking_delta", thinking: FAKE_THINKING } }))
    chunks.push(encoder("content_block_delta", { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "fake-signature" } }))
    chunks.push(encoder("content_block_stop", { type: "content_block_stop", index: 0 }))
    chunks.push(encoder("content_block_start", { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } }))
    chunks.push(encoder("content_block_delta", { type: "content_block_delta", index: 1, delta: { type: "text_delta", text: reply.text } }))
    chunks.push(encoder("content_block_stop", { type: "content_block_stop", index: 1 }))
  }
  if (reply.kind === "tool_use") chunks.push(encoder("content_block_stop", { type: "content_block_stop", index: 0 }))
  chunks.push(encoder("message_delta", { type: "message_delta", delta: { stop_reason: reply.kind === "tool_use" ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } }))
  chunks.push(encoder("message_stop", { type: "message_stop" }))
  let index = 0
  const writeNext = () => {
    if (res.destroyed) return
    if (index >= chunks.length) return void res.end()
    res.write(chunks[index++])
    setTimeout(writeNext, delayMs)
  }
  writeNext()
}

function jsonReply(res, model, reply, extraUsage) {
  const content = reply.kind === "tool_use"
    ? [{ type: "tool_use", id: `toolu_${Date.now()}`, name: reply.name, input: reply.input }]
    : [{ type: "thinking", thinking: FAKE_THINKING, signature: "fake-signature" }, { type: "text", text: reply.text }]
  res.writeHead(200, { "content-type": "application/json" })
  res.end(JSON.stringify({ id: `msg_${Date.now()}`, type: "message", role: "assistant", model, content, stop_reason: reply.kind === "tool_use" ? "tool_use" : "end_turn", stop_sequence: null, usage: { input_tokens: 12, output_tokens: 5, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...extraUsage } }))
}

/**
 * Starts the server on 127.0.0.1 and an ephemeral port.
 * - `delayMs` slows streaming (for interruption).
 * - `usage` adds to the reported usage (for example a large cache read, for the context guard).
 * - `answerModel` reports another answering model than the request named (an availability fallback).
 * - `unavailableModels` answers 404 `not_found_error` for requests naming one of them.
 * Only the `anthropic-beta` header is recorded; credentials are never recorded.
 */
/** Story 0035: a SHADOW auxiliary request carries this prompt phrase; its synthetic markers script the reply. */
const SEMANTIC_PROMPT = "assess a coding-assistant task"
const SEMANTIC_SLOW_MS = 3500

function semanticText(body) {
  const text = textOf(lastUserContent(body))
  return text.includes(SEMANTIC_PROMPT) ? text : null
}

function semanticReplyText(text) {
  if (/SEM_MALFORMED/.test(text)) return "not json {"
  if (/SEM_LOWER/.test(text)) return JSON.stringify({ taskType: "fact", reasoningDemand: "minimal", scope: "single", risks: [], uncertainty: [] })
  return JSON.stringify({ taskType: "implement", reasoningDemand: "high", scope: "multistep", risks: ["security"], uncertainty: ["AMBIGUOUS_OPERATION"] })
}

export function startFakeMessagesApi({ readmePath, delayMs = 0, usage = {}, answerModel, unavailableModels = [] } = {}) {
  const requests = []
  const server = createServer((req, res) => {
    let raw = ""
    req.setEncoding("utf8")
    req.on("data", (chunk) => { raw += chunk })
    req.on("end", () => {
      let body
      try { body = raw ? JSON.parse(raw) : undefined } catch { body = undefined }
      const path = (req.url ?? "").split("?")[0]
      const beta = typeof req.headers["anthropic-beta"] === "string" ? req.headers["anthropic-beta"] : null
      requests.push({ method: req.method, path, body, beta, at: Date.now() })
      if (req.method === "POST" && path === "/v1/messages") {
        const requested = typeof body?.model === "string" ? body.model : "unknown"
        if (unavailableModels.includes(requested)) {
          requests[requests.length - 1].reply = "not_found"
          res.writeHead(404, { "content-type": "application/json" })
          return void res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: `model: ${requested}` } }))
        }
        const semantic = semanticText(body)
        if (semantic !== null) {
          requests[requests.length - 1].reply = "semantic"
          const respond = () => {
            if (res.destroyed) return
            if (/SEM_ERROR/.test(semantic)) {
              res.writeHead(500, { "content-type": "application/json" })
              return void res.end(JSON.stringify({ type: "error", error: { type: "api_error", message: "fake synthetic error" } }))
            }
            return jsonReply(res, requested, { kind: "text", text: semanticReplyText(semantic) }, usage)
          }
          return void (/SEM_SLOW/.test(semantic) ? setTimeout(respond, SEMANTIC_SLOW_MS) : respond())
        }
        const model = answerModel ?? requested
        const reply = scriptedReply(body, readmePath)
        requests[requests.length - 1].reply = reply.kind
        return body?.stream ? streamReply(res, model, reply, delayMs, usage) : jsonReply(res, model, reply, usage)
      }
      if (req.method === "POST" && path === "/v1/messages/count_tokens") {
        res.writeHead(200, { "content-type": "application/json" })
        return void res.end(JSON.stringify({ input_tokens: 12 }))
      }
      res.writeHead(404, { "content-type": "application/json" })
      res.end(JSON.stringify({ type: "error", error: { type: "not_found_error", message: "fake API: not scripted" } }))
    })
  })
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address()
      resolve({ url: `http://127.0.0.1:${port}`, requests, close: () => new Promise((done) => { server.close(done); server.closeAllConnections() }) })
    })
  })
}
