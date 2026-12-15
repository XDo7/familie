export const scheduleKeys = {
  visitation_days: 'date',
  day_overrides: 'date',
  vacations: 'id',
  activities: 'id',
}

const cacheKey = table => `visitation:cache:${table}:v1`

export function readStorage(key) {
  try { return localStorage.getItem(key) } catch { return null }
}

export function writeStorage(key, value) {
  try { localStorage.setItem(key, value) } catch { /* Storage is optional. */ }
}

export function removeStorage(key) {
  try { localStorage.removeItem(key) } catch { /* Storage is optional. */ }
}

export function validScheduleRows(table, rows) {
  const key = scheduleKeys[table]
  return Boolean(key) && Array.isArray(rows) && rows.every(row =>
    row && typeof row === 'object' && !Array.isArray(row) && typeof row[key] === 'string' &&
    (table !== 'visitation_days' || typeof row.status === 'string') &&
    (table !== 'day_overrides' || typeof row.override_status === 'string') &&
    (table !== 'vacations' || (typeof row.start_date === 'string' && typeof row.end_date === 'string' && typeof row.created_at === 'string')) &&
    (table !== 'activities' || (typeof row.title === 'string' && typeof row.schedule_type === 'string'))
  )
}

export function readScheduleCache(table) {
  const raw = readStorage(cacheKey(table))
  if (raw === null) return []
  try {
    const rows = JSON.parse(raw)
    if (validScheduleRows(table, rows)) return rows
  } catch { /* Discard malformed cached data. */ }
  removeStorage(cacheKey(table))
  return []
}

export function writeScheduleCache(table, rows) {
  if (!validScheduleRows(table, rows)) throw new TypeError(`Invalid schedule rows for ${table}`)
  writeStorage(cacheKey(table), JSON.stringify(rows))
}
