import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { act, createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createRoot } from 'react-dom/client'
import { JSDOM } from 'jsdom'
import { createServer } from 'vite'

let server
let Mailbox
const calls = []
const responseSequence = []
const supabaseMock = {
  from(table) {
    return {
      insert(payload) {
        calls.push({ type: 'insert', table, payload })
        return Promise.resolve({ error: null })
      },
    }
  },
  async rpc(name, args) {
    calls.push({ type: 'rpc', name, args })
    responseSequence.push('rpc')
    return { error: null }
  },
}
globalThis.__mailboxTestSupabase = supabaseMock

before(async () => {
  server = await createServer({
    plugins: [{
      name: 'mailbox-test-supabase',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === '../lib/supabase.js' && importer?.endsWith('/src/components/Mailbox.jsx')) return 'virtual:mailbox-test-supabase'
      },
      load(id) {
        if (id === 'virtual:mailbox-test-supabase') return 'export const supabase = globalThis.__mailboxTestSupabase'
      },
    }],
    server: { middlewareMode: true },
    appType: 'custom',
  })
  const module = await server.ssrLoadModule('/src/components/Mailbox.jsx')
  Mailbox = module.default
})

after(async () => { await server?.close() })

function renderMailbox(role, deleteMode, swapRequests = [], messages) {
  const defaultMessages = ['pappa', 'mamma'].map((sender_role, index) => ({
    id: String(index),
    sender_role,
    body: `${sender_role} melding`,
    created_at: '2026-01-01T10:00:00Z',
  }))
  const mailbox = { messages: messages || defaultMessages, setMessages() {}, setError() {}, refreshRef: { current() {} }, swapRequests, refreshSwapRequestsRef: { current() {} } }
  return renderToStaticMarkup(createElement(Mailbox, { role, deleteMode, mailbox }))
}

async function mountMailbox(props, callback) {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost' })
  const previousWindow = globalThis.window
  const previousDocument = globalThis.document
  dom.window.HTMLElement.prototype.scrollTo = () => {}
  globalThis.window = dom.window
  globalThis.document = dom.window.document
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  const root = createRoot(dom.window.document.getElementById('root'))
  try {
    await act(async () => root.render(createElement(Mailbox, props)))
    await callback(dom.window, dom.window.document)
  } finally {
    await act(async () => root.unmount())
    dom.window.close()
    if (previousWindow === undefined) delete globalThis.window
    else globalThis.window = previousWindow
    if (previousDocument === undefined) delete globalThis.document
    else globalThis.document = previousDocument
  }
}

function mailboxFor(swapRequests = [], messages = []) {
  return { messages, setMessages() {}, setError() {}, refreshRef: { current() {} }, swapRequests, refreshSwapRequestsRef: { current() {} } }
}

