import { baseRotationStatus } from '../lib/annualSchedule.js'
import { vacationForDate } from '../lib/overlays.js'

const swapStatuses = new Set(['pappa_mamma', 'mamma_pappa', 'dad_to_mom', 'mom_to_dad'])
const dayMs = 86400000

export function isPackingSwapDate(date, visitationDays, rotationFallback = baseRotationStatus, vacations = []) {
  if (vacationForDate(vacations, date)) return false
  const status = visitationDays[date]?.status
  return swapStatuses.has(status && status !== 'none' ? status : rotationFallback(date))
}

export function getChecklistTargetDate({ selectedDate, today, visitationDays, rotationFallback = baseRotationStatus, vacations = [] }) {
  const isSwap = date => isPackingSwapDate(date, visitationDays, rotationFallback, vacations)
  if (isSwap(selectedDate)) return selectedDate
  const start = Date.parse(`${today}T00:00:00Z`)
  for (let offset = 0; offset <= 60; offset++) {
    const date = new Date(start + offset * dayMs).toISOString().slice(0, 10)
    if (isSwap(date)) return date
  }
  return null
}

export function getPackingProgress(items, checksForDate) {
  const checkedIds = new Set(checksForDate.filter(check => check.checked).map(check => check.item_id))
  const activeItems = items.filter(item => item.active)
  return { done: activeItems.filter(item => checkedIds.has(item.id)).length, total: activeItems.length }
}

export function getVisiblePackingItems(items, targetSwapDate) {
  return items.filter(item => item.active && (item.locked === true || (item.locked === false && targetSwapDate && item.swap_date === targetSwapDate)))
    .sort((a, b) => Number(b.locked) - Number(a.locked) ||
      a.sort_order - b.sort_order ||
      (a.created_at || '').localeCompare(b.created_at || '') ||
      a.id.localeCompare(b.id))
}
