import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import vm from 'node:vm'

async function worker(clients = {}) {
  const listeners = {}
  const shown = []
  const self = {
    location: { origin: 'https://visitation.example' },
    clients,
    registration: { showNotification: async (...args) => shown.push(args) },
    addEventListener: (name, callback) => { listeners[name] = callback },
  }
  vm.runInNewContext(await readFile(new URL('../../public/sw.js', import.meta.url), 'utf8'), { self, URL, console })
  return { listeners, shown }
}

test('push displays the incoming message and target', async () => {
  const { listeners, shown } = await worker()
  let task
  listeners.push({ data: { json: () => ({ title: 'Ny melding', body: 'Hei', url: '/?messages=1' }) }, waitUntil: value => { task = value } })
  await task
  assert.equal(shown[0][0], 'Ny melding')
  assert.equal(shown[0][1].body, 'Hei')
  assert.equal(shown[0][1].data.url, '/?messages=1')
  assert.equal(shown[0][1].tag, 'visitation-message')
  assert.equal(shown[0][1].renotify, true)
})

test('notification click navigates, messages and focuses an existing same-origin window', async () => {
  const calls = []
  const client = {
    url: 'https://visitation.example/',
    navigate: async url => { calls.push(['navigate', url]); return client },
    postMessage: message => calls.push(['message', message.type]),
    focus: async () => calls.push(['focus']),
  }
  const { listeners } = await worker({
    matchAll: async options => {
      calls.push(['matchAll', options.type, options.includeUncontrolled])
      return [{ url: 'https://other.example/' }, client]
    },
  })
  let task
  listeners.notificationclick({
    notification: { close: () => calls.push(['close']), data: { url: '/?messages=1' } },
    waitUntil: value => { task = value },
  })
  await task
  assert.deepEqual(calls, [
    ['close'], ['matchAll', 'window', true], ['navigate', 'https://visitation.example/?messages=1'],
    ['message', 'OPEN_MESSAGES'], ['focus'],
  ])
})

test('notification click opens the mailbox when no app window exists', async () => {
  for (const data of [undefined, { url: 'https://other.example/' }, { url: '/?messages=1' }]) {
    const calls = []
    const { listeners } = await worker({
      matchAll: async () => [{ url: 'https://other.example/' }],
      openWindow: async url => calls.push(url),
    })
    let task
    listeners.notificationclick({
      notification: { close() {}, data },
      waitUntil: value => { task = value },
    })
    await task
    assert.deepEqual(calls, ['https://visitation.example/?messages=1'])
  }
})

test('notifications without a URL default to the mailbox', async () => {
  const { listeners, shown } = await worker()
  let task
  listeners.push({ data: { json: () => ({ title: 'Ny melding' }) }, waitUntil: value => { task = value } })
  await task
  assert.equal(shown[0][1].data.url, '/?messages=1')
})
