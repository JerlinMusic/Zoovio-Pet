import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSearch,
  Loader2,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Upload,
} from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildPatientExamIntelligence,
  type ExamFlagStatus,
} from '../../lib/examIntelligence';
import { processUploadedFile } from '../../lib/files';
import type { VeterinaryImagingStudy, VeterinaryLabOrder } from '../../types/zoovioPet';

interface ExamAiResult {
  tipoExamen: string;
  nivelUrgencia: 'rutina' | 'revision_prioritaria' | 'atencion_inmediata';
  resumenClinicoVet: string;
  resumenPropietario: string;
  indicadoresDetectados: Array<{
    nombre: string;
    valor: string;
    rangoReferencia: string;
    estado: 'bajo' | 'normal' | 'alto' | 'critico' | 'por_validar';
    comentario: string;
  }>;
  requierenRevision: string[];
  preguntasSugeridas: string[];
  recomendacionSeguimiento: string;
  disclaimer: string;
}

export interface SmartExamAnalysisPanelProps {
  portalMode: 'owner' | 'vet';
  petId: string;
  petName: string;
  species: string;
  labOrders: VeterinaryLabOrder[];
  imagingStudies: VeterinaryImagingStudy[];
  clinicId?: string;
  branchId?: string;
  defaultTab?: 'resumen' | 'evolucion' | 'interpretar';
  getIdToken?: () => Promise<string | null | undefined>;
  onStatusFeedback?: (msg: string) => void;
}

const FLAG_META: Record<ExamFlagStatus | 'por_validar', { label: string; className: string }> = {
  critico: {
    label: 'Crítico',
    className: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-800/70',
  },
  alto: {
    label: 'Alto',
    className: 'bg-amber-50 text-amber-900 border-amber-200 dark:bg-amber-950/45 dark:text-amber-200 dark:border-amber-800/70',
  },
  bajo: {
    label: 'Bajo',
    className: 'bg-sky-50 text-sky-900 border-sky-200 dark:bg-sky-950/45 dark:text-sky-200 dark:border-sky-800/70',
  },
  normal: {
    label: 'En rango',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/45 dark:text-emerald-200 dark:border-emerald-800/70',
  },
  sin_rango: {
    label: 'Validar rango',
    className: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/50 dark:text-slate-300 dark:border-slate-700',
  },
  por_validar: {
    label: 'Por validar',
    className: 'bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/50 dark:text-slate-300 dark:border-slate-700',
  },
};

