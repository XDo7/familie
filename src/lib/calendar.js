export const weekdays = ['MAN', 'TIR', 'ONS', 'TOR', 'FRE', 'LØR', 'SØN']

export function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function parseDate(value) {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(date, count) {
  const result = new Date(date)
  result.setDate(result.getDate() + count)
  return result
}

export function monthDays(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  return [...Array(offset).fill(null), ...Array.from({ length }, (_, index) => new Date(month.getFullYear(), month.getMonth(), index + 1))]
}

export function generateCycle(start, weeks, pattern) {
  const first = parseDate(start)
  return Array.from({ length: weeks * 7 }, (_, index) => ({
    date: dateKey(addDays(first, index)),
    status: pattern[index % 42],
    updated_at: new Date().toISOString(),
  }))
}
