self.addEventListener('install', event => {
  event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', event => {
  if (!event.data) return
  let payload
  try {
    payload = event.data.json()
  } catch (error) {
    console.error('Invalid push payload', error)
    return
  }
  const { title, body, url } = payload
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: 'visitation-message',
    renotify: true,
    data: { url: url || '/?messages=1' },
  }))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/?messages=1', self.location.origin)
  const url = target.origin === self.location.origin ? target.href : new URL('/?messages=1', self.location.origin).href
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin)
    if (existing) {
      const navigated = await existing.navigate(url)
      const client = navigated || existing
      client.postMessage({ type: 'OPEN_MESSAGES' })
      return client.focus()
    }
    return self.clients.openWindow(url)
  })())
})
