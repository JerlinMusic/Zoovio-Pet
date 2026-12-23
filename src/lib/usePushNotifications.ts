import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import { formatDateEs } from './files';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isNetworkOfflineError } from './offlineSync';
import {
  attachForegroundFcmListener,
  getOrCreateDeviceSubscriptionId,
  markPushAlertRead,
  recordAndDispatchPushAlert,
  registerMessagingServiceWorker,
  savePushPreferencesDraft,
  subscribeUserToPush,
  unsubscribeUserFromPush,
  updatePushSubscriptionPreferences,
  type PushPreferencesInput,
} from './fcm';
import { getAppointmentLeadAlert, type ReminderLeadMinutes } from './reminders';
import {
  evaluateTomorrowAppointments,
  evaluateUpcomingVaccines,
  formatVaccineCountdownEs,
  type NextDayAppointmentAlertItem,
  type UpcomingVaccineAlertItem,
  type VaccineLeadDays,
} from './vaccineAlerts';
import {
  buildMedicationDoseKey,
  evaluateDueMedicationDoses,
  getNextScheduledMedicationDose,
  loadMedicationSnoozes,
  saveMedicationSnoozes,
  type DueMedicationAlertItem,
  type MedicationLeadMinutes,
  type MedicationSnoozeMap,
  type NextScheduledMedicationDose,
} from './medicationReminders';
import type {
  Appointment,
  ExamConfirmation,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  Pet,
  PetDocument,
  PushAlert,
  PushSubscriptionRecord,
} from '../types/zoovioPet';

interface UsePushNotificationsArgs {
  uid: string | null;
  pets: Pet[];
  recordsByPet: Record<string, MedicalRecord[]>;
  docsByPet?: Record<string, PetDocument[]>;
  appointments: Appointment[];
  examConfirmations: ExamConfirmation[];
  medicationPlans?: MedicationPlan[];
  doseLogs?: MedicationDoseLog[];
  onNavigateFromAlert?: (alert: Pick<PushAlert, 'alertType' | 'petId'>) => void;
}

const LOCAL_SENT_KEYS_PREFIX = 'zoovio_push_sent_keys_v1_';

function loadSentKeys(uid: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SENT_KEYS_PREFIX}${uid}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string').slice(-120))
      : new Set();
  } catch {
    return new Set();
  }
}

function persistSentKey(uid: string, key: string): void {
  if (typeof window === 'undefined') return;
  try {
    const current = Array.from(loadSentKeys(uid));
    if (!current.includes(key)) {
      current.push(key);
      window.localStorage.setItem(
        `${LOCAL_SENT_KEYS_PREFIX}${uid}`,
        JSON.stringify(current.slice(-120))
      );
    }
  } catch {
    // ignore storage quota errors
  }
}

