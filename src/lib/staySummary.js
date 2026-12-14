import { baseRotationStatus, isWithinScheduleWindow, SCHEDULE_START_DATE } from './annualSchedule.js'
import { resolveDayStatus } from '../utils/swapOverrides.js'

const DAY = 86400000
const swapText = {
  pappa_mamma: 'Byttedag i dag (Pappa → Mamma)',
  mamma_pappa: 'Byttedag i dag (Mamma → Pappa)',
  dad_to_mom: 'Byttedag i dag (Pappa → Mamma)',
  mom_to_dad: 'Byttedag i dag (Mamma → Pappa)',
}
const weekdayFormat = new Intl.DateTimeFormat('nb-NO', { weekday: 'long', timeZone: 'UTC' })
const dateFormat = new Intl.DateTimeFormat('nb-NO', { day: 'numeric', month: 'long', timeZone: 'UTC' })

export function getTodayStaySummary({ today, visitationDays, vacations, dayOverrides = {}, rotationFallback = baseRotationStatus }) {
  const statusForDate = date => resolveDayStatus(date, { visitationDays, vacations, dayOverrides, rotationFallback })
  const status = statusForDate(today)
  const text = status === 'none' ? 'Ingen aktiv turnus i dag'
    : swapText[status] || `I dag er du hos ${status.startsWith('pappa') ? 'Pappa' : 'Mamma'}${status.endsWith('_ferie') ? ' (ferie)' : ''}`
  const start = Date.parse(`${today}T00:00:00Z`)
  const untilScheduleStart = Math.max(0, (Date.parse(`${SCHEDULE_START_DATE}T00:00:00Z`) - start) / DAY)
  const maxCount = Math.max(180, untilScheduleStart)

  for (let count = 1; count <= maxCount; count++) {
    const date = new Date(start + count * DAY)
    const key = date.toISOString().slice(0, 10)
    if (!isWithinScheduleWindow(key)) continue
    const vacationStart = vacations.some(vacation => vacation.start_date === key)
    const swap = Boolean(swapText[statusForDate(key)])
    if (!vacationStart && !swap) continue

    const match = visitationDays[key]?.note?.match(/kl\.?\s*(\d{1,2})[:.](\d{2})/i)
    const time = match ? ` kl. ${match[1].padStart(2, '0')}.${match[2]}` : ''
    const when = count === 1 ? `i morgen${time}`
      : count < 7 ? `${weekdayFormat.format(date)}${time} (om ${count} dager)`
        : `${dateFormat.format(date)}${time} (om ${count} dager)`
    return { status, text, next: `Neste ${vacationStart ? 'ferie' : 'bytte'}: ${when}` }
  }
  return { status, text, next: null }
}
