import { birthdaySuffixes, getSpecialDay } from '../utils/specialDays.js'
import { isWithinScheduleWindow, SCHEDULE_END_DATE, SCHEDULE_START_DATE } from './annualSchedule.js'

const swapLabels = { mamma_pappa: 'Byttedag M → P', pappa_mamma: 'Byttedag P → M' }
const specialSwap = /juleferie|vinterferie|påskeferie|sommerferie|høstferie|kristi himmelfartsdag|planleggingsdag|kl\.\s*(?:12|16)[.:]00|obs:/i
const generatedWeekend = /^Helg\s*\d+\s*:/i
const conditionalWeekend = /^Helg\s*\d+\s*:\s*Fredag etter skole\/SFO til mandag skolestart \(kl\. 16\.00 ved ferie\/planleggingsdag\)$/i
const generatedSummer = /^Sommerferie \(kan erstattes av avtalt sammenhengende 2-ukers ferie\)$/i
const generatedDeadline = /^Frist 1\. april for avklaring av sommerferie \(inntil 2 sammenhengende uker per forelder\)$/i
const generatedHoliday = /^OBS: Samme forelder 2 år på rad i turnus – den andre forelderen har rett til bytte \(kl\. 12\.00 til kl\. 12\.00 neste dag\)$/i
const generatedVacation = /^Ferie hos (?:Pappa|Mamma)$/i

export function isGenericScheduleNote(note) {
  const text = note?.trim() || ''
  return generatedWeekend.test(text) || /Vanlig skoleuke/i.test(text) ||
    generatedSummer.test(text) || generatedDeadline.test(text) ||
    generatedHoliday.test(text) || generatedVacation.test(text)
}

function holidayName(date) {
  const suffix = date.slice(5)
  return { '12-24': 'Julaften', '12-31': 'Nyttårsaften', '04-01': 'Frist for sommerferie' }[suffix]
}

export function upcomingItems(days, vacations, activities, today, dayOverrides = {}) {
  const limit = `${Number(today.slice(0, 4)) + 1}-12-31`
  const inRange = date => date >= today && date <= limit
  const dates = new Set(Object.keys(days).filter(inRange))
  const birthdayItems = []
  for (let year = Number(today.slice(0, 4)); year <= Number(limit.slice(0, 4)); year++) {
    for (const suffix of birthdaySuffixes) {
      const birthday = getSpecialDay(`${year}-${suffix}`)
      if (inRange(birthday.date)) birthdayItems.push({ ...birthday, key: `birthday-${birthday.date}`, badge: birthday.label })
    }
    for (const suffix of ['04-01', '12-24', '12-31']) {
      const date = `${year}-${suffix}`
      if (inRange(date)) dates.add(date)
    }
  }

  const dayItems = [...dates].flatMap(date => {
    const day = days[date]
    const note = day?.note?.trim() || ''
    const holiday = holidayName(date)
    const swap = isWithinScheduleWindow(date) && !dayOverrides[date] ? swapLabels[day?.status] : null
    const generic = isGenericScheduleNote(note)
    const special = swap && specialSwap.test(note) && !conditionalWeekend.test(note)
    if (!holiday && !special && (!note || generic)) return []
    const badge = special || (swap && note && !generic) ? swap : holiday ? 'Høytid' : 'Notat'
    return [{ date, key: `day-${date}`, badge, title: holiday, note: !generic || special || holiday ? note : '' }]
  })

  const vacationItems = vacations.flatMap(vacation => {
    const start = [vacation.start_date, today, SCHEDULE_START_DATE].sort().at(-1)
    const end = [vacation.end_date, limit, SCHEDULE_END_DATE].sort()[0]
    if (start > end) return []
    return [{
      date: start,
      key: `vacation-${vacation.id}`,
      badge: 'Ferie',
      vacation: { ...vacation, start_date: start, end_date: end },
    }]
  })
  const activityItems = activities.filter(activity => activity.schedule_type === 'single' && inRange(activity.specific_date))
    .map(activity => ({ date: activity.specific_date, key: `activity-${activity.id}`, badge: 'Aktivitet', activity }))

  return [...dayItems, ...vacationItems, ...activityItems, ...birthdayItems]
    .sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key))
}
