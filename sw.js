// Service worker mínimo: permite instalar o painel como app. No sistema real ele também recebe as notificações push.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
