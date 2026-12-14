export function parentRole(user, adminEmail, mammaEmail) {
  const email = user?.email?.trim().toLowerCase()
  if (!email) return null
  if (email === adminEmail.trim().toLowerCase()) return 'pappa'
  if (email === mammaEmail.trim().toLowerCase()) return 'mamma'
  return null
}

export function hasUnreadMessages(messages, role) {
  const otherRole = role === 'pappa' ? 'mamma' : 'pappa'
  const readColumn = role === 'pappa' ? 'read_by_pappa' : 'read_by_mamma'
  return messages.some(message => message.sender_role === otherRole && !message[readColumn])
}
