import { test } from 'node:test'
import assert from 'node:assert/strict'
import { getChecklistTargetDate, getPackingProgress, getVisiblePackingItems, isPackingSwapDate } from './packing.js'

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
  const fallback = date => date === '2027-03-02' ? 'pappa_mamma' : 'mamma'
  const args = { selectedDate: '2027-01-01', today: '2027-01-01', visitationDays: {}, rotationFallback: fallback }
  assert.equal(getChecklistTargetDate(args), '2027-03-02')
  assert.equal(getChecklistTargetDate({ ...args, visitationDays: { '2027-03-02': { status: 'pappa' } } }), null)
  assert.equal(getChecklistTargetDate({ ...args, selectedDate: '2027-03-02', visitationDays: { '2027-03-02': { status: 'none' } } }), '2027-03-02')
})

test('a day override suppresses the underlying handover until removed', () => {
  const args = { selectedDate: '2026-12-21', today: '2026-12-20', visitationDays: days, rotationFallback, dayOverrides: { '2026-12-21': { override_status: 'mamma' } } }
  assert.equal(getChecklistTargetDate(args), '2027-01-01')
  assert.equal(getChecklistTargetDate({ ...args, dayOverrides: {} }), '2026-12-21')
})

test('out-of-window dates cannot resolve to a rotation swap or checklist target', () => {
  const fallback = () => 'pappa_mamma'
  assert.equal(isPackingSwapDate('2026-12-17', {}, fallback), false)
  assert.equal(isPackingSwapDate('2028-01-01', {}, fallback), false)
  assert.equal(getChecklistTargetDate({
    selectedDate: '2028-01-01',
    today: '2028-01-01',
    visitationDays: {},
    rotationFallback: fallback,
  }), null)
})

test('checks are independent for each handover and old checks remain intact', () => {
  const items = [{ id: 'a', active: true }, { id: 'b', active: true }, { id: 'c', active: false }]
  const checks = [{ swap_date: '2026-12-21', item_id: 'a', checked: true }]
  const forDate = date => checks.filter(check => check.swap_date === date)
  assert.deepEqual(getPackingProgress(items, forDate('2026-12-21')), { done: 1, total: 2 })
  assert.deepEqual(getPackingProgress(items, forDate('2027-01-01')), { done: 0, total: 2 })
  assert.deepEqual(getPackingProgress(items, forDate('2026-12-21')), { done: 1, total: 2 })
})

test('empty packing list has no visible items or progress', () => {
  const visible = getVisiblePackingItems([], '2026-12-18')
  assert.deepEqual(visible, [])
  assert.deepEqual(getPackingProgress(visible, []), { done: 0, total: 0 })
})

test('one-off items belong only to their handover and recurring items carry checks independently', () => {
  const items = [
    { id: 'one', active: true, locked: false, swap_date: '2026-12-18', sort_order: 0, created_at: '2026-01-01' },
    { id: 'recurring', active: true, locked: true, swap_date: null, sort_order: 9, created_at: '2026-01-01' },
    { id: 'hidden', active: false, locked: true, swap_date: null, sort_order: 0, created_at: '2026-01-01' },
  ]
  const checks = [{ swap_date: '2026-12-18', item_id: 'recurring', checked: true }]
  const first = getVisiblePackingItems(items, '2026-12-18')
  const next = getVisiblePackingItems(items, '2026-12-21')
  assert.deepEqual(first.map(item => item.id), ['recurring', 'one'])
  assert.deepEqual(next.map(item => item.id), ['recurring'])
  assert.deepEqual(getPackingProgress(first, checks.filter(check => check.swap_date === '2026-12-18')), { done: 1, total: 2 })
  assert.deepEqual(getPackingProgress(next, checks.filter(check => check.swap_date === '2026-12-21')), { done: 0, total: 1 })
})

test('visible items are ordered by lock, sort order, creation date and id', () => {
  const item = (id, locked, sort_order, created_at) => ({ id, active: true, locked, swap_date: locked ? null : '2026-12-18', sort_order, created_at })
  const items = [item('c', false, 1, '2026-01-02'), item('b', false, 1, '2026-01-01'), item('a', false, 1, '2026-01-01'), item('d', true, 5, '2026-01-02')]
  assert.deepEqual(getVisiblePackingItems(items, '2026-12-18').map(row => row.id), ['d', 'a', 'b', 'c'])
  assert.deepEqual(getVisiblePackingItems(items, null).map(row => row.id), ['d'])
})
