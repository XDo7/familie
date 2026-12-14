import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dateKey, generateCycle, monthDays, parseDate } from './calendar.js'

test('calendar starts on Monday and includes leap day', () => {
  const days = monthDays(new Date(2024, 1, 1))
  assert.equal(days.slice(0, 3).every(day => day === null), true)
  assert.equal(dateKey(days[3]), '2024-02-01')
  assert.equal(dateKey(days.at(-1)), '2024-02-29')
})

test('cycle repeats after 42 local calendar days, including across daylight saving and year boundaries', () => {
  const pattern = Array(42).fill('none')
  pattern[0] = 'pappa'
  pattern[41] = 'mamma_pappa'
  const rows = generateCycle('2026-03-02', 12, pattern)
  assert.equal(rows.length, 84)
  assert.deepEqual([rows[0].date, rows[41].date, rows[42].date], ['2026-03-02', '2026-04-12', '2026-04-13'])
  assert.deepEqual([rows[0].status, rows[41].status, rows[42].status], ['pappa', 'mamma_pappa', 'pappa'])
  assert.equal(dateKey(parseDate('2026-12-31')), '2026-12-31')
  assert.equal(generateCycle('2026-12-28', 6, pattern)[4].date, '2027-01-01')
})
