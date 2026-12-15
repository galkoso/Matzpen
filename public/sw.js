const version = "matzpen-1",
  assets = ["/192.png", "/512.png", "/map.svg", "/offline.html"]
self.addEventListener("install", (e) => e.waitUntil(caches.open(version).then((c) => c.addAll(assets))))
self.addEventListener("activate", (e) =>
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("matzpen-") && k !== version).map((k) => caches.delete(k))))),
)
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url)
  if (e.request.method !== "GET" || url.origin !== location.origin) return
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match("/offline.html")))
  else if (assets.includes(url.pathname)) e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request)))
})
