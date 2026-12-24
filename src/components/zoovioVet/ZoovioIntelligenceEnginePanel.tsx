import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  ClipboardCopy,
  Info,
  Loader2,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  analyzePatientClinicalIntelligence,
  type IntelligenceDomain,
  type IntelligenceSeverity,
} from '../../lib/zoovioClinicalIntelligence';
import type {
  Appointment,
  MedicationPlan,
  VeterinaryImagingStudy,
  VeterinaryLabOrder,
} from '../../types/zoovioPet';
import type { TimelineEvent } from '../../lib/timeline';

interface AiSynthesisResult {
  resumenEjecutivo: string;
  patronesDetectados: Array<{
    titulo: string;
    severidad: IntelligenceSeverity;
    explicacion: string;
    accionSugerida: string;
  }>;
  correlacionesTratamiento: string[];
  examenesOSeguimientosSugeridos: string[];
  notaParaVeterinario: string;
  disclaimer: string;
}

export interface ZoovioIntelligenceEnginePanelProps {
  portalMode: 'owner' | 'vet';
  petId: string;
  petName: string;
  species: string;
  ageLabel?: string;
  weightKg?: number | null;
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  timelineEvents: TimelineEvent[];
  medicationPlans: MedicationPlan[];
  labOrders: VeterinaryLabOrder[];
  imagingStudies: VeterinaryImagingStudy[];
  appointments?: Appointment[];
  clinicId?: string;
  branchId?: string;
  getIdToken?: () => Promise<string | null | undefined>;
  onNavigateSection?: (section: 'laboratorio' | 'imagenologia' | 'prescripciones' | 'historia') => void;
  onStatusFeedback?: (msg: string) => void;
}

const DOMAIN_LABELS: Record<IntelligenceDomain, string> = {
  laboratorio: 'Laboratorio',
  imagenologia: 'Imagenología',
  farmacovigilancia: 'Tratamientos y alergias',
  preventivo: 'Vacunas y prevención',
  peso_metabolico: 'Evolución de peso',
  antecedentes: 'Antecedentes',
  seguimiento: 'Seguimiento',
};

const SEVERITY_META: Record<
  IntelligenceSeverity,
  { label: string; className: string; Icon: React.ComponentType<{ size?: number; 'aria-hidden'?: boolean | 'true' | 'false' }> }
> = {
  critica: {
    label: 'Prioridad crítica',
    className: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/70',
    Icon: ShieldAlert,
  },
  alta: {
    label: 'Revisión alta',
    className: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/45 dark:text-amber-200 dark:border-amber-800/70',
    Icon: AlertTriangle,
  },
  media: {
    label: 'Seguimiento',
    className: 'bg-violet-50 text-violet-900 border-violet-200 dark:bg-violet-950/45 dark:text-violet-200 dark:border-violet-800/70',
    Icon: Activity,
  },
  informativa: {
    label: 'Informativo',
    className: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/60 dark:text-slate-300 dark:border-slate-700',
    Icon: Info,
  },
};

