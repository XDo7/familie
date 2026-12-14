export function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const time = Date.parse(`${value}T00:00:00Z`)
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value
}

export function validateRange(start, end, required = false) {
  if ((required && (!start || !end)) || (start && !validDate(start)) || (end && !validDate(end)) || (start && end && start > end)) {
    throw new RangeError('Velg en gyldig periode der fra-dato er før eller lik til-dato.')
  }
}

export function vacationForDate(vacations, date) {
  return vacations.filter(vacation => vacation.start_date <= date && date <= vacation.end_date)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))[0] || null
}

export function activitiesForDate(activities, date) {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return activities.filter(activity => activity.schedule_type === 'single'
    ? activity.specific_date === date
    : activity.day_of_week === weekday && (!activity.start_date || activity.start_date <= date) && (!activity.end_date || date <= activity.end_date))
}
