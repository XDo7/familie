import { test } from 'node:test'
import assert from 'node:assert/strict'
import { removePushSubscription, savePushSubscription, vapidKeyBytes } from './push.js'

function fixture({ existing = false, saveError = null, deleteError = null } = {}) {
  const calls = []
  const subscription = {
    endpoint: 'https://push.example/device',
    toJSON: () => ({ endpoint: 'https://push.example/device', keys: { p256dh: 'public', auth: 'secret' } }),
    unsubscribe: async () => { calls.push('unsubscribe'); return true },
  }
  const registration = { pushManager: {
    getSubscription: async () => existing ? subscription : null,
    subscribe: async options => { calls.push(['subscribe', options]); return subscription },
  } }
  const client = { from: table => {
    assert.equal(table, 'push_subscriptions')
    return {
      upsert: async (value, options) => { calls.push(['upsert', value, options]); return { error: saveError } },
      delete: () => ({ eq: (key, value) => ({ eq: async (key2, value2) => {
        calls.push(['delete', key, value, key2, value2])
        return { error: deleteError }
      } }) }),
    }
  } }
  return { calls, registration, client }
}

test('decodes URL-safe VAPID keys and saves a new subscription', async () => {
  assert.deepEqual([...vapidKeyBytes('-_8')], [251, 255])
  const { calls, client, registration } = fixture()
  await savePushSubscription(client, registration, 'user', 'pappa', '-_8')
  assert.deepEqual([...calls[0][1].applicationServerKey], [251, 255])
  assert.equal(calls[0][1].userVisibleOnly, true)
  assert.deepEqual({ ...calls[1][1], updated_at: 'date' }, {
    user_id: 'user', role: 'pappa', endpoint: 'https://push.example/device',
    p256dh: 'public', auth: 'secret', updated_at: 'date',
  })
  assert.deepEqual(calls[1][2], { onConflict: 'endpoint' })
})

test('failed save rolls back only newly created browser subscriptions', async () => {
  for (const existing of [false, true]) {
    const { calls, client, registration } = fixture({ existing, saveError: new Error('database unavailable') })
    await assert.rejects(savePushSubscription(client, registration, 'user', 'mamma', '-_8'), /database unavailable/)
    assert.equal(calls.includes('unsubscribe'), !existing)
  }
})

test('removes the device endpoint before unsubscribing and stops on database failure', async () => {
  const ok = fixture({ existing: true })
  await removePushSubscription(ok.client, ok.registration, 'user')
  assert.deepEqual(ok.calls, [['delete', 'user_id', 'user', 'endpoint', 'https://push.example/device'], 'unsubscribe'])
  const failed = fixture({ existing: true, deleteError: new Error('offline') })
  await assert.rejects(removePushSubscription(failed.client, failed.registration, 'user'), /offline/)
  assert.equal(failed.calls.includes('unsubscribe'), false)
  await removePushSubscription(ok.client, undefined, 'user')
})
