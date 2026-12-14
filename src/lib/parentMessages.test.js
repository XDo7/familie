import test from 'node:test'
import assert from 'node:assert/strict'
import { hasUnreadMessages, isAdmin } from './parentMessages.js'

test('only recognized administrator identities enable the admin interface', () => {
  assert.equal(isAdmin(null, 'pappa@example.com'), false)
  assert.equal(isAdmin({ email: 'mamma@example.com' }, 'pappa@example.com'), false)
  assert.equal(isAdmin({ user_metadata: { role: 'admin' } }), true)
  assert.equal(isAdmin({ app_metadata: { role: 'admin' } }), true)
  assert.equal(isAdmin({ email: 'Pappa@example.com' }, ' pappa@example.com '), true)
  assert.equal(isAdmin({ email: '' }, ''), false)
})

test('unread notifications only count unread messages from the other parent', () => {
  const messages = [
    { sender_role: 'pappa', read_by_pappa: false, read_by_mamma: true },
    { sender_role: 'mamma', read_by_pappa: false, read_by_mamma: false },
  ]
  assert.equal(hasUnreadMessages(messages, 'pappa'), true)
  assert.equal(hasUnreadMessages(messages, 'mamma'), false)
  messages[1].read_by_pappa = true
  messages[0].read_by_mamma = false
  assert.equal(hasUnreadMessages(messages, 'pappa'), false)
  assert.equal(hasUnreadMessages(messages, 'mamma'), true)
})
