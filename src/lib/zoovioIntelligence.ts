import { localDateIso } from './zoovioDesign';
import { parseEntryPayload, type OwnerWeightPayload, type WellnessLogPayload } from './zoovioPet';
import type {
  Appointment,
  ClinicService,
  MedicationPlan,
  OwnerPetEntry,
  PetSpecies,
  ScheduleBlockEntry,
} from '../types/zoovioPet';
import type { ClinicalFollowUp } from './intelligentContinuity';
import type { SanitarySummaryCore } from './zoovioHealth';

/* -------------------------------------------------------------------------- */
/* 1. Gemelo digital de la mascota                                            */
/* -------------------------------------------------------------------------- */

export type DigitalTwinScenarioId =
  | 'preventivo'
  | 'peso_nutricion'
  | 'seguimiento_clinico';

export type DigitalTwinHorizonDays = 30 | 90 | 180;

export type DigitalTwinTimeRange = '30d' | '90d' | '365d' | 'all';

export interface DigitalTwinClinicalPoint {
  date: string;
  weightKg: number;
  label?: string;
  clinic?: string;
}

export interface DigitalTwinEventSummary {
  id: string;
  date: string;
  title: string;
  category: 'consulta' | 'vacuna' | 'examen' | 'procedimiento' | 'tratamiento' | 'peso' | 'bienestar';
  clinic?: string;
  verified?: boolean;
}

export interface DigitalTwinTraitItem {
  label: string;
  value: string;
  isComplete: boolean;
}

export interface DigitalTwinFidelityFactor {
  id: string;
  label: string;
  met: boolean;
  detail: string;
}

export interface DigitalTwinTimelinePoint {
  date: string;
  clinicalWeightKg: number | null;
  homeWeightKg: number | null;
  wellnessScore: number | null;
  activityMinutes: number | null;
}

export interface DigitalTwinEvolutionItem {
  id: string;
  date: string;
  title: string;
  category: DigitalTwinEventSummary['category'] | 'cita';
  sourceLabel: string;
  verified: boolean;
  detail?: string;
}

export interface DigitalTwinScenario {
  id: DigitalTwinScenarioId;
  label: string;
  horizonDays: DigitalTwinHorizonDays;
  summary: string;
  focusPoints: string[];
  dataGaps: string[];
  checklist: string[];
  actionLabel: string;
  actionSection: 'prevencion' | 'peso_bienestar' | 'expediente' | 'tratamientos' | 'reservas_chat';
  disclaimer: string;
}

export interface PetDigitalTwinProfile {
  petId: string;
  petName: string;
  species: PetSpecies;
  lifeStage: string;
  ageLabel: string;
  traits: DigitalTwinTraitItem[];
  antecedents: {
    allergiesLabel: string;
    allergiesCount: number;
    chronicConditions: string[];
    permanentMedications: string[];
    lastConsultationLabel: string;
  };
  dataCompletenessScore: number;
  fidelityFactors: DigitalTwinFidelityFactor[];
  nextMissingHint: string | null;
  weightTrendLabel: string;
  weightDeltaPercent: number | null;
  weightDeltaKg: number | null;
  latestWeightKg: number | null;
  latestWeightSource: 'casa' | 'clinica' | null;
  wellnessStabilityScore: number | null;
  avgActivityMinutes: number | null;
  preventiveCoverageLabel: string;
  activeTreatmentsCount: number;
  timeline: DigitalTwinTimelinePoint[];
  fullTimeline: DigitalTwinTimelinePoint[];
  evolutionItems: DigitalTwinEvolutionItem[];
  scenarios: DigitalTwinScenario[];
  disclaimer: string;
}

export interface BuildPetDigitalTwinInput {
  petId: string;
  petName: string;
  species: PetSpecies;
  birthDate?: string;
  breed?: string;
  sex?: string;
  size?: string;
  neutered?: boolean;
  microchip?: string;
  color?: string;
  clinicalWeightKg?: number;
  latestHomeWeightKg?: number | null;
  completenessPercent: number;
  ownerEntries: OwnerPetEntry[];
  activeMedPlans: MedicationPlan[];
  sanitarySummary?: SanitarySummaryCore;
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  permanentMedications?: string[];
  clinicalWeightPoints?: DigitalTwinClinicalPoint[];
  historyEvents?: DigitalTwinEventSummary[];
  appointments?: Appointment[];
  horizonDays?: DigitalTwinHorizonDays;
  todayIso?: string;
}

function daysBetween(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso.slice(0, 10)}T12:00:00Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}/.test(value));
}

function resolveAgeAndLifeStage(
  species: PetSpecies,
  birthDate: string | undefined,
  todayIso: string
): { ageLabel: string; lifeStage: string } {
  if (!birthDate || !isIsoDate(birthDate)) {
    return { ageLabel: 'Edad pendiente', lifeStage: 'Etapa por definir' };
  }
  const days = Math.max(0, daysBetween(birthDate, todayIso));
  const years = days / 365.25;
  const ageLabel =
    years < 1
      ? `${Math.max(1, Math.round(days / 30.4))} ${Math.round(days / 30.4) === 1 ? 'mes' : 'meses'}`
      : `${Math.floor(years)} ${Math.floor(years) === 1 ? 'año' : 'años'}`;

  const normalizedSpecies = species.toLowerCase();
  const seniorThreshold = normalizedSpecies === 'gato' ? 10 : normalizedSpecies === 'perro' ? 7 : 5;
  const youngThreshold = 1;

  if (years < youngThreshold) {
    return { ageLabel, lifeStage: 'Cachorro / Juvenil' };
  }
  if (years >= seniorThreshold) {
    return { ageLabel, lifeStage: 'Senior' };
  }
  return { ageLabel, lifeStage: 'Adulto' };
}

function scoreWellnessEntry(payload: WellnessLogPayload): number {
  let score = 88;
  if (payload.mood === 'decaido') score -= 22;
  else if (payload.mood === 'ansioso') score -= 12;
  else if (payload.mood === 'tranquilo') score -= 3;
  if (payload.appetite === 'nulo') score -= 25;
  else if (payload.appetite === 'disminuido') score -= 12;
  if (payload.stoolQuality === 'diarrea') score -= 18;
  else if (payload.stoolQuality === 'blanda' || payload.stoolQuality === 'estrenimiento') score -= 8;
  const activeSigns = (payload.symptoms || []).filter((s) => s !== 'sin_sintomas').length;
  score -= activeSigns * 9;
  return Math.max(10, Math.min(100, Math.round(score)));
}

