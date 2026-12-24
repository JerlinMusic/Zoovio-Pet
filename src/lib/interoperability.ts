import type {
  HealthAccessCategory,
  HealthAccessGrant,
  InteroperabilityBundleV1,
  MedicalRecord,
  MedicationPlan,
  PetDocument,
  PetPassport,
  PetSpecies,
} from '../types/zoovioPet';
import { splitClinicAndProfessional } from './timeline';
import {
  buildLongitudinalHealthProfile,
  DEFAULT_SHARED_CATEGORIES,
  inferSourceType,
  isHealthGrantActive,
  normalizeVerificationStatus,
} from './zoovioHealth';

export const ZOOVIO_HEALTH_SCHEMA_VERSION = 'zoovio.health/1.0' as const;

export const INTEROPERABILITY_TECHNICAL_DOC = {
  schemaVersion: ZOOVIO_HEALTH_SCHEMA_VERSION,
  purpose:
    'Formato interno versionado de interoperabilidad y portabilidad clínica entre módulos de Zoovio PET (Pet, Vet, Health, Connect).',
  disclaimer:
    'Esquema propio de Zoovio Health. No declara certificación ni homologación externa HL7 FHIR oficial; facilita intercambio estructurado controlado con fechas ISO-8601 y unidades métricas normalizadas.',
  dateFormat: 'YYYY-MM-DD / ISO-8601 UTC',
  units: {
    weight: 'kg',
    duration: 'days',
    frequency: 'doses_per_day',
  },
  supportedExports: ['JSON (zoovio.health/1.0)', 'CSV (UTF-8 RFC-4180)', 'PDF clínico'],
} as const;

function mapRecordCategoryToAccessCategory(category: MedicalRecord['category']): HealthAccessCategory {
  if (category === 'vacuna' || category === 'desparasitacion') return 'vacunas';
  if (category === 'alergia' || category === 'diagnostico') return 'alergias_antecedentes';
  if (category === 'medicamento' || category === 'tratamiento') return 'tratamientos_medicamentos';
  if (category === 'examen' || category === 'resultado') return 'examenes_laboratorio';
  if (category === 'cirugia' || category === 'procedimiento' || category === 'hospitalizacion') {
    return 'procedimientos_hospitalizaciones';
  }
  return 'consultas';
}

function mapDocTypeToAccessCategory(docType: PetDocument['docType']): HealthAccessCategory {
  if (docType === 'carne_vacunas') return 'vacunas';
  if (docType === 'formula') return 'tratamientos_medicamentos';
  if (docType === 'laboratorio') return 'examenes_laboratorio';
  if (docType === 'resumen_atencion') return 'consultas';
  return 'documentos';
}

function toIsoDate(raw: string): string {
  const clean = (raw || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(clean)) return clean;
  if (/^\d{4}-\d{2}$/.test(clean)) return `${clean}-01`;
  return '';
}

export function resolveExportCategoriesForScope(params: {
  requestedCategories?: HealthAccessCategory[];
  activeGrant?: HealthAccessGrant | null;
  now?: Date;
}): {
  allowed: boolean;
  categories: HealthAccessCategory[];
  reason?: string;
} {
  const now = params.now || new Date();
  if (params.activeGrant) {
    if (!isHealthGrantActive(params.activeGrant, now)) {
      return {
        allowed: false,
        categories: [],
        reason: 'La autorización de acceso seleccionada fue revocada o expiró.',
      };
    }
    const grantCats = new Set(params.activeGrant.allowedCategories);
    const requested = params.requestedCategories?.length
      ? params.requestedCategories.filter((c) => grantCats.has(c))
      : Array.from(grantCats);
    return {
      allowed: requested.length > 0,
      categories: requested,
      ...(requested.length === 0 ? { reason: 'Ninguna categoría solicitada está autorizada.' } : {}),
    };
  }

  return {
    allowed: true,
    categories:
      params.requestedCategories && params.requestedCategories.length > 0
        ? params.requestedCategories
        : [...DEFAULT_SHARED_CATEGORIES],
  };
}

