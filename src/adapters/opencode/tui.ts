import { define as defineTuiPlugin, type Context as TuiContext } from "@opencode/plugin/tui/plugin"
import { requestSessionMode } from "./client-mode-action.ts"

type Mode = "auto" | "manual"

const actions: Array<{ mode: Mode; id: string; title: string; description: string }> = [
  {
    mode: "auto",
    id: "reasoning-router.auto",
    title: "Reasoning Router: Enable AUTO",
    description: "Allow adaptive reasoning effort for eligible requests in this session.",
  },
  {
    mode: "manual",
    id: "reasoning-router.manual",
    title: "Reasoning Router: Enable MANUAL",
    description: "Preserve native reasoning selection for this session.",
  },
]

async function changeMode(ctx: TuiContext, mode: Mode, signal: AbortSignal): Promise<void> {
  const route = ctx.ui.router.current()
  if (route.type !== "session") {
    ctx.ui.toast.show({
      title: "Reasoning Router",
      message: "Open a session before changing its mode.",
      variant: "error",
    })
    return
  }

  const result = await requestSessionMode(ctx.client, route.sessionID, mode)
  if (signal.aborted) return

  ctx.ui.toast.show({
    title: "Reasoning Router",
    message: result.ok
      ? mode === "auto"
        ? "AUTO enabled for this session."
        : "MANUAL enabled. Native reasoning selection restored."
      : mode === "auto"
        ? "Unable to enable AUTO."
        : "Unable to enable MANUAL.",
    variant: result.ok ? "success" : "error",
  })
}

export default defineTuiPlugin({
  id: "reasoning-router",
  setup(ctx) {
    const controller = new AbortController()
    ctx.keymap.layer(() => ({
      commands: actions.map(({ mode, id, title, description }) => ({
        id,
        title,
        description,
        group: "Reasoning Router",
        bind: false,
        palette: true,
        run: () => changeMode(ctx, mode, controller.signal),
      })),
    }))
    return () => controller.abort()
  },
})
