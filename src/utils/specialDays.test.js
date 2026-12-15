import test from 'node:test'
import assert from 'node:assert/strict'
import { getSpecialDay } from './specialDays.js'

test('marks all birthdays every year', () => {
  for (const year of [2027, 2028, 2030]) {
    for (const [suffix, person, label] of [
      ['01-22', 'jason', 'Jason har bursdag'],
      ['03-06', 'pappa', 'Pappa har bursdag'],
      ['05-19', 'storebror', 'Storebror har bursdag'],
      ['09-13', 'mamma', 'Mamma har bursdag'],
    ]) {
      const date = `${year}-${suffix}`
      assert.deepEqual(getSpecialDay(date), { type: 'birthday', person, label, date })
    }
  }
  for (const date of ['2027-01-21', '2027-02-22', '2027-03-05', '2027-03-07', '2027-05-18', '2027-05-20', '2027-09-12', '2027-09-14']) {
    assert.equal(getSpecialDay(date), null)
  }
})
