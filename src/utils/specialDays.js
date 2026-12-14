export const birthdaySuffix = '01-22'

export function getSpecialDay(dateStr) {
  return dateStr.slice(5) === birthdaySuffix
    ? { type: 'birthday', label: 'Bursdag', date: dateStr }
    : null
}
