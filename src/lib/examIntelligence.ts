import type {
  LabAnalyteValue,
  PetSpecies,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
} from '../types/zoovioPet';

export type ExamFlagStatus = 'bajo' | 'normal' | 'alto' | 'critico' | 'sin_rango';

export interface VeterinaryReferenceRange {
  key: string;
  label: string;
  aliases: string[];
  unit: string;
  perro?: { min: number; max: number; criticalLow?: number; criticalHigh?: number };
  gato?: { min: number; max: number; criticalLow?: number; criticalHigh?: number };
  ownerExplanation: string;
  highHint: string;
  lowHint: string;
}

/**
 * Rangos de referencia orientativos para medicina veterinaria general.
 * Siempre deben contrastarse con los rangos del laboratorio emisor.
 */
export const VETERINARY_REFERENCE_RANGES: ReadonlyArray<VeterinaryReferenceRange> = [
  {
    key: 'hematocrito',
    label: 'Hematocrito (HCT)',
    aliases: ['hematocrito', 'hct', 'pcv'],
    unit: '%',
    perro: { min: 37, max: 55, criticalLow: 22, criticalHigh: 65 },
    gato: { min: 30, max: 45, criticalLow: 18, criticalHigh: 55 },
    ownerExplanation: 'Mide el porcentaje de glóbulos rojos que transportan oxígeno en la sangre.',
    highHint: 'Puede asociarse a deshidratación o mayor concentración sanguínea.',
    lowHint: 'Puede sugerir anemia; requiere valoración veterinaria para determinar la causa.',
  },
  {
    key: 'hemoglobina',
    label: 'Hemoglobina (HGB)',
    aliases: ['hemoglobina', 'hgb', 'hb'],
    unit: 'g/dL',
    perro: { min: 12, max: 18, criticalLow: 7, criticalHigh: 22 },
    gato: { min: 9.8, max: 15.4, criticalLow: 6, criticalHigh: 19 },
    ownerExplanation: 'Proteína de los glóbulos rojos encargada de llevar oxígeno a los tejidos.',
    highHint: 'Suele elevarse junto con el hematocrito en cuadros de deshidratación.',
    lowHint: 'Un valor bajo suele acompañar anemias y merece revisión médica.',
  },
  {
    key: 'leucocitos',
    label: 'Leucocitos (WBC)',
    aliases: ['leucocitos', 'wbc', 'globulos blancos', 'glóbulos blancos'],
    unit: 'x10³/µL',
    perro: { min: 6, max: 17, criticalLow: 2.5, criticalHigh: 35 },
    gato: { min: 5.5, max: 19.5, criticalLow: 2.5, criticalHigh: 35 },
    ownerExplanation: 'Células de defensa del sistema inmunológico.',
    highHint: 'Puede reflejar inflamación, infección, estrés o respuesta a corticoides.',
    lowHint: 'Un descenso marcado puede comprometer las defensas y exige evaluación pronta.',
  },
  {
    key: 'plaquetas',
    label: 'Plaquetas (PLT)',
    aliases: ['plaquetas', 'plt', 'trombocitos'],
    unit: 'x10³/µL',
    perro: { min: 175, max: 500, criticalLow: 50, criticalHigh: 900 },
    gato: { min: 175, max: 600, criticalLow: 50, criticalHigh: 900 },
    ownerExplanation: 'Participan en la coagulación normal para evitar sangrados.',
    highHint: 'Puede responder a inflamación o procesos reactivos.',
    lowHint: 'Valores bajos incrementan el riesgo de sangrado; validar en frotis.',
  },
  {
    key: 'glucosa',
    label: 'Glucosa',
    aliases: ['glucosa', 'glu', 'glicemia'],
    unit: 'mg/dL',
    perro: { min: 70, max: 143, criticalLow: 45, criticalHigh: 300 },
    gato: { min: 74, max: 159, criticalLow: 45, criticalHigh: 300 },
    ownerExplanation: 'Nivel de azúcar en sangre, principal fuente de energía del organismo.',
    highHint: 'En gatos el estrés puede elevarla temporalmente; persistencia amerita estudio.',
    lowHint: 'Hipoglucemia puede causar debilidad o desorientación y requiere atención.',
  },
  {
    key: 'creatinina',
    label: 'Creatinina',
    aliases: ['creatinina', 'crea', 'cre'],
    unit: 'mg/dL',
    perro: { min: 0.5, max: 1.8, criticalHigh: 4.0 },
    gato: { min: 0.8, max: 2.4, criticalHigh: 4.5 },
    ownerExplanation: 'Indicador clave de la función de filtrado de los riñones.',
    highHint: 'Puede señalar esfuerzo renal, deshidratación u obstrucción urinaria.',
    lowHint: 'Suele verse en pacientes con baja masa muscular.',
  },
  {
    key: 'urea_bun',
    label: 'Urea / BUN',
    aliases: ['urea', 'bun', 'nitrogeno ureico', 'nitrógeno ureico'],
    unit: 'mg/dL',
    perro: { min: 7, max: 27, criticalHigh: 80 },
    gato: { min: 16, max: 36, criticalHigh: 85 },
    ownerExplanation: 'Producto de desecho proteico que eliminan los riñones.',
    highHint: 'Se evalúa junto a la creatinina y el estado de hidratación.',
    lowHint: 'Puede relacionarse con dieta baja en proteína o función hepática.',
  },
  {
    key: 'alt',
    label: 'ALT (GPT)',
    aliases: ['alt', 'gpt', 'alanina aminotransferasa'],
    unit: 'U/L',
    perro: { min: 10, max: 125, criticalHigh: 500 },
    gato: { min: 12, max: 130, criticalHigh: 500 },
    ownerExplanation: 'Enzima presente principalmente en el hígado.',
    highHint: 'Indica irritación o sobrecarga hepática que el veterinario debe correlacionar.',
    lowHint: 'Generalmente sin relevancia clínica aislada.',
  },
  {
    key: 'ast',
    label: 'AST (GOT)',
    aliases: ['ast', 'got', 'aspartato aminotransferasa'],
    unit: 'U/L',
    perro: { min: 0, max: 50, criticalHigh: 250 },
    gato: { min: 0, max: 48, criticalHigh: 250 },
    ownerExplanation: 'Enzima asociada al hígado y al tejido muscular.',
    highHint: 'Puede elevarse en afecciones hepáticas o esfuerzo/lesión muscular.',
    lowHint: 'Sin relevancia clínica aislada habitual.',
  },
  {
    key: 'fosfatasa_alcalina',
    label: 'Fosfatasa Alcalina (ALP)',
    aliases: ['fosfatasa alcalina', 'alp', 'alkp', 'fa'],
    unit: 'U/L',
    perro: { min: 23, max: 212, criticalHigh: 900 },
    gato: { min: 14, max: 111, criticalHigh: 450 },
    ownerExplanation: 'Enzima relacionada con vías biliares, hígado y metabolismo óseo.',
    highHint: 'Puede elevarse por medicación, cachorros en crecimiento o colestasis.',
    lowHint: 'Sin relevancia clínica aislada habitual.',
  },
  {
    key: 'proteinas_totales',
    label: 'Proteínas totales (TP)',
    aliases: ['proteinas totales', 'proteínas totales', 'tp'],
    unit: 'g/dL',
    perro: { min: 5.2, max: 8.2, criticalLow: 3.5, criticalHigh: 10.5 },
    gato: { min: 5.7, max: 8.9, criticalLow: 4.0, criticalHigh: 11.0 },
    ownerExplanation: 'Suma de las principales proteínas circulantes (albúmina y globulinas).',
    highHint: 'Frecuente en deshidratación o procesos inflamatorios.',
    lowHint: 'Puede asociarse a pérdidas digestivas, renales o nutricionales.',
  },
  {
    key: 'albumina',
    label: 'Albúmina (ALB)',
    aliases: ['albumina', 'albúmina', 'alb'],
    unit: 'g/dL',
    perro: { min: 2.3, max: 4.0, criticalLow: 1.5 },
    gato: { min: 2.3, max: 3.9, criticalLow: 1.5 },
    ownerExplanation: 'Proteína producida por el hígado que ayuda a mantener el líquido en los vasos.',
    highHint: 'Suele sugerir deshidratación.',
    lowHint: 'Un descenso importante requiere descartar pérdidas renales, intestinales o hepáticas.',
  },
  {
    key: 'potasio',
    label: 'Potasio (K+)',
    aliases: ['potasio', 'k+', 'k'],
    unit: 'mmol/L',
    perro: { min: 3.5, max: 5.8, criticalLow: 2.5, criticalHigh: 6.8 },
    gato: { min: 3.5, max: 5.8, criticalLow: 2.5, criticalHigh: 6.8 },
    ownerExplanation: 'Electrolito esencial para la función muscular y el ritmo cardíaco.',
    highHint: 'Elevaciones marcadas pueden alterar el corazón y requieren atención urgente.',
    lowHint: 'Niveles bajos pueden causar debilidad muscular.',
  },
  {
    key: 'sodio',
    label: 'Sodio (Na+)',
    aliases: ['sodio', 'na+', 'na'],
    unit: 'mmol/L',
    perro: { min: 144, max: 160, criticalLow: 125, criticalHigh: 175 },
    gato: { min: 150, max: 165, criticalLow: 130, criticalHigh: 180 },
    ownerExplanation: 'Electrolito principal que regula la hidratación celular.',
    highHint: 'Puede relacionarse con déficit de agua o pérdida de líquidos.',
    lowHint: 'Suele requerir evaluación de hidratación y función renal/hormonal.',
  },
];

function normalizeKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+]+/g, ' ')
    .trim();
}

export function parseNumericAnalyteValue(raw: string): number | null {
  if (!raw) return null;
  const cleaned = String(raw).replace(',', '.').match(/-?\d+(?:\.\d+)?/);
  if (!cleaned) return null;
  const num = Number(cleaned[0]);
  return Number.isFinite(num) ? num : null;
}

export function parseCustomReferenceRange(raw?: string): { min?: number; max?: number } | null {
  if (!raw) return null;
  const normalized = String(raw).replace(',', '.');
  const rangeMatch = normalized.match(/(-?\d+(?:\.\d+)?)\s*[-–aA]\s*(-?\d+(?:\.\d+)?)/);
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Number(rangeMatch[2]);
    if (Number.isFinite(min) && Number.isFinite(max) && max >= min) {
      return { min, max };
    }
  }
  const lessMatch = normalized.match(/<\s*(-?\d+(?:\.\d+)?)/);
  if (lessMatch) {
    const max = Number(lessMatch[1]);
    if (Number.isFinite(max)) return { max };
  }
  return null;
}

export function findReferenceRange(analyteName: string): VeterinaryReferenceRange | null {
  const norm = normalizeKey(analyteName);
  if (!norm) return null;
  for (const ref of VETERINARY_REFERENCE_RANGES) {
    if (normalizeKey(ref.label) === norm) return ref;
    if (ref.aliases.some((alias) => norm === normalizeKey(alias) || norm.includes(normalizeKey(alias)))) {
      return ref;
    }
  }
  return null;
}

