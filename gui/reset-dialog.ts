import ui from "@opencode/ui"
import { useConfirmedReset, type Outcome } from "./codex"
import { stillAvailable, type Reset, type State } from "./limits"

export function resetTitle(i18n: I18nService, item: Reset) {
  return item.title === "Full reset" ? i18n.T("fullReset") : item.title || i18n.T("credit")
}

// Сначала замыкается кольцо, затем прорисовывается галочка.
function successMark(t: number) {
  const arc = 1 - (1 - Math.min(1, t / 0.64)) ** 3
  const a = Math.min(1, Math.max(0, (t - 0.4) / 0.21))
  const b = Math.min(1, Math.max(0, (t - 0.61) / 0.39))
  const shapes: CanvasOp[] = [
    { kind: "arc", center: [24, 24], radius: 19, startAngle: -Math.PI / 2,
      endAngle: Math.PI * (2 * arc - 0.5), stroke: "status-success", strokeWidth: 2.6, cap: "round" },
  ]
  if (a > 0) shapes.push({ kind: "polyline", points: [[15, 24], [15 + 6 * a, 24 + 6 * a],
    ...(b ? [[21 + 12 * b, 30 - 13 * b]] : [])], width: 3, cap: "round", join: "round", color: "status-success" })
  return ui.canvas({ key: "reset-success", w: 48, h: 48, viewBox: [48, 48], shapes })
}

type Lock = { pending?: string; blocked: string[] }
type Attempt = { selected: Reset; deadline: number; phase: "confirm" | "pending" | Outcome }

export function resetDialog(ctx: WindowContext, state: StoreValue<State>, refresh: () => void,
  date: (ms: number) => string) {
  const { Store, System, Process, Dialog, Popover, Toast, I18n } = ctx.services
  const lock = Store.Memory<Lock>("reset-lock", { blocked: [] })
  const changed = ctx.CreateSignal()
  let attempt: Attempt | undefined
  let progress = 0
  const id = "confirm-reset"

  function enabled(item: Reset) {
    const current = state.Get()
    const guard = lock.Get()
    return !!item.selection && !guard.pending && !guard.blocked.includes(item.selection.id) &&
      !current.loading && !current.error && stillAvailable(current.limits, item, Date.now())
  }

  function open(selected: Reset) {
    if (attempt || !Popover.IsOpen("details") || !enabled(selected)) return
    Popover.Close()
    const current: Attempt = { selected, deadline: Date.now() + 60000, phase: "confirm" }
    attempt = current
    changed.Fire()
    Dialog.Open(id)
    setTimeout(() => {
      if (attempt === current && current.phase === "confirm") {
        current.phase = "changed"
        changed.Fire()
      }
    }, 60000)
  }

  function dismiss() {
    attempt = undefined
    changed.Fire()
  }

  async function confirm(current: Attempt, reduced: boolean) {
    if (attempt !== current || current.phase !== "confirm" || !Dialog.IsOpen(id)) return
    const { selected, deadline } = current
    if (!selected.selection || !enabled(selected) || Date.now() >= deadline) {
      current.phase = "changed"
      changed.Fire()
      return
    }
    const idempotencyKey = System.RandomId()
    current.phase = "pending"
    lock.Set({ ...lock.Get(), pending: idempotencyKey })
    changed.Fire()
    const outcome = await useConfirmedReset(Process, {
      selected, deadline, idempotencyKey,
      active: () => attempt === current && Dialog.IsOpen(id) && lock.Get().pending === idempotencyKey,
    })
    const { blocked } = lock.Get()
    if (outcome === "reset" || outcome === "alreadyRedeemed" || outcome === "unknown") {
      lock.Set({ blocked: [...blocked, selected.selection.id] })
    } else lock.Set({ blocked })
    refresh()
    const success = outcome === "reset" || outcome === "alreadyRedeemed"
    if (attempt !== current || !Dialog.IsOpen(id)) {
      if (outcome !== "changed") Toast.Show({ title: I18n.T(`${outcome}.title`), description: I18n.T(`${outcome}.body`) })
      return
    }
    current.phase = outcome
    progress = reduced ? 1 : 0
    changed.Fire()
    while (success && progress < 1 && attempt === current) {
      const dt = await task.wait()
      if (attempt !== current) return
      progress = Math.min(1, progress + (dt || 1 / 60) / 0.52)
      changed.Fire()
    }
  }

  ctx.AddDialog({
    id, size: "normal", radius: 14, onDismiss: dismiss,
    render(view) {
      const current = attempt
      if (!current) return null
      const { selected, phase } = current
      const reduced = view.reducedMotion
      return view.Memo(id, `${changed.Version()}:${reduced}:${I18n.Locale().id}`, () => {
        const pending = phase === "pending"
        const ask = phase === "confirm"
        const success = phase === "reset" || phase === "alreadyRedeemed"
        const title = I18n.T(`${phase}.title`)
        const details = I18n.T(`${phase}.body`)
        return ui.col({ w: "full", pad: 22, gap: 15 }, [
          ui.row({ w: "full", align: "center", gap: 12 }, [
            success ? successMark(reduced ? 1 : progress) : pending ? ui.loader({ size: 22, label: title })
              : ui.icon(ask ? "codex-pulse:openai" : "warning", { size: 24, color: "icon-strong" }),
            ui.text(title, { size: 17, weight: "semibold", color: "text-strong", grow: 1, wrap: true }),
          ]),
          ask && ui.col({ w: "full", gap: 4, radius: 9, pad: 12, fill: "surface-2" }, [
            ui.text(resetTitle(I18n, selected), { size: 14, weight: "medium", color: "text-strong", w: "full", truncate: true }),
            ui.text(selected.expires === null ? I18n.T("noExpiry") : I18n.T("expires", { date: date(selected.expires) }),
              { size: 13, color: "text-base" }),
          ]),
          ui.text(details, { size: 14, color: "text-base", w: "full", wrap: true }),
          !pending && ui.row({ w: "full", justify: "end", gap: 8, pt: 4 }, [
            ui.button({ key: "close-reset", text: I18n.T(ask ? "cancel" : "done"), variant: ask ? "outline" : "primary",
              autofocus: true, onPress: view.Handler(() => { dismiss(); Dialog.Close() }) }),
            ask && ui.button({ key: "accept-reset", text: I18n.T("accept"), variant: "danger",
              onPress: view.Handler(() => confirm(current, reduced)) }),
          ]),
        ])
      })
    },
  })

  return {
    open, enabled, version: () => lock.Version(),
    hint: (item: Reset) => item.selection && lock.Get().blocked.includes(item.selection.id)
      ? I18n.T("sent") : I18n.T("hint"),
  }
}
