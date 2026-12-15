/*
 * Service worker do HubRPG. Só serve para o app poder ser instalado e para mostrar avisos
 * (registration.showNotification). NÃO guarda páginas nem respostas: o site continua sempre ao vivo.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Tocar no aviso: volta para a aba/app aberta (ou abre o endereço do aviso)
self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const url = evento.notification.data?.url || '/';
  evento.waitUntil((async () => {
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const aba = abertas.find((c) => 'focus' in c);
    if (aba) {
      await aba.focus();
      if ('navigate' in aba) await aba.navigate(url).catch(() => {});
    } else {
      await self.clients.openWindow(url);
    }
  })());
});
