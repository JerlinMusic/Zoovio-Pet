import { ASSETS } from '../types/zoovioPet';
import type {
  Appointment,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  Clinic,
  ClinicService,
  MedicationDoseLog,
  MedicationPlan,
  ServiceCategory,
  SharedPacket,
  TreatmentReminderCategory,
} from '../types/zoovioPet';

export const SERVICE_CATEGORY_META: Record<
  ServiceCategory,
  { label: string; shortLabel: string }
> = {
  consulta: { label: 'Consulta veterinaria', shortLabel: 'Consultas' },
  vacunacion: { label: 'Vacunación', shortLabel: 'Vacunación' },
  desparasitacion: { label: 'Desparasitación', shortLabel: 'Desparasitación' },
  peluqueria: { label: 'Peluquería y baño', shortLabel: 'Peluquería' },
  control: { label: 'Control preventivo', shortLabel: 'Controles' },
  laboratorio: { label: 'Laboratorio y exámenes', shortLabel: 'Laboratorio' },
  otro: { label: 'Otros servicios', shortLabel: 'Otros' },
};

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  'consulta',
  'vacunacion',
  'desparasitacion',
  'peluqueria',
  'control',
  'laboratorio',
  'otro',
];

export const DEFAULT_TIME_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
  '18:00',
];

