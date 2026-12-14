import { test } from 'node:test'
import assert from 'node:assert/strict'
import { baseRotationStatus, generateAnnualSchedule, isWithinScheduleWindow, SCHEDULE_END_DATE, SCHEDULE_START_DATE } from './annualSchedule.js'

const byDate = rows => Object.fromEntries(rows.map(row => [row.date, row]))
const warning = 'OBS: Samme forelder 2 år på rad i turnus – den andre forelderen har rett til bytte (kl. 12.00 til kl. 12.00 neste dag)'

test('the six-week cycle starts on Monday and repeats across the year boundary', () => {
  for (const [date, status] of [
    ['2026-12-20', 'pappa'],
    ['2026-12-21', 'pappa_mamma'],
    ['2026-12-25', 'mamma'],
    ['2027-01-01', 'mamma_pappa'],
    ['2027-01-08', 'mamma'],
    ['2027-01-15', 'mamma'],
    ['2027-01-22', 'mamma_pappa'],
    ['2027-01-29', 'mamma_pappa'],
    ['2027-02-01', 'pappa_mamma'],
  ]) assert.equal(baseRotationStatus(date), status, date)
})

test('the rotation is active only on the inclusive schedule window boundaries', () => {
  assert.equal(SCHEDULE_START_DATE, '2026-12-18')
  assert.equal(SCHEDULE_END_DATE, '2027-12-31')
  assert.equal(isWithinScheduleWindow('2026-12-17'), false)
  assert.equal(isWithinScheduleWindow('2026-12-18'), true)
  assert.equal(isWithinScheduleWindow('2027-12-31'), true)
  assert.equal(isWithinScheduleWindow('2028-01-01'), false)
  assert.equal(baseRotationStatus('2026-12-17'), 'none')
  assert.equal(baseRotationStatus('2026-12-18'), 'mamma_pappa')
  assert.equal(baseRotationStatus('2027-12-31'), 'mamma_pappa')
  assert.equal(baseRotationStatus('2028-01-01'), 'none')
})

test('annual schedules contain only the selected calendar year, including leap day', () => {
  for (const [year, length, first] of [[2026, 14, '2026-12-18'], [2027, 365, '2027-01-01'], [2028, 366, '2028-01-01'], [2029, 365, '2029-01-01'], [2030, 365, '2030-01-01'], [2031, 365, '2031-01-01']]) {
    const rows = generateAnnualSchedule(year)
    assert.equal(rows.length, length)
    assert.equal(rows[0].date, first)
    assert.equal(rows.at(-1).date, `${year}-12-31`)
    assert.equal(new Set(rows.map(row => row.date)).size, length)
  }
  const schedule2026 = generateAnnualSchedule(2026).map(row => row.date)
  assert.deepEqual(schedule2026, Array.from({ length: 14 }, (_, index) => `2026-12-${String(index + 18).padStart(2, '0')}`))
  assert.deepEqual(generateAnnualSchedule(2027).map(row => row.date).slice(0, 1), ['2027-01-01'])
  assert.deepEqual(generateAnnualSchedule(2027).map(row => row.date).slice(-1), ['2027-12-31'])
  assert.deepEqual(generateAnnualSchedule(2025), [])
  assert.ok(byDate(generateAnnualSchedule(2028))['2028-02-29'])
  assert.throws(() => generateAnnualSchedule(2032), RangeError)
})