export function buildInteroperabilityBundleV1(params: {
  pet: {
    id: string;
    ownerId?: string;
    name: string;
    species: PetSpecies;
    breed?: string;
    sex?: string;
    birthDate?: string;
    weightKg?: number;
    microchip?: string;
    neutered?: boolean;
    notes?: string;
    historicalIds?: string[];
    externalIds?: Array<{ systemName: string; code: string; issuedByClinicId?: string; verifiedAtIso?: string }>;
  };
  passport?: Partial<PetPassport> | null;
  records: MedicalRecord[];
  documents: PetDocument[];
  medicationPlans: MedicationPlan[];
  requestedCategories?: HealthAccessCategory[];
  activeGrant?: HealthAccessGrant | null;
  now?: Date;
}): InteroperabilityBundleV1 {
  const now = params.now || new Date();
  const scope = resolveExportCategoriesForScope({
    requestedCategories: params.requestedCategories,
    activeGrant: params.activeGrant,
    now,
  });
  if (!scope.allowed) {
    throw new Error(scope.reason || 'Sin permisos vigentes para exportar el expediente.');
  }

  const allowedSet = new Set(scope.categories);
  const profile = buildLongitudinalHealthProfile({
    pet: params.pet,
    passport: params.passport,
    records: params.records,
    documents: params.documents,
    medicationPlans: params.medicationPlans,
    doseLogs: [],
    now,
  });

  const scopedEvents = params.records
    .filter((rec) => rec.notes !== '__sample__')
    .filter((rec) => allowedSet.has(mapRecordCategoryToAccessCategory(rec.category)))
    .map((rec) => {
      const verificationStatus = normalizeVerificationStatus({
        explicitStatus: rec.verificationStatus,
        notes: rec.notes,
        addendaCount: rec.addendaCount,
      });
      const sourceType = inferSourceType({
        explicitSourceType: rec.sourceType,
        notes: rec.notes,
        verificationStatus,
      });
      const split = splitClinicAndProfessional(rec.clinicOrVet || '');
      return {
        recordId: rec.id,
        category: rec.category,
        title: rec.title,
        eventDateIso: toIsoDate(rec.date),
        clinicName: split.clinicName,
        professionalName: split.professionalName,
        verificationStatus,
        sourceType,
        status: rec.status,
        doseOrMeasurement: rec.severityOrDose || '',
        nextDueDateIso: toIsoDate(rec.nextDueDate || ''),
        notes: (rec.notes || '').replace('[Emitido por veterinaria]', '').trim(),
        documentRefs: rec.documentRefs || [],
      };
    })
    .sort((a, b) => b.eventDateIso.localeCompare(a.eventDateIso));

  const scopedMedications = allowedSet.has('tratamientos_medicamentos')
    ? params.medicationPlans
        .filter((p) => p.petId === params.pet.id)
        .map((p) => ({
          planId: p.id,
          name: p.medicationName,
          activeIngredient: p.medicationMeta?.activeIngredient || '',
          presentation: p.medicationMeta?.presentation || '',
          concentration: p.medicationMeta?.concentration || '',
          dosage: p.dosage,
          frequencyPerDay: p.timesPerDay,
          route: p.medicationMeta?.route || '',
          startDateIso: toIsoDate(p.startDate),
          durationDays: p.durationDays,
          prescribedBy: p.prescribedBy,
          status: p.status,
        }))
    : [];

  const scopedDocuments = params.documents
    .filter((d) => d.notes !== '__sample__')
    .filter(
      (d) =>
        allowedSet.has('documentos') || allowedSet.has(mapDocTypeToAccessCategory(d.docType))
    )
    .map((d) => ({
      documentId: d.id,
      title: d.title,
      docType: d.docType,
      dateIso: toIsoDate(d.date),
      clinicSource: d.clinicSource,
      availability: d.availability,
      verificationStatus: normalizeVerificationStatus({
        explicitStatus: d.verificationStatus,
        notes: d.notes,
        fileName: d.fileName,
      }),
      fileName: d.fileName,
      mimeType: d.mimeType,
    }))
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  return {
    schemaVersion: ZOOVIO_HEALTH_SCHEMA_VERSION,
    bundleId: `zvh_${params.pet.id}_${now.getTime()}`,
    generatedAtIso: now.toISOString(),
    scopeSummary: {
      includedCategories: scope.categories,
      ...(params.activeGrant
        ? {
            grantedToClinicName: params.activeGrant.granteeClinicName,
            accessScope: params.activeGrant.scope,
            expiresAtIso: params.activeGrant.expiresAtIso,
          }
        : { accessScope: 'owner_full' as const }),
    },
    patient: {
      zoovioId: profile.universalIdentity.zoovioId,
      passportCode: profile.universalIdentity.passportCode,
      microchip: profile.universalIdentity.microchip,
      historicalIds: profile.universalIdentity.historicalIds,
      externalIds: profile.universalIdentity.externalIds,
      name: params.pet.name,
      species: params.pet.species,
      breed: params.pet.breed || '',
      sex: params.pet.sex || '',
      birthDate: toIsoDate(params.pet.birthDate || ''),
      neutered: Boolean(params.pet.neutered),
      latestWeightKg: allowedSet.has('peso_biometria') || allowedSet.has('resumen_sanitario')
        ? profile.sanitarySummary.latestWeightKg
        : null,
      weightUnit: 'kg',
    },
    ...(allowedSet.has('resumen_sanitario')
      ? {
          sanitarySummary: {
            allergiesStatus: profile.sanitarySummary.allergiesStatus,
            allergiesCount: profile.allergiesState.items.length,
            activeConditionsCount: profile.sanitarySummary.activeConditionsCount,
            activeTreatmentsCount: profile.sanitarySummary.activeTreatmentsCount,
            vaccinesCount: profile.sanitarySummary.vaccinesCount,
            upcomingAlertsCount: profile.sanitarySummary.upcomingVaccineAlertsCount,
          },
        }
      : {}),
    events: scopedEvents,
    medications: scopedMedications,
    documents: scopedDocuments,
    integrityNotice: INTEROPERABILITY_TECHNICAL_DOC.disclaimer,
  };
}

