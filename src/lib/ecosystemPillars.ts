import type { Appointment, MedicationPlan } from '../types/zoovioPet';
import type { SanitarySummaryCore } from './zoovioHealth';
import type { ClinicalFollowUp } from './intelligentContinuity';

export type EcosystemActionTarget =
  | 'memoria_historial'
  | 'memoria_permisos'
  | 'prevencion_vacunas'
  | 'prevencion_seguimiento'
  | 'colaboracion_tratamientos'
  | 'colaboracion_consulta'
  | 'colaboracion_peso';

export interface EcosystemPillarMetric {
  label: string;
  value: string;
}

export interface EcosystemPillar {
  id: 'memoria' | 'preventiva' | 'colaborativa';
  title: string;
  summary: string;
  state: 'al_dia' | 'atencion' | 'pendiente';
  stateLabel: string;
  metrics: EcosystemPillarMetric[];
  actionLabel: string;
  actionTarget: EcosystemActionTarget;
  secondaryActionLabel?: string;
  secondaryActionTarget?: EcosystemActionTarget;
}

export interface BuildEcosystemPillarsInput {
  petId: string;
  petName: string;
  todayIso: string;
  sanitarySummary?: SanitarySummaryCore;
  historyEvents?: Array<{
    date: string;
    clinic?: string;
    verified?: boolean;
    category?: string;
  }>;
  activeMedPlans?: MedicationPlan[];
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  appointments?: Appointment[];
  clinicalWeightKg?: number | null;
  latestHomeWeightKg?: number | null;
  pendingOwnerReviewsCount?: number;
  openLabsCount?: number;
  authorizedClinicsCount?: number;
  allergiesConfirmed?: boolean;
}

function pctDiff(a: number, b: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return 0;
  return Number((((b - a) / a) * 100).toFixed(1));
}