export const ZoovioIntelligenceEnginePanel: React.FC<ZoovioIntelligenceEnginePanelProps> = ({
  portalMode,
  petId,
  petName,
  species,
  ageLabel,
  weightKg,
  allergies,
  noKnownAllergies,
  chronicConditions,
  timelineEvents,
  medicationPlans,
  labOrders,
  imagingStudies,
  appointments,
  clinicId,
  branchId,
  getIdToken,
  onNavigateSection,
  onStatusFeedback,
}) => {
  const [domainFilter, setDomainFilter] = useState<'todos' | IntelligenceDomain>('todos');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<AiSynthesisResult | null>(null);
  const [copied, setCopied] = useState(false);

  const report = useMemo(
    () =>
      analyzePatientClinicalIntelligence({
        petId,
        petName,
        species,
        ageLabel,
        allergies,
        noKnownAllergies,
        chronicConditions,
        weightKg,
        timelineEvents,
        medicationPlans,
        labOrders,
        imagingStudies,
        appointments,
      }),
    [
      petId,
      petName,
      species,
      ageLabel,
      allergies,
      noKnownAllergies,
      chronicConditions,
      weightKg,
      timelineEvents,
      medicationPlans,
      labOrders,
      imagingStudies,
      appointments,
    ]
  );

  const visibleSignals = useMemo(
    () =>
      domainFilter === 'todos'
        ? report.signals
        : report.signals.filter((s) => s.domain === domainFilter),
    [report.signals, domainFilter]
  );

  const activeDomains = useMemo(() => {
    const set = new Set<IntelligenceDomain>();
    report.signals.forEach((s) => set.add(s.domain));
    return Array.from(set);
  }, [report.signals]);

  const handleRunDeepAnalysis = async () => {
    if (!getIdToken) {
      setAiError('Inicia sesión con tu cuenta verificada para ejecutar el análisis asistido.');
      return;
    }
    setAiLoading(true);
    setAiError('');
    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Tu sesión no está disponible en este momento.');
      }

      const resp = await fetch('/api/intelligence/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          portalMode,
          clinicId,
          branchId,
          patientSummary: {
            petName,
            species,
            ageLabel,
            weightKg,
            allergies: allergies || [],
            chronicConditions: chronicConditions || [],
            activeTreatments: medicationPlans
              .filter((m) => m.petId === petId && m.status === 'activo')
              .map((m) => `${m.medicationName} (${m.dosage}, ${m.timesPerDay}x/día)`),
            vaccines: timelineEvents
              .filter((e) => !e.sample && e.category === 'vacuna')
              .slice(0, 8)
              .map((e) => `${e.title} (${e.date}${e.followUpDate ? `, próx. ${e.followUpDate}` : ''})`),
            recentConsults: timelineEvents
              .filter((e) => !e.sample && (e.category === 'consulta' || e.category === 'control'))
              .slice(0, 6)
              .map((e) => `${e.date}: ${e.title} · ${e.description?.slice(0, 90) || ''}`),
            labResults: report.examIntelligence.evaluatedAnalytes
              .slice(0, 14)
              .map((a) => `${a.analyte}: ${a.value} ${a.unit} [${a.status}] (ref. ${a.referenceLabel})`),
            imagingFindings: report.examIntelligence.imagingHighlights
              .slice(0, 6)
              .map((i) => `${i.date} ${i.modality} ${i.region}: ${i.impression}`),
            detectedSignals: report.signals.slice(0, 8).map((s) => `[${s.severity}] ${s.title}`),
          },
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        analysis?: AiSynthesisResult;
        error?: string;
      };
      if (!resp.ok || !payload.analysis) {
        throw new Error(payload.error || 'No se pudo completar el análisis profundo.');
      }
      setAiResult(payload.analysis);
      onStatusFeedback?.('Análisis asistido de Zoovio Intelligence listo para revisión.');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error al ejecutar Zoovio Intelligence.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleCopyBrief = async () => {
    const lines = [
      `Zoovio Intelligence · Apoyo a la decisión clínica — ${petName} (${species})`,
      `Estado general de señales: ${report.overallLevel}`,
      ...report.signals.map((s) => `- [${SEVERITY_META[s.severity].label}] ${s.title}: ${s.evidence}`),
      aiResult ? `\nSíntesis asistida: ${aiResult.resumenEjecutivo}` : '',
      `\nNota: ${report.disclaimer}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onStatusFeedback?.('No se pudo copiar el resumen al portapapeles.');
    }
  };

  const levelBanner = {
    critico: { label: 'Alertas prioritarias detectadas', cls: 'text-rose-700 dark:text-rose-300' },
    prioritario: { label: 'Aspectos para revisión cercana', cls: 'text-amber-700 dark:text-amber-300' },
    vigilancia: { label: 'Vigilancia y seguimiento sugerido', cls: 'text-violet-700 dark:text-violet-300' },
    estable: { label: 'Sin alertas automáticas relevantes', cls: 'text-emerald-700 dark:text-emerald-300' },
  }[report.overallLevel];

  return (
    <section
      className="card rounded-2xl border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 md:p-6 space-y-5"
      aria-labelledby={`zi-engine-title-${petId}`}
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#520077] dark:text-[#c9b4ff]">
            <BrainCircuit size={15} aria-hidden="true" />
            <span>Zoovio Intelligence</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--text-muted)]">Apoyo a la decisión clínica</span>
          </div>
          <h3
            id={`zi-engine-title-${petId}`}
            className="text-lg md:text-xl font-semibold text-[var(--text-primary)] tracking-tight"
          >
            Patrones y posibles riesgos de {petName}
          </h3>
          <p className="text-sm text-[var(--text-muted)] max-w-2xl">
            Analiza historial clínico, tratamientos, vacunas, antecedentes y resultados de laboratorio para ayudarte a tomar decisiones fundamentadas. No diagnostica de forma autónoma.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            onClick={() => void handleCopyBrief()}
          >
            {copied ? <CheckCircle2 size={14} aria-hidden="true" /> : <ClipboardCopy size={14} aria-hidden="true" />}
            <span>{copied ? 'Copiado' : 'Copiar resumen'}</span>
          </button>
          <button
            type="button"
            disabled={aiLoading || !getIdToken}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#520077] hover:bg-[#3f005c] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            onClick={() => void handleRunDeepAnalysis()}
          >
            {aiLoading ? <Loader2 size={14} className="petbot-spin" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
            <span>{aiLoading ? 'Analizando expediente…' : 'Profundizar con IA'}</span>
          </button>
        </div>
      </div>

      {/* Summary metrics strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
        <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-3">
          <span className="block text-xs text-[var(--text-muted)]">Estado global</span>
          <strong className={`text-sm font-semibold ${levelBanner.cls}`}>{levelBanner.label}</strong>
        </div>
        <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-3">
          <span className="block text-xs text-[var(--text-muted)]">Críticas / Altas</span>
          <strong className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
            {report.countsBySeverity.critica} críticas · {report.countsBySeverity.alta} altas
          </strong>
        </div>
        <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-3">
          <span className="block text-xs text-[var(--text-muted)]">Fuentes cruzadas</span>
          <strong className="text-sm font-semibold text-[var(--text-primary)] tabular-nums">
            {report.dataCoverage.consultationsCount} cons. · {report.dataCoverage.labsCount} lab. · {report.dataCoverage.activeTreatmentsCount} trat.
          </strong>
        </div>
        <div className="rounded-xl bg-[var(--bg-subtle)] px-3.5 py-3">
          <span className="block text-xs text-[var(--text-muted)]">Seguridad alérgica</span>
          <strong className="text-sm font-semibold text-[var(--text-primary)]">
            {report.dataCoverage.hasAllergyRecord ? 'Confirmada' : 'Por confirmar'}
          </strong>
        </div>
      </div>

      {/* Domain filter bar */}
      {activeDomains.length > 1 ? (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar señales por área clínica">
          <button
            type="button"
            onClick={() => setDomainFilter('todos')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              domainFilter === 'todos'
                ? 'bg-[#ece9fb] text-[#3a2366] dark:bg-violet-950/60 dark:text-violet-200'
                : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
            }`}
          >
            Todas ({report.signals.length})
          </button>
          {activeDomains.map((dom) => (
            <button
              key={dom}
              type="button"
              onClick={() => setDomainFilter(dom)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                domainFilter === dom
                  ? 'bg-[#ece9fb] text-[#3a2366] dark:bg-violet-950/60 dark:text-violet-200'
                  : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              {DOMAIN_LABELS[dom]}
            </button>
          ))}
        </div>
      ) : null}

      {/* Deterministic clinical signals */}
      {visibleSignals.length === 0 ? (
        <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 flex items-center gap-3 text-sm text-emerald-900 dark:text-emerald-200">
          <CheckCircle2 size={18} aria-hidden="true" />
          <span>No se identificaron patrones de riesgo en los registros analizados de {petName}.</span>
        </div>
      ) : (
        <div className="divide-y divide-[var(--border-row)] rounded-xl border border-[var(--border-card)] overflow-hidden">
          {visibleSignals.map((sig) => {
            const meta = SEVERITY_META[sig.severity];
            const SevIcon = meta.Icon;
            return (
              <article key={sig.id} className="p-4 bg-[var(--bg-surface)] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border font-medium ${meta.className}`}>
                      <SevIcon size={13} aria-hidden="true" />
                      {meta.label}
                    </span>
                    <span className="text-[var(--text-muted)]">{DOMAIN_LABELS[sig.domain]}</span>
                  </div>
                  {onNavigateSection && (sig.domain === 'laboratorio' || sig.domain === 'imagenologia' || sig.domain === 'farmacovigilancia') ? (
                    <button
                      type="button"
                      className="text-xs font-medium text-[#520077] dark:text-[#c9b4ff] hover:underline cursor-pointer"
                      onClick={() =>
                        onNavigateSection(
                          sig.domain === 'laboratorio'
                            ? 'laboratorio'
                            : sig.domain === 'imagenologia'
                            ? 'imagenologia'
                            : 'prescripciones'
                        )
                      }
                    >
                      Ir a {DOMAIN_LABELS[sig.domain].toLowerCase()}
                    </button>
                  ) : null}
                </div>
                <h4 className="text-sm font-semibold text-[var(--text-primary)]">{sig.title}</h4>
                <p className="text-xs text-[var(--text-muted)]">{sig.evidence}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1 text-xs">
                  <p className="text-[var(--text-primary)]">
                    <strong>Acción sugerida:</strong> {sig.suggestedAction}
                  </p>
                  <p className="text-[var(--text-muted)]">
                    <strong>Pregunta clínica:</strong> {sig.vetReviewQuestion}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* AI Error */}
      {aiError ? (
        <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs text-rose-800 dark:text-rose-200">
          {aiError}
        </div>
      ) : null}

      {/* AI Deep Synthesis Result */}
      {aiResult ? (
        <div className="rounded-2xl border border-[#d9d2f7] dark:border-violet-800/60 bg-[#f6f4fe] dark:bg-violet-950/25 p-4 md:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[#3a2366] dark:text-violet-200 flex items-center gap-2">
              <Sparkles size={15} aria-hidden="true" />
              Síntesis asistida de patrones clínicos
            </h4>
            <span className="text-[11px] text-[var(--text-muted)]">Requiere criterio profesional</span>
          </div>
          <p className="text-sm text-[var(--text-primary)] leading-relaxed">{aiResult.resumenEjecutivo}</p>

          {aiResult.patronesDetectados.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {aiResult.patronesDetectados.map((p, idx) => (
                <div key={idx} className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <strong className="text-[var(--text-primary)]">{p.titulo}</strong>
                    <span className="text-[var(--text-muted)] capitalize">{p.severidad}</span>
                  </div>
                  <p className="text-xs text-[var(--text-muted)]">{p.explicacion}</p>
                  <p className="text-xs text-[#3a2366] dark:text-violet-300 font-medium">{p.accionSugerida}</p>
                </div>
              ))}
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {aiResult.correlacionesTratamiento.length > 0 ? (
              <div>
                <h5 className="font-semibold text-[var(--text-primary)] mb-1.5">Correlaciones con tratamientos</h5>
                <ul className="space-y-1 text-[var(--text-muted)] list-disc pl-4">
                  {aiResult.correlacionesTratamiento.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {aiResult.examenesOSeguimientosSugeridos.length > 0 ? (
              <div>
                <h5 className="font-semibold text-[var(--text-primary)] mb-1.5">Seguimientos sugeridos a evaluar</h5>
                <ul className="space-y-1 text-[var(--text-muted)] list-disc pl-4">
                  {aiResult.examenesOSeguimientosSugeridos.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {aiResult.notaParaVeterinario ? (
            <p className="text-xs text-[var(--text-primary)] border-t border-[var(--border-row)] pt-3">
              <strong>Nota de apoyo al médico:</strong> {aiResult.notaParaVeterinario}
            </p>
          ) : null}
        </div>
      ) : null}

      <p className="text-[11px] text-[var(--text-muted)]">{report.disclaimer}</p>
    </section>
  );
};