export function validateInteroperabilityBundleV1(bundle: unknown): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  const fail = (path: string) => { if (errors.length < 40) errors.push(`Campo inválido: ${path}.`); };
  const isObject = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === 'object' && !Array.isArray(v);
  const str = (v: unknown) => typeof v === 'string' && v.length <= 100_000;
  const nonempty = (v: unknown) => str(v) && (v as string).trim().length > 0;
  const number = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
  const date = (v: unknown) => str(v) && (v === '' || (/^\d{4}-\d{2}-\d{2}$/.test(v as string) && !Number.isNaN(Date.parse(v as string))));
  const iso = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) && !Number.isNaN(Date.parse(v));
  const strings = (v: unknown) => Array.isArray(v) && v.length <= 1000 && v.every(str);
  type Check = (v: unknown) => boolean;
  const fields = (v: unknown, path: string, required: Record<string, Check>, optional: Record<string, Check> = {}) => {
    if (!isObject(v)) { fail(path); return; }
    for (const [key, check] of Object.entries(required)) if (!check(v[key])) fail(`${path}.${key}`);
    for (const [key, check] of Object.entries(optional)) if (key in v && !check(v[key])) fail(`${path}.${key}`);
  };
  const textFields = (...keys: string[]) => Object.fromEntries(keys.map(key => [key, str]));
  const list = (v: unknown, path: string, check: (entry: unknown, path: string) => void) => {
    if (!Array.isArray(v) || v.length > 10_000) { fail(path); return; }
    for (let i = 0; i < v.length && errors.length < 40; i++) check(v[i], `${path}[${i}]`);
  };
  if (!isObject(bundle)) return { valid: false, errors: ['El paquete JSON no es un objeto válido.'] };
  fields(bundle, 'bundle', { schemaVersion: v => v === ZOOVIO_HEALTH_SCHEMA_VERSION, bundleId: nonempty, generatedAtIso: iso, integrityNotice: str });
  fields(bundle.scopeSummary, 'scopeSummary', { includedCategories: strings }, { grantedToClinicName: str, accessScope: str, expiresAtIso: str });
  fields(bundle.patient, 'patient', {
    ...textFields('passportCode', 'microchip', 'species', 'breed', 'sex'),
    zoovioId: nonempty, name: nonempty, historicalIds: strings, externalIds: Array.isArray,
    birthDate: date, neutered: v => typeof v === 'boolean',
    latestWeightKg: v => v === null || number(v), weightUnit: v => v === 'kg',
  });
  if (isObject(bundle.patient)) list(bundle.patient.externalIds, 'patient.externalIds', (v, p) =>
    fields(v, p, { systemName: nonempty, code: nonempty }, { issuedByClinicId: str, verifiedAtIso: str }));
  if ('sanitarySummary' in bundle) fields(bundle.sanitarySummary, 'sanitarySummary', {
    allergiesStatus: str, allergiesCount: number, activeConditionsCount: number,
    activeTreatmentsCount: number, vaccinesCount: number, upcomingAlertsCount: number,
  });
  list(bundle.events, 'events', (v, p) => fields(v, p, {
    ...textFields('category', 'clinicName', 'professionalName', 'verificationStatus', 'sourceType', 'status', 'doseOrMeasurement', 'notes'),
    recordId: nonempty, title: nonempty, eventDateIso: date, nextDueDateIso: date, documentRefs: strings,
  }));
  list(bundle.medications, 'medications', (v, p) => fields(v, p, {
    ...textFields('activeIngredient', 'presentation', 'concentration', 'dosage', 'route', 'prescribedBy', 'status'),
    planId: nonempty, name: nonempty, frequencyPerDay: number, durationDays: number, startDateIso: date,
  }));
  list(bundle.documents, 'documents', (v, p) => fields(v, p, {
    ...textFields('docType', 'clinicSource', 'availability', 'verificationStatus', 'fileName', 'mimeType'),
    documentId: nonempty, title: nonempty, dateIso: date,
  }));
  return { valid: errors.length === 0, errors };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const str = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(raw) ? "'" + raw : raw;
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildScopedHealthCsv(bundle: InteroperabilityBundleV1): {
  csv: string;
  filename: string;
  rowCount: number;
} {
  const header = [
    'tipo_registro',
    'id_registro',
    'mascota',
    'zoovio_id',
    'categoria',
    'titulo',
    'fecha_iso',
    'clinica_origen',
    'profesional',
    'estado_verificacion',
    'estado_clinico',
    'detalle_dosis_o_archivo',
    'proximo_control_iso',
    'notas',
  ];

  const rows: string[][] = [];

  for (const ev of bundle.events) {
    rows.push([
      'evento_clinico',
      ev.recordId,
      bundle.patient.name,
      bundle.patient.zoovioId,
      ev.category,
      ev.title,
      ev.eventDateIso,
      ev.clinicName,
      ev.professionalName,
      ev.verificationStatus,
      ev.status,
      ev.doseOrMeasurement,
      ev.nextDueDateIso,
      ev.notes,
    ]);
  }

  for (const med of bundle.medications) {
    rows.push([
      'medicamento_plan',
      med.planId,
      bundle.patient.name,
      bundle.patient.zoovioId,
      'medicamento',
      med.name,
      med.startDateIso,
      med.prescribedBy,
      '',
      'registro_clinico_verificado',
      med.status,
      `${med.dosage} · ${med.frequencyPerDay}/día · ${med.durationDays}d`,
      '',
      med.activeIngredient ? `Principio activo: ${med.activeIngredient}` : '',
    ]);
  }

  for (const docItem of bundle.documents) {
    rows.push([
      'documento_clinico',
      docItem.documentId,
      bundle.patient.name,
      bundle.patient.zoovioId,
      docItem.docType,
      docItem.title,
      docItem.dateIso,
      docItem.clinicSource,
      '',
      docItem.verificationStatus,
      docItem.availability,
      docItem.fileName,
      '',
      docItem.mimeType,
    ]);
  }

  const lines = [header, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  const slug = bundle.patient.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const filename = `zoovio-health-${slug || 'mascota'}-${bundle.generatedAtIso.slice(0, 10)}.csv`;
  return {
    csv: '\uFEFF' + lines.join('\r\n'),
    filename,
    rowCount: rows.length,
  };
}

export interface FhirCompatibleVeterinaryBundle {
  resourceType: 'Bundle';
  type: 'collection';
  id: string;
  timestamp: string;
  meta: {
    profile: string[];
    sourceSchema: typeof ZOOVIO_HEALTH_SCHEMA_VERSION;
    standardsNote: string;
  };
  entry: Array<{
    fullUrl: string;
    resource: Record<string, unknown>;
  }>;
}

/**
 * Convierte un paquete interoperable Zoovio v1.0 en un JSON Bundle estructurado
 * inspirado en recursos HL7 FHIR R4 (Patient, Immunization, AllergyIntolerance,
 * MedicationStatement, Encounter y DocumentReference) para facilitar la lectura
 * por otras clínicas veterinarias. No declara certificación formal externa HL7.
 */
export function buildVeterinaryFhirCompatibleBundle(
  bundle: InteroperabilityBundleV1
): FhirCompatibleVeterinaryBundle {
  const patientRef = `Patient/${bundle.patient.zoovioId}`;
  const entries: FhirCompatibleVeterinaryBundle['entry'] = [
    {
      fullUrl: `urn:uuid:patient-${bundle.patient.zoovioId}`,
      resource: {
        resourceType: 'Patient',
        id: bundle.patient.zoovioId,
        identifier: [
          ...(bundle.patient.passportCode
            ? [{ system: 'urn:zoovio:passport', value: bundle.patient.passportCode }]
            : []),
          ...(bundle.patient.microchip
            ? [{ system: 'urn:iso:11784:microchip', value: bundle.patient.microchip }]
            : []),
          ...bundle.patient.externalIds.map((ex) => ({
            system: `urn:external:${ex.systemName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
            value: ex.code,
          })),
        ],
        name: [{ text: bundle.patient.name }],
        ...(bundle.patient.birthDate ? { birthDate: bundle.patient.birthDate } : {}),
        extension: [
          { url: 'http://zooviopet.app/fhir/StructureDefinition/species', valueString: bundle.patient.species },
          ...(bundle.patient.breed
            ? [{ url: 'http://zooviopet.app/fhir/StructureDefinition/breed', valueString: bundle.patient.breed }]
            : []),
          { url: 'http://zooviopet.app/fhir/StructureDefinition/neutered', valueBoolean: bundle.patient.neutered },
        ],
      },
    },
  ];

  for (const ev of bundle.events) {
    if (ev.category === 'vacuna') {
      entries.push({
        fullUrl: `urn:uuid:immunization-${ev.recordId}`,
        resource: {
          resourceType: 'Immunization',
          id: ev.recordId,
          status: 'completed',
          vaccineCode: { text: ev.title },
          patient: { reference: patientRef },
          ...(ev.eventDateIso ? { occurrenceDateTime: ev.eventDateIso } : {}),
          ...(ev.doseOrMeasurement ? { doseQuantity: { unit: ev.doseOrMeasurement } } : {}),
          note: ev.notes ? [{ text: ev.notes }] : [],
          performer: ev.clinicName ? [{ actor: { display: ev.clinicName } }] : [],
          ...(ev.nextDueDateIso
            ? { protocolApplied: [{ doseNumberString: `Próximo refuerzo: ${ev.nextDueDateIso}` }] }
            : {}),
        },
      });
    } else if (ev.category === 'alergia') {
      entries.push({
        fullUrl: `urn:uuid:allergy-${ev.recordId}`,
        resource: {
          resourceType: 'AllergyIntolerance',
          id: ev.recordId,
          clinicalStatus: { text: ev.status || 'active' },
          code: { text: ev.title },
          patient: { reference: patientRef },
          ...(ev.eventDateIso ? { recordedDate: ev.eventDateIso } : {}),
          note: ev.notes ? [{ text: ev.notes }] : [],
        },
      });
    } else {
      entries.push({
        fullUrl: `urn:uuid:encounter-${ev.recordId}`,
        resource: {
          resourceType: 'Encounter',
          id: ev.recordId,
          status: 'finished',
          class: { code: ev.category === 'hospitalizacion' ? 'IMP' : 'AMB', display: ev.category },
          subject: { reference: patientRef },
          reasonCode: [{ text: ev.title }],
          ...(ev.eventDateIso ? { period: { start: ev.eventDateIso } } : {}),
          ...(ev.clinicName ? { serviceProvider: { display: ev.clinicName } } : {}),
          ...(ev.notes ? { note: [{ text: ev.notes }] } : {}),
        },
      });
    }
  }

  for (const med of bundle.medications) {
    entries.push({
      fullUrl: `urn:uuid:med-${med.planId}`,
      resource: {
        resourceType: 'MedicationStatement',
        id: med.planId,
        status: med.status === 'activo' ? 'active' : 'completed',
        subject: { reference: patientRef },
        medicationCodeableConcept: {
          text: med.activeIngredient ? `${med.name} (${med.activeIngredient})` : med.name,
        },
        ...(med.startDateIso ? { effectiveDateTime: med.startDateIso } : {}),
        dosage: [
          {
            text: `${med.dosage} · ${med.frequencyPerDay} vez/veces al día · ${med.durationDays} día(s)`,
            ...(med.route ? { route: { text: med.route } } : {}),
          },
        ],
      },
    });
  }

  for (const docItem of bundle.documents) {
    entries.push({
      fullUrl: `urn:uuid:doc-${docItem.documentId}`,
      resource: {
        resourceType: 'DocumentReference',
        id: docItem.documentId,
        status: 'current',
        type: { text: docItem.docType },
        subject: { reference: patientRef },
        ...(docItem.dateIso ? { date: docItem.dateIso } : {}),
        description: docItem.title,
        content: [
          {
            attachment: {
              title: docItem.fileName || docItem.title,
              contentType: docItem.mimeType || 'application/octet-stream',
            },
          },
        ],
      },
    });
  }

  return {
    resourceType: 'Bundle',
    type: 'collection',
    id: `fhir-${bundle.bundleId}`,
    timestamp: bundle.generatedAtIso,
    meta: {
      profile: ['http://zooviopet.app/fhir/StructureDefinition/veterinary-history-bundle'],
      sourceSchema: bundle.schemaVersion,
      standardsNote:
        'Estructura inspirada en HL7 FHIR R4 con fechas ISO-8601 y unidades métricas (kg). Facilita intercambio entre clínicas sin declarar certificación externa HL7.',
    },
    entry: entries,
  };
}

