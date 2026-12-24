import type {
  Appointment,
  MedicationPlan,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
} from '../types/zoovioPet.ts';
import type { TimelineEvent } from './timeline.ts';
import { buildPatientExamIntelligence } from './examIntelligence.ts';

export type PredictiveAlertCategory =
  | 'vacuna_pendiente'
  | 'control_omitido'
  | 'tratamiento_sin_seguimiento'
  | 'parametro_clinico';

export type PredictiveAlertPriority = 'alta' | 'media' | 'baja';
export type PredictiveConfidenceLevel = 'alta' | 'media' | 'baja';

export interface PredictiveAlert {
  id: string;
  category: PredictiveAlertCategory;
  categoryLabel: string;
  priority: PredictiveAlertPriority;
  title: string;
  whyGenerated: string;
  evidencePoints: string[];
  confidenceLevel: PredictiveConfidenceLevel;
  confidenceScore: number; // 0..100 derived transparently from completeness & signal strength
  confidenceBasis: string;
  recommendedAction: string;
  actionKind: 'agendar' | 'examenes' | 'historial' | 'tratamiento';
  dueDate?: string;
}

export interface PredictiveAlertsReport {
  petId: string;
  petName: string;
  generatedAtIso: string;
  alerts: PredictiveAlert[];
  counts: {
    total: number;
    highPriority: number;
    highConfidence: number;
    byCategory: Record<PredictiveAlertCategory, number>;
  };
  disclaimer: string;
}

export interface PredictiveAlertsInput {
  petId: string;
  petName: string;
  species: string;
  birthDate?: string;
  currentWeightKg?: number | null;
  chronicConditions?: string[];
  timelineEvents: TimelineEvent[];
  medicationPlans?: MedicationPlan[];
  labOrders?: VeterinaryLabOrder[];
  imagingStudies?: VeterinaryImagingStudy[];
  appointments?: Appointment[];
  todayIso?: string;
}

const DAY_MS = 86_400_000;

function parseDateMs(raw?: string): number | null {
  if (!raw) return null;
  const iso = raw.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const ms = Date.parse(`${iso}T12:00:00Z`);
  return Number.isFinite(ms) ? ms : null;
}

function diffDays(targetIso: string, todayIso: string): number | null {
  const a = parseDateMs(targetIso);
  const b = parseDateMs(todayIso);
  if (a === null || b === null) return null;
  return Math.round((a - b) / DAY_MS);
}

function confidenceFromScore(score: number): PredictiveConfidenceLevel {
  if (score >= 78) return 'alta';
  if (score >= 52) return 'media';
  return 'baja';
}

function clampScore(value: number): number {
  return Math.max(25, Math.min(98, Math.round(value)));
}

function isClinicVerified(ev: TimelineEvent): boolean {
  return (
    ev.verificationStatus === 'registro_clinico_verificado' ||
    ev.verificationStatus === 'corregido_adenda'
  );
}

function priorityRank(p: PredictiveAlertPriority): number {
  if (p === 'alta') return 0;
  if (p === 'media') return 1;
  return 2;
}

