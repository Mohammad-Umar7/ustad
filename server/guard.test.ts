import { expect, test } from 'vitest'
import { dailyLimit } from './guard'

const HOUR = 3_600_000

test('one person cannot use up more than their share of careful looks', () => {
  const ok = dailyLimit(2, 10)
  expect([ok('a', HOUR * 30), ok('a', HOUR * 30), ok('a', HOUR * 30)]).toEqual([true, true, false])
  expect(ok('b', HOUR * 30)).toBe(true)
})

test('everybody together stops at the total, and a refused look is not counted', () => {
  const ok = dailyLimit(5, 3)
  expect(['a', 'b', 'c', 'd'].map((p) => ok(p, HOUR * 30))).toEqual([true, true, true, false])
})

test('the count starts again a day later', () => {
  const ok = dailyLimit(1, 1)
  expect(ok('a', HOUR * 30)).toBe(true)
  expect(ok('a', HOUR * 53)).toBe(false)
  expect(ok('a', HOUR * 54)).toBe(true)
})