export function evaluateAnalyteAgainstReference(params: {
  analyte: LabAnalyteValue;
  species: PetSpecies | string;
}): {
  status: ExamFlagStatus;
  numericValue: number | null;
  referenceLabel: string;
  referenceMin: number | null;
  referenceMax: number | null;
  source: 'rango_orden' | 'referencia_especie' | 'bandera_lab' | 'sin_referencia';
  matchedRange: VeterinaryReferenceRange | null;
  note: string;
} {
  const { analyte, species } = params;
  const numericValue = parseNumericAnalyteValue(analyte.value);
  const matchedRange = findReferenceRange(analyte.analyte);
  const speciesKey = normalizeKey(String(species || '')).includes('gato') || normalizeKey(String(species || '')).includes('felin')
    ? 'gato'
    : 'perro';
  const speciesBounds = matchedRange?.[speciesKey];
  const customBounds = parseCustomReferenceRange(analyte.referenceRange);

  const effectiveMin = customBounds?.min ?? speciesBounds?.min ?? null;
  const effectiveMax = customBounds?.max ?? speciesBounds?.max ?? null;
  const referenceLabel =
    analyte.referenceRange?.trim() ||
    (speciesBounds ? `${speciesBounds.min} - ${speciesBounds.max} ${matchedRange?.unit || ''}`.trim() : 'No especificado');
  const source: 'rango_orden' | 'referencia_especie' | 'bandera_lab' | 'sin_referencia' =
    customBounds ? 'rango_orden' : speciesBounds ? 'referencia_especie' : analyte.flag ? 'bandera_lab' : 'sin_referencia';

  // Preserve explicit critical flag set by the lab/vet
  if (analyte.flag === 'critico') {
    return {
      status: 'critico',
      numericValue,
      referenceLabel,
      referenceMin: effectiveMin,
      referenceMax: effectiveMax,
      source,
      matchedRange,
      note: 'Marcado como valor crítico; requiere revisión veterinaria inmediata.',
    };
  }

  if (numericValue !== null && (effectiveMin !== null || effectiveMax !== null)) {
    if (
      (speciesBounds?.criticalLow !== undefined && numericValue <= speciesBounds.criticalLow) ||
      (speciesBounds?.criticalHigh !== undefined && numericValue >= speciesBounds.criticalHigh)
    ) {
      return {
        status: 'critico',
        numericValue,
        referenceLabel,
        referenceMin: effectiveMin,
        referenceMax: effectiveMax,
        source,
        matchedRange,
        note: numericValue <= (speciesBounds?.criticalLow ?? -Infinity)
          ? matchedRange?.lowHint || 'Valor muy por debajo del rango esperado.'
          : matchedRange?.highHint || 'Valor muy por encima del rango esperado.',
      };
    }
    if (effectiveMin !== null && numericValue < effectiveMin) {
      return {
        status: 'bajo',
        numericValue,
        referenceLabel,
        referenceMin: effectiveMin,
        referenceMax: effectiveMax,
        source,
        matchedRange,
        note: matchedRange?.lowHint || 'Por debajo del rango de referencia.',
      };
    }
    if (effectiveMax !== null && numericValue > effectiveMax) {
      return {
        status: 'alto',
        numericValue,
        referenceLabel,
        referenceMin: effectiveMin,
        referenceMax: effectiveMax,
        source,
        matchedRange,
        note: matchedRange?.highHint || 'Por encima del rango de referencia.',
      };
    }
    return {
      status: 'normal',
      numericValue,
      referenceLabel,
      referenceMin: effectiveMin,
      referenceMax: effectiveMax,
      source,
      matchedRange,
      note: 'Dentro del rango de referencia evaluado.',
    };
  }

  if (analyte.flag === 'alto' || analyte.flag === 'bajo' || analyte.flag === 'normal') {
    return {
      status: analyte.flag,
      numericValue,
      referenceLabel,
      referenceMin: effectiveMin,
      referenceMax: effectiveMax,
      source,
      matchedRange,
      note:
        analyte.flag === 'normal'
          ? 'Reportado dentro del rango habitual.'
          : analyte.flag === 'alto'
          ? matchedRange?.highHint || 'Reportado por encima del rango.'
          : matchedRange?.lowHint || 'Reportado por debajo del rango.',
    };
  }

  return {
    status: 'sin_rango',
    numericValue,
    referenceLabel,
    referenceMin: null,
    referenceMax: null,
    source: 'sin_referencia',
    matchedRange,
    note: 'Sin rango de referencia automático; validar con el informe original.',
  };
}

