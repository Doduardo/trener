// Loaded by the app's service worker (workbox importScripts in vite.config.ts).
// Shows the "rest is over" notification sent by the rest-push function, and opens the app when it is tapped.
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    // not JSON: show the generic text
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'SOKRATES', {
      body: data.body || '',
      icon: 'pwa-192x192.png',
      badge: 'pwa-64x64.png',
      tag: data.tag || 'rest-over',
      data: { url: typeof data.url === 'string' && data.url.startsWith('#/') ? data.url : '' },
      renotify: true,
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      const url = (event.notification.data && event.notification.data.url) || ''
      for (const c of list) {
        if ('focus' in c) {
          if (url && 'navigate' in c) return c.navigate(new URL('./' + url, self.registration.scope).href).then((w) => (w || c).focus())
          return c.focus()
        }
      }
      return self.clients.openWindow('./' + url)
    }),
  )
})
