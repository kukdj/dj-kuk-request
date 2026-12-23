/* DJ KUK REQUEST — service worker for DJ and guest push notifications */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { title: "DJ KUK REQUEST", body: event.data && event.data.text() }; }
  const data = payload.data || {};
  const options = {
    body: payload.body || "",
    tag: payload.tag,
    renotify: Boolean(payload.tag),
    icon: "/icon-192.png",
    badge: "/badge-96.png",
    vibrate: data.sticky ? [300, 120, 300, 120, 300] : [120, 60, 120],
    requireInteraction: Boolean(data.actions || data.sticky),
    data,
    actions: data.actions && data.requestId
      ? [{ action: "approve", title: "Aceitar" }, { action: "reject", title: "Recusar e reembolsar" }]
      : [],
  };
  event.waitUntil(self.registration.showNotification(payload.title || "DJ KUK REQUEST", options));
});

async function openOrFocus(url) {
  const target = new URL(url || "/admin", self.location.origin).href;
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of windows) {
    if (client.url.startsWith(target) && "focus" in client) return client.focus();
  }
  for (const client of windows) {
    if ("navigate" in client && client.url.startsWith(self.location.origin)) {
      await client.navigate(target);
      return client.focus();
    }
  }
  return self.clients.openWindow(target);
}

self.addEventListener("notificationclick", (event) => {
  const data = event.notification.data || {};
  event.notification.close();

  if ((event.action === "approve" || event.action === "reject") && data.requestId) {
    const status = event.action === "approve" ? "approved" : "rejected";
    event.waitUntil(
      fetch(`/api/admin/requests/${data.requestId}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      })
        .then(async (res) => {
          const json = await res.json().catch(() => ({}));
          await self.registration.showNotification(res.ok ? "Feito" : "Não foi possível atualizar", {
            body: res.ok ? json.message || "" : json.error || "Abre o painel para decidir.",
            tag: `${data.requestId}-result`,
            icon: "/icon-192.png",
            badge: "/badge-96.png",
            data: { url: data.url },
          });
          const windows = await self.clients.matchAll({ type: "window" });
          windows.forEach((w) => w.postMessage({ type: "request-updated" }));
        })
        .catch(() => openOrFocus(data.url)),
    );
    return;
  }
  event.waitUntil(openOrFocus(data.url));
});
