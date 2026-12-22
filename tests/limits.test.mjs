import assert from "node:assert/strict"
import test from "node:test"
import { availableResets, parseLimits, nextDelay, percent, warningKey, tone, duration } from "../gui/limits.ts"

const now = 1800000000000
const week = { usedPercent: 82, windowDurationMins: 10080, resetsAt: now / 1000 + 3000 }
const short = { usedPercent: 92, windowDurationMins: 300, resetsAt: now / 1000 + 60 }

function credits(availableCount, credits) {
  return parseLimits({ rateLimits: { primary: week }, rateLimitResetCredits: { availableCount, credits } }, now).resets
}

test("available banked resets are sorted by expiry and require an account for selection", () => {
  const one = { status: "available", id: "unused", title: "Full reset", expiresAt: now / 1000 + 10 }
  const resets = credits(2, [{ ...one, expiresAt: null }, { ...one, status: "redeemed" },
    { ...one, status: "redeeming" }, one])
  assert.deepEqual(availableResets(resets, now), { count: 2, items: [
    { title: "Full reset", expires: now + 10000 }, { title: "Full reset", expires: null },
  ] })
  assert.equal(availableResets(resets, now + 10000).count, 1)
  assert.equal(availableResets(credits(1, [one]), now + 10000).count, 0)
})

test("the badge handles partial or missing reset details", () => {
  assert.deepEqual(availableResets(credits(2, null), now), { count: 2, items: [] })
  assert.equal(availableResets(credits(3, [{ status: "available", expiresAt: null }]), now).count, 3)
  assert.deepEqual(credits(0, []), { count: 0, items: [] })
  assert.equal(credits(-1, []), undefined)
})

test("a weekly limit can stand alone and Unix timestamps convert to milliseconds", () => {
  const result = parseLimits({ rateLimits: { planType: "prolite", primary: week, secondary: null } }, now)
  assert.deepEqual(result, { plan: "Pro Lite", periods: [{ minutes: 10080, left: 18, reset: now + 3000000 }] })
  assert.equal(duration(result.periods[0].minutes), "Неделя")
  assert.equal(nextDelay(result.periods, now), 300000)
})

test("the card shows the lowest remaining percentage and refreshes after the nearest reset", () => {
  const result = parseLimits({
    rateLimits: { limitId: "other", primary: { usedPercent: 99 } },
    rateLimitsByLimitId: { codex: { primary: week, secondary: short } },
  }, now)
  assert.deepEqual(result.periods.map(p => p.left), [8, 18])
  assert.equal(duration(result.periods[0].minutes), "5 ч")
  assert.equal(nextDelay(result.periods, now), 61000)
})

test("expired and invalid responses never count as available usage", () => {
  for (const primary of [null, {}, { usedPercent: "5" }, { usedPercent: -1 }, { usedPercent: 101 }, { ...week, resetsAt: 1 }]) {
    assert.equal(parseLimits({ rateLimits: { primary } }, now), undefined)
  }
  assert.equal(parseLimits({ rateLimits: { limitId: "other", primary: week } }, now), undefined)
  assert.equal(parseLimits({ rateLimits: { primary: { usedPercent: 100 } } }, now).periods[0].left, 0)
})

test("warnings trigger strictly below 10% and share a key until reset", () => {
  const p = { left: 9, reset: now + 60000, minutes: 300 }
  assert.equal(warningKey({ ...p, left: 10 }), "")
  assert.ok(warningKey(p))
  assert.equal(warningKey(p), warningKey({ ...p, left: 0 }))
  assert.notEqual(warningKey(p), warningKey({ ...p, reset: now + 80000 }))
  assert.equal(tone(10), "warning")
  assert.equal(tone(9), "danger")
  assert.equal(percent(0.5), "<1%")
  assert.equal(percent(0), "0%")
})
