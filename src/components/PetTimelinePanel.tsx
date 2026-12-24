import { DocumentPreviewAction } from './DocumentPreviewAction';
import { formatClinicalDate } from '../lib/zoovioDesign';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Calendar,
  Clock,
  Download,
  FileText,
  FlaskConical,
  HeartPulse,
  Hospital,
  Pill,
  Plus,
  Scale,
  Search,
  ShieldAlert,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import {
  RECORD_CATEGORY_OPTIONS,
  type TimelineCategory,
  type TimelineEvent,
} from '../lib/timeline';
import {
  inferVaccineProtocolId,
  suggestNextVaccineDose,
  type VaccineDoseRegimen,
  type VaccineProtocolId,
} from '../lib/vaccineSchedule';
import {
  VET_FACILITY_LABEL,
  matchesVetFacilityFilter,
  resolveVetFacilityType,
  type VetFacilityFilter,
  type VetFacilitySelection,
} from '../lib/vetFacilityType';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import { VaccineSuggestionPanel } from './VaccineSuggestionPanel';
import { LifeTimelineVisual } from './LifeTimelineVisual';
import { CANONICAL_VERIFICATION_META, isClinicVerifiedStatus } from '../lib/zoovioHealth';
import type {
  CanonicalVerificationStatus,
  ClinicalAddendum,
  PetSpecies,
  RecordCategory,
} from '../types/zoovioPet';

export interface ClinicalEventDraft {
  category: RecordCategory;
  title: string;
  date: string;
  clinicName: string;
  facilityType: VetFacilitySelection;
  professionalName: string;
  weightKg: string;
  /** Consultation weight belongs to the same clinical record, not a second encounter. */
  weightInPrimaryRecord?: boolean;
  severityOrDose: string;
  nextDueDate: string;
  notes: string;
}

interface PetTimelinePanelProps {
  petName: string;
  petSpecies?: PetSpecies;
  petBirthDate?: string;
  events: TimelineEvent[];
  pendingRecordIds?: Set<string>;
  focusedEventId?: string;
  externalSearch?: { query: string; nonce: number } | null;
  canManageClinicalProtected?: boolean;
  embedded?: boolean;
  addendaByRecordId?: Record<string, ClinicalAddendum[]>;
  onLogEvent: (draft: ClinicalEventDraft) => Promise<void>;
  onDownloadDocument: (fileDataUrl: string, fileName: string) => void;
  onEditSourceEntry?: (sourceType: TimelineEvent['sourceType'], sourceId: string) => void;
  onOpenAddendumModal?: (ev: TimelineEvent) => void;
  onVerifyPendingRecord?: (ev: TimelineEvent) => Promise<void>;
}

function getCategoryIcon(category: TimelineCategory) {
  switch (category) {
    case 'vacuna':
      return <Syringe size={16} aria-hidden="true" />;
    case 'desparasitacion':
      return <ShieldAlert size={16} aria-hidden="true" />;
    case 'consulta':
    case 'control':
      return <Stethoscope size={16} aria-hidden="true" />;
    case 'examen':
    case 'resultado':
      return <FlaskConical size={16} aria-hidden="true" />;
    case 'medicamento':
    case 'tratamiento':
      return <Pill size={16} aria-hidden="true" />;
    case 'peso':
      return <Scale size={16} aria-hidden="true" />;
    case 'cirugia':
    case 'hospitalizacion':
      return <Hospital size={16} aria-hidden="true" />;
    case 'cita':
      return <Calendar size={16} aria-hidden="true" />;
    case 'documento':
      return <FileText size={16} aria-hidden="true" />;
    case 'diagnostico':
    case 'procedimiento':
      return <Activity size={16} aria-hidden="true" />;
    default:
      return <HeartPulse size={16} aria-hidden="true" />;
  }
}

export type TimelineMarkerVariant =
  | 'vaccine'
  | 'consult'
  | 'lab'
  | 'treatment'
  | 'clinical'
  | 'document'
  | 'neutral';

export function getTimelineMarkerVariant(category: TimelineCategory): TimelineMarkerVariant {
  switch (category) {
    case 'vacuna':
    case 'desparasitacion':
      return 'vaccine';
    case 'consulta':
    case 'control':
    case 'cita':
      return 'consult';
    case 'examen':
    case 'resultado':
      return 'lab';
    case 'medicamento':
    case 'tratamiento':
      return 'treatment';
    case 'cirugia':
    case 'hospitalizacion':
    case 'procedimiento':
    case 'diagnostico':
      return 'clinical';
    case 'documento':
      return 'document';
    default:
      return 'neutral';
  }
}

