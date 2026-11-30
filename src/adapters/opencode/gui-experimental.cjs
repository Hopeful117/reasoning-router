const { Command, Plugin } = require("@opencode/plugin/gui")
const MODE_COMMAND = "reasoning-router"
const MODE_COMMAND_DESCRIPTION =
  "Reasoning Router session mode control (AUTO/MANUAL; reasoning-router-mode-v1)"

async function changeMode(ctx, mode) {
  const session = ctx.sessions.current()
  if (!session) {
    ctx.toast.show({
      title: "Reasoning Router",
      description: "Open a session before changing its mode.",
      variant: "error",
    })
    return
  }

  const client = session.server.client
  try {
    const commands = await client.command.list()
    const owned = commands.data.some(
      (command) => command.name === MODE_COMMAND && command.description === MODE_COMMAND_DESCRIPTION,
    )
    if (!owned) throw new Error("Reasoning Router command is unavailable.")

    await client.session.command({
      sessionID: session.id,
      name: MODE_COMMAND,
      text: mode,
    })
    if (ctx.signal.aborted) return

    ctx.toast.show({
      title: "Reasoning Router",
      description:
        mode === "auto"
          ? "AUTO enabled for this session."
          : "MANUAL enabled. Native reasoning selection restored.",
      variant: "success",
    })
  } catch {
    if (ctx.signal.aborted) return
    ctx.toast.show({
      title: "Reasoning Router",
      description: mode === "auto" ? "Unable to enable AUTO." : "Unable to enable MANUAL.",
      variant: "error",
    })
  }
}

module.exports = {
  default: Plugin.define({
    setup(ctx) {
      ctx.add(Command, () => ({
        id: "reasoning-router-auto",
        title: "Reasoning Router: Enable AUTO",
        description: "Allow adaptive reasoning effort for eligible requests in this session.",
        section: "session",
        run: () => changeMode(ctx, "auto"),
      }))

      ctx.add(Command, () => ({
        id: "reasoning-router-manual",
        title: "Reasoning Router: Enable MANUAL",
        description: "Preserve native reasoning selection for this session.",
        section: "session",
        run: () => changeMode(ctx, "manual"),
      }))
    },
  }),
}
