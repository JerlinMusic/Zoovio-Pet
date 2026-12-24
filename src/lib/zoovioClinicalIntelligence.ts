import type {
  Appointment,
  MedicationPlan,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
} from '../types/zoovioPet';
import type { TimelineEvent } from './timeline';
import { buildPatientExamIntelligence, type PatientExamIntelligenceSummary } from './examIntelligence';
import { checkMedicationAllergyConflicts } from './zoovioVet';

export type IntelligenceSeverity = 'critica' | 'alta' | 'media' | 'informativa';
export type IntelligenceDomain =
  | 'laboratorio'
  | 'imagenologia'
  | 'farmacovigilancia'
  | 'preventivo'
  | 'peso_metabolico'
  | 'antecedentes'
  | 'seguimiento';

export interface ClinicalRiskSignal {
  id: string;
  severity: IntelligenceSeverity;
  domain: IntelligenceDomain;
  title: string;
  pattern: string;
  evidence: string;
  suggestedAction: string;
  vetReviewQuestion: string;
}

export interface ZoovioIntelligencePatientReport {
  petId: string;
  petName: string;
  species: string;
  analyzedAtIso: string;
  overallLevel: 'estable' | 'vigilancia' | 'prioritario' | 'critico';
  signals: ClinicalRiskSignal[];
  countsBySeverity: Record<IntelligenceSeverity, number>;
  examIntelligence: PatientExamIntelligenceSummary;
  dataCoverage: {
    hasAllergyRecord: boolean;
    consultationsCount: number;
    vaccinesCount: number;
    activeTreatmentsCount: number;
    labsCount: number;
    imagingCount: number;
    weightPointsCount: number;
  };
  disclaimer: string;
}

export interface AnalyzePatientIntelligenceInput {
  petId: string;
  petName: string;
  species: string;
  ageLabel?: string;
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  weightKg?: number | null;
  timelineEvents: TimelineEvent[];
  medicationPlans: MedicationPlan[];
  labOrders: VeterinaryLabOrder[];
  imagingStudies: VeterinaryImagingStudy[];
  appointments?: Appointment[];
  todayIso?: string;
}

const SEVERITY_ORDER: Record<IntelligenceSeverity, number> = {
  critica: 0,
  alta: 1,
  media: 2,
  informativa: 3,
};

