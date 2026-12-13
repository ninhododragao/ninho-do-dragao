// App "Pedidos" do Ninho do Dragão: recebe as notificações de novos pedidos.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { texto: e.data && e.data.text() }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.titulo || "Ninho do Dragão", {
      body: d.texto || "Tens um pedido novo",
      icon: "/painel/icone-192.png",
      badge: "/painel/icone-192.png",
      data: { url: d.url || "/painel/" },
    });
    if (self.navigator.setAppBadge) { try { await self.navigator.setAppBadge(); } catch {} }
  })());
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/painel/";
  e.waitUntil((async () => {
    const janelas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const j of janelas) { if (j.url.includes("/painel")) { await j.focus(); j.navigate(url); return; } }
    await self.clients.openWindow(url);
  })());
});