export interface EvaluatedAnalyteItem {
  orderId: string;
  orderTitle: string;
  date: string;
  analyte: string;
  value: string;
  numericValue: number | null;
  unit: string;
  referenceLabel: string;
  referenceMin: number | null;
  referenceMax: number | null;
  status: ExamFlagStatus;
  source: string;
  ownerExplanation: string;
  note: string;
}

export interface AnalyteEvolutionSeries {
  key: string;
  label: string;
  unit: string;
  referenceMin: number | null;
  referenceMax: number | null;
  latestValue: number;
  previousValue: number | null;
  deltaPercent: number | null;
  trend: 'estable' | 'ascendente' | 'descendente';
  latestStatus: ExamFlagStatus;
  points: Array<{
    date: string;
    value: number;
    status: ExamFlagStatus;
    orderTitle: string;
  }>;
}

export interface PatientExamIntelligenceSummary {
  petId: string;
  petName: string;
  species: string;
  totalLabOrders: number;
  totalImagingStudies: number;
  evaluatedAnalytes: EvaluatedAnalyteItem[];
  flaggedForReview: EvaluatedAnalyteItem[];
  uninterpretedLabOrders: VeterinaryLabOrder[];
  evolutionSeries: AnalyteEvolutionSeries[];
  imagingHighlights: Array<{
    id: string;
    date: string;
    modality: string;
    region: string;
    impression: string;
    needsReview: boolean;
  }>;
  ownerSummary: string;
  vetSummary: string;
  disclaimer: string;
}

