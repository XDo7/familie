import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseRotationStatus } from './annualSchedule.js'
import { vacationBoundary, vacationRows } from './vacation.js'

test('vacation ranges include both dates across leap days and year boundaries', () => {
  const rows = vacationRows('2028-02-28', '2028-03-01', 'pappa', '  Sommerferie  ')
  assert.deepEqual(rows.map(({ date, status, note }) => [date, status, note]), [
    ['2028-02-28', 'pappa_ferie', 'Sommerferie'],
    ['2028-02-29', 'pappa_ferie', 'Sommerferie'],
    ['2028-03-01', 'pappa_ferie', 'Sommerferie'],
  ])
  assert.deepEqual(vacationRows('2027-12-31', '2028-01-01', 'mamma', '').map(row => [row.date, row.note]), [['2027-12-31', 'Ferie hos Mamma'], ['2028-01-01', 'Ferie hos Mamma']])
  assert.throws(() => vacationRows('2027-02-29', '2027-03-01', 'pappa', ''), RangeError)
  assert.throws(() => vacationRows('2027-03-02', '2027-03-01', 'pappa', ''), RangeError)
})

test('vacation boundaries distinguish starts, ends, single days and changed notes', () => {
  const rows = vacationRows('2027-01-01', '2027-01-03', 'pappa', '')
  const days = Object.fromEntries(rows.map(row => [row.date, row]))
  assert.deepEqual(rows.map(row => vacationBoundary(row, days)), ['start', null, 'slutt'])
  days['2027-01-02'] = { ...days['2027-01-02'], note: 'Annet' }
  assert.equal(vacationBoundary(days['2027-01-02'], days), 'start og slutt')
  assert.equal(vacationBoundary({ status: 'mamma', date: '2027-01-02' }, days), null)
})

test('vacation indicator uses the anchored rotation before and after the anchor', () => {
  assert.equal(baseRotationStatus('2026-12-18'), 'mamma_pappa')
  assert.equal(baseRotationStatus('2026-12-21'), 'pappa_mamma')
  assert.equal(baseRotationStatus('2026-12-22'), 'mamma')
  assert.equal(baseRotationStatus('2027-02-01'), 'pappa_mamma')
})
