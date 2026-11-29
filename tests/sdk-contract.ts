import { Plugin } from "@opencode/plugin"

// Compile-only check that the pinned SDK exposes request-scoped prompt/context hooks.
export const hookContract: Parameters<typeof Plugin.define>[0]["setup"] = async (ctx) => {
  await ctx.session.hook("prompt", ({ sessionID, messageID, prompt }) => {
    void sessionID
    void messageID
    void prompt.text
  })

  await ctx.session.hook("context", (request) => {
    void request.sessionID
    void request.model.providerID
    request.options.temperature = 0.2
  })
}
