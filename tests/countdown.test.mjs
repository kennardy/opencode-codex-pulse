import assert from "node:assert/strict"
import test from "node:test"
import { shortTime, exactTime, localDate, tickDelay } from "../gui/countdown.ts"

const minute = 60000, hour = minute * 60, day = hour * 24
test("английский отсчёт и местная дата на границе суток", () => {
  assert.equal(shortTime(hour, false), "In 1 hour")
  assert.equal(shortTime(2 * day, false), "In 2 days")
  assert.equal(exactTime(59999, false), "In 1m 0s")
  assert.equal(localDate(Date.UTC(2026, 11, 31, 23, 15), 3600, false), "1 Jan 2027, 00:15:00")
})
test("дни, часы и минуты: склонение и границы единиц", () => {
  for (const [ms, expected] of [
    [day * 5, "Через 5 дней"], [day * 4 + hour * 10, "Через 4 дня"], [day, "Через 1 день"],
    [day - 1000, "Через 23 часа"], [hour * 21, "Через 21 час"], [hour * 14, "Через 14 часов"],
    [hour * 2, "Через 2 часа"], [hour, "Через 1 час"], [hour - 1000, "Через 59 минут"],
    [minute * 41, "Через 41 минуту"], [minute * 22, "Через 22 минуты"], [minute * 11, "Через 11 минут"],
    [minute, "Через 1 минуту"], [minute - 1, "Меньше минуты"], [0, "Обновление…"],
  ]) assert.equal(shortTime(ms), expected)
})

test("точный остаток до секунд, без отрицательных и преждевременно нулевых значений", () => {
  assert.equal(exactTime(4 * day + 10 * hour + 6 * minute + 42000), "Через 4 дн. 10 ч 6 мин 42 с")
  assert.equal(exactTime(hour), "Через 1 ч 0 мин 0 с")
  assert.equal(exactTime(59999), "Через 1 мин 0 с")
  assert.equal(exactTime(50), "Через 1 с")
  assert.equal(exactTime(-1), "Срок сброса наступил")
})

test("дата сброса учитывает местный часовой пояс и смену года", () => {
  const reset = Date.UTC(2026, 11, 31, 22, 3, 7)
  assert.equal(localDate(reset, 7200), "1 января 2027, 00:03:07")
  assert.equal(localDate(reset, -18000), "31 декабря 2026, 17:03:07")
})

test("таймер на границе часа и последней секунде, с точным режимом и без него", () => {
  assert.ok(tickDelay(hour + 700, 0, false) < 1000)
  assert.ok(tickDelay(hour + 36000, 0, false) > 35000)
  assert.ok(tickDelay(hour + 36005, 0, true) < 1000)
  assert.ok(tickDelay(20, 0, false) < 100)
  assert.ok(tickDelay(0, 1, false) > 1000)
})
