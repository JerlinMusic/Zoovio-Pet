import React, { useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Droplets,
  HeartPulse,
  MessageSquare,
  Plus,
  Scale,
  Utensils,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildWellnessSummaryForClinicChat,
  calculateWeightComparisonSummary,
  formatWeightInUnit,
  mergeOwnerAndVetWeights,
  parseEntryPayload,
  type NutritionLogPayload,
  type NutritionPlanPayload,
  type OwnerWeightPayload,
  type VetWeightReferencePoint,
  type WellnessLogPayload,
  type WellnessSymptomTag,
} from '../../lib/zoovioPet';
import { createFormSubmitGate, describeFormFailure, FORM_OFFLINE_MESSAGE, isFormOffline } from '../../lib/formSubmitResilience';
import type { OwnerPetEntry } from '../../types/zoovioPet';

interface PetWellnessWorkspaceProps {
  mode: 'nutricion' | 'peso_bienestar';
  petId: string;
  petName: string;
  unitSystem: 'metric' | 'imperial';
  vetWeightPoints: VetWeightReferencePoint[];
  ownerEntries: OwnerPetEntry[];
  onSaveNutritionPlan: (petId: string, payload: NutritionPlanPayload) => Promise<void>;
  onLogNutritionIntake: (
    petId: string,
    date: string,
    payload: NutritionLogPayload
  ) => Promise<void>;
  onLogOwnerWeight: (
    petId: string,
    date: string,
    payload: OwnerWeightPayload
  ) => Promise<void>;
  onLogWellnessEntry: (
    petId: string,
    date: string,
    payload: WellnessLogPayload
  ) => Promise<void>;
  onDeleteOwnerEntry: (entryId: string) => Promise<void>;
  onShareWellnessSummaryWithClinic: (summaryText: string) => Promise<void> | void;
}

const SYMPTOM_LABELS: Record<WellnessSymptomTag, string> = {
  sin_sintomas: 'Sin síntomas',
  energia_baja: 'Energía baja',
  vomito: 'Vómito',
  diarrea: 'Diarrea',
  rascado: 'Rascado / prurito',
  tos: 'Tos / estornudos',
  cojera: 'Cojera / molestia',
};

export function PetWellnessWorkspace(props: PetWellnessWorkspaceProps) {
  // In-memory drafts belong to this pet; switching pets must never transfer typed values.
  return <PetWellnessEditor key={props.petId} {...props} />;
}