export function buildEcosystemPillars(input: BuildEcosystemPillarsInput): EcosystemPillar[] {
  const events = input.historyEvents || [];
  const totalEvents = events.length;
  const verifiedEvents = events.filter((ev) => Boolean(ev.verified)).length;
  const clinicsSet = new Set(
    events
      .map((ev) => (ev.clinic || '').trim().toLowerCase())
      .filter((name) => name.length > 0 && name !== 'registro en expediente' && name !== 'verificado por clínica')
  );
  const clinicsCount = Math.max(
    clinicsSet.size,
    input.sanitarySummary?.lastConsultationDate ? 1 : 0
  );
  const authorizedClinics =
    typeof input.authorizedClinicsCount === 'number'
      ? input.authorizedClinicsCount
      : input.sanitarySummary?.authorizedClinicsCount ?? 0;

  // Pillar 1: Memoria clínica integral
  const memoriaState: EcosystemPillar['state'] =
    totalEvents === 0
      ? 'pendiente'
      : verifiedEvents > 0 && authorizedClinics > 0
        ? 'al_dia'
        : totalEvents > 0
          ? 'atencion'
          : 'pendiente';
  const memoriaStateLabel =
    memoriaState === 'al_dia'
      ? 'Continua y autorizada'
      : memoriaState === 'atencion'
        ? 'En consolidación'
        : 'Sin registros aún';

  // Pillar 2: Inteligencia preventiva
  const overdueVaccines = input.sanitarySummary?.overdueVaccineCount ?? 0;
  const upcomingVaccines = input.sanitarySummary?.upcomingVaccineAlertsCount ?? 0;
  const petFollowUps = (input.clinicalFollowUps || []).filter((f) => f.petId === input.petId);
  const overdueControls = petFollowUps.filter((f) => f.date < input.todayIso).length;
  const upcomingControls = petFollowUps.filter((f) => f.date >= input.todayIso).length;
  const openLabs = input.openLabsCount ?? input.sanitarySummary?.pendingExamOrControlCount ?? 0;
  const preventiveUrgent = overdueVaccines + overdueControls;
  const preventiveUpcoming = upcomingVaccines + upcomingControls + openLabs;

  const preventiveState: EcosystemPillar['state'] =
    preventiveUrgent > 0
      ? 'atencion'
      : preventiveUpcoming > 0
        ? 'atencion'
        : totalEvents === 0
          ? 'pendiente'
          : 'al_dia';
  const preventiveStateLabel =
    preventiveUrgent > 0
      ? `${preventiveUrgent} seguimiento(s) vencido(s)`
      : preventiveUpcoming > 0
        ? `${preventiveUpcoming} seguimiento(s) próximo(s)`
        : totalEvents === 0
          ? 'Por configurar'
          : 'Sin vencimientos';

  // Pillar 3: Inteligencia colaborativa
  const petActiveMeds = (input.activeMedPlans || []).filter(
    (m) => m.petId === input.petId && m.status === 'activo'
  ).length;
  const pendingOwnerReviews =
    typeof input.pendingOwnerReviewsCount === 'number'
      ? input.pendingOwnerReviewsCount
      : Math.max(0, totalEvents - verifiedEvents);
  const weightGapPct =
    input.clinicalWeightKg && input.latestHomeWeightKg
      ? Math.abs(pctDiff(input.clinicalWeightKg, input.latestHomeWeightKg))
      : 0;
  const allergiesKnown =
    typeof input.allergiesConfirmed === 'boolean'
      ? input.allergiesConfirmed
      : Boolean(
          input.sanitarySummary &&
            input.sanitarySummary.allergiesStatus !== 'desconocida'
        );

  const collabAttention = !allergiesKnown || pendingOwnerReviews > 0 || weightGapPct >= 8;
  const collabState: EcosystemPillar['state'] =
    totalEvents === 0 && authorizedClinics === 0 && petActiveMeds === 0
      ? 'pendiente'
      : collabAttention
        ? 'atencion'
        : 'al_dia';
  const collabStateLabel =
    collabState === 'al_dia'
      ? 'Información coherente'
      : collabState === 'atencion'
        ? 'Requiere validación'
        : 'Sin vínculo activo';

  return [
    {
      id: 'memoria',
      title: 'Memoria clínica integral',
      summary:
        totalEvents > 0
          ? `Historia continua de ${input.petName} consolidada en orden cronológico y lista para compartir con autorización.`
          : `Registra la primera consulta, vacuna o documento para iniciar la memoria continua de ${input.petName}.`,
      state: memoriaState,
      stateLabel: memoriaStateLabel,
      metrics: [
        { label: 'Eventos', value: `${totalEvents}` },
        { label: 'Verificados', value: `${verifiedEvents}` },
        { label: 'Clínicas', value: `${clinicsCount}` },
        { label: 'Autorizaciones', value: `${authorizedClinics}` },
      ],
      actionLabel: 'Abrir historia',
      actionTarget: 'memoria_historial',
      secondaryActionLabel: 'Autorizaciones',
      secondaryActionTarget: 'memoria_permisos',
    },
    {
      id: 'preventiva',
      title: 'Inteligencia preventiva',
      summary:
        preventiveUrgent > 0
          ? `Detectamos refuerzos o controles vencidos que conviene atender oportunamente.`
          : preventiveUpcoming > 0
            ? `Hay refuerzos, exámenes o controles próximos en seguimiento activo.`
            : `Sin vencimientos críticos detectados con la información registrada hasta hoy.`,
      state: preventiveState,
      stateLabel: preventiveStateLabel,
      metrics: [
        { label: 'Vac. vencidas', value: `${overdueVaccines}` },
        { label: 'Vac. próximas', value: `${upcomingVaccines}` },
        { label: 'Controles', value: `${petFollowUps.length}` },
        { label: 'Exám./pend.', value: `${openLabs}` },
      ],
      actionLabel: 'Revisar prevención',
      actionTarget: 'prevencion_vacunas',
      secondaryActionLabel: 'Seguimiento',
      secondaryActionTarget: 'prevencion_seguimiento',
    },
    {
      id: 'colaborativa',
      title: 'Inteligencia colaborativa',
      summary: !allergiesKnown
        ? `Falta confirmar el estado de alergias para que propietario y clínica trabajen sobre datos completos.`
        : weightGapPct >= 8
          ? `El peso registrado en casa difiere ${weightGapPct}% del clínico; conviene revisarlo juntos.`
          : pendingOwnerReviews > 0
            ? `Hay ${pendingOwnerReviews} aporte(s) sin validación clínica definitiva.`
            : `Propietario y clínica comparten antecedentes verificados, tratamientos y controles coherentes.`,
      state: collabState,
      stateLabel: collabStateLabel,
      metrics: [
        { label: 'Alergias', value: allergiesKnown ? 'Confirmadas' : 'Por confirmar' },
        { label: 'Trat. activos', value: `${petActiveMeds}` },
        { label: 'Por validar', value: `${pendingOwnerReviews}` },
        { label: 'Var. peso', value: weightGapPct > 0 ? `${weightGapPct}%` : '—' },
      ],
      actionLabel: 'Ver tratamientos',
      actionTarget: 'colaboracion_tratamientos',
      secondaryActionLabel: 'Peso y bienestar',
      secondaryActionTarget: 'colaboracion_peso',
    },
  ];
}

export type ClinicalDraftFocus =
  | 'general'
  | 'seguimiento'
  | 'preventiva'
  | 'resumen_propietario';

export interface ClinicalDraftInput {
  petName: string;
  species: string;
  breed?: string;
  weightKg?: string | number | null;
  allergies?: string[];
  chiefComplaint?: string;
  currentSubjective?: string;
  currentObjective?: string;
  currentAssessment?: string;
  currentPlan?: string;
  focus: ClinicalDraftFocus;
  lastConsultation?: { title: string; date: string; followUpDate?: string };
  activeMedications?: string[];
  openLabsCount?: number;
}

export interface ClinicalDocumentationDraft {
  focus: ClinicalDraftFocus;
  antecedentsConsulted: string[];
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
  ownerSummary: string;
  validationNotice: string;
}

/**
 * Síntesis local determinista y sin costo de API para asistir la documentación
 * clínica estructurada (SOAP + resumen al propietario) usando únicamente los
 * antecedentes autorizados del paciente. No emite diagnósticos ni dosis.
 */