export function generatePredictiveAlerts(
  input: PredictiveAlertsInput
): PredictiveAlertsReport {
  const todayIso = input.todayIso || new Date().toISOString().slice(0, 10);
  const events = [...(input.timelineEvents || [])].filter((e) => !e.sample);
  const medPlans = (input.medicationPlans || []).filter(
    (m) => m.petId === input.petId || !m.petId
  );
  const appointments = (input.appointments || []).filter(
    (a) => a.petId === input.petId || !a.petId
  );
  const labOrders = (input.labOrders || []).filter(
    (l) => l.petId === input.petId || !l.petId
  );
  const imagingStudies = (input.imagingStudies || []).filter(
    (s) => s.petId === input.petId || !s.petId
  );

  const alerts: PredictiveAlert[] = [];

  const hasFutureAppointment = (keyword?: RegExp) =>
    appointments.some((a) => {
      if (a.status === 'cancelada') return false;
      const d = diffDays(a.requestedDate, todayIso);
      if (d === null || d < 0) return false;
      if (!keyword) return true;
      return keyword.test(`${a.reason || ''} ${a.ownerNotes || ''}`);
    });

  // 1. Vacunas pendientes (refuerzos vencidos, próximos o ausencia anual)
  const vaccineEvents = events
    .filter((e) => e.category === 'vacuna')
    .sort((a, b) => b.date.localeCompare(a.date));

  const seenVaccineTitles = new Set<string>();
  for (const vac of vaccineEvents) {
    const key = vac.title.trim().toLowerCase();
    if (!key || seenVaccineTitles.has(key)) continue;
    seenVaccineTitles.add(key);

    if (vac.followUpDate) {
      const daysUntil = diffDays(vac.followUpDate, todayIso);
      if (daysUntil !== null && daysUntil <= 30) {
        const overdue = daysUntil < 0;
        const daysAbs = Math.abs(daysUntil);
        const verified = isClinicVerified(vac);
        const booked = hasFutureAppointment(/vacun|refuerz/i);
        const score = clampScore((verified ? 88 : 66) + (overdue ? 6 : 0) - (booked ? 12 : 0));
        alerts.push({
          id: `pred_vax_${vac.sourceId}`,
          category: 'vacuna_pendiente',
          categoryLabel: 'Vacuna pendiente',
          priority: overdue ? 'alta' : daysUntil <= 10 ? 'media' : 'baja',
          title: overdue
            ? `Refuerzo vencido de ${vac.title} (${daysAbs} día${daysAbs === 1 ? '' : 's'})`
            : `Próximo refuerzo de ${vac.title} en ${daysUntil} día${daysUntil === 1 ? '' : 's'}`,
          whyGenerated: overdue
            ? `La fecha programada de refuerzo (${vac.followUpDate}) ya pasó y no existe una aplicación posterior registrada para ${vac.title}.`
            : `Según el registro de ${vac.date}, el refuerzo de ${vac.title} corresponde el ${vac.followUpDate}${booked ? ', aunque ya existe una cita futura relacionada' : ' y aún no tiene cita confirmada'}.`,
          evidencePoints: [
            `Última aplicación registrada: ${vac.date} (${vac.clinicName || 'sin clínica'})`,
            `Fecha esperada de refuerzo: ${vac.followUpDate}`,
            verified
              ? 'Fuente: registro clínico verificado por veterinaria'
              : 'Fuente: aporte del tutor pendiente de validación clínica',
          ],
          confidenceLevel: confidenceFromScore(score),
          confidenceScore: score,
          confidenceBasis: verified
            ? 'Dato exacto de refuerzo respaldado por registro clínico verificado.'
            : 'Fecha ingresada por el tutor sin validación de clínica todavía.',
          recommendedAction: overdue
            ? 'Agenda una cita de vacunación para actualizar el esquema.'
            : 'Reserva con anticipación para evitar desfases en la cobertura.',
          actionKind: 'agendar',
          dueDate: vac.followUpDate,
        });
      }
    } else {
      const daysSince = diffDays(todayIso, vac.date);
      if (daysSince !== null && daysSince >= 335) {
        const months = Math.round(daysSince / 30);
        const verified = isClinicVerified(vac);
        const score = clampScore(verified ? 70 : 52);
        alerts.push({
          id: `pred_vax_cycle_${vac.sourceId}`,
          category: 'vacuna_pendiente',
          categoryLabel: 'Vacuna pendiente',
          priority: daysSince >= 395 ? 'alta' : 'media',
          title: `Posible renovación anual de ${vac.title}`,
          whyGenerated: `Han pasado aproximadamente ${months} meses desde la última dosis de ${vac.title} (${vac.date}) y el registro no especifica fecha de próximo refuerzo.`,
          evidencePoints: [
            `Última dosis: ${vac.date}`,
            'Intervalo habitual de refuerzo para vacunas anuales: ~12 meses',
          ],
          confidenceLevel: confidenceFromScore(score),
          confidenceScore: score,
          confidenceBasis:
            'Estimación por patrón anual habitual; no hay fecha explícita de refuerzo en el expediente.',
          recommendedAction: 'Confirma con tu veterinario si corresponde aplicar refuerzo esta temporada.',
          actionKind: 'agendar',
        });
      }
    }
  }

  // 2. Controles omitidos (seguimientos vencidos o brecha larga sin consulta)
  const consultEvents = events
    .filter(
      (e) =>
        e.category === 'consulta' ||
        e.category === 'control' ||
        e.category === 'cirugia' ||
        e.category === 'hospitalizacion'
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const followUpCandidates = events
    .filter((e) => e.category !== 'vacuna' && Boolean(e.followUpDate))
    .sort((a, b) => (b.followUpDate || '').localeCompare(a.followUpDate || ''));

  const seenFollowUps = new Set<string>();
  for (const ev of followUpCandidates) {
    if (!ev.followUpDate) continue;
    const daysUntil = diffDays(ev.followUpDate, todayIso);
    if (daysUntil === null || daysUntil >= 0) continue;

    // Check if there was a consultation/control on or after the follow-up date (within 14d grace before)
    const targetMs = parseDateMs(ev.followUpDate) ?? 0;
    const resolvedLater = consultEvents.some((c) => {
      if (c.sourceId === ev.sourceId) return false;
      const cMs = parseDateMs(c.date);
      return cMs !== null && cMs >= targetMs - 14 * DAY_MS;
    });
    if (resolvedLater) continue;

    const dedupeKey = `${ev.followUpDate}_${ev.title.toLowerCase().slice(0, 24)}`;
    if (seenFollowUps.has(dedupeKey)) continue;
    seenFollowUps.add(dedupeKey);

    const overdueDays = Math.abs(daysUntil);
    const verified = isClinicVerified(ev);
    const score = clampScore((verified ? 86 : 64) + (overdueDays > 30 ? 5 : 0));
    alerts.push({
      id: `pred_ctrl_${ev.sourceId}`,
      category: 'control_omitido',
      categoryLabel: 'Control omitido',
      priority: overdueDays >= 30 ? 'alta' : 'media',
      title: `Control pendiente tras «${ev.title}» (${overdueDays} día${overdueDays === 1 ? '' : 's'} de atraso)`,
      whyGenerated: `Se indicó un seguimiento para el ${ev.followUpDate} y no se registra ninguna consulta o control posterior que lo cierre.`,
      evidencePoints: [
        `Evento origen: ${ev.title} (${ev.date})`,
        `Fecha de control omitida: ${ev.followUpDate}`,
        verified
          ? 'Indicación emitida en registro clínico verificado'
          : 'Recordatorio registrado por el tutor',
      ],
      confidenceLevel: confidenceFromScore(score),
      confidenceScore: score,
      confidenceBasis: verified
        ? 'Fecha explícita de seguimiento clínico sin evento posterior que lo resuelva.'
        : 'Basado en un registro manual; verifica si el control ocurrió en otra clínica.',
      recommendedAction: 'Agenda un control veterinario o registra la atención si ya se realizó.',
      actionKind: 'agendar',
      dueDate: ev.followUpDate,
    });
  }

  // Long care gap (no consult/control in > 180 days with chronic condition or > 365 days otherwise)
  if (consultEvents.length > 0 && !hasFutureAppointment()) {
    const lastConsult = consultEvents[0];
    const gapDays = diffDays(todayIso, lastConsult.date);
    const hasChronic = (input.chronicConditions || []).length > 0;
    const threshold = hasChronic ? 180 : 365;
    if (gapDays !== null && gapDays > threshold) {
      const months = Math.round(gapDays / 30);
      const score = clampScore(hasChronic ? 80 : 62);
      alerts.push({
        id: `pred_gap_${lastConsult.sourceId}`,
        category: 'control_omitido',
        categoryLabel: 'Control omitido',
        priority: hasChronic ? 'alta' : 'baja',
        title: `${months} meses sin control veterinario registrado`,
        whyGenerated: hasChronic
          ? `${input.petName} tiene condición(es) crónica(s) registrada(s) (${input.chronicConditions?.join(', ')}) y su último control fue el ${lastConsult.date}.`
          : `No se registran consultas ni chequeos preventivos desde el ${lastConsult.date} y no hay cita futura agendada.`,
        evidencePoints: [
          `Última atención: ${lastConsult.title} (${lastConsult.date})`,
          hasChronic
            ? 'Seguimiento recomendado para condiciones crónicas: cada 3 a 6 meses'
            : 'Chequeo preventivo general sugerido: al menos 1 vez al año',
        ],
        confidenceLevel: confidenceFromScore(score),
        confidenceScore: score,
        confidenceBasis: hasChronic
          ? 'Basado en antecedentes crónicos documentados y tiempo transcurrido desde la última consulta.'
          : 'Basado únicamente en la ausencia de registros recientes en la plataforma.',
        recommendedAction: 'Programa una revisión preventiva para actualizar peso, examen físico y vacunas.',
        actionKind: 'agendar',
      });
    }
  }

  // 3. Tratamientos sin seguimiento
  const activeMeds = medPlans.filter((m) => m.status === 'activo');
  for (const med of activeMeds) {
    const startMs = parseDateMs(med.startDate);
    const todayMs = parseDateMs(todayIso);
    if (startMs === null || todayMs === null) continue;

    const elapsedDays = Math.floor((todayMs - startMs) / DAY_MS);
    const expectedEndDays = med.durationDays > 0 ? med.durationDays : null;
    const hasPostStartConsult = consultEvents.some((c) => {
      const cMs = parseDateMs(c.date);
      return cMs !== null && cMs > startMs;
    });

    if (expectedEndDays !== null && elapsedDays > expectedEndDays + 3) {
      const overdueDays = elapsedDays - expectedEndDays;
      const score = clampScore(hasPostStartConsult ? 58 : 79);
      alerts.push({
        id: `pred_med_end_${med.id}`,
        category: 'tratamiento_sin_seguimiento',
        categoryLabel: 'Tratamiento sin seguimiento',
        priority: overdueDays >= 7 ? 'alta' : 'media',
        title: `Tratamiento activo pasado de su duración: ${med.medicationName}`,
        whyGenerated: `El plan inició el ${med.startDate} por ${med.durationDays} día(s), pero sigue marcado como activo ${overdueDays} día(s) después sin cierre clínico.`,
        evidencePoints: [
          `Dosis: ${med.dosage} · ${med.timesPerDay} vez/veces al día`,
          `Prescrito por: ${med.prescribedBy || 'No especificado'}`,
          hasPostStartConsult
            ? 'Existe una consulta posterior, pero el plan no se actualizó'
            : 'Sin control posterior registrado desde el inicio del tratamiento',
        ],
        confidenceLevel: confidenceFromScore(score),
        confidenceScore: score,
        confidenceBasis:
          'Calculado comparando la fecha de inicio, la duración indicada y el estado activo del plan.',
        recommendedAction: 'Confirma con el veterinario si el tratamiento finalizó o debe extenderse.',
        actionKind: 'tratamiento',
      });
    } else if (elapsedDays >= 21 && !hasPostStartConsult) {
      const score = clampScore(68);
      alerts.push({
        id: `pred_med_followup_${med.id}`,
        category: 'tratamiento_sin_seguimiento',
        categoryLabel: 'Tratamiento sin seguimiento',
        priority: 'media',
        title: `Seguimiento sugerido para ${med.medicationName}`,
        whyGenerated: `El tratamiento lleva ${elapsedDays} días activo desde el ${med.startDate} sin una consulta o examen de control posterior registrado.`,
        evidencePoints: [
          `Dosis actual: ${med.dosage}`,
          `Duración prevista: ${med.durationDays > 0 ? `${med.durationDays} días` : 'indefinido / continuo'}`,
        ],
        confidenceLevel: confidenceFromScore(score),
        confidenceScore: score,
        confidenceBasis: 'Basado en la duración acumulada del tratamiento sin reevaluación registrada.',
        recommendedAction: 'Agenda un control para evaluar respuesta clínica, tolerancia y necesidad de ajuste.',
        actionKind: 'tratamiento',
      });
    }
  }

  // 4. Cambios relevantes en parámetros clínicos (peso, laboratorio, imagenología, recurrencia)
  const weightPoints = events
    .filter((e) => typeof e.weightKg === 'number' && Number.isFinite(e.weightKg) && (e.weightKg || 0) > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (weightPoints.length >= 2) {
    const latest = weightPoints[weightPoints.length - 1];
    const previous = weightPoints[weightPoints.length - 2];
    const prevW = previous.weightKg as number;
    const currW = latest.weightKg as number;
    const pct = ((currW - prevW) / prevW) * 100;
    const absPct = Math.abs(pct);
    const spanDays = Math.max(1, Math.abs(diffDays(latest.date, previous.date) ?? 30));

    if (absPct >= 10 || (absPct >= 5 && spanDays <= 60)) {
      const direction = pct < 0 ? 'pérdida' : 'aumento';
      const verifiedBoth = isClinicVerified(latest) && isClinicVerified(previous);
      const score = clampScore(
        (verifiedBoth ? 86 : 68) + (absPct >= 15 ? 8 : 0) + (spanDays <= 90 ? 4 : -4)
      );
      alerts.push({
        id: `pred_weight_${latest.sourceId}`,
        category: 'parametro_clinico',
        categoryLabel: 'Parámetro clínico',
        priority: absPct >= 12 || (pct < 0 && spanDays <= 60) ? 'alta' : 'media',
        title: `${direction === 'pérdida' ? 'Pérdida' : 'Aumento'} relevante de peso (${pct > 0 ? '+' : ''}${pct.toFixed(1)}%)`,
        whyGenerated: `El peso pasó de ${prevW.toFixed(1)} kg (${previous.date}) a ${currW.toFixed(1)} kg (${latest.date}) en ${spanDays} día(s), una variación superior al umbral preventivo.`,
        evidencePoints: [
          `Medición previa: ${prevW.toFixed(1)} kg · ${previous.date}`,
          `Medición reciente: ${currW.toFixed(1)} kg · ${latest.date}`,
          `Total de registros de peso analizados: ${weightPoints.length}`,
        ],
        confidenceLevel: confidenceFromScore(score),
        confidenceScore: score,
        confidenceBasis: verifiedBoth
          ? 'Ambas mediciones provienen de registros clínicos verificados.'
          : 'Al menos una medición fue cargada manualmente; confirma con báscula veterinaria.',
        recommendedAction:
          direction === 'pérdida'
            ? 'Solicita valoración nutricional y descartar causas metabólicas o digestivas.'
            : 'Revisa plan nutricional, nivel de actividad y condición corporal con tu veterinario.',
        actionKind: 'historial',
      });
    }
  }

  // Lab trends & abnormalities from examIntelligence
  if (labOrders.length > 0 || imagingStudies.length > 0) {
    const examSummary = buildPatientExamIntelligence({
      petId: input.petId,
      petName: input.petName,
      species: input.species,
      labOrders,
      imagingStudies,
    });

    for (const series of examSummary.evolutionSeries) {
      if (series.points.length >= 2 && series.deltaPercent !== null && Math.abs(series.deltaPercent) >= 20) {
        const direction = series.deltaPercent > 0 ? 'subió' : 'bajó';
        const score = clampScore(78 + Math.min(14, series.points.length * 4));
        alerts.push({
          id: `pred_lab_trend_${series.key.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
          category: 'parametro_clinico',
          categoryLabel: 'Parámetro clínico',
          priority: series.latestStatus === 'critico' ? 'alta' : 'media',
          title: `Tendencia significativa en ${series.label} (${series.deltaPercent > 0 ? '+' : ''}${series.deltaPercent.toFixed(0)}%)`,
          whyGenerated: `El indicador ${series.label} ${direction} de forma sostenida en ${series.points.length} mediciones consecutivas, pasando de ${series.points[0].value} a ${series.latestValue} ${series.unit}.`,
          evidencePoints: series.points.slice(-3).map(
            (pt) => `${pt.date}: ${pt.value} ${series.unit} (${pt.status})`
          ),
          confidenceLevel: confidenceFromScore(score),
          confidenceScore: score,
          confidenceBasis: `Tendencia calculada sobre ${series.points.length} resultados de laboratorio del mismo paciente.`,
          recommendedAction: 'Comparte esta evolución con el veterinario tratante para valorar control o ajuste.',
          actionKind: 'examenes',
        });
      }
    }

    if (examSummary.uninterpretedLabOrders.length > 0) {
      const count = examSummary.uninterpretedLabOrders.length;
      const score = clampScore(88);
      alerts.push({
        id: 'pred_lab_uninterpreted',
        category: 'parametro_clinico',
        categoryLabel: 'Parámetro clínico',
        priority: 'alta',
        title: `${count} examen${count === 1 ? '' : 'es'} de laboratorio pendiente${count === 1 ? '' : 's'} de interpretación`,
        whyGenerated: `Se detectaron ${count} orden(es) con resultados cargados que aún no cuentan con interpretación clínica firmada.`,
        evidencePoints: examSummary.uninterpretedLabOrders.slice(0, 3).map(
          (o) => `${o.orderTitle} (${o.requestedDate})`
        ),
        confidenceLevel: confidenceFromScore(score),
        confidenceScore: score,
        confidenceBasis: 'Estado directo de la orden en el registro clínico de laboratorio.',
        recommendedAction: 'Revisa los resultados en la sección de análisis inteligente de exámenes.',
        actionKind: 'examenes',
      });
    }
  }

  // Recurring clinical keywords (e.g. >= 3 similar diagnoses/consults in 180d)
  const diagCounts = new Map<string, TimelineEvent[]>();
  const todayMs = parseDateMs(todayIso) ?? Date.now();
  for (const ev of events) {
    if (ev.category !== 'diagnostico' && ev.category !== 'consulta') continue;
    const ms = parseDateMs(ev.date);
    if (ms === null || todayMs - ms > 180 * DAY_MS) continue;
    const norm = ev.title.trim().toLowerCase().replace(/[^a-záéíóúñ0-9\s]/g, '').trim();
    if (norm.length < 5) continue;
    const arr = diagCounts.get(norm) || [];
    arr.push(ev);
    diagCounts.set(norm, arr);
  }
  for (const [key, list] of diagCounts.entries()) {
    if (list.length >= 3) {
      const score = clampScore(58 + Math.min(24, list.length * 6));
      alerts.push({
        id: `pred_recur_${key.slice(0, 20).replace(/\s+/g, '_')}`,
        category: 'parametro_clinico',
        categoryLabel: 'Parámetro clínico',
        priority: 'media',
        title: `Patrón recurrente: «${list[0].title}» (${list.length} registros en 6 meses)`,
        whyGenerated: `El mismo motivo o diagnóstico aparece ${list.length} veces en los últimos 180 días, lo que sugiere un cuadro repetitivo que merece seguimiento preventivo.`,
        evidencePoints: list.slice(0, 3).map((e) => `${e.date}: ${e.title} (${e.clinicName || 'sin clínica'})`),
        confidenceLevel: confidenceFromScore(score),
        confidenceScore: score,
        confidenceBasis: 'Frecuencia observada en títulos clínicos; confirmar con lectura completa del expediente.',
        recommendedAction: 'Revisa si conviene una interconsulta o un plan preventivo de largo plazo.',
        actionKind: 'historial',
      });
    }
  }

  alerts.sort(
    (a, b) =>
      priorityRank(a.priority) - priorityRank(b.priority) ||
      b.confidenceScore - a.confidenceScore
  );

  const byCategory: Record<PredictiveAlertCategory, number> = {
    vacuna_pendiente: 0,
    control_omitido: 0,
    tratamiento_sin_seguimiento: 0,
    parametro_clinico: 0,
  };
  for (const al of alerts) byCategory[al.category] += 1;

  return {
    petId: input.petId,
    petName: input.petName,
    generatedAtIso: new Date().toISOString(),
    alerts,
    counts: {
      total: alerts.length,
      highPriority: alerts.filter((a) => a.priority === 'alta').length,
      highConfidence: alerts.filter((a) => a.confidenceLevel === 'alta').length,
      byCategory,
    },
    disclaimer:
      'Las alertas predictivas identifican patrones preventivos en el historial para apoyar al tutor y al médico veterinario. No sustituyen una valoración clínica presencial ni emiten diagnósticos.',
  };
}