test('rotation is anchored independently of generation order and repeats every 42 days', () => {
  const expected = [
    'pappa_mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma',
    'mamma', 'mamma', 'mamma', 'mamma', 'mamma_pappa', 'pappa', 'pappa',
    'pappa_mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma',
    'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma',
    'mamma', 'mamma', 'mamma', 'mamma', 'mamma_pappa', 'pappa', 'pappa',
    'pappa_mamma', 'mamma', 'mamma', 'mamma', 'mamma_pappa', 'pappa', 'pappa',
  ]
  const first = byDate(generateAnnualSchedule(2026))
  assert.deepEqual(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21'].map(date => first[date].status), ['mamma_pappa', 'pappa', 'pappa', 'pappa_mamma'])
  for (const year of [2028, 2031, 2027, 2029, 2030]) {
    for (const row of generateAnnualSchedule(year)) {
      const days = (Date.parse(`${row.date}T00:00:00Z`) - Date.UTC(2026, 11, 21)) / 86400000
      assert.equal(row.status, expected[((days % 42) + 42) % 42], row.date)
    }
  }
})

test('specific weekend notes include the Monday and cross year boundaries', () => {
  const rows = { ...byDate(generateAnnualSchedule(2026)), ...byDate(generateAnnualSchedule(2027)), ...byDate(generateAnnualSchedule(2028)) }
  for (const [start, note] of [
    ['2026-12-18', 'Helg 6: Siste skoledag fredag; levering mandag kl. 16.00 (juleferie)'],
    ['2027-01-01', 'Helg 2: Juleferie – overlevering fredag kl. 16.00 (og mandag kl. 16.00 ved planleggingsdag)'],
    ['2027-01-22', 'Helg 5: Vanlig skoleuke (fredag etter skole/SFO til mandag skolestart)'],
    ['2027-01-29', 'Helg 6: Vanlig skoleuke'],
    ['2027-02-12', 'Helg 2: Vanlig skoleuke'],
    ['2027-03-05', 'Helg 5: Vinterferie (uke 9) – overlevering fredag kl. 16.00'],
    ['2027-03-12', 'Helg 6: Vanlig skoleuke'],
    ['2027-03-26', 'Helg 2: Påskeferie (2. påskedag 29. mars) – overlevering fredag og mandag kl. 16.00'],
    ['2027-04-16', 'Helg 5: Vanlig skoleuke'],
    ['2027-04-23', 'Helg 6: Vanlig skoleuke'],
    ['2027-05-07', 'Helg 2: Kristi himmelfartsdag 6. mai (sjekk evt. planleggingsdag fredag 7. mai)'],
    ['2027-05-28', 'Helg 5: Vanlig skoleuke'],
    ['2027-06-04', 'Helg 6: Vanlig skoleuke'],
    ['2027-06-18', 'Helg 2: Siste skolehelg før sommerferien'],
    ['2027-07-09', 'Helg 5: Sommerferie (kan erstattes av avtalt sammenhengende 2-ukers ferie)'],
    ['2027-07-16', 'Helg 6: Sommerferie (kan erstattes av avtalt sammenhengende 2-ukers ferie)'],
    ['2027-07-30', 'Helg 2: Sommerferie (kan erstattes av avtalt sammenhengende 2-ukers ferie)'],
    ['2027-08-20', 'Helg 5: Vanlig skoleuke'],
    ['2027-08-27', 'Helg 6: Vanlig skoleuke'],
    ['2027-09-10', 'Helg 2: Vanlig skoleuke'],
    ['2027-10-01', 'Helg 5: Vanlig skoleuke'],
    ['2027-10-08', 'Helg 6: Høstferie (uke 40) – overlevering fredag kl. 16.00'],
    ['2027-10-22', 'Helg 2: Vanlig skoleuke'],
    ['2027-11-12', 'Helg 5: Vanlig skoleuke'],
    ['2027-11-19', 'Helg 6: Vanlig skoleuke'],
    ['2027-12-03', 'Helg 2: Vanlig skoleuke'],
    ['2027-12-24', 'Helg 5: Juleferie – Julaften (24. des.) faller på fars helg (overlevering fredag kl. 12.00 og mandag kl. 16.00)'],
    ['2027-12-31', 'Helg 6: Juleferie – Nyttårsaften (31. des.) faller på fars helg (overlevering fredag kl. 12.00 og mandag kl. 16.00 ved planleggingsdag)'],
  ]) {
    const time = Date.parse(`${start}T00:00:00Z`)
    for (let offset = 0; offset < 4; offset++) {
      const date = new Date(time + offset * 86400000).toISOString().slice(0, 10)
      assert.ok(rows[date].note.includes(note), date)
    }
  }
  assert.equal(rows['2028-01-04'].note, null)
})

test('recurring notes apply only to relevant days and coexist with weekend notes', () => {
  for (let year = 2027; year <= 2031; year++) {
    const rows = byDate(generateAnnualSchedule(year))
    assert.ok(rows[`${year}-04-01`].note.includes('Frist 1. april for avklaring av sommerferie (inntil 2 sammenhengende uker per forelder)'))
    const previous = byDate(generateAnnualSchedule(year - 1))
    for (const day of ['24', '31']) {
      const key = `${year}-12-${day}`
      const previousKey = `${year - 1}-12-${day}`
      const parent = status => ['pappa', 'mamma_pappa'].includes(status) ? 'pappa' : 'mamma'
      assert.equal(rows[key].note?.includes(warning) || false, parent(rows[key].status) === parent(previous[previousKey].status), key)
    }
  }
  const rows = generateAnnualSchedule(2028)
  const summer = rows.find(row => row.date.startsWith('2028-07') && row.status === 'mamma_pappa')
  assert.equal(summer.note, 'Sommerferie (kan erstattes av avtalt sammenhengende 2-ukers ferie)')
  assert.match(rows.find(row => row.date.startsWith('2028-03') && row.status === 'mamma_pappa').note, /^Helg [256]: Fredag etter skole\/SFO/)
  assert.equal(rows.find(row => row.date.startsWith('2028-07') && row.status === 'mamma' && new Date(`${row.date}T00:00:00Z`).getUTCDay() === 5).note, null)
})
