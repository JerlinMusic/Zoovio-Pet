import type {
  Appointment,
  ChatThread,
  Clinic,
  ConsultPrepChecklist,
  ConsultPrepDraft,
} from '../types/zoovioPet';

export type ConsultRecordOrigin =
  | 'Emitido por veterinaria'
  | 'Digitalizado con verificación del propietario'
  | 'Aportado por el propietario';

export interface ConsultPrepHistorySource {
  id: string;
  title: string;
  typeLabel: string;
  date: string;
  clinic?: string;
  notes?: string;
  followUp?: string;
  sample?: boolean;
}

export interface ConsultPrepHistoryItem {
  id: string;
  title: string;
  typeLabel: string;
  date: string;
  clinic: string;
  notes: string;
  originLabel: ConsultRecordOrigin;
}

export type AttendingClinicMatchSource =
  | 'cita_activa'
  | 'pasaporte'
  | 'chat_directo'
  | 'historial'
  | 'directorio'
  | 'ninguna';

export interface ResolvedAttendingClinic {
  clinic: Clinic | null;
  matchSource: AttendingClinicMatchSource;
  matchedByNameOnly: string;
}

export const CONSULT_CHECKLIST_ITEMS: Array<{
  key: keyof ConsultPrepChecklist;
  label: string;
}> = [
  { key: 'medsReviewed', label: 'Medicamentos y tratamientos revisados' },
  { key: 'vaccinesAndDocsReady', label: 'Vacunas, alergias y documentos disponibles' },
  { key: 'symptomsDocumented', label: 'Síntomas y evolución documentados' },
  { key: 'questionsPrepared', label: 'Preguntas para el profesional preparadas' },
];

export function createEmptyConsultPrepDraft(): ConsultPrepDraft {
  return {
    reason: '',
    symptoms: '',
    onsetDate: '',
    frequency: '',
    evolution: '',
    questions: '',
    checklist: {
      medsReviewed: false,
      vaccinesAndDocsReady: false,
      symptomsDocumented: false,
      questionsPrepared: false,
    },
  };
}

/** Only a verified directory identifier from the current appointment may be preselected. */
export function getPrepAppointmentSuggestion(
  appointment: Appointment | undefined, petId: string, clinics: readonly Clinic[]
): { reason: string; clinicId: string } {
  if (!appointment || appointment.petId !== petId || ['cancelada','completada'].includes(appointment.status)) {
    return {reason:'', clinicId:''};
  }
  return {
    reason: appointment.reason.trim().slice(0,500),
    clinicId: clinics.some(c => c.id === appointment.clinicId && c.isActive !== false) ? appointment.clinicId : '',
  };
}

export function hasConsultPrepInput(draft: ConsultPrepDraft): boolean {
  return Boolean(
    draft.reason.trim() ||
      draft.symptoms.trim() ||
      draft.onsetDate.trim() ||
      draft.frequency.trim() ||
      draft.evolution.trim() ||
      draft.questions.trim() ||
      Object.values(draft.checklist).some(Boolean)
  );
}

