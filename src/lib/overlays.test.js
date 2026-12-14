import { test } from 'node:test'
import assert from 'node:assert/strict'
import { activitiesForDate, validDate, validateRange, vacationForDate } from './overlays.js'

test('vacations include endpoints, resolve overlaps deterministically, and leave the base untouched', () => {
  const base = { status: 'pappa_mamma', note: 'Originalt notat' }
  const older = { id: 'a', parent: 'pappa', start_date: '2028-02-28', end_date: '2028-03-01', created_at: '2026-01-01' }
  const newer = { id: 'b', parent: 'mamma', start_date: '2028-02-29', end_date: '2028-03-02', created_at: '2026-02-01' }
  assert.equal(vacationForDate([older, newer], '2028-02-28'), older)
  assert.equal(vacationForDate([older, newer], '2028-02-29'), newer)
  assert.equal(vacationForDate([older], '2028-03-01'), older)
  assert.equal(vacationForDate([{ ...older, start_date: '2028-03-03', end_date: '2028-03-04' }], '2028-02-29'), null)
  assert.equal(vacationForDate([], '2028-02-29'), null)
  assert.deepEqual(base, { status: 'pappa_mamma', note: 'Originalt notat' })
  assert.equal(vacationForDate([{ ...older, id: 'a' }, { ...older, id: 'b' }], '2028-02-29').id, 'b')
})

test('activities match weekdays and inclusive optional bounds or a specific date', () => {
  const weekly = { id: '1', schedule_type: 'weekly', day_of_week: 1, start_date: '2028-02-28', end_date: '2028-03-06' }
  const single = { id: '2', schedule_type: 'single', specific_date: '2028-02-28' }
  const unlimited = { id: '3', schedule_type: 'weekly', day_of_week: 0, start_date: null, end_date: null }
  assert.deepEqual(activitiesForDate([weekly, single, unlimited], '2028-02-28'), [weekly, single])
  assert.deepEqual(activitiesForDate([weekly], '2028-03-06'), [weekly])
  assert.deepEqual(activitiesForDate([weekly], '2028-03-13'), [])
  assert.deepEqual(activitiesForDate([unlimited], '2028-03-05'), [unlimited])
})

test('date range validation rejects invalid dates and reversed bounds', () => {
  assert.equal(validDate('2028-02-29'), true)
  assert.equal(validDate('2027-02-29'), false)
  assert.throws(() => validateRange('', '', true), RangeError)
  assert.throws(() => validateRange('2027-03-02', '2027-03-01'), RangeError)
  assert.throws(() => validateRange('2027-02-29', ''), RangeError)
  assert.doesNotThrow(() => validateRange('', '2028-03-01'))
})