export function formatCop(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return 'A confirmar';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function getDefaultClinicServices(clinic: Clinic): ClinicService[] {
  const baseId = clinic.id;
  return [
    {
      id: `def_${baseId}_consulta`,
      clinicId: clinic.id,
      ownerId: clinic.ownerId,
      category: 'consulta',
      name: 'Consulta médica general',
      description: 'Valoración física completa, toma de peso, signos vitales y plan diagnóstico.',
      durationMinutes: 30,
      priceCop: 75000,
      isActive: true,
      isDefaultFallback: true,
    },
    {
      id: `def_${baseId}_vacuna`,
      clinicId: clinic.id,
      ownerId: clinic.ownerId,
      category: 'vacunacion',
      name: 'Esquema de vacunación y refuerzos',
      description: 'Aplicación de vacuna con verificación previa y registro de lote en Zoovio Pet.',
      durationMinutes: 20,
      priceCop: 65000,
      isActive: true,
      isDefaultFallback: true,
    },
    {
      id: `def_${baseId}_desp`,
      clinicId: clinic.id,
      ownerId: clinic.ownerId,
      category: 'desparasitacion',
      name: 'Desparasitación interna y externa',
      description: 'Dosificación exacta según peso actual contra parásitos internos y pulgas/garrapatas.',
      durationMinutes: 20,
      priceCop: 48000,
      isActive: true,
      isDefaultFallback: true,
    },
    {
      id: `def_${baseId}_pelu`,
      clinicId: clinic.id,
      ownerId: clinic.ownerId,
      category: 'peluqueria',
      name: 'Peluquería y baño medicado',
      description: 'Baño dermatológico o estético, limpieza de oídos y recorte higiénico de uñas.',
      durationMinutes: 90,
      priceCop: 85000,
      isActive: true,
      isDefaultFallback: true,
    },
    {
      id: `def_${baseId}_control`,
      clinicId: clinic.id,
      ownerId: clinic.ownerId,
      category: 'control',
      name: 'Control de seguimiento y curaciones',
      description: 'Revisión de evolución clínica, control de peso y ajuste de medicación.',
      durationMinutes: 25,
      priceCop: 55000,
      isActive: true,
      isDefaultFallback: true,
    },
    {
      id: `def_${baseId}_lab`,
      clinicId: clinic.id,
      ownerId: clinic.ownerId,
      category: 'laboratorio',
      name: 'Toma de muestras y cuadro hemático',
      description: 'Extracción sanguínea, coprológico o perfil bioquímico con entrega digital.',
      durationMinutes: 30,
      priceCop: 110000,
      isActive: true,
      isDefaultFallback: true,
    },
  ];
}

/** A configured catalogue is authoritative even when every service is paused or removed. */
export function resolveClinicCatalog(clinic: Clinic, services: ClinicService[], includePaused = false): ClinicService[] {
  const configured = services.filter((s) => s.clinicId === clinic.id);
  const source = clinic.catalogConfigured || configured.length > 0 ? configured : getDefaultClinicServices(clinic);
  return source.filter((s) => !s.isArchived && (includePaused || s.isActive));
}

export interface SlotAvailability {
  time: string;
  available: boolean;
  conflictLabel?: string;
}

export function computeSlotAvailability(
  dateStr: string,
  clinicId: string,
  appointments: Appointment[],
  excludeAppointmentId?: string
): SlotAvailability[] {
  const occupiedMap = new Map<string, Appointment>();
  if (dateStr && clinicId) {
    for (const appt of appointments) {
      if (appt.id === excludeAppointmentId) continue;
      if (appt.clinicId !== clinicId) continue;
      if (appt.requestedDate !== dateStr) continue;
      if (appt.status === 'cancelada' || appt.status === 'completada') continue;
      occupiedMap.set(appt.requestedTime.slice(0, 5), appt);
    }
  }

  return DEFAULT_TIME_SLOTS.map((slot) => {
    const conflict = occupiedMap.get(slot);
    return {
      time: slot,
      available: !conflict,
      conflictLabel: conflict ? `Ocupado (${conflict.petName})` : undefined,
    };
  });
}

export interface AppointmentConflictResult {
  hasConflict: boolean;
  conflictingAppointment: Appointment | null;
  sameClinic: boolean;
  samePet: boolean;
  suggestedNextTime: string | null;
  message: string;
}

export function getConflictFreeTimeSuggestions(
  dateStr: string,
  appointments: Appointment[],
  targetClinicId?: string,
  excludeAppointmentId?: string
): string[] {
  if (!dateStr) return [...DEFAULT_TIME_SLOTS];
  const busyTimes = new Set<string>();
  for (const appt of appointments) {
    if (appt.id === excludeAppointmentId) continue;
    if (appt.requestedDate !== dateStr) continue;
    if (appt.status === 'cancelada' || appt.status === 'completada') continue;
    if (appt.status === 'confirmada' || (targetClinicId && appt.clinicId === targetClinicId)) {
      busyTimes.add(appt.requestedTime.slice(0, 5));
    }
  }
  return DEFAULT_TIME_SLOTS.filter((slot) => !busyTimes.has(slot));
}

export function detectAppointmentScheduleConflict(params: {
  appointments: Appointment[];
  requestedDate: string;
  requestedTime: string;
  targetClinicId?: string;
  targetPetId?: string;
  excludeAppointmentId?: string;
}): AppointmentConflictResult {
  const normalizedTime = params.requestedTime.trim().slice(0, 5);
  if (!params.requestedDate || !normalizedTime) {
    return {
      hasConflict: false,
      conflictingAppointment: null,
      sameClinic: false,
      samePet: false,
      suggestedNextTime: null,
      message: '',
    };
  }

  const confirmedMatches = params.appointments.filter((appt) => {
    if (appt.id === params.excludeAppointmentId) return false;
    if (appt.status !== 'confirmada') return false;
    if (appt.requestedDate !== params.requestedDate) return false;
    return appt.requestedTime.trim().slice(0, 5) === normalizedTime;
  });

  if (confirmedMatches.length === 0) {
    return {
      hasConflict: false,
      conflictingAppointment: null,
      sameClinic: false,
      samePet: false,
      suggestedNextTime: null,
      message: '',
    };
  }

  const prioritized =
    confirmedMatches.find(
      (appt) =>
        (params.targetClinicId && appt.clinicId === params.targetClinicId) ||
        (params.targetPetId && appt.petId === params.targetPetId)
    ) || confirmedMatches[0];

  const sameClinic = Boolean(params.targetClinicId && prioritized.clinicId === params.targetClinicId);
  const samePet = Boolean(params.targetPetId && prioritized.petId === params.targetPetId);
  const suggestions = getConflictFreeTimeSuggestions(
    params.requestedDate,
    params.appointments,
    params.targetClinicId,
    params.excludeAppointmentId
  );
  const suggestedNextTime = suggestions[0] || null;

  const message = sameClinic
    ? `Conflicto de agenda: ya tienes una cita confirmada para ${prioritized.petName} en ${prioritized.clinicName} el ${prioritized.requestedDate} a las ${normalizedTime}.`
    : `Conflicto de agenda: ya existe una cita confirmada para ${prioritized.petName} el ${prioritized.requestedDate} a las ${normalizedTime} en ${prioritized.clinicName}.`;

  return {
    hasConflict: true,
    conflictingAppointment: prioritized,
    sameClinic,
    samePet,
    suggestedNextTime,
    message,
  };
}

export const DISTANCE_FILTER_OPTIONS = [
  { value: '', label: 'Todas las distancias', maxKm: null },
  { value: '2', label: 'Hasta 2 km', maxKm: 2 },
  { value: '5', label: 'Hasta 5 km', maxKm: 5 },
  { value: '10', label: 'Hasta 10 km', maxKm: 10 },
  { value: '25', label: 'Hasta 25 km', maxKm: 25 },
] as const;

/** Default links never include tutor data. Only pass an origin after an explicit choice to share it. */
export function getClinicDirectionsUrl(
  clinic: Pick<Clinic, 'id' | 'ownerId' | 'address' | 'city'>,
  consentedOrigin?: { lat: number; lng: number },
): string | null {
  // The preview uses fictional clinics. Do not send people to a synthetic address.
  if ([clinic.id, clinic.ownerId].some(id => /^(demo_|guest_)/.test(id))) return null;
  const address = clinic.address.trim();
  if (!address) return null;
  const city = clinic.city.trim();
  const lower = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');
  const alreadyIncludesCity = city && lower(address).split(',').some(part => part.trim() === lower(city));
  const destination = [address, alreadyIncludesCity ? '' : city, 'Colombia'].filter(Boolean).join(', ');
  const url = new URL('https://www.google.com/maps/dir/');
  url.searchParams.set('api', '1');
  url.searchParams.set('destination', destination);
  const origin = consentedOrigin && getValidCoordinates(consentedOrigin);
  if (origin) {
    // The standard Directions view shows route alternatives from the supplied point.
    url.searchParams.set('origin', `${origin.lat.toFixed(5)},${origin.lng.toFixed(5)}`);
  } else {
    // Let Google Maps resolve current location, or show its route preview if unavailable.
    url.searchParams.set('dir_action', 'navigate');
  }
  return url.toString();
}

export function getValidCoordinates(point: { lat?: number; lng?: number }): { lat: number; lng: number } | null {
  const { lat, lng } = point;
  return typeof lat === 'number' && Number.isFinite(lat) && Math.abs(lat) <= 90
    && typeof lng === 'number' && Number.isFinite(lng) && Math.abs(lng) <= 180
    ? { lat, lng }
    : null;
}

export function calculateDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((earthRadiusKm * c).toFixed(2));
}

