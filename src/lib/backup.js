import { validDate } from './overlays.js'

export const backupTables = {
  visitation_days: 'date',
  vacations: 'id',
  activities: 'id',
  shift_templates: 'id',
}

const statuses = ['none', 'pappa', 'mamma', 'pappa_mamma', 'mamma_pappa', 'pappa_ferie', 'mamma_ferie']
const templateStatuses = ['none', 'pappa', 'mamma', 'pappa_mamma', 'mamma_pappa']
const uuid = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
const optionalText = value => value === null || typeof value === 'string'
const optionalDate = value => value === null || (typeof value === 'string' && validDate(value))

const validators = {
  visitation_days: row => typeof row.date === 'string' && validDate(row.date) && statuses.includes(row.status) && optionalText(row.note) && timestamp(row.updated_at),
  vacations: row => uuid(row.id) && ['pappa', 'mamma'].includes(row.parent) && typeof row.start_date === 'string' && validDate(row.start_date) && typeof row.end_date === 'string' && validDate(row.end_date) && row.start_date <= row.end_date && optionalText(row.title) && timestamp(row.created_at),
  activities: row => uuid(row.id) && typeof row.title === 'string' && row.title.trim() && ['weekly', 'single'].includes(row.schedule_type) && (row.day_of_week === null || (Number.isInteger(row.day_of_week) && row.day_of_week >= 0 && row.day_of_week <= 6)) && optionalDate(row.specific_date) && optionalDate(row.start_date) && optionalDate(row.end_date) && (!row.start_date || !row.end_date || row.start_date <= row.end_date) && optionalText(row.time_label) && optionalText(row.location) && timestamp(row.created_at) && (row.schedule_type === 'weekly' ? row.day_of_week !== null : row.specific_date !== null),
  shift_templates: row => Number.isInteger(row.id) && row.id >= -2147483648 && row.id <= 2147483647 && Array.isArray(row.pattern) && row.pattern.length === 42 && row.pattern.every(value => templateStatuses.includes(value)) && timestamp(row.updated_at),
}

export function validateBackup(backup) {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup) || backup.version !== 1 || !timestamp(backup.exported_at)) throw new Error('Ugyldig sikkerhetskopi eller versjon.')
  for (const [table, key] of Object.entries(backupTables)) {
    const rows = backup[table]
    if (!Array.isArray(rows) || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row) || !validators[table](row)) || new Set(rows.map(row => row[key])).size !== rows.length) {
      throw new Error(`Ugyldige data i ${table}.`)
    }
  }
  return backup
}

export async function createBackup(client) {
  const entries = await Promise.all(Object.entries(backupTables).map(async ([table, key]) => {
    const rows = []
    let last = null
    while (true) {
      let query = client.from(table).select('*').order(key).limit(500)
      if (last !== null) query = query.gt(key, last)
      const { data, error } = await query
      if (error) throw new Error(`Kunne ikke hente ${table}: ${error.message}`)
      rows.push(...data)
      if (data.length < 500) break
      last = data.at(-1)[key]
    }
    return [table, rows]
  }))
  return validateBackup({ version: 1, exported_at: new Date().toISOString(), ...Object.fromEntries(entries) })
}

export async function restoreBackup(client, backup) {
  validateBackup(backup)
  for (const [table, key] of Object.entries(backupTables)) {
    if (!backup[table].length) continue
    const { error } = await client.from(table).upsert(backup[table], { onConflict: key })
    if (error) throw new Error(`Kunne ikke gjenopprette ${table}: ${error.message}. Tidligere tabeller kan allerede være endret.`)
  }
}
