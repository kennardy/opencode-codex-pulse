export type Period = { minutes: number; left: number; reset: number }
export type Reset = { title: string; expires: number | null; selection?: { account: string; id: string } }
type Resets = { count: number; items: Reset[] }
export type Limits = { plan: string; periods: Period[]; resets?: Resets }
export type State = { loading: boolean; error?: string; limits?: Limits; updated?: number }

const plans: Record<string, string> = {
  prolite: "Pro Lite", pro: "Pro", plus: "Plus", free: "Free", business: "Business",
  enterprise: "Enterprise", edu: "Edu", team: "Team", go: "Go",
}

// При неполном ответе можно показать количество без возможности потратить сброс.
function parseResets(summary: any, account: unknown): Resets | undefined {
  if (!Number.isSafeInteger(summary?.availableCount) || summary.availableCount < 0) return
  const items: Reset[] = []
  if (Array.isArray(summary.credits)) {
    for (const credit of summary.credits) {
      if (credit?.status !== "available") continue
      if (credit.expiresAt != null && !Number.isSafeInteger(credit.expiresAt)) continue
      const expires = credit.expiresAt == null ? null : credit.expiresAt * 1000
      if (expires !== null && !Number.isSafeInteger(expires)) continue
      const title = typeof credit.title === "string" ? credit.title.trim() : ""
      const item: Reset = { title, expires }
      if (typeof account === "string" && account.trim() && typeof credit.id === "string" && credit.id.trim()) {
        item.selection = { account, id: credit.id }
      }
      items.push(item)
    }
  }
  items.sort((a, b) => (a.expires ?? Infinity) - (b.expires ?? Infinity))
  return { count: summary.availableCount, items: items.slice(0, summary.availableCount) }
}

export function availableResets(resets: Resets | undefined, now: number): Resets | undefined {
  if (!resets) return
  const items = resets.items.filter(item => item.expires === null || item.expires > now)
  return { count: resets.count - (resets.items.length - items.length), items }
}

export function parseLimits(result: any, now: number): Limits | undefined {
  const quota = result?.rateLimitsByLimitId?.codex ?? result?.rateLimits
  if (!quota || (quota.limitId && quota.limitId !== "codex")) return
  const periods: Period[] = []
  for (const w of [quota.primary, quota.secondary]) {
    if (!w || !Number.isFinite(w.usedPercent) || w.usedPercent < 0 || w.usedPercent > 100) continue
    const reset = Number.isSafeInteger(w.resetsAt) ? w.resetsAt * 1000 : 0
    if (reset && reset <= now) continue
    const minutes = Number.isInteger(w.windowDurationMins) && w.windowDurationMins > 0 ? w.windowDurationMins : 0
    periods.push({ minutes, left: 100 - w.usedPercent, reset })
  }
  if (!periods.length) return
  periods.sort((a, b) => a.left - b.left || a.minutes - b.minutes)
  const name = String(quota.planType ?? "").toLowerCase().replace(/[-_ ]/g, "")
  const resets = parseResets(result.rateLimitResetCredits, result.accountId)
  return { plan: Object.hasOwn(plans, name) ? plans[name] : "", periods, ...(resets ? { resets } : {}) }
}

export function stillAvailable(limits: Limits | undefined, selected: Reset, now: number) {
  const key = selected.selection
  return !!key?.id && !!key.account && !!availableResets(limits?.resets, now)?.items.some(item =>
    item.selection?.account === key.account && item.selection.id === key.id &&
    item.title === selected.title && item.expires === selected.expires)
}

export function duration(minutes: number, ru = true) {
  if (!ru) {
    if (minutes === 10080) return "Weekly"
    if (!minutes) return "Limit"
    if (minutes % 1440 === 0) return `${minutes / 1440}d`
    return minutes % 60 === 0 ? `${minutes / 60}h` : `${minutes}m`
  }
  if (minutes === 10080) return "Неделя"
  if (!minutes) return "Лимит"
  if (minutes % 1440 === 0) return `${minutes / 1440} дн.`
  return minutes % 60 === 0 ? `${minutes / 60} ч` : `${minutes} мин`
}

export function percent(left: number) {
  return left > 0 && left < 1 ? "<1%" : `${Math.floor(left)}%`
}

export function tone(left: number) {
  return left < 10 ? "danger" : left <= 20 ? "warning" : "neutral"
}

export function warningKey(period: Period) {
  return period.left < 10 ? `${period.minutes}:${period.reset}` : ""
}

export function nextDelay(periods: Period[], now: number) {
  let ms = 300000
  for (const p of periods) {
    if (p.reset > now) ms = Math.min(ms, p.reset - now + 1000)
  }
  return ms
}