export function formatDistanceKm(distanceKm: number): string {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return '';
  if (distanceKm < 1) {
    const meters = Math.max(50, Math.round((distanceKm * 1000) / 10) * 10);
    return `${meters} m`;
  }
  return `${Number(distanceKm.toFixed(1))} km`;
}

export function addDaysIso(dateIso: string, days: number): string {
  const m = dateIso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return dateIso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + days));
  return d.toISOString().slice(0, 10);
}

export function getTodayLocalIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function defaultDailyTimesForFrequency(timesPerDay: number): string[] {
  if (timesPerDay <= 1) return ['08:00'];
  if (timesPerDay === 2) return ['08:00', '20:00'];
  if (timesPerDay === 3) return ['07:00', '14:00', '21:00'];
  return ['06:00', '12:00', '18:00', '23:00'];
}

export interface MedicationComplianceSummary {
  scheduledTotal: number;
  expectedToDate: number;
  takenTotal: number;
  takenToDate: number;
  adherencePct: number;
  endDateIso: string;
  todaySlots: {
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
    administeredAtIso: string;
    logId?: string;
  }[];
}

export function computeMedicationCompliance(
  plan: MedicationPlan,
  logs: MedicationDoseLog[],
  todayIso: string = getTodayLocalIso()
): MedicationComplianceSummary {
  const safeDuration = Math.max(1, Math.min(365, Math.round(plan.durationDays || 1)));
  const safeFreq = Math.max(1, Math.min(4, Math.round(plan.timesPerDay || 1)));
  const dailyTimes =
    Array.isArray(plan.dailyTimes) && plan.dailyTimes.length === safeFreq
      ? plan.dailyTimes
      : defaultDailyTimesForFrequency(safeFreq);
  const endDateIso = addDaysIso(plan.startDate, safeDuration - 1);
  const scheduledTotal = safeDuration * safeFreq;

  const startMs = Date.parse(`${plan.startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDateIso}T00:00:00Z`);
  const todayMs = Date.parse(`${todayIso}T00:00:00Z`);

  let elapsedDays = 0;
  if (!Number.isNaN(startMs) && !Number.isNaN(todayMs)) {
    if (todayMs < startMs) {
      elapsedDays = 0;
    } else {
      const clampedMs = Math.min(todayMs, Number.isNaN(endMs) ? todayMs : endMs);
      elapsedDays = Math.floor((clampedMs - startMs) / 86_400_000) + 1;
    }
  }
  const expectedToDate = Math.min(scheduledTotal, Math.max(0, elapsedDays * safeFreq));

  const planLogs = logs.filter((l) => l.planId === plan.id && l.taken);
  const takenTotal = planLogs.length;
  const takenToDate = planLogs.filter((l) => l.doseDate <= todayIso).length;

  const denominator = expectedToDate > 0 ? expectedToDate : scheduledTotal;
  const rawPct = denominator > 0 ? Math.round((Math.min(takenToDate || takenTotal, denominator) / denominator) * 100) : 0;
  const adherencePct = Math.max(0, Math.min(100, rawPct));

  const todaySlots = dailyTimes.map((scheduledTime, slotIndex) => {
    const match = logs.find(
      (l) =>
        l.planId === plan.id &&
        l.doseDate === todayIso &&
        l.slotIndex === slotIndex
    );
    return {
      slotIndex,
      scheduledTime,
      taken: Boolean(match?.taken),
      administeredAtIso: match?.administeredAtIso || '',
      logId: match?.id,
    };
  });

  return {
    scheduledTotal,
    expectedToDate,
    takenTotal,
    takenToDate,
    adherencePct,
    endDateIso,
    todaySlots,
  };
}

