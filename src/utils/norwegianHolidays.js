const DAY = 86400000

export function norwegianHolidays(year) {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  const easter = Date.UTC(year, month - 1, day)
  const holidays = new Map([
    [`${year}-01-01`, '1. januar – Første nyttårsdag'],
    [`${year}-05-01`, '1. mai – Arbeidernes internasjonale kampdag'],
    [`${year}-05-17`, '17. mai – Grunnlovsdagen'],
    [`${year}-12-25`, '25. desember – Første juledag'],
    [`${year}-12-26`, '26. desember – Andre juledag'],
  ])
  for (const [offset, name] of [[-7, 'Palmesøndag'], [-3, 'Skjærtorsdag'], [-2, 'Langfredag'], [0, '1. påskedag'], [1, '2. påskedag'], [39, 'Kristi himmelfartsdag'], [49, '1. pinsedag'], [50, '2. pinsedag']]) {
    const key = new Date(easter + offset * DAY).toISOString().slice(0, 10)
    holidays.set(key, holidays.has(key) ? `${holidays.get(key)} / ${name}` : name)
  }
  return holidays
}
