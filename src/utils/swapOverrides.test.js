import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveDayStatus, formatHandoverLogistics } from './swapOverrides.js'

test('vacations, day overrides, saved days and rotation resolve in order', () => {
  const date = '2026-12-22'
  const visitationDays = { [date]: { status: 'pappa', note: 'Behold' } }
  const dayOverrides = { [date]: { override_status: 'mamma' } }
  const vacations = [{ id: 'v', created_at: '2026-01-01', start_date: date, end_date: date, parent: 'pappa' }]
  assert.equal(resolveDayStatus(date, { vacations, dayOverrides, visitationDays }), 'pappa_ferie')
  assert.equal(resolveDayStatus(date, { dayOverrides, visitationDays }), 'mamma')
  assert.equal(resolveDayStatus(date, { visitationDays }), 'pappa')
  assert.equal(resolveDayStatus(date), 'mamma')
  assert.equal(resolveDayStatus('2026-12-21'), 'pappa_mamma')
  assert.equal(resolveDayStatus(date, { visitationDays: { [date]: { status: 'none' } } }), 'mamma')
})

test('removing an override restores the unchanged saved day or rotation', () => {
  const date = '2026-12-22'
  const visitationDays = { [date]: { status: 'pappa', note: 'Behold' } }
  const original = structuredClone(visitationDays)
  const dayOverrides = { [date]: { override_status: 'mamma' } }
  assert.equal(resolveDayStatus(date, { dayOverrides, visitationDays }), 'mamma')
  delete dayOverrides[date]
  assert.equal(resolveDayStatus(date, { dayOverrides, visitationDays }), 'pappa')
  assert.deepEqual(visitationDays, original)
  assert.equal(resolveDayStatus(date, { dayOverrides }), 'mamma')
})

test('dates outside the schedule window are unassigned despite saved days, overrides, and vacations', () => {
  const vacations = [{ id: 'v', created_at: '2026-01-01', start_date: '2026-12-17', end_date: '2026-12-17', parent: 'pappa' }]
  for (const date of ['2026-12-17', '2028-01-01']) {
    assert.equal(resolveDayStatus(date, {
      visitationDays: { [date]: { status: 'mamma_pappa' } },
      dayOverrides: { [date]: { override_status: 'pappa' } },
      vacations,
    }), 'none')
    assert.equal(resolveDayStatus(date), 'none')
  }
})

test('schedule-window boundary dates retain saved and fallback statuses', () => {
  assert.equal(resolveDayStatus('2026-12-18'), 'mamma_pappa')
  assert.equal(resolveDayStatus('2027-12-31'), 'mamma_pappa')
  assert.equal(resolveDayStatus('2026-12-18', { visitationDays: { '2026-12-18': { status: 'pappa' } } }), 'pappa')
})

test('handover formatting trims and omits empty fields', () => {
  assert.deepEqual(formatHandoverLogistics({ pickup_text: '  SFO kl. 15.30  ', dropoff_text: ' Skole kl. 08.15 ' }), ['Henting: SFO kl. 15.30', 'Levering: Skole kl. 08.15'])
  assert.deepEqual(formatHandoverLogistics({ pickup_text: '  ', dropoff_text: ' Skole ' }), ['Levering: Skole'])
  assert.deepEqual(formatHandoverLogistics({}), [])
})
