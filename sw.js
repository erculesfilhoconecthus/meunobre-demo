// Service worker: permite instalar o painel e a gestão como app e mostra as notificações.
// No sistema real ele também recebe o push do servidor (evento "push"), mesmo com o site fechado.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
self.addEventListener("push", e => {
  let d = {}; try { d = e.data.json(); } catch { d = { titulo: "Meu Nobre", corpo: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.titulo || "Meu Nobre", { body: d.corpo, icon: "assets/logo.jpg", image: d.img, data: { url: d.url || "index.html" } }));
});
// tocar na notificação abre (ou traz para frente) o site
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "index.html";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(l => { const j = l.find(c => c.url.includes(url)); return j ? j.focus() : self.clients.openWindow(url); }));
});
