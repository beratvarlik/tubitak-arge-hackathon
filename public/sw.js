// İlaç İstasyonu service worker: PWA kurulumu + Web Push.
// Bilerek önbellekleme yapılmıyor: canlı veri her zaman ağdan gelmeli.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

// Sunucu (Edge Function send-push) şifreli JSON gönderir: { title, body, url, tag }
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'İlaç İstasyonu'
  // iOS: her push mutlaka görünür bir bildirim göstermeli, yoksa abonelik iptal edilebilir
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.tag || undefined, // aynı doz için yeni bildirim eskisinin yerine geçer
      renotify: Boolean(data.tag),
      data: { url: data.url || '/' },
    }),
  )
})

// Bildirime dokununca: açık pencere varsa odakla ve ilgili sayfaya götür, yoksa yeni pencere aç
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/', self.location.origin)

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const existing = windows.find((c) => new URL(c.url).origin === target.origin)
      if (existing) {
        // Önce yönlendir (uygulama React Router ile sayfa yenilemeden geçer, src/App.tsx dinler),
        // sonra öne getir. focus() reddedilse bile yönlendirme kaybolmasın.
        existing.postMessage({ type: 'navigate', path: target.pathname + target.search })
        await existing.focus().catch(() => {})
        return
      }
      await self.clients.openWindow(target.href)
    })(),
  )
})
