const version = "matzpen-2",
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
// Reminder notifications while the app is closed. The payload is generic; details stay inside the app.
self.addEventListener("push", (e) => {
  let data = {}
  try {
    data = e.data ? e.data.json() : {}
  } catch {
    data = {}
  }
  e.waitUntil(
    self.registration.showNotification(data.title || "מצפן · תזכורת", {
      body: data.body || "פתחו את מצפן לפרטים",
      tag: data.tag,
      icon: "/192.png",
      badge: "/192.png",
      lang: "he",
      dir: "rtl",
      data: { url: data.url && data.url.startsWith("/") ? data.url : "/" },
    }),
  )
})
self.addEventListener("notificationclick", (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url || "/", self.location.origin).href
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === self.location.origin)
      return open ? open.navigate(url).then((c) => (c || open).focus()) : self.clients.openWindow(url)
    }),
  )
})
