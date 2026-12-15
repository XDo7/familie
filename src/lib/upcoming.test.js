import test from 'node:test'
import assert from 'node:assert/strict'
import { generateAnnualSchedule } from './annualSchedule.js'
import { isGenericScheduleNote, upcomingItems } from './upcoming.js'

const byDate = rows => Object.fromEntries(rows.map(row => [row.date, row]))

test('an override prevents an underlying swap from being presented as upcoming', () => {
  const days = { '2027-01-05': { status: 'mamma_pappa', note: 'Hentes tidligere' } }
  const overrides = { '2027-01-05': { override_status: 'mamma' } }
  assert.equal(upcomingItems(days, [], [], '2027-01-01', overrides).find(item => item.date === '2027-01-05').badge, 'Notat')
  assert.equal(upcomingItems(days, [], [], '2027-01-01').find(item => item.date === '2027-01-05').badge, 'Byttedag M → P')
})

test('excludes routine generated days but keeps special swaps and required dates', () => {
  const rows = generateAnnualSchedule(2027)
  const items = upcomingItems(byDate(rows), [], [], '2027-01-01')
  const dates = items.map(item => item.date)
  assert.ok(dates.includes('2027-03-05'))
  assert.equal(items.find(item => item.date === '2027-03-05').badge, 'Byttedag M → P')
  assert.ok(dates.includes('2027-04-01'))
  assert.ok(dates.includes('2027-12-24'))
  assert.ok(upcomingItems(byDate(rows), [], [], '2027-12-25').some(item => item.date === '2027-12-31'))
  assert.equal(items.find(item => item.date === '2027-01-22').badge, 'Jason har bursdag')
  assert.equal(items.find(item => item.date === '2027-03-06').badge, 'Pappa har bursdag')
  assert.ok(!dates.includes('2027-03-07'))
  assert.ok(!dates.includes('2027-07-10'))
})

test('keeps holiday handovers and custom notes without listing routine weekend copies', () => {
  const days = byDate(generateAnnualSchedule(2027))
  days['2027-05-01'].note = '17. mai-forberedelser'
  const items = upcomingItems(days, [], [], '2027-01-01')
  for (const date of ['2027-03-26', '2027-04-01', '2027-05-01', '2027-12-24', '2027-12-31']) {
    assert.ok(items.some(item => item.date === date), date)
  }
  assert.match(items.find(item => item.date === '2027-03-26').note, /Påskeferie/)
  assert.equal(items.find(item => item.date === '2027-05-01').note, '17. mai-forberedelser')
  for (const date of ['2027-03-27', '2027-03-28', '2027-04-17', '2027-04-18']) {
    assert.ok(!items.some(item => item.date === date), date)
  }
})

test('excludes conditional handover templates and generic summer notes on ordinary days', () => {
  const items = upcomingItems(byDate(generateAnnualSchedule(2028)), [], [], '2028-01-01')
  assert.ok(!items.some(item => item.note?.includes('ved ferie/planleggingsdag')))
  assert.ok(!items.some(item => item.badge.startsWith('Byttedag')))
  assert.ok(!items.some(item => item.date === '2028-07-08' || item.date === '2028-07-09'))
  assert.ok(isGenericScheduleNote('  Helg 3: noe'))
  assert.ok(isGenericScheduleNote('Dette er en Vanlig skoleuke'))
})

test('keeps custom weekend notes, special swaps and special dates without stored days', () => {
  const days = byDate([
    { date: '2027-01-02', status: 'pappa', note: 'Bursdag' },
    { date: '2027-01-03', status: 'mamma', note: 'Helg 2: Vinterferie kl. 16.00' },
    { date: '2027-01-04', status: 'pappa_mamma', note: 'Helg 2: Vinterferie kl. 16.00' },
    { date: '2027-01-05', status: 'mamma_pappa', note: 'Hentes tidligere' },
    { date: '2027-01-06', status: 'mamma_pappa', note: null },
    { date: '2027-01-07', status: 'mamma', note: 'Ferie hos Mamma' },
  ])
  const items = upcomingItems(days, [], [], '2027-01-01')
  assert.deepEqual(items.map(item => [item.date, item.badge]), [
    ['2027-01-02', 'Notat'], ['2027-01-04', 'Byttedag P → M'], ['2027-01-05', 'Byttedag M → P'],
    ['2027-01-22', 'Jason har bursdag'], ['2027-03-06', 'Pappa har bursdag'],
    ['2027-04-01', 'Høytid'], ['2027-05-19', 'Storebror har bursdag'], ['2027-09-13', 'Mamma har bursdag'], ['2027-12-24', 'Høytid'], ['2027-12-31', 'Høytid'],
    ['2028-01-22', 'Jason har bursdag'], ['2028-03-06', 'Pappa har bursdag'],
    ['2028-04-01', 'Høytid'], ['2028-05-19', 'Storebror har bursdag'], ['2028-09-13', 'Mamma har bursdag'], ['2028-12-24', 'Høytid'], ['2028-12-31', 'Høytid'],
  ])
})

