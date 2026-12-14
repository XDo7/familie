import test from 'node:test'
import assert from 'node:assert/strict'
import { hasUnreadMessages, parentRole } from './parentMessages.js'

test('only configured parent emails determine the role, not metadata', () => {
  const role = user => parentRole(user, ' pappa@example.com ', 'mamma@example.com')
  assert.equal(role(null), null)
  assert.equal(role({ email: 'Pappa@example.com' }), 'pappa')
  assert.equal(role({ email: 'mamma@example.com', user_metadata: { role: 'admin' } }), 'mamma')
  assert.equal(role({ email: 'other@example.com', app_metadata: { role: 'admin' } }), null)
  assert.equal(role({ email: '' }), null)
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
