import test from 'node:test'
import assert from 'node:assert/strict'
import { createBackup, restoreBackup, validateBackup } from './backup.js'

const time = '2026-12-14T03:00:00.000Z'
const day = { date: '2026-12-14', status: 'pappa', note: 'Notat', updated_at: time }
const backup = () => ({
  version: 1, exported_at: time, visitation_days: [day],
  vacations: [{ id: '00000000-0000-0000-0000-000000000001', parent: 'pappa', start_date: '2026-12-14', end_date: '2026-12-15', title: null, created_at: time }],
  activities: [{ id: '00000000-0000-0000-0000-000000000002', title: 'Fotball', schedule_type: 'weekly', day_of_week: 1, specific_date: null, start_date: null, end_date: null, time_label: null, location: null, created_at: time }],
  shift_templates: [{ id: 1, pattern: Array(42).fill('none'), updated_at: time }],
})

test('validates version, all tables, row fields and duplicate keys', () => {
  assert.equal(validateBackup(backup()).visitation_days[0].note, 'Notat')
  assert.throws(() => validateBackup({ ...backup(), version: 2 }))
  assert.throws(() => validateBackup({ ...backup(), activities: undefined }))
  assert.throws(() => validateBackup({ ...backup(), visitation_days: [day, day] }))
  assert.throws(() => validateBackup({ ...backup(), shift_templates: [{ id: 1, pattern: [], updated_at: time }] }))
  assert.throws(() => validateBackup({ ...backup(), vacations: [{ ...backup().vacations[0], end_date: '2026-02-30' }] }))
})

test('exports every page rather than only the first 500 rows', async () => {
  const rows = Array.from({ length: 501 }, (_, i) => ({ ...day, date: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10) }))
  const client = {
    from(table) {
      let last = null
      return {
        select() { return this }, order() { return this }, limit() { return this },
        gt(_key, value) { last = value; return this },
        then(resolve) { resolve({ data: table === 'visitation_days' ? rows.filter(row => !last || row.date > last).slice(0, 500) : [], error: null }) },
      }
    },
  }
  const result = await createBackup(client)
  assert.equal(result.visitation_days.length, 501)
  assert.deepEqual(result.shift_templates, [])
})

test('validates before restoring and reports partial failures', async () => {
  const calls = []
  const client = { from(table) { return { upsert(rows, options) {
    calls.push({ table, rows, options })
    return { error: table === 'vacations' ? { message: 'denied' } : null }
  } } } }
  await assert.rejects(restoreBackup(client, { ...backup(), activities: null }))
  assert.equal(calls.length, 0)
  await assert.rejects(restoreBackup(client, backup()), /vacations.*denied.*allerede/)
  assert.deepEqual(calls.map(call => call.table), ['visitation_days', 'vacations'])
  assert.equal(calls[0].options.onConflict, 'date')
})
