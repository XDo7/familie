import { afterEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { readScheduleCache, removeStorage, scheduleKeys, writeScheduleCache } from './scheduleCache.js'

const examples = {
  visitation_days: { date: '2026-12-15', status: 'mamma' },
  day_overrides: { date: '2026-12-15', override_status: 'pappa' },
  vacations: { id: 'v', start_date: '2026-12-15', end_date: '2026-12-17', created_at: '2026-01-01' },
  activities: { id: 'a', title: 'Fotball', schedule_type: 'single' },
}

function storage() {
  const data = new Map()
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  }
}

afterEach(() => { delete globalThis.localStorage })

test('all four versioned caches round-trip lists and overwrite deletions including empty lists', () => {
  globalThis.localStorage = storage()
  for (const table of Object.keys(scheduleKeys)) {
    const row = examples[table]
    const second = { ...row, [scheduleKeys[table]]: 'second' }
    const key = `visitation:cache:${table}:v1`
    writeScheduleCache(table, [row, second])
    assert.deepEqual(JSON.parse(localStorage.getItem(key)), [row, second])
    writeScheduleCache(table, [second])
    assert.deepEqual(readScheduleCache(table), [second])
    writeScheduleCache(table, [])
    assert.equal(localStorage.getItem(key), '[]')
    assert.deepEqual(readScheduleCache(table), [])
  }
})

test('corrupt JSON and invalid lists are discarded safely', () => {
  globalThis.localStorage = storage()
  for (const table of Object.keys(scheduleKeys)) {
    const key = `visitation:cache:${table}:v1`
    for (const value of ['{', '{}', '[null]']) {
      localStorage.setItem(key, value)
      assert.deepEqual(readScheduleCache(table), [])
      assert.equal(localStorage.getItem(key), null)
    }
  }
})

test('unavailable storage and quota failures do not throw', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { throw new Error('unavailable') },
  })
  for (const table of Object.keys(scheduleKeys)) {
    assert.deepEqual(readScheduleCache(table), [])
    assert.doesNotThrow(() => writeScheduleCache(table, [examples[table]]))
    assert.doesNotThrow(() => removeStorage(`visitation:cache:${table}:v1`))
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => '{', setItem: () => { throw new Error('quota') }, removeItem: () => { throw new Error('denied') } },
  })
  assert.deepEqual(readScheduleCache('vacations'), [])
  assert.doesNotThrow(() => writeScheduleCache('vacations', []))
})
