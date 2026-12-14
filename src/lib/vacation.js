const DAY = 86400000
export const vacationStatuses = ['pappa_ferie', 'mamma_ferie']

export function vacationRows(start, end, parent, note) {
  const parse = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return NaN
    const time = Date.parse(`${value}T00:00:00Z`)
    return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value ? time : NaN
  }
  const first = parse(start)
  const last = parse(end)
  if (!Number.isFinite(first) || !Number.isFinite(last) || first > last) throw new RangeError('Velg en gyldig periode der fra-dato er før eller lik til-dato.')
  if (!['pappa', 'mamma'].includes(parent)) throw new RangeError('Velg en forelder.')
  const title = note.trim() || `Ferie hos ${parent === 'pappa' ? 'Pappa' : 'Mamma'}`
  const updatedAt = new Date().toISOString()
  const rows = []
  for (let time = first; time <= last; time += DAY) {
    rows.push({ date: new Date(time).toISOString().slice(0, 10), status: `${parent}_ferie`, note: title, updated_at: updatedAt })
  }
  return rows
}

export function vacationBoundary(day, days) {
  if (!vacationStatuses.includes(day.status)) return null
  const time = Date.parse(`${day.date}T00:00:00Z`)
  const matches = offset => {
    const neighbor = days[new Date(time + offset * DAY).toISOString().slice(0, 10)]
    return neighbor?.status === day.status && neighbor?.note === day.note
  }
  const start = !matches(-1)
  const end = !matches(1)
  return start && end ? 'start og slutt' : start ? 'start' : end ? 'slutt' : null
}