const IMAGING_REVIEW_KEYWORDS =
  /efusion|efusión|masa|nodulo|nódulo|fractura|cardiomegal|consolid|opacidad|liquido|líquido|calculo|cálculo|obstrucc|dilatac|hallazgo anormal|sospech|derrame|tumor|inflamaci/i;

export function buildPatientExamIntelligence(params: {
  petId: string;
  petName: string;
  species: PetSpecies | string;
  labOrders: VeterinaryLabOrder[];
  imagingStudies: VeterinaryImagingStudy[];
}): PatientExamIntelligenceSummary {
  const petLabs = [...params.labOrders]
    .filter((o) => o.petId === params.petId)
    .sort((a, b) => a.requestedDate.localeCompare(b.requestedDate));
  const petImaging = [...params.imagingStudies]
    .filter((s) => s.petId === params.petId)
    .sort((a, b) => b.studyDate.localeCompare(a.studyDate));

  const evaluatedAnalytes: EvaluatedAnalyteItem[] = [];
  const seriesMap = new Map<
    string,
    {
      label: string;
      unit: string;
      referenceMin: number | null;
      referenceMax: number | null;
      points: AnalyteEvolutionSeries['points'];
    }
  >();

  for (const order of petLabs) {
    for (const row of order.results || []) {
      const evaluated = evaluateAnalyteAgainstReference({ analyte: row, species: params.species });
      const item: EvaluatedAnalyteItem = {
        orderId: order.id,
        orderTitle: order.orderTitle,
        date: order.requestedDate,
        analyte: row.analyte,
        value: row.value,
        numericValue: evaluated.numericValue,
        unit: row.unit || evaluated.matchedRange?.unit || '',
        referenceLabel: evaluated.referenceLabel,
        referenceMin: evaluated.referenceMin,
        referenceMax: evaluated.referenceMax,
        status: evaluated.status,
        source: evaluated.source,
        ownerExplanation:
          evaluated.matchedRange?.ownerExplanation ||
          'Indicador de laboratorio evaluado dentro del contexto clínico del paciente.',
        note: evaluated.note,
      };
      evaluatedAnalytes.push(item);

      if (evaluated.numericValue !== null) {
        const sKey = evaluated.matchedRange?.key || normalizeKey(row.analyte);
        const existing = seriesMap.get(sKey) || {
          label: evaluated.matchedRange?.label || row.analyte,
          unit: item.unit,
          referenceMin: evaluated.referenceMin,
          referenceMax: evaluated.referenceMax,
          points: [],
        };
        existing.points.push({
          date: order.requestedDate,
          value: evaluated.numericValue,
          status: evaluated.status,
          orderTitle: order.orderTitle,
        });
        seriesMap.set(sKey, existing);
      }
    }
  }

  const evolutionSeries: AnalyteEvolutionSeries[] = Array.from(seriesMap.entries())
    .map(([key, entry]) => {
      const sorted = [...entry.points].sort((a, b) => a.date.localeCompare(b.date));
      const latest = sorted[sorted.length - 1];
      const prev = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
      const deltaPercent =
        prev && prev.value !== 0
          ? Number((((latest.value - prev.value) / Math.abs(prev.value)) * 100).toFixed(1))
          : null;
      const trend: AnalyteEvolutionSeries['trend'] =
        deltaPercent === null || Math.abs(deltaPercent) < 4
          ? 'estable'
          : deltaPercent > 0
          ? 'ascendente'
          : 'descendente';
      return {
        key,
        label: entry.label,
        unit: entry.unit,
        referenceMin: entry.referenceMin,
        referenceMax: entry.referenceMax,
        latestValue: latest.value,
        previousValue: prev ? prev.value : null,
        deltaPercent,
        trend,
        latestStatus: latest.status,
        points: sorted,
      };
    })
    .sort((a, b) => {
      const score = (s: ExamFlagStatus) => (s === 'critico' ? 0 : s === 'alto' || s === 'bajo' ? 1 : 2);
      return score(a.latestStatus) - score(b.latestStatus) || b.points.length - a.points.length;
    });

  const flaggedForReview = evaluatedAnalytes
    .filter((a) => a.status === 'critico' || a.status === 'alto' || a.status === 'bajo')
    .sort((a, b) => {
      const rank = (s: ExamFlagStatus) => (s === 'critico' ? 0 : 1);
      return rank(a.status) - rank(b.status) || b.date.localeCompare(a.date);
    });

  const uninterpretedLabOrders = petLabs.filter(
    (o) => !o.clinicalInterpretation?.trim() && (o.results.length > 0 || o.status === 'completado')
  );

  const imagingHighlights = petImaging.map((st) => {
    const combined = `${st.findingsReport || ''} ${st.impression || ''}`;
    return {
      id: st.id,
      date: st.studyDate,
      modality: st.modality,
      region: st.anatomicalRegion,
      impression: st.impression || st.findingsReport || 'Sin impresión registrada.',
      needsReview: IMAGING_REVIEW_KEYWORDS.test(combined),
    };
  });

  const criticalCount = flaggedForReview.filter((a) => a.status === 'critico').length;
  const imagingReviewCount = imagingHighlights.filter((i) => i.needsReview).length;

  let ownerSummary: string;
  if (petLabs.length === 0 && petImaging.length === 0) {
    ownerSummary = `Aún no hay exámenes de laboratorio ni estudios de imagen cargados para ${params.petName}. Cuando tu veterinaria publique o subas un informe, aquí verás una explicación clara.`;
  } else if (criticalCount > 0) {
    ownerSummary = `${params.petName} tiene ${criticalCount} indicador(es) marcado(s) como prioritario(s) en sus exámenes. Te recomendamos revisar estos resultados con tu médico veterinario a la brevedad para definir el paso a seguir.`;
  } else if (flaggedForReview.length > 0 || imagingReviewCount > 0) {
    ownerSummary = `Se revisaron ${evaluatedAnalytes.length} indicador(es) de laboratorio y ${petImaging.length} estudio(s) de imagen de ${params.petName}. Hay ${flaggedForReview.length} valor(es) fuera del rango referencial${imagingReviewCount > 0 ? ` y ${imagingReviewCount} informe(s) de imagen con hallazgos para comentar` : ''}; no es un diagnóstico automático, consúltalo con tu veterinario.`;
  } else {
    ownerSummary = `Los ${evaluatedAnalytes.length} indicador(es) de laboratorio y ${petImaging.length} estudio(s) de imagen registrados para ${params.petName} se encuentran dentro de los rangos de referencia evaluados o sin alertas automáticas. Tu veterinario siempre tiene la última palabra.`;
  }

  const vetSummary =
    petLabs.length === 0 && petImaging.length === 0
      ? 'Sin estudios paraclínicos estructurados para correlacionar en este paciente.'
      : `${petLabs.length} orden(es) de laboratorio (${evaluatedAnalytes.length} analitos evaluados, ${flaggedForReview.length} fuera de rango, ${criticalCount} crítico(s), ${uninterpretedLabOrders.length} sin interpretación escrita) y ${petImaging.length} estudio(s) de imagen (${imagingReviewCount} con términos para revisión).`;

  return {
    petId: params.petId,
    petName: params.petName,
    species: String(params.species || 'Mascota'),
    totalLabOrders: petLabs.length,
    totalImagingStudies: petImaging.length,
    evaluatedAnalytes,
    flaggedForReview,
    uninterpretedLabOrders,
    evolutionSeries,
    imagingHighlights,
    ownerSummary,
    vetSummary,
    disclaimer:
      'Interpretación asistida de apoyo clínico. Los rangos son orientativos según especie y no sustituyen el criterio del médico veterinario ni los valores del laboratorio emisor.',
  };
}
