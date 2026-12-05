import { Command, ComposerPill, Plugin } from "@opencode/plugin/gui"
import { classify } from "../../core/classification.ts"
import { recommendAdvisorProfile } from "../../core/advisor-policy.ts"
import { DecisionRouterRpc } from "./decision-rpc.cjs"
import { SnapshotCoordinator } from "./decision-view.cjs"

const MODE_COMMAND = "reasoning-router"
const MODE_COMMAND_DESCRIPTION =
  "Reasoning Router session mode control (AUTO/ADVISOR/MANUAL; reasoning-router-mode-v2)"

const REASON_COPY = {
  UNCERTAIN: "Classification was uncertain; native effort was preserved.",
  UNSUPPORTED_ROUTE: "This provider or model is unsupported; native effort was preserved.",
  INELIGIBLE: "This request was not eligible; native effort was preserved.",
  CAPABILITY_UNAVAILABLE: "Routing capability was unavailable; native effort was preserved.",
  NONE: "No additional reason is available.",
}

const ADVISOR_REASON_COPY = {
  LOWEST_DECLARED_EFFORT: "Lowest documented effort for a clear, minimal request.",
  ROUTINE_BASE_MODEL: "Keep routine work on the existing base model.",
  BASELINE_EFFORT: "Use the existing model's baseline effort.",
  FIRST_MODEL_ESCALATION: "First model escalation in the approved policy.",
  HIGHER_CLASSIFIED_COMPLEXITY: "Higher effort for higher classified complexity.",
  HIGH_EFFORT_CAPPED: "High effort selected; policy does not escalate beyond high.",
}

function isOwnedCommand(command) {
  return command.name === MODE_COMMAND && command.description === MODE_COMMAND_DESCRIPTION
}

function unavailableView(view) {
  return view.status !== "ready" || !view.snapshot
}

function advisorForDraft(text) {
  try {
    return recommendAdvisorProfile(classify({ requestText: text }))
  } catch {
    return { kind: "abstain", reason: "INVALID_CLASSIFICATION" }
  }
}

