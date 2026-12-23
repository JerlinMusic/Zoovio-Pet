import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import type { MessagePayload } from 'firebase/messaging';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  FIELD_LIMITS,
  type PushAlertType,
  type PushChannel,
  type PushPermissionStatus,
} from '../types/zoovioPet';
import { app, db, handleFirestoreError, OperationType } from './firebase';

export type { PushPermissionStatus };

const DEVICE_SUB_ID_STORAGE_KEY = 'petpass_fcm_device_sub_id_v1';

export interface PushPreferencesInput {
  notifyUpcomingAppointments: boolean;
  appointmentLeadMinutes: 15 | 60 | 120 | 1440;
  notifyConfirmedExams: boolean;
  notifyUpcomingVaccines: boolean;
  vaccineLeadDays: 3 | 7 | 14 | 30;
  notifyMedicationDoses?: boolean;
  medicationLeadMinutes?: 0 | 5 | 10 | 15 | 30;
}

export interface SubscribePushResult {
  subscriptionId: string;
  channel: PushChannel;
  fcmToken: string;
  permissionStatus: PushPermissionStatus;
  statusNotice: string;
}

export function getOrCreateDeviceSubscriptionId(): string {
  if (typeof window === 'undefined') return 'web_default';
  try {
    const existing = window.localStorage.getItem(DEVICE_SUB_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_\-]+$/.test(existing) && existing.length <= 64) {
      return existing;
    }
    const generated = `sub_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.localStorage.setItem(DEVICE_SUB_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return 'web_primary';
  }
}

export function getBrowserPermissionStatus(): PushPermissionStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return window.Notification.permission;
}

export interface FcmConfigurationStatus {
  vapidConfigured: boolean;
  serviceWorkerSupported: boolean;
  notificationsSupported: boolean;
  permissionStatus: PushPermissionStatus;
}

export function getFcmConfigurationStatus(): FcmConfigurationStatus {
  return {
    vapidConfigured: Boolean(import.meta.env.VITE_FIREBASE_VAPID_KEY?.trim()),
    serviceWorkerSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    notificationsSupported: typeof window !== 'undefined' && 'Notification' in window,
    permissionStatus: getBrowserPermissionStatus(),
  };
}

export function getBrowserDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Navegador web';
  const ua = navigator.userAgent;
  const isMobile = /Mobi|Android|iPhone|iPad/i.test(ua);
  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  return `${browser} · ${isMobile ? 'Móvil' : 'Escritorio'}`.slice(0, 80);
}

export function sanitizeAlertId(alertKey: string): string {
  const cleaned = alertKey.replace(/[^a-zA-Z0-9_\-]/g, '_');
  if (cleaned.length <= 120) return cleaned;
  let hash = 0;
  for (let i = 0; i < alertKey.length; i += 1) {
    hash = (hash * 31 + alertKey.charCodeAt(i)) >>> 0;
  }
  return `${cleaned.slice(0, 100)}_${hash.toString(36)}`;
}

// Messaging is optional: do not include its runtime in the application startup graph.
async function loadSupportedMessaging() {
  try {
    const messaging = await import('firebase/messaging');
    return await messaging.isSupported() ? messaging : null;
  } catch {
    return null;
  }
}

// Some browsers never resolve serviceWorker.ready (blocked or inactive worker).
async function readyMessagingWorker(registration: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration | null> {
  if (registration.active) return registration;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      navigator.serviceWorker.ready.then(ready => ready.scope === registration.scope ? ready : null),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), 8000); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function registerMessagingServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const params = new URLSearchParams({
      apiKey: firebaseConfig.apiKey || '',
      authDomain: firebaseConfig.authDomain || '',
      projectId: firebaseConfig.projectId || '',
      storageBucket: firebaseConfig.storageBucket || '',
      messagingSenderId: firebaseConfig.messagingSenderId || '',
      appId: firebaseConfig.appId || '',
    });
    const swUrl = `/firebase-messaging-sw.js?${params.toString()}`;
    const registration = await navigator.serviceWorker.register(swUrl);
    return await readyMessagingWorker(registration);
  } catch {
    return null;
  }
}

export async function subscribeUserToPush(
  uid: string,
  prefs: PushPreferencesInput,
  hasExistingDoc: boolean
): Promise<SubscribePushResult> {
  const subscriptionId = getOrCreateDeviceSubscriptionId();
  let permissionStatus = getBrowserPermissionStatus();

  if (permissionStatus === 'default' && typeof window !== 'undefined' && 'Notification' in window) {
    try {
      permissionStatus = await window.Notification.requestPermission();
    } catch {
      permissionStatus = getBrowserPermissionStatus();
    }
  }

  const deviceLabel = getBrowserDeviceLabel();

  if (permissionStatus !== 'granted') {
    const docPath = `users/${uid}/pushSubscriptions/${subscriptionId}`;
    try {
      if (hasExistingDoc) {
        await updateDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
          fcmToken: '',
          channel: 'web_notification',
          enabled: false,
          notifyUpcomingAppointments: prefs.notifyUpcomingAppointments,
          appointmentLeadMinutes: prefs.appointmentLeadMinutes,
          notifyConfirmedExams: prefs.notifyConfirmedExams,
          notifyUpcomingVaccines: prefs.notifyUpcomingVaccines,
          vaccineLeadDays: prefs.vaccineLeadDays,
          notifyMedicationDoses: prefs.notifyMedicationDoses ?? true,
          medicationLeadMinutes: prefs.medicationLeadMinutes ?? 0,
          deviceLabel,
          permissionStatus,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
          uid,
          fcmToken: '',
          channel: 'web_notification',
          enabled: false,
          notifyUpcomingAppointments: prefs.notifyUpcomingAppointments,
          appointmentLeadMinutes: prefs.appointmentLeadMinutes,
          notifyConfirmedExams: prefs.notifyConfirmedExams,
          notifyUpcomingVaccines: prefs.notifyUpcomingVaccines,
          vaccineLeadDays: prefs.vaccineLeadDays,
          notifyMedicationDoses: prefs.notifyMedicationDoses ?? true,
          medicationLeadMinutes: prefs.medicationLeadMinutes ?? 0,
          deviceLabel,
          permissionStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, docPath);
    }

    return {
      subscriptionId,
      channel: 'web_notification',
      fcmToken: '',
      permissionStatus,
      statusNotice:
        permissionStatus === 'denied'
          ? 'El navegador bloqueó las notificaciones. Puedes habilitarlas en la configuración del sitio y volver a intentar.'
          : 'Este navegador no admite notificaciones del sistema; las alertas seguirán visibles dentro de Zoovio Pet.',
    };
  }

  let fcmToken = '';
  let channel: PushChannel = 'web_notification';
  let statusNotice =
    'Notificaciones push activadas con el Service Worker FCM. Recibirás avisos automáticos para dosis de medicamentos, vacunas (< 7 días), citas y exámenes confirmados.';

  const swRegistration = await registerMessagingServiceWorker();
  const messagingSdk = await loadSupportedMessaging();
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY?.trim() || '';

  if (messagingSdk && swRegistration) {
    if (!vapidKey) {
      statusNotice =
        'Permiso concedido y recordatorios activos en este navegador. Tus alertas automáticas de citas, vacunas, exámenes y medicamentos están listas.';
    } else {
      try {
        const messaging = messagingSdk.getMessaging(app);
        const token = await messagingSdk.getToken(messaging, {
          serviceWorkerRegistration: swRegistration,
          vapidKey,
        });
        if (token) {
          fcmToken = token.slice(0, FIELD_LIMITS.FCM_TOKEN_MAX);
          channel = 'fcm';
          statusNotice =
            'Alertas push activas en este dispositivo. Recibirás avisos automáticos según tus preferencias.';
        }
      } catch (err) {
        const code =
          typeof err === 'object' && err !== null ? (err as { code?: string }).code || '' : '';
        statusNotice =
          code === 'messaging/invalid-vapid-key'
            ? 'No fue posible registrar el canal remoto; tus alertas siguen activas en este navegador.'
            : 'Alertas automáticas activas en este navegador mediante Service Worker.';
      }
    }
  }

  const docPath = `users/${uid}/pushSubscriptions/${subscriptionId}`;
  try {
    if (hasExistingDoc) {
      await updateDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
        fcmToken,
        channel,
        enabled: true,
        notifyUpcomingAppointments: prefs.notifyUpcomingAppointments,
        appointmentLeadMinutes: prefs.appointmentLeadMinutes,
        notifyConfirmedExams: prefs.notifyConfirmedExams,
        notifyUpcomingVaccines: prefs.notifyUpcomingVaccines,
        vaccineLeadDays: prefs.vaccineLeadDays,
        notifyMedicationDoses: prefs.notifyMedicationDoses ?? true,
        medicationLeadMinutes: prefs.medicationLeadMinutes ?? 0,
        deviceLabel,
        permissionStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
        uid,
        fcmToken,
        channel,
        enabled: true,
        notifyUpcomingAppointments: prefs.notifyUpcomingAppointments,
        appointmentLeadMinutes: prefs.appointmentLeadMinutes,
        notifyConfirmedExams: prefs.notifyConfirmedExams,
        notifyUpcomingVaccines: prefs.notifyUpcomingVaccines,
        vaccineLeadDays: prefs.vaccineLeadDays,
        notifyMedicationDoses: prefs.notifyMedicationDoses ?? true,
        medicationLeadMinutes: prefs.medicationLeadMinutes ?? 0,
        deviceLabel,
        permissionStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, docPath);
  }

  return {
    subscriptionId,
    channel,
    fcmToken,
    permissionStatus,
    statusNotice,
  };
}

export async function savePushPreferencesDraft(
  uid: string,
  subscriptionId: string,
  prefs: PushPreferencesInput
): Promise<void> {
  const path = `users/${uid}/pushSubscriptions/${subscriptionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
      uid,
      fcmToken: '',
      channel: 'web_notification',
      enabled: false,
      notifyUpcomingAppointments: prefs.notifyUpcomingAppointments,
      appointmentLeadMinutes: prefs.appointmentLeadMinutes,
      notifyConfirmedExams: prefs.notifyConfirmedExams,
      notifyUpcomingVaccines: prefs.notifyUpcomingVaccines,
      vaccineLeadDays: prefs.vaccineLeadDays,
      notifyMedicationDoses: prefs.notifyMedicationDoses ?? true,
      medicationLeadMinutes: prefs.medicationLeadMinutes ?? 0,
      deviceLabel: getBrowserDeviceLabel(),
      permissionStatus: getBrowserPermissionStatus(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePushSubscriptionPreferences(
  uid: string,
  subscriptionId: string,
  prefs: PushPreferencesInput & { enabled: boolean }
): Promise<void> {
  const path = `users/${uid}/pushSubscriptions/${subscriptionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
      enabled: prefs.enabled,
      notifyUpcomingAppointments: prefs.notifyUpcomingAppointments,
      appointmentLeadMinutes: prefs.appointmentLeadMinutes,
      notifyConfirmedExams: prefs.notifyConfirmedExams,
      notifyUpcomingVaccines: prefs.notifyUpcomingVaccines,
      vaccineLeadDays: prefs.vaccineLeadDays,
      notifyMedicationDoses: prefs.notifyMedicationDoses ?? true,
      medicationLeadMinutes: prefs.medicationLeadMinutes ?? 0,
      permissionStatus: getBrowserPermissionStatus(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function unsubscribeUserFromPush(
  uid: string,
  subscriptionId: string
): Promise<void> {
  try {
    const messagingSdk = await loadSupportedMessaging();
    if (messagingSdk) {
      const messaging = messagingSdk.getMessaging(app);
      await messagingSdk.deleteToken(messaging).catch(() => false);
    }
  } catch {
    // Ignore deleteToken errors when no token is registered locally
  }

  const path = `users/${uid}/pushSubscriptions/${subscriptionId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'pushSubscriptions', subscriptionId), {
      fcmToken: '',
      enabled: false,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function attachForegroundFcmListener(
  onPayload: (payload: MessagePayload) => void
): Promise<() => void> {
  const messagingSdk = await loadSupportedMessaging();
  if (!messagingSdk) return () => {};
  try {
    const messaging = messagingSdk.getMessaging(app);
    return messagingSdk.onMessage(messaging, onPayload);
  } catch {
    return () => {};
  }
}

export async function showSystemNotification(params: {
  title: string;
  body: string;
  tag: string;
  data?: Record<string, string>;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (window.Notification.permission !== 'granted') return false;

  if ('serviceWorker' in navigator) {
    try {
      const reg =
        (await navigator.serviceWorker.getRegistration('/firebase-messaging-sw.js')) ||
        (await navigator.serviceWorker.getRegistration());
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, {
          body: params.body,
          tag: params.tag,
          data: params.data || {},
          icon: '/assets/zoovio-isotipo-transparent.png',
          badge: '/assets/zoovio-isotipo-transparent.png',
          requireInteraction: params.data?.alertType === 'medicamento_dosis',
        });
        return true;
      }
    } catch {
      // Fallback to standard Notification constructor
    }
  }

  try {
    new window.Notification(params.title, {
      body: params.body,
      tag: params.tag,
      icon: '/assets/zoovio-isotipo-transparent.png',
    });
    return true;
  } catch {
    return false;
  }
}

function isOfflineWriteError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true;
  const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code || '' : '';
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('offline') ||
    msg.includes('unavailable') ||
    msg.includes('network')
  );
}

export async function recordAndDispatchPushAlert(params: {
  uid: string;
  alertKey: string;
  alertType: PushAlertType;
  title: string;
  body: string;
  petId: string;
  petName: string;
  referenceId: string;
  channel: PushChannel | 'in_app';
}): Promise<void> {
  const alertId = sanitizeAlertId(params.alertKey);
  const path = `users/${params.uid}/pushAlerts/${alertId}`;

  const deliveredSystem = await showSystemNotification({
    title: params.title,
    body: params.body,
    tag: alertId,
    data: {
      alertType: params.alertType,
      petId: params.petId,
      referenceId: params.referenceId,
    },
  });

  const resolvedChannel: PushChannel | 'in_app' = deliveredSystem
    ? params.channel
    : 'in_app';

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }

  try {
    await setDoc(doc(db, 'users', params.uid, 'pushAlerts', alertId), {
      uid: params.uid,
      alertKey: params.alertKey.slice(0, 160),
      alertType: params.alertType,
      title: params.title.slice(0, FIELD_LIMITS.ALERT_TITLE_MAX),
      body: params.body.slice(0, FIELD_LIMITS.ALERT_BODY_MAX),
      petId: params.petId.slice(0, 128),
      petName: params.petName.slice(0, FIELD_LIMITS.PET_NAME_MAX),
      referenceId: params.referenceId.slice(0, 128),
      deliveryChannel: resolvedChannel,
      read: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isOfflineWriteError(err)) {
      return;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function markPushAlertRead(uid: string, alertId: string): Promise<void> {
  const path = `users/${uid}/pushAlerts/${alertId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'pushAlerts', alertId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isOfflineWriteError(err)) return;
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