export function buildClinicalDocumentationDraft(
  input: ClinicalDraftInput
): ClinicalDocumentationDraft {
  const cleanAllergies = (input.allergies || []).map((a) => a.trim()).filter(Boolean);
  const cleanMeds = (input.activeMedications || []).map((m) => m.trim()).filter(Boolean);
  const weightText =
    input.weightKg !== null && input.weightKg !== undefined && String(input.weightKg).trim()
      ? `${String(input.weightKg).trim()} kg`
      : '';
  const complaint = (input.chiefComplaint || '').trim() || 'Control clínico veterinario';

  const antecedentsConsulted: string[] = [
    `Paciente: ${input.petName} (${input.species}${input.breed ? ` · ${input.breed}` : ''})`,
    cleanAllergies.length > 0
      ? `Alergias registradas: ${cleanAllergies.join(', ')}`
      : 'Alergias: sin confirmación explícita registrada',
    input.lastConsultation
      ? `Última consulta verificada: ${input.lastConsultation.title} (${input.lastConsultation.date})`
      : 'Última consulta verificada: sin registros previos visibles',
    cleanMeds.length > 0
      ? `Tratamientos activos: ${cleanMeds.join(', ')}`
      : 'Tratamientos activos: ninguno visible en este momento',
  ];
  if (typeof input.openLabsCount === 'number' && input.openLabsCount > 0) {
    antecedentsConsulted.push(`Órdenes de laboratorio abiertas: ${input.openLabsCount}`);
  }

  const focusContext =
    input.focus === 'seguimiento'
      ? 'Evaluar evolución desde la atención previa, adherencia terapéutica y respuesta clínica.'
      : input.focus === 'preventiva'
        ? 'Revisar esquema vacunal, desparasitación, condición corporal y hábitos preventivos.'
        : input.focus === 'resumen_propietario'
          ? 'Preparar comunicación clara y comprensible de hallazgos e indicaciones para el responsable.'
          : 'Recabar anamnesis completa, inicio y evolución de signos, apetito, agua y eliminación.';

  const allergyLine =
    cleanAllergies.length > 0
      ? `Tener en cuenta alergias reportadas (${cleanAllergies.join(', ')}).`
      : 'Confirmar alergias alimentarias o farmacológicas con el responsable.';

  const subjective = `[Borrador IA] Motivo referido: ${complaint}. ${focusContext} ${allergyLine}${
    input.lastConsultation
      ? ` Antecedente previo: ${input.lastConsultation.title} (${input.lastConsultation.date}).`
      : ''
  }`;

  const objective = `[Borrador IA] Examen físico por completar (${input.species}): actitud/estado general, FC, FR, temperatura, mucosas, TRC, hidratación y palpación por sistemas.${
    weightText ? ` Peso de referencia: ${weightText}.` : ' Registrar peso actual en báscula clínica.'
  }`;

  const assessment =
    input.focus === 'preventiva'
      ? '[Borrador IA] Valorar estado sanitario preventivo general y necesidades de refuerzo según edad, especie y exposición. Confirmar criterio clínico por el médico veterinario.'
      : input.focus === 'seguimiento'
        ? '[Borrador IA] Documentar evolución clínica (mejoría, estabilidad o deterioro) y confirmar si se requieren estudios complementarios. No se infiere diagnóstico automático.'
        : '[Borrador IA] Registrar hallazgos relevantes, diagnósticos diferenciales y nivel de certeza clínica tras la exploración médica. No se infiere diagnóstico automático.';

  const planLines = [
    '[Borrador IA] Plan por validar:',
    cleanMeds.length > 0
      ? `- Revisar continuidad/adherencia de: ${cleanMeds.join(', ')}.`
      : '- Definir indicaciones o tratamiento si el criterio clínico lo amerita (verificar dosis y vía).',
    typeof input.openLabsCount === 'number' && input.openLabsCount > 0
      ? `- Dar seguimiento a ${input.openLabsCount} orden(es) de laboratorio abierta(s).`
      : '- Evaluar si se requieren exámenes diagnósticos complementarios.',
    '- Indicar señales de alarma, cuidados en casa y fecha de próximo control.',
  ];
  const plan = planLines.join('\n');

  const ownerSummary = `[Borrador para propietario] Resumen de atención de ${input.petName}: motivo "${complaint}". ${
    cleanAllergies.length > 0
      ? `Recordamos las alergias registradas: ${cleanAllergies.join(', ')}. `
      : ''
  }Revisar con el médico veterinario los hallazgos del examen, las indicaciones finales y cuándo regresar a control o acudir de inmediato ante signos de alarma.`;

  return {
    focus: input.focus,
    antecedentsConsulted,
    subjective,
    objective,
    assessment,
    plan,
    ownerSummary,
    validationNotice:
      'Borrador de apoyo generado localmente sin costo de API usando solo antecedentes autorizados. Requiere revisión, edición y validación expresa del médico veterinario antes de publicarse.',
  };
}
