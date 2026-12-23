import { createPilotMemoryDrafts } from './controlledPilotRc3';
import { normalizeSpanishText } from './vetOperationCore';
export { normalizeSpanishText, parseTimeToMinutes, detectScheduleConflict, validateKardexAdministration, normalizeIdentifierCode, findPotentialPatientDuplicates, buildScheduleSlotLockId, buildIdempotencyLockId } from './vetOperationCore';
export type { ScheduleConflictResult, KardexValidationResult } from './vetOperationCore';
import { jsPDF } from 'jspdf';
import type {
  Appointment,
  CertificateTemplateType,
  ConsentTemplateType,
  ConsultationState,
  DentalToothEntry,
  HospitalizationCase,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  OdontogramRecord,
  OwnerMedicationAdherenceLog,
  Pet,
  PetSpecies,
  ProvisionalDuplicateCandidate,
  ProvisionalPatientRecord,
  ScheduleBlockEntry,
  SpeciesVitalsRange,
  StructuredVitalsPayload,
  TriagePriorityLevel,
  VeterinaryCertificateRecord,
  VeterinaryLabOrder,
  VeterinaryTriageEntry,
  VitalSignField,
} from '../types/zoovioPet';

// ============================================================================
// Safe PDF & CSV Sanitization Utilities
// ============================================================================
function sanitizePdfText(input: string): string {
  return String(input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .trim();
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '').replace(/\r?\n/g, ' ');
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

// ============================================================================
// §6.7 Structured Vitals & Species Reference Ranges
// ============================================================================
export const DEFAULT_SPECIES_VITALS_RANGES: Record<PetSpecies, SpeciesVitalsRange> = {
  Perro: {
    species: 'Perro',
    heartRateMin: 60,
    heartRateMax: 140,
    respRateMin: 12,
    respRateMax: 35,
    tempMinC: 37.8,
    tempMaxC: 39.2,
    crtMaxSec: 2.0,
  },
  Gato: {
    species: 'Gato',
    heartRateMin: 120,
    heartRateMax: 220,
    respRateMin: 18,
    respRateMax: 42,
    tempMinC: 38.0,
    tempMaxC: 39.2,
    crtMaxSec: 2.0,
  },
  Conejo: {
    species: 'Conejo',
    heartRateMin: 140,
    heartRateMax: 280,
    respRateMin: 30,
    respRateMax: 65,
    tempMinC: 38.3,
    tempMaxC: 39.8,
    crtMaxSec: 2.0,
  },
  Otro: {
    species: 'Otro',
    heartRateMin: 50,
    heartRateMax: 240,
    respRateMin: 10,
    respRateMax: 60,
    tempMinC: 36.5,
    tempMaxC: 40.0,
    crtMaxSec: 2.0,
  },
};

function makeEmptyVitalField(unit: string): VitalSignField {
  return { value: '', unit, notPerformed: false };
}

export function createEmptyStructuredVitals(
  species: PetSpecies,
  recordedByName: string
): StructuredVitalsPayload {
  return {
    species,
    heartRateBpm: makeEmptyVitalField('lpm'),
    respiratoryRateRpm: makeEmptyVitalField('rpm'),
    temperatureC: makeEmptyVitalField('°C'),
    capillaryRefillSec: makeEmptyVitalField('seg'),
    mucousMembranes: makeEmptyVitalField(''),
    hydrationStatus: makeEmptyVitalField(''),
    bloodPressureMmHg: makeEmptyVitalField('mmHg'),
    weightKg: makeEmptyVitalField('kg'),
    bodyConditionScore: makeEmptyVitalField('/9'),
    painScore: makeEmptyVitalField('/10'),
    recordedAtIso: new Date().toISOString().slice(0, 19),
    recordedByName,
  };
}

export interface VitalAnomalyFinding {
  field: string;
  label: string;
  valueText: string;
  severity: 'info' | 'warning' | 'alert';
  message: string;
}

export function evaluateVitalsAnomalies(
  vitals: StructuredVitalsPayload,
  customRange?: SpeciesVitalsRange
): VitalAnomalyFinding[] {
  const ref = customRange || DEFAULT_SPECIES_VITALS_RANGES[vitals.species] || DEFAULT_SPECIES_VITALS_RANGES.Otro;
  const findings: VitalAnomalyFinding[] = [];

  const checkNumeric = (
    fieldKey: string,
    label: string,
    field: VitalSignField,
    min: number,
    max: number
  ) => {
    if (field.notPerformed) return;
    const num = Number(String(field.value || '').replace(',', '.'));
    if (!Number.isFinite(num) || String(field.value || '').trim() === '') return;
    if (num < min) {
      findings.push({
        field: fieldKey,
        label,
        valueText: `${num} ${field.unit}`.trim(),
        severity: 'alert',
        message: `${label} por debajo de rango referencial (${min}-${max} ${field.unit}).`,
      });
    } else if (num > max) {
      findings.push({
        field: fieldKey,
        label,
        valueText: `${num} ${field.unit}`.trim(),
        severity: 'alert',
        message: `${label} por encima de rango referencial (${min}-${max} ${field.unit}).`,
      });
    }
  };

  checkNumeric('heartRateBpm', 'Frecuencia cardíaca', vitals.heartRateBpm, ref.heartRateMin, ref.heartRateMax);
  checkNumeric('respiratoryRateRpm', 'Frecuencia respiratoria', vitals.respiratoryRateRpm, ref.respRateMin, ref.respRateMax);
  checkNumeric('temperatureC', 'Temperatura', vitals.temperatureC, ref.tempMinC, ref.tempMaxC);
  checkNumeric('capillaryRefillSec', 'TRC', vitals.capillaryRefillSec, 0.5, ref.crtMaxSec);

  return findings;
}

export function formatVitalSummaryLine(label: string, field: VitalSignField): string {
  if (field.notPerformed) return `${label}: No realizada`;
  const trimmed = String(field.value || '').trim();
  if (!trimmed) return '';
  return `${label}: ${trimmed}${field.unit ? ` ${field.unit}` : ''}`;
}

// ============================================================================
// §6.9 Schedule Conflict & Double-Booking Prevention
// ============================================================================
// ============================================================================
// §6.4 Veterinary Triage Prioritization & Wait Time
// ============================================================================
export const TRIAGE_PRIORITY_META: Record<
  TriagePriorityLevel,
  { rank: number; label: string; targetWaitMin: number; tone: 'critical' | 'urgent' | 'standard' | 'elective' }
> = {
  critico_I: {
    rank: 1,
    label: 'Nivel I · Crítico / Emergencia inmediata',
    targetWaitMin: 0,
    tone: 'critical',
  },
  urgente_II: {
    rank: 2,
    label: 'Nivel II · Urgente',
    targetWaitMin: 15,
    tone: 'urgent',
  },
  estandar_III: {
    rank: 3,
    label: 'Nivel III · Estándar',
    targetWaitMin: 45,
    tone: 'standard',
  },
  electivo_IV: {
    rank: 4,
    label: 'Nivel IV · Electivo / Preventivo',
    targetWaitMin: 90,
    tone: 'elective',
  },
};

export function calculateWaitMinutes(arrivalAtIso: string, nowMs = Date.now()): number {
  const arrivalMs = Date.parse(arrivalAtIso);
  if (!Number.isFinite(arrivalMs)) return 0;
  return Math.max(0, Math.round((nowMs - arrivalMs) / 60_000));
}

export function sortTriageQueue(entries: VeterinaryTriageEntry[]): VeterinaryTriageEntry[] {
  const statusWeight = (s: VeterinaryTriageEntry['status']) =>
    s === 'en_atencion' ? 0 : s === 'en_espera' ? 1 : 2;
  return [...entries].sort((a, b) => {
    const sw = statusWeight(a.status) - statusWeight(b.status);
    if (sw !== 0) return sw;
    const pw =
      (TRIAGE_PRIORITY_META[a.priority]?.rank || 9) -
      (TRIAGE_PRIORITY_META[b.priority]?.rank || 9);
    if (pw !== 0) return pw;
    return (a.arrivalAtIso || '').localeCompare(b.arrivalAtIso || '');
  });
}

// ============================================================================
// §6.11 Medication Allergy Cross-Check & Veterinary Rx PDF
// ============================================================================
const ALLERGY_PHARMA_FAMILIES: Array<{ family: string; keywords: string[] }> = [
  {
    family: 'Betalactámicos / Penicilinas',
    keywords: ['penicilina', 'amoxicilina', 'ampicilina', 'clavulanico', 'clavulanato'],
  },
  {
    family: 'Cefalosporinas',
    keywords: ['cefalexina', 'cefovecina', 'ceftriaxona', 'cefadroxilo', 'cefalosporina'],
  },
  {
    family: 'AINEs',
    keywords: ['meloxicam', 'carprofeno', 'ketoprofeno', 'firocoxib', 'robenacoxib', 'aine', 'aines', 'ibuprofeno'],
  },
  {
    family: 'Sulfonamidas',
    keywords: ['sulfa', 'sulfametoxazol', 'trimetoprim', 'sulfadiazina'],
  },
  {
    family: 'Macrólidos',
    keywords: ['azitromicina', 'eritromicina', 'tilosina', 'macrolido'],
  },
];

export interface MedicationAllergyAlert {
  allergyName: string;
  matchedFamily: string;
  reason: string;
}

export function checkMedicationAllergyConflicts(
  medicationName: string,
  activeIngredient: string,
  knownAllergies: string[]
): MedicationAllergyAlert[] {
  const medNorm = normalizeSpanishText(`${medicationName} ${activeIngredient}`);
  if (!medNorm) return [];

  const alerts: MedicationAllergyAlert[] = [];
  for (const allergy of knownAllergies) {
    const allergyNorm = normalizeSpanishText(allergy);
    if (!allergyNorm) continue;

    if (medNorm.includes(allergyNorm) || allergyNorm.includes(normalizeSpanishText(medicationName))) {
      alerts.push({
        allergyName: allergy,
        matchedFamily: 'Coincidencia directa',
        reason: `El medicamento o principio activo coincide con la alergia registrada "${allergy}".`,
      });
      continue;
    }

    for (const group of ALLERGY_PHARMA_FAMILIES) {
      const allergyInFamily = group.keywords.some((kw) => allergyNorm.includes(kw));
      const medInFamily = group.keywords.some((kw) => medNorm.includes(kw));
      if (allergyInFamily && medInFamily) {
        alerts.push({
          allergyName: allergy,
          matchedFamily: group.family,
          reason: `Posible reactividad cruzada (${group.family}) respecto a alergia registrada "${allergy}".`,
        });
        break;
      }
    }
  }
  return alerts;
}

export interface VeterinaryRxPdfInput {
  clinicName: string;
  branchName?: string;
  clinicAddress?: string;
  clinicPhone?: string;
  prescribedBy: string;
  professionalLicense?: string;
  petName: string;
  petSpecies: string;
  petBreed?: string;
  weightKg?: number;
  zoovioId?: string;
  ownerName: string;
  medicationName: string;
  activeIngredient?: string;
  presentation?: string;
  concentration?: string;
  route?: string;
  dosage: string;
  timesPerDay: number;
  dailyTimes: string[];
  startDate: string;
  durationDays: number;
  instructions: string;
  allergiesWarning?: string[];
}

export function buildVeterinaryRxPdfBlob(input: VeterinaryRxPdfInput): {
  blob: Blob;
  filename: string;
} {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  let y = 0;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(sanitizePdfText(`Zoovio Vet · Fórmula Médica Veterinaria`), marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`${input.clinicName}${input.branchName ? ` · Sede: ${input.branchName}` : ''}`),
    marginX,
    19
  );
  doc.text(
    sanitizePdfText(
      `Fecha emisión: ${input.startDate || new Date().toISOString().slice(0, 10)}${
        input.clinicPhone ? ` · Tel: ${input.clinicPhone}` : ''
      }`
    ),
    marginX,
    25
  );

  y = 40;
  doc.setFillColor(246, 247, 241);
  doc.setDrawColor(214, 224, 214);
  doc.roundedRect(marginX, y, contentWidth, 26, 2.5, 2.5, 'FD');

  doc.setTextColor(24, 63, 51);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    sanitizePdfText(`Paciente: ${input.petName} (${input.petSpecies})`),
    marginX + 4,
    y + 7
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(45, 70, 58);
  doc.text(
    sanitizePdfText(
      `Raza: ${input.petBreed || 'No especificada'} · Peso: ${
        input.weightKg ? `${input.weightKg} kg` : 'No registrado'
      } · ID: ${input.zoovioId || 'Sin ZV-PET'}`
    ),
    marginX + 4,
    y + 14
  );
  doc.text(sanitizePdfText(`Tutor responsable: ${input.ownerName}`), marginX + 4, y + 21);

  y += 34;

  if (input.allergiesWarning && input.allergiesWarning.length > 0) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(185, 28, 28);
    doc.roundedRect(marginX, y, contentWidth, 14, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(153, 27, 27);
    doc.text(
      sanitizePdfText(`ALERTA ALERGIAS REGISTRADAS: ${input.allergiesWarning.join(', ')}`),
      marginX + 4,
      y + 8.5
    );
    y += 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(24, 63, 51);
  doc.text('Rx / Prescripción Farmacológica', marginX, y);
  y += 3;
  doc.setDrawColor(214, 224, 214);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 8;

  const rxPairs: Array<[string, string]> = [
    ['Medicamento', input.medicationName],
    ['Principio activo', input.activeIngredient || 'No especificado'],
    ['Presentación / Concentración', [input.presentation, input.concentration].filter(Boolean).join(' · ') || 'Estándar clínico'],
    ['Vía de administración', input.route || 'Oral'],
    ['Dosis indicada', input.dosage],
    ['Frecuencia y horarios', `${input.timesPerDay} vez/día (${input.dailyTimes.join(', ') || 'Según horario'})`],
    ['Duración del tratamiento', `${input.durationDays} días desde ${input.startDate}`],
  ];

  for (const [k, v] of rxPairs) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(72, 99, 87);
    doc.text(sanitizePdfText(`${k}:`), marginX, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(32, 57, 47);
    const valLines = doc.splitTextToSize(sanitizePdfText(v), contentWidth - 52) as string[];
    doc.text(valLines, marginX + 52, y);
    y += Math.max(1, valLines.length) * 5.2 + 1.5;
  }

  y += 3;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(24, 63, 51);
  doc.text('Indicaciones para el propietario:', marginX, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(32, 57, 47);
  const instLines = doc.splitTextToSize(
    sanitizePdfText(input.instructions || 'Administrar según horario prescrito y reportar novedades por Zoovio Connect.'),
    contentWidth
  ) as string[];
  doc.text(instLines, marginX, y);

  // Signature block
  const sigY = pageHeight - 44;
  doc.setDrawColor(180, 196, 184);
  doc.line(marginX, sigY, marginX + 82, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(32, 57, 47);
  doc.text(sanitizePdfText(input.prescribedBy), marginX, sigY + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(72, 99, 87);
  doc.text(
    sanitizePdfText(
      input.professionalLicense ? `Matrícula / Registro: ${input.professionalLicense}` : 'Médico Veterinario Tratante'
    ),
    marginX,
    sigY + 10
  );

  doc.setFontSize(8);
  doc.text(
    sanitizePdfText(`Documento generado en Zoovio Vet · ${input.clinicAddress || input.clinicName}`),
    marginX,
    pageHeight - 10
  );

  const slug = normalizeSpanishText(input.petName).replace(/[^a-z0-9]+/g, '-') || 'paciente';
  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Vet-Formula-${slug}-${input.startDate || 'rx'}.pdf`,
  };
}

// ============================================================================
// §6.20 Modified Triadan Veterinary Dental Charts (Perro 42/28 & Gato 30/26)
// ============================================================================
export function getDentalChartForSpecies(
  species: 'Perro' | 'Gato',
  dentition: 'permanente' | 'decidua'
): DentalToothEntry[] {
  const buildQuadrant = (
    quadrant: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8,
    arch: 'maxilar' | 'mandibular',
    nums: number[]
  ): DentalToothEntry[] =>
    nums.map((n) => {
      const code = `${quadrant}${String(n).padStart(2, '0')}`;
      const kind =
        n <= 3 ? 'Incisivo' : n === 4 ? 'Canino' : n <= 8 ? 'Premolar' : 'Molar';
      return {
        code,
        label: `${kind} ${code}`,
        quadrant,
        arch,
        status: 'sano',
        notes: '',
      };
    });

  if (species === 'Perro' && dentition === 'permanente') {
    // 10 + 10 + 11 + 11 = 42 permanent teeth
    return [
      ...buildQuadrant(1, 'maxilar', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      ...buildQuadrant(2, 'maxilar', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]),
      ...buildQuadrant(3, 'mandibular', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
      ...buildQuadrant(4, 'mandibular', [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]),
    ];
  }
  if (species === 'Perro' && dentition === 'decidua') {
    // 7 + 7 + 7 + 7 = 28 deciduous teeth
    const decNums = [1, 2, 3, 4, 6, 7, 8];
    return [
      ...buildQuadrant(5, 'maxilar', decNums),
      ...buildQuadrant(6, 'maxilar', decNums),
      ...buildQuadrant(7, 'mandibular', decNums),
      ...buildQuadrant(8, 'mandibular', decNums),
    ];
  }
  if (species === 'Gato' && dentition === 'permanente') {
    // 8 + 8 + 7 + 7 = 30 permanent teeth
    return [
      ...buildQuadrant(1, 'maxilar', [1, 2, 3, 4, 6, 7, 8, 9]),
      ...buildQuadrant(2, 'maxilar', [1, 2, 3, 4, 6, 7, 8, 9]),
      ...buildQuadrant(3, 'mandibular', [1, 2, 3, 4, 7, 8, 9]),
      ...buildQuadrant(4, 'mandibular', [1, 2, 3, 4, 7, 8, 9]),
    ];
  }
  // Gato decidua: 7 + 7 + 6 + 6 = 26 deciduous teeth
  return [
    ...buildQuadrant(5, 'maxilar', [1, 2, 3, 4, 6, 7, 8]),
    ...buildQuadrant(6, 'maxilar', [1, 2, 3, 4, 6, 7, 8]),
    ...buildQuadrant(7, 'mandibular', [1, 2, 3, 4, 7, 8]),
    ...buildQuadrant(8, 'mandibular', [1, 2, 3, 4, 7, 8]),
  ];
}

export function buildOdontogramPdfBlob(
  record: OdontogramRecord,
  clinicName: string
): { blob: Blob; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Zoovio Vet · Odontograma Veterinario (Triadan)', marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`${clinicName} · Fecha: ${record.examDate} · Profesional: ${record.professionalName}`),
    marginX,
    20
  );

  let y = 34;
  doc.setTextColor(32, 57, 47);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    sanitizePdfText(
      `Paciente: ${record.petName} · Especie: ${record.species} · Dentición: ${record.dentition}`
    ),
    marginX,
    y
  );
  y += 7;

  if (record.generalFindings) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const lines = doc.splitTextToSize(
      sanitizePdfText(`Hallazgos generales: ${record.generalFindings}`),
      contentWidth
    ) as string[];
    doc.text(lines, marginX, y);
    y += lines.length * 4.8 + 4;
  }

  const alteredTeeth = Object.values(record.teeth).filter(
    (t) => t.status !== 'sano' || t.notes.trim() !== ''
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(
    `Piezas con hallazgos o intervención (${alteredTeeth.length} de ${Object.keys(record.teeth).length} piezas):`,
    marginX,
    y
  );
  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.2);
  if (alteredTeeth.length === 0) {
    doc.text('Todas las piezas evaluadas se registraron como sanas.', marginX, y);
  } else {
    for (const t of alteredTeeth) {
      if (y > 275) {
        doc.addPage();
        y = 18;
      }
      const line = `Pieza ${t.code} (${t.arch}) · Estado: ${t.status}${t.notes ? ` · ${t.notes}` : ''}`;
      const wrapped = doc.splitTextToSize(sanitizePdfText(line), contentWidth) as string[];
      doc.text(wrapped, marginX, y);
      y += wrapped.length * 4.6 + 1.2;
    }
  }

  const slug = normalizeSpanishText(record.petName).replace(/[^a-z0-9]+/g, '-') || 'paciente';
  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Vet-Odontograma-${slug}-${record.examDate}.pdf`,
  };
}

// ============================================================================
// §6.17 Hospitalization Kardex Anti-Duplicate Concurrency Guard
// ============================================================================
// ============================================================================
// §6.5 Consultation Duplicate Guard & Local Draft Helpers
// ============================================================================
export function detectConsultationDuplicate(
  candidate: {
    petId: string;
    date: string;
    category: MedicalRecord['category'];
    title: string;
  },
  existingRecords: Array<Pick<MedicalRecord, 'id' | 'petId' | 'date' | 'category' | 'title'>>
): boolean {
  const normTitle = normalizeSpanishText(candidate.title);
  if (!normTitle) return false;
  return existingRecords.some(
    (rec) =>
      rec.petId === candidate.petId &&
      rec.date === candidate.date &&
      rec.category === candidate.category &&
      normalizeSpanishText(rec.title) === normTitle
  );
}

const VET_DRAFT_STORAGE_PREFIX = 'zoovio_vet_consult_draft_v1_';

// The reserved synthetic clinic never writes a draft to persistent browser storage.
const demoConsultationDrafts = createPilotMemoryDrafts();
const isSyntheticClinic = (uid: string) => uid === 'demo_vet_sintetico';
export function resetSyntheticConsultationDrafts() { demoConsultationDrafts.reset(); }

export function saveConsultationDraft(clinicUid: string, petId: string, draft: unknown): boolean {
  if (isSyntheticClinic(clinicUid)) return demoConsultationDrafts.save(petId, {savedAtIso:new Date().toISOString(),draft});
  if (typeof window === 'undefined') return false;
  try {
    window.localStorage.setItem(
      `${VET_DRAFT_STORAGE_PREFIX}${clinicUid}_${petId}`,
      JSON.stringify({ savedAtIso: new Date().toISOString(), draft })
    );
    return true;
  } catch {
    return false;
  }
}

export function loadConsultationDraft<T>(clinicUid: string, petId: string): { savedAtIso: string; draft: T } | null {
  if (isSyntheticClinic(clinicUid)) return demoConsultationDrafts.load<{savedAtIso:string;draft:T}>(petId);
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const raw = window.localStorage.getItem(`${VET_DRAFT_STORAGE_PREFIX}${clinicUid}_${petId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAtIso?: string; draft?: T };
    if (!parsed || !parsed.draft) return null;
    return { savedAtIso: parsed.savedAtIso || '', draft: parsed.draft };
  } catch {
    return null;
  }
}

export function clearConsultationDraft(clinicUid: string, petId: string): void {
  if (isSyntheticClinic(clinicUid)) demoConsultationDrafts.clear(petId);
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(`${VET_DRAFT_STORAGE_PREFIX}${clinicUid}_${petId}`);
  } catch {
    // Ignore
  }
}

export const CONSULTATION_STATE_LABELS: Record<ConsultationState, string> = {
  borrador: 'Borrador clínico (editable)',
  en_revision: 'En revisión clínica',
  finalizado: 'Finalizado (inmutable; correcciones vía adenda)',
};

export const PROVISIONAL_PATIENT_POLICY_NOTE =
  'Paciente provisional exclusivo de esta clínica. Nunca crea cuentas automáticas de propietario ni se fusiona con expedientes ZV-PET sin consentimiento expreso del tutor.';

// ============================================================================
// §6.21 & §6.22 Digital Consents & Clinical Certificates (Non-Official Disclaimers)
// ============================================================================
export const CONSENT_LEGAL_DISCLAIMER =
  'Plantilla digital de apoyo asistencial de Zoovio Vet. Requiere revisión y adecuación jurídica conforme a la normativa local aplicable.';

export const CERTIFICATE_LEGAL_DISCLAIMER =
  'Certificado clínico privado emitido por el establecimiento veterinario tratante. No sustituye certificados oficiales gubernamentales de movilización o exportación.';

export const CONSENT_TEMPLATES: Record<
  ConsentTemplateType,
  { title: string; version: string; templateBody: string }
> = {
  consulta_general: {
    title: 'Consentimiento informado de consulta general veterinaria',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Autorizo al establecimiento veterinario y su equipo clínico a realizar examen físico, toma de constantes fisiológicas y evaluación médica veterinaria sobre el paciente identificado, entendiendo los alcances diagnósticos iniciales.',
  },
  tratamiento_medico: {
    title: 'Consentimiento informado de tratamiento médico ambulatorio',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Declaro haber recibido explicación de objetivos terapéuticos, dosis, vía de administración, duración y posibles efectos adversos del tratamiento farmacológico o de soporte indicado.',
  },
  hospitalizacion: {
    title: 'Consentimiento informado de hospitalización y manejo intrahospitalario',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Autorizo el ingreso hospitalario, monitorización clínica continua, fluidoterapia y administración de medicación en Kardex según evolución del paciente, habiendo sido informado de riesgos inherentes a su condición clínica.',
  },
  cirugia: {
    title: 'Consentimiento informado de procedimiento quirúrgico',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Autorizo la realización del procedimiento quirúrgico descrito y las maniobras médicas urgentes necesarias ante hallazgos intraoperatorios imprevistos, tras explicación de beneficios, alternativas y riesgos.',
  },
  anestesia: {
    title: 'Consentimiento informado de sedación / anestesia general',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Comprendo los riesgos anestésicos asociados a la clasificación ASA del paciente y autorizo el protocolo anestésico, intubación y monitoreo multiparámetro indicado por el equipo veterinario.',
  },
  teleorientacion: {
    title: 'Consentimiento de teleorientación y seguimiento remoto',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Acepto que la teleorientación veterinaria complementa el seguimiento y no reemplaza la exploración física presencial ante signos de urgencia o deterioro clínico.',
  },
  uso_y_transferencia_datos: {
    title: 'Autorización de tratamiento y transferencia clínica de datos sanitarios',
    version: 'ZV-CONS-1.0',
    templateBody:
      'Autorizo el registro estructurado de información sanitaria en Zoovio Health y su transferencia interoperable únicamente con establecimientos que cuenten con autorización vigente otorgada por el tutor.',
  },
};

export const CERTIFICATE_TEMPLATES: Record<
  CertificateTemplateType,
  { title: string; defaultValidDays: number; defaultSummary: string }
> = {
  salud_general: {
    title: 'Certificado clínico de estado de salud general',
    defaultValidDays: 15,
    defaultSummary:
      'Al examen físico clínico realizado en consulta no se evidencian signos clínicos compatibles con enfermedad infectocontagiosa aguda al momento de la valoración.',
  },
  aptitud_viaje_nacional: {
    title: 'Constancia veterinaria clínica para traslado nacional',
    defaultValidDays: 5,
    defaultSummary:
      'Paciente clínicamente estable al examen físico, con plan de vacunación y desparasitación revisado para traslado bajo responsabilidad del tutor.',
  },
  certificado_vacunacion: {
    title: 'Constancia clínica de esquema de vacunación vigente',
    defaultValidDays: 365,
    defaultSummary:
      'Se certifica la aplicación y verificación clínica de inmunizaciones registradas en el historial Zoovio Health del paciente.',
  },
  certificado_atencion: {
    title: 'Certificado de atención y asistencia veterinaria',
    defaultValidDays: 30,
    defaultSummary:
      'Se hace constar que el paciente asistió a valoración médica veterinaria en la fecha indicada para manejo y seguimiento asistencial.',
  },
};

export function buildConsentPdfBlob(input: {
  clinicName: string;
  petName: string;
  ownerName: string;
  title: string;
  templateVersion: string;
  bodyText: string;
  acceptedByTutorName: string;
  acceptedAtIso: string;
  verificationFingerprint: string;
  issuedByName: string;
}): { blob: Blob; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Zoovio Vet · Consentimiento Informado Digital', marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    sanitizePdfText(`${input.clinicName} · Versión ${input.templateVersion}`),
    marginX,
    20
  );

  let y = 36;
  doc.setTextColor(32, 57, 47);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const titleLines = doc.splitTextToSize(sanitizePdfText(input.title), contentWidth) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 6 + 4;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`Paciente: ${input.petName} · Tutor titular: ${input.ownerName}`),
    marginX,
    y
  );
  y += 8;

  const bodyLines = doc.splitTextToSize(sanitizePdfText(input.bodyText), contentWidth) as string[];
  doc.text(bodyLines, marginX, y);
  y += bodyLines.length * 5.2 + 8;

  doc.setFillColor(246, 247, 241);
  doc.setDrawColor(214, 224, 214);
  doc.roundedRect(marginX, y, contentWidth, 28, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`Aceptado digitalmente por: ${input.acceptedByTutorName || 'Pendiente de firma'}`),
    marginX + 4,
    y + 8
  );
  doc.setFont('helvetica', 'normal');
  doc.text(
    sanitizePdfText(`Fecha/Hora: ${input.acceptedAtIso || 'Pendiente'} · Emitido por: ${input.issuedByName}`),
    marginX + 4,
    y + 15
  );
  doc.text(
    sanitizePdfText(`Huella verificable: ${input.verificationFingerprint}`),
    marginX + 4,
    y + 22
  );

  doc.setFontSize(8);
  doc.setTextColor(90, 108, 98);
  const discLines = doc.splitTextToSize(sanitizePdfText(CONSENT_LEGAL_DISCLAIMER), contentWidth) as string[];
  doc.text(discLines, marginX, pageHeight - 16);

  const slug = normalizeSpanishText(input.petName).replace(/[^a-z0-9]+/g, '-') || 'paciente';
  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Vet-Consentimiento-${slug}.pdf`,
  };
}

export function buildCertificatePdfBlob(
  cert: VeterinaryCertificateRecord,
  clinicName: string
): { blob: Blob; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Zoovio Vet · Certificado Clínico Veterinario', marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`${clinicName} · Código verificación: ${cert.verificationCode}`),
    marginX,
    20
  );

  let y = 38;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(24, 63, 51);
  doc.text(sanitizePdfText(cert.title), marginX, y);
  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(32, 57, 47);
  doc.text(
    sanitizePdfText(
      `Paciente: ${cert.petName} (${cert.species}) · Tutor: ${cert.ownerName} · Emisión: ${cert.issueDate} · Vigencia: ${cert.validUntilDate}`
    ),
    marginX,
    y
  );
  y += 10;

  const summaryLines = doc.splitTextToSize(sanitizePdfText(cert.clinicalSummary), contentWidth) as string[];
  doc.text(summaryLines, marginX, y);
  y += summaryLines.length * 5.2 + 16;

  doc.line(marginX, y, marginX + 82, y);
  doc.setFont('helvetica', 'bold');
  doc.text(sanitizePdfText(cert.issuedByName), marginX, y + 5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(sanitizePdfText(`Registro profesional: ${cert.professionalLicense || 'Verificado'}`), marginX, y + 10);

  doc.setFontSize(8);
  doc.setTextColor(90, 108, 98);
  const discLines = doc.splitTextToSize(sanitizePdfText(CERTIFICATE_LEGAL_DISCLAIMER), contentWidth) as string[];
  doc.text(discLines, marginX, pageHeight - 16);

  const slug = normalizeSpanishText(cert.petName).replace(/[^a-z0-9]+/g, '-') || 'paciente';
  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Vet-Certificado-${slug}-${cert.issueDate}.pdf`,
  };
}

// ============================================================================
// §6.27 PetBot IA Assisted Clinical Drafting (Strictly Non-Autonomous)
// ============================================================================
export const PETBOT_VET_DRAFT_PREFIX = '[Borrador sugerido · Requiere criterio veterinario]';

export function formatPetBotVetDraftSuggestion(rawDraft: string): string {
  const clean = String(rawDraft || '').trim();
  if (!clean) return PETBOT_VET_DRAFT_PREFIX;
  if (clean.startsWith(PETBOT_VET_DRAFT_PREFIX)) return clean;
  return `${PETBOT_VET_DRAFT_PREFIX}\n${clean}`;
}

// ============================================================================
// §6.25 Real Clinical KPI Metrics with Explicit Formulas + Minimized Exports
// ============================================================================
export interface ClinicKpiMetric {
  id: string;
  label: string;
  value: string;
  numericValue: number;
  unit: string;
  formula: string;
  sampleSize: number;
}

export function computeClinicKpiMetrics(input: {
  appointments: Appointment[];
  triageEntries: VeterinaryTriageEntry[];
  hospitalizations: HospitalizationCase[];
  labOrders: VeterinaryLabOrder[];
  medicationPlans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  ownerAdherenceLogs: OwnerMedicationAdherenceLog[];
  medicalRecords: MedicalRecord[];
}): ClinicKpiMetric[] {
  const totalAppts = input.appointments.length;
  const completedAppts = input.appointments.filter((a) => a.status === 'completada').length;
  const cancelledAppts = input.appointments.filter((a) => a.status === 'cancelada').length;
  const completionRate = totalAppts > 0 ? Math.round((completedAppts / totalAppts) * 100) : 0;

  const activeTriage = input.triageEntries.filter(
    (t) => t.status === 'en_espera' || t.status === 'en_atencion'
  ).length;

  const activeHosp = input.hospitalizations.filter((h) => h.status !== 'alta_clinica').length;
  const pendingLabs = input.labOrders.filter((l) => l.status !== 'completado').length;

  const activePlans = input.medicationPlans.filter((p) => p.status === 'activo').length;
  const ownerReportedTaken = input.ownerAdherenceLogs.filter((l) => l.takenByOwnerReport).length;
  const ownerReportedTotal = input.ownerAdherenceLogs.length;
  const ownerAdherenceRate =
    ownerReportedTotal > 0 ? Math.round((ownerReportedTaken / ownerReportedTotal) * 100) : 0;

  const clinicVerifiedRecords = input.medicalRecords.filter(
    (r) => r.verificationStatus === 'registro_clinico_verificado' || r.verificationStatus === 'corregido_adenda'
  ).length;
  const totalRecords = input.medicalRecords.length;

  return [
    {
      id: 'appt_completion_rate',
      label: 'Tasa de citas completadas',
      value: totalAppts > 0 ? `${completionRate}%` : 'Sin datos',
      numericValue: completionRate,
      unit: '%',
      formula: `(citas con estado "completada" [${completedAppts}] / total citas registradas [${totalAppts}]) * 100 · Canceladas: ${cancelledAppts}`,
      sampleSize: totalAppts,
    },
    {
      id: 'active_triage_queue',
      label: 'Cola activa de triaje',
      value: `${activeTriage}`,
      numericValue: activeTriage,
      unit: 'pacientes',
      formula: `Conteo de ingresos de triaje en estado "en_espera" o "en_atencion"`,
      sampleSize: input.triageEntries.length,
    },
    {
      id: 'active_hospitalizations',
      label: 'Pacientes hospitalizados activos',
      value: `${activeHosp}`,
      numericValue: activeHosp,
      unit: 'casos',
      formula: `Conteo de hospitalizaciones con estado distinto a "alta_clinica"`,
      sampleSize: input.hospitalizations.length,
    },
    {
      id: 'pending_lab_orders',
      label: 'Órdenes de laboratorio pendientes',
      value: `${pendingLabs}`,
      numericValue: pendingLabs,
      unit: 'órdenes',
      formula: `Conteo de órdenes en estado "solicitado", "muestra_tomada" o "en_proceso"`,
      sampleSize: input.labOrders.length,
    },
    {
      id: 'owner_adherence_reported',
      label: 'Adherencia reportada en casa',
      value: ownerReportedTotal > 0 ? `${ownerAdherenceRate}%` : 'Sin registros',
      numericValue: ownerAdherenceRate,
      unit: '%',
      formula: `(tomas reportadas tomadas [${ownerReportedTaken}] / total tomas reportadas en ownerAdherenceLogs [${ownerReportedTotal}]) * 100 · Planes activos: ${activePlans}`,
      sampleSize: ownerReportedTotal,
    },
    {
      id: 'verified_clinical_records',
      label: 'Registros clínicos verificados',
      value: `${clinicVerifiedRecords}`,
      numericValue: clinicVerifiedRecords,
      unit: 'registros',
      formula: `Registros con estado "registro_clinico_verificado" o "corregido_adenda" sobre ${totalRecords} registros totales visibles`,
      sampleSize: totalRecords,
    },
  ];
}

export function buildMinimizedClinicReportCsv(
  metrics: ClinicKpiMetric[],
  metadata: { clinicName: string; generatedAtIso: string; scopeLabel: string }
): { csv: string; filename: string } {
  const headers = ['clinic_name', 'scope', 'generated_at_iso', 'kpi_id', 'kpi_label', 'value', 'sample_size', 'formula'];
  const rows = metrics.map((m) =>
    [
      sanitizeCsvCell(metadata.clinicName),
      sanitizeCsvCell(metadata.scopeLabel),
      sanitizeCsvCell(metadata.generatedAtIso),
      sanitizeCsvCell(m.id),
      sanitizeCsvCell(m.label),
      sanitizeCsvCell(m.value),
      sanitizeCsvCell(m.sampleSize),
      sanitizeCsvCell(m.formula),
    ].join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const slug = normalizeSpanishText(metadata.clinicName).replace(/[^a-z0-9]+/g, '-') || 'clinica';
  return {
    csv,
    filename: `Zoovio-Vet-KPI-${slug}-${metadata.generatedAtIso.slice(0, 10)}.csv`,
  };
}

export function buildClinicReportPdfBlob(
  metrics: ClinicKpiMetric[],
  metadata: { clinicName: string; generatedAtIso: string; scopeLabel: string }
): { blob: Blob; filename: string } {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('Zoovio Vet · Reporte Operativo y Clínico (KPIs)', marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(`${metadata.clinicName} · Alcance: ${metadata.scopeLabel} · ${metadata.generatedAtIso.slice(0, 10)}`),
    marginX,
    20
  );

  let y = 36;
  doc.setTextColor(72, 99, 87);
  doc.setFontSize(8.8);
  doc.text(
    'Exportación con minimización de datos (indicadores agregados reales sin exposición de datos personales de tutores).',
    marginX,
    y
  );
  y += 8;

  for (const m of metrics) {
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
    doc.setFillColor(246, 247, 241);
    doc.setDrawColor(214, 224, 214);
    doc.roundedRect(marginX, y, contentWidth, 20, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(24, 63, 51);
    doc.text(sanitizePdfText(m.label), marginX + 4, y + 6.5);
    doc.text(sanitizePdfText(`${m.value} (n=${m.sampleSize})`), pageWidth - marginX - 4, y + 6.5, {
      align: 'right',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(72, 99, 87);
    const fLines = doc.splitTextToSize(sanitizePdfText(`Fórmula: ${m.formula}`), contentWidth - 8) as string[];
    doc.text(fLines.slice(0, 2), marginX + 4, y + 12.5);
    y += 24;
  }

  const slug = normalizeSpanishText(metadata.clinicName).replace(/[^a-z0-9]+/g, '-') || 'clinica';
  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Vet-Reporte-${slug}-${metadata.generatedAtIso.slice(0, 10)}.pdf`,
  };
}

// ============================================================================
// §6 & §8 Provisional -> ZV-PET Linking, Duplicate Matching & Atomic Lock Keys
// ============================================================================
export const CLINICAL_STANDARDS_DVM_REVIEW_NOTICE =
  'Los rangos referenciales de signos vitales, familias de reactividad cruzada farmacológica, plantillas clínicas y esquemas odontológicos Triadan incorporados en software requieren validación formal por médico veterinario colegiado antes de piloto clínico en vivo.';

