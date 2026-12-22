const minute = 60_000
const hour = 60 * minute
const day = 24 * hour

function plural(n: number, one: string, few: string, many: string) {
  const last = n % 10
  if (n % 100 >= 11 && n % 100 <= 14) return many
  return last === 1 ? one : last >= 2 && last <= 4 ? few : many
}

export function shortTime(ms: number, ru = true) {
  if (!ru) {
    if (ms <= 0) return "Refreshing…"
    if (ms < minute) return "Under a minute"
    const unit = ms >= day ? day : ms >= hour ? hour : minute
    const n = Math.floor(ms / unit)
    return `In ${n} ${unit === day ? "day" : unit === hour ? "hour" : "minute"}${n === 1 ? "" : "s"}`
  }
  if (ms <= 0) return "Обновление…"
  if (ms < minute) return "Меньше минуты"
  const n = Math.floor(ms / (ms >= day ? day : ms >= hour ? hour : minute))
  const word = ms >= day ? plural(n, "день", "дня", "дней")
    : ms >= hour ? plural(n, "час", "часа", "часов") : plural(n, "минуту", "минуты", "минут")
  return `Через ${n} ${word}`
}

export function exactTime(ms: number, ru = true) {
  if (ms <= 0) return ru ? "Срок сброса наступил" : "Reset due"
  const seconds = Math.ceil(ms / 1000)
  const parts: string[] = []
  if (seconds >= 86400) parts.push(`${Math.floor(seconds / 86400)}${ru ? " дн." : "d"}`)
  if (seconds >= 3600) parts.push(`${Math.floor(seconds / 3600) % 24}${ru ? " ч" : "h"}`)
  if (seconds >= 60) parts.push(`${Math.floor(seconds / 60) % 60}${ru ? " мин" : "m"}`)
  parts.push(`${seconds % 60}${ru ? " с" : "s"}`)
  return `${ru ? "Через" : "In"} ${parts.join(" ")}`
}

const months = ["января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря"]

// Смещение берём на момент сброса: до него может поменяться летнее время.
export function localDate(reset: number, offsetSeconds: number, ru = true) {
  const date = new Date(reset + offsetSeconds * 1000)
  const time = [date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()]
    .map(n => String(n).padStart(2, "0")).join(":")
  const month = ru ? months[date.getUTCMonth()] : "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ")[date.getUTCMonth()]
  return `${date.getUTCDate()} ${month} ${date.getUTCFullYear()}, ${time}`
}

export function tickDelay(reset: number, now: number, precise: boolean) {
  const ms = reset - now
  if (ms <= 0) return 60000
  if (precise) return (ms % 1000 || 1000) + 10
  return Math.min(60000, ms + 10, ms % minute + 50)
}