function setValue(element, value) {
  const propsKey = Object.keys(element).find(key => key.startsWith('__reactProps$'))
  element[propsKey].onChange({ target: { value } })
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

test('pending swap requests show proposal details and response controls only to the recipient', () => {
  const pendingRequest = {
    id: 'request-1',
    requested_by: 'pappa',
    target_date: '2026-03-15',
    proposed_status: 'mamma',
    reason: 'Kan vi bytte denne helgen?',
    status: 'pending',
    created_at: '2026-01-02T10:00:00Z',
  }
  const recipient = renderMailbox('mamma', false, [pendingRequest])
  const requester = renderMailbox('pappa', false, [pendingRequest])
  assert.match(recipient, /Bytteforespørsel · 15\. mars 2026/)
  assert.match(recipient, /Hos Mamma/)
  assert.match(recipient, /Kan vi bytte denne helgen\?/)
  assert.match(recipient, /Venter på svar/)
  assert.match(recipient, />Godta</)
  assert.match(recipient, />Avslå</)
  assert.doesNotMatch(requester, />Godta</)
  assert.doesNotMatch(requester, />Avslå</)
})

test('resolved swap requests display their decision without response controls', () => {
  const html = renderMailbox('mamma', false, [{
    id: 'request-2',
    requested_by: 'pappa',
    target_date: '2026-03-15',
    proposed_status: 'mamma',
    status: 'accepted',
    created_at: '2026-01-02T10:00:00Z',
  }])
  assert.match(html, /Godtatt/)
  assert.doesNotMatch(html, />Godta</)
  assert.doesNotMatch(html, />Avslå</)
})

test('swap requests are merged with messages in chronological order', () => {
  const requests = [
    { id: 'late-request', requested_by: 'pappa', target_date: '2026-03-17', proposed_status: 'mamma', status: 'pending', created_at: '2026-01-03T10:00:00Z' },
    { id: 'early-request', requested_by: 'mamma', target_date: '2026-03-16', proposed_status: 'pappa', status: 'pending', created_at: '2025-12-31T10:00:00Z' },
  ]
  const messages = [
    { id: 'middle-message', sender_role: 'pappa', body: 'Melding i midten', created_at: '2026-01-02T10:00:00Z' },
  ]
  const html = renderMailbox('pappa', false, requests, messages)
  assert.ok(html.indexOf('16. mars 2026') < html.indexOf('Melding i midten'))
  assert.ok(html.indexOf('Melding i midten') < html.indexOf('17. mars 2026'))
})

test('swap composer submits the specified role/date/status/reason schema', async () => {
  calls.length = 0
  const mailbox = mailboxFor()
  await mountMailbox({ role: 'pappa', mailbox }, async (window, document) => {
    await act(async () => document.querySelector('.swap-request-toggle').dispatchEvent(new window.MouseEvent('click', { bubbles: true })))
    assert.match(document.querySelector('.swap-request-sheet').textContent, /Dato/)
    assert.match(document.querySelector('.swap-request-sheet').textContent, /Hos hvem denne dagen/)
    assert.match(document.querySelector('.swap-request-sheet').textContent, /Kort kommentar/)
    const date = document.querySelector('input[type="date"]')
    const status = document.querySelector('select')
    const reason = document.querySelector('textarea')
    assert.deepEqual([...status.options].map(option => option.value), ['pappa', 'mamma'])
    await act(async () => {
      setValue(date, '2026-03-15')
      setValue(status, 'mamma')
      setValue(reason, 'Bytte denne helgen')
    })
    assert.equal(date.value, '2026-03-15')
    assert.equal(status.value, 'mamma')
    assert.equal(reason.value, 'Bytte denne helgen')
    await act(async () => document.querySelector('.swap-request-sheet').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })))
  })
  assert.deepEqual(calls, [{
    type: 'insert',
    table: 'swap_requests',
    payload: { requested_by: 'pappa', target_date: '2026-03-15', proposed_status: 'mamma', reason: 'Bytte denne helgen' },
  }])
})

test('accepting and declining use the atomic response RPC; callback runs after success', async () => {
  const request = {
    id: 'request-3',
    requested_by: 'pappa',
    target_date: '2026-03-15',
    proposed_status: 'mamma',
    status: 'pending',
    created_at: '2026-01-02T10:00:00Z',
  }
  calls.length = 0
  responseSequence.length = 0
  await mountMailbox({
    role: 'mamma',
    mailbox: mailboxFor([request]),
    onSwapResponded: async () => { responseSequence.push('callback') },
  }, async (window, document) => {
    await act(async () => document.querySelector('.swap-request-accept').dispatchEvent(new window.MouseEvent('click', { bubbles: true })))
  })
  assert.deepEqual(calls, [{ type: 'rpc', name: 'respond_to_swap_request', args: { p_request_id: 'request-3', p_decision: 'accepted' } }])
  assert.deepEqual(responseSequence, ['rpc', 'callback'])

  calls.length = 0
  responseSequence.length = 0
  await mountMailbox({ role: 'mamma', mailbox: mailboxFor([request]) }, async (window, document) => {
    await act(async () => document.querySelector('.swap-request-decline').dispatchEvent(new window.MouseEvent('click', { bubbles: true })))
  })
  assert.deepEqual(calls, [{ type: 'rpc', name: 'respond_to_swap_request', args: { p_request_id: 'request-3', p_decision: 'declined' } }])
  assert.deepEqual(responseSequence, ['rpc'])
})