export function usePushNotifications({
  uid,
  pets,
  recordsByPet,
  docsByPet,
  appointments,
  examConfirmations,
  medicationPlans = [],
  doseLogs = [],
  onNavigateFromAlert,
}: UsePushNotificationsArgs) {
  const [subscriptions, setSubscriptions] = useState<PushSubscriptionRecord[]>([]);
  const [alerts, setAlerts] = useState<PushAlert[]>([]);
  const [subscribing, setSubscribing] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [medicationSnoozes, setMedicationSnoozes] = useState<MedicationSnoozeMap>(() =>
    loadMedicationSnoozes(uid || 'guest')
  );

  const deviceSubId = useMemo(() => getOrCreateDeviceSubscriptionId(), []);
  const inFlightKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setMedicationSnoozes(loadMedicationSnoozes(uid || 'guest'));
  }, [uid]);

  // Tick every 20s to evaluate approaching appointments, vaccines, and medication doses automatically
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, []);

  // Listen to user's push subscriptions and push alerts
  useEffect(() => {
    if (!uid) {
      setSubscriptions([]);
      setAlerts([]);
      inFlightKeysRef.current = new Set();
      return;
    }

    inFlightKeysRef.current = loadSentKeys(uid);

    const subPath = `users/${uid}/pushSubscriptions`;
    const subQ = query(collection(db, subPath), where('uid', '==', uid), limit(20));
    const unsubSubs = onSnapshot(
      subQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PushSubscriptionRecord, 'id'>) }))
          .sort((a, b) => (b.updatedAt?.toMillis?.() ?? 0) - (a.updatedAt?.toMillis?.() ?? 0));
        setSubscriptions(list);
      },
      (err) => {
        if (isNetworkOfflineError(err)) return;
        handleFirestoreError(err, OperationType.LIST, subPath);
      }
    );

    const alertPath = `users/${uid}/pushAlerts`;
    const alertQ = query(collection(db, alertPath), where('uid', '==', uid), limit(100));
    const unsubAlerts = onSnapshot(
      alertQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PushAlert, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setAlerts(list);
      },
      (err) => {
        if (isNetworkOfflineError(err)) return;
        handleFirestoreError(err, OperationType.LIST, alertPath);
      }
    );

    return () => {
      unsubSubs();
      unsubAlerts();
    };
  }, [uid]);

  const activeSubscription = useMemo(() => {
    return (
      subscriptions.find((s) => s.uid === uid && s.id === deviceSubId) ||
      null
    );
  }, [subscriptions, deviceSubId, uid]);

  const existingAlertKeys = useMemo(
    () => new Set(alerts.map((a) => a.alertKey)),
    [alerts]
  );

  const unreadCount = useMemo(
    () => alerts.filter((a) => !a.read).length,
    [alerts]
  );

  // Register SW & attach foreground FCM message listener when user has an active subscription
  useEffect(() => {
    if (!uid || !activeSubscription?.enabled) return;

    let unsubForeground: () => void = () => {};
    let cancelled = false;

    void (async () => {
      await registerMessagingServiceWorker();
      if (cancelled) return;
      unsubForeground = await attachForegroundFcmListener((payload) => {
        const title =
          payload.notification?.title ||
          payload.data?.title ||
          'Alerta veterinaria Zoovio Pet';
        const body =
          payload.notification?.body ||
          payload.data?.body ||
          'Tienes una nueva actualización sobre tu mascota.';
        const rawType = payload.data?.alertType;
        const alertType =
          rawType === 'cita_proxima' ||
          rawType === 'examen_confirmado' ||
          rawType === 'vacuna_proxima' ||
          rawType === 'medicamento_dosis'
            ? rawType
            : 'prueba';
        const alertKey =
          payload.data?.alertKey || `fcm_fg_${payload.messageId || Date.now()}`;

        if (existingAlertKeys.has(alertKey) || inFlightKeysRef.current.has(alertKey)) {
          return;
        }
        inFlightKeysRef.current.add(alertKey);
        persistSentKey(uid, alertKey);

        void recordAndDispatchPushAlert({
          uid,
          alertKey,
          alertType,
          title,
          body,
          petId: payload.data?.petId || '',
          petName: payload.data?.petName || '',
          referenceId: payload.data?.referenceId || '',
          channel: activeSubscription.channel,
        });
      });
    })();

    return () => {
      cancelled = true;
      unsubForeground();
    };
  }, [uid, activeSubscription?.enabled, activeSubscription?.channel, existingAlertKeys]);

  // Listen to notificationclick messages forwarded by firebase-messaging-sw.js
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (
        (event.data?.type === 'ZOOVIO_NOTIFICATION_CLICK' ||
          event.data?.type === 'PETPASS_NOTIFICATION_CLICK') &&
        onNavigateFromAlert
      ) {
        const data = event.data.data || {};
        const alertType =
          data.alertType === 'examen_confirmado'
            ? 'examen_confirmado'
            : data.alertType === 'vacuna_proxima'
            ? 'vacuna_proxima'
            : data.alertType === 'medicamento_dosis'
            ? 'medicamento_dosis'
            : 'cita_proxima';
        onNavigateFromAlert({
          alertType,
          petId: typeof data.petId === 'string' ? data.petId : '',
        });
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, [onNavigateFromAlert]);

  // Evaluate appointments scheduled for tomorrow (day +1)
  const tomorrowAppointmentAlerts: NextDayAppointmentAlertItem[] = useMemo(
    () => evaluateTomorrowAppointments(appointments, new Date(nowMs)),
    [appointments, nowMs]
  );

  // Automatic Alert Trigger 1A: Veterinary appointments scheduled for the next day
  useEffect(() => {
    if (!uid || !activeSubscription?.enabled || !activeSubscription.notifyUpcomingAppointments) {
      return;
    }

    if ((activeSubscription.appointmentLeadMinutes || 1440) === 1440) return;

    for (const item of tomorrowAppointmentAlerts) {
      if (existingAlertKeys.has(item.alertKey) || inFlightKeysRef.current.has(item.alertKey)) {
        continue;
      }
      inFlightKeysRef.current.add(item.alertKey);
      persistSentKey(uid, item.alertKey);

      void recordAndDispatchPushAlert({
        uid,
        alertKey: item.alertKey,
        alertType: 'cita_proxima',
        title: `Cita veterinaria mañana · ${item.petName}`,
        body: `${item.reason} con ${item.clinicName} el ${formatDateEs(item.requestedDate)} a las ${item.requestedTime}.`,
        petId: item.petId,
        petName: item.petName,
        referenceId: item.appointmentId,
        channel: activeSubscription.channel,
      });
    }
  }, [uid, activeSubscription, tomorrowAppointmentAlerts, existingAlertKeys]);

  // Automatic Alert Trigger 1B: Upcoming veterinary appointments within configured lead minutes
  useEffect(() => {
    if (!uid || !activeSubscription?.enabled || !activeSubscription.notifyUpcomingAppointments) {
      return;
    }

    const leadMinutes = (activeSubscription.appointmentLeadMinutes || 1440) as ReminderLeadMinutes;
    const storedKeys = loadSentKeys(uid);
    const alreadySent = (key: string) =>
      existingAlertKeys.has(key) || inFlightKeysRef.current.has(key) || storedKeys.has(key);

    for (const appt of appointments) {
      const due = getAppointmentLeadAlert(appt, leadMinutes, nowMs);
      if (!due) continue;
      const alertKey = due.key;
      if (alreadySent(alertKey) || (due.legacyKey && alreadySent(due.legacyKey))) continue;

      inFlightKeysRef.current.add(alertKey);
      persistSentKey(uid, alertKey);
      const leadLabel =
        leadMinutes >= 60
          ? `${leadMinutes / 60} ${leadMinutes === 60 ? 'hora' : 'horas'}`
          : `${leadMinutes} min`;

      void recordAndDispatchPushAlert({
        uid,
        alertKey,
        alertType: 'cita_proxima',
        title: `Cita próxima para ${appt.petName} · ${appt.clinicName}`,
        body: `${appt.reason} el ${formatDateEs(appt.requestedDate)} a las ${appt.requestedTime} (aviso ${leadLabel} antes).`,
        petId: appt.petId,
        petName: appt.petName,
        referenceId: appt.id,
        channel: activeSubscription.channel,
      });
    }
  }, [uid, activeSubscription, appointments, existingAlertKeys, nowMs]);

  // Automatic Alert Trigger 2: Newly confirmed medical exams from veterinary clinics
  useEffect(() => {
    if (!uid || !activeSubscription?.enabled || !activeSubscription.notifyConfirmedExams) {
      return;
    }

    for (const exam of examConfirmations) {
      if (exam.status !== 'confirmado') continue;
      const alertKey = `exam_conf_${exam.id}`;
      if (existingAlertKeys.has(alertKey) || inFlightKeysRef.current.has(alertKey)) continue;

      inFlightKeysRef.current.add(alertKey);
      persistSentKey(uid, alertKey);
      void recordAndDispatchPushAlert({
        uid,
        alertKey,
        alertType: 'examen_confirmado',
        title: `Nuevo examen médico confirmado · ${exam.petName}`,
        body: `${exam.examTitle} confirmado por ${exam.clinicName} (${formatDateEs(exam.examDate)}).`,
        petId: exam.petId,
        petName: exam.petName,
        referenceId: exam.id,
        channel: activeSubscription.channel,
      });
    }
  }, [uid, activeSubscription, examConfirmations, existingAlertKeys]);

  // Evaluate approaching vaccines across all pets (< 7 days by default, covering both records & vaccine docs)
  const vaccineLeadDays = (activeSubscription?.vaccineLeadDays ?? 7) as VaccineLeadDays;
  const upcomingVaccineAlerts: UpcomingVaccineAlertItem[] = useMemo(
    () => evaluateUpcomingVaccines(pets, recordsByPet, vaccineLeadDays, new Date(nowMs), docsByPet),
    [pets, recordsByPet, docsByPet, vaccineLeadDays, nowMs]
  );

  // Automatic Alert Trigger 3: Approaching vaccine due dates (< 7 days or configured window)
  useEffect(() => {
    const notifyVaccines = activeSubscription?.notifyUpcomingVaccines ?? true;
    if (!uid || !activeSubscription?.enabled || !notifyVaccines) {
      return;
    }

    for (const item of upcomingVaccineAlerts) {
      if (existingAlertKeys.has(item.alertKey) || inFlightKeysRef.current.has(item.alertKey)) {
        continue;
      }

      inFlightKeysRef.current.add(item.alertKey);
      persistSentKey(uid, item.alertKey);
      const timingLabel = formatVaccineCountdownEs(item.daysRemaining).toLowerCase();
      void recordAndDispatchPushAlert({
        uid,
        alertKey: item.alertKey,
        alertType: 'vacuna_proxima',
        title: `Vacuna próxima a vencer · ${item.petName}`,
        body: `${item.vaccineTitle}: ${timingLabel} (${formatDateEs(item.nextDueDate)})${item.clinicOrVet ? ` · ${item.clinicOrVet}` : ''}.`,
        petId: item.petId,
        petName: item.petName,
        referenceId: item.recordId,
        channel: activeSubscription.channel,
      });
    }
  }, [uid, activeSubscription, upcomingVaccineAlerts, existingAlertKeys]);

  // Evaluate smart medication doses due or approaching now
  const medicationLeadMinutes = (activeSubscription?.medicationLeadMinutes ?? 0) as MedicationLeadMinutes;
  const dueMedicationAlerts: DueMedicationAlertItem[] = useMemo(
    () =>
      evaluateDueMedicationDoses({
        plans: medicationPlans,
        doseLogs,
        nowMs,
        leadMinutes: medicationLeadMinutes,
        snoozes: medicationSnoozes,
      }),
    [medicationPlans, doseLogs, nowMs, medicationLeadMinutes, medicationSnoozes]
  );

  const nextScheduledDose: NextScheduledMedicationDose | null = useMemo(
    () =>
      getNextScheduledMedicationDose({
        plans: medicationPlans,
        doseLogs,
        nowMs,
      }),
    [medicationPlans, doseLogs, nowMs]
  );

  // Automatic Alert Trigger 4: Smart medication dose reminders when dose time arrives
  useEffect(() => {
    const notifyMeds = activeSubscription?.notifyMedicationDoses ?? true;
    if (!uid || !activeSubscription?.enabled || !notifyMeds) {
      return;
    }

    const storedKeys = loadSentKeys(uid);
    for (const item of dueMedicationAlerts) {
      if (
        existingAlertKeys.has(item.alertKey) ||
        inFlightKeysRef.current.has(item.alertKey) ||
        storedKeys.has(item.alertKey)
      ) {
        continue;
      }

      inFlightKeysRef.current.add(item.alertKey);
      persistSentKey(uid, item.alertKey);

      const title =
        item.urgency === 'proxima'
          ? `Dosis próxima (${Math.max(1, Math.abs(item.minutesDelta))} min) · ${item.petName}`
          : item.urgency === 'vencida'
          ? `Dosis pendiente · ${item.petName}`
          : `Hora de medicamento · ${item.petName}`;

      const body = `${item.medicationName} (${item.dosage}) · Hora programada: ${item.scheduledTime}${
        item.instructions ? ` · ${item.instructions}` : ''
      }.`;

      void recordAndDispatchPushAlert({
        uid,
        alertKey: item.alertKey,
        alertType: 'medicamento_dosis',
        title,
        body,
        petId: item.petId,
        petName: item.petName,
        referenceId: item.planId,
        channel: activeSubscription.channel,
      });
    }
  }, [uid, activeSubscription, dueMedicationAlerts, existingAlertKeys]);

  const snoozeMedicationDose = useCallback(
    (planId: string, doseDate: string, slotIndex: number, snoozeMinutes = 15) => {
      const doseKey = buildMedicationDoseKey(planId, doseDate, slotIndex);
      const untilMs = Date.now() + Math.max(1, snoozeMinutes) * 60_000;
      setMedicationSnoozes((prev) => {
        const next = { ...prev, [doseKey]: untilMs };
        saveMedicationSnoozes(uid || 'guest', next);
        return next;
      });
    },
    [uid]
  );

  const subscribe = useCallback(
    async (customPrefs?: PushPreferencesInput) => {
      if (!uid) return;
      setSubscribing(true);
      setStatusNotice(null);
      try {
        const prefs: PushPreferencesInput = customPrefs || {
          notifyUpcomingAppointments: activeSubscription?.notifyUpcomingAppointments ?? true,
          appointmentLeadMinutes: activeSubscription?.appointmentLeadMinutes ?? 1440,
          notifyConfirmedExams: activeSubscription?.notifyConfirmedExams ?? true,
          notifyUpcomingVaccines: activeSubscription?.notifyUpcomingVaccines ?? true,
          vaccineLeadDays: activeSubscription?.vaccineLeadDays ?? 7,
          notifyMedicationDoses: activeSubscription?.notifyMedicationDoses ?? true,
          medicationLeadMinutes: activeSubscription?.medicationLeadMinutes ?? 0,
        };
        const hasExistingDoc = subscriptions.some((s) => s.id === deviceSubId);
        const result = await subscribeUserToPush(uid, prefs, hasExistingDoc);
        setStatusNotice(result.statusNotice);
      } catch (err) {
        setStatusNotice(
          err instanceof Error
            ? err.message
            : 'No se pudo activar la suscripción push en este momento.'
        );
      } finally {
        setSubscribing(false);
      }
    },
    [uid, activeSubscription, subscriptions, deviceSubId]
  );

  const updatePreferences = useCallback(
    async (prefs: PushPreferencesInput & { enabled: boolean }) => {
      if (!uid) return;
      const targetId = activeSubscription?.id || deviceSubId;
      const existsInFirestore = subscriptions.some((s) => s.id === targetId);
      setSavingPreferences(true);
      try {
        if (!existsInFirestore) {
          if (prefs.enabled) {
            await subscribe(prefs);
            return;
          }
          await savePushPreferencesDraft(uid, targetId, prefs);
          setStatusNotice(
            'Preferencias de recordatorios guardadas. Activa las alertas cuando quieras recibir avisos en este dispositivo.'
          );
          return;
        }
        await updatePushSubscriptionPreferences(uid, targetId, prefs);
        setStatusNotice('Preferencias de notificaciones y recordatorios guardadas.');
      } catch (err) {
        setStatusNotice(
          err instanceof Error
            ? err.message
            : 'No se pudieron guardar tus preferencias en este momento.'
        );
      } finally {
        setSavingPreferences(false);
      }
    },
    [uid, activeSubscription, deviceSubId, subscriptions, subscribe]
  );

  const unsubscribe = useCallback(async () => {
    if (!uid || !activeSubscription) return;
    setSubscribing(true);
    try {
      await unsubscribeUserFromPush(uid, activeSubscription.id);
      setStatusNotice('Suscripción push pausada en este navegador.');
    } catch (err) {
      setStatusNotice(
        err instanceof Error
          ? err.message
          : 'No se pudo pausar la suscripción en este momento.'
      );
    } finally {
      setSubscribing(false);
    }
  }, [uid, activeSubscription]);

  const triggerLabExamAvailableAlert = useCallback(
    async (params: {
      docId: string;
      docTitle: string;
      petId: string;
      petName: string;
      clinicSource: string;
      date: string;
    }) => {
      if (!uid || !activeSubscription?.enabled || !activeSubscription.notifyConfirmedExams) {
        return;
      }
      const alertKey = `exam_doc_${params.docId}_${params.date}`;
      if (existingAlertKeys.has(alertKey) || inFlightKeysRef.current.has(alertKey)) return;

      inFlightKeysRef.current.add(alertKey);
      persistSentKey(uid, alertKey);
      await recordAndDispatchPushAlert({
        uid,
        alertKey,
        alertType: 'examen_confirmado',
        title: `Examen médico disponible · ${params.petName}`,
        body: `${params.docTitle}${params.clinicSource ? ` (${params.clinicSource})` : ''} ya está listo en la galería de documentos.`,
        petId: params.petId,
        petName: params.petName,
        referenceId: params.docId,
        channel: activeSubscription.channel,
      });
    },
    [uid, activeSubscription, existingAlertKeys]
  );

  const sendTestAlert = useCallback(
    async (
      kind: 'cita_proxima' | 'examen_confirmado' | 'vacuna_proxima' | 'medicamento_dosis',
      samplePetName?: string,
      customMedDetails?: { medicationName: string; dosage: string; scheduledTime: string }
    ) => {
      if (!uid) return;
      const petLabel = samplePetName || 'tu mascota';
      const nowKey = `test_${kind}_${Date.now()}`;
      const channel = activeSubscription?.channel || 'web_notification';

      const title =
        kind === 'cita_proxima'
          ? `Cita veterinaria mañana · ${petLabel}`
          : kind === 'vacuna_proxima'
          ? `Vacuna próxima a vencer · ${petLabel}`
          : kind === 'medicamento_dosis'
          ? `Hora de medicamento · ${petLabel}`
          : `Nuevo examen médico confirmado · ${petLabel}`;

      const body =
        kind === 'cita_proxima'
          ? `Recordatorio automático: ${petLabel} tiene cita veterinaria programada para mañana. Lleva la ficha clínica compartida en Zoovio Pet.`
          : kind === 'vacuna_proxima'
          ? `El refuerzo de vacuna de ${petLabel} vence en menos de 7 días. Agenda su cita desde Zoovio Pet.`
          : kind === 'medicamento_dosis'
          ? customMedDetails
            ? `${customMedDetails.medicationName} (${customMedDetails.dosage}) · Hora programada: ${customMedDetails.scheduledTime}. Marca la dosis al administrarla.`
            : `Es momento de administrar la dosis programada para ${petLabel}. Registra la toma en Tratamientos y Recordatorios.`
          : 'La clínica confirmó el resultado de laboratorio (Cuadro hemático) y ya puedes consultarlo en Documentos.';

      await recordAndDispatchPushAlert({
        uid,
        alertKey: nowKey,
        alertType: kind,
        title,
        body,
        petId: '',
        petName: petLabel,
        referenceId: 'test',
        channel,
      });
      setStatusNotice('Alerta de prueba enviada y registrada en tu bandeja.');
    },
    [uid, activeSubscription]
  );

  const handleMarkRead = useCallback(
    async (alertId: string) => {
      if (!uid) return;
      await markPushAlertRead(uid, alertId);
    },
    [uid]
  );

  const handleMarkAllRead = useCallback(async () => {
    if (!uid) return;
    const unread = alerts.filter((a) => a.uid === uid && !a.read);
    await Promise.all(unread.map((a) => markPushAlertRead(uid, a.id)));
  }, [uid, alerts]);

  const handleDeleteAlert = useCallback(
    async (alertId: string) => {
      if (!uid) return;
      const path = `users/${uid}/pushAlerts/${alertId}`;
      try {
        await deleteDoc(doc(db, 'users', uid, 'pushAlerts', alertId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    },
    [uid]
  );

  const activeConditionCount =
    upcomingVaccineAlerts.length +
    tomorrowAppointmentAlerts.length +
    dueMedicationAlerts.length;

  return {
    activeSubscription,
    alerts,
    unreadCount,
    activeConditionCount,
    upcomingVaccineAlerts,
    tomorrowAppointmentAlerts,
    dueMedicationAlerts,
    nextScheduledDose,
    subscribing,
    savingPreferences,
    statusNotice,
    setStatusNotice,
    subscribe,
    unsubscribe,
    updatePreferences,
    snoozeMedicationDose,
    triggerLabExamAvailableAlert,
    sendTestAlert,
    markRead: handleMarkRead,
    markAllRead: handleMarkAllRead,
    deleteAlert: handleDeleteAlert,
  };
}