export function buildPetDigitalTwin(input: BuildPetDigitalTwinInput): PetDigitalTwinProfile {
  const todayIso = input.todayIso || localDateIso(new Date());
  const { ageLabel, lifeStage } = resolveAgeAndLifeStage(input.species, input.birthDate, todayIso);

  const petOwnerEntries = input.ownerEntries.filter((e) => e.petId === input.petId);
  const weightEntries = petOwnerEntries
    .filter((e) => e.entryType === 'owner_weight')
    .map((entry) => ({
      id: entry.id,
      date: entry.entryDate.slice(0, 10),
      weightKg: Number(
        parseEntryPayload<OwnerWeightPayload>(entry, {
          weightKg: 0,
          context: 'basc_casa',
          notes: '',
        }).weightKg
      ),
    }))
    .filter((w) => isIsoDate(w.date) && Number.isFinite(w.weightKg) && w.weightKg > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  const clinicalWeights = (input.clinicalWeightPoints || [])
    .filter((p) => isIsoDate(p.date) && Number.isFinite(p.weightKg) && p.weightKg > 0)
    .map((p) => ({
      date: p.date.slice(0, 10),
      weightKg: Number(p.weightKg.toFixed(2)),
      label: p.label,
      clinic: p.clinic,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  const wellnessEntries = petOwnerEntries
    .filter((e) => e.entryType === 'wellness_log')
    .map((entry) => ({
      id: entry.id,
      date: entry.entryDate.slice(0, 10),
      payload: parseEntryPayload<WellnessLogPayload>(entry, {
        mood: 'activo',
        appetite: 'normal',
        stoolQuality: 'normal',
        activityMinutes: 0,
        sleepHours: 0,
        symptoms: ['sin_sintomas'],
        observation: '',
      }),
    }))
    .filter((w) => isIsoDate(w.date))
    .sort((a, b) => a.date.localeCompare(b.date));

  const byDate = new Map<string, DigitalTwinTimelinePoint>();
  const ensurePoint = (date: string) => {
    const existing = byDate.get(date);
    if (existing) return existing;
    const created: DigitalTwinTimelinePoint = {
      date,
      clinicalWeightKg: null,
      homeWeightKg: null,
      wellnessScore: null,
      activityMinutes: null,
    };
    byDate.set(date, created);
    return created;
  };

  for (const cw of clinicalWeights) {
    ensurePoint(cw.date).clinicalWeightKg = cw.weightKg;
  }
  for (const w of weightEntries) {
    ensurePoint(w.date).homeWeightKg = Number(w.weightKg.toFixed(2));
  }
  for (const wl of wellnessEntries) {
    const pt = ensurePoint(wl.date);
    pt.wellnessScore = scoreWellnessEntry(wl.payload);
    if (Number.isFinite(wl.payload.activityMinutes) && wl.payload.activityMinutes > 0) {
      pt.activityMinutes = Math.round(wl.payload.activityMinutes);
    }
  }
  if (
    clinicalWeights.length === 0 &&
    input.clinicalWeightKg &&
    input.clinicalWeightKg > 0
  ) {
    ensurePoint(todayIso).clinicalWeightKg = Number(input.clinicalWeightKg.toFixed(2));
  }

  const fullTimeline = Array.from(byDate.values()).sort((a, b) => a.date.localeCompare(b.date));
  const timeline = fullTimeline.slice(-12);

  // Unified weight comparison using all chronological weight measurements
  const allWeightMeasurements = [
    ...clinicalWeights.map((w) => ({ date: w.date, weightKg: w.weightKg, source: 'clinica' as const })),
    ...weightEntries.map((w) => ({ date: w.date, weightKg: w.weightKg, source: 'casa' as const })),
  ].sort((a, b) => a.date.localeCompare(b.date));

  const latestMeasurement =
    allWeightMeasurements[allWeightMeasurements.length - 1] ??
    (input.latestHomeWeightKg && input.latestHomeWeightKg > 0
      ? { date: todayIso, weightKg: input.latestHomeWeightKg, source: 'casa' as const }
      : input.clinicalWeightKg && input.clinicalWeightKg > 0
        ? { date: todayIso, weightKg: input.clinicalWeightKg, source: 'clinica' as const }
        : null);

  const baselineWeight =
    weightEntries.length >= 2
      ? weightEntries[0].weightKg
      : allWeightMeasurements.length >= 2
        ? allWeightMeasurements[0].weightKg
        : input.clinicalWeightKg && input.clinicalWeightKg > 0 && input.latestHomeWeightKg && input.latestHomeWeightKg > 0
          ? input.clinicalWeightKg
          : null;

  const latestWeightForDelta =
    weightEntries.length >= 2
      ? weightEntries[weightEntries.length - 1].weightKg
      : latestMeasurement?.weightKg ?? null;

  let weightDeltaPercent: number | null = null;
  let weightDeltaKg: number | null = null;
  let weightTrendLabel = 'Sin suficientes pesajes';
  if (latestWeightForDelta && baselineWeight && baselineWeight > 0) {
    weightDeltaKg = Number((latestWeightForDelta - baselineWeight).toFixed(2));
    weightDeltaPercent = Number(
      (((latestWeightForDelta - baselineWeight) / baselineWeight) * 100).toFixed(1)
    );
    if (Math.abs(weightDeltaPercent) < 2) {
      weightTrendLabel = 'Peso estable';
    } else if (weightDeltaPercent > 0) {
      weightTrendLabel = `Tendencia al alza (+${weightDeltaPercent}%)`;
    } else {
      weightTrendLabel = `Tendencia a la baja (${weightDeltaPercent}%)`;
    }
  }

  const recentWellness = wellnessEntries.slice(-7);
  const recentWellnessScores = recentWellness.map((w) => scoreWellnessEntry(w.payload));
  const wellnessStabilityScore = recentWellnessScores.length
    ? Math.round(recentWellnessScores.reduce((sum, s) => sum + s, 0) / recentWellnessScores.length)
    : null;

  const activityValues = recentWellness
    .map((w) => Number(w.payload.activityMinutes))
    .filter((v) => Number.isFinite(v) && v > 0);
  const avgActivityMinutes = activityValues.length
    ? Math.round(activityValues.reduce((sum, v) => sum + v, 0) / activityValues.length)
    : null;

  const activeTreatmentsCount = input.activeMedPlans.filter(
    (m) => m.petId === input.petId && m.status === 'activo'
  ).length;

  const overdueVaccines = input.sanitarySummary?.overdueVaccineCount ?? 0;
  const upcomingVaccines = input.sanitarySummary?.upcomingVaccineAlertsCount ?? 0;
  const verifiedVaccines = input.sanitarySummary?.verifiedVaccinesCount ?? 0;
  const preventiveCoverageLabel =
    overdueVaccines > 0
      ? `${overdueVaccines} ${overdueVaccines === 1 ? 'refuerzo vencido' : 'refuerzos vencidos'}`
      : upcomingVaccines > 0
        ? `${upcomingVaccines} ${upcomingVaccines === 1 ? 'próxima vacuna' : 'próximas vacunas'}`
        : verifiedVaccines > 0
          ? `${verifiedVaccines} verificadas`
          : 'Por completar';

  const pendingFollowUps = (input.clinicalFollowUps || []).filter((f) => f.petId === input.petId);
  const dataCompletenessScore = Math.max(0, Math.min(100, Math.round(input.completenessPercent)));

  // Traits
  const cleanBreed = input.breed && input.breed !== 'Por completar' ? input.breed : '';
  const cleanMicrochip = input.microchip || input.sanitarySummary?.microchip || '';
  const traits: DigitalTwinTraitItem[] = [
    {
      label: 'Especie y raza',
      value: cleanBreed ? `${input.species} · ${cleanBreed}` : `${input.species} (raza por completar)`,
      isComplete: Boolean(cleanBreed),
    },
    {
      label: 'Sexo / esterilización',
      value: input.sex
        ? `${input.sex}${typeof input.neutered === 'boolean' ? (input.neutered ? ' · Esterilizado/a' : ' · Entero/a') : ''}`
        : 'Por completar',
      isComplete: Boolean(input.sex),
    },
    {
      label: 'Edad y etapa',
      value: `${ageLabel} · ${lifeStage}`,
      isComplete: isIsoDate(input.birthDate),
    },
    {
      label: 'Tamaño / color',
      value: [input.size, input.color].filter(Boolean).join(' · ') || 'Por completar',
      isComplete: Boolean(input.size || input.color),
    },
    {
      label: 'Microchip',
      value: cleanMicrochip ? `Registrado (${cleanMicrochip.slice(-6)})` : 'Sin registrar',
      isComplete: Boolean(cleanMicrochip),
    },
  ];

  // Antecedents
  const allergiesList = (input.allergies || []).map((a) => a.trim()).filter(Boolean);
  const allergiesLabel =
    allergiesList.length > 0
      ? allergiesList.join(', ')
      : input.noKnownAllergies
        ? 'Sin alergias conocidas reportadas'
        : input.sanitarySummary?.allergiesHeadline || 'Pendiente de confirmar';
  const chronicConditions = (input.chronicConditions || []).map((c) => c.trim()).filter(Boolean);
  const permanentMedications = (input.permanentMedications || []).map((m) => m.trim()).filter(Boolean);
  const lastConsultationLabel =
    input.sanitarySummary?.lastConsultationDate
      ? `${input.sanitarySummary.lastConsultationDate}${input.sanitarySummary.lastConsultationTitle ? ` · ${input.sanitarySummary.lastConsultationTitle}` : ''}`
      : 'Sin consulta clínica registrada';

  // Data fidelity factors (transparent explanation of how rich the twin representation is)
  const hasClinicalHistory = Boolean(
    (input.historyEvents && input.historyEvents.length > 0) ||
      clinicalWeights.length > 0 ||
      input.sanitarySummary?.lastConsultationDate
  );
  const fidelityFactors: DigitalTwinFidelityFactor[] = [
    {
      id: 'birth',
      label: 'Fecha de nacimiento',
      met: isIsoDate(input.birthDate),
      detail: isIsoDate(input.birthDate) ? `${ageLabel} (${lifeStage})` : 'Define la etapa de vida',
    },
    {
      id: 'traits',
      label: 'Características físicas',
      met: Boolean(cleanBreed),
      detail: cleanBreed || 'Falta raza o tamaño',
    },
    {
      id: 'allergies',
      label: 'Alergias y antecedentes',
      met: allergiesList.length > 0 || Boolean(input.noKnownAllergies) || chronicConditions.length > 0,
      detail: allergiesList.length > 0 ? `${allergiesList.length} alergia(s)` : input.noKnownAllergies ? 'Confirmado' : 'Sin confirmar aún',
    },
    {
      id: 'weights',
      label: 'Serie de pesos',
      met: allWeightMeasurements.length >= 2,
      detail: `${allWeightMeasurements.length} registro(s)`,
    },
    {
      id: 'wellness',
      label: 'Diario de bienestar',
      met: wellnessEntries.length >= 1,
      detail: `${wellnessEntries.length} entrada(s)`,
    },
    {
      id: 'clinical',
      label: 'Historial clínico',
      met: hasClinicalHistory,
      detail: hasClinicalHistory ? 'Vinculado' : 'Sin registros clínicos aún',
    },
  ];

  const firstMissing = fidelityFactors.find((f) => !f.met);
  const nextMissingHint = firstMissing
    ? `Para enriquecer el gemelo digital, agrega: ${firstMissing.label.toLowerCase()}.`
    : null;

  // Unified chronological evolution items (latest 10)
  const evolutionItems: DigitalTwinEvolutionItem[] = [];
  for (const ev of input.historyEvents || []) {
    if (!isIsoDate(ev.date)) continue;
    evolutionItems.push({
      id: `hist_${ev.id}`,
      date: ev.date.slice(0, 10),
      title: ev.title,
      category: ev.category,
      sourceLabel: ev.clinic || (ev.verified ? 'Verificado por clínica' : 'Registro en expediente'),
      verified: Boolean(ev.verified),
    });
  }
  for (const w of weightEntries) {
    evolutionItems.push({
      id: `wt_${w.id}`,
      date: w.date,
      title: `Pesaje en casa: ${w.weightKg.toFixed(1)} kg`,
      category: 'peso',
      sourceLabel: 'Aporte del tutor',
      verified: false,
    });
  }
  for (const wl of wellnessEntries) {
    const score = scoreWellnessEntry(wl.payload);
    const activeSymptoms = (wl.payload.symptoms || []).filter((s) => s !== 'sin_sintomas');
    evolutionItems.push({
      id: `wl_${wl.id}`,
      date: wl.date,
      title: `Diario: ánimo ${wl.payload.mood} · apetito ${wl.payload.appetite}`,
      category: 'bienestar',
      sourceLabel: `Índice ${score}/100`,
      verified: false,
      detail: activeSymptoms.length ? `Signos: ${activeSymptoms.join(', ')}` : undefined,
    });
  }
  for (const appt of input.appointments || []) {
    if (appt.petId !== input.petId || appt.status === 'cancelada') continue;
    if (!isIsoDate(appt.requestedDate)) continue;
    evolutionItems.push({
      id: `appt_${appt.id}`,
      date: appt.requestedDate.slice(0, 10),
      title: appt.reason || 'Cita veterinaria',
      category: 'cita',
      sourceLabel: `${appt.clinicName} · ${appt.status}`,
      verified: appt.status === 'completada' || appt.status === 'confirmada',
    });
  }
  evolutionItems.sort((a, b) => b.date.localeCompare(a.date));

  const disclaimer =
    'Representación orientativa construida únicamente con el historial, características y registros disponibles. No es una simulación médica ni predice enfermedades con certeza.';

  const prevHorizon: DigitalTwinHorizonDays = input.horizonDays || 90;
  const weightHorizon: DigitalTwinHorizonDays = input.horizonDays || 30;
  const clinHorizon: DigitalTwinHorizonDays = input.horizonDays || 180;

  const scenarios: DigitalTwinScenario[] = [
    {
      id: 'preventivo',
      label: 'Preventivo',
      horizonDays: prevHorizon,
      summary:
        overdueVaccines > 0
          ? `Prioriza ${overdueVaccines} refuerzo(s) pendiente(s) en los próximos ${prevHorizon} días para mantener la protección vigente.`
          : upcomingVaccines > 0
            ? `Hay ${upcomingVaccines} refuerzo(s) próximo(s) dentro de tu ventana de ${prevHorizon} días.`
            : `Sin vencimientos críticos inmediatos. Programa controles acordes a su etapa (${lifeStage}).`,
      focusPoints: [
        `Etapa vital: ${lifeStage} (${ageLabel}).`,
        `Cobertura preventiva actual: ${preventiveCoverageLabel}.`,
        lifeStage === 'Senior'
          ? 'En etapa senior suele recomendarse revisión preventiva periódica con la clínica.'
          : lifeStage === 'Cachorro / Juvenil'
            ? 'En etapa juvenil conviene seguir estrechamente vacunas, desparasitación y curva de peso.'
            : 'Mantener refuerzos anuales, control dental y desparasitación al día.',
      ],
      dataGaps: [
        ...(!isIsoDate(input.birthDate) ? ['Completar fecha de nacimiento para afinar etapa vital.'] : []),
        ...(verifiedVaccines === 0 ? ['Registrar o validar vacunas previas en el carné.'] : []),
        ...(allergiesList.length === 0 && !input.noKnownAllergies ? ['Confirmar si tiene alergias conocidas.'] : []),
      ],
      checklist: [
        'Revisar fechas de vacunas y desparasitación vigentes',
        'Anotar cualquier cambio de conducta o apetito reciente',
        'Llevar carné o documento actualizado a la clínica',
      ],
      actionLabel: 'Ir a prevención',
      actionSection: 'prevencion',
      disclaimer,
    },
    {
      id: 'peso_nutricion',
      label: 'Peso y hábitos',
      horizonDays: weightHorizon,
      summary:
        weightDeltaPercent !== null && Math.abs(weightDeltaPercent) >= 8
          ? `Se observa una variación de ${weightDeltaPercent > 0 ? '+' : ''}${weightDeltaPercent}% respecto a la referencia inicial. Conviene comentarlo con tu veterinario.`
          : `Con seguimientos cada ${weightHorizon <= 30 ? 'semana' : 'quincena'} durante ${weightHorizon} días podrás visualizar cambios reales en peso y actividad.`,
      focusPoints: [
        `Tendencia actual: ${weightTrendLabel}.`,
        avgActivityMinutes !== null
          ? `Actividad promedio reciente: ${avgActivityMinutes} min/día.`
          : 'Registra minutos de actividad diaria en el diario de bienestar.',
        allWeightMeasurements.length >= 2
          ? `Calculado sobre ${allWeightMeasurements.length} registros de peso disponibles.`
          : 'Añade al menos 2 pesajes en las mismas condiciones para comparar evolución.',
      ],
      dataGaps: [
        ...(allWeightMeasurements.length < 2 ? ['Registrar al menos 2 mediciones de peso en distintas fechas.'] : []),
        ...(wellnessEntries.length < 3 ? ['Registrar hábitos de apetito y actividad durante varios días.'] : []),
      ],
      checklist: [
        'Pesar a la mascota en horario y báscula similar',
        'Registrar apetito, agua y calidad de deposiciones',
        'Consultar ajustes de ración siempre con el veterinario',
      ],
      actionLabel: 'Registrar peso o bienestar',
      actionSection: 'peso_bienestar',
      disclaimer,
    },
    {
      id: 'seguimiento_clinico',
      label: 'Continuidad clínica',
      horizonDays: clinHorizon,
      summary:
        activeTreatmentsCount > 0 || pendingFollowUps.length > 0 || chronicConditions.length > 0
          ? `Tienes ${activeTreatmentsCount} tratamiento(s) activo(s), ${pendingFollowUps.length} control(es) indicado(s) y ${chronicConditions.length} condición(es) registrada(s).`
          : `Sin tratamientos ni controles pendientes en los registros actuales. Mantén el expediente completo para un seguimiento de ${clinHorizon} días.`,
      focusPoints: [
        `Última consulta: ${lastConsultationLabel}.`,
        chronicConditions.length > 0
          ? `Antecedentes registrados: ${chronicConditions.join(', ')}.`
          : 'Sin condiciones crónicas registradas actualmente.',
        wellnessStabilityScore !== null
          ? `Índice descriptivo del diario reciente: ${wellnessStabilityScore}/100.`
          : 'Aún no hay entradas recientes en el diario para describir estabilidad.',
      ],
      dataGaps: [
        ...(!hasClinicalHistory ? ['Subir resultados, fórmulas o resúmenes de consultas previas.'] : []),
        ...(dataCompletenessScore < 70 ? ['Completar ficha sanitaria para compartirla con tu clínica.'] : []),
      ],
      checklist: [
        'Confirmar adherencia a medicación vigente o permanente',
        'Reunir dudas e historial antes del próximo control',
        'Acudir presencialmente si surgen síntomas nuevos o urgentes',
      ],
      actionLabel: 'Ver expediente clínico',
      actionSection: 'expediente',
      disclaimer,
    },
  ];

  return {
    petId: input.petId,
    petName: input.petName,
    species: input.species,
    lifeStage,
    ageLabel,
    traits,
    antecedents: {
      allergiesLabel,
      allergiesCount: allergiesList.length,
      chronicConditions,
      permanentMedications,
      lastConsultationLabel,
    },
    dataCompletenessScore,
    fidelityFactors,
    nextMissingHint,
    weightTrendLabel,
    weightDeltaPercent,
    weightDeltaKg,
    latestWeightKg: latestMeasurement ? Number(latestMeasurement.weightKg.toFixed(2)) : null,
    latestWeightSource: latestMeasurement?.source ?? null,
    wellnessStabilityScore,
    avgActivityMinutes,
    preventiveCoverageLabel,
    activeTreatmentsCount,
    timeline,
    fullTimeline,
    evolutionItems: evolutionItems.slice(0, 12),
    scenarios,
    disclaimer,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. Alertas predictivas (con motivo y nivel de confianza)                   */
/* -------------------------------------------------------------------------- */

export type PredictiveConfidence = 'alta' | 'media' | 'baja';
export type PredictiveSeverity = 'alta' | 'media' | 'baja';

export interface PredictiveAlertItem {
  id: string;
  category: 'vacuna' | 'control' | 'tratamiento' | 'peso' | 'bienestar';
  title: string;
  reason: string;
  evidence: string;
  confidence: PredictiveConfidence;
  confidenceScore: number;
  confidenceNote: string;
  severity: PredictiveSeverity;
  actionLabel: string;
  actionSection: 'prevencion' | 'expediente' | 'tratamientos' | 'peso_bienestar' | 'reservas_chat';
}

export interface BuildPredictiveAlertsInput {
  petId: string;
  petName: string;
  clinicalWeightKg?: number;
  latestHomeWeightKg?: number | null;
  ownerEntries: OwnerPetEntry[];
  activeMedPlans: MedicationPlan[];
  sanitarySummary?: SanitarySummaryCore;
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  todayIso?: string;
}

export function buildPredictiveAlerts(input: BuildPredictiveAlertsInput): PredictiveAlertItem[] {
  const todayIso = input.todayIso || localDateIso(new Date());
  const alerts: PredictiveAlertItem[] = [];

  // 1) Vacunas vencidas / próximas
  const overdueVaccines = input.sanitarySummary?.overdueVaccineCount ?? 0;
  const upcomingVaccines = input.sanitarySummary?.upcomingVaccineAlertsCount ?? 0;
  if (overdueVaccines > 0) {
    alerts.push({
      id: `pred-vax-overdue-${input.petId}`,
      category: 'vacuna',
      title: `${overdueVaccines} ${overdueVaccines === 1 ? 'vacuna vencida' : 'vacunas vencidas'}`,
      reason: 'La fecha de refuerzo registrada ya pasó sin un nuevo evento verificado.',
      evidence: `${overdueVaccines} refuerzo(s) con vencimiento anterior a ${todayIso}.`,
      confidence: 'alta',
      confidenceScore: 94,
      confidenceNote: 'Basada en fechas explícitas del esquema sanitario.',
      severity: 'alta',
      actionLabel: 'Revisar vacunas',
      actionSection: 'prevencion',
    });
  } else if (upcomingVaccines > 0) {
    alerts.push({
      id: `pred-vax-upcoming-${input.petId}`,
      category: 'vacuna',
      title: `${upcomingVaccines} ${upcomingVaccines === 1 ? 'vacuna próxima' : 'vacunas próximas'}`,
      reason: 'El esquema preventivo indica refuerzos próximos a vencer.',
      evidence: `${upcomingVaccines} alerta(s) preventiva(s) vigente(s) en el expediente.`,
      confidence: 'alta',
      confidenceScore: 90,
      confidenceNote: 'Basada en fechas registradas del calendario de vacunación.',
      severity: 'media',
      actionLabel: 'Ver calendario preventivo',
      actionSection: 'prevencion',
    });
  }

  // 2) Controles clínicos omitidos / vencidos
  const overdueControls = (input.clinicalFollowUps || []).filter(
    (f) => f.petId === input.petId && f.date < todayIso
  );
  if (overdueControls.length > 0) {
    const oldest = overdueControls[0];
    const daysLate = daysBetween(oldest.date, todayIso);
    alerts.push({
      id: `pred-ctrl-overdue-${input.petId}`,
      category: 'control',
      title: `Control pendiente: ${oldest.title}`,
      reason: 'Hay una fecha de control indicada por la clínica que ya superó su plazo sin cierre registrado.',
      evidence: `${overdueControls.length} control(es) vencido(s); el primero hace ${daysLate} días (${oldest.date}).`,
      confidence: 'alta',
      confidenceScore: 88,
      confidenceNote: 'Basada en la indicación de seguimiento del expediente clínico.',
      severity: daysLate >= 14 ? 'alta' : 'media',
      actionLabel: 'Coordinar control',
      actionSection: 'reservas_chat',
    });
  }

  // 3) Tratamientos activos sin seguimiento reciente
  const petMeds = input.activeMedPlans.filter(
    (m) => m.petId === input.petId && m.status === 'activo'
  );
  const recentWellness = input.ownerEntries
    .filter((e) => e.petId === input.petId && e.entryType === 'wellness_log')
    .sort((a, b) => b.entryDate.localeCompare(a.entryDate));
  const latestWellnessDate = recentWellness[0]?.entryDate.slice(0, 10) || '';
  const daysSinceWellness = latestWellnessDate ? daysBetween(latestWellnessDate, todayIso) : null;

  if (petMeds.length > 0 && (daysSinceWellness === null || daysSinceWellness >= 7)) {
    alerts.push({
      id: `pred-med-followup-${input.petId}`,
      category: 'tratamiento',
      title: 'Tratamiento activo sin seguimiento reciente',
      reason: 'Existen medicamentos activos sin registros recientes de evolución en el diario de bienestar.',
      evidence:
        daysSinceWellness === null
          ? `${petMeds.length} plan(es) activo(s) y sin observaciones en el diario.`
          : `${petMeds.length} plan(es) activo(s); última observación hace ${daysSinceWellness} días.`,
      confidence: daysSinceWellness === null ? 'media' : 'alta',
      confidenceScore: daysSinceWellness === null ? 72 : 82,
      confidenceNote: 'Combina planes activos con la frecuencia de registros del hogar.',
      severity: 'media',
      actionLabel: 'Revisar tratamientos',
      actionSection: 'tratamientos',
    });
  }

  // 4) Variación relevante de peso (clínico vs casa)
  if (
    input.clinicalWeightKg &&
    input.clinicalWeightKg > 0 &&
    input.latestHomeWeightKg &&
    input.latestHomeWeightKg > 0
  ) {
    const pct = Number(
      (((input.latestHomeWeightKg - input.clinicalWeightKg) / input.clinicalWeightKg) * 100).toFixed(1)
    );
    if (Math.abs(pct) >= 8) {
      alerts.push({
        id: `pred-weight-delta-${input.petId}`,
        category: 'peso',
        title: `Variación de peso detectada (${pct > 0 ? '+' : ''}${pct}%)`,
        reason: 'El último pesaje en casa difiere significativamente del peso clínico de referencia.',
        evidence: `Clínico: ${input.clinicalWeightKg.toFixed(2)} kg vs. Casa: ${input.latestHomeWeightKg.toFixed(2)} kg.`,
        confidence: Math.abs(pct) >= 12 ? 'alta' : 'media',
        confidenceScore: Math.abs(pct) >= 12 ? 84 : 68,
        confidenceNote: 'Las diferencias entre básculas pueden influir; conviene validar en clínica.',
        severity: Math.abs(pct) >= 12 ? 'alta' : 'media',
        actionLabel: 'Revisar curva de peso',
        actionSection: 'peso_bienestar',
      });
    }
  }

  // 5) Signos repetidos en diario de bienestar
  const lastThreeLogs = recentWellness.slice(0, 3).map((entry) =>
    parseEntryPayload<WellnessLogPayload>(entry, {
      mood: 'activo',
      appetite: 'normal',
      stoolQuality: 'normal',
      activityMinutes: 0,
      sleepHours: 0,
      symptoms: ['sin_sintomas'],
      observation: '',
    })
  );
  const logsWithSigns = lastThreeLogs.filter(
    (log) => (log.symptoms || []).some((s) => s !== 'sin_sintomas') || log.appetite === 'nulo'
  );
  if (logsWithSigns.length >= 2) {
    alerts.push({
      id: `pred-wellness-pattern-${input.petId}`,
      category: 'bienestar',
      title: 'Patrón recurrente de signos en el diario',
      reason: 'Se registraron signos o pérdida de apetito en múltiples observaciones recientes.',
      evidence: `${logsWithSigns.length} de las últimas ${lastThreeLogs.length} observaciones incluyen signos.`,
      confidence: logsWithSigns.length >= 3 ? 'alta' : 'media',
      confidenceScore: logsWithSigns.length >= 3 ? 81 : 64,
      confidenceNote: 'Basada en aportes subjetivos del tutor; no constituye diagnóstico médico.',
      severity: logsWithSigns.length >= 3 ? 'alta' : 'media',
      actionLabel: 'Abrir diario de bienestar',
      actionSection: 'peso_bienestar',
    });
  }

  const severityOrder: Record<PredictiveSeverity, number> = { alta: 0, media: 1, baja: 2 };
  return alerts.sort(
    (a, b) => severityOrder[a.severity] - severityOrder[b.severity] || b.confidenceScore - a.confidenceScore
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Zoovio Analytics (BI agregado para clínicas, sin PII clínica extra)     */
/* -------------------------------------------------------------------------- */

export interface ClinicAnalyticsSpecialtyRow {
  specialty: string;
  count: number;
  completed: number;
  sharePct: number;
  completionPct: number;
}

export interface ClinicAnalyticsWeekdayRow {
  day: string;
  count: number;
}

export interface ClinicAnalyticsStatusRow {
  status: string;
  label: string;
  count: number;
}

export type AnalyticsRangeDays = 30 | 90 | 365 | 'all';

export interface ClinicAnalyticsReport {
  totalAppointments: number;
  patientsServed: number;
  returningPatientsCount: number;
  completedCount: number;
  confirmedCount: number;
  pendingCount: number;
  cancelledCount: number;
  noShowCount: number;
  completedRate: number;
  confirmationRate: number;
  cancellationRate: number;
  noShowRate: number;
  followUpRate: number;
  documentedClosureRate: number;
  activePlansCount: number;
  productivityPerDay: number;
  qualityContinuityScore: number;
  consultationsBySpecialty: ClinicAnalyticsSpecialtyRow[];
  weekdayLoad: ClinicAnalyticsWeekdayRow[];
  statusBreakdown: ClinicAnalyticsStatusRow[];
}

function classifySpecialty(reason: string): string {
  const norm = reason.toLowerCase();
  if (/vacun|refuerz|inmun/.test(norm)) return 'Vacunación';
  if (/cirug|esteriliz|castrac|quir[uú]r/.test(norm)) return 'Cirugía';
  if (/odont|dental|profilax|dient/.test(norm)) return 'Odontología';
  if (/posop|postop|retiro de punto|herida/.test(norm)) return 'Posoperatorio';
  if (/televet|teleconsulta|virtual|remoto/.test(norm)) return 'TeleVet';
  if (/lab|examen|ecograf|radiograf|diagn/.test(norm)) return 'Diagnóstico';
  if (/dermat|piel|o[ií]do|alerg/.test(norm)) return 'Dermatología';
  if (/desparasit|preventiv|ba[nñ]o/.test(norm)) return 'Preventiva';
  if (/control|seguim|revisi[oó]n/.test(norm)) return 'Control y seguimiento';
  return 'Consulta general';
}

export function buildClinicAnalytics(params: {
  appointments: Appointment[];
  activeMedPlans?: MedicationPlan[];
  todayIso?: string;
  rangeDays?: AnalyticsRangeDays;
}): ClinicAnalyticsReport {
  const todayIso = params.todayIso || localDateIso(new Date());
  const rangeDays = params.rangeDays ?? 'all';
  const appointments =
    rangeDays === 'all'
      ? params.appointments
      : params.appointments.filter((appt) => {
          if (!appt.requestedDate) return false;
          const diff = daysBetween(appt.requestedDate, todayIso);
          return diff <= rangeDays && diff >= -365;
        });
  const totalAppointments = appointments.length;

  const uniquePets = new Set<string>();
  const uniqueDates = new Set<string>();
  const visitsPerPet = new Map<string, number>();
  const specialtyMap = new Map<string, { specialty: string; count: number; completed: number }>();
  const weekdayBuckets = [0, 0, 0, 0, 0, 0, 0]; // Lun..Dom

  let completedCount = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;
  let noShowCount = 0;
  let documentedNotesCount = 0;

  for (const appt of appointments) {
    if (appt.petId) {
      uniquePets.add(appt.petId);
      visitsPerPet.set(appt.petId, (visitsPerPet.get(appt.petId) || 0) + 1);
    }
    if (appt.requestedDate) {
      uniqueDates.add(appt.requestedDate);
      const parsed = Date.parse(`${appt.requestedDate.slice(0, 10)}T12:00:00Z`);
      if (Number.isFinite(parsed)) {
        const jsDay = new Date(parsed).getUTCDay();
        weekdayBuckets[(jsDay + 6) % 7] += 1;
      }
    }

    if (appt.status === 'completada') completedCount += 1;
    else if (appt.status === 'confirmada') confirmedCount += 1;
    else if (appt.status === 'cancelada') cancelledCount += 1;
    else pendingCount += 1;

    const isPotentialNoShow =
      appt.requestedDate < todayIso &&
      appt.status !== 'completada' &&
      appt.status !== 'cancelada';
    if (isPotentialNoShow) noShowCount += 1;

    if ((appt.clinicNotes || '').trim().length > 0 || appt.status === 'completada') {
      documentedNotesCount += 1;
    }

    const specialty = classifySpecialty(appt.reason || '');
    const row = specialtyMap.get(specialty) || { specialty, count: 0, completed: 0 };
    row.count += 1;
    if (appt.status === 'completada') row.completed += 1;
    specialtyMap.set(specialty, row);
  }

  const pct = (part: number, whole: number) =>
    whole > 0 ? Math.round((part / whole) * 100) : 0;

  const petsWithFollowUp = Array.from(visitsPerPet.values()).filter((c) => c >= 2).length;
  const followUpRate = pct(petsWithFollowUp, uniquePets.size);
  const completedRate = pct(completedCount, totalAppointments);
  const confirmationRate = pct(confirmedCount + completedCount, totalAppointments);
  const cancellationRate = pct(cancelledCount, totalAppointments);
  const noShowRate = pct(noShowCount, totalAppointments);
  const productivityPerDay = uniqueDates.size
    ? Number((totalAppointments / uniqueDates.size).toFixed(1))
    : 0;

  const documentedClosureRate = pct(documentedNotesCount, totalAppointments);
  const activePlansCount = (params.activeMedPlans || []).filter((m) => m.status === 'activo').length;
  const continuityBonus = activePlansCount > 0 ? Math.min(10, Math.round(followUpRate / 10)) : 0;
  const qualityContinuityScore = totalAppointments
    ? Math.min(
        100,
        Math.round(
          documentedClosureRate * 0.45 +
            confirmationRate * 0.35 +
            (100 - noShowRate) * 0.2 +
            continuityBonus
        )
      )
    : 0;

  const consultationsBySpecialty: ClinicAnalyticsSpecialtyRow[] = Array.from(specialtyMap.values())
    .map((row) => ({
      ...row,
      sharePct: pct(row.count, totalAppointments),
      completionPct: pct(row.completed, row.count),
    }))
    .sort((a, b) => b.count - a.count);

  const dayNames = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const weekdayLoad: ClinicAnalyticsWeekdayRow[] = dayNames.map((day, idx) => ({
    day,
    count: weekdayBuckets[idx],
  }));

  const statusBreakdown: ClinicAnalyticsStatusRow[] = [
    { status: 'completada', label: 'Completadas', count: completedCount },
    { status: 'confirmada', label: 'Confirmadas', count: confirmedCount },
    { status: 'pendiente', label: 'Por confirmar', count: Math.max(0, pendingCount - noShowCount) },
    { status: 'inasistencia', label: 'Posible inasistencia', count: noShowCount },
    { status: 'cancelada', label: 'Canceladas', count: cancelledCount },
  ].filter((item) => item.count > 0);

  return {
    totalAppointments,
    patientsServed: uniquePets.size,
    returningPatientsCount: petsWithFollowUp,
    completedCount,
    confirmedCount,
    pendingCount,
    cancelledCount,
    noShowCount,
    completedRate,
    confirmationRate,
    cancellationRate,
    noShowRate,
    followUpRate,
    documentedClosureRate,
    activePlansCount,
    productivityPerDay,
    qualityContinuityScore,
    consultationsBySpecialty,
    weekdayLoad,
    statusBreakdown,
  };
}

export function buildClinicAnalyticsCsv(
  report: ClinicAnalyticsReport,
  rangeLabel: string
): string {
  const esc = (v: string | number) => {
    const s = String(v);
    const safe = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/u.test(s) ? `'${s}` : s;
    return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const rows: Array<Array<string | number>> = [
    ['seccion', 'indicador', 'valor', 'detalle'],
    ['resumen', 'rango_analizado', rangeLabel, 'Datos agregados sin PII individual'],
    ['resumen', 'pacientes_atendidos', report.patientsServed, 'Pacientes únicos'],
    ['resumen', 'total_citas', report.totalAppointments, 'Total de citas'],
    ['resumen', 'pacientes_con_seguimiento', report.returningPatientsCount, `${report.followUpRate}% del total`],
    ['resumen', 'productividad_citas_dia', report.productivityPerDay, `Confirmación ${report.confirmationRate}%`],
    ['resumen', 'citas_completadas', report.completedCount, `${report.completedRate}% del total`],
    ['resumen', 'citas_canceladas', report.cancelledCount, `${report.cancellationRate}%`],
    ['resumen', 'posibles_inasistencias', report.noShowCount, `${report.noShowRate}%`],
    ['resumen', 'cierre_documentado_pct', report.documentedClosureRate, 'Calidad asistencial'],
    ['resumen', 'planes_tratamiento_activos', report.activePlansCount, 'Continuidad terapéutica'],
    ['resumen', 'indice_calidad_continuidad', report.qualityContinuityScore, 'Escala 0-100'],
    ...report.consultationsBySpecialty.map((s) => [
      'especialidad',
      s.specialty,
      s.count,
      `${s.completed} completadas (${s.completionPct}%) · ${s.sharePct}% del total`,
    ]),
    ...report.weekdayLoad.map((d) => ['demanda_dia', d.day, d.count, 'Citas registradas']),
  ];
  return '\uFEFF' + rows.map((r) => r.map(esc).join(',')).join('\r\n');
}

/* -------------------------------------------------------------------------- */
/* 4. Agenda inteligente (duración, especialidad, inasistencias, sugerencias) */
/* -------------------------------------------------------------------------- */

export interface SmartSlotSuggestion {
  time: string;
  durationMinutes: number;
  score: number;
  reason: string;
}

export interface SmartNoShowCandidate {
  appointment: Appointment;
  daysOverdue: number;
  suggestedDate: string;
  suggestedTime: string;
  repeatNoShowCount: number;
}

export interface SmartScheduleAnalysis {
  estimatedDurationMinutes: number;
  noShowCandidates: SmartNoShowCandidate[];
  freeSlots: SmartSlotSuggestion[];
  utilizationPercent: number;
  totalBookedMinutes: number;
  freeMinutes: number;
  nextRecommendedDate: string;
}

const DEFAULT_DAILY_SLOTS = [
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '10:00',
  '10:30',
  '11:00',
  '11:30',
  '12:00',
  '14:00',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
];

export function estimateAppointmentDuration(
  specialtyOrReason: string,
  services?: ClinicService[]
): number {
  const norm = specialtyOrReason.toLowerCase();
  const matchedService = services?.find((s) =>
    s.name.toLowerCase().includes(norm) || norm.includes(s.name.toLowerCase())
  );
  if (matchedService && matchedService.durationMinutes > 0) {
    return matchedService.durationMinutes;
  }
  if (/cirug|esteriliz|quir[uú]r/.test(norm)) return 90;
  if (/odont|dental|profilax/.test(norm)) return 60;
  if (/ecograf|radiograf|diagn/.test(norm)) return 45;
  if (/vacun|refuerz|desparasit/.test(norm)) return 20;
  if (/televet|virtual|remoto/.test(norm)) return 20;
  if (/posop|postop|control/.test(norm)) return 25;
  return 30;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.slice(0, 5).split(':').map((n) => Number(n) || 0);
  return h * 60 + m;
}

function addDaysIso(isoDate: string, days: number): string {
  const ts = Date.parse(`${isoDate.slice(0, 10)}T12:00:00Z`);
  if (!Number.isFinite(ts)) return isoDate;
  return new Date(ts + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function buildSmartScheduleAnalysis(params: {
  appointments: Appointment[];
  scheduleBlocks?: ScheduleBlockEntry[];
  services?: ClinicService[];
  targetDate: string;
  specialty?: string;
  patientNeed?: 'rutina' | 'seguimiento' | 'posoperatorio' | 'urgente';
  customDurationMinutes?: number;
  preferredWindow?: 'cualquiera' | 'manana' | 'tarde';
  todayIso?: string;
}): SmartScheduleAnalysis {
  const todayIso = params.todayIso || localDateIso(new Date());
  const need = params.patientNeed || 'rutina';
  const preferredWindow = params.preferredWindow || 'cualquiera';
  const durationMinutes =
    typeof params.customDurationMinutes === 'number' && params.customDurationMinutes >= 10
      ? Math.min(240, Math.round(params.customDurationMinutes))
      : estimateAppointmentDuration(
          params.specialty || (need === 'posoperatorio' ? 'posoperatorio' : 'consulta'),
          params.services
        );

  const dayAppointments = params.appointments.filter(
    (a) =>
      a.requestedDate === params.targetDate &&
      a.status !== 'cancelada' &&
      a.status !== 'completada'
  );

  const dayBlocks = (params.scheduleBlocks || []).filter(
    (b) => b.date === params.targetDate
  );

  const occupiedRanges = [
    ...dayAppointments.map((a) => {
      const start = timeToMinutes(a.requestedTime);
      const dur = a.durationMinutes || estimateAppointmentDuration(a.reason || '', params.services);
      return { start, end: start + dur };
    }),
    ...dayBlocks.map((b) => ({
      start: timeToMinutes(b.startTime),
      end: timeToMinutes(b.endTime),
    })),
  ];

  const totalBookedMinutes = dayAppointments.reduce(
    (sum, a) =>
      sum + (a.durationMinutes || estimateAppointmentDuration(a.reason || '', params.services)),
    0
  );
  const clinicDayCapacityMinutes = 9 * 60; // 08:00–12:30 + 14:00–18:00
  const utilizationPercent = Math.min(
    100,
    Math.round((totalBookedMinutes / clinicDayCapacityMinutes) * 100)
  );
  const freeMinutes = Math.max(0, clinicDayCapacityMinutes - totalBookedMinutes);

  const freeSlots: SmartSlotSuggestion[] = [];
  for (const slotTime of DEFAULT_DAILY_SLOTS) {
    const start = timeToMinutes(slotTime);
    const end = start + durationMinutes;
    const isMorning = start < 13 * 60;
    if (preferredWindow === 'manana' && !isMorning) continue;
    if (preferredWindow === 'tarde' && isMorning) continue;

    const overlaps = occupiedRanges.some((r) => start < r.end && end > r.start);
    if (overlaps) continue;

    let score = 70;
    let reason = 'Disponible para la duración estimada';
    if (need === 'urgente' && start <= 10 * 60) {
      score += 24;
      reason = 'Prioridad temprana para atención urgente';
    } else if (need === 'posoperatorio' && start >= 9 * 60 && start <= 11 * 60 + 30) {
      score += 18;
      reason = 'Franja óptima de mañana para seguimiento posoperatorio';
    } else if (need === 'seguimiento' && start >= 14 * 60 && start <= 16 * 60) {
      score += 14;
      reason = 'Baja congestión habitual para control de seguimiento';
    } else if (occupiedRanges.some((r) => Math.abs(r.end - start) <= 15)) {
      score += 12;
      reason = 'Reduce tiempos muertos entre citas contiguas';
    }

    if (preferredWindow === 'manana' && isMorning) score += 6;
    if (preferredWindow === 'tarde' && !isMorning) score += 6;

    freeSlots.push({ time: slotTime, durationMinutes, score: Math.min(100, score), reason });
  }
  freeSlots.sort((a, b) => b.score - a.score || a.time.localeCompare(b.time));

  const nextAvailableDate = addDaysIso(
    params.targetDate < todayIso ? todayIso : params.targetDate,
    1
  );

  const overdueAppointments = params.appointments.filter(
    (a) =>
      a.requestedDate < todayIso &&
      a.status !== 'completada' &&
      a.status !== 'cancelada'
  );
  const noShowCountByPet = new Map<string, number>();
  for (const appt of overdueAppointments) {
    if (appt.petId) {
      noShowCountByPet.set(appt.petId, (noShowCountByPet.get(appt.petId) || 0) + 1);
    }
  }

  const noShowCandidates: SmartNoShowCandidate[] = overdueAppointments
    .sort((a, b) => b.requestedDate.localeCompare(a.requestedDate))
    .slice(0, 6)
    .map((appointment, idx) => ({
      appointment,
      daysOverdue: Math.max(1, daysBetween(appointment.requestedDate, todayIso)),
      suggestedDate: nextAvailableDate,
      suggestedTime: freeSlots[idx % Math.max(1, freeSlots.length)]?.time || '10:00',
      repeatNoShowCount: noShowCountByPet.get(appointment.petId) || 1,
    }));

  return {
    estimatedDurationMinutes: durationMinutes,
    noShowCandidates,
    freeSlots: freeSlots.slice(0, 6),
    utilizationPercent,
    totalBookedMinutes,
    freeMinutes,
    nextRecommendedDate: nextAvailableDate,
  };
}
