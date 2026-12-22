import { parseLimits, stillAvailable, type Limits, type Reset } from "./limits"
import { runtime } from "./runtime"

function message(id: number, method: string, params: object) {
  return JSON.stringify({ id, method, params }) + "\n"
}

export type Outcome = "reset" | "noCredit" | "nothingToReset" | "alreadyRedeemed" | "changed" | "unknown"
type Confirmation = { selected: Reset; idempotencyKey: string; deadline: number; active: () => boolean }

export async function readLimits(process: ProcessService): Promise<Limits> {
  const result = await request(process)
  if (typeof result === "string") throw new Error("error.empty")
  return result
}

export async function useConfirmedReset(process: ProcessService, confirmation: Confirmation): Promise<Outcome> {
  try {
    const result = await request(process, confirmation)
    return typeof result === "string" ? result : "unknown"
  } catch {
    // В том числе при таймауте после отправки. Повторять запрос автоматически нельзя.
    return "unknown"
  }
}

async function request(process: ProcessService, confirmation?: Confirmation): Promise<Limits | Outcome> {
  const child = process.Spawn({
    ...runtime, timeout: 20, keepStdin: true,
    stdin: message(1, "initialize", {
      clientInfo: { name: "codex_pulse", title: "Codex Pulse", version: "1.0.0" },
    }),
  })
  let result: Limits | Outcome | undefined
  let error = "error.empty"
  let expected = 1
  // Output выдаёт целые строки. stdin должен оставаться открытым до ответа.
  const stream = child.Output.Connect((source, line) => {
    if (source !== "stdout") return
    let response
    try { response = JSON.parse(line) } catch { return }
    if (!expected || response?.id !== expected || response.method) return
    const id = expected
    expected = 0
    if (id === 1 && response.result && !response.error) {
      expected = 2
      if (child.Write('{"method":"initialized","params":{}}\n' + message(2, "account/rateLimits/read", {}))) return
    } else if (id === 2 && !response.error) {
      const now = Date.now()
      const limits = parseLimits(response.result, now)
      if (!confirmation) result = limits
      else {
        // Повторная проверка в том же процессе Codex. Никогда не выбираем сброс автоматически.
        const { selected, idempotencyKey, deadline, active } = confirmation
        const creditId = selected.selection?.id
        if (!creditId || !idempotencyKey || !(now < deadline) || !stillAvailable(limits, selected, now) || !active()) {
          result = "changed"
        } else {
          expected = 3
          if (child.Write(message(3, "account/rateLimitResetCredit/consume", { creditId, idempotencyKey }))) return
        }
      }
    } else if (id === 3) {
      const outcome = response.result?.outcome
      result = !response.error && ["reset", "noCredit", "nothingToReset", "alreadyRedeemed"].includes(outcome)
        ? outcome : "unknown"
    } else error = "error.login"
    expected = 0
    child.Write("", true)
  })
  try {
    const exit = await child.WaitAsync()
    if (result) return result
    if (exit.timedOut) throw new Error("error.timeout")
    if (exit.error || exit.code === 127) throw new Error("error.start")
    throw new Error(error)
  } finally {
    stream.Disconnect()
    if (child.Running()) child.Kill()
  }
}
