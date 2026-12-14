import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getChecklistTargetDate, getPackingProgress } from './packing.js'

const rotationFallback = () => 'pappa'
const days = {
  '2026-12-21': { status: 'pappa_mamma' },
  '2027-01-01': { status: 'mamma_pappa' },
}
const target = selectedDate => getChecklistTargetDate({ selectedDate, today: '2026-12-20', visitationDays: days, rotationFallback })

test('selected handover targets that date, even if it is in the past', () => {
  assert.equal(target('2026-12-21'), '2026-12-21')
  assert.equal(getChecklistTargetDate({ selectedDate: '2026-12-21', today: '2027-01-02', visitationDays: days, rotationFallback }), '2026-12-21')
})

test('other selected days target the next handover from today', () => {
  assert.equal(target('2027-02-01'), '2026-12-21')
  assert.equal(getChecklistTargetDate({ selectedDate: '2026-12-20', today: '2026-12-21', visitationDays: days, rotationFallback }), '2026-12-21')
  assert.equal(getChecklistTargetDate({ selectedDate: '2026-12-20', today: '2026-12-20', visitationDays: days, rotationFallback, vacations: [{ id: 'v', created_at: '2026-01-01', start_date: '2026-12-21', end_date: '2026-12-21' }] }), '2027-01-01')
  assert.equal(getChecklistTargetDate({ selectedDate: '2026-12-20', today: '2026-12-20', visitationDays: {}, rotationFallback }), null)
})

test('fallback rotation respects explicit days and the 60-day boundary', () => {
  const fallback = date => date === '2026-03-02' ? 'pappa_mamma' : 'mamma'
  const args = { selectedDate: '2026-01-01', today: '2026-01-01', visitationDays: {}, rotationFallback: fallback }
  assert.equal(getChecklistTargetDate(args), '2026-03-02')
  assert.equal(getChecklistTargetDate({ ...args, visitationDays: { '2026-03-02': { status: 'pappa' } } }), null)
  assert.equal(getChecklistTargetDate({ ...args, selectedDate: '2026-03-02', visitationDays: { '2026-03-02': { status: 'none' } } }), '2026-03-02')
})

test('checks are independent for each handover and old checks remain intact', () => {
  const items = [{ id: 'a', active: true }, { id: 'b', active: true }, { id: 'c', active: false }]
  const checks = [{ swap_date: '2026-12-21', item_id: 'a', checked: true }]
  const forDate = date => checks.filter(check => check.swap_date === date)
  assert.deepEqual(getPackingProgress(items, forDate('2026-12-21')), { done: 1, total: 2 })
  assert.deepEqual(getPackingProgress(items, forDate('2027-01-01')), { done: 0, total: 2 })
  assert.deepEqual(getPackingProgress(items, forDate('2026-12-21')), { done: 1, total: 2 })
})
