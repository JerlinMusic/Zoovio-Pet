import React, { useEffect, useMemo, useState } from 'react';
import { Download, Lock, Plus, ShieldAlert, Smile } from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import {
  buildOdontogramPdfBlob,
  CLINICAL_STANDARDS_DVM_REVIEW_NOTICE,
  getDentalChartForSpecies,
} from '../../lib/zoovioVet';
import type {
  DentalToothEntry,
  DentalToothStatus,
  OdontogramRecord,
} from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

const STATUS_META: Record<
  DentalToothStatus,
  { label: string; shortCode: string; className: string }
> = {
  sano: { label: 'Sano', shortCode: 'S', className: 'is-healthy' },
  ausente: { label: 'Ausente', shortCode: 'A', className: 'is-absent' },
  fractura: { label: 'Fractura dental', shortCode: 'F', className: 'is-fracture' },
  lesion: { label: 'Lesión / reabsorción', shortCode: 'L', className: 'is-lesion' },
  enfermedad_periodontal: { label: 'Enfermedad periodontal', shortCode: 'P', className: 'is-perio' },
  extraccion: { label: 'Extracción realizada', shortCode: 'E', className: 'is-extract' },
  tratamiento_realizado: { label: 'Tratamiento realizado', shortCode: 'T', className: 'is-treated' },
};

