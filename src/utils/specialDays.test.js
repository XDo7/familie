import test from 'node:test'
import assert from 'node:assert/strict'
import { getSpecialDay } from './specialDays.js'

test('marks 22 January as a birthday every year', () => {
  for (const date of ['2027-01-22', '2028-01-22']) {
    assert.deepEqual(getSpecialDay(date), { type: 'birthday', label: 'Bursdag', date })
  }
  for (const date of ['2027-01-21', '2027-02-22']) {
    assert.equal(getSpecialDay(date), null)
  }
})