function displayRows(view, changeMode, advisorDecision) {
  const rows = [
    {
      id: "mode-auto",
      label: "Enable AUTO",
      run: () => { void changeMode("auto") },
    },
    {
      id: "mode-manual",
      label: "Enable MANUAL",
      run: () => { void changeMode("manual") },
    },
    {
      id: "mode-advisor",
      label: "Enable ADVISOR",
      run: () => { void changeMode("advisor") },
    },
  ]

  if (unavailableView(view)) {
    rows.push({
      id: "unavailable",
      label: "Session status unavailable",
      detail: "Waiting for an authoritative server snapshot.",
    })
    return rows
  }

  const snapshot = view.snapshot
  rows.push({
    id: "mode",
    label: `Mode: ${snapshot.mode.toUpperCase()}`,
  })

  if (snapshot.mode === "manual") {
    rows.push({
      id: "manual-detail",
      label: "No routing decision",
      detail: "Reasoning Router does not evaluate requests in MANUAL.",
    })
    return rows
  }

  if (snapshot.mode === "advisor") {
    if (!advisorDecision || advisorDecision.kind === "abstain") {
      rows.push({
        id: "advisor-abstain",
        label: "No Advisor recommendation",
        detail: advisorDecision?.reason === "UNCERTAIN_CLASSIFICATION"
          ? "Classification was uncertain or the draft is empty."
          : "The current draft or static profile was unavailable.",
      })
    } else {
      rows.push({
        id: "advisor-classification",
        label: `Classifier estimate: ${advisorDecision.level} (${advisorDecision.confidence} confidence)`,
      })
      rows.push({
        id: "advisor-model",
        label: `Recommended model: ${advisorDecision.openCodeModelID}`,
      })
      rows.push({
        id: "advisor-effort",
        label: `Recommended effort: ${advisorDecision.reasoningEffort}`,
      })
      rows.push({
        id: "advisor-reason",
        label: ADVISOR_REASON_COPY[advisorDecision.rationale] ?? "Deterministic policy recommendation.",
      })
      rows.push({ id: "advisor-not-applied", label: "Recommendation only — not applied." })
      rows.push({ id: "advisor-availability", label: "Account availability unverified." })
      rows.push({ id: "advisor-text-scope", label: "Based on available composer text only." })
      rows.push({
        id: "advisor-parts",
        label: "Attachments and other non-text parts may not be considered; this may differ from the final submitted request.",
      })
    }
    return rows
  }

  if (snapshot.status === "idle") {
    rows.push({ id: "idle", label: "No decision available" })
    return rows
  }
  if (snapshot.status === "awaiting") {
    rows.push({ id: "awaiting", label: "Awaiting a supported routing evaluation" })
    return rows
  }

  const evaluation = snapshot.evaluation
  if (!evaluation) {
    rows.push({ id: "missing-evaluation", label: "Decision details unavailable" })
    return rows
  }

  rows.push({
    id: "classification",
    label: evaluation.classificationStatus === "classified" && evaluation.level
      ? `Classifier estimate: ${evaluation.level}${evaluation.confidence ? ` (${evaluation.confidence} confidence)` : ""}`
      : evaluation.classificationStatus === "uncertain"
        ? "Classifier estimate: uncertain"
        : "Classifier was not run",
  })
  rows.push({
    id: "effort",
    label: evaluation.mappedEffort
      ? `Recommended effort: ${evaluation.mappedEffort}`
      : "Recommended effort: unavailable",
  })
  rows.push({
    id: "outcome",
    label: evaluation.outcome === "override"
      ? "Router: override applied to OpenCode request options"
      : evaluation.outcome === "preserve"
        ? "Router: preserved OpenCode request options"
        : "Router: no evaluation",
  })
  rows.push({
    id: "option-effect",
    label: evaluation.optionEffect === "applied"
      ? "Request-option effect: applied"
      : evaluation.optionEffect === "preserved"
        ? "Request-option effect: preserved"
        : "Request-option effect: not applicable",
  })
  if (evaluation.reasonCategory) {
    rows.push({
      id: "reason",
      label: REASON_COPY[evaluation.reasonCategory] ?? "Details unavailable.",
    })
  }
  rows.push({
    id: "provider",
    label: "Provider-received effort: not verified.",
  })
  return rows
}

