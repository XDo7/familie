import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

let server
let Mailbox

before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  const module = await server.ssrLoadModule('/src/components/Mailbox.jsx')
  Mailbox = module.default
})

after(async () => { await server?.close() })

function renderMailbox(role, deleteMode) {
  const messages = ['pappa', 'mamma'].map((sender_role, index) => ({
    id: String(index),
    sender_role,
    body: `${sender_role} melding`,
    created_at: '2026-01-01T10:00:00Z',
  }))
  const mailbox = { messages, setMessages() {}, setError() {}, refreshRef: { current() {} } }
  return renderToStaticMarkup(createElement(Mailbox, { role, deleteMode, mailbox }))
}

test('Pappa sees delete controls for both parents only in delete mode', () => {
  const normal = renderMailbox('pappa', false)
  const editing = renderMailbox('pappa', true)
  assert.equal((normal.match(/aria-label="Slett melding"/g) || []).length, 0)
  assert.equal((editing.match(/aria-label="Slett melding"/g) || []).length, 2)
  assert.match(normal, /aria-label="Rediger melding"/)
  assert.match(normal, /aria-label="Tommel opp"/)
})

test('Mamma never sees delete controls, even if delete mode is requested', () => {
  const html = renderMailbox('mamma', true)
  assert.doesNotMatch(html, /aria-label="Slett melding"/)
  assert.match(html, /aria-label="Rediger melding"/)
  assert.match(html, /aria-label="Tommel opp"/)
})
