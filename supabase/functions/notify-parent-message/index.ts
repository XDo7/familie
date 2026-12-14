import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const supabaseUrl = Deno.env.get('SUPABASE_URL')
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY')
const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY')
const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:admin@visitation.app'
const webhookSecret = Deno.env.get('PUSH_WEBHOOK_SECRET')

if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey || !webhookSecret) {
  throw new Error('Missing push notification environment configuration')
}

const supabase = createClient(supabaseUrl, serviceRoleKey)
webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey)

Deno.serve(async request => {
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405 })
  if (request.headers.get('authorization') !== `Bearer ${webhookSecret}`) {
    return new Response('Unauthorized', { status: 401 })
  }

  let payload
  try {
    payload = await request.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }
  const record = payload?.record
  if (payload?.type !== 'INSERT' || payload?.schema !== 'public' || payload?.table !== 'parent_messages' ||
      !record || typeof record.id !== 'string' || !['pappa', 'mamma'].includes(record.sender_role) ||
      typeof record.body !== 'string') {
    return new Response('Invalid webhook payload', { status: 400 })
  }

  const recipient = record.sender_role === 'pappa' ? 'mamma' : 'pappa'
  const subscriptions = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase.from('push_subscriptions')
      .select('id, endpoint, p256dh, auth, updated_at').eq('role', recipient).order('id').range(offset, offset + 499)
    if (error) {
      console.error('Failed to load push subscriptions', error)
      return new Response('Failed to load subscriptions', { status: 500 })
    }
    subscriptions.push(...data)
    if (data.length < 500) break
  }
  const notification = JSON.stringify({
    title: record.sender_role === 'pappa' ? 'Ny melding fra Pappa' : 'Ny melding fra Mamma',
    body: Array.from(record.body).slice(0, 100).join(''),
    url: '/?messages=1',
  })

  const results = await Promise.allSettled(subscriptions.map(async subscription => {
    try {
      await webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, notification)
    } catch (sendError) {
      const status = (sendError as { statusCode?: number }).statusCode
      if (status === 404 || status === 410) {
        const { error: deleteError } = await supabase.from('push_subscriptions').delete()
          .eq('id', subscription.id).eq('updated_at', subscription.updated_at)
        if (!deleteError) return
        console.error('Failed to remove expired subscription', deleteError)
      } else {
        console.error('Failed to send push notification', sendError)
      }
      throw new Error('Push delivery failed')
    }
  }))
  if (results.some(result => result.status === 'rejected')) {
    return new Response('Some push notifications failed', { status: 500 })
  }
  return Response.json({ processed: results.length })
})
