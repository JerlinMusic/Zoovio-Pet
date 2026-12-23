import type {
  Appointment,
  CanonicalVerificationStatus,
  ClinicalSourceType,
  DocumentType,
  MedicalRecord,
  PetDocument,
  RecordCategory,
  VerificationStatus,
} from '../types/zoovioPet';
import {
  resolveVetFacilityType,
  stripVetFacilityTypeTag,
  type VetFacilityType,
} from './vetFacilityType';

export type TimelineCategory =
  | 'registro_inicial'
  | 'vacuna'
  | 'desparasitacion'
  | 'consulta'
  | 'diagnostico'
  | 'alergia'
  | 'examen'
  | 'resultado'
  | 'medicamento'
  | 'tratamiento'
  | 'cirugia'
  | 'hospitalizacion'
  | 'peso'
  | 'control'
  | 'procedimiento'
  | 'documento'
  | 'cita';

export interface TimelineEvent {
  id: string;
  sourceType: 'pet' | 'record' | 'document' | 'appointment' | 'weight';
  clinicalSourceType?: ClinicalSourceType;
  sourceId: string;
  date: string;
  year: string;
  yearMonth: string;
  category: TimelineCategory;
  categoryLabel: string;
  title: string;
  description: string;
  clinicName: string;
  professionalName: string;
  creatorUid?: string;
  clinicOwnerId?: string;
  relatedDocuments: string[];
  verificationStatus: CanonicalVerificationStatus;
  verificationLabel: string;
  addendaCount?: number;
  weightKg?: number;
  followUpDate?: string;
  fileName?: string;
  fileDataUrl?: string;
  sample?: boolean;
  facilityType?: VetFacilityType | 'sin_especificar';
  rawRecord?: MedicalRecord;
}

export const TIMELINE_CATEGORY_META: Record<
  TimelineCategory,
  { label: string }
> = {
  registro_inicial: { label: 'Registro inicial' },
  vacuna: { label: 'Vacunación' },
  desparasitacion: { label: 'Desparasitación' },
  consulta: { label: 'Consulta' },
  diagnostico: { label: 'Diagnóstico / Enfermedad' },
  alergia: { label: 'Alergia' },
  examen: { label: 'Examen' },
  resultado: { label: 'Resultado' },
  medicamento: { label: 'Medicamento' },
  tratamiento: { label: 'Tratamiento' },
  cirugia: { label: 'Cirugía' },
  hospitalizacion: { label: 'Hospitalización' },
  peso: { label: 'Cambio de peso' },
  control: { label: 'Control' },
  procedimiento: { label: 'Procedimiento' },
  documento: { label: 'Documento importante' },
  cita: { label: 'Cita agendada' },
};

export const VERIFICATION_LABEL: Record<VerificationStatus, string> = {
  registro_clinico_verificado: 'Registro clínico verificado',
  aportado_propietario: 'Aportado por propietario',
  documento_importado: 'Documento importado',
  ocr_pendiente_revision: 'OCR pendiente de revisión profesional',
  pendiente_confirmacion: 'Pendiente de confirmación clínica',
  corregido_adenda: 'Corregido mediante adenda clínica',
  ejemplo_prueba: 'Registro de ejemplo / demostración',
  // Legacy keys
  emitido_profesional: 'Registro clínico verificado',
  importado_documento: 'Documento importado',
  pendiente_validacion: 'Pendiente de confirmación clínica',
};

export const RECORD_CATEGORY_OPTIONS: Array<{ value: RecordCategory; label: string }> = [
  { value: 'consulta', label: 'Consulta' },
  { value: 'vacuna', label: 'Vacunación' },
  { value: 'desparasitacion', label: 'Desparasitación' },
  { value: 'diagnostico', label: 'Diagnóstico / Enfermedad' },
  { value: 'examen', label: 'Examen' },
  { value: 'resultado', label: 'Resultado' },
  { value: 'medicamento', label: 'Medicamento' },
  { value: 'tratamiento', label: 'Tratamiento' },
  { value: 'cirugia', label: 'Cirugía' },
  { value: 'hospitalizacion', label: 'Hospitalización' },
  { value: 'control', label: 'Control' },
  { value: 'procedimiento', label: 'Procedimiento' },
  { value: 'alergia', label: 'Alergia' },
];