function daysBetweenIso(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso.slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

export function analyzePatientClinicalIntelligence(
  input: AnalyzePatientIntelligenceInput
): ZoovioIntelligencePatientReport {
  const todayIso = input.todayIso || new Date().toISOString().slice(0, 10);
  const signals: ClinicalRiskSignal[] = [];

  const petEvents = (input.timelineEvents || []).filter((e) => !e.sample);
  const consultations = petEvents.filter((e) => e.category === 'consulta' || e.category === 'control');
  const vaccines = petEvents.filter((e) => e.category === 'vacuna');
  const activeMeds = (input.medicationPlans || []).filter(
    (m) => m.petId === input.petId && m.status === 'activo'
  );
  const allergies = (input.allergies || []).filter(Boolean);
  const chronicConditions = (input.chronicConditions || []).filter(Boolean);

  // 1. Exam Intelligence (labs + imaging)
  const examIntelligence = buildPatientExamIntelligence({
    petId: input.petId,
    petName: input.petName,
    species: input.species,
    labOrders: input.labOrders || [],
    imagingStudies: input.imagingStudies || [],
  });

  const criticalAnalytes = examIntelligence.flaggedForReview.filter((a) => a.status === 'critico');
  const abnormalAnalytes = examIntelligence.flaggedForReview.filter((a) => a.status !== 'critico');

  if (criticalAnalytes.length > 0) {
    signals.push({
      id: 'sig_lab_critical',
      severity: 'critica',
      domain: 'laboratorio',
      title: `${criticalAnalytes.length} indicador(es) crítico(s) en laboratorio`,
      pattern: 'Valores fuera de límites de seguridad por especie.',
      evidence: criticalAnalytes
        .slice(0, 4)
        .map((a) => `${a.analyte}: ${a.value} ${a.unit} (ref. ${a.referenceLabel})`)
        .join(' · '),
      suggestedAction: 'Revisar el informe original y priorizar valoración clínica/re-toma confirmatoria.',
      vetReviewQuestion: '¿El hallazgo es compatible con el cuadro clínico actual o requiere repetición urgente?',
    });
  }

  if (abnormalAnalytes.length > 0) {
    signals.push({
      id: 'sig_lab_abnormal',
      severity: abnormalAnalytes.length >= 3 ? 'alta' : 'media',
      domain: 'laboratorio',
      title: `${abnormalAnalytes.length} analito(s) fuera del rango referencial`,
      pattern:
        abnormalAnalytes.length >= 3
          ? 'Alteración concurrente en múltiples marcadores.'
          : 'Desviación aislada que merece correlación clínica.',
      evidence: abnormalAnalytes
        .slice(0, 5)
        .map((a) => `${a.analyte} ${a.status} (${a.value} ${a.unit})`)
        .join(' · '),
      suggestedAction: 'Correlacionar con anamnesis, hidratación, medicación vigente y estudios previos.',
      vetReviewQuestion: '¿Conviene ajustar el plan diagnóstico o repetir estos marcadores en seguimiento?',
    });
  }

  // Multi-point worsening trend check
  for (const series of examIntelligence.evolutionSeries) {
    if (
      series.points.length >= 2 &&
      series.deltaPercent !== null &&
      Math.abs(series.deltaPercent) >= 20 &&
      series.latestStatus !== 'normal'
    ) {
      signals.push({
        id: `sig_lab_trend_${series.key}`,
        severity: 'alta',
        domain: 'laboratorio',
        title: `Variación rápida en ${series.label} (${series.deltaPercent > 0 ? '+' : ''}${series.deltaPercent}%)`,
        pattern: 'Cambio longitudinal significativo respecto al control previo.',
        evidence: `${series.previousValue} ${series.unit} → ${series.latestValue} ${series.unit} (${series.points.length} mediciones).`,
        suggestedAction: 'Evaluar evolución terapéutica y descartar progresión o error preanalítico.',
        vetReviewQuestion: `¿Qué factor explica el cambio de ${series.deltaPercent}% en ${series.label}?`,
      });
    }
  }

  if (examIntelligence.uninterpretedLabOrders.length > 0) {
    signals.push({
      id: 'sig_lab_uninterpreted',
      severity: 'media',
      domain: 'seguimiento',
      title: `${examIntelligence.uninterpretedLabOrders.length} resultado(s) sin interpretación clínica escrita`,
      pattern: 'Órdenes de laboratorio cargadas pendientes de cierre profesional.',
      evidence: examIntelligence.uninterpretedLabOrders
        .slice(0, 3)
        .map((o) => `${o.orderTitle} (${o.requestedDate})`)
        .join(' · '),
      suggestedAction: 'Registrar interpretación clínica y comunicar resumen claro al propietario.',
      vetReviewQuestion: '¿Está pendiente firmar o comentar el resultado con el tutor?',
    });
  }

  // 2. Imaging highlights
  const imagingNeedsReview = examIntelligence.imagingHighlights.filter((i) => i.needsReview);
  if (imagingNeedsReview.length > 0) {
    signals.push({
      id: 'sig_imaging_review',
      severity: 'alta',
      domain: 'imagenologia',
      title: `${imagingNeedsReview.length} estudio(s) de imagen con hallazgos a correlacionar`,
      pattern: 'Términos de alerta en informe radiológico o ecográfico.',
      evidence: imagingNeedsReview
        .slice(0, 2)
        .map((i) => `${i.modality} ${i.region} (${i.date}): ${i.impression.slice(0, 90)}`)
        .join(' · '),
      suggestedAction: 'Revisar placas originales y confirmar necesidad de proyección adicional o interconsulta.',
      vetReviewQuestion: '¿Los hallazgos de imagen requieren seguimiento seriado o estudio complementario?',
    });
  }

  // 3. Pharmacovigilance: allergies vs active meds
  if (allergies.length > 0 && activeMeds.length > 0) {
    const conflicts: string[] = [];
    for (const med of activeMeds) {
      const check = checkMedicationAllergyConflicts(
        med.medicationName,
        med.medicationMeta?.activeIngredient || '',
        allergies
      );
      if (check.length > 0) {
        conflicts.push(`${med.medicationName} (${check.map((a) => a.allergyName).join(', ')})`);
      }
    }
    if (conflicts.length > 0) {
      signals.push({
        id: 'sig_pharma_allergy',
        severity: 'critica',
        domain: 'farmacovigilancia',
        title: 'Posible conflicto entre medicación activa y alergias registradas',
        pattern: 'Coincidencia directa o reactividad cruzada detectada.',
        evidence: conflicts.join(' · '),
        suggestedAction: 'Verificar inmediatamente prescripción activa frente al perfil alérgico del paciente.',
        vetReviewQuestion: '¿Debe sustituirse el principio activo o suspenderse el tratamiento?',
      });
    }
  } else if (allergies.length === 0 && !input.noKnownAllergies) {
    signals.push({
      id: 'sig_antecedents_allergy_missing',
      severity: 'informativa',
      domain: 'antecedentes',
      title: 'Estado de alergias no confirmado en el expediente',
      pattern: 'Brecha documental de seguridad farmacológica.',
      evidence: 'No hay alergias registradas ni confirmación de «sin alergias conocidas».',
      suggestedAction: 'Confirmar y registrar antecedentes alérgicos antes de emitir nuevas fórmulas.',
      vetReviewQuestion: '¿El paciente ha presentado reacciones previas a medicamentos o vacunas?',
    });
  }

  // Potential polypharmacy note
  if (activeMeds.length >= 3) {
    signals.push({
      id: 'sig_pharma_poly',
      severity: 'media',
      domain: 'farmacovigilancia',
      title: `${activeMeds.length} tratamientos activos simultáneos`,
      pattern: 'Polimedicación activa: vigilar adherencia e interacciones.',
      evidence: activeMeds.slice(0, 5).map((m) => m.medicationName).join(', '),
      suggestedAction: 'Confirmar horarios, dosis vigentes y posibles interacciones hepatorrenales.',
      vetReviewQuestion: '¿Todos los tratamientos continúan vigentes o alguno debe finalizarse?',
    });
  }

  // 4. Renal / Hepatic lab + medication correlation pattern
  const renalAlert = examIntelligence.flaggedForReview.some(
    (a) =>
      (a.status === 'alto' || a.status === 'critico') &&
      /creatinina|urea|bun/i.test(a.analyte)
  );
  if (renalAlert && activeMeds.length > 0) {
    signals.push({
      id: 'sig_pattern_renal_meds',
      severity: 'alta',
      domain: 'farmacovigilancia',
      title: 'Patrón renal alterado junto a medicación activa',
      pattern: 'Elevación de creatinina/urea coexistente con fármacos en curso.',
      evidence: `Tratamientos activos: ${activeMeds.map((m) => m.medicationName).join(', ')}`,
      suggestedAction: 'Evaluar ajuste de dosis o revisión de fármacos de eliminación renal (ej. AINEs).',
      vetReviewQuestion: '¿Es necesario reajustar posología o hidratación según función renal actual?',
    });
  }

  // 5. Preventive & Vaccines
  const overdueVaccines = vaccines.filter((v) => v.followUpDate && daysBetweenIso(todayIso, v.followUpDate) < 0);
  const soonVaccines = vaccines.filter((v) => {
    if (!v.followUpDate) return false;
    const diff = daysBetweenIso(todayIso, v.followUpDate);
    return diff >= 0 && diff <= 30;
  });

  if (overdueVaccines.length > 0) {
    signals.push({
      id: 'sig_vax_overdue',
      severity: 'alta',
      domain: 'preventivo',
      title: `${overdueVaccines.length} refuerzo(s) de vacuna vencido(s)`,
      pattern: 'Brecha en esquema preventivo activo.',
      evidence: overdueVaccines
        .slice(0, 3)
        .map((v) => `${v.title} (vencía ${v.followUpDate})`)
        .join(' · '),
      suggestedAction: 'Programar actualización vacunal acorde a guías WSAVA/AAHA y condición clínica.',
      vetReviewQuestion: '¿El paciente está clínicamente apto para recibir el refuerzo?',
    });
  } else if (soonVaccines.length > 0) {
    signals.push({
      id: 'sig_vax_soon',
      severity: 'informativa',
      domain: 'preventivo',
      title: `${soonVaccines.length} vacuna(s) próxima(s) en los próximos 30 días`,
      pattern: 'Seguimiento preventivo oportuno.',
      evidence: soonVaccines
        .slice(0, 3)
        .map((v) => `${v.title} (${v.followUpDate})`)
        .join(' · '),
      suggestedAction: 'Confirmar fecha de refuerzo con el propietario.',
      vetReviewQuestion: '¿Deseas enviar recordatorio o reservar turno preventivo?',
    });
  }

  if (vaccines.length === 0) {
    signals.push({
      id: 'sig_vax_empty',
      severity: 'media',
      domain: 'preventivo',
      title: 'Sin historial vacunal registrado',
      pattern: 'Antecedente preventivo incompleto.',
      evidence: 'No figuran vacunas verificadas en la línea de tiempo del paciente.',
      suggestedAction: 'Solicitar carné previo o iniciar plan de vacunación.',
      vetReviewQuestion: '¿El tutor aporta esquema externo o debe iniciarse plan nuevo?',
    });
  }

  // 6. Weight trend detection
  const weightPoints = petEvents
    .filter((e) => typeof e.weightKg === 'number' && e.weightKg > 0)
    .map((e) => ({ date: e.date, weightKg: Number(e.weightKg) }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (weightPoints.length >= 2) {
    const first = weightPoints[weightPoints.length - 2];
    const latest = weightPoints[weightPoints.length - 1];
    const deltaPct = ((latest.weightKg - first.weightKg) / first.weightKg) * 100;
    if (Math.abs(deltaPct) >= 10) {
      signals.push({
        id: 'sig_weight_delta',
        severity: deltaPct <= -12 ? 'alta' : 'media',
        domain: 'peso_metabolico',
        title: `Variación de peso de ${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(1)}% entre controles`,
        pattern:
          deltaPct < 0
            ? 'Pérdida de peso relevante entre pesajes consecutivos.'
            : 'Aumento de peso relevante: vigilar condición corporal.',
        evidence: `${first.weightKg.toFixed(1)} kg (${first.date}) → ${latest.weightKg.toFixed(1)} kg (${latest.date})`,
        suggestedAction: 'Evaluar condición corporal (BCS), dieta, apetito y descartar causas metabólicas.',
        vetReviewQuestion: '¿La variación fue intencional (dieta) o requiere despistaje clínico?',
      });
    }
  }

  // 7. Chronic conditions monitoring
  if (chronicConditions.length > 0) {
    const lastConsult = consultations
      .map((c) => c.date)
      .sort((a, b) => b.localeCompare(a))[0];
    const daysSinceLastConsult = lastConsult ? daysBetweenIso(lastConsult, todayIso) : null;
    if (daysSinceLastConsult === null || daysSinceLastConsult > 180) {
      signals.push({
        id: 'sig_chronic_followup',
        severity: 'media',
        domain: 'antecedentes',
        title: 'Condición crónica sin control reciente (>6 meses)',
        pattern: 'Paciente con antecedente crónico que amerita monitoreo periódico.',
        evidence: `Antecedentes: ${chronicConditions.join(', ')}${lastConsult ? ` · Última consulta: ${lastConsult}` : ' · Sin consultas registradas'}.`,
        suggestedAction: 'Proponer consulta de control y perfil paraclínico de seguimiento.',
        vetReviewQuestion: '¿Conviene actualizar exámenes de control para la condición crónica?',
      });
    }
  }

  signals.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);

  const countsBySeverity: Record<IntelligenceSeverity, number> = {
    critica: 0,
    alta: 0,
    media: 0,
    informativa: 0,
  };
  for (const s of signals) countsBySeverity[s.severity] += 1;

  const overallLevel: ZoovioIntelligencePatientReport['overallLevel'] =
    countsBySeverity.critica > 0
      ? 'critico'
      : countsBySeverity.alta > 0
      ? 'prioritario'
      : countsBySeverity.media > 0
      ? 'vigilancia'
      : 'estable';

  return {
    petId: input.petId,
    petName: input.petName,
    species: input.species,
    analyzedAtIso: new Date().toISOString(),
    overallLevel,
    signals,
    countsBySeverity,
    examIntelligence,
    dataCoverage: {
      hasAllergyRecord: allergies.length > 0 || Boolean(input.noKnownAllergies),
      consultationsCount: consultations.length,
      vaccinesCount: vaccines.length,
      activeTreatmentsCount: activeMeds.length,
      labsCount: (input.labOrders || []).filter((o) => o.petId === input.petId).length,
      imagingCount: (input.imagingStudies || []).filter((s) => s.petId === input.petId).length,
      weightPointsCount: weightPoints.length,
    },
    disclaimer:
      'Zoovio Intelligence no emite diagnósticos autónomos ni reemplaza el criterio del médico veterinario. Sus alertas señalan patrones en los registros disponibles para respaldar decisiones fundamentadas.',
  };
}
