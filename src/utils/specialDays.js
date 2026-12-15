const birthdays = {
  '01-22': { person: 'jason', label: 'Jason har bursdag' },
  '03-06': { person: 'pappa', label: 'Pappa har bursdag' },
  '05-19': { person: 'storebror', label: 'Storebror har bursdag' },
  '09-13': { person: 'mamma', label: 'Mamma har bursdag' },
}

export const birthdaySuffixes = Object.keys(birthdays)

export function getSpecialDay(dateStr) {
  const birthday = birthdays[dateStr.slice(5)]
  return birthday ? { type: 'birthday', ...birthday, date: dateStr } : null
}
