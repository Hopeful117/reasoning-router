// Story 0043 Stage B: relays one `$.model.complete` call, the call SHADOW makes in production. A command
// runs without a main-loop turn, so no primary request is made. Arguments and result are URI-encoded JSON.
const COMMAND = "story-0043-stage-b"

export function register(on) {
  on("session.start", async ($, e, next) => {
    await $.command.register({ name: COMMAND, description: "Story 0043 Stage B candidate" })
    return next(e)
  })
  on("command.run", { command: COMMAND }, async ($, e) => {
    let result
    try {
      result = await $.model.complete(JSON.parse(decodeURIComponent(e.args)))
    } catch {
      result = { isAnswered: false, reason: "threw" }
    }
    return { text: `STAGE_B_RESULT:${encodeURIComponent(JSON.stringify(result))}:END`, isTextDisplayOnly: true }
  })
}
