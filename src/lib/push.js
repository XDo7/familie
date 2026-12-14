export function vapidKeyBytes(key) {
  const padded = (key + '='.repeat((4 - key.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0))
}

export async function savePushSubscription(client, registration, userId, role, publicKey) {
  let subscription = await registration.pushManager.getSubscription()
  const created = !subscription
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: vapidKeyBytes(publicKey),
    })
  }
  try {
    const { endpoint, keys } = subscription.toJSON()
    if (!endpoint || !keys?.p256dh || !keys?.auth) {
      throw new Error('Nettleseren returnerte et ugyldig varselabonnement.')
    }
    const { error } = await client.from('push_subscriptions').upsert({
      user_id: userId, role, endpoint, p256dh: keys.p256dh, auth: keys.auth, updated_at: new Date().toISOString(),
    }, { onConflict: 'endpoint' })
    if (error) throw error
  } catch (error) {
    if (created) await subscription.unsubscribe()
    throw error
  }
  return subscription
}

export async function removePushSubscription(client, registration, userId) {
  const subscription = await registration?.pushManager?.getSubscription()
  if (!subscription) return
  const { error } = await client.from('push_subscriptions').delete().eq('user_id', userId).eq('endpoint', subscription.endpoint)
  if (error) throw error
  if (!await subscription.unsubscribe()) throw new Error('Nettleseren kunne ikke slå av varslene.')
}
