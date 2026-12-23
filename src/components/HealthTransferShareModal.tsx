import React, { useState, useEffect } from 'react';
import {
  Share2,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  ShieldCheck,
  AlertCircle,
  X,
  Building2,
} from 'lucide-react';
import type {
  Clinic,
  HealthAccessCategory,
  HealthAccessGrant,
  HealthGrantScope,
} from '../types/zoovioPet';
import {
  ALL_HEALTH_ACCESS_CATEGORIES,
  DEFAULT_SHARED_CATEGORIES,
} from '../lib/zoovioHealth';
import { INTEROPERABILITY_TECHNICAL_DOC } from '../lib/interoperability';

export type HealthModalInitialMode = 'grant' | 'export';

interface HealthTransferShareModalProps {
  open: boolean;
  initialMode?: HealthModalInitialMode;
  petName: string;
  zoovioId: string;
  clinics: Clinic[];
  activeGrants: HealthAccessGrant[];
  onClose: () => void;
  onSaveHealthGrant: (params: {
    clinic: Clinic;
    scope: HealthGrantScope;
    allowedCategories: HealthAccessCategory[];
    durationDays: number;
    purpose: string;
  }) => Promise<void>;
  onExportBundle: (params: {
    format: 'pdf' | 'json' | 'csv';
    categories: HealthAccessCategory[];
    grant?: HealthAccessGrant | null;
  }) => Promise<void>;
}