export function PetTimelinePanel({
  petName,
  petSpecies,
  petBirthDate,
  events,
  pendingRecordIds,
  focusedEventId,
  externalSearch = null,
  canManageClinicalProtected = false,
  embedded = false,
  addendaByRecordId = {},
  onLogEvent,
  onDownloadDocument,
  onEditSourceEntry,
  onOpenAddendumModal,
  onVerifyPendingRecord,
}: PetTimelinePanelProps) {
  const [viewMode, setViewMode] = useState<'list' | 'visual'>('list');
  const [search, setSearch] = useState('');
  const timelineSearchRef = useRef<HTMLInputElement>(null);
  const [yearFilter, setYearFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<TimelineCategory | ''>('');
  const [facilityFilter, setFacilityFilter] = useState<VetFacilityFilter>('all');
  const [verificationFilter, setVerificationFilter] = useState<'' | CanonicalVerificationStatus>('');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [visibleCount, setVisibleCount] = useState(20);
  const nextPageAnchor = useRef<HTMLLIElement>(null);
  const [pageFocusId, setPageFocusId] = useState<string | null>(null);
  useEffect(() => {
    if (!pageFocusId) return;
    nextPageAnchor.current?.focus();
    setPageFocusId(null);
  }, [pageFocusId]);
  const detailReturnFocus = useRef<HTMLButtonElement>(null);
  const [verifyingId, setVerifyingId] = useState('');

  useEffect(() => {
    if (!externalSearch) return;
    setSearch(externalSearch.query);
    setYearFilter('');
    setCategoryFilter('');
    setFacilityFilter('all');
    setVerificationFilter('');
    setClinicFilter('');
    setProfFilter('');
  }, [externalSearch]);
  const [clinicFilter, setClinicFilter] = useState('');
  const [profFilter, setProfFilter] = useState('');

  const [selectedEvent, setSelectedEvent] = useState<TimelineEvent | null>(null);
  const detailDialogRef = useRef<HTMLDialogElement | null>(null);
  const addDialogRef = useRef<HTMLDialogElement | null>(null);

  const [savingEvent, setSavingEvent] = useState(false);
  const [eventError, setEventError] = useState('');
  const [vaccineProtocolId, setVaccineProtocolId] = useState<VaccineProtocolId>(() =>
    inferVaccineProtocolId('', petSpecies)
  );
  const [vaccineRegimen, setVaccineRegimen] = useState<VaccineDoseRegimen>('estandar');
  const [manualNextDueEdited, setManualNextDueEdited] = useState(false);
  const [draft, setDraft] = useState<ClinicalEventDraft>({
    category: 'consulta',
    title: '',
    date: new Date().toISOString().slice(0, 10),
    clinicName: '',
    facilityType: 'auto',
    professionalName: '',
    weightKg: '',
    severityOrDose: '',
    nextDueDate: '',
    notes: '',
  });

  const years = useMemo(
    () => Array.from(new Set(events.map((e) => e.year).filter(Boolean))).sort((a, b) => b.localeCompare(a)),
    [events]
  );

  const categories = useMemo(() => {
    const map = new Map<TimelineCategory, string>();
    for (const e of events) map.set(e.category, e.categoryLabel);
    return Array.from(map.entries());
  }, [events]);

  const clinics = useMemo(
    () => Array.from(new Set(events.map((e) => e.clinicName).filter(Boolean))).sort(),
    [events]
  );

  const professionals = useMemo(
    () => Array.from(new Set(events.map((e) => e.professionalName).filter(Boolean))).sort(),
    [events]
  );

  const filteredEvents = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('es');
    const matched = events.filter((ev) => {
      if (yearFilter && ev.year !== yearFilter) return false;
      if (categoryFilter && ev.category !== categoryFilter) return false;
      if (verificationFilter && ev.verificationStatus !== verificationFilter) return false;
      if (clinicFilter && ev.clinicName !== clinicFilter) return false;
      if (profFilter && ev.professionalName !== profFilter) return false;
      const evFacility =
        ev.facilityType ??
        resolveVetFacilityType({
          clinicName: [ev.clinicName, ev.professionalName].filter(Boolean).join(' · '),
        });
      if (!matchesVetFacilityFilter(evFacility, facilityFilter)) return false;
      if (!q) return true;
      return `${ev.title} ${ev.description} ${ev.clinicName} ${ev.professionalName} ${ev.categoryLabel} ${ev.verificationLabel}`
        .toLocaleLowerCase('es')
        .includes(q);
    });
    return [...matched].sort((a, b) =>
      (Number(b.id === focusedEventId) - Number(a.id === focusedEventId)) ||
      (sortOrder === 'asc' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date))
    );
  }, [
    events,
    yearFilter,
    categoryFilter,
    verificationFilter,
    clinicFilter,
    profFilter,
    facilityFilter,
    search,
    sortOrder,
    focusedEventId,
  ]);

  const visibleEvents = useMemo(
    () => filteredEvents.slice(0, visibleCount),
    [filteredEvents, visibleCount]
  );

  const groupedEvents = useMemo(() => {
    const groups: Array<{ yearMonth: string; label: string; items: TimelineEvent[] }> = [];
    const monthFmt = new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' });
    for (const ev of visibleEvents) {
      const ym = ev.yearMonth || ev.year || 'Sin fecha';
      let group = groups.find((g) => g.yearMonth === ym);
      if (!group) {
        let label = ym;
        if (/^\d{4}-\d{2}$/.test(ym)) {
          const [y, m] = ym.split('-').map(Number);
          const raw = monthFmt.format(new Date(y, m - 1, 1));
          label = raw.charAt(0).toUpperCase() + raw.slice(1);
        }
        group = { yearMonth: ym, label, items: [] };
        groups.push(group);
      }
      group.items.push(ev);
    }
    return groups;
  }, [visibleEvents]);

  const focusedRowRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (focusedEventId) focusedRowRef.current?.focus();
  }, [focusedEventId]);

  const hasFilters = Boolean(
    search ||
      yearFilter ||
      categoryFilter ||
      verificationFilter ||
      facilityFilter !== 'all' ||
      clinicFilter ||
      profFilter
  );

  const openDetailModal = (ev: TimelineEvent, trigger: HTMLButtonElement) => {
    detailReturnFocus.current = trigger;
    setSelectedEvent(ev);
    detailDialogRef.current?.showModal();
  };

  const openAddModal = () => {
    setEventError('');
    setVaccineProtocolId(inferVaccineProtocolId('', petSpecies));
    setVaccineRegimen('estandar');
    setManualNextDueEdited(false);
    setDraft({
      category: 'consulta',
      title: '',
      date: new Date().toISOString().slice(0, 10),
      clinicName: '',
      facilityType: 'auto',
      professionalName: '',
      weightKg: '',
      severityOrDose: '',
      nextDueDate: '',
      notes: '',
    });
    addDialogRef.current?.showModal();
  };

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    setEventError('');
    if (!canManageClinicalProtected) {
      setEventError(
        'Entrada bloqueada: solo las clínicas veterinarias autorizadas pueden registrar o modificar eventos clínicos.'
      );
      return;
    }
    if (!draft.title.trim()) {
      setEventError('Escribe un título o motivo para el evento.');
      return;
    }
    if (draft.weightKg.trim()) {
      const w = Number(draft.weightKg.trim().replace(',', '.'));
      if (!Number.isFinite(w) || w <= 0 || w > 250) {
        setEventError('El peso debe estar entre 0.01 y 250 kg.');
        return;
      }
    }
    if (draft.nextDueDate && draft.date && draft.nextDueDate < draft.date) {
      setEventError('La próxima fecha debe ser igual o posterior a la fecha del evento.');
      return;
    }
    setSavingEvent(true);
    try {
      await onLogEvent(draft);
      addDialogRef.current?.close();
    } catch (err) {
      setEventError(err instanceof Error ? err.message : 'No se pudo guardar el evento.');
    } finally {
      setSavingEvent(false);
    }
  };

  const WrapperTag = embedded ? 'div' : 'section';
  return (
    <WrapperTag
      className={embedded ? 'timeline-embedded zws-timeline' : 'card timeline-section zws-timeline'}
      aria-labelledby="timelineHeading"
    >
      <div className="bar">
        <div>
          {embedded ? (
            <h3 id="timelineHeading" className="timeline-embedded-title">
              Línea cronológica clínica de {petName}
            </h3>
          ) : (
            <h2 id="timelineHeading">Historial de salud y peso de {petName}</h2>
          )}
          <p className="muted timeline-sub">
            Recorrido cronológico unificado de registro, peso, vacunas, eventos clínicos, documentos y citas.
          </p>
        </div>
        {canManageClinicalProtected ? (
          <button type="button" className="pp-btn" onClick={openAddModal}>
            <Plus size={16} aria-hidden="true" />
            Registrar evento clínico
          </button>
        ) : (
          <span className="readonly-clinic-badge">
            Solo visualización · Eventos administrados por clínica
          </span>
        )}
      </div>

      {!canManageClinicalProtected ? (
        <ClinicalPermissionAlert
          compact
          title="Eventos clínicos exclusivos de la clínica veterinaria"
          message="La opción Registrar evento clínico y su edición están reservadas para clínicas veterinarias autorizadas. Puedes visualizar aquí toda la información registrada por la clínica."
        />
      ) : null}

      <div
        className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 mb-4"
        role="tablist"
        aria-label="Modo de visualización del historial"
      >
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'list'}
          onClick={() => setViewMode('list')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
            viewMode === 'list'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Lista clínica
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'visual'}
          onClick={() => setViewMode('visual')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer ${
            viewMode === 'visual'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          Línea de vida visual
        </button>
      </div>

      {viewMode === 'visual' ? (
        <LifeTimelineVisual
          petName={petName}
          birthDate={petBirthDate}
          events={events}
          onInspectEvent={(ev) => {
            setSelectedEvent(ev);
            detailDialogRef.current?.showModal();
          }}
        />
      ) : (
      <>
      <div className="timeline-toolbar-top">
        <label className="pp-label timeline-search-wide">
          Buscar en el historial de salud
          <input
            className="pp-input"
            type="search"
            ref={timelineSearchRef}
            placeholder="Ej. antirrábica, dermatología, control, clínica..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(20);
            }}
          />
        </label>

        <div className="timeline-toolbar-actions">
          <button
            type="button"
            className="pp-btn alt"
            onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
          >
            Orden: {sortOrder === 'desc' ? 'Más reciente' : 'Cronológico antiguo'}
          </button>
          <button
            type="button"
            className="pp-btn alt"
            aria-expanded={showAdvancedFilters}
            onClick={() => setShowAdvancedFilters((prev) => !prev)}
          >
            {showAdvancedFilters ? 'Ocultar filtros' : 'Filtros clínicos'}
          </button>
        </div>
      </div>

      {showAdvancedFilters ? (
        <div className="timeline-filters-grid">
          <label className="pp-label">
            Año
            <select
              className="pp-select"
              value={yearFilter}
              onChange={(e) => setYearFilter(e.target.value)}
            >
              <option value="">Todos los años</option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label className="pp-label">
            Tipo de evento
            <select
              className="pp-select"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as TimelineCategory | '')}
            >
              <option value="">Todas las categorías</option>
              {categories.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </label>

          <label className="pp-label">
            Verificación / Origen
            <select
              className="pp-select"
              value={verificationFilter}
              onChange={(e) =>
                setVerificationFilter(e.target.value as '' | CanonicalVerificationStatus)
              }
            >
              <option value="">Todos los estados</option>
              {(Object.keys(CANONICAL_VERIFICATION_META) as CanonicalVerificationStatus[]).map(
                (key) => (
                  <option key={key} value={key}>
                    {CANONICAL_VERIFICATION_META[key].label}
                  </option>
                )
              )}
            </select>
          </label>

          <label className="pp-label">
            Tipo de veterinaria
            <select
              className="pp-select"
              aria-label="Filtrar timeline por tipo de veterinaria"
              value={facilityFilter}
              onChange={(e) => setFacilityFilter(e.target.value as VetFacilityFilter)}
            >
              <option value="all">Todas (Clínica y Consultorio)</option>
              <option value="clinica">Clínica</option>
              <option value="consultorio">Consultorio</option>
            </select>
          </label>

          <label className="pp-label">
            Establecimiento
            <select
              className="pp-select"
              value={clinicFilter}
              onChange={(e) => setClinicFilter(e.target.value)}
            >
              <option value="">Todos</option>
              {clinics.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>

          <label className="pp-label">
            Profesional
            <select
              className="pp-select"
              value={profFilter}
              onChange={(e) => setProfFilter(e.target.value)}
            >
              <option value="">Todos</option>
              {professionals.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      {hasFilters ? (
        <div className="filter-clear-row">
          <button
            type="button"
            className="pp-btn alt"
            onClick={() => {
              setSearch('');
              setYearFilter('');
              setCategoryFilter('');
              setVerificationFilter('');
              setFacilityFilter('all');
              setClinicFilter('');
              setProfFilter('');
              setVisibleCount(20);
            }}
          >
            Limpiar filtros del historial de salud
          </button>
        </div>
      ) : null}

      {filteredEvents.length === 0 ? (
        <div className="premium-empty-state">
          <div className="premium-empty-icon" aria-hidden="true"><Search size={24} /></div>
          <strong>{search || yearFilter || categoryFilter || facilityFilter !== 'all' || verificationFilter || clinicFilter || profFilter ? 'No encontramos eventos' : 'Aún no hay eventos en el historial'}</strong>
          {search || yearFilter || categoryFilter || facilityFilter !== 'all' || verificationFilter || clinicFilter || profFilter ? (
            <>
              <p className="muted">Quita los filtros para recuperar todos los eventos disponibles.</p>
              <button type="button" className="pp-btn alt" onClick={() => {
                setSearch(''); setYearFilter(''); setCategoryFilter(''); setFacilityFilter('all');
                setVerificationFilter(''); setClinicFilter(''); setProfFilter(''); setVisibleCount(20);
                timelineSearchRef.current?.focus();
              }}>Quitar filtros del historial</button>
            </>
          ) : (
            <p className="muted">{canManageClinicalProtected ? 'Usa «Registrar evento clínico» cuando tengas un evento que documentar.' : 'Cuando la clínica registre un evento autorizado, aparecerá aquí.'}</p>
          )}
        </div>
      ) : (
        <>
          <details className="zws-timeline-legend"><summary>Código de colores por categoría</summary><div className="timeline-color-legend" aria-label="Código de colores por categoría">
            <span className="timeline-legend-item">
              <span className="timeline-legend-swatch timeline-marker--consult" aria-hidden="true" />
              Consultas y controles
            </span>
            <span className="timeline-legend-item">
              <span className="timeline-legend-swatch timeline-marker--vaccine" aria-hidden="true" />
              Vacunas y prevención
            </span>
            <span className="timeline-legend-item">
              <span className="timeline-legend-swatch timeline-marker--lab" aria-hidden="true" />
              Laboratorio y exámenes
            </span>
            <span className="timeline-legend-item">
              <span className="timeline-legend-swatch timeline-marker--treatment" aria-hidden="true" />
              Tratamientos
            </span>
            <span className="timeline-legend-item">
              <span className="timeline-legend-swatch timeline-marker--clinical" aria-hidden="true" />
              Diagnósticos y procedimientos
            </span>
            <span className="timeline-legend-item">
              <span className="timeline-legend-swatch timeline-marker--document" aria-hidden="true" />
              Documentos
            </span>
          </div></details>
          <p className="zws-results-count" role="status">
            {petName}: {visibleEvents.length} de {filteredEvents.length} {filteredEvents.length === 1 ? 'evento' : 'eventos'} del historial
          </p>
          <div className="timeline-groups-wrap">
            {groupedEvents.map((grp) => (
              <div key={grp.yearMonth} className="timeline-month-group">
                <div className="timeline-month-heading">
                  <span>{grp.label}</span>
                  <small className="tabular-nums">{grp.items.length}</small>
                </div>
                <ol className="timeline-list">
                  {grp.items.map((ev) => {
                    const meta =
                      CANONICAL_VERIFICATION_META[ev.verificationStatus] ||
                      CANONICAL_VERIFICATION_META.aportado_propietario;
                    const recAddendaCount =
                      addendaByRecordId[ev.sourceId]?.length ?? ev.addendaCount ?? 0;
                    return (
                      <li key={ev.id} className="timeline-item"
                        ref={ev.id === pageFocusId ? nextPageAnchor : ev.id === focusedEventId ? focusedRowRef : undefined}
                        tabIndex={-1}
                        aria-label={ev.id === focusedEventId ? 'Indicación clínica seleccionada' : undefined}>
                        <div
                          className={`timeline-marker timeline-marker--${getTimelineMarkerVariant(ev.category)}`}
                          aria-hidden="true"
                        >
                          {getCategoryIcon(ev.category)}
                        </div>
                        <div className="timeline-content">
                          <div className="timeline-item-top">
                            <span className="timeline-date tabular-nums">{formatClinicalDate(ev.date)}</span>
                            <span className="timeline-meta-sep">·</span>
                            <span className="timeline-category-label">{ev.categoryLabel}</span>
                            <span className="timeline-meta-sep">·</span>
                            <span
                              className={`timeline-verification zh-verif-tag is-${meta.tone} ${
                                meta.isClinicVerified ? 'verified' : ''
                              }`}
                            >
                              {ev.verificationStatus === 'aportado_propietario' ? 'Aporte del tutor' : meta.shortLabel}
                            </span>
                            {recAddendaCount > 0 ? (
                              <>
                                <span className="timeline-meta-sep">·</span>
                                <span className="zh-verif-tag is-addendum tabular-nums">
                                  {recAddendaCount} {recAddendaCount === 1 ? 'adenda' : 'adendas'}
                                </span>
                              </>
                            ) : null}
                            {ev.facilityType && ev.facilityType !== 'sin_especificar' ? (
                              <>
                                <span className="timeline-meta-sep">·</span>
                                <span className={`vet-facility-badge facility-${ev.facilityType}`}>
                                  {VET_FACILITY_LABEL[ev.facilityType]}
                                </span>
                              </>
                            ) : null}
                            {pendingRecordIds?.has(ev.sourceId) ? (
                              <>
                                <span className="timeline-meta-sep">·</span>
                                <span className="pending-sync-tag">
                                  <Clock size={12} aria-hidden="true" />
                                  Pendiente de sincronizar
                                </span>
                              </>
                            ) : null}
                          </div>

                          <h3 className="timeline-item-title">{ev.title}</h3>
                          {ev.id === focusedEventId && ev.followUpDate && (
                            <p><strong>Control indicado:</strong> {ev.followUpDate} · No es una cita reservada.</p>
                          )}
                          {ev.description ? <p className="timeline-item-desc">{ev.description}</p> : null}

                          <div className="timeline-item-footer">
                            <span className="muted timeline-place">
                              {[ev.clinicName, ev.professionalName].filter(Boolean).join(' · ')}
                              {ev.relatedDocuments.length > 0
                                ? ` · Adjunto: ${ev.relatedDocuments.join(', ')}`
                                : ''}
                            </span>
                            <button
                              type="button"
                              className="pp-btn alt timeline-detail-btn"
                              onClick={(event) => openDetailModal(ev, event.currentTarget)}
                            >
                              Ver detalle
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            ))}
          </div>

          {filteredEvents.length > visibleCount ? (
            <div className="timeline-load-more-row">
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  setPageFocusId(filteredEvents[visibleCount]?.id ?? null);
                  setVisibleCount((prev) => prev + 20);
                }}
              >
                Cargar más eventos ({filteredEvents.length - visibleCount} restantes)
              </button>
            </div>
          ) : null}
        </>
      )}
      </>
      )}

      {/* Event detail modal */}
      <dialog ref={detailDialogRef} className="pp-dialog" aria-labelledby="tlDetailTitle" onClose={() => {
        if (detailReturnFocus.current?.isConnected) detailReturnFocus.current.focus({ preventScroll: true });
      }}>
        {selectedEvent ? (
          <div>
            <p className="muted timeline-modal-kicker">
              {selectedEvent.categoryLabel} · {formatClinicalDate(selectedEvent.date)}
            </p>
            <h2 id="tlDetailTitle">{selectedEvent.title}</h2>
            <p className="timeline-modal-status">
              Estado de verificación: <strong>{selectedEvent.verificationLabel}</strong>
            </p>
            <p className="muted">
              Trazabilidad: ID <span className="tabular-nums">{selectedEvent.sourceId}</span>
              {selectedEvent.clinicalSourceType ? ` · Fuente ${selectedEvent.clinicalSourceType}` : ''}
              {selectedEvent.creatorUid ? ` · Emisor ${selectedEvent.creatorUid.slice(0, 8)}…` : ''}
            </p>
            {selectedEvent.clinicName || selectedEvent.professionalName ? (
              <p>
                <strong>Atención:</strong>{' '}
                {[selectedEvent.clinicName, selectedEvent.professionalName].filter(Boolean).join(' · ')}
              </p>
            ) : null}
            {selectedEvent.weightKg ? (
              <p className="tabular-nums">
                <strong>Peso registrado:</strong> {selectedEvent.weightKg} kg
              </p>
            ) : null}
            {selectedEvent.followUpDate ? (
              <p className="tabular-nums">
                <strong>Seguimiento / próximo control:</strong> {selectedEvent.followUpDate}
              </p>
            ) : null}
            {selectedEvent.description ? (
              <p className="visit-notes">{selectedEvent.description}</p>
            ) : null}

            {(addendaByRecordId[selectedEvent.sourceId] || []).length > 0 ? (
              <div className="zh-detail-addenda-box">
                <h4>
                  Historial de adendas clínicas ({addendaByRecordId[selectedEvent.sourceId].length})
                </h4>
                <ul className="zh-clean-list">
                  {addendaByRecordId[selectedEvent.sourceId].map((add) => (
                    <li key={add.id} className="zh-list-row is-stacked">
                      <strong>{add.newSnapshot.title}</strong>
                      <small>
                        <span className="tabular-nums">{add.createdAtIso.slice(0, 10)}</span> ·{' '}
                        {add.clinicName} ({add.professionalName || 'Clínica'}) · Motivo:{' '}
                        {add.correctionReason}
                      </small>
                      {add.newSnapshot.notes ? <p className="zh-row-detail">{add.newSnapshot.notes}</p> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!canManageClinicalProtected ? (
              <div className="timeline-readonly-detail-note">
                <ClinicalPermissionAlert
                  compact
                  title={
                    selectedEvent.sourceType === 'document'
                      ? 'Documento clínico de solo lectura'
                      : 'Evento clínico de solo lectura'
                  }
                  message="Solo las clínicas veterinarias autorizadas pueden modificar, adjuntar o verificar expedientes, vacunas, exámenes y eventos clínicos."
                />
              </div>
            ) : null}

            <div className="controls dialog-actions-spaced">
              {selectedEvent.fileDataUrl && selectedEvent.fileName ? (
                <DocumentPreviewAction key={selectedEvent.id} title={selectedEvent.title} label="Ver adjunto"
                  source={{ fileDataUrl: selectedEvent.fileDataUrl, fileName: selectedEvent.fileName }} />
              ) : null}
              {selectedEvent.fileDataUrl && selectedEvent.fileName ? (
                <button
                  type="button"
                  className="pp-btn"
                  onClick={() =>
                    onDownloadDocument(selectedEvent.fileDataUrl!, selectedEvent.fileName!)
                  }
                >
                  <Download size={16} aria-hidden="true" />
                  Descargar adjunto
                </button>
              ) : null}

              {canManageClinicalProtected &&
              selectedEvent.sourceType === 'record' &&
              !isClinicVerifiedStatus(selectedEvent.verificationStatus) &&
              onVerifyPendingRecord ? (
                <button
                  type="button"
                  className="pp-btn"
                  disabled={verifyingId === selectedEvent.sourceId}
                  onClick={async () => {
                    setVerifyingId(selectedEvent.sourceId);
                    try {
                      await onVerifyPendingRecord(selectedEvent);
                      detailDialogRef.current?.close();
                    } finally {
                      setVerifyingId('');
                    }
                  }}
                >
                  {verifyingId === selectedEvent.sourceId
                    ? 'Verificando…'
                    : 'Verificar registro clínico'}
                </button>
              ) : null}

              {canManageClinicalProtected &&
              selectedEvent.sourceType === 'record' &&
              onOpenAddendumModal ? (
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => {
                    detailDialogRef.current?.close();
                    onOpenAddendumModal(selectedEvent);
                  }}
                >
                  Agregar adenda clínica
                </button>
              ) : null}

              {onEditSourceEntry &&
              canManageClinicalProtected &&
              !isClinicVerifiedStatus(selectedEvent.verificationStatus) &&
              ((selectedEvent.sourceType === 'record') ||
                (selectedEvent.sourceType === 'document' &&
                  selectedEvent.category !== 'control' &&
                  selectedEvent.category !== 'peso')) ? (
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => {
                    detailDialogRef.current?.close();
                    onEditSourceEntry(selectedEvent.sourceType, selectedEvent.sourceId);
                  }}
                >
                  Editar borrador
                </button>
              ) : null}

              <button
                type="button"
                className="pp-btn alt"
                onClick={() => detailDialogRef.current?.close()}
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : null}
      </dialog>

      {/* Register new clinical event modal */}
      <dialog ref={addDialogRef} className="pp-dialog" aria-labelledby="addTlEventTitle">
        <form
          className={!canManageClinicalProtected ? 'is-permission-locked' : undefined}
          onSubmit={(e) => void handleCreateEvent(e)}
        >
          <h2 id="addTlEventTitle">Registrar evento en el historial de salud</h2>
          <p className="muted">
            Registra diagnósticos, exámenes, resultados, tratamientos, cirugías, desparasitaciones, hospitalizaciones o controles.
          </p>

          {!canManageClinicalProtected ? (
            <ClinicalPermissionAlert
              title="Registro clínico exclusivo de clínicas veterinarias"
              message="Entrada bloqueada: no cuentas con permisos veterinarios activos para registrar o editar eventos clínicos."
            />
          ) : null}

          <div className="wizard-two-col">
            <label className="pp-label">
              Categoría clínica
              <select
                className="pp-select"
                disabled={!canManageClinicalProtected || savingEvent}
                value={draft.category}
                onChange={(e) => {
                  if (!canManageClinicalProtected) return;
                  const nextCat = e.target.value as RecordCategory;
                  if (nextCat === 'vacuna') {
                    const inferred = inferVaccineProtocolId(draft.title, petSpecies);
                    const sug = suggestNextVaccineDose({
                      protocolId: inferred,
                      applicationDate: draft.date,
                      regimen: vaccineRegimen,
                    });
                    setVaccineProtocolId(inferred);
                    setDraft((prev) => ({
                      ...prev,
                      category: nextCat,
                      nextDueDate:
                        !manualNextDueEdited && !prev.nextDueDate
                          ? sug.suggestedDate
                          : prev.nextDueDate,
                    }));
                  } else {
                    setDraft((prev) => ({ ...prev, category: nextCat }));
                  }
                }}
              >
                {RECORD_CATEGORY_OPTIONS.filter(
                  (opt) => canManageClinicalProtected || opt.value !== 'control'
                ).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="pp-label">
              Fecha *
              <input
                className="pp-input"
                type="date"
                required
                disabled={!canManageClinicalProtected || savingEvent}
                readOnly={!canManageClinicalProtected}
                value={draft.date}
                onChange={(e) => {
                  if (!canManageClinicalProtected) return;
                  const nextDate = e.target.value;
                  setDraft((prev) => {
                    if (prev.category === 'vacuna' && !manualNextDueEdited) {
                      const sug = suggestNextVaccineDose({
                        protocolId: vaccineProtocolId,
                        applicationDate: nextDate,
                        regimen: vaccineRegimen,
                      });
                      return { ...prev, date: nextDate, nextDueDate: sug.suggestedDate };
                    }
                    return { ...prev, date: nextDate };
                  });
                }}
              />
            </label>
          </div>

          {draft.category === 'vacuna' && canManageClinicalProtected ? (
            <VaccineSuggestionPanel
              species={petSpecies}
              protocolId={vaccineProtocolId}
              regimen={vaccineRegimen}
              applicationDate={draft.date}
              currentNextDueDate={draft.nextDueDate}
              titleValue={draft.title}
              onSelectProtocol={(nextId, nextTitle, suggestedDueDate) => {
                setVaccineProtocolId(nextId);
                setManualNextDueEdited(false);
                setDraft((prev) => ({
                  ...prev,
                  title: nextTitle,
                  nextDueDate: suggestedDueDate,
                }));
              }}
              onChangeRegimen={(nextReg, suggestedDueDate) => {
                setVaccineRegimen(nextReg);
                setManualNextDueEdited(false);
                setDraft((prev) => ({ ...prev, nextDueDate: suggestedDueDate }));
              }}
              onApplySuggestedDate={(suggestedDueDate) => {
                setManualNextDueEdited(false);
                setDraft((prev) => ({ ...prev, nextDueDate: suggestedDueDate }));
              }}
            />
          ) : null}

          <label className="pp-label">
            Título o descripción breve *
            <input
              className="pp-input"
              required
              maxLength={120}
              disabled={!canManageClinicalProtected || savingEvent}
              readOnly={!canManageClinicalProtected}
              placeholder={
                draft.category === 'vacuna'
                  ? 'Ej. Vacuna antirrábica o Séxtuple'
                  : 'Ej. Ecografía abdominal o Desparasitación interna'
              }
              value={draft.title}
              onChange={(e) => {
                if (!canManageClinicalProtected) return;
                const nextTitle = e.target.value;
                setDraft((prev) => {
                  if (prev.category === 'vacuna') {
                    const inferred = inferVaccineProtocolId(nextTitle, petSpecies);
                    if (inferred !== 'personalizada' && inferred !== vaccineProtocolId) {
                      setVaccineProtocolId(inferred);
                      if (!manualNextDueEdited) {
                        const sug = suggestNextVaccineDose({
                          protocolId: inferred,
                          applicationDate: prev.date,
                          regimen: vaccineRegimen,
                        });
                        return { ...prev, title: nextTitle, nextDueDate: sug.suggestedDate };
                      }
                    }
                  }
                  return { ...prev, title: nextTitle };
                });
              }}
            />
          </label>

          <div className="wizard-two-col">
            <label className="pp-label">
              Establecimiento / Clínica
              <input
                className="pp-input"
                maxLength={60}
                disabled={!canManageClinicalProtected || savingEvent}
                readOnly={!canManageClinicalProtected}
                placeholder="Ej. Clínica Bosque Verde"
                value={draft.clinicName}
                onChange={(e) => {
                  if (!canManageClinicalProtected) return;
                  setDraft((prev) => ({ ...prev, clinicName: e.target.value }));
                }}
              />
            </label>
            <label className="pp-label">
              Profesional tratante
              <input
                className="pp-input"
                maxLength={60}
                disabled={!canManageClinicalProtected || savingEvent}
                readOnly={!canManageClinicalProtected}
                placeholder="Ej. Dra. Camila Restrepo"
                value={draft.professionalName}
                onChange={(e) => {
                  if (!canManageClinicalProtected) return;
                  setDraft((prev) => ({ ...prev, professionalName: e.target.value }));
                }}
              />
            </label>
          </div>

          <label className="pp-label">
            Tipo de veterinaria
            <select
              className="pp-select"
              disabled={!canManageClinicalProtected || savingEvent}
              value={draft.facilityType}
              onChange={(e) => {
                if (!canManageClinicalProtected) return;
                setDraft((prev) => ({
                  ...prev,
                  facilityType: e.target.value as VetFacilitySelection,
                }));
              }}
            >
              <option value="auto">Detectar automáticamente según nombre</option>
              <option value="clinica">Clínica veterinaria</option>
              <option value="consultorio">Consultorio veterinario</option>
            </select>
          </label>

          <div className={canManageClinicalProtected ? 'wizard-two-col' : ''}>
            {canManageClinicalProtected ? (
              <label className="pp-label">
                Peso en la atención (kg, opcional)
                <input
                  className="pp-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="250"
                  disabled={!canManageClinicalProtected || savingEvent}
                  readOnly={!canManageClinicalProtected}
                  placeholder="Ej. 18.4"
                  value={draft.weightKg}
                  onChange={(e) => {
                    if (!canManageClinicalProtected) return;
                    setDraft((prev) => ({ ...prev, weightKg: e.target.value }));
                  }}
                />
              </label>
            ) : null}
            <label className="pp-label">
              Dosis / lote / severidad (opcional)
              <input
                className="pp-input"
                maxLength={80}
                disabled={!canManageClinicalProtected || savingEvent}
                readOnly={!canManageClinicalProtected}
                placeholder="Ej. Lote 2026-A o 5.4 mg"
                value={draft.severityOrDose}
                onChange={(e) => {
                  if (!canManageClinicalProtected) return;
                  setDraft((prev) => ({ ...prev, severityOrDose: e.target.value }));
                }}
              />
            </label>
          </div>

          <label className="pp-label">
            Próximo refuerzo o control (opcional)
            <input
              className="pp-input"
              type="date"
              disabled={!canManageClinicalProtected || savingEvent}
              readOnly={!canManageClinicalProtected}
              value={draft.nextDueDate}
              onChange={(e) => {
                if (!canManageClinicalProtected) return;
                setManualNextDueEdited(true);
                setDraft((prev) => ({ ...prev, nextDueDate: e.target.value }));
              }}
            />
          </label>

          <label className="pp-label">
            Notas e indicaciones clínicas
            <textarea
              className="pp-textarea"
              maxLength={700}
              disabled={!canManageClinicalProtected || savingEvent}
              readOnly={!canManageClinicalProtected}
              value={draft.notes}
              onChange={(e) => {
                if (!canManageClinicalProtected) return;
                setDraft((prev) => ({ ...prev, notes: e.target.value }));
              }}
            />
          </label>

          {eventError ? (
            <p role="alert" className="wizard-error">
              {eventError}
            </p>
          ) : null}

          <div className="controls dialog-actions-spaced">
            <button
              type="submit"
              className="pp-btn"
              disabled={!canManageClinicalProtected || savingEvent}
            >
              {savingEvent ? 'Guardando…' : 'Guardar evento'}
            </button>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => addDialogRef.current?.close()}
            >
              Cancelar
            </button>
          </div>
        </form>
      </dialog>
    </WrapperTag>
  );
}