export function splitClinicAndProfessional(raw: string): {
  clinicName: string;
  professionalName: string;
} {
  const clean = (raw || '').trim();
  if (!clean) return { clinicName: '', professionalName: '' };
  if (clean.includes('·')) {
    const [first, ...rest] = clean.split('·').map((s) => s.trim());
    const second = rest.join(' · ').trim();
    if (/^(dr\.|dra\.|mv\.|mvz\.)/i.test(first)) {
      return { clinicName: second, professionalName: first };
    }
    return { clinicName: first, professionalName: second };
  }
  if (/^(dr\.|dra\.|mv\.|mvz\.)/i.test(clean)) {
    return { clinicName: '', professionalName: clean };
  }
  return { clinicName: clean, professionalName: '' };
}

function mapDocTypeToTimelineCategory(docType: DocumentType): TimelineCategory {
  if (docType === 'carne_vacunas') return 'vacuna';
  if (docType === 'laboratorio') return 'resultado';
  if (docType === 'formula') return 'medicamento';
  if (docType === 'resumen_atencion') return 'consulta';
  return 'documento';
}

function mapRecordCategoryToTimelineCategory(cat: RecordCategory): TimelineCategory {
  return cat;
}

function extractYear(dateStr: string): string {
  const m = /^(\d{4})/.exec((dateStr || '').trim());
  return m ? m[1] : 'Sin año';
}

function extractYearMonth(dateStr: string): string {
  const m = /^(\d{4}-\d{2})/.exec((dateStr || '').trim());
  return m ? m[1] : extractYear(dateStr);
}

function resolveCanonicalVerification(input: {
  explicit?: VerificationStatus;
  notes?: string;
  statusLabel?: string;
  fileName?: string;
  sample?: boolean;
  addendaCount?: number;
}): CanonicalVerificationStatus {
  if (input.sample || input.notes === '__sample__') return 'ejemplo_prueba';
  if (typeof input.addendaCount === 'number' && input.addendaCount > 0) return 'corregido_adenda';

  const exp = input.explicit;
  if (exp === 'registro_clinico_verificado' || exp === 'emitido_profesional') {
    return 'registro_clinico_verificado';
  }
  if (exp === 'corregido_adenda') return 'corregido_adenda';
  if (exp === 'ocr_pendiente_revision') return 'ocr_pendiente_revision';
  if (exp === 'pendiente_confirmacion' || exp === 'pendiente_validacion') return 'pendiente_confirmacion';
  if (exp === 'documento_importado' || exp === 'importado_documento') return 'documento_importado';
  if (exp === 'aportado_propietario') return 'aportado_propietario';
  if (exp === 'ejemplo_prueba') return 'ejemplo_prueba';

  if (input.notes?.includes('[Digitalizado con OCR de PetBot')) {
    return 'ocr_pendiente_revision';
  }
  if (
    input.notes?.includes('[Emitido por veterinaria]') ||
    (input.statusLabel || '').toLowerCase().includes('veterinaria')
  ) {
    return 'registro_clinico_verificado';
  }
  if (input.fileName) return 'documento_importado';
  return 'aportado_propietario';
}

export interface TimelineSourceEntry {
  id: string;
  source: 'local' | 'document' | 'record';
  title: string;
  typeLabel: string;
  date: string;
  clinic: string;
  statusLabel: string;
  weightKg?: number;
  notes?: string;
  followUp?: string;
  sample?: boolean;
  fileName?: string;
  fileDataUrl?: string;
  rawRecord?: MedicalRecord;
  rawDoc?: PetDocument;
}

