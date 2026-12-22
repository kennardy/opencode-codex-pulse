import plugin from "@opencode/plugin"
import { readLimits } from "./codex"
import { duration, nextDelay, percent, warningKey, type State } from "./limits"

// All windows share one request, including manual refreshes.
export default plugin.defineApp(ctx => {
  const { Store, Process, Toast, I18n } = ctx.services
  // Keep account and reset details in memory for the lifetime of this process.
  const state = Store.Memory<State>("live-limits", { loading: true })
  const warned = Store.Value<string>("warned", "")
  let busy = false
  let pending = false
  let timer: number | undefined
  let last: State = { loading: false }

  async function update() {
    if (busy) {
      pending = true
      return
    }
    busy = true
    clearTimeout(timer)
    state.Set({ ...last, loading: true })
    try {
      const limits = await readLimits(Process)
      last = { loading: false, limits, updated: Date.now() }
      const period = limits.periods[0]
      const key = warningKey(period)
      if (key && key !== warned.Get()) {
        Toast.Show({
          title: `Codex Pulse · ${I18n.T("left", { value: percent(period.left) })}`, icon: "warning", duration: 7,
          description: `${duration(period.minutes, I18n.Locale().id === "ru")} · ${I18n.T(period.left === 0 ? "exhausted" : "low")}`,
        })
      }
      warned.Set(key)
    } catch (e) {
      const error = e instanceof Error && e.message.startsWith("error.") ? e.message : "error.empty"
      last = { ...last, loading: false, error }
    } finally {
      busy = false
      state.Set(last)
      timer = setTimeout(run, pending ? 0 : nextDelay(last.limits?.periods ?? [], Date.now()))
      pending = false
    }
  }
  function run() { task.spawn(update) }
  ctx.services.Contracts.Provide("codex-pulse.refresh", { read: run })
  run()
})
