import { baseRotationStatus, isWithinScheduleWindow } from '../lib/annualSchedule.js'
import { vacationForDate } from '../lib/overlays.js'

export function resolveBaseStatus(date, visitationDays, rotationFallback = baseRotationStatus) {
  const status = visitationDays[date]?.status
  return status || (isWithinScheduleWindow(date) ? rotationFallback(date) : 'none')
}

export function resolveDayStatus(date, { vacations = [], dayOverrides = {}, visitationDays = {}, rotationFallback = baseRotationStatus } = {}) {
  const vacation = vacationForDate(vacations, date)
  if (vacation) return `${vacation.parent}_ferie`
  return dayOverrides[date]?.override_status || resolveBaseStatus(date, visitationDays, rotationFallback)
}

export function formatHandoverLogistics({ pickup_text, dropoff_text } = {}) {
  return [
    pickup_text?.trim() && `Henting: ${pickup_text.trim()}`,
    dropoff_text?.trim() && `Levering: ${dropoff_text.trim()}`,
  ].filter(Boolean)
}
