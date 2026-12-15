import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseRotationStatus } from './annualSchedule.js'
import { getTodayStaySummary } from './staySummary.js'

const dadRotation = () => 'pappa'
const summary = (overrides = {}) => getTodayStaySummary({
  today: '2026-12-18',
  visitationDays: {},
  vacations: [],
  rotationFallback: dadRotation,
  ...overrides,
})
const vacation = (start_date, end_date, parent = 'mamma') => ({
  id: '1', created_at: '2026-01-01', start_date, end_date, parent,
})

test('regular day counts down to the next swap with or without a time', () => {
  for (const [note, expected] of [['Henting KL 9:05', ' kl. 09.05'], ['Henting kl. 16.00', ' kl. 16.00'], [null, '']]) {
    const result = summary({ visitationDays: {
      '2026-12-18': { status: 'pappa' },
      '2026-12-22': { status: 'pappa_mamma', note },
    } })
    assert.equal(result.text, 'I dag er du hos Pappa')
    assert.equal(result.next, `Neste bytte: tirsdag${expected} (om 4 dager)`)
  }
})

test('tomorrow is formatted without a day count and excludes today', () => {
  const result = summary({ today: '2026-12-20', visitationDays: {
    '2026-12-20': { status: 'mamma_pappa' },
    '2026-12-21': { status: 'pappa_mamma', note: 'kl. 16.00' },
  } })
  assert.equal(result.next, 'Neste bytte: i morgen kl. 16.00')
})

test('vacations take precedence over base days and their start can precede a swap', () => {
  const days = {
    '2026-12-18': { status: 'pappa' },
    '2026-12-19': { status: 'mamma_pappa' },
    '2026-12-21': { status: 'pappa_mamma' },
  }
  const before = structuredClone(days)
  const vacations = [vacation('2026-12-19', '2026-12-20')]
  assert.equal(summary({ visitationDays: days, vacations }).next, 'Neste ferie: i morgen')
  assert.deepEqual(days, before)
  assert.deepEqual(summary({ today: '2026-12-19', visitationDays: days, vacations }), {
    status: 'mamma_ferie', text: 'I dag er du hos Mamma (ferie)', next: 'Neste bytte: mandag (om 2 dager)',
  })
  assert.equal(summary({ vacations: [vacation('2026-12-18', '2026-12-19', 'pappa')] }).text, 'I dag er du hos Pappa (ferie)')
})

test('both swap directions and existing vacation statuses are displayed', () => {
  for (const [status, text] of [
    ['pappa_mamma', 'Byttedag i dag (Pappa → Mamma)'],
    ['mamma_pappa', 'Byttedag i dag (Mamma → Pappa)'],
    ['mamma', 'I dag er du hos Mamma'],
    ['pappa_ferie', 'I dag er du hos Pappa (ferie)'],
    ['mamma_ferie', 'I dag er du hos Mamma (ferie)'],
  ]) assert.equal(summary({ visitationDays: { '2026-12-18': { status } } }).text, text)
})

test('before the active window the summary is unassigned and counts down to its first swap', () => {
  const result = summary({ today: '2026-12-14', rotationFallback: baseRotationStatus })
  assert.deepEqual(result, {
    status: 'none',
    text: 'Ingen aktiv turnus i dag',
    next: 'Neste bytte: fredag (om 4 dager)',
  })
})

test('manual pre-window days count down across the schedule boundary', () => {
  const visitationDays = {
    '2026-12-15': { status: 'mamma' },
    '2026-12-16': { status: 'mamma' },
    '2026-12-17': { status: 'mamma' },
    '2026-12-18': { status: 'mamma_pappa' },
  }
  assert.deepEqual(summary({ today: '2026-12-15', visitationDays }), {
    status: 'mamma', text: 'I dag er du hos Mamma', next: 'Neste bytte: fredag (om 3 dager)',
  })
  assert.equal(summary({ today: '2026-12-17', visitationDays }).next, 'Neste bytte: i morgen')
  visitationDays['2026-12-16'] = { status: 'pappa_mamma' }
  assert.equal(summary({ today: '2026-12-15', visitationDays }).next, 'Neste bytte: i morgen')
  assert.equal(summary({ today: '2026-12-15', visitationDays, dayOverrides: { '2026-12-16': { override_status: 'mamma' } } }).next, 'Neste bytte: fredag (om 3 dager)')
  assert.equal(summary({ today: '2026-12-15', visitationDays, vacations: [vacation('2026-12-15', '2026-12-15', 'pappa')] }).text, 'I dag er du hos Pappa (ferie)')
})

test('explicit unassigned days take precedence over rotation', () => {
  const result = getTodayStaySummary({ today: '2026-12-20', visitationDays: {
    '2026-12-20': { status: 'none', note: 'Hei' },
  }, vacations: [] })
  assert.equal(result.text, 'Ingen aktiv turnus i dag')
  assert.equal(result.next, 'Neste bytte: i morgen')
})

test('long countdowns use a Norwegian date and stop after 180 days', () => {
  assert.equal(summary({ today: '2027-06-28', vacations: [vacation('2027-07-10', '2027-07-12')] }).next, 'Neste ferie: 10. juli (om 12 dager)')
  assert.equal(summary({ today: '2027-01-01', vacations: [vacation('2027-06-30', '2027-06-30')] }).next, 'Neste ferie: 30. juni (om 180 dager)')
  assert.equal(summary({ today: '2027-01-01', vacations: [vacation('2027-07-01', '2027-07-01')] }).next, null)
})

test('a swap covered by an ongoing vacation is not presented as a handover', () => {
  const result = summary({ vacations: [vacation('2026-12-16', '2026-12-20')], visitationDays: {
    '2026-12-19': { status: 'mamma_pappa' },
    '2026-12-21': { status: 'pappa_mamma' },
  } })
  assert.equal(result.next, 'Neste bytte: mandag (om 3 dager)')
})

test('day overrides change today and suppress underlying upcoming swaps', () => {
  const visitationDays = { '2026-12-18': { status: 'pappa' }, '2026-12-19': { status: 'pappa_mamma' }, '2026-12-21': { status: 'mamma_pappa' } }
  const dayOverrides = { '2026-12-18': { override_status: 'mamma' }, '2026-12-19': { override_status: 'pappa' } }
  const result = summary({ visitationDays, dayOverrides })
  assert.equal(result.text, 'I dag er du hos Mamma')
  assert.equal(result.next, 'Neste bytte: mandag (om 3 dager)')
})
