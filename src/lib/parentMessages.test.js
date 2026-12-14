import test from 'node:test'
import assert from 'node:assert/strict'
import { hasUnreadMessages, markIncomingMessagesRead, parentRole } from './parentMessages.js'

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
  assert.equal(hasUnreadMessages(messages, 'pappa', true), false)
  assert.equal(hasUnreadMessages(messages, null), false)
  messages[1].read_by_pappa = true
  messages[0].read_by_mamma = false
  assert.equal(hasUnreadMessages(messages, 'pappa'), false)
  assert.equal(hasUnreadMessages(messages, 'mamma'), true)
  assert.equal(hasUnreadMessages(messages, 'mamma', true), false)
})

test('marking messages read only changes incoming messages for the current parent', () => {
  const messages = [
    { sender_role: 'pappa', read_by_pappa: false, read_by_mamma: false },
    { sender_role: 'mamma', read_by_pappa: false, read_by_mamma: false },
  ]
  const pappa = markIncomingMessagesRead(messages, 'pappa')
  assert.equal(pappa[0], messages[0])
  assert.deepEqual(pappa[1], { ...messages[1], read_by_pappa: true })
  const mamma = markIncomingMessagesRead(messages, 'mamma')
  assert.deepEqual(mamma[0], { ...messages[0], read_by_mamma: true })
  assert.equal(mamma[1], messages[1])
  assert.equal(messages[0].read_by_mamma, false)
  assert.equal(messages[1].read_by_pappa, false)
  assert.equal(markIncomingMessagesRead(messages, null), messages)
})
