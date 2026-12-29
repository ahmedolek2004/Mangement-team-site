const SHELL_CACHE = 'plan-b-shell-v1'
const ASSET_CACHE = 'plan-b-assets-v1'
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg']

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(
    keys.filter((key) => key.startsWith('plan-b-') && ![SHELL_CACHE, ASSET_CACHE].includes(key)).map((key) => caches.delete(key)),
  )).then(() => self.clients.claim()))
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match(request)) || caches.match('/index.html')))
    return
  }

  if (!url.pathname.startsWith('/assets/') && !['/favicon.svg', '/manifest.webmanifest'].includes(url.pathname)) return
  event.respondWith(caches.open(ASSET_CACHE).then(async (cache) => {
    const cached = await cache.match(request)
    const update = fetch(request).then((response) => {
      if (response.ok) cache.put(request, response.clone())
      return response
    })
    return cached || update
  }))
})
