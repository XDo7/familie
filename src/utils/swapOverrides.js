import { baseRotationStatus, isWithinScheduleWindow } from '../lib/annualSchedule.js'
import { vacationForDate } from '../lib/overlays.js'

export function resolveBaseStatus(date, visitationDays, rotationFallback = baseRotationStatus) {
  if (!isWithinScheduleWindow(date)) return 'none'
  const status = visitationDays[date]?.status
  return status && status !== 'none' ? status : rotationFallback(date)
}

export function resolveDayStatus(date, { vacations = [], dayOverrides = {}, visitationDays = {}, rotationFallback = baseRotationStatus } = {}) {
  if (!isWithinScheduleWindow(date)) return 'none'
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