export const SmartExamAnalysisPanel: React.FC<SmartExamAnalysisPanelProps> = ({
  portalMode,
  petId,
  petName,
  species,
  labOrders,
  imagingStudies,
  clinicId,
  branchId,
  defaultTab = 'resumen',
  getIdToken,
  onStatusFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<'resumen' | 'evolucion' | 'interpretar'>(defaultTab);
  const [viewAudience, setViewAudience] = useState<'vet' | 'owner'>(portalMode === 'vet' ? 'vet' : 'owner');
  const [selectedSeriesKey, setSelectedSeriesKey] = useState('');

  // Multimodal upload & AI interpretation state
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [examKind, setExamKind] = useState<'laboratorio' | 'radiografia' | 'informe_clinico'>('laboratorio');
  const [notesInput, setNotesInput] = useState('');
  const [pickedFile, setPickedFile] = useState<{ fileName: string; fileDataUrl: string } | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState('');
  const [aiExamResult, setAiExamResult] = useState<ExamAiResult | null>(null);

  const summary = useMemo(
    () =>
      buildPatientExamIntelligence({
        petId,
        petName,
        species,
        labOrders,
        imagingStudies,
      }),
    [petId, petName, species, labOrders, imagingStudies]
  );

  const selectedSeries = useMemo(() => {
    if (!summary.evolutionSeries.length) return null;
    return (
      summary.evolutionSeries.find((s) => s.key === selectedSeriesKey) ||
      summary.evolutionSeries[0]
    );
  }, [summary.evolutionSeries, selectedSeriesKey]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAnalysisError('');
    try {
      const processed = await processUploadedFile(file);
      setPickedFile({ fileName: processed.fileName, fileDataUrl: processed.fileDataUrl });
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'No se pudo preparar el archivo.');
    }
  };

  const handleRunExamAnalysis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!getIdToken) {
      setAnalysisError('Inicia sesión con tu cuenta verificada para usar el análisis asistido.');
      return;
    }
    if (!pickedFile && !notesInput.trim()) {
      setAnalysisError('Adjunta un examen/radiografía o escribe los resultados a interpretar.');
      return;
    }
    setAnalyzing(true);
    setAnalysisError('');
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Sesión no disponible.');

      const resp = await fetch('/api/intelligence/analyze-exam', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          portalMode,
          clinicId,
          branchId,
          examKind,
          petName,
          species,
          notes: notesInput.trim(),
          fileDataUrl: pickedFile?.fileDataUrl,
          fileName: pickedFile?.fileName,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        result?: ExamAiResult;
        error?: string;
      };
      if (!resp.ok || !data.result) {
        throw new Error(data.error || 'No se pudo interpretar este examen.');
      }
      setAiExamResult(data.result);
      onStatusFeedback?.('Interpretación asistida del examen completada.');
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'No pudimos analizar este examen.');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <section
      className="card rounded-2xl border border-[var(--border-card)] bg-[var(--bg-surface)] p-5 md:p-6 space-y-5"
      aria-labelledby={`exam-intel-title-${petId}`}
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-medium text-[#006e65] dark:text-[#5eead4]">
            <FileSearch size={15} aria-hidden="true" />
            <span>Análisis inteligente de exámenes</span>
            <span aria-hidden="true">·</span>
            <span className="text-[var(--text-muted)]">{species}</span>
          </div>
          <h3 id={`exam-intel-title-${petId}`} className="text-lg font-semibold text-[var(--text-primary)] tracking-tight">
            Laboratorio, radiografías e informes de {petName}
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Vistas de análisis de exámenes"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]"
          >
            {(
              [
                { id: 'resumen', label: 'Rangos y revisión' },
                { id: 'evolucion', label: 'Evolución' },
                { id: 'interpretar', label: 'Interpretar archivo' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Audience toggle for clear owner vs vet reading */}
      <div className="rounded-xl bg-[var(--bg-subtle)] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--text-primary)]">
            {viewAudience === 'owner' ? 'Resumen comprensible para el propietario' : 'Síntesis clínica técnica'}
          </span>
          <div className="inline-flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] p-0.5 border border-[var(--border-card)]">
            <button
              type="button"
              onClick={() => setViewAudience('owner')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                viewAudience === 'owner'
                  ? 'bg-[#ece9fb] text-[#3a2366] dark:bg-violet-950/60 dark:text-violet-200'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Para propietario
            </button>
            <button
              type="button"
              onClick={() => setViewAudience('vet')}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                viewAudience === 'vet'
                  ? 'bg-[#ece9fb] text-[#3a2366] dark:bg-violet-950/60 dark:text-violet-200'
                  : 'text-[var(--text-muted)]'
              }`}
            >
              Vista veterinaria
            </button>
          </div>
        </div>
        <p className="text-sm text-[var(--text-primary)] leading-relaxed">
          {viewAudience === 'owner' ? summary.ownerSummary : summary.vetSummary}
        </p>
      </div>

      {/* TAB 1: Rangos y revisión */}
      {activeTab === 'resumen' ? (
        <div className="space-y-4">
          {summary.flaggedForReview.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                <AlertTriangle size={15} className="text-amber-600" aria-hidden="true" />
                Resultados que requieren revisión ({summary.flaggedForReview.length})
              </h4>
              <div className="overflow-x-auto rounded-xl border border-[var(--border-card)]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium">Indicador</th>
                      <th className="py-2.5 px-3 font-medium">Valor</th>
                      <th className="py-2.5 px-3 font-medium">Rango ref. ({species})</th>
                      <th className="py-2.5 px-3 font-medium">Estado</th>
                      <th className="py-2.5 px-3 font-medium">Orientación</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-row)]">
                    {summary.flaggedForReview.map((item, idx) => {
                      const meta = FLAG_META[item.status];
                      return (
                        <tr key={`${item.orderId}_${idx}`} className="bg-[var(--bg-surface)]">
                          <td className="py-2.5 px-3 font-medium text-[var(--text-primary)]">
                            {item.analyte}
                            <span className="block text-[11px] font-normal text-[var(--text-muted)] tabular-nums">
                              {item.date} · {item.orderTitle}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold tabular-nums text-[var(--text-primary)]">
                            {item.value} {item.unit}
                          </td>
                          <td className="py-2.5 px-3 tabular-nums text-[var(--text-muted)]">{item.referenceLabel}</td>
                          <td className="py-2.5 px-3">
                            <span className={`inline-flex px-2 py-0.5 rounded-full border font-medium ${meta.className}`}>
                              {meta.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-[var(--text-muted)] max-w-xs">
                            {viewAudience === 'owner' ? item.ownerExplanation : item.note}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : summary.evaluatedAnalytes.length > 0 ? (
            <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/50 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 flex items-center gap-2.5 text-sm text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>Todos los indicadores cuantificados ({summary.evaluatedAnalytes.length}) se encuentran dentro de los rangos de referencia evaluados.</span>
            </div>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">
              Aún no hay analitos cargados para comparar con rangos de referencia. Puedes subir un examen en la pestaña «Interpretar archivo».
            </p>
          )}

          {summary.imagingHighlights.length > 0 ? (
            <div className="space-y-2">
              <h4 className="text-sm font-semibold text-[var(--text-primary)]">Estudios de imagenología</h4>
              <div className="divide-y divide-[var(--border-row)] rounded-xl border border-[var(--border-card)] overflow-hidden">
                {summary.imagingHighlights.map((img) => (
                  <div key={img.id} className="p-3.5 bg-[var(--bg-surface)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <strong className="text-sm text-[var(--text-primary)] capitalize">
                        {img.modality} · {img.region}
                      </strong>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        {img.date} · {img.impression}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-medium shrink-0 w-fit ${
                        img.needsReview
                          ? FLAG_META.alto.className
                          : FLAG_META.normal.className
                      }`}
                    >
                      {img.needsReview ? <AlertTriangle size={12} aria-hidden="true" /> : <CheckCircle2 size={12} aria-hidden="true" />}
                      {img.needsReview ? 'Revisar hallazgo' : 'Sin alerta textual'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 2: Evolución de indicadores */}
      {activeTab === 'evolucion' ? (
        <div className="space-y-4">
          {summary.evolutionSeries.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              Se necesitan resultados numéricos de laboratorio para graficar la evolución de indicadores.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                {summary.evolutionSeries.map((ser) => (
                  <button
                    key={ser.key}
                    type="button"
                    onClick={() => setSelectedSeriesKey(ser.key)}
                    className={`px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                      selectedSeries?.key === ser.key
                        ? 'bg-[#ece9fb] border-[#c8bef4] text-[#3a2366] dark:bg-violet-950/60 dark:border-violet-700 dark:text-violet-200'
                        : 'bg-[var(--bg-surface)] border-[var(--border-card)] text-[var(--text-muted)]'
                    }`}
                  >
                    <span>{ser.label}</span>
                    {ser.trend === 'ascendente' ? <TrendingUp size={12} aria-hidden="true" /> : ser.trend === 'descendente' ? <TrendingDown size={12} aria-hidden="true" /> : null}
                  </button>
                ))}
              </div>

              {selectedSeries ? (
                <div className="rounded-xl border border-[var(--border-card)] bg-[var(--bg-surface)] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-[var(--text-primary)]">
                        {selectedSeries.label}
                      </h4>
                      <p className="text-xs text-[var(--text-muted)] tabular-nums">
                        Último: {selectedSeries.latestValue} {selectedSeries.unit}
                        {selectedSeries.previousValue !== null ? ` · Anterior: ${selectedSeries.previousValue} ${selectedSeries.unit}` : ''}
                        {selectedSeries.deltaPercent !== null ? ` (${selectedSeries.deltaPercent > 0 ? '+' : ''}${selectedSeries.deltaPercent}%)` : ''}
                      </p>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full border text-xs font-medium ${FLAG_META[selectedSeries.latestStatus].className}`}>
                      {FLAG_META[selectedSeries.latestStatus].label}
                    </span>
                  </div>

                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={selectedSeries.points} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} domain={['auto', 'auto']} />
                        {selectedSeries.referenceMin !== null && selectedSeries.referenceMax !== null ? (
                          <ReferenceArea
                            y1={selectedSeries.referenceMin}
                            y2={selectedSeries.referenceMax}
                            fill="#00cbb5"
                            fillOpacity={0.1}
                          />
                        ) : null}
                        <Tooltip />
                        <Line
                          type="monotone"
                          dataKey="value"
                          name={`${selectedSeries.label} (${selectedSeries.unit})`}
                          stroke="#520077"
                          strokeWidth={2.5}
                          dot={{ r: 4, fill: '#00cbb5', stroke: '#520077', strokeWidth: 1.5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      ) : null}

      {/* TAB 3: Interpretar archivo o informe con IA */}
      {activeTab === 'interpretar' ? (
        <form onSubmit={(e) => void handleRunExamAnalysis(e)} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-medium text-[var(--text-primary)]">
              <span>Tipo de estudio</span>
              <select
                className="pp-select w-full"
                value={examKind}
                onChange={(e) => setExamKind(e.target.value as 'laboratorio' | 'radiografia' | 'informe_clinico')}
              >
                <option value="laboratorio">Resultado de laboratorio (hemograma, química, orina)</option>
                <option value="radiografia">Radiografía / imagen diagnóstica</option>
                <option value="informe_clinico">Informe clínico / resumen de interconsulta</option>
              </select>
            </label>

            <div className="space-y-1 text-xs font-medium text-[var(--text-primary)]">
              <span>Archivo (JPG, PNG, WEBP o PDF)</span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="sr-only"
                  onChange={(e) => void handleFileSelect(e)}
                />
                <button
                  type="button"
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  onClick={() => fileRef.current?.click()}
                >
                  <Upload size={14} aria-hidden="true" />
                  <span>{pickedFile ? 'Cambiar archivo' : 'Subir estudio'}</span>
                </button>
                {pickedFile ? (
                  <span className="text-xs text-[var(--text-muted)] truncate max-w-[200px]">{pickedFile.fileName}</span>
                ) : null}
              </div>
            </div>
          </div>

          <label className="block space-y-1 text-xs font-medium text-[var(--text-primary)]">
            <span>Valores o texto del informe (opcional si adjuntas archivo)</span>
            <textarea
              className="pp-textarea w-full"
              rows={3}
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              placeholder="Ej. Creatinina 2.1 mg/dL, BUN 34 mg/dL, Hematocrito 41%, ALT 148 U/L…"
            />
          </label>

          {analysisError ? (
            <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-200">
              {analysisError}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={analyzing || !getIdToken}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#520077] hover:bg-[#3f005c] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {analyzing ? <Loader2 size={14} className="petbot-spin" aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
              <span>{analyzing ? 'Analizando estudio…' : 'Interpretar examen con IA'}</span>
            </button>
            <span className="text-[11px] text-[var(--text-muted)]">
              No almacena el archivo en la nube ni reemplaza la firma veterinaria.
            </span>
          </div>

          {aiExamResult ? (
            <div className="rounded-2xl border border-[#d9d2f7] dark:border-violet-800/60 bg-[#f6f4fe] dark:bg-violet-950/25 p-4 md:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="text-sm text-[#3a2366] dark:text-violet-200">
                  {aiExamResult.tipoExamen} · Interpretación asistida
                </strong>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-xs font-medium ${
                    aiExamResult.nivelUrgencia === 'atencion_inmediata'
                      ? FLAG_META.critico.className
                      : aiExamResult.nivelUrgencia === 'revision_prioritaria'
                      ? FLAG_META.alto.className
                      : FLAG_META.normal.className
                  }`}
                >
                  {aiExamResult.nivelUrgencia === 'atencion_inmediata' ? <ShieldAlert size={13} aria-hidden="true" /> : null}
                  {aiExamResult.nivelUrgencia === 'atencion_inmediata'
                    ? 'Atención inmediata'
                    : aiExamResult.nivelUrgencia === 'revision_prioritaria'
                    ? 'Revisión prioritaria'
                    : 'Rutina'}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#520077] dark:text-violet-300">Para el propietario</span>
                  <p className="text-xs text-[var(--text-primary)] leading-relaxed">{aiExamResult.resumenPropietario}</p>
                </div>
                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-card)] p-3.5 space-y-1">
                  <span className="text-[11px] font-semibold text-[#006e65] dark:text-teal-300">Para revisión veterinaria</span>
                  <p className="text-xs text-[var(--text-primary)] leading-relaxed">{aiExamResult.resumenClinicoVet}</p>
                </div>
              </div>

              {aiExamResult.indicadoresDetectados.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-[var(--border-card)] bg-[var(--bg-surface)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2 px-3 font-medium">Indicador</th>
                        <th className="py-2 px-3 font-medium">Valor</th>
                        <th className="py-2 px-3 font-medium">Ref.</th>
                        <th className="py-2 px-3 font-medium">Estado</th>
                        <th className="py-2 px-3 font-medium">Comentario</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-row)]">
                      {aiExamResult.indicadoresDetectados.map((row, idx) => (
                        <tr key={idx}>
                          <td className="py-2 px-3 font-medium text-[var(--text-primary)]">{row.nombre}</td>
                          <td className="py-2 px-3 tabular-nums">{row.valor}</td>
                          <td className="py-2 px-3 tabular-nums text-[var(--text-muted)]">{row.rangoReferencia}</td>
                          <td className="py-2 px-3">
                            <span className={`px-2 py-0.5 rounded-full border font-medium ${FLAG_META[row.estado].className}`}>
                              {FLAG_META[row.estado].label}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[var(--text-muted)]">{row.comentario}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {aiExamResult.requierenRevision.length > 0 ? (
                  <div>
                    <h5 className="font-semibold text-[var(--text-primary)] mb-1">Puntos que requieren revisión</h5>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--text-muted)]">
                      {aiExamResult.requierenRevision.map((r, i) => <li key={i}>{r}</li>)}
                    </ul>
                  </div>
                ) : null}
                {aiExamResult.preguntasSugeridas.length > 0 ? (
                  <div>
                    <h5 className="font-semibold text-[var(--text-primary)] mb-1">Preguntas útiles para la consulta</h5>
                    <ul className="list-disc pl-4 space-y-1 text-[var(--text-muted)]">
                      {aiExamResult.preguntasSugeridas.map((q, i) => <li key={i}>{q}</li>)}
                    </ul>
                  </div>
                ) : null}
              </div>

              <p className="text-xs text-[var(--text-primary)] border-t border-[var(--border-row)] pt-2.5">
                <strong>Seguimiento sugerido:</strong> {aiExamResult.recomendacionSeguimiento}
              </p>
            </div>
          ) : null}
        </form>
      ) : null}

      <p className="text-[11px] text-[var(--text-muted)]">{summary.disclaimer}</p>
    </section>
  );
};