export const VetOdontogramInteractive: React.FC<VetWorkspaceSharedProps> = ({
  activeClinic,
  patients,
  activePatient,
  onSelectPatient,
  accessHelpers,
  odontograms,
  onSaveVetOp,
  onLogTimelineEvent,
  onStatusFeedback,
}) => {
  const defaultSpecies: 'Perro' | 'Gato' =
    activePatient?.species === 'Gato' ? 'Gato' : 'Perro';
  const [species, setSpecies] = useState<'Perro' | 'Gato'>(defaultSpecies);
  const [dentition, setDentition] = useState<'permanente' | 'decidua'>('permanente');
  const [examDate, setExamDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [generalFindings, setGeneralFindings] = useState('');
  const [teethMap, setTeethMap] = useState<Record<string, DentalToothEntry>>(() => {
    const entries = getDentalChartForSpecies(defaultSpecies, 'permanente');
    return Object.fromEntries(entries.map((t) => [t.code, t]));
  });
  const [selectedCode, setSelectedCode] = useState<string>('104');

  const dentalAccess = useMemo(
    () =>
      accessHelpers.canPerform('edit_odontogram', activePatient, {
        requiresClinicalWrite: true,
        requiredCategory: 'procedimientos_hospitalizaciones',
      }),
    [accessHelpers, activePatient]
  );

  useEffect(() => {
    if (!activePatient) return;
    const sp: 'Perro' | 'Gato' = activePatient.species === 'Gato' ? 'Gato' : 'Perro';
    setSpecies(sp);
    const chart = getDentalChartForSpecies(sp, dentition);
    setTeethMap(Object.fromEntries(chart.map((t) => [t.code, t])));
    if (chart[0]) setSelectedCode(chart[0].code);
  }, [activePatient?.petId, activePatient?.species]);

  const handleRebuildChart = (nextSpecies: 'Perro' | 'Gato', nextDentition: 'permanente' | 'decidua') => {
    setSpecies(nextSpecies);
    setDentition(nextDentition);
    const chart = getDentalChartForSpecies(nextSpecies, nextDentition);
    setTeethMap(Object.fromEntries(chart.map((t) => [t.code, t])));
    if (chart[0]) setSelectedCode(chart[0].code);
  };

  const teethList = useMemo(() => Object.values(teethMap), [teethMap]);
  const upperLeft = useMemo(() => teethList.filter((t) => t.quadrant === 1 || t.quadrant === 5).reverse(), [teethList]);
  const upperRight = useMemo(() => teethList.filter((t) => t.quadrant === 2 || t.quadrant === 6), [teethList]);
  const lowerLeft = useMemo(() => teethList.filter((t) => t.quadrant === 4 || t.quadrant === 8).reverse(), [teethList]);
  const lowerRight = useMemo(() => teethList.filter((t) => t.quadrant === 3 || t.quadrant === 7), [teethList]);

  const selectedTooth = teethMap[selectedCode] || teethList[0] || null;

  const updateTooth = (code: string, patch: Partial<DentalToothEntry>) => {
    setTeethMap((prev) => {
      const curr = prev[code];
      if (!curr) return prev;
      return { ...prev, [code]: { ...curr, ...patch } };
    });
  };

  const buildCurrentRecord = (): OdontogramRecord => ({
    id: sanitizeDocId('odo'),
    clinicId: activeClinic?.id || 'clinic_local',
    clinicOwnerId: activeClinic?.ownerId || '',
    petId: activePatient?.petId || '',
    petName: activePatient?.petName || 'Paciente',
    species,
    dentition,
    examDate,
    professionalName: accessHelpers.activeOperatorName,
    generalFindings: generalFindings.trim(),
    teeth: teethMap,
    createdAtIso: new Date().toISOString(),
  });

  const handleSaveOdontogram = async () => {
    if (!activePatient || !activeClinic || !dentalAccess.allowed) {
      onStatusFeedback(dentalAccess.message);
      return;
    }
    const record = buildCurrentRecord();
    await onSaveVetOp({
      id: record.id,
      opType: 'odontogram',
      opDate: examDate,
      title: `Odontograma ${species} (${dentition}) · ${activePatient.petName}`,
      status: 'registrado',
      branchId: accessHelpers.activeBranchId || 'main',
      petId: activePatient.petId,
      ownerId: activePatient.ownerId,
      immutable: true,
      payload: record,
    });
    if (onLogTimelineEvent) {
      const altered = Object.values(teethMap).filter((t) => t.status !== 'sano');
      const summary = altered.length
        ? altered.map((t) => `${t.code}:${t.status}`).join(', ')
        : 'Dentición sin hallazgos patológicos';
      await onLogTimelineEvent(activePatient.petId, {
        category: 'procedimiento',
        title: `Odontograma veterinario (${species} · ${dentition})`,
        date: examDate,
        clinicName: activeClinic.name,
        facilityType: 'clinica',
        professionalName: accessHelpers.activeOperatorName,
        weightKg: '',
        severityOrDose: `${Object.keys(teethMap).length} piezas evaluadas`,
        nextDueDate: '',
        notes: `${summary}${generalFindings ? ` · ${generalFindings}` : ''}`,
      });
    }
    onStatusFeedback(`Odontograma (${teethList.length} piezas) guardado en Zoovio Health.`);
  };

  const handleDownloadPdf = (record?: OdontogramRecord) => {
    const rec = record || buildCurrentRecord();
    const { blob, filename } = buildOdontogramPdfBlob(
      rec,
      activeClinic?.name || 'Establecimiento veterinario'
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onStatusFeedback(`Odontograma PDF descargado (${filename}).`);
  };

  const renderSvgToothRow = (teeth: DentalToothEntry[], rowTitle: string) => (
    <div className="zv-dental-quadrant">
      <span className="zv-dental-quadrant-label">{rowTitle}</span>
      <div className="zv-dental-row">
        {teeth.map((tooth) => {
          const meta = STATUS_META[tooth.status];
          const isSelected = selectedTooth?.code === tooth.code;
          return (
            <button
              key={tooth.code}
              type="button"
              className={`zv-dental-tooth-btn ${meta.className} ${isSelected ? 'is-selected' : ''}`}
              onClick={() => setSelectedCode(tooth.code)}
              aria-pressed={isSelected}
              title={`${tooth.label} · ${meta.label}`}
            >
              <svg viewBox="0 0 36 38" className="zv-dental-tooth-svg" aria-hidden="true">
                <path
                  d="M7 10 C7 4, 29 4, 29 10 L26 28 C25 34, 21 34, 18 25 C15 34, 11 34, 10 28 Z"
                  fill="currentColor"
                  fillOpacity="0.18"
                  stroke="currentColor"
                  strokeWidth="2.2"
                />
              </svg>
              <span className="zv-dental-tooth-code tabular-nums">{tooth.code}</span>
              <span className="zv-dental-tooth-state">{meta.shortCode}</span>
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="zv-vet-stack">
      <section className="card" aria-labelledby="zvOdoTitle">
        <div className="bar">
          <div>
            <h2 id="zvOdoTitle">
              <Smile size={18} aria-hidden="true" /> Odontograma veterinario interactivo (Sistema Triadan)
            </h2>
            <p className="muted completeness-meta">
              Fórmulas anatómicas reales: Perro ({species === 'Perro' && dentition === 'permanente' ? '42 piezas' : '28 deciduas'}) y Gato (30 permanentes / 26 deciduas). Piezas seleccionables con códigos accesibles.
            </p>
          </div>
          <div className="controls">
            <button type="button" className="pp-btn alt" onClick={() => handleDownloadPdf()}>
              <Download size={14} aria-hidden="true" /> Descargar PDF
            </button>
            <button
              type="button"
              className="pp-btn"
              disabled={!dentalAccess.allowed || !activePatient}
              onClick={() => void handleSaveOdontogram()}
            >
              <Plus size={15} aria-hidden="true" /> Guardar odontograma
            </button>
          </div>
        </div>

        <div className="zv-vet-patient-context-bar">
          <label className="pp-label zv-vet-inline-select">
            Paciente
            <select
              className="pp-select"
              value={activePatient?.petId || ''}
              onChange={(e) => onSelectPatient(e.target.value)}
            >
              {patients.map((p) => (
                <option key={p.petId} value={p.petId}>
                  {p.petName} ({p.species})
                </option>
              ))}
            </select>
          </label>
          <label className="pp-label zv-vet-inline-select">
            Especie dental
            <select
              className="pp-select"
              value={species}
              onChange={(e) => handleRebuildChart(e.target.value as 'Perro' | 'Gato', dentition)}
            >
              <option value="Perro">Perro (Canino)</option>
              <option value="Gato">Gato (Felino)</option>
            </select>
          </label>
          <label className="pp-label zv-vet-inline-select">
            Dentición ({teethList.length} piezas)
            <select
              className="pp-select"
              value={dentition}
              onChange={(e) =>
                handleRebuildChart(species, e.target.value as 'permanente' | 'decidua')
              }
            >
              <option value="permanente">
                Permanente ({species === 'Perro' ? 42 : 30})
              </option>
              <option value="decidua">
                Decidua / Temporal ({species === 'Perro' ? 28 : 26})
              </option>
            </select>
          </label>
          <label className="pp-label zv-vet-inline-select">
            Fecha examen
            <input
              type="date"
              className="pp-input"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
            />
          </label>
        </div>

        {!dentalAccess.allowed ? (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{dentalAccess.message}</span>
          </div>
        ) : null}

        <div className="zv-dental-legend" role="note" aria-label="Leyenda de estados dentales">
          {Object.entries(STATUS_META).map(([k, v]) => (
            <span key={k} className={`zv-dental-legend-item ${v.className}`}>
              <strong>{v.shortCode}</strong> · {v.label}
            </span>
          ))}
        </div>

        <div className="zv-dental-arch-grid">
          {renderSvgToothRow(upperLeft, dentition === 'permanente' ? 'Maxilar Derecho (Q1)' : 'Maxilar Derecho (Q5)')}
          {renderSvgToothRow(upperRight, dentition === 'permanente' ? 'Maxilar Izquierdo (Q2)' : 'Maxilar Izquierdo (Q6)')}
          {renderSvgToothRow(lowerLeft, dentition === 'permanente' ? 'Mandibular Derecho (Q4)' : 'Mandibular Derecho (Q8)')}
          {renderSvgToothRow(lowerRight, dentition === 'permanente' ? 'Mandibular Izquierdo (Q3)' : 'Mandibular Izquierdo (Q7)')}
        </div>

        {selectedTooth ? (
          <div className="zv-vet-form-card">
            <h3>
              Pieza seleccionada: {selectedTooth.label} (Código {selectedTooth.code} · {selectedTooth.arch})
            </h3>
            <div className="wizard-two-col">
              <label className="pp-label">
                Estado clínico de la pieza
                <select
                  className="pp-select"
                  disabled={!dentalAccess.allowed}
                  value={selectedTooth.status}
                  onChange={(e) =>
                    updateTooth(selectedTooth.code, {
                      status: e.target.value as DentalToothStatus,
                    })
                  }
                >
                  {Object.entries(STATUS_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      [{v.shortCode}] {v.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="pp-label">
                Notas o procedimiento realizado en pieza {selectedTooth.code}
                <input
                  className="pp-input"
                  disabled={!dentalAccess.allowed}
                  value={selectedTooth.notes}
                  onChange={(e) => updateTooth(selectedTooth.code, { notes: e.target.value })}
                  placeholder="Ej. Cálculo grado II, profilaxis ultrasónica..."
                />
              </label>
            </div>
            <label className="pp-label">
              Hallazgos orales generales (halitosis, gingivitis, oclusión)
              <textarea
                className="pp-textarea"
                rows={2}
                disabled={!dentalAccess.allowed}
                value={generalFindings}
                onChange={(e) => setGeneralFindings(e.target.value)}
              />
            </label>
          </div>
        ) : null}

        {odontograms.length > 0 ? (
          <div className="zv-vet-list">
            {odontograms.map((o) => (
              <article key={o.id} className="row">
                <div>
                  <strong>
                    {o.petName} · {o.species} ({o.dentition})
                  </strong>
                  <small className="muted tabular-nums">
                    {o.examDate} · {o.professionalName} · {Object.keys(o.teeth).length} piezas
                  </small>
                </div>
                <div className="controls">
                  <span className="zv-vet-lock-badge" title="Odontograma registrado inmutable">
                    <Lock size={13} aria-hidden="true" /> Inmutable
                  </span>
                  <button type="button" className="pp-btn alt" onClick={() => handleDownloadPdf(o)}>
                    <Download size={14} aria-hidden="true" /> PDF
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
        <p className="zv-vet-disclaimer" role="note">
          {CLINICAL_STANDARDS_DVM_REVIEW_NOTICE}
        </p>
      </section>
    </div>
  );
};