function normalizeClinicLookup(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function matchClinicByName(clinics: Clinic[], rawName?: string): Clinic | null {
  const needle = normalizeClinicLookup(rawName || '');
  if (!needle || needle.length < 3) return null;
  const exact = clinics.find((c) => normalizeClinicLookup(c.name) === needle);
  if (exact) return exact;
  return (
    clinics.find((c) => {
      const hay = normalizeClinicLookup(c.name);
      return hay.includes(needle) || needle.includes(hay);
    }) || null
  );
}

export function resolveAttendingClinicForPet(params: {
  petId: string;
  habitualClinicName?: string;
  clinics: Clinic[];
  appointments: Appointment[];
  chatThreads: ChatThread[];
  historyEntries: ConsultPrepHistorySource[];
}): ResolvedAttendingClinic {
  const activeClinics = params.clinics.filter((c) => c.isActive !== false);
  const pool = activeClinics.length > 0 ? activeClinics : params.clinics;
  if (pool.length === 0) {
    return {
      clinic: null,
      matchSource: 'ninguna',
      matchedByNameOnly: (params.habitualClinicName || '').trim(),
    };
  }

  // 1. Most recent non-cancelled appointment for this pet (prioritize upcoming/active)
  const petAppointments = params.appointments
    .filter((a) => a.petId === params.petId && a.status !== 'cancelada')
    .slice()
    .sort((a, b) => {
      const aActive = a.status === 'completada' ? 0 : 1;
      const bActive = b.status === 'completada' ? 0 : 1;
      if (aActive !== bActive) return bActive - aActive;
      return `${b.requestedDate}${b.requestedTime}`.localeCompare(
        `${a.requestedDate}${a.requestedTime}`
      );
    });

  for (const appt of petAppointments) {
    const matched =
      pool.find((c) => c.id === appt.clinicId) || matchClinicByName(pool, appt.clinicName);
    if (matched) {
      return { clinic: matched, matchSource: 'cita_activa', matchedByNameOnly: '' };
    }
  }

  // 2. Habitual clinic configured in pet passport
  const passportClinicName = (params.habitualClinicName || '').trim();
  if (passportClinicName) {
    const matchedPassportClinic = matchClinicByName(pool, passportClinicName);
    if (matchedPassportClinic) {
      return { clinic: matchedPassportClinic, matchSource: 'pasaporte', matchedByNameOnly: '' };
    }
  }

  // 3. Existing direct chat thread for this pet
  const petThread = params.chatThreads.find((t) => t.petId === params.petId && !t.archivedByOwner);
  if (petThread) {
    const matchedThreadClinic =
      pool.find((c) => c.id === petThread.clinicId) ||
      matchClinicByName(pool, petThread.clinicName);
    if (matchedThreadClinic) {
      return { clinic: matchedThreadClinic, matchSource: 'chat_directo', matchedByNameOnly: '' };
    }
  }

  // 4. Recent clinical record clinic name matched in directory
  const recentWithClinic = params.historyEntries
    .filter((entry) => !entry.sample && entry.notes !== '__sample__' && (entry.clinic || '').trim())
    .slice()
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  for (const entry of recentWithClinic) {
    const matchedRecordClinic = matchClinicByName(pool, entry.clinic);
    if (matchedRecordClinic) {
      return { clinic: matchedRecordClinic, matchSource: 'historial', matchedByNameOnly: '' };
    }
  }

  // 5. Fallback to first clinic in active directory while surfacing unlinked passport clinic name if any
  return {
    clinic: pool[0],
    matchSource: 'directorio',
    matchedByNameOnly: passportClinicName,
  };
}

export function resolveRecordOriginLabel(notes?: string): ConsultRecordOrigin {
  const raw = (notes || '').trim();
  if (raw.includes('[Emitido por veterinaria]')) {
    return 'Emitido por veterinaria';
  }
  if (raw.includes('[Digitalizado con OCR de PetBot')) {
    return 'Digitalizado con verificación del propietario';
  }
  return 'Aportado por el propietario';
}

export function cleanRecordNotesForPrep(notes?: string): string {
  if (!notes) return '';
  return notes
    .replace('__sample__', '')
    .replace(/__next_vaccine__:\d{4}-\d{2}-\d{2}/g, '')
    .replace('[Emitido por veterinaria]', '')
    .replace('[Digitalizado con OCR de PetBot y verificado por el usuario]', '')
    .replace('[Recordatorio creado con PetBot]', '')
    .replace(/\s*\[TipoVet:(clinica|consultorio)\]\s*/gi, ' ')
    .replace(/^\s*·\s*|\s*·\s*$/g, '')
    .trim();
}

/**
 * Selects up to 6 recent non-sample clinical events from real Zoovio Pet records/documents.
 * Does NOT mutate source entries.
 */
export function selectRecentConsultAntecedents(
  entries: ConsultPrepHistorySource[],
  limit = 6
): ConsultPrepHistoryItem[] {
  return entries
    .filter((entry) => !entry.sample && entry.notes !== '__sample__')
    .slice()
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .slice(0, limit)
    .map((entry) => ({
      id: entry.id,
      title: entry.title.trim(),
      typeLabel: entry.typeLabel,
      date: entry.date || 'Sin fecha',
      clinic: (entry.clinic || '').trim(),
      notes: cleanRecordNotesForPrep(entry.notes),
      originLabel: resolveRecordOriginLabel(entry.notes),
    }));
}

export function buildConsultationPrepSummaryNotes(
  draft: ConsultPrepDraft,
  antecedents: ConsultPrepHistoryItem[]
): string {
  const parts: string[] = [];
  if (draft.symptoms.trim()) {
    parts.push(`Síntomas: ${draft.symptoms.trim()}`);
  }
  const timelineMeta = [
    draft.onsetDate.trim() ? `Inicio aprox.: ${draft.onsetDate.trim()}` : '',
    draft.frequency.trim() ? `Frecuencia: ${draft.frequency.trim()}` : '',
  ].filter(Boolean);
  if (timelineMeta.length > 0) {
    parts.push(timelineMeta.join(' · '));
  }
  if (draft.evolution.trim()) {
    parts.push(`Evolución: ${draft.evolution.trim()}`);
  }
  if (draft.questions.trim()) {
    parts.push(`Preguntas para el veterinario: ${draft.questions.trim()}`);
  }
  const checked = CONSULT_CHECKLIST_ITEMS.filter((item) => draft.checklist[item.key]).map(
    (item) => item.label
  );
  if (checked.length > 0) {
    parts.push(`Preparación revisada: ${checked.join('; ')}`);
  }
  if (antecedents.length > 0) {
    const latest = antecedents[0];
    parts.push(`Último antecedente: [${latest.date}] ${latest.title}`);
  }
  return parts.join('\n').slice(0, 980);
}

export function buildConsultationPrepChatMessage(params: {
  petName: string;
  speciesLabel: string;
  draft: ConsultPrepDraft;
}): string {
  const lines: string[] = [
    `Preparación de consulta enviada para ${params.petName} (${params.speciesLabel}):`,
  ];
  if (params.draft.reason.trim()) {
    lines.push(`• Motivo: ${params.draft.reason.trim()}`);
  }
  if (params.draft.symptoms.trim()) {
    lines.push(`• Síntomas y observaciones: ${params.draft.symptoms.trim()}`);
  }
  if (params.draft.onsetDate.trim() || params.draft.frequency.trim()) {
    lines.push(
      `• Inicio / frecuencia: ${params.draft.onsetDate.trim() || 'Sin fecha'} · ${
        params.draft.frequency.trim() || 'Sin frecuencia'
      }`
    );
  }
  if (params.draft.evolution.trim()) {
    lines.push(`• Evolución: ${params.draft.evolution.trim()}`);
  }
  if (params.draft.questions.trim()) {
    lines.push(`• Preguntas para consulta: ${params.draft.questions.trim()}`);
  }
  return lines.join('\n').slice(0, 1450);
}

export function buildConsultationPrepText(params: {
  petName: string;
  speciesLabel: string;
  preparedAtIso?: string;
  draft: ConsultPrepDraft;
  antecedents: ConsultPrepHistoryItem[];
}): string {
  const preparedDate = params.preparedAtIso
    ? params.preparedAtIso.slice(0, 16).replace('T', ' ')
    : new Date().toISOString().slice(0, 16).replace('T', ' ');

  const lines: string[] = [
    '====================================================================',
    'ZOOVIO PET — PREPARACIÓN PARA CONSULTA VETERINARIA',
    '====================================================================',
    `Mascota: ${params.petName} (${params.speciesLabel})`,
    `Fecha de preparación: ${preparedDate}`,
    '',
    '1. MOTIVO DE CONSULTA',
    '--------------------------------------------------------------------',
    params.draft.reason.trim() || 'No especificado por el propietario.',
    '',
    '2. SÍNTOMAS Y OBSERVACIONES',
    '--------------------------------------------------------------------',
    `Descripción: ${params.draft.symptoms.trim() || 'Sin observaciones registradas.'}`,
    `Fecha aproximada de inicio: ${params.draft.onsetDate.trim() || 'No especificada'}`,
    `Frecuencia: ${params.draft.frequency.trim() || 'No especificada'}`,
    `Evolución / cambios observados: ${params.draft.evolution.trim() || 'No especificada'}`,
    '',
    '3. PREGUNTAS PARA EL VETERINARIO',
    '--------------------------------------------------------------------',
    params.draft.questions.trim() || 'Sin preguntas registradas.',
    '',
    '4. LISTA DE PREPARACIÓN PREVIA',
    '--------------------------------------------------------------------',
    ...CONSULT_CHECKLIST_ITEMS.map(
      (item) => `[${params.draft.checklist[item.key] ? 'x' : ' '}] ${item.label}`
    ),
    '',
    `5. ANTECEDENTES CLÍNICOS RECIENTES EN ZOOVIO PET (máx. ${Math.max(params.antecedents.length, 6)})`,
    '--------------------------------------------------------------------',
  ];

  if (params.antecedents.length === 0) {
    lines.push('No hay eventos clínicos reales registrados para esta mascota.');
  } else {
    params.antecedents.forEach((item, index) => {
      lines.push(
        `${index + 1}. [${item.date}] ${item.typeLabel}: ${item.title}`
      );
      lines.push(`   Estado de verificación / origen: ${item.originLabel}`);
      if (item.clinic) {
        lines.push(`   Veterinaria o fuente: ${item.clinic}`);
      }
      if (item.notes) {
        lines.push(`   Descripción / notas: ${item.notes}`);
      }
    });
  }

  lines.push(
    '',
    '====================================================================',
    'AVISO IMPORTANTE',
    '--------------------------------------------------------------------',
    'Este documento fue preparado únicamente por el propietario como guía',
    'personal para la consulta veterinaria. No constituye un registro clínico',
    'certificado, no emite diagnósticos ni tratamientos y no reemplaza la',
    'valoración presencial de un médico veterinario habilitado.',
    'Los registros marcados como "Aportado por el propietario" o',
    '"Digitalizado con verificación del propietario" provienen de carga directa',
    'del tutor y requieren validación clínica profesional.',
    '====================================================================',
    ''
  );

  return lines.join('\n');
}

export function buildConsultationPrepFilename(petName: string): string {
  const safeSlug =
    petName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/gi, '-')
      .replace(/^-|-$/g, '') || 'mascota';
  const day = new Date().toISOString().slice(0, 10);
  return `Zoovio-Pet-Preparacion-Consulta-${safeSlug}-${day}.txt`;
}

export function downloadConsultationPrepTxt(contents: string, petName: string): string {
  const filename = buildConsultationPrepFilename(petName);
  const blob = new Blob(['\uFEFF', contents], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
  return filename;
}
