import { test } from 'node:test'
import assert from 'node:assert/strict'
import { norwegianHolidays } from './norwegianHolidays.js'

test('fixed and Easter-based holidays are calculated for different years', () => {
  const days = norwegianHolidays(2027)
  for (const [date, name] of [
    ['2027-01-01', '1. januar – Første nyttårsdag'],
    ['2027-03-21', 'Palmesøndag'],
    ['2027-03-25', 'Skjærtorsdag'],
    ['2027-03-26', 'Langfredag'],
    ['2027-03-28', '1. påskedag'],
    ['2027-03-29', '2. påskedag'],
    ['2027-05-01', '1. mai – Arbeidernes internasjonale kampdag'],
    ['2027-05-06', 'Kristi himmelfartsdag'],
    ['2027-05-16', '1. pinsedag'],
    ['2027-05-17', '17. mai – Grunnlovsdagen / 2. pinsedag'],
    ['2027-12-25', '25. desember – Første juledag'],
    ['2027-12-26', '26. desember – Andre juledag'],
  ]) assert.equal(days.get(date), name)
  assert.equal(norwegianHolidays(2035).get('2035-03-25'), '1. påskedag')
  assert.equal(norwegianHolidays(2028).get('2028-04-16'), '1. påskedag')
  assert.equal(days.get('2027-03-27'), undefined)
})

test('moving holidays follow Easter across March and April', () => {
  for (const [year, easter, ascension, pentecostMonday] of [
    [2024, '2024-03-31', '2024-05-09', '2024-05-20'],
    [2025, '2025-04-20', '2025-05-29', '2025-06-09'],
    [2038, '2038-04-25', '2038-06-03', '2038-06-14'],
  ]) {
    const days = norwegianHolidays(year)
    assert.equal(days.get(easter), '1. påskedag')
    assert.equal(days.get(ascension), 'Kristi himmelfartsdag')
    assert.equal(days.get(pentecostMonday), '2. pinsedag')
  }
})