export default Plugin.define({
    setup(ctx) {
      const coordinator = new SnapshotCoordinator()
      const [view, setView] = ctx.storage.memory("decision-view", {
        initial: { key: "", status: "unavailable", snapshot: undefined },
      })
      setView((draft) => {
        draft.key = ""
        draft.status = "unavailable"
        draft.snapshot = undefined
      })

      let boundKey
      let boundClient
      let boundConnected
      let unsubscribeEvent
      let commandRunning = false

      function applySnapshot(key, snapshot) {
        if (boundKey !== key) return
        setView((draft) => {
          if (draft.key !== key) return
          draft.status = snapshot ? "ready" : "unavailable"
          draft.snapshot = snapshot
        })
      }

      function bindSession(session) {
        const key = session.key
        const client = session.server.client
        const connected = session.server.connected
        if (key === boundKey && client === boundClient && connected === boundConnected) return

        unsubscribeEvent?.()
        unsubscribeEvent = undefined
        coordinator.deactivate()
        boundKey = key
        boundClient = client
        boundConnected = connected
        setView((draft) => {
          draft.key = key
          draft.status = connected ? "loading" : "unavailable"
          draft.snapshot = undefined
        })
        if (!connected) return

        const rpc = client.rpc(DecisionRouterRpc)
        unsubscribeEvent = rpc.events.on("invalidated", () => {
          if (boundKey !== key) return
          setView((draft) => {
            if (draft.key === key) {
              draft.status = "loading"
              draft.snapshot = undefined
            }
          })
          void coordinator.invalidate()
        })
        coordinator.activate(
          key,
          () => rpc.getSnapshot(
            { sessionID: session.id },
            { location: { directory: session.directory } },
          ),
          (snapshot) => applySnapshot(key, snapshot),
        )
      }

      async function changeMode(mode) {
        if (commandRunning) return
        commandRunning = true
        const session = ctx.sessions.current()
        if (!session) {
          commandRunning = false
          ctx.toast.show({
            title: "Reasoning Router",
            description: "Open a session before changing its mode.",
            variant: "error",
          })
          return
        }

        try {
          bindSession(session)
          if (!session.server.connected) throw new Error("Server is disconnected.")
          const client = session.server.client
          const commands = await client.command.list()
          if (!commands.data.some(isOwnedCommand)) {
            throw new Error("Reasoning Router command is unavailable.")
          }
          await client.session.command({
            sessionID: session.id,
            name: MODE_COMMAND,
            text: mode,
          })
          if (ctx.sessions.current()?.key !== session.key) return
          bindSession(session)
          if (!session.server.connected) throw new Error("Server disconnected before mode confirmation.")
          const snapshot = await coordinator.invalidate(true)
          if (ctx.sessions.current()?.key !== session.key) return
          if (!snapshot || snapshot.mode !== mode) {
            throw new Error("The requested mode was not confirmed by the server.")
          }
          if (ctx.signal.aborted) return
          ctx.toast.show({
            title: "Reasoning Router",
            description: mode === "auto"
              ? "AUTO confirmed for this session."
              : mode === "advisor"
                ? "ADVISOR confirmed. Recommendations do not change execution settings."
                : "MANUAL confirmed. Reasoning Router will preserve request options.",
            variant: "success",
          })
        } catch {
          if (ctx.signal.aborted) return
          ctx.toast.show({
            title: "Reasoning Router",
            description: mode === "auto"
              ? "Unable to confirm AUTO for this session."
              : mode === "advisor"
                ? "Unable to confirm ADVISOR for this session."
                : "Unable to confirm MANUAL for this session.",
            variant: "error",
          })
        } finally {
          commandRunning = false
        }
      }

      ctx.add(Command, () => ({
        id: "reasoning-router-auto",
        title: "Reasoning Router: Enable AUTO",
        description: "Allow adaptive reasoning effort for eligible requests in this session.",
        section: "session",
        run: () => changeMode("auto"),
      }))
      ctx.add(Command, () => ({
        id: "reasoning-router-manual",
        title: "Reasoning Router: Enable MANUAL",
        description: "Preserve native reasoning selection for this session.",
        section: "session",
        run: () => changeMode("manual"),
      }))
      ctx.add(Command, () => ({
        id: "reasoning-router-advisor",
        title: "Reasoning Router: Enable ADVISOR",
        description: "Show a local, non-applied recommendation for the current composer text.",
        section: "session",
        run: () => changeMode("advisor"),
      }))
      ctx.add(ComposerPill, {
        id: "reasoning-router-status",
        order: 20,
        show: ({ session, screen }) => {
          bindSession(session)
          const current = view.key === session.key ? view : undefined
          const unavailable = !current || unavailableView(current)
          const mode = unavailable ? "unavailable" : current.snapshot.mode.toUpperCase()
          const advisorDecision = !unavailable && current.snapshot.mode === "advisor"
            ? advisorForDraft(screen.composer.text())
            : undefined
          return {
            label: `Reasoning: ${mode}`,
            title: "Reasoning Router session status",
            tone: unavailable ? "warning" : mode === "AUTO" ? "success" : undefined,
            rows: displayRows(current ?? { status: "unavailable" }, changeMode, advisorDecision),
          }
        },
      })

      return () => {
        unsubscribeEvent?.()
        coordinator.dispose()
        boundKey = undefined
        boundClient = undefined
        setView((draft) => {
          draft.key = ""
          draft.status = "unavailable"
          draft.snapshot = undefined
        })
      }
    },
})
