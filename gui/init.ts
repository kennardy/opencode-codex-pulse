import plugin from "@opencode/plugin"
import ui from "@opencode/ui"
import { availableResets, duration, percent, tone, type State } from "./limits"
import { exactTime, localDate, shortTime, tickDelay } from "./countdown"
import { resetDialog, resetTitle } from "./reset-dialog"

export default plugin.defineWindow(ctx => {
  const { Store, Popover, I18n, System } = ctx.services
  const state = Store.Memory<State>("live-limits", { loading: true })
  const reader = ctx.services.Contracts.Use<{ read: () => void }>("codex-pulse.refresh")
  const refresh = () => reader.Get()?.read()
  const key = "codex-pulse-trigger"
  const cardHeight = 50
  const bottom = 2
  ctx.GetService("Contracts").Register("codex-pulse.footer", { height: cardHeight + bottom })
  const clock = ctx.CreateSignal()
  let hovering = false
  let timer: number | undefined

  function tick() {
    clearTimeout(timer)
    clock.Fire()
    const now = Date.now()
    const limits = state.Get().limits
    const resets = (limits?.periods ?? []).map(p => p.reset).filter(reset => reset > now)
    for (const item of limits?.resets?.items ?? []) {
      if (item.expires && item.expires > now) resets.push(item.expires)
    }
    if (resets.length) {
      const precise = hovering || Popover.IsOpen("details")
      timer = setTimeout(tick, tickDelay(Math.min(...resets), now, precise))
    }
  }
  state.Changed.Connect(tick)
  I18n.Changed.Connect(tick)
  tick()

  const date = (ms: number) => localDate(ms, System.UtcOffset(ms), I18n.Locale().id === "ru")
  const t = (id: string, args?: Record<string, unknown>) => I18n.T(id, args)
  const dialog = resetDialog(ctx, state, refresh, date)

  ctx.AddSlot({
    id: "remaining", at: "sidebar.footer",
    render(view) {
      const { limits, loading, error } = state.Get()
      const open = Popover.IsOpen("details")
      return view.Memo("remaining", `${state.Version()}:${clock.Version()}:${open}`, () => {
        const period = !error ? limits?.periods[0] : undefined
        const remaining = period?.reset ? period.reset - Date.now() : undefined
        const expired = remaining !== undefined && remaining <= 0
        const value = period && !expired ? percent(period.left) : loading || expired ? "…" : "—"
        const ru = I18n.Locale().id === "ru"
        const summary = error ? t("empty") : !period ? t("loading")
          : remaining === undefined ? t("unknownTime") : shortTime(remaining, ru)
        const count = error ? 0 : availableResets(limits?.resets, Date.now())?.count ?? 0
        const manual = count ? `\n${t("manual")}: ${count}` : ""
        const label = period && !expired ? `Codex Pulse · ${duration(period.minutes, ru)} · ${t("left", { value })}` : "Codex Pulse"
        const help = period?.reset && remaining !== undefined
          ? `${label}\n${exactTime(remaining, ru)}\n${t("scheduled", { date: date(period.reset) })}` : error ? t(error) : `${label} · ${summary}`
        const level = tone(period?.left ?? 100)
        const ink = level === "danger" ? "status-danger" : level === "warning" ? "status-warning" : "icon-strong"
        // Desktop присваивает корню слота свой key. Якорь должен быть вложенным.
        const trigger = ui.row({
          key, w: "full", h: cardHeight, shrink: false, radius: 10, px: 10, gap: 9, align: "center",
          fill: "bg-strong", border: "border-weak", borderWidth: 1,
          role: "button", focusable: true, label: `${label} · ${summary}${manual}`, help: open ? undefined : help + manual,
          helpSide: "right", cursor: "pointer",
          hover: "surface-hover", press: "surface-press", menuTrigger: true,
          onHover: view.Handler(event => {
            hovering = !!event.entered
            tick()
          }),
          onPress: view.Handler(() => {
            Popover.Toggle({ id: "details", anchorKey: key, triggerKey: key, side: "right", align: "end", gap: 8 })
            task.defer(tick)
          }),
        }, [
          ui.box({ w: 30, h: 30, center: true, shrink: false }, [
            ui.progressCircle({ size: 30, strokeWidth: 1, percentage: expired ? 0 : period?.left ?? 0,
              track: "surface-4", progress: ink }),
            ui.box({ pin: { left: 7, top: 7 }, w: 16, h: 16 },
              [ui.icon("codex-pulse:openai", { size: 16, color: "icon-strong" })]),
            count > 0 && ui.box({
              key: "manual-count", pin: { right: -5, bottom: -5 }, w: count > 9 ? 21 : 16, h: 16,
              center: true, radius: 8, fill: "surface-inverse", border: "bg-strong", borderWidth: 1.5,
            }, [ui.text(count > 99 ? "99+" : String(count),
              { size: 10, weight: "bold", color: "bg-base", tabular: true, noWrap: true })]),
          ]),
          ui.col({ grow: 1, minW: 0, gap: 1 }, [
            ui.row({ w: "full", align: "center", gap: 4 }, [
              ui.text("Codex Pulse", { size: 13, color: "text-chrome", weight: "medium", grow: 1, minW: 0, truncate: true, noWrap: true }),
              ui.text(value, { size: 13, weight: "semibold", color: level === "danger" ? ink : "text-strong",
                noWrap: true, shrink: false }),
            ]),
            ui.text(summary, { size: 12, color: "text-base", truncate: true, noWrap: true, w: "full" }),
          ]),
        ])
        return ui.col({ w: "full", shrink: false, pb: bottom }, [trigger])
      })
    },
  })

  const detailsWidth = 276
  ctx.AddPopover({
    id: "details", title: "Codex Pulse", width: detailsWidth,
    render(view) {
      const { limits, loading, updated, error } = state.Get()
      return view.Memo("details", `${state.Version()}:${clock.Version()}:${dialog.version()}`, () => {
        const weekly = limits?.periods.length === 1 && limits.periods[0].minutes === 10080
        const ru = I18n.Locale().id === "ru"
        const hint = updated ? `${t("refresh")} · ${t("asOf", { date: I18n.Date(updated, "monthDayTime") })}` : t("refresh")
        const content: UiNode[] = [
          ui.row({ key: "header", w: "full", align: "center", gap: 6 }, [
            ui.text(t(weekly ? "weekly" : "limits"),
              { size: 13, weight: "semibold", color: "text-strong" }),
            ui.text(limits?.plan ?? "", { size: 12, color: "text-base", grow: 1, truncate: true, minW: 0, noWrap: true }),
            ui.iconButton({
              key: "refresh", icon: "refresh", size: "small", variant: "ghost-muted",
              label: t("refresh"), help: hint, disabled: loading,
              onPress: view.Handler(refresh),
            }),
          ]),
        ]
        if (error || !limits) content.push(ui.text(t(error || "loading"),
          { key: "message", size: 12, color: "text-base", w: "full", wrap: true }))
        for (const period of limits?.periods ?? []) {
          const ms = period.reset - Date.now()
          const old = error || (period.reset && ms <= 0)
          const value = `${percent(period.left)} ${t(old ? "old" : "remaining")}`
          content.push(ui.col({ key: `period-${period.minutes}-${period.reset}`, w: "full", gap: 9 }, [
            ui.row({ w: "full", align: "center", gap: 6 }, [
              ui.text(percent(period.left), { size: 22, weight: "semibold", color: "text-strong" }),
              ui.text(t(old ? "old" : "remaining"), { size: 12, color: "text-base", grow: 1, pt: 5 }),
              ui.text(weekly ? "" : duration(period.minutes, ru), { size: 12, color: "text-base", pt: 5 }),
            ]),
            ui.progressBar({ w: "full", height: 4, label: value, value: period.left,
              tone: old ? "neutral" : tone(period.left) }),
            ui.row({ w: "full", align: "start", gap: 7, pt: 3 }, [
              ui.icon("clock", { size: 14, color: "icon-base" }),
              ui.col({ grow: 1, gap: 4 }, [
                ui.text(period.reset ? exactTime(ms, ru) : t("unknownTime"),
                  { size: 12, color: "text-chrome", weight: "medium" }),
                ...(period.reset ? [ui.text(date(period.reset), { size: 12, color: "text-base" })] : []),
              ]),
            ]),
          ]))
        }
        const resets = !error && availableResets(limits?.resets, Date.now())
        if (resets && resets.count > 0) {
          const rows = resets.items.map((item, i) => ui.col({
            key: `credit-${i}`, w: "full", gap: 10, shrink: false,
          }, [
            ui.row({ w: "full", align: "start", gap: 7 }, [
              ui.icon("reset", { size: 14, color: "icon-base" }),
              ui.col({ grow: 1, minW: 0, gap: 4 }, [
                ui.text(resetTitle(I18n, item), { size: 12, color: "text-chrome", noWrap: true, truncate: true, help: resetTitle(I18n, item) }),
                ui.text(item.expires === null ? t("noExpiry") : t("expires", { date: date(item.expires) }),
                  { size: 12, color: "text-base", noWrap: true, truncate: true, w: "full" }),
              ]),
            ]),
            item.selection && ui.button({ key: `use-${i}`, text: t("use"), w: "full", variant: "neutral",
              disabled: loading || !dialog.enabled(item), help: dialog.hint(item),
              onPress: view.Handler(() => dialog.open(item)) }),
          ]))
          if (resets.count > rows.length) rows.push(ui.text(
            rows.length ? t("more", { n: resets.count - rows.length }) : t("countOnly"),
            { key: "missing", size: 12, color: "text-base" }))
          content.push(ui.col({ key: "banked", w: "full", pt: 5, gap: 10 }, [
            ui.box({ w: "full", h: 1, fill: "border-weak" }),
            ui.row({ w: "full", align: "center" }, [
              ui.text(t("manual"), { size: 13, weight: "semibold", color: "text-strong", grow: 1 }),
              ui.text(String(resets.count), { size: 12, color: "text-base", tabular: true }),
            ]),
            ui.col({ w: "full", gap: 16, maxH: 164, scrollY: rows.length > 1, pb: 2 }, rows),
          ]))
        }
        if (error && updated) content.push(ui.text(t("asOf", { date: I18n.Date(updated, "monthDayTime") }),
          { key: "stamp", size: 12, color: "text-base" }))
        return ui.frame({ direction: "col", w: detailsWidth, px: 14, pt: 10, pb: 14, gap: 8, radius: 12,
          fill: "surface-1", border: "border-weak", borderWidth: 1, shadow: "floating" }, content)
      })
    },
  })
})