export interface UnifiedTreatmentEvent {
  id: string;
  date: string;
  time?: string;
  category: TreatmentReminderCategory;
  title: string;
  subtitle: string;
  petId: string;
  petName: string;
  statusLabel: string;
  urgency: 'vencido' | 'hoy' | 'proximo' | 'programado' | 'completado';
  planId?: string;
}

export const REMINDER_CATEGORY_META: Record<
  TreatmentReminderCategory,
  { label: string; shortTag: string }
> = {
  vacuna: { label: 'Vacunas', shortTag: 'Vac' },
  medicamento: { label: 'Medicamentos', shortTag: 'Med' },
  control: { label: 'Controles', shortTag: 'Ctrl' },
  desparasitacion: { label: 'Desparasitación', shortTag: 'Desp' },
  cita: { label: 'Citas', shortTag: 'Cita' },
};

export interface SourceRecordForCalendar {
  id: string;
  petId: string;
  petName: string;
  category: string;
  title: string;
  date: string;
  nextDueDate?: string;
  clinic?: string;
  status?: string;
}

export function buildUnifiedTreatmentEvents(params: {
  records: SourceRecordForCalendar[];
  appointments: Appointment[];
  medicationPlans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  todayIso?: string;
}): UnifiedTreatmentEvent[] {
  const todayIso = params.todayIso || getTodayLocalIso();
  const events: UnifiedTreatmentEvent[] = [];

  const classifyUrgency = (
    dateIso: string,
    isCompleted = false
  ): UnifiedTreatmentEvent['urgency'] => {
    if (isCompleted) return 'completado';
    if (dateIso < todayIso) return 'vencido';
    if (dateIso === todayIso) return 'hoy';
    const diff =
      (Date.parse(`${dateIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / 86_400_000;
    if (diff <= 30) return 'proximo';
    return 'programado';
  };

  for (const rec of params.records) {
    const catLower = rec.category.toLowerCase();
    let mappedCat: TreatmentReminderCategory | null = null;
    if (catLower === 'vacuna') mappedCat = 'vacuna';
    else if (catLower === 'desparasitacion') mappedCat = 'desparasitacion';
    else if (catLower === 'control' || catLower === 'consulta') mappedCat = 'control';
    else if (catLower === 'medicamento' || catLower === 'tratamiento') mappedCat = 'medicamento';

    if (!mappedCat) continue;

    if (rec.nextDueDate && /^\d{4}-\d{2}-\d{2}$/.test(rec.nextDueDate)) {
      const done = rec.status === 'completado' && rec.nextDueDate < todayIso;
      events.push({
        id: `rec_due_${rec.id}`,
        date: rec.nextDueDate,
        category: mappedCat,
        title: `${rec.title}`,
        subtitle: rec.clinic ? `Próximo recordatorio · ${rec.clinic}` : 'Próximo recordatorio programado',
        petId: rec.petId,
        petName: rec.petName,
        statusLabel: rec.nextDueDate < todayIso ? 'Vencido / pendiente' : 'Programado',
        urgency: classifyUrgency(rec.nextDueDate, done),
      });
    } else if (rec.status === 'pendiente' && /^\d{4}-\d{2}-\d{2}$/.test(rec.date)) {
      events.push({
        id: `rec_pend_${rec.id}`,
        date: rec.date,
        category: mappedCat,
        title: rec.title,
        subtitle: rec.clinic ? `Pendiente · ${rec.clinic}` : 'Pendiente por confirmar',
        petId: rec.petId,
        petName: rec.petName,
        statusLabel: 'Pendiente',
        urgency: classifyUrgency(rec.date, false),
      });
    }
  }

  for (const appt of params.appointments) {
    if (appt.status === 'cancelada') continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(appt.requestedDate)) continue;
    const isCompleted = appt.status === 'completada';
    events.push({
      id: `appt_${appt.id}`,
      date: appt.requestedDate,
      time: appt.requestedTime,
      category: 'cita',
      title: `${appt.reason}`,
      subtitle: `${appt.clinicName} · ${appt.requestedTime}`,
      petId: appt.petId,
      petName: appt.petName,
      statusLabel:
        appt.status === 'confirmada'
          ? 'Cita confirmada'
          : appt.status === 'reprogramada'
          ? 'Cita reprogramada'
          : appt.status === 'completada'
          ? 'Atendida'
          : 'Por confirmar',
      urgency: classifyUrgency(appt.requestedDate, isCompleted),
    });
  }

  for (const plan of params.medicationPlans) {
    if (plan.status === 'pausado') continue;
    const safeDays = Math.min(60, Math.max(1, plan.durationDays || 1));
    const safeFreq = Math.max(1, Math.min(4, plan.timesPerDay || 1));
    for (let dayIdx = 0; dayIdx < safeDays; dayIdx += 1) {
      const dIso = addDaysIso(plan.startDate, dayIdx);
      const logsForDay = params.doseLogs.filter(
        (l) => l.planId === plan.id && l.doseDate === dIso && l.taken
      );
      const allTaken = logsForDay.length >= safeFreq;
      events.push({
        id: `med_${plan.id}_${dIso}`,
        date: dIso,
        time: plan.dailyTimes?.[0] || '08:00',
        category: 'medicamento',
        title: `${plan.medicationName} (${plan.dosage})`,
        subtitle: `${logsForDay.length}/${safeFreq} tomas registradas`,
        petId: plan.petId,
        petName: plan.petName,
        statusLabel: allTaken ? 'Dosis del día completas' : `${logsForDay.length}/${safeFreq} tomadas`,
        urgency: allTaken ? 'completado' : classifyUrgency(dIso, plan.status === 'completado'),
        planId: plan.id,
      });
    }
  }

  return events.sort((a, b) => `${a.date}${a.time || ''}`.localeCompare(`${b.date}${b.time || ''}`));
}

// ===========================================
// Guest Mode Seed & LocalStorage Persistence
// ===========================================

const KEY_LOCAL_CLINICS = 'petpass-guest-clinics-v1';
const KEY_LOCAL_SERVICES = 'petpass-guest-services-v1';
const KEY_LOCAL_APPTS = 'petpass-guest-appts-v1';
const KEY_LOCAL_MED_PLANS = 'petpass-guest-medplans-v1';
const KEY_LOCAL_DOSE_LOGS = 'petpass-guest-doselogs-v1';
const KEY_LOCAL_THREADS = 'petpass-guest-threads-v1';
const KEY_LOCAL_MESSAGES = 'petpass-guest-messages-v1';
const KEY_LOCAL_CHAT_ATTS = 'petpass-guest-chatatts-v1';
const KEY_LOCAL_PACKETS = 'petpass-guest-packets-v1';

export const GUEST_CLINICS_SEED: Clinic[] = [
  {
    id: 'clinic_bosque_verde',
    ownerId: 'guest_vet_bosque',
    name: 'Clínica Veterinaria Bosque Verde',
    specialty: 'Medicina preventiva, dermatología y vacunación',
    address: 'Calle 72 # 14-38, Chapinero',
    city: 'Bogotá',
    hours: 'Lun–Sáb 08:00 – 19:00',
    clinicContact: '601 555 0194 · recepcion@bosqueverde.vet',
    vetName: 'Dra. Camila Restrepo',
    avatarUrl: ASSETS.VET_AVATAR,
    isActive: true,
    lat: 4.655, lng: -74.06, // Coordenadas ilustrativas de la demo.
  } as Clinic,
  {
    id: 'clinic_huellas_norte',
    ownerId: 'guest_vet_huellas',
    name: 'Centro Veterinario Huellas del Norte',
    specialty: 'Peluquería medicada, laboratorio y medicina interna',
    address: 'Cra. 15 # 118-24, Usaquén',
    city: 'Bogotá',
    hours: 'Lun–Dom 08:00 – 20:00',
    clinicContact: '601 555 0288 · citas@huellasnorte.vet',
    vetName: 'Dr. Julián Méndez',
    avatarUrl: '',
    isActive: true,
    lat: 4.70, lng: -74.04,
  } as Clinic,
  {
    id: 'clinic_laureles_med',
    ownerId: 'guest_vet_laureles',
    name: 'Hospital Veterinario Laureles',
    specialty: 'Urgencias 24h, cirugía y diagnóstico por imágenes',
    address: 'Circular 4 # 70-19, Laureles',
    city: 'Medellín',
    hours: '24 horas',
    clinicContact: '604 555 0310 · atencion@hvlaureles.vet',
    vetName: 'Dra. Sofía Arango',
    avatarUrl: '',
    isActive: true,
    lat: 6.245, lng: -75.596,
  } as Clinic,
];

function safeReadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalClinics(): Clinic[] {
  return safeReadJson<Clinic[]>(KEY_LOCAL_CLINICS, GUEST_CLINICS_SEED);
}

export function saveLocalClinics(list: Clinic[]): void {
  safeWriteJson(KEY_LOCAL_CLINICS, list);
}

export function loadLocalServices(): ClinicService[] {
  return safeReadJson<ClinicService[]>(KEY_LOCAL_SERVICES, []);
}

export function saveLocalServices(list: ClinicService[]): void {
  safeWriteJson(KEY_LOCAL_SERVICES, list);
}

export function loadLocalAppointments(defaultPetId = 'luna', defaultPetName = 'Luna'): Appointment[] {
  const existing = safeReadJson<Appointment[] | null>(KEY_LOCAL_APPTS, null);
  if (existing) return existing;
  const in3Days = addDaysIso(getTodayLocalIso(), 3);
  const seed: Appointment[] = [
    {
      id: 'appt_demo_1',
      ownerId: 'guest',
      ownerName: 'Tutor Zoovio Pet',
      petId: defaultPetId,
      petName: defaultPetName,
      petSpecies: 'Perro',
      clinicId: 'clinic_bosque_verde',
      clinicName: 'Clínica Veterinaria Bosque Verde',
      clinicOwnerId: 'guest_vet_bosque',
      packetId: '',
      reason: 'Vacunación · Refuerzo anual y control preventivo',
      requestedDate: in3Days,
      requestedTime: '10:30',
      status: 'confirmada',
      clinicNotes: 'Traer carné de vacunas físico o digital.',
      ownerNotes: 'Confirmado para la mañana.',
    } as Appointment,
  ];
  safeWriteJson(KEY_LOCAL_APPTS, seed);
  return seed;
}

export function saveLocalAppointments(list: Appointment[]): void {
  safeWriteJson(KEY_LOCAL_APPTS, list);
}

export function loadLocalMedPlans(defaultPetId = 'luna', defaultPetName = 'Luna'): MedicationPlan[] {
  const existing = safeReadJson<MedicationPlan[] | null>(KEY_LOCAL_MED_PLANS, null);
  if (existing) return existing;
  const startDate = addDaysIso(getTodayLocalIso(), -2);
  const seed: MedicationPlan[] = [
    {
      id: 'plan_demo_apoquel',
      ownerId: 'guest',
      petId: defaultPetId,
      petName: defaultPetName,
      medicationName: 'Oclacitinib (Apoquel) 5.4 mg',
      dosage: '1 tableta',
      timesPerDay: 2,
      dailyTimes: ['08:00', '20:00'],
      startDate,
      durationDays: 10,
      instructions: 'Administrar con alimento para controlar prurito estacional.',
      prescribedBy: 'Dra. Camila Restrepo · Bosque Verde',
      status: 'activo',
    },
  ];
  safeWriteJson(KEY_LOCAL_MED_PLANS, seed);
  return seed;
}

export function saveLocalMedPlans(list: MedicationPlan[]): void {
  safeWriteJson(KEY_LOCAL_MED_PLANS, list);
}

export function loadLocalDoseLogs(defaultPetId = 'luna'): MedicationDoseLog[] {
  const existing = safeReadJson<MedicationDoseLog[] | null>(KEY_LOCAL_DOSE_LOGS, null);
  if (existing) return existing;
  const today = getTodayLocalIso();
  const dMinus2 = addDaysIso(today, -2);
  const dMinus1 = addDaysIso(today, -1);
  const seed: MedicationDoseLog[] = [
    {
      id: 'dose_demo_1',
      planId: 'plan_demo_apoquel',
      ownerId: 'guest',
      petId: defaultPetId,
      doseDate: dMinus2,
      slotIndex: 0,
      scheduledTime: '08:00',
      taken: true,
      administeredAtIso: `${dMinus2}T08:12:00`,
      notes: '',
    },
    {
      id: 'dose_demo_2',
      planId: 'plan_demo_apoquel',
      ownerId: 'guest',
      petId: defaultPetId,
      doseDate: dMinus2,
      slotIndex: 1,
      scheduledTime: '20:00',
      taken: true,
      administeredAtIso: `${dMinus2}T20:05:00`,
      notes: '',
    },
    {
      id: 'dose_demo_3',
      planId: 'plan_demo_apoquel',
      ownerId: 'guest',
      petId: defaultPetId,
      doseDate: dMinus1,
      slotIndex: 0,
      scheduledTime: '08:00',
      taken: true,
      administeredAtIso: `${dMinus1}T08:18:00`,
      notes: '',
    },
  ];
  safeWriteJson(KEY_LOCAL_DOSE_LOGS, seed);
  return seed;
}

export function saveLocalDoseLogs(list: MedicationDoseLog[]): void {
  safeWriteJson(KEY_LOCAL_DOSE_LOGS, list);
}

export function loadLocalThreads(defaultPetId = 'luna', defaultPetName = 'Luna'): ChatThread[] {
  const existing = safeReadJson<ChatThread[] | null>(KEY_LOCAL_THREADS, null);
  if (existing) return existing;
  const seed: ChatThread[] = [
    {
      id: 'thr_demo_1',
      ownerId: 'guest',
      ownerName: 'Tutor Zoovio Pet',
      petId: defaultPetId,
      petName: defaultPetName,
      clinicId: 'clinic_bosque_verde',
      clinicName: 'Clínica Veterinaria Bosque Verde',
      clinicOwnerId: 'guest_vet_bosque',
      lastMessage: 'Cita confirmada para refuerzo anual y control preventivo.',
      lastSenderRole: 'vet',
    } as ChatThread,
  ];
  safeWriteJson(KEY_LOCAL_THREADS, seed);
  return seed;
}

export function saveLocalThreads(list: ChatThread[]): void {
  safeWriteJson(KEY_LOCAL_THREADS, list);
}

export interface LocalChatMessage extends ChatMessage {
  createdAtIso?: string;
}

export function loadLocalMessages(): LocalChatMessage[] {
  const existing = safeReadJson<LocalChatMessage[] | null>(KEY_LOCAL_MESSAGES, null);
  if (existing) return existing;
  const seed: LocalChatMessage[] = [
    {
      id: 'msg_demo_1',
      threadId: 'thr_demo_1',
      ownerId: 'guest',
      clinicOwnerId: 'guest_vet_bosque',
      senderId: 'guest_vet_bosque',
      senderName: 'Dra. Camila Restrepo',
      senderRole: 'vet',
      messageType: 'aviso_cita',
      healthStatus: '',
      text: 'Aviso de cita: Confirmamos la cita de control preventivo a las 10:30. Por favor traer carné digital actualizado.',
      attachmentPacketId: '',
      attachmentTitle: '',
      createdAtIso: new Date().toISOString(),
    } as unknown as LocalChatMessage,
  ];
  safeWriteJson(KEY_LOCAL_MESSAGES, seed);
  return seed;
}

export function saveLocalMessages(list: LocalChatMessage[]): void {
  safeWriteJson(KEY_LOCAL_MESSAGES, list);
}

export function loadLocalChatAttachments(): ChatAttachment[] {
  return safeReadJson<ChatAttachment[]>(KEY_LOCAL_CHAT_ATTS, []);
}

export function saveLocalChatAttachments(list: ChatAttachment[]): void {
  safeWriteJson(KEY_LOCAL_CHAT_ATTS, list);
}

export function loadLocalPackets(): SharedPacket[] {
  return safeReadJson<SharedPacket[]>(KEY_LOCAL_PACKETS, []);
}

export function saveLocalPackets(list: SharedPacket[]): void {
  safeWriteJson(KEY_LOCAL_PACKETS, list);
}