function PetWellnessEditor({
  mode,
  petId,
  petName,
  unitSystem,
  vetWeightPoints,
  ownerEntries,
  onSaveNutritionPlan,
  onLogNutritionIntake,
  onLogOwnerWeight,
  onLogWellnessEntry,
  onDeleteOwnerEntry,
  onShareWellnessSummaryWithClinic,
}: PetWellnessWorkspaceProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [feedback, setFeedback] = useState('');
  const [submitGate] = useState(createFormSubmitGate);
  const planDirty = useRef(false);
  const mealRevision = useRef(0);
  const weightRevision = useRef(0);
  const wellnessRevision = useRef(0);

  const startSave = () => {
    if (submitGate.hasPending()) return undefined;
    if (isFormOffline()) {
      setFeedback(FORM_OFFLINE_MESSAGE);
      return undefined;
    }
    return submitGate.tryAcquire();
  };

  // Nutrition Plan
  const latestPlanEntry = useMemo(
    () =>
      ownerEntries
        .filter((e) => e.petId === petId && e.entryType === 'nutrition_plan')
        .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))[0] || null,
    [ownerEntries, petId]
  );

  const initialPlan = useMemo(
    () =>
      parseEntryPayload<NutritionPlanPayload>(latestPlanEntry, {
        foodBrand: '',
        foodType: 'concentrado',
        gramsPerDay: 250,
        mealsPerDay: 2,
        waterTargetMl: 600,
        restrictions: [],
        supplements: [],
        notes: '',
      }),
    [latestPlanEntry]
  );

  const [foodBrand, setFoodBrand] = useState(initialPlan.foodBrand);
  const [foodType, setFoodType] = useState<NutritionPlanPayload['foodType']>(initialPlan.foodType);
  const [gramsPerDay, setGramsPerDay] = useState(String(initialPlan.gramsPerDay || 250));
  const [mealsPerDay, setMealsPerDay] = useState(String(initialPlan.mealsPerDay || 2));
  const [waterTargetMl, setWaterTargetMl] = useState(String(initialPlan.waterTargetMl || 600));
  const [restrictionsText, setRestrictionsText] = useState(initialPlan.restrictions.join(', '));
  const [supplementsText, setSupplementsText] = useState(initialPlan.supplements.join(', '));
  const [planNotes, setPlanNotes] = useState(initialPlan.notes);
  const [savingPlan, setSavingPlan] = useState(false);

  // Daily intake log
  const [mealLabel, setMealLabel] = useState('Desayuno');
  const [gramsServed, setGramsServed] = useState('125');
  const [mealAppetite, setMealAppetite] = useState<NutritionLogPayload['appetite']>('normal');
  const [waterIntake, setWaterIntake] = useState<NutritionLogPayload['waterIntake']>('normal');
  const [mealNotes, setMealNotes] = useState('');
  const [savingMeal, setSavingMeal] = useState(false);

  // Home Weight log
  const [homeWeightInput, setHomeWeightInput] = useState('');
  const [homeWeightDate, setHomeWeightDate] = useState(todayIso);
  const [homeWeightCtx, setHomeWeightCtx] =
    useState<OwnerWeightPayload['context']>('basc_casa');
  const [homeWeightNotes, setHomeWeightNotes] = useState('');
  const [savingWeight, setSavingWeight] = useState(false);

  // Wellness Diary
  const [wellDate, setWellDate] = useState(todayIso);
  const [mood, setMood] = useState<WellnessLogPayload['mood']>('activo');
  const [appetite, setAppetite] = useState<WellnessLogPayload['appetite']>('normal');
  const [stoolQuality, setStoolQuality] = useState<WellnessLogPayload['stoolQuality']>('normal');
  const [activityMinutes, setActivityMinutes] = useState('45');
  const [sleepHours, setSleepHours] = useState('12');
  const [symptoms, setSymptoms] = useState<WellnessSymptomTag[]>(['sin_sintomas']);
  const [observation, setObservation] = useState('');
  const [symptomFilter, setSymptomFilter] = useState<'all' | WellnessSymptomTag>('all');
  const [savingWellness, setSavingWellness] = useState(false);

  React.useEffect(() => {
    if (planDirty.current) return;
    setFoodBrand(initialPlan.foodBrand);
    setFoodType(initialPlan.foodType);
    setGramsPerDay(String(initialPlan.gramsPerDay || 250));
    setMealsPerDay(String(initialPlan.mealsPerDay || 2));
    setWaterTargetMl(String(initialPlan.waterTargetMl || 600));
    setRestrictionsText(initialPlan.restrictions.join(', '));
    setSupplementsText(initialPlan.supplements.join(', '));
    setPlanNotes(initialPlan.notes);
  }, [petId, initialPlan]);

  const nutritionLogs = useMemo(
    () =>
      ownerEntries
        .filter((e) => e.petId === petId && e.entryType === 'nutrition_log')
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    [ownerEntries, petId]
  );

  const combinedWeights = useMemo(
    () =>
      mergeOwnerAndVetWeights({
        petId,
        vetPoints: vetWeightPoints,
        ownerEntries,
        unitSystem,
      }),
    [petId, vetWeightPoints, ownerEntries, unitSystem]
  );

  const weightSummary = useMemo(
    () => calculateWeightComparisonSummary(combinedWeights),
    [combinedWeights]
  );

  const chartData = useMemo(() => {
    return combinedWeights.map((pt) => ({
      date: pt.date,
      pesoClinico: pt.sourceOrigin === 'clinico_verificado' ? pt.displayWeight : null,
      pesoCasa: pt.sourceOrigin === 'aporte_propietario' ? pt.displayWeight : null,
    }));
  }, [combinedWeights]);

  const wellnessEntries = useMemo(() => {
    return ownerEntries
      .filter((e) => e.petId === petId && e.entryType === 'wellness_log')
      .map((entry) => ({
        entry,
        payload: parseEntryPayload<WellnessLogPayload>(entry, {
          mood: 'activo',
          appetite: 'normal',
          stoolQuality: 'normal',
          activityMinutes: 40,
          sleepHours: 12,
          symptoms: ['sin_sintomas'],
          observation: '',
        }),
      }))
      .sort((a, b) => b.entry.entryDate.localeCompare(a.entry.entryDate));
  }, [ownerEntries, petId]);

  const ownerWeightDelta = useMemo(() => {
    const ownerPoints = combinedWeights
      .filter((pt) => pt.sourceOrigin === 'aporte_propietario')
      .sort((a, b) => b.date.localeCompare(a.date));
    if (ownerPoints.length < 2) return null;
    const diff = Number((ownerPoints[0].displayWeight - ownerPoints[1].displayWeight).toFixed(2));
    const unit = unitSystem === 'imperial' ? 'lb' : 'kg';
    if (Math.abs(diff) < 0.01) return `Sin cambios vs. ${ownerPoints[1].date}`;
    return `${diff > 0 ? '+' : ''}${diff} ${unit} vs. ${ownerPoints[1].date}`;
  }, [combinedWeights, unitSystem]);

  const wellnessSummary = useMemo(() => {
    const latest = wellnessEntries[0] || null;
    const prev = wellnessEntries[1] || null;
    const signCount = (items: WellnessSymptomTag[]) =>
      items.filter((s) => s !== 'sin_sintomas').length;
    const latestSigns = latest ? signCount(latest.payload.symptoms) : 0;
    const prevSigns = prev ? signCount(prev.payload.symptoms) : null;
    const recent = wellnessEntries.slice(0, 7);
    const avgActivity = recent.length
      ? Math.round(
          recent.reduce((sum, item) => sum + (Number(item.payload.activityMinutes) || 0), 0) /
            recent.length
        )
      : null;
    const avgSleep = recent.length
      ? Number(
          (
            recent.reduce((sum, item) => sum + (Number(item.payload.sleepHours) || 0), 0) /
            recent.length
          ).toFixed(1)
        )
      : null;
    const withSymptomsCount = wellnessEntries.filter(
      (item) => signCount(item.payload.symptoms) > 0
    ).length;
    return {
      latest,
      latestSigns,
      signDelta: prevSigns !== null ? latestSigns - prevSigns : null,
      avgActivity,
      avgSleep,
      withSymptomsCount,
    };
  }, [wellnessEntries]);

  const filteredWellness = useMemo(() => {
    if (symptomFilter === 'all') return wellnessEntries;
    return wellnessEntries.filter((w) => w.payload.symptoms.includes(symptomFilter));
  }, [wellnessEntries, symptomFilter]);

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foodBrand.trim()) return;
    const release = startSave();
    if (!release) return;
    setSavingPlan(true);
    setFeedback('');
    try {
      await onSaveNutritionPlan(petId, {
        foodBrand: foodBrand.trim(),
        foodType,
        gramsPerDay: Math.max(10, Number(gramsPerDay) || 200),
        mealsPerDay: Math.max(1, Math.min(8, Number(mealsPerDay) || 2)),
        waterTargetMl: Math.max(50, Number(waterTargetMl) || 500),
        restrictions: restrictionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12),
        supplements: supplementsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12),
        notes: planNotes.trim(),
      });
      setFeedback(`Plan de alimentación guardado para ${petName}.`);
    } catch (err) {
      setFeedback(describeFormFailure(err, 'No se pudo guardar el plan nutricional.'));
    } finally {
      release();
      setSavingPlan(false);
    }
  };

  const handleLogMeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const release = startSave();
    if (!release) return;
    const submittedRevision = mealRevision.current;
    setSavingMeal(true);
    setFeedback('');
    try {
      await onLogNutritionIntake(petId, todayIso, {
        mealLabel,
        gramsServed: Math.max(0, Number(gramsServed) || 0),
        appetite: mealAppetite,
        waterIntake,
        notes: mealNotes.trim(),
      });
      if (mealRevision.current === submittedRevision) setMealNotes('');
      setFeedback('Ración diaria registrada.');
    } catch (err) {
      setFeedback(describeFormFailure(err, 'No se pudo registrar la toma de alimento.'));
    } finally {
      release();
      setSavingMeal(false);
    }
  };

  const handleSaveHomeWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawNum = Number(homeWeightInput.replace(',', '.'));
    if (!Number.isFinite(rawNum) || rawNum <= 0 || rawNum > 550) {
      setFeedback('Ingresa un peso válido.');
      return;
    }
    const weightKg =
      unitSystem === 'imperial' ? Number((rawNum / 2.20462).toFixed(2)) : Number(rawNum.toFixed(2));
    if (weightKg <= 0 || weightKg > 250) {
      setFeedback('El peso equivalente debe estar entre 0.1 y 250 kg.');
      return;
    }
    const release = startSave();
    if (!release) return;
    const submittedRevision = weightRevision.current;
    setSavingWeight(true);
    setFeedback('');
    try {
      await onLogOwnerWeight(petId, homeWeightDate, {
        weightKg,
        context: homeWeightCtx,
        notes: homeWeightNotes.trim(),
      });
      if (weightRevision.current === submittedRevision) {
        setHomeWeightInput('');
        setHomeWeightNotes('');
      }
      setFeedback(
        'Peso en casa guardado como seguimiento del propietario (no modifica el peso clínico verificado).'
      );
    } catch (err) {
      setFeedback(describeFormFailure(err, 'No se pudo registrar el peso en casa.'));
    } finally {
      release();
      setSavingWeight(false);
    }
  };

  const handleToggleSymptom = (tag: WellnessSymptomTag) => {
    setSymptoms((prev) => {
      if (tag === 'sin_sintomas') return ['sin_sintomas'];
      const withoutNone = prev.filter((t) => t !== 'sin_sintomas');
      if (withoutNone.includes(tag)) {
        const next = withoutNone.filter((t) => t !== tag);
        return next.length > 0 ? next : ['sin_sintomas'];
      }
      return [...withoutNone, tag];
    });
  };

  const handleSaveWellness = async (e: React.FormEvent) => {
    e.preventDefault();
    const release = startSave();
    if (!release) return;
    const submittedRevision = wellnessRevision.current;
    setSavingWellness(true);
    setFeedback('');
    try {
      await onLogWellnessEntry(petId, wellDate, {
        mood,
        appetite,
        stoolQuality,
        activityMinutes: Math.max(0, Math.min(600, Number(activityMinutes) || 0)),
        sleepHours: Math.max(0, Math.min(24, Number(sleepHours) || 0)),
        symptoms,
        observation: observation.trim(),
      });
      if (wellnessRevision.current === submittedRevision) setObservation('');
      setFeedback('Entrada del diario de bienestar guardada.');
    } catch (err) {
      setFeedback(describeFormFailure(err, 'No se pudo guardar en el diario.'));
    } finally {
      release();
      setSavingWellness(false);
    }
  };

  const handleShareSummary = async () => {
    const vetLabel = weightSummary.latestVet
      ? formatWeightInUnit(weightSummary.latestVet.weightKg, unitSystem).formatted
      : 'Sin dato clínico';
    const homeLabel = weightSummary.latestOwner
      ? formatWeightInUnit(weightSummary.latestOwner.weightKg, unitSystem).formatted
      : 'Sin registro reciente';
    const text = buildWellnessSummaryForClinicChat({
      petName,
      latestClinicalWeightLabel: vetLabel,
      latestHomeWeightLabel: homeLabel,
      nutritionPlan: initialPlan.foodBrand ? initialPlan : null,
      recentWellnessLogs: wellnessEntries.map((w) => ({
        date: w.entry.entryDate,
        payload: w.payload,
      })),
    });
    await onShareWellnessSummaryWithClinic(text);
  };

  return (
    <div className="zp-stack">
      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      {mode === 'nutricion' ? (
        <>
          <section className="card" aria-labelledby="zpNutritionTitle">
            <div className="bar">
              <div>
                <h2 id="zpNutritionTitle">
                  <Utensils size={18} aria-hidden="true" /> Alimentación y plan nutricional de {petName}
                </h2>
                <p className="muted completeness-meta">
                  Organiza tipo de alimento, raciones diarias, hidratación, restricciones e intolerancias declaradas.
                </p>
              </div>
            </div>

            <form onSubmit={(e) => void handleSavePlan(e)} onChangeCapture={() => { planDirty.current = true; }} className="zp-form-panel" aria-busy={savingPlan}>
              <h3>Plan nutricional base</h3>
              <div className="wizard-two-col">
                <label className="pp-label">
                  Alimento / marca principal *
                  <input
                    type="text"
                    className="pp-input"
                    required
                    maxLength={100}
                    placeholder="Ej. Hill's Science Diet Adult"
                    value={foodBrand}
                    onChange={(e) => setFoodBrand(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Tipo de dieta
                  <select
                    className="pp-select"
                    value={foodType}
                    onChange={(e) =>
                      setFoodType(e.target.value as NutritionPlanPayload['foodType'])
                    }
                  >
                    <option value="concentrado">Concentrado seco</option>
                    <option value="humedo">Alimento húmedo</option>
                    <option value="mixto">Mixta (seco + húmedo)</option>
                    <option value="natural_barf">Dieta natural / cocida / BARF</option>
                    <option value="dieta_prescrita">Dieta terapéutica prescrita</option>
                  </select>
                </label>
              </div>

              <div className="care-three-col">
                <label className="pp-label">
                  Ración diaria total (g)
                  <input
                    type="number"
                    className="pp-input tabular-nums"
                    min={10}
                    max={5000}
                    value={gramsPerDay}
                    onChange={(e) => setGramsPerDay(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Comidas al día
                  <input
                    type="number"
                    className="pp-input tabular-nums"
                    min={1}
                    max={8}
                    value={mealsPerDay}
                    onChange={(e) => setMealsPerDay(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Meta hidratación diaria (ml)
                  <input
                    type="number"
                    className="pp-input tabular-nums"
                    min={50}
                    max={8000}
                    value={waterTargetMl}
                    onChange={(e) => setWaterTargetMl(e.target.value)}
                  />
                </label>
              </div>

              <div className="wizard-two-col">
                <label className="pp-label">
                  Restricciones alimentarias (separadas por coma)
                  <input
                    type="text"
                    className="pp-input"
                    maxLength={200}
                    placeholder="Ej. Sin pollo, evitar lácteos"
                    value={restrictionsText}
                    onChange={(e) => setRestrictionsText(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Suplementos (separados por coma)
                  <input
                    type="text"
                    className="pp-input"
                    maxLength={200}
                    placeholder="Ej. Omega 3, condroprotector"
                    value={supplementsText}
                    onChange={(e) => setSupplementsText(e.target.value)}
                  />
                </label>
              </div>

              <label className="pp-label">
                Observaciones de horario o preparación
                <input
                  type="text"
                  className="pp-input"
                  maxLength={220}
                  placeholder="Ej. Servir con agua tibia a las 7:00 y 19:00"
                  value={planNotes}
                  onChange={(e) => setPlanNotes(e.target.value)}
                />
              </label>

              <div className="controls">
                <button type="submit" className="pp-btn" disabled={savingPlan || savingMeal || savingWeight || savingWellness}>
                  {savingPlan ? 'Guardando…' : 'Guardar plan nutricional'}
                </button>
              </div>
            </form>

            <form onSubmit={(e) => void handleLogMeal(e)} onChangeCapture={() => { mealRevision.current += 1; }} className="zp-form-panel" aria-busy={savingMeal}>
              <h3>
                <Droplets size={16} aria-hidden="true" /> Registrar comida e hidratación de hoy
              </h3>
              <div className="care-three-col">
                <label className="pp-label">
                  Momento del día
                  <select
                    className="pp-select"
                    value={mealLabel}
                    onChange={(e) => setMealLabel(e.target.value)}
                  >
                    <option value="Desayuno">Desayuno</option>
                    <option value="Almuerzo">Almuerzo / Tarde</option>
                    <option value="Cena">Cena</option>
                    <option value="Premio / Snack">Premio / Snack</option>
                  </select>
                </label>
                <label className="pp-label">
                  Cantidad servida (g)
                  <input
                    type="number"
                    className="pp-input tabular-nums"
                    min={0}
                    max={2500}
                    value={gramsServed}
                    onChange={(e) => setGramsServed(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Apetito / consumo
                  <select
                    className="pp-select"
                    value={mealAppetite}
                    onChange={(e) =>
                      setMealAppetite(e.target.value as NutritionLogPayload['appetite'])
                    }
                  >
                    <option value="normal">Normal (comió todo)</option>
                    <option value="reducido">Reducido (dejó parte)</option>
                    <option value="sin_apetito">Sin apetito</option>
                    <option value="ansioso">Muy ansioso</option>
                  </select>
                </label>
              </div>
              <div className="wizard-two-col">
                <label className="pp-label">
                  Consumo de agua
                  <select
                    className="pp-select"
                    value={waterIntake}
                    onChange={(e) =>
                      setWaterIntake(e.target.value as NutritionLogPayload['waterIntake'])
                    }
                  >
                    <option value="normal">Normal</option>
                    <option value="poca">Baja</option>
                    <option value="mucha">Elevada (polidipsia)</option>
                  </select>
                </label>
                <label className="pp-label">
                  Nota breve (opcional)
                  <input
                    type="text"
                    className="pp-input"
                    maxLength={160}
                    placeholder="Ej. Aceptó bien la mezcla húmeda"
                    value={mealNotes}
                    onChange={(e) => setMealNotes(e.target.value)}
                  />
                </label>
              </div>
              <div className="controls">
                <button type="submit" className="pp-btn alt" disabled={savingPlan || savingMeal || savingWeight || savingWellness}>
                  <Plus size={15} aria-hidden="true" />
                  {savingMeal ? 'Registrando…' : 'Registrar toma'}
                </button>
              </div>
            </form>

            <div className="zp-list">
              {nutritionLogs.length === 0 ? (
                <p className="muted">Sin registros recientes de raciones para {petName}.</p>
              ) : (
                nutritionLogs.slice(0, 8).map((entry) => {
                  const p = parseEntryPayload<NutritionLogPayload>(entry, {
                    mealLabel: 'Comida',
                    gramsServed: 0,
                    appetite: 'normal',
                    waterIntake: 'normal',
                    notes: '',
                  });
                  return (
                    <article key={entry.id} className="zp-list-row">
                      <div className="zp-list-main">
                        <strong>
                          {p.mealLabel} · {p.gramsServed} g
                        </strong>
                        <p className="muted tabular-nums">
                          {entry.entryDate} · Apetito: {p.appetite} · Agua: {p.waterIntake}
                          {p.notes ? ` · ${p.notes}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => void onDeleteOwnerEntry(entry.id)}
                      >
                        Eliminar
                      </button>
                    </article>
                  );
                })
              )}
            </div>
          </section>
        </>
      ) : (
        <>
          {/* 1. Home vs Clinical Weight Comparison (§6.11) */}
          <section className="card" aria-labelledby="zpWeightCompTitle">
            <div className="bar">
              <div>
                <h2 id="zpWeightCompTitle">
                  <Scale size={18} aria-hidden="true" /> Peso veterinario vs. seguimiento en casa
                </h2>
                <p className="muted completeness-meta">
                  El peso registrado por el propietario es informativo y se mantiene separado del peso clínico oficial de Zoovio Health.
                </p>
              </div>
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => void handleShareSummary()}
              >
                <MessageSquare size={15} aria-hidden="true" />
                Compartir resumen con clínica
              </button>
            </div>

            <div className="zp-kpi-grid">
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Último peso clínico (verificado)</span>
                <strong className="zp-kpi-value tabular-nums">
                  {weightSummary.latestVet
                    ? formatWeightInUnit(weightSummary.latestVet.weightKg, unitSystem).formatted
                    : 'Sin dato'}
                </strong>
                <span className="muted zp-kpi-sub">
                  {weightSummary.latestVet ? weightSummary.latestVet.date : 'Solo clínica veterinaria'}
                </span>
              </article>
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Último peso en casa (tutor)</span>
                <strong className="zp-kpi-value tabular-nums">
                  {weightSummary.latestOwner
                    ? formatWeightInUnit(weightSummary.latestOwner.weightKg, unitSystem).formatted
                    : 'Sin dato'}
                </strong>
                <span className="muted zp-kpi-sub">
                  {weightSummary.latestOwner
                    ? ownerWeightDelta || weightSummary.latestOwner.date
                    : 'Seguimiento en hogar'}
                </span>
              </article>
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Diferencia observada</span>
                <strong className="zp-kpi-value tabular-nums">
                  {weightSummary.deltaPercent !== null
                    ? `${weightSummary.deltaPercent > 0 ? '+' : ''}${weightSummary.deltaPercent}%`
                    : '—'}
                </strong>
                <span className="muted zp-kpi-sub">
                  {weightSummary.hasSignificantVariation
                    ? 'Variación >=10%: sugerimos comentarlo con tu veterinaria'
                    : 'Sin diagnóstico automático'}
                </span>
              </article>
            </div>

            {weightSummary.hasSignificantVariation ? (
              <div className="zp-inline-note" role="status">
                <AlertCircle size={15} aria-hidden="true" />
                <span>
                  Variación notable entre el último control clínico y el pesaje en casa. Comparte el resumen con tu clínica para evaluación presencial.
                </span>
              </div>
            ) : null}

            {chartData.length > 0 ? (
              <div className="zp-chart-wrap" role="img" aria-label="Comparativa peso clínico vs peso en casa">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={chartData} margin={{ top: 10, right: 18, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                    <YAxis
                      unit={unitSystem === 'imperial' ? ' lb' : ' kg'}
                      tick={{ fontSize: 12 }}
                      domain={['auto', 'auto']}
                    />
                    <Tooltip />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="pesoClinico"
                      name="Clínico verificado"
                      stroke="#185a47"
                      strokeWidth={2.5}
                      connectNulls
                      dot={{ r: 5 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="pesoCasa"
                      name="Casa (propietario)"
                      stroke="#c86b2d"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      connectNulls
                      dot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="muted">Registra pesajes en casa para comparar la curva frente a los controles clínicos.</p>
            )}

            <form id="zpHomeWeightForm" onSubmit={(e) => void handleSaveHomeWeight(e)} onChangeCapture={() => { weightRevision.current += 1; }} className="zp-form-panel" aria-busy={savingWeight}>
              <h3>
                <Plus size={16} aria-hidden="true" /> Registrar pesaje en casa (tutor)
              </h3>
              <div className="care-three-col">
                <label className="pp-label">
                  Peso ({unitSystem === 'imperial' ? 'lb' : 'kg'}) *
                  <input
                    type="number"
                    step="0.01"
                    min="0.1"
                    max="550"
                    className="pp-input tabular-nums"
                    required
                    placeholder={unitSystem === 'imperial' ? 'Ej. 28.5' : 'Ej. 12.9'}
                    value={homeWeightInput}
                    onChange={(e) => setHomeWeightInput(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Fecha
                  <input
                    type="date"
                    className="pp-input"
                    required
                    value={homeWeightDate}
                    onChange={(e) => setHomeWeightDate(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Origen del pesaje
                  <select
                    className="pp-select"
                    value={homeWeightCtx}
                    onChange={(e) =>
                      setHomeWeightCtx(e.target.value as OwnerWeightPayload['context'])
                    }
                  >
                    <option value="basc_casa">Báscula en casa</option>
                    <option value="basc_tienda">Báscula pet shop</option>
                    <option value="estimado">Estimado</option>
                  </select>
                </label>
              </div>
              <label className="pp-label">
                Observación (opcional)
                <input
                  type="text"
                  className="pp-input"
                  maxLength={180}
                  placeholder="Ej. Pesado antes del desayuno"
                  value={homeWeightNotes}
                  onChange={(e) => setHomeWeightNotes(e.target.value)}
                />
              </label>
              <div className="controls">
                <button type="submit" className="pp-btn" disabled={savingPlan || savingMeal || savingWeight || savingWellness}>
                  {savingWeight ? 'Guardando…' : 'Registrar peso en casa'}
                </button>
              </div>
            </form>
          </section>

          {/* 2. Daily Wellness & Symptoms Diary (§6.12) */}
          <section className="card" aria-labelledby="zpWellnessDiaryTitle">
            <div className="bar">
              <div>
                <h2 id="zpWellnessDiaryTitle">
                  <HeartPulse size={18} aria-hidden="true" /> Diario de bienestar y síntomas de {petName}
                </h2>
                <p className="muted completeness-meta">
                  Bitácora de hábitos diarios para preparar mejor la consulta veterinaria. No genera diagnósticos médicos.
                </p>
              </div>
            </div>

            <div className="zp-kpi-grid" role="group" aria-label="Indicadores del diario de bienestar">
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Último estado registrado</span>
                <strong className="zp-kpi-value">
                  {wellnessSummary.latest
                    ? wellnessSummary.latest.payload.mood === 'activo'
                      ? 'Activo'
                      : wellnessSummary.latest.payload.mood === 'tranquilo'
                        ? 'Tranquilo'
                        : wellnessSummary.latest.payload.mood === 'decaido'
                          ? 'Decaído'
                          : 'Inquieto'
                    : 'Sin dato'}
                </strong>
                <span className="muted zp-kpi-sub">
                  {wellnessSummary.latest
                    ? `${wellnessSummary.latest.entry.entryDate} · Apetito ${wellnessSummary.latest.payload.appetite}`
                    : 'Aún sin registros'}
                </span>
              </article>
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Signos activos</span>
                <strong className="zp-kpi-value tabular-nums">
                  {wellnessSummary.latest ? wellnessSummary.latestSigns : '—'}
                </strong>
                <span className="muted zp-kpi-sub tabular-nums">
                  {wellnessSummary.latest
                    ? wellnessSummary.signDelta === null
                      ? 'Primer registro'
                      : wellnessSummary.signDelta === 0
                        ? 'Sin cambios vs. anterior'
                        : `${wellnessSummary.signDelta > 0 ? '+' : ''}${wellnessSummary.signDelta} vs. registro anterior`
                    : 'Sin síntomas evaluados'}
                </span>
              </article>
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Promedio últimos 7 registros</span>
                <strong className="zp-kpi-value tabular-nums">
                  {wellnessSummary.avgActivity !== null
                    ? `${wellnessSummary.avgActivity} min`
                    : '—'}
                </strong>
                <span className="muted zp-kpi-sub tabular-nums">
                  {wellnessSummary.avgSleep !== null
                    ? `Descanso: ${wellnessSummary.avgSleep} h/día`
                    : 'Actividad y descanso'}
                </span>
              </article>
              <article className="zp-kpi-card">
                <span className="zp-kpi-label">Registros totales</span>
                <strong className="zp-kpi-value tabular-nums">{wellnessEntries.length}</strong>
                <span className="muted zp-kpi-sub tabular-nums">
                  {wellnessSummary.withSymptomsCount}{' '}
                  {wellnessSummary.withSymptomsCount === 1
                    ? 'con signos reportados'
                    : 'con signos reportados'}
                </span>
              </article>
            </div>

            <form id="zpWellnessDiaryForm" onSubmit={(e) => void handleSaveWellness(e)} onChangeCapture={() => { wellnessRevision.current += 1; }} className="zp-form-panel" aria-busy={savingWellness}>
              <h3>Nueva observación diaria</h3>
              <div className="care-three-col">
                <label className="pp-label">
                  Fecha
                  <input
                    type="date"
                    className="pp-input"
                    required
                    value={wellDate}
                    onChange={(e) => setWellDate(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Estado de ánimo / energía
                  <select
                    className="pp-select"
                    value={mood}
                    onChange={(e) => setMood(e.target.value as WellnessLogPayload['mood'])}
                  >
                    <option value="activo">Activo / normal</option>
                    <option value="tranquilo">Tranquilo</option>
                    <option value="decaido">Decaído / apático</option>
                    <option value="ansioso">Inquieto / ansioso</option>
                  </select>
                </label>
                <label className="pp-label">
                  Apetito
                  <select
                    className="pp-select"
                    value={appetite}
                    onChange={(e) =>
                      setAppetite(e.target.value as WellnessLogPayload['appetite'])
                    }
                  >
                    <option value="normal">Normal</option>
                    <option value="disminuido">Disminuido</option>
                    <option value="nulo">Rechazó comida</option>
                  </select>
                </label>
              </div>

              <div className="care-three-col">
                <label className="pp-label">
                  Heces / digestión
                  <select
                    className="pp-select"
                    value={stoolQuality}
                    onChange={(e) =>
                      setStoolQuality(e.target.value as WellnessLogPayload['stoolQuality'])
                    }
                  >
                    <option value="normal">Normales</option>
                    <option value="blanda">Blandas</option>
                    <option value="diarrea">Diarrea</option>
                    <option value="estrenimiento">Estreñimiento</option>
                  </select>
                </label>
                <label className="pp-label">
                  Actividad física (min)
                  <input
                    type="number"
                    className="pp-input tabular-nums"
                    min={0}
                    max={600}
                    value={activityMinutes}
                    onChange={(e) => setActivityMinutes(e.target.value)}
                  />
                </label>
                <label className="pp-label">
                  Horas de descanso / sueño
                  <input
                    type="number"
                    className="pp-input tabular-nums"
                    min={0}
                    max={24}
                    value={sleepHours}
                    onChange={(e) => setSleepHours(e.target.value)}
                  />
                </label>
              </div>

              <div className="zp-symptom-picker" role="group" aria-label="Signos observados">
                <span className="pp-label">Signos observados:</span>
                <div className="controls">
                  {(Object.keys(SYMPTOM_LABELS) as WellnessSymptomTag[]).map((tag) => {
                    const active = symptoms.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        className={`pp-btn ${active ? '' : 'alt'}`}
                        onClick={() => handleToggleSymptom(tag)}
                      >
                        {SYMPTOM_LABELS[tag]}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="pp-label">
                Descripción libre para la consulta (opcional)
                <textarea
                  className="pp-textarea"
                  maxLength={400}
                  placeholder="Ej. Caminó 40 minutos en la mañana, luego tomó agua normalmente."
                  value={observation}
                  onChange={(e) => setObservation(e.target.value)}
                />
              </label>

              <div className="controls">
                <button type="submit" className="pp-btn" disabled={savingPlan || savingMeal || savingWeight || savingWellness}>
                  <Activity size={15} aria-hidden="true" />
                  {savingWellness ? 'Guardando…' : 'Guardar en diario de bienestar'}
                </button>
              </div>
            </form>

            <div className="controls" role="group" aria-label="Filtrar diario por signo">
              <button
                type="button"
                className={`pp-btn ${symptomFilter === 'all' ? '' : 'alt'}`}
                onClick={() => setSymptomFilter('all')}
              >
                Todos ({wellnessEntries.length})
              </button>
              {(Object.keys(SYMPTOM_LABELS) as WellnessSymptomTag[])
                .filter((t) => t !== 'sin_sintomas')
                .map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    className={`pp-btn ${symptomFilter === tag ? '' : 'alt'}`}
                    onClick={() => setSymptomFilter(tag)}
                  >
                    {SYMPTOM_LABELS[tag]}
                  </button>
                ))}
            </div>

            <div className="zp-list">
              {filteredWellness.length === 0 ? (
                <p className="muted">No hay entradas del diario de bienestar que coincidan con el filtro.</p>
              ) : (
                filteredWellness.map(({ entry, payload }) => (
                  <article key={entry.id} className="zp-list-row">
                    <div className="zp-list-main">
                      <strong>
                        {entry.entryDate} · Ánimo {payload.mood} · Apetito {payload.appetite}
                      </strong>
                      <p className="muted tabular-nums">
                        Heces: {payload.stoolQuality} · Actividad: {payload.activityMinutes} min · Sueño:{' '}
                        {payload.sleepHours} h · Signos:{' '}
                        {payload.symptoms.map((s) => SYMPTOM_LABELS[s] || s).join(', ')}
                      </p>
                      {payload.observation ? <p className="visit-notes">{payload.observation}</p> : null}
                    </div>
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void onDeleteOwnerEntry(entry.id)}
                    >
                      Eliminar
                    </button>
                  </article>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
