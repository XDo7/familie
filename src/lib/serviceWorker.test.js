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

test('notification click focuses an existing app window or opens a safe URL', async () => {
  const calls = []
  const client = { url: 'https://visitation.example/', navigate: async url => calls.push(['navigate', url]), focus: async () => calls.push(['focus']) }
  for (const existing of [true, false]) {
    const { listeners } = await worker({
      matchAll: async () => existing ? [client] : [],
      openWindow: async url => calls.push(['open', url]),
    })
    let task
    listeners.notificationclick({
      notification: { close: () => calls.push(['close']), data: { url: existing ? '/?messages=1' : 'https://other.example/' } },
      waitUntil: value => { task = value },
    })
    await task
  }
  assert.deepEqual(calls, [
    ['close'], ['navigate', 'https://visitation.example/?messages=1'], ['focus'],
    ['close'], ['open', 'https://visitation.example/'],
  ])
})
