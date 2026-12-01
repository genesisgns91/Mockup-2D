/* Este service worker deixou de ser usado (ele bloqueava a janela de login do Google).
   Navegadores que ainda o têm instalado recebem esta versão, que se remove sozinha. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.registration.unregister()));
