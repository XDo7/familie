const DAY = 86400000
export const SCHEDULE_START_DATE = '2026-12-18'
export const SCHEDULE_END_DATE = '2027-12-31'
const anchor = Date.UTC(2026, 11, 21)
const pattern = [
  'pappa_mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma',
  'mamma', 'mamma', 'mamma', 'mamma', 'mamma_pappa', 'pappa', 'pappa',
  'pappa_mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma',
  'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma', 'mamma',
  'mamma', 'mamma', 'mamma', 'mamma', 'mamma_pappa', 'pappa', 'pappa',
  'pappa_mamma', 'mamma', 'mamma', 'mamma', 'mamma_pappa', 'pappa', 'pappa',
]

const specialWeekends = [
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
]

const specialNotes = new Map()
for (const [start, note] of specialWeekends) {
  const friday = Date.parse(`${start}T00:00:00Z`)
  for (let offset = 0; offset < 4; offset++) {
    specialNotes.set(new Date(friday + offset * DAY).toISOString().slice(0, 10), note)
  }
}

export function isWithinScheduleWindow(dateStr) {
  return dateStr >= SCHEDULE_START_DATE && dateStr <= SCHEDULE_END_DATE
}

function cycleIndex(time) {
  const days = Math.floor((time - anchor) / DAY)
  return ((days % 42) + 42) % 42
}

export function baseRotationStatus(date) {
  if (!isWithinScheduleWindow(date)) return 'none'
  return pattern[cycleIndex(Date.parse(`${date}T00:00:00Z`))]
}

function parentAtNoon(time) {
  const status = pattern[cycleIndex(time)]
  return status === 'pappa' || status === 'mamma_pappa' ? 'pappa' : 'mamma'
}

function weekendNote(time, key) {
  if (specialNotes.has(key)) return specialNotes.get(key)
  const day = new Date(time).getUTCDay()
  if (![5, 6, 0, 1].includes(day)) return null
  const friday = time - ({ 5: 0, 6: 1, 0: 2, 1: 3 }[day] * DAY)
  const fridayDate = new Date(friday)
  if (fridayDate.getUTCFullYear() < 2028 || pattern[cycleIndex(friday)] !== 'mamma_pappa') return null
  const week = Math.floor(cycleIndex(friday) / 7) + 1
  if (fridayDate.getUTCMonth() === 6) return 'Sommerferie (kan erstattes av avtalt sammenhengende 2-ukers ferie)'
  return `Helg ${week}: Fredag etter skole/SFO til mandag skolestart (kl. 16.00 ved ferie/planleggingsdag)`
}

export function generateAnnualSchedule(year) {
  if (!Number.isInteger(year) || year > 2031) throw new RangeError('Ugyldig år')
  const start = Math.max(Date.UTC(year, 0, 1), Date.parse(`${SCHEDULE_START_DATE}T00:00:00Z`))
  const end = Date.UTC(year + 1, 0, 1)
  if (start >= end) return []
  const updatedAt = new Date().toISOString()
  const rows = []
  for (let time = start; time < end; time += DAY) {
    const key = new Date(time).toISOString().slice(0, 10)
    const notes = []
    const weekend = weekendNote(time, key)
    if (weekend) notes.push(weekend)
    if (year >= 2027 && key.endsWith('-04-01')) notes.push('Frist 1. april for avklaring av sommerferie (inntil 2 sammenhengende uker per forelder)')
    if (year >= 2027 && (key.endsWith('-12-24') || key.endsWith('-12-31'))) {
      const previous = Date.UTC(year - 1, 11, Number(key.slice(-2)))
      if (parentAtNoon(time) === parentAtNoon(previous)) notes.push('OBS: Samme forelder 2 år på rad i turnus – den andre forelderen har rett til bytte (kl. 12.00 til kl. 12.00 neste dag)')
    }
    rows.push({ date: key, status: pattern[cycleIndex(time)], note: notes.join('\n') || null, updated_at: updatedAt })
  }
  return rows
}
