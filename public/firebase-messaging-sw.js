/* global firebase, importScripts, clients */

// Zoovio Pet Firebase Cloud Messaging & Background Push Service Worker
(function () {
  const url = new URL(self.location.href);
  const params = url.searchParams;
  const firebaseConfig = {
    apiKey: params.get('apiKey') || '',
    authDomain: params.get('authDomain') || '',
    projectId: params.get('projectId') || '',
    storageBucket: params.get('storageBucket') || '',
    messagingSenderId: params.get('messagingSenderId') || '',
    appId: params.get('appId') || '',
  };

  if (firebaseConfig.apiKey && firebaseConfig.messagingSenderId && firebaseConfig.appId) {
    try {
      importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js');
      importScripts('https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js');

      if (!firebase.apps.length) {
        firebase.initializeApp(firebaseConfig);
      }

      const messaging = firebase.messaging();
      messaging.onBackgroundMessage((payload) => {
        const title =
          (payload.notification && payload.notification.title) ||
          (payload.data && payload.data.title) ||
          'Alerta Zoovio Pet';
        const body =
          (payload.notification && payload.notification.body) ||
          (payload.data && payload.data.body) ||
          'Tienes una actualización veterinaria importante.';
        const tag =
          (payload.data && payload.data.tag) ||
          `zoovio_fcm_${Date.now()}`;

        return self.registration.showNotification(title, {
          body,
          tag,
          data: payload.data || {},
          icon: '/assets/zoovio-isotipo-transparent.png',
          badge: '/assets/zoovio-isotipo-transparent.png',
          requireInteraction: Boolean(payload.data && payload.data.alertType === 'medicamento_dosis'),
        });
      });
    } catch {
      // Fallback gracefully to native SW push/message events if compat scripts are unreachable
    }
  }

  self.addEventListener('install', () => {
    self.skipWaiting();
  });

  self.addEventListener('activate', (event) => {
    event.waitUntil(self.clients.claim());
  });

  self.addEventListener('push', (event) => {
    if (!event.data) return;
    let payload = {};
    try {
      payload = event.data.json();
    } catch {
      payload = { notification: { title: 'Alerta Zoovio Pet', body: event.data.text() } };
    }
    const title =
      (payload.notification && payload.notification.title) ||
      (payload.data && payload.data.title) ||
      'Alerta Zoovio Pet';
    const body =
      (payload.notification && payload.notification.body) ||
      (payload.data && payload.data.body) ||
      'Revisa las vacunas o citas próximas de tu mascota.';
    const tag = (payload.data && payload.data.tag) || `zoovio_push_${Date.now()}`;

    event.waitUntil(
      self.registration.showNotification(title, {
        body,
        tag,
        data: payload.data || {},
        icon: '/assets/zoovio-isotipo-transparent.png',
        badge: '/assets/zoovio-isotipo-transparent.png',
        requireInteraction: Boolean(payload.data && payload.data.alertType === 'medicamento_dosis'),
      })
    );
  });

  self.addEventListener('message', (event) => {
    if (
      !event.data ||
      (event.data.type !== 'ZOOVIO_SHOW_NOTIFICATION' &&
        event.data.type !== 'PETPASS_SHOW_NOTIFICATION')
    ) {
      return;
    }
    const { title, body, tag, data } = event.data;
    event.waitUntil(
      self.registration.showNotification(title || 'Alerta Zoovio Pet', {
        body: body || '',
        tag: tag || `zoovio_msg_${Date.now()}`,
        data: data || {},
        icon: '/assets/zoovio-isotipo-transparent.png',
        badge: '/assets/zoovio-isotipo-transparent.png',
        requireInteraction: Boolean(data && data.alertType === 'medicamento_dosis'),
      })
    );
  });

  self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const targetData = event.notification.data || {};
    event.waitUntil(
      clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            client.focus();
            client.postMessage({
              type: 'ZOOVIO_NOTIFICATION_CLICK',
              data: targetData,
            });
            return;
          }
        }
        if (clients.openWindow) {
          const alertType = typeof targetData.alertType === 'string' ? targetData.alertType : '';
          const openUrl =
            alertType && /^[a-z_]+$/.test(alertType)
              ? `/?alertType=${encodeURIComponent(alertType)}`
              : '/';
          return clients.openWindow(openUrl);
        }
      })
    );
  });
})();