export const HealthTransferShareModal: React.FC<HealthTransferShareModalProps> = ({
  open,
  initialMode = 'grant',
  petName,
  zoovioId,
  clinics,
  activeGrants,
  onClose,
  onSaveHealthGrant,
  onExportBundle,
}) => {
  const [mode, setMode] = useState<HealthModalInitialMode>(initialMode);
  const [selectedClinicId, setSelectedClinicId] = useState('');
  const [scope, setScope] = useState<HealthGrantScope>('read');
  const [durationDays, setDurationDays] = useState<number>(30);
  const [purpose, setPurpose] = useState('Interconsulta / continuidad clínica');
  const [selectedCategories, setSelectedCategories] = useState<HealthAccessCategory[]>([
    ...DEFAULT_SHARED_CATEGORIES,
  ]);
  const [exportGrantId, setExportGrantId] = useState<string>('');
  const [exportCategories, setExportCategories] = useState<HealthAccessCategory[]>([
    ...DEFAULT_SHARED_CATEGORIES,
  ]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError('');
    if (clinics.length > 0 && !selectedClinicId) {
      setSelectedClinicId(clinics[0].id);
    }
    setExportGrantId('');
    setSelectedCategories([...DEFAULT_SHARED_CATEGORIES]);
    setExportCategories([...DEFAULT_SHARED_CATEGORIES]);
  }, [open, initialMode, clinics, selectedClinicId]);

  if (!open) return null;

  const toggleCategory = (
    cat: HealthAccessCategory,
    list: HealthAccessCategory[],
    setter: (next: HealthAccessCategory[]) => void
  ) => {
    if (list.includes(cat)) {
      if (list.length === 1) return; // keep at least one category
      setter(list.filter((c) => c !== cat));
    } else {
      setter([...list, cat]);
    }
  };

  const handleGrantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClinic = clinics.find((c) => c.id === selectedClinicId);
    if (!targetClinic) {
      setError('Selecciona una clínica veterinaria registrada.');
      return;
    }
    if (selectedCategories.length === 0) {
      setError('Selecciona al menos una categoría clínica para compartir.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onSaveHealthGrant({
        clinic: targetClinic,
        scope,
        allowedCategories: selectedCategories,
        durationDays,
        purpose: purpose.trim() || 'Continuidad de atención veterinaria',
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo registrar la autorización.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (format: 'pdf' | 'json' | 'csv') => {
    setBusy(true);
    setError('');
    try {
      const scopedGrant = exportGrantId
        ? activeGrants.find((g) => g.id === exportGrantId) || null
        : null;
      await onExportBundle({
        format,
        categories: scopedGrant ? scopedGrant.allowedCategories : exportCategories,
        grant: scopedGrant,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar la exportación.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="pp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="zh-share-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="pp-modal-panel zh-modal-panel">
        <div className="zh-modal-header">
          <div className="zh-modal-title-row">
            <span className="zh-modal-icon is-teal">
              {mode === 'grant' ? <Share2 size={18} /> : <Download size={18} />}
            </span>
            <div>
              <h3 id="zh-share-modal-title">
                {mode === 'grant'
                  ? `Autorizar o transferir historial · ${petName}`
                  : `Exportar dossier clínico · ${petName}`}
              </h3>
              <p>
                Identificador universal <strong className="tabular-nums">{zoovioId}</strong> ·
                Control granular por categorías bajo tu autorización.
              </p>
            </div>
          </div>
          <button
            type="button"
            className="pp-icon-close"
            onClick={onClose}
            disabled={busy}
            aria-label="Cerrar modal de transferencia y exportación"
          >
            <X size={18} />
          </button>
        </div>

        <div className="zh-modal-switcher" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'grant'}
            className={`zh-modal-switch-btn ${mode === 'grant' ? 'is-active' : ''}`}
            onClick={() => setMode('grant')}
          >
            <Building2 size={15} />
            Autorizar clínica
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'export'}
            className={`zh-modal-switch-btn ${mode === 'export' ? 'is-active' : ''}`}
            onClick={() => setMode('export')}
          >
            <Download size={15} />
            Exportar (PDF / CSV / JSON)
          </button>
        </div>

        {mode === 'grant' ? (
          <form onSubmit={handleGrantSubmit} className="zh-modal-form">
            {clinics.length === 0 ? (
              <div className="zh-empty-callout">
                No hay clínicas veterinarias activas disponibles en el directorio en este momento.
              </div>
            ) : (
              <>
                <div className="zh-form-grid-2">
                  <label className="zh-field">
                    <span>Clínica veterinaria destino *</span>
                    <select
                      value={selectedClinicId}
                      onChange={(e) => setSelectedClinicId(e.target.value)}
                    >
                      {clinics.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} {c.city ? `(${c.city})` : ''}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="zh-field">
                    <span>Nivel de permiso *</span>
                    <select
                      value={scope}
                      onChange={(e) => setScope(e.target.value as HealthGrantScope)}
                    >
                      <option value="read">Solo lectura longitudinal</option>
                      <option value="clinical_write">
                        Lectura + escritura clínica (consultas / adendas)
                      </option>
                    </select>
                  </label>
                </div>

                <div className="zh-form-grid-2">
                  <label className="zh-field">
                    <span>Vigencia de la autorización *</span>
                    <select
                      value={durationDays}
                      onChange={(e) => setDurationDays(Number(e.target.value))}
                    >
                      <option value={7}>7 días (consulta puntual)</option>
                      <option value={30}>30 días (tratamiento / control)</option>
                      <option value={90}>90 días (seguimiento trimestral)</option>
                      <option value={365}>365 días (clínica de cabecera)</option>
                    </select>
                  </label>

                  <label className="zh-field">
                    <span>Propósito clínico</span>
                    <input
                      type="text"
                      maxLength={180}
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="Ej. Segunda opinión dermatológica o cambio de clínica"
                    />
                  </label>
                </div>

                <div className="zh-field">
                  <div className="zh-field-header-inline">
                    <span>Categorías compartidas ({selectedCategories.length}/9)</span>
                    <button
                      type="button"
                      className="zh-text-action"
                      onClick={() => setSelectedCategories([...DEFAULT_SHARED_CATEGORIES])}
                    >
                      Seleccionar todas
                    </button>
                  </div>
                  <div className="zh-category-check-grid">
                    {ALL_HEALTH_ACCESS_CATEGORIES.map((cat) => {
                      const checked = selectedCategories.includes(cat.key);
                      return (
                        <label
                          key={cat.key}
                          className={`zh-category-check ${checked ? 'is-checked' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleCategory(cat.key, selectedCategories, setSelectedCategories)
                            }
                          />
                          <div>
                            <strong>{cat.label}</strong>
                            <small>{cat.description}</small>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {error ? (
              <div className="zh-error-banner" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="zh-modal-actions">
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={onClose}
                disabled={busy}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="pp-btn pp-btn-primary"
                disabled={busy || clinics.length === 0}
              >
                {busy ? 'Guardando autorización...' : 'Otorgar acceso controlado'}
              </button>
            </div>
          </form>
        ) : (
          <div className="zh-modal-form">
            {activeGrants.length > 0 ? (
              <label className="zh-field">
                <span>Aplicar alcance de una clínica autorizada (opcional)</span>
                <select
                  value={exportGrantId}
                  onChange={(e) => setExportGrantId(e.target.value)}
                >
                  <option value="">Mi selección manual (propietario)</option>
                  {activeGrants.map((g) => (
                    <option key={g.id} value={g.id}>
                      Alcance de {g.granteeClinicName} ({g.allowedCategories.length} categorías)
                    </option>
                  ))}
                </select>
              </label>
            ) : null}

            {!exportGrantId ? (
              <div className="zh-field">
                <div className="zh-field-header-inline">
                  <span>Categorías a incluir en el paquete ({exportCategories.length}/9)</span>
                  <button
                    type="button"
                    className="zh-text-action"
                    onClick={() => setExportCategories([...DEFAULT_SHARED_CATEGORIES])}
                  >
                    Incluir todas
                  </button>
                </div>
                <div className="zh-category-check-grid">
                  {ALL_HEALTH_ACCESS_CATEGORIES.map((cat) => {
                    const checked = exportCategories.includes(cat.key);
                    return (
                      <label
                        key={cat.key}
                        className={`zh-category-check ${checked ? 'is-checked' : ''}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleCategory(cat.key, exportCategories, setExportCategories)
                          }
                        />
                        <div>
                          <strong>{cat.label}</strong>
                          <small>{cat.description}</small>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <div className="zh-interop-notice">
              <ShieldCheck size={16} />
              <div>
                <strong>Esquema {INTEROPERABILITY_TECHNICAL_DOC.schemaVersion}</strong>
                <p>{INTEROPERABILITY_TECHNICAL_DOC.disclaimer}</p>
              </div>
            </div>

            {error ? (
              <div className="zh-error-banner" role="alert">
                <AlertCircle size={15} />
                <span>{error}</span>
              </div>
            ) : null}

            <div className="zh-export-btn-row">
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                disabled={busy}
                onClick={() => void handleExport('pdf')}
              >
                <FileText size={16} />
                Resumen clínico PDF
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                disabled={busy}
                onClick={() => void handleExport('csv')}
              >
                <FileSpreadsheet size={16} />
                Exportar CSV (UTF-8)
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-primary"
                disabled={busy}
                onClick={() => void handleExport('json')}
              >
                <FileJson size={16} />
                JSON {INTEROPERABILITY_TECHNICAL_DOC.schemaVersion}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
