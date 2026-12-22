import assert from "node:assert/strict"
import { registerHooks } from "node:module"
import test from "node:test"
import { parseLimits } from "../gui/limits.ts"

// Match Desktop's support for extensionless local imports.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return next(["./runtime", "./limits"].includes(specifier) ? `${specifier}.ts` : specifier, context)
  },
})
const { readLimits, useConfirmedReset } = await import("../gui/codex.ts")
hooks.deregister()

const now = Date.now()
const credit = { id: "demo", title: "Full reset", expiresAt: Math.floor(now / 1000) + 3600, status: "available" }
const snapshot = {
  accountId: "test",
  rateLimits: { primary: { usedPercent: 77, windowDurationMins: 300 } },
  rateLimitResetCredits: { availableCount: 1, credits: [credit] },
}
const selected = parseLimits(snapshot, now).resets.items[0]
const confirmation = { selected, idempotencyKey: "test-attempt", active: () => true, deadline: now + 60000 }

// Simulate stdin and stdout without starting any external process.
function fake(data = snapshot, outcome = "reset") {
  const messages = []
  function Spawn({ stdin }) {
    let output
    const write = text => {
      for (const line of text.trim().split("\n")) if (line) messages.push(JSON.parse(line))
      return true
    }
    write(stdin)
    return {
      Output: { Connect(fn) { output = fn; return { Disconnect() {} } } },
      Write: write, Running: () => false,
      async WaitAsync() {
        const reply = (id, result) => output("stdout", JSON.stringify({ id, result }))
        reply(1, {})
        reply(2, data)
        reply(2, data)
        if (outcome !== "timeout") reply(3, { outcome })
        return { timedOut: outcome === "timeout" }
      },
    }
  }
  return { Spawn, messages }
}

const reads = ["initialize", "initialized", "account/rateLimits/read"]
test("refreshing limits is read-only even when a reset is available", async () => {
  const p = fake()
  assert.equal((await readLimits(p)).resets.count, 1)
  assert.deepEqual(p.messages.map(m => m.method), reads)
})

test("account changes, cancellation, expiry, or a missing or replaced reset prevent redemption", async () => {
  for (const [data, change] of [
    [{ ...snapshot, accountId: "other" }, {}],
    [snapshot, { active: () => false }],
    [snapshot, { deadline: now }],
    [snapshot, { selected: { ...selected, selection: undefined } }],
    [snapshot, { idempotencyKey: "" }],
    ...[{ id: "new" }, { id: "" }, { expiresAt: 1 }, { status: "redeeming" }, { status: "redeemed" }]
      .map(change => [{ ...snapshot, rateLimitResetCredits: { availableCount: 1, credits: [{ ...credit, ...change }] } }, {}]),
  ]) {
    const p = fake(data)
    assert.equal(await useConfirmedReset(p, { ...confirmation, ...change }), "changed")
    assert.deepEqual(p.messages.map(m => m.method), reads)
  }
})

test("one confirmation sends the selected ID once despite duplicate replies or timeouts", async () => {
  for (const outcome of ["reset", "alreadyRedeemed", "nothingToReset", "noCredit", "timeout", "unexpected"]) {
    const p = fake(snapshot, outcome)
    assert.equal(await useConfirmedReset(p, confirmation), ["timeout", "unexpected"].includes(outcome) ? "unknown" : outcome)
    assert.deepEqual(p.messages.map(m => m.method), [...reads, "account/rateLimitResetCredit/consume"])
    assert.deepEqual(p.messages.at(-1).params, { creditId: "demo", idempotencyKey: "test-attempt" })
  }
})
