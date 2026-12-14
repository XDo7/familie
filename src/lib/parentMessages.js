export function isAdmin(user, adminEmail) {
  if (!user) return false
  const configuredEmail = adminEmail?.trim().toLowerCase()
  return user.app_metadata?.role === 'admin' || user.user_metadata?.role === 'admin' ||
    Boolean(configuredEmail && user.email?.toLowerCase() === configuredEmail)
}

export function hasUnreadMessages(messages, role) {
  const otherRole = role === 'pappa' ? 'mamma' : 'pappa'
  const readColumn = role === 'pappa' ? 'read_by_pappa' : 'read_by_mamma'
  return messages.some(message => message.sender_role === otherRole && !message[readColumn])
}