export function buildPetTimelineEvents(params: {
  petId: string;
  petName: string;
  speciesLabel: string;
  petBirthDate?: string;
  petCreatedDate?: string;
  initialWeightKg?: number;
  entries: TimelineSourceEntry[];
  appointments?: Appointment[];
  addendaCountByRecordId?: Record<string, number>;
  sortOrder?: 'desc' | 'asc';
}): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // 1. Initial registration event
  const regDate =
    params.petCreatedDate ||
    (params.petBirthDate && /^\d{4}-\d{2}/.test(params.petBirthDate)
      ? params.petBirthDate.length === 7
        ? `${params.petBirthDate}-01`
        : params.petBirthDate
      : new Date().toISOString().slice(0, 10));

  events.push({
    id: `tl_reg_${params.petId}`,
    sourceType: 'pet',
    clinicalSourceType: 'owner_entry',
    sourceId: params.petId,
    date: regDate,
    year: extractYear(regDate),
    yearMonth: extractYearMonth(regDate),
    category: 'registro_inicial',
    categoryLabel: TIMELINE_CATEGORY_META.registro_inicial.label,
    title: `Registro inicial de ${params.petName}`,
    description: `Perfil creado en Zoovio Pet (${params.speciesLabel})${
      params.initialWeightKg ? ` · Peso base: ${params.initialWeightKg} kg` : ''
    }.`,
    clinicName: '',
    professionalName: '',
    relatedDocuments: [],
    verificationStatus: 'aportado_propietario',
    verificationLabel: VERIFICATION_LABEL.aportado_propietario,
    weightKg: params.initialWeightKg,
  });

  // 2. Unified entries (records & documents) derived without duplicating DB records
  for (const entry of params.entries) {
    const { clinicName, professionalName } = splitClinicAndProfessional(entry.clinic);
    let category: TimelineCategory = 'documento';

    if (entry.rawRecord) {
      category = mapRecordCategoryToTimelineCategory(entry.rawRecord.category);
    } else if (entry.rawDoc) {
      category = mapDocTypeToTimelineCategory(entry.rawDoc.docType);
    } else if (entry.typeLabel === 'Consulta') {
      category = 'consulta';
    } else if (entry.typeLabel === 'Vacuna') {
      category = 'vacuna';
    } else if (entry.typeLabel === 'Examen') {
      category = 'examen';
    } else if (entry.typeLabel === 'Fórmula') {
      category = 'medicamento';
    } else if (entry.typeLabel === 'Historia clínica') {
      category = 'consulta';
    }

    const addendaCount =
      params.addendaCountByRecordId?.[entry.id] ?? entry.rawRecord?.addendaCount ?? 0;

    const verificationStatus = resolveCanonicalVerification({
      explicit: entry.rawRecord?.verificationStatus || entry.rawDoc?.verificationStatus,
      notes: entry.notes,
      statusLabel: entry.statusLabel,
      fileName: entry.fileName,
      sample: entry.sample,
      addendaCount,
    });

    const cleanNotesText = stripVetFacilityTypeTag(
      entry.notes
        ?.replace('[Emitido por veterinaria]', '')
        .replace('[Digitalizado con OCR de PetBot y verificado por el usuario]', '')
        .trim() || ''
    );
    const descParts = [
      cleanNotesText,
      entry.followUp
        ? `${category === 'vacuna' ? 'Próxima vacuna' : 'Próximo control'}: ${entry.followUp}`
        : '',
      entry.weightKg ? `Peso registrado: ${entry.weightKg} kg` : '',
    ].filter(Boolean);

    const facilityType = resolveVetFacilityType({
      clinicName: entry.clinic,
      notes: entry.notes,
    });

    const relatedDocNames = [
      ...(entry.fileName ? [entry.fileName] : []),
      ...(entry.rawRecord?.documentRefs || []),
    ];

    events.push({
      id: `tl_${entry.source}_${entry.id}`,
      sourceType: entry.source === 'document' ? 'document' : 'record',
      clinicalSourceType:
        entry.rawRecord?.sourceType ||
        entry.rawDoc?.sourceType ||
        (verificationStatus === 'registro_clinico_verificado'
          ? 'clinic_emr'
          : verificationStatus === 'ocr_pendiente_revision'
          ? 'petbot_ocr'
          : entry.fileName
          ? 'document_upload'
          : 'owner_entry'),
      sourceId: entry.id,
      date: entry.date,
      year: extractYear(entry.date),
      yearMonth: extractYearMonth(entry.date),
      category,
      categoryLabel: TIMELINE_CATEGORY_META[category].label,
      title: entry.title,
      description: descParts.join(' · ') || entry.statusLabel,
      clinicName,
      professionalName,
      creatorUid: entry.rawRecord?.creatorUid || entry.rawDoc?.creatorUid,
      clinicOwnerId: entry.rawRecord?.clinicOwnerId || entry.rawDoc?.clinicOwnerId,
      relatedDocuments: Array.from(new Set(relatedDocNames)),
      verificationStatus,
      verificationLabel: VERIFICATION_LABEL[verificationStatus],
      addendaCount,
      weightKg: entry.weightKg,
      followUpDate: entry.followUp,
      fileName: entry.fileName,
      fileDataUrl: entry.fileDataUrl,
      sample: entry.sample,
      facilityType,
      rawRecord: entry.rawRecord,
    });

    if (typeof entry.weightKg === 'number' && entry.weightKg > 0 && category !== 'peso') {
      events.push({
        id: `tl_wt_${entry.id}`,
        sourceType: 'weight',
        clinicalSourceType: entry.rawRecord?.sourceType || 'owner_entry',
        sourceId: entry.id,
        date: entry.date,
        year: extractYear(entry.date),
        yearMonth: extractYearMonth(entry.date),
        category: 'peso',
        categoryLabel: TIMELINE_CATEGORY_META.peso.label,
        title: `Control de peso: ${entry.weightKg} kg`,
        description: `Medición registrada durante "${entry.title}".`,
        clinicName,
        professionalName,
        relatedDocuments: [],
        verificationStatus,
        verificationLabel: VERIFICATION_LABEL[verificationStatus],
        weightKg: entry.weightKg,
        facilityType,
      });
    }
  }

  // 3. Appointments linked to this pet (cloud mode / vet-logged appointments)
  if (params.appointments) {
    for (const appt of params.appointments) {
      if (appt.petId !== params.petId) continue;
      const isVetManaged = appt.status === 'confirmada' || appt.status === 'completada';
      const verificationStatus: CanonicalVerificationStatus = isVetManaged
        ? 'registro_clinico_verificado'
        : 'aportado_propietario';

      events.push({
        id: `tl_appt_${appt.id}`,
        sourceType: 'appointment',
        clinicalSourceType: isVetManaged ? 'clinic_emr' : 'owner_entry',
        sourceId: appt.id,
        date: appt.requestedDate,
        year: extractYear(appt.requestedDate),
        yearMonth: extractYearMonth(appt.requestedDate),
        category: 'cita',
        categoryLabel: TIMELINE_CATEGORY_META.cita.label,
        title: `Cita: ${appt.reason}`,
        description: [
          `Estado: ${appt.status}`,
          appt.requestedTime ? `Hora: ${appt.requestedTime}` : '',
          appt.clinicNotes ? `Nota clínica: ${appt.clinicNotes}` : appt.ownerNotes,
        ]
          .filter(Boolean)
          .join(' · '),
        clinicName: appt.clinicName,
        professionalName: '',
        relatedDocuments: [],
        verificationStatus,
        verificationLabel: VERIFICATION_LABEL[verificationStatus],
        facilityType: resolveVetFacilityType({ clinicName: appt.clinicName }),
      });
    }
  }

  const order = params.sortOrder || 'desc';
  return events.sort((a, b) =>
    order === 'asc' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)
  );
}