test('lists each birthday in range once without replacing notes or swaps', () => {
  const days = { '2027-01-22': { status: 'mamma_pappa', note: 'Hentes tidligere' } }
  const birthdays = today => upcomingItems(days, [], [], today).filter(item => item.type === 'birthday')
  assert.deepEqual(birthdays('2027-01-22').map(item => item.date), ['2027-01-22', '2027-03-06', '2027-05-19', '2027-09-13', '2028-01-22', '2028-03-06', '2028-05-19', '2028-09-13'])
  assert.deepEqual(birthdays('2027-01-23').map(item => item.date), ['2027-03-06', '2027-05-19', '2027-09-13', '2028-01-22', '2028-03-06', '2028-05-19', '2028-09-13'])
  assert.deepEqual(birthdays('2027-12-31').map(item => [item.date, item.badge]), [
    ['2028-01-22', 'Jason har bursdag'], ['2028-03-06', 'Pappa har bursdag'], ['2028-05-19', 'Storebror har bursdag'], ['2028-09-13', 'Mamma har bursdag'],
  ])
  assert.deepEqual(birthdays('2029-12-31').map(item => [item.date, item.badge]), [
    ['2030-01-22', 'Jason har bursdag'], ['2030-03-06', 'Pappa har bursdag'], ['2030-05-19', 'Storebror har bursdag'], ['2030-09-13', 'Mamma har bursdag'],
  ])
  const items = upcomingItems(days, [], [], '2027-01-22').filter(item => item.date === '2027-01-22')
  assert.equal(items.length, 2)
  assert.equal(items.find(item => item.type === 'birthday').badge, 'Jason har bursdag')
  assert.equal(items.find(item => item.note).badge, 'Byttedag M → P')
})

test('lists each ongoing or upcoming vacation once and only single activities through next year', () => {
  const vacations = [
    { id: 'ongoing', start_date: '2027-01-01', end_date: '2027-01-12', parent: 'pappa' },
    { id: 'future', start_date: '2027-07-10', end_date: '2027-07-24', parent: 'mamma' },
    { id: 'past', start_date: '2026-12-01', end_date: '2027-01-09', parent: 'pappa' },
    { id: 'next-year', start_date: '2028-01-10', end_date: '2028-01-15', parent: 'pappa' },
    { id: 'boundary', start_date: '2028-12-31', end_date: '2029-01-02', parent: 'pappa' },
    { id: 'late', start_date: '2029-01-01', end_date: '2029-01-02', parent: 'pappa' },
  ]
  const activities = [
    { id: 'single', schedule_type: 'single', specific_date: '2027-01-11' },
    { id: 'weekly', schedule_type: 'weekly', day_of_week: 1 },
    { id: 'next-year', schedule_type: 'single', specific_date: '2028-01-10' },
    { id: 'boundary', schedule_type: 'single', specific_date: '2028-12-31' },
    { id: 'late', schedule_type: 'single', specific_date: '2029-01-01' },
  ]
  const items = upcomingItems({}, vacations, activities, '2027-01-10')
  assert.deepEqual(items.filter(item => item.vacation).map(item => item.vacation.id), ['ongoing', 'future'])
  assert.deepEqual(items.find(item => item.vacation?.id === 'ongoing').vacation, {
    ...vacations[0], start_date: '2027-01-10', end_date: '2027-01-12',
  })
  assert.deepEqual(items.filter(item => item.activity).map(item => item.activity.id), ['single', 'next-year', 'boundary'])
})

test('sorts all matching items without a count cap through December 31 of next year', () => {
  const activities = Array.from({ length: 25 }, (_, index) => ({
    id: `${index}`, schedule_type: 'single', specific_date: `2028-03-${String(index + 1).padStart(2, '0')}`,
  })).reverse()
  const days = byDate([
    { date: '2028-02-28', note: 'Past note' },
    { date: '2028-02-29', note: 'Today' },
    { date: '2029-12-31', note: 'End of range' },
    { date: '2030-01-01', note: 'Outside range' },
  ])
  const items = upcomingItems(days, [], activities, '2028-02-29')
  assert.equal(items.filter(item => item.activity).length, 25)
  assert.equal(items[0].date, '2028-02-29')
  assert.equal(items.at(-1).date, '2029-12-31')
  assert.equal(items.at(-1).note, 'End of range')
  assert.ok(!items.some(item => item.note === 'Past note' || item.note === 'Outside range'))
  assert.deepEqual(items.map(item => item.date), items.map(item => item.date).toSorted())
})
