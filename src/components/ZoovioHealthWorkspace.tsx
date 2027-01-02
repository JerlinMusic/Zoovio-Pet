import { DocumentPreviewAction } from './DocumentPreviewAction';
import { AvatarInitial } from './AvatarInitial';
import { formatClinicalDate } from '../lib/zoovioDesign';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  Building2,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileBadge2,
  FileJson,
  FilePlus2,
  HeartPulse,
  Hospital,
  Lock,
  Pill,
  Plus,
  Scale,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Trash2,
  Upload,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  Appointment,
  Clinic,
  HealthAccessCategory,
  HealthAccessGrant,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  OwnerMedicationAdherenceLog,
  Pet,
  PetDocument,
  PetPassport,
  RecordCategory,
} from '../types/zoovioPet';
import {
  ALL_HEALTH_ACCESS_CATEGORIES,
  CANONICAL_VERIFICATION_META,
  detectDuplicateClinicalImport,
  type ZoovioHealthProfile,
} from '../lib/zoovioHealth';
import {
  INTEROPERABILITY_TECHNICAL_DOC,
  buildInteroperabilityBundleV1,
  buildVeterinaryFhirCompatibleBundle,
  validateInteroperabilityBundleV1,
} from '../lib/interoperability';
import { verifyBackupIntegrity } from '../lib/backupIntegrity';
import type { UnifiedTreatmentEvent } from '../lib/careHub';
import type { TimelineEvent } from '../lib/timeline';
import { matchesClinicalFollowUp, type ClinicalFollowUp } from '../lib/intelligentContinuity';
import { PetTimelinePanel, type ClinicalEventDraft } from './PetTimelinePanel';
import { TreatmentsRemindersSection } from './TreatmentsRemindersSection';
import { WeightEvolutionTimelineCard } from './WeightEvolutionTimelineCard';
import type { WeightChartPoint } from './PetWeightChart';

export type ZoovioHealthSectionId =
  | 'resumen'
  | 'historial'
  | 'vacunas'
  | 'alergias'
  | 'tratamientos'
  | 'examenes'
  | 'procedimientos'
  | 'peso'
  | 'documentos'
  | 'autorizaciones';

const SECTION_TABS: Array<{
  id: ZoovioHealthSectionId;
  label: string;
  icon: React.ReactNode;
}> = [
  { id: 'resumen', label: 'Resumen sanitario', icon: <HeartPulse size={15} /> },
  { id: 'historial', label: 'Historial de salud', icon: <ClipboardList size={15} /> },
  { id: 'vacunas', label: 'Vacunación y prevención', icon: <Syringe size={15} /> },
  { id: 'alergias', label: 'Alergias y antecedentes', icon: <ShieldAlert size={15} /> },
  { id: 'tratamientos', label: 'Tratamientos y medicamentos', icon: <Pill size={15} /> },
  { id: 'examenes', label: 'Exámenes y laboratorio', icon: <Activity size={15} /> },
  { id: 'procedimientos', label: 'Procedimientos y hospitalizaciones', icon: <Hospital size={15} /> },
  { id: 'peso', label: 'Evolución de peso', icon: <Scale size={15} /> },
  { id: 'documentos', label: 'Documentos clínicos', icon: <FileBadge2 size={15} /> },
  { id: 'autorizaciones', label: 'Autorizaciones y privacidad', icon: <Lock size={15} /> },
];

const DOC_TYPE_LABELS: Record<PetDocument['docType'], string> = {
  carne_vacunas: 'Carné de vacunas',
  formula: 'Fórmula médica',
  laboratorio: 'Resultado de laboratorio',
  resumen_atencion: 'Resumen de atención',
  otro: 'Otro documento',
};

interface ZoovioHealthWorkspaceProps {
  pet: Pet;
  passport: PetPassport | null;
  profile: ZoovioHealthProfile;
  records: MedicalRecord[];
  documents: PetDocument[];
  timelineEvents: TimelineEvent[];
  treatmentEvents: UnifiedTreatmentEvent[];
  weightPoints: WeightChartPoint[];
  theme: 'light' | 'dark';
  clinics: Clinic[];
  appointments: Appointment[];
  medicationPlans: MedicationPlan[];
  doseLogs: MedicationDoseLog[];
  ownerAdherenceLogs: OwnerMedicationAdherenceLog[];
  canManageClinicalProtected: boolean;
  isOwnerPortal: boolean;
  isCloudMode?: boolean;
  initialSection?: ZoovioHealthSectionId;
  requestedSection?: 'documentos' | 'historial';
  onRequestedSectionHandled?: () => void;
  focusedFollowUp?: ClinicalFollowUp | null;
  onClearFollowUp?: () => void;
  onBackToPet: () => void;
  onOpenShareModal: (mode: 'grant' | 'export') => void;
  onOpenQuickRecord?: (defaultCategory?: RecordCategory) => void;
  onLogTimelineEvent?: (draft: ClinicalEventDraft) => Promise<void>;
  onOpenAddendumModal: (ev: TimelineEvent) => void;
  onVerifyPendingRecord?: (ev: TimelineEvent) => Promise<void>;
  onRevokeGrant: (grant: HealthAccessGrant) => Promise<void>;
  onRespondAccessRequest: (requestId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onMarkNoKnownAllergies: () => Promise<void>;
  onAddOwnerAllergyNote?: (payload: {
    substance: string;
    reaction: string;
    allergyType: 'alimentaria' | 'farmacologica' | 'ambiental' | 'contacto' | 'otra';
  }) => Promise<void>;
  onUploadDocumentModal?: () => void;
  onPreviewDocument: (docItem: { title: string; fileName: string; fileDataUrl: string }) => void;
  onDownloadDocument: (fileName: string, fileDataUrl: string) => void;
  onAddManualWeightCheckpoint: (input: {
    date: string;
    weightKg: number;
    notes?: string;
  }) => Promise<void>;
  onCreateMedicationPlan?: (draft: {
    petId: string;
    petName: string;
    medicationName: string;
    dosage: string;
    timesPerDay: number;
    dailyTimes: string[];
    startDate: string;
    durationDays: number;
    instructions: string;
    prescribedBy: string;
  }) => Promise<void>;
  onUpdateMedicationPlanStatus?: (
    plan: MedicationPlan,
    status: MedicationPlan['status']
  ) => Promise<void>;
  onToggleDoseTaken?: (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
  }) => Promise<void>;
  onToggleOwnerAdherence: (params: {
    plan: MedicationPlan;
    doseDate: string;
    slotIndex: number;
    scheduledTime: string;
    taken: boolean;
    notes?: string;
  }) => Promise<void>;
  onContactClinicFromPlan: (plan: MedicationPlan) => void;
  onExportQuickFormat: (format: 'pdf' | 'csv' | 'json') => Promise<void>;
}

function getCategoryLabel(key: HealthAccessCategory): string {
  return ALL_HEALTH_ACCESS_CATEGORIES.find((c) => c.key === key)?.label || key;
}

function computeAgeLabel(birthDate?: string): string {
  if (!birthDate) return 'Edad no registrada';
  const parsed = new Date(`${birthDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return birthDate;
  const now = new Date();
  let months =
    (now.getFullYear() - parsed.getFullYear()) * 12 + (now.getMonth() - parsed.getMonth());
  if (months < 0) return birthDate;
  if (months < 12) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  const years = Math.floor(months / 12);
  const rem = months % 12;
  return rem > 0 ? `${years}a ${rem}m` : `${years} ${years === 1 ? 'año' : 'años'}`;
}

export const ZoovioHealthWorkspace: React.FC<ZoovioHealthWorkspaceProps> = ({
  pet,
  passport,
  profile,
  records,
  documents,
  timelineEvents,
  treatmentEvents,
  weightPoints,
  theme,
  clinics,
  medicationPlans,
  doseLogs,
  ownerAdherenceLogs,
  canManageClinicalProtected,
  isOwnerPortal,
  isCloudMode = false,
  initialSection = 'resumen',
  requestedSection,
  onRequestedSectionHandled,
  focusedFollowUp,
  onClearFollowUp,
  onBackToPet,
  onOpenShareModal,
  onOpenQuickRecord,
  onLogTimelineEvent,
  onOpenAddendumModal,
  onVerifyPendingRecord,
  onRevokeGrant,
  onRespondAccessRequest,
  onMarkNoKnownAllergies,
  onAddOwnerAllergyNote,
  onUploadDocumentModal,
  onPreviewDocument,
  onDownloadDocument,
  onAddManualWeightCheckpoint,
  onCreateMedicationPlan,
  onUpdateMedicationPlanStatus,
  onToggleDoseTaken,
  onToggleOwnerAdherence,
  onContactClinicFromPlan,
  onExportQuickFormat,
}) => {
  const [activeSection, setActiveSection] = useState<ZoovioHealthSectionId>(initialSection);
  const moreHealthOptions = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!requestedSection) return;
    setActiveSection(requestedSection);
    if (requestedSection === 'documentos' && moreHealthOptions.current) {
      moreHealthOptions.current.open = true;
    }
    onRequestedSectionHandled?.();
  }, [requestedSection, onRequestedSectionHandled]);
  const [docSearch, setDocSearch] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState<'all' | PetDocument['docType']>('all');
  const [allergySubstance, setAllergySubstance] = useState('');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [allergyType, setAllergyType] = useState<
    'alimentaria' | 'farmacologica' | 'ambiental' | 'contacto' | 'otra'
  >('alimentaria');
  const [allergyBusy, setAllergyBusy] = useState(false);
  const [interopNotice, setInteropNotice] = useState('');
  const [validatedBundle, setValidatedBundle] = useState<{
    fileName: string;
    valid: boolean;
    errors: string[];
    schemaVersion?: string;
    zoovioId?: string;
    petName?: string;
    includedCategories?: string[];
    counts?: { events: number; medications: number; documents: number };
    integrity?: {
      status: 'verified' | 'tampered' | 'unsigned';
      digestShort?: string;
      note?: string;
    };
  } | null>(null);
  const bundleInputRef = useRef<HTMLInputElement>(null);

  const handleExportFhirBundle = () => {
    try {
      const bundle = buildInteroperabilityBundleV1({
        pet,
        passport,
        records,
        documents,
        medicationPlans,
      });
      const fhirBundle = buildVeterinaryFhirCompatibleBundle(bundle);
      const blob = new Blob([JSON.stringify(fhirBundle, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const slug = pet.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      link.href = url;
      link.download = `zoovio-fhir-${slug || 'mascota'}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setInteropNotice(
        `Paquete JSON inspirado en HL7 FHIR R4 generado con ${fhirBundle.entry.length} recursos estructurados.`
      );
    } catch (err) {
      setInteropNotice(
        err instanceof Error
          ? err.message
          : 'No fue posible generar el paquete FHIR compatible.'
      );
    }
  };

  const handleValidateImportedBundle = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const rawText = await file.text();
      const parsed: unknown = JSON.parse(rawText);
      const result = validateInteroperabilityBundleV1(parsed);
      const integrityCheck = await verifyBackupIntegrity(parsed);
      const integrityInfo: {
        status: 'verified' | 'tampered' | 'unsigned';
        digestShort?: string;
        note?: string;
      } =
        integrityCheck.status === 'verified'
          ? {
              status: 'verified',
              digestShort: integrityCheck.computedDigest.slice(0, 12),
            }
          : integrityCheck.status === 'tampered'
          ? {
              status: 'tampered',
              digestShort: integrityCheck.expectedDigest
                ? integrityCheck.expectedDigest.slice(0, 12)
                : undefined,
              note: integrityCheck.reason,
            }
          : {
              status: 'unsigned',
              note: integrityCheck.reason,
            };

      if (result.valid && integrityCheck.status !== 'tampered' && parsed && typeof parsed === 'object') {
        const obj = parsed as {
          schemaVersion?: string;
          patient?: { zoovioId?: string; name?: string };
          scopeSummary?: { includedCategories?: string[] };
          events?: unknown[];
          medications?: unknown[];
          documents?: unknown[];
        };
        setValidatedBundle({
          fileName: file.name,
          valid: true,
          errors: [],
          schemaVersion: obj.schemaVersion,
          zoovioId: obj.patient?.zoovioId,
          petName: obj.patient?.name,
          includedCategories: obj.scopeSummary?.includedCategories || [],
          counts: {
            events: Array.isArray(obj.events) ? obj.events.length : 0,
            medications: Array.isArray(obj.medications) ? obj.medications.length : 0,
            documents: Array.isArray(obj.documents) ? obj.documents.length : 0,
          },
          integrity: integrityInfo,
        });
      } else {
        const combinedErrors = [...result.errors];
        if (integrityCheck.status === 'tampered') {
          combinedErrors.unshift(integrityCheck.reason);
        }
        setValidatedBundle({
          fileName: file.name,
          valid: false,
          errors: combinedErrors,
          integrity: integrityInfo,
        });
      }
    } catch {
      setValidatedBundle({
        fileName: file.name,
        valid: false,
        errors: ['El archivo seleccionado no es un JSON válido legible.'],
      });
    }
  };

  const summary = profile.sanitarySummary;
  const focusedEvent = focusedFollowUp?.petId === pet.id
    ? timelineEvents.find(event => event.sourceType === 'record' && !event.sample &&
        event.sourceId === event.rawRecord?.id && matchesClinicalFollowUp(focusedFollowUp, pet.id, event.rawRecord))
    : undefined;
  const selectSection = (section: ZoovioHealthSectionId) => {
    onClearFollowUp?.();
    setActiveSection(section);
  };

  const filteredDocuments = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return profile.documents.filter((d) => {
      if (docTypeFilter !== 'all' && d.docType !== docTypeFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        d.clinicSource.toLowerCase().includes(q) ||
        d.notes.toLowerCase().includes(q)
      );
    });
  }, [profile.documents, docSearch, docTypeFilter]);

  const potentialDuplicateDocs = useMemo(() => {
    if (!docSearch.trim()) return [];
    return detectDuplicateClinicalImport(
      {
        title: docSearch.trim(),
        date: new Date().toISOString().slice(0, 10),
      },
      profile.documents.map((d) => ({
        id: d.id,
        title: d.title,
        date: d.date,
        fileName: d.fileName,
      }))
    );
  }, [docSearch, profile.documents]);

  const handleSaveSelfAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddOwnerAllergyNote || !allergySubstance.trim()) return;
    setAllergyBusy(true);
    try {
      await onAddOwnerAllergyNote({
        substance: allergySubstance.trim(),
        reaction: allergyReaction.trim() || 'Reacción reportada por propietario',
        allergyType,
      });
      setAllergySubstance('');
      setAllergyReaction('');
    } finally {
      setAllergyBusy(false);
    }
  };

  const renderVerificationBadge = (
    status: keyof typeof CANONICAL_VERIFICATION_META,
    customLabel?: string
  ) => {
    const meta = CANONICAL_VERIFICATION_META[status] || CANONICAL_VERIFICATION_META.aportado_propietario;
    return (
      <span className={`zh-verif-tag is-${meta.tone}`}>
        {customLabel || meta.shortLabel}
      </span>
    );
  };

  return (
    <section className="zh-workspace zws-health-workspace" aria-label="Núcleo sanitario Zoovio Health">
      {/* Compact Patient Clinical Header */}
      <header className="zh-patient-header">
        <div className="zh-patient-identity-block">
          <div className="zh-patient-avatar-wrap">
            {pet.photoUrl ? (
              <img src={pet.photoUrl} alt={pet.name} className="zh-patient-avatar" decoding="async" />
            ) : (
              <div className="zh-patient-avatar zh-avatar-fallback">
                <AvatarInitial name={pet.name} />
              </div>
            )}
          </div>
          <div className="zh-patient-meta">
            <div className="zh-patient-title-row">
              <h2>{pet.name}</h2>
              <span className="zh-zoovio-id-chip tabular-nums">
                {summary.zoovioId}
              </span>
              <span className="zh-passport-code-chip tabular-nums">
                Identificación QR {summary.passportCode}
              </span>
            </div>
            <p className="zh-patient-subline">
              {pet.species} · {summary.breed} · {summary.sex} · {computeAgeLabel(pet.birthDate)}
              {summary.microchip ? ` · Microchip ${summary.microchip}` : ' · Sin microchip registrado'}
              {summary.latestWeightKg !== null
                ? ` · ${summary.latestWeightKg} kg`
                : ' · Peso sin registrar'}
            </p>
            <div className="zh-header-status-row">
              <span
                className={`zh-allergy-banner-chip ${
                  profile.allergiesState.isUnknown
                    ? 'is-unknown'
                    : profile.allergiesState.status === 'sin_alergias_conocidas'
                    ? 'is-clear'
                    : 'is-alert'
                }`}
              >
                {profile.allergiesState.isUnknown ? (
                  <AlertTriangle size={13} />
                ) : (
                  <ShieldCheck size={13} />
                )}
                Alergias: {profile.allergiesState.statusLabel}
              </span>
              {summary.overdueVaccineCount > 0 ? (
                <span className="zh-alert-chip is-danger">
                  {summary.overdueVaccineCount} vacuna(s) vencida(s)
                </span>
              ) : null}
              {summary.upcomingVaccineAlertsCount > 0 ? (
                <span className="zh-alert-chip is-warn">
                  {summary.upcomingVaccineAlertsCount} refuerzo(s) próximo(s)
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="zh-header-actions">
          <button type="button" className="pp-btn pp-btn-secondary" onClick={onBackToPet}>
            <ArrowLeft size={15} />
            Volver a Zoovio Pet
          </button>
          {isOwnerPortal ? (
            <button
              type="button"
              className="pp-btn pp-btn-secondary"
              onClick={() => onOpenShareModal('grant')}
            >
              <Share2 size={15} />
              Transferir / Autorizar clínica
            </button>
          ) : null}
          <button
            type="button"
            className="pp-btn pp-btn-primary"
            onClick={() => onOpenShareModal('export')}
          >
            <Download size={15} />
            Exportar Dossier
          </button>
        </div>
      </header>

      {/* Universal ID Collision Warning if detected */}
      {profile.idCollisions.length > 0 ? (
        <div className="zh-collision-warning" role="alert">
          <AlertTriangle size={18} />
          <div>
            <strong>Alerta de integridad de identificación</strong>
            <p>
              Se detectó coincidencia de identificador con otro perfil:{' '}
              {profile.idCollisions
                .map(
                  (c) =>
                    `${c.field === 'microchip' ? 'Microchip' : 'Código de pasaporte'} "${c.value}" también aparece en ${c.conflictingPetNames.join(', ')}`
                )
                .join(' · ')}
              . Verifica antes de consolidar registros.
            </p>
          </div>
        </div>
      ) : null}

      {/* 10-Section Sub-Navigation */}
      <nav className="zws-health-nav" aria-label="Secciones de Zoovio Health">
        <div className="zh-subnav zws-health-primary">
          {SECTION_TABS.filter((tab,index)=>index<5 || tab.id==='autorizaciones').map((tab) => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`zh-subnav-btn ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => selectSection(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === 'autorizaciones' &&
              profile.accessControl.pendingRequests.length > 0 ? (
                <span className="zh-count-badge is-warn">
                  {profile.accessControl.pendingRequests.length}
                </span>
              ) : null}
            </button>
          );
          })}
        </div>
        <details ref={moreHealthOptions} className="zws-health-more" open>
          <summary>Más opciones del expediente</summary>
          <div className="zh-subnav">
            {SECTION_TABS.slice(5).filter(tab=>tab.id!=='autorizaciones').map((tab) => {
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`zh-subnav-btn ${isActive ? 'is-active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => selectSection(tab.id)}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {tab.id === 'autorizaciones' &&
              profile.accessControl.pendingRequests.length > 0 ? (
                <span className="zh-count-badge is-warn">
                  {profile.accessControl.pendingRequests.length}
                </span>
              ) : null}
            </button>
          );
            })}
          </div>
        </details>
      </nav>

      {/* Section 1: Resumen Sanitario */}
      {activeSection === 'resumen' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Resumen sanitario consolidado</h3>
              <p>
                Información clínica y preventiva de {pet.name}, organizada en cuatro categorías.
              </p>
            </div>
            <div className="zh-inline-actions">
              {canManageClinicalProtected && onOpenQuickRecord ? (
                <button
                  type="button"
                  className="pp-btn pp-btn-primary"
                  onClick={() => onOpenQuickRecord('consulta')}
                >
                  <Plus size={15} />
                  Registrar evento clínico
                </button>
              ) : null}
            </div>
          </div>

          <div className="zh-summary-groups">
            <section className="zh-summary-group" aria-labelledby="zh-summary-group-0">
              <h4 id="zh-summary-group-0">Identidad y perfil</h4>
              <div className="zh-summary-grid">
                <article className="zh-summary-card zh-summary-identity">
                  <small>Identificación universal</small>
                  <strong className="tabular-nums">{summary.zoovioId}</strong>
                  <span>
                    Identificación QR {summary.passportCode}
                    {summary.microchip ? ` · Chip ${summary.microchip}` : ''}
                  </span>
                </article>
                <article className="zh-summary-card">
                  <small>Perfil básico</small>
                  <strong>
                    {summary.species} · {summary.breed}
                  </strong>
                  <span>
                    {summary.sex} · {computeAgeLabel(pet.birthDate)}
                  </span>
                </article>
                <article className="zh-summary-card">
                  <small>Peso actual</small>
                  <strong className="tabular-nums">
                    {summary.latestWeightKg !== null ? `${summary.latestWeightKg} kg` : 'Sin registro'}
                  </strong>
                  <span>
                    {summary.weightDeltaKg !== null
                      ? `Variación histórica: ${summary.weightDeltaKg > 0 ? '+' : ''}${summary.weightDeltaKg} kg`
                      : 'Registra controles para ver tendencia'}
                  </span>
                </article>
              </div>
            </section>
            <section className="zh-summary-group" aria-labelledby="zh-summary-group-1">
              <h4 id="zh-summary-group-1">Estado clínico</h4>
              <div className="zh-summary-grid">
                <article
                  className={`zh-summary-card ${
                    profile.allergiesState.isUnknown ? 'is-attention' : ''
                  }`}
                >
                  <small>Estado alérgico</small>
                  <strong>{summary.allergiesHeadline}</strong>
                  <span>
                    {profile.allergiesState.isUnknown
                      ? 'No se asume ausencia de alergias hasta confirmación explícita.'
                      : 'Estado documentado en el núcleo sanitario.'}
                  </span>
                </article>
                <article className="zh-summary-card">
                  <small>Diagnósticos activos</small>
                  <strong className="tabular-nums">{summary.activeConditionsCount}</strong>
                  <span>
                    {profile.diseases.length} diagnóstico(s) o antecedente(s) totales
                  </span>
                </article>
                <article className="zh-summary-card">
                  <small>Tratamientos activos</small>
                  <strong className="tabular-nums">{summary.activeTreatmentsCount}</strong>
                  <span>{profile.medications.length} medicamento(s) en historial</span>
                </article>
              </div>
            </section>
            <section className="zh-summary-group" aria-labelledby="zh-summary-group-2">
              <h4 id="zh-summary-group-2">Prevención y seguimiento</h4>
              <div className="zh-summary-grid">
                <article className="zh-summary-card">
                  <small>Vacunas</small>
                  <strong className="tabular-nums">
                    {summary.vaccinesCount} totales · {summary.verifiedVaccinesCount} verificadas
                  </strong>
                  <span>Sincronizada entre registros y carnés documentales</span>
                </article>
                <article className="zh-summary-card">
                  <small>Última consulta</small>
                  <strong>{summary.lastConsultationTitle || 'Sin consultas registradas'}</strong>
                  <span className="tabular-nums">
                    {summary.lastConsultationDate || 'Programa un control preventivo'}
                  </span>
                </article>
                <article className="zh-summary-card">
                  <small>Exámenes y controles pendientes</small>
                  <strong className="tabular-nums">{summary.pendingExamOrControlCount}</strong>
                  <span>Incluye órdenes por recibir y controles abiertos</span>
                </article>
                <article className="zh-summary-card">
                  <small>Alertas vacunales (30 días)</small>
                  <strong className="tabular-nums">
                    {summary.overdueVaccineCount} vencidas · {summary.upcomingVaccineAlertsCount} próximas
                  </strong>
                  <span>Basado en próximas dosis registradas</span>
                </article>
              </div>
            </section>
            <section className="zh-summary-group" aria-labelledby="zh-summary-group-3">
              <h4 id="zh-summary-group-3">Coordinación sanitaria</h4>
              <div className="zh-summary-grid">
                <article className="zh-summary-card">
                  <small>Clínicas autorizadas</small>
                  <strong className="tabular-nums">{summary.authorizedClinicsCount}</strong>
                  <span>Permisos activos auditados con expiración</span>
                </article>
                <article className="zh-summary-card">
                  <small>Clínicas en el historial</small>
                  <strong className="tabular-nums">{profile.clinicsInvolved.length}</strong>
                  <span>Consolidación longitudinal multi-clínica</span>
                </article>
                <article className="zh-summary-card">
                  <small>Última actualización</small>
                  <strong className="tabular-nums">{formatClinicalDate(summary.lastUpdatedIso.slice(0, 10))}</strong>
                  <span>Historial longitudinal continuo</span>
                </article>
              </div>
            </section>
          </div>

          {/* Clinics Consolidated List & Quick Jump Cards */}
          <div className="zh-two-col-grid">
            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>
                  <Building2 size={16} /> Establecimientos que han aportado registros
                </h4>
                <button
                  type="button"
                  className="zh-text-action"
                  onClick={() => setActiveSection('historial')}
                >
                  Ver línea de tiempo completa
                </button>
              </div>
              {profile.clinicsInvolved.length === 0 ? (
                <p className="zh-muted-copy">
                  Aún no hay registros clínicos consolidados para {pet.name}.
                </p>
              ) : (
                <ul className="zh-clean-list">
                  {profile.clinicsInvolved.map((c) => (
                    <li key={c.clinicName} className="zh-list-row">
                      <div>
                        <strong>{c.clinicName}</strong>
                        <small>
                          {c.professionals.length > 0
                            ? c.professionals.join(', ')
                            : 'Registro general'}
                        </small>
                      </div>
                      <span className="zh-tabular-count tabular-nums">
                        {c.recordCount} {c.recordCount === 1 ? 'registro' : 'registros'}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>
                  <UserCheck size={16} /> Identidad universal y portabilidad
                </h4>
                <button
                  type="button"
                  className="zh-text-action"
                  onClick={() => onOpenShareModal('export')}
                >
                  Exportar paquete
                </button>
              </div>
              <dl className="zh-kv-list">
                <div>
                  <dt>ID Universal Zoovio</dt>
                  <dd className="tabular-nums">{profile.universalIdentity.zoovioId}</dd>
                </div>
                <div>
                  <dt>Código de Identificación QR</dt>
                  <dd className="tabular-nums">{profile.universalIdentity.passportCode}</dd>
                </div>
                <div>
                  <dt>Microchip ISO</dt>
                  <dd className="tabular-nums">
                    {profile.universalIdentity.microchip || 'Sin microchip registrado'}
                  </dd>
                </div>
                <div>
                  <dt>IDs históricos / externos</dt>
                  <dd>
                    {profile.universalIdentity.historicalIds.length +
                      profile.universalIdentity.externalIds.length ===
                    0
                      ? 'Ninguno vinculado aún'
                      : [
                          ...profile.universalIdentity.historicalIds,
                          ...profile.universalIdentity.externalIds.map(
                            (e) => `${e.systemName}: ${e.code}`
                          ),
                        ].join(' · ')}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      ) : null}

      {/* Section 2: Historial de salud (Timeline consolidado) */}
      {activeSection === 'historial' ? (
        <div className="zh-section-stack">
          {focusedFollowUp?.petId === pet.id && !focusedEvent && (
            <p role="status" className="muted">La indicación ya no está disponible en los registros actuales. Consulta el historial actualizado.</p>
          )}
          <PetTimelinePanel
            embedded
            focusedEventId={focusedEvent?.id}
            events={timelineEvents}
            petName={pet.name}
            petSpecies={pet.species}
            canManageClinicalProtected={canManageClinicalProtected}
            addendaByRecordId={profile.addendaByRecordId}
            onLogEvent={async (draft) => {
              if (!onLogTimelineEvent) {
                throw new Error('Registro clínico disponible únicamente para clínicas autorizadas.');
              }
              await onLogTimelineEvent(draft);
            }}
            onDownloadDocument={(fileDataUrl, fileName) =>
              onDownloadDocument(fileName, fileDataUrl)
            }
            onOpenAddendumModal={onOpenAddendumModal}
            onVerifyPendingRecord={onVerifyPendingRecord}
          />
        </div>
      ) : null}

      {/* Section 3: Vacunación y prevención */}
      {activeSection === 'vacunas' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Vacunación y prevención antiparasitaria</h3>
              <p>
                Contadores unificados entre registros clínicos y carnés vacunales para evitar doble
                conteo.
              </p>
            </div>
            {canManageClinicalProtected && onOpenQuickRecord ? (
              <button
                type="button"
                className="pp-btn pp-btn-primary"
                onClick={() => onOpenQuickRecord('vacuna')}
              >
                <Plus size={15} />
                Registrar vacuna / refuerzo
              </button>
            ) : null}
          </div>

          {profile.vaccineAlerts.length > 0 ? (
            <div className="zh-alerts-strip">
              {profile.vaccineAlerts.map((alert) => (
                <div
                  key={`${alert.petId}_${alert.vaccineTitle}_${alert.nextDueDate}`}
                  className={`zh-alert-row ${alert.daysRemaining < 0 ? 'is-danger' : 'is-warn'}`}
                >
                  <AlertTriangle size={16} aria-hidden="true" />
                  <div>
                    <strong>{alert.daysRemaining < 0 ? 'Vacuna vencida' : alert.daysRemaining === 0 ? 'Vacuna vence hoy' : 'Vacuna próxima'} · {alert.vaccineTitle}</strong>
                    <span>
                      Fecha programada: <span className="tabular-nums">{formatClinicalDate(alert.nextDueDate)}</span> ·{' '}
                      {alert.daysRemaining < 0
                        ? `Vencida hace ${Math.abs(alert.daysRemaining)} día(s)`
                        : alert.daysRemaining === 0
                        ? 'Vence hoy'
                        : `Faltan ${alert.daysRemaining} día(s)`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          <div className="zh-panel-card">
            <div className="zh-panel-head">
              <h4>Esquema vacunal ({profile.vaccines.length})</h4>
            </div>
            {profile.vaccines.length === 0 ? (
              <p className="zh-muted-copy">No hay vacunas registradas todavía para {pet.name}.</p>
            ) : (
              <div className="zh-table-wrap">
                <table className="zh-table" aria-label={`Esquema vacunal de ${pet.name}`}>
                  <thead>
                    <tr>
                      <th scope="col">Biológico / Vacuna</th>
                      <th scope="col">Aplicación</th>
                      <th scope="col">Próximo refuerzo</th>
                      <th scope="col">Lote / Fabricante</th>
                      <th scope="col">Clínica / Profesional</th>
                      <th scope="col">Verificación</th>
                      <th scope="col">Soporte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.vaccines.map((vac) => (
                      <tr key={`${vac.sourceType}_${vac.id}`}>
                        <td>
                          <strong>{vac.title}</strong>
                        </td>
                        <td className="tabular-nums">{formatClinicalDate(vac.applicationDate) || '—'}</td>
                        <td className="tabular-nums">{formatClinicalDate(vac.nextDueDate) || '—'}</td>
                        <td>{vac.lotNumber || vac.manufacturer || '—'}</td>
                        <td>
                          {[vac.clinicName, vac.professionalName].filter(Boolean).join(' · ') ||
                            'Origen directo'}
                        </td>
                        <td>{renderVerificationBadge(vac.verificationStatus)}</td>
                        <td>
                          {vac.fileDataUrl ? (
                            <DocumentPreviewAction title={vac.title} className="zh-text-action" label="Ver soporte"
                              source={{ fileDataUrl: vac.fileDataUrl, fileName: vac.fileName || `${vac.title}.pdf` }} />
                          ) : null}
                          {vac.fileDataUrl ? (
                            <button
                              type="button"
                              className="zh-text-action"
                              onClick={() =>
                                onDownloadDocument(vac.fileName || `${vac.title}.pdf`, vac.fileDataUrl)
                              }
                            >
                              <Download size={14} /> Descargar
                            </button>
                          ) : (
                            <span className="zh-muted-inline">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="zh-panel-card">
            <div className="zh-panel-head">
              <h4>Desparasitaciones registradas ({profile.dewormings.length})</h4>
            </div>
            {profile.dewormings.length === 0 ? (
              <p className="zh-muted-copy">Sin desparasitaciones registradas.</p>
            ) : (
              <ul className="zh-clean-list">
                {profile.dewormings.map((d) => (
                  <li key={d.id} className="zh-list-row">
                    <div>
                      <strong>{d.title}</strong>
                      <small>
                        <span className="tabular-nums">{formatClinicalDate(d.date)}</span>
                        {d.severityOrDose ? ` · ${d.severityOrDose}` : ''}
                        {d.clinicOrVet ? ` · ${d.clinicOrVet}` : ''}
                      </small>
                    </div>
                    {d.nextDueDate ? (
                      <span className="zh-tabular-count tabular-nums">
                        Próxima: {formatClinicalDate(d.nextDueDate)}
                      </span>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {/* Section 4: Alergias y antecedentes */}
      {activeSection === 'alergias' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Alergias, intolerancias y antecedentes patológicos</h3>
              <p>
                Nunca asumimos «sin alergias» ante listas vacías; el estado se distingue
                explícitamente como desconocido hasta confirmación.
              </p>
            </div>
            {canManageClinicalProtected && onOpenQuickRecord ? (
              <div className="zh-inline-actions">
                <button
                  type="button"
                  className="pp-btn pp-btn-secondary"
                  onClick={() => onOpenQuickRecord('alergia')}
                >
                  <Plus size={15} />
                  Registrar alergia clínica
                </button>
                <button
                  type="button"
                  className="pp-btn pp-btn-primary"
                  onClick={() => onOpenQuickRecord('diagnostico')}
                >
                  <Plus size={15} />
                  Registrar diagnóstico
                </button>
              </div>
            ) : null}
          </div>

          <div
            className={`zh-allergy-status-panel ${
              profile.allergiesState.isUnknown
                ? 'is-unknown'
                : profile.allergiesState.status === 'sin_alergias_conocidas'
                ? 'is-clear'
                : 'is-alert'
            }`}
          >
            <div>
              <strong>Estado alérgico actual: {profile.allergiesState.statusLabel}</strong>
              <p>
                {profile.allergiesState.isUnknown
                  ? 'No existen registros de alergias ni una confirmación explícita de ausencia. Consulta con el veterinario antes de administrar fármacos.'
                  : profile.allergiesState.status === 'sin_alergias_conocidas'
                  ? 'Se confirmó explícitamente que el paciente no presenta alergias conocidas a la fecha.'
                  : 'Revisa el detalle y nivel de confirmación médica antes de prescripciones o cambios dietéticos.'}
              </p>
            </div>
            {profile.allergiesState.isUnknown && profile.allergiesState.items.length === 0 ? (
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={() => void onMarkNoKnownAllergies()}
              >
                <CheckCircle2 size={15} />
                Declarar «Sin alergias conocidas»
              </button>
            ) : null}
          </div>

          <div className="zh-two-col-grid">
            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>Alergias y reacciones registradas ({profile.allergiesState.items.length})</h4>
              </div>
              {profile.allergiesState.items.length === 0 ? (
                <p className="zh-muted-copy">No hay alergias específicas registradas.</p>
              ) : (
                <ul className="zh-clean-list">
                  {profile.allergiesState.items.map((al) => (
                    <li key={al.id} className="zh-list-row is-stacked">
                      <div className="zh-list-row-top">
                        <strong>{al.substance}</strong>
                        {renderVerificationBadge(al.verificationStatus)}
                      </div>
                      <p className="zh-row-detail">{al.reaction}</p>
                      <small>
                        Tipo: {al.allergyType} · Severidad: {al.severity} · Confirmación:{' '}
                        {al.confirmationStatus} ·{' '}
                        <span className="tabular-nums">{formatClinicalDate(al.recordedDate)}</span>
                      </small>
                    </li>
                  ))}
                </ul>
              )}

              {isOwnerPortal && onAddOwnerAllergyNote ? (
                <form onSubmit={handleSaveSelfAllergy} className="zh-mini-form">
                  <h5>Reportar sospecha o alergia observada (tutor)</h5>
                  <p className="zh-muted-copy">
                    Quedará identificada como «Aportado por propietario» para revisión veterinaria.
                  </p>
                  <div className="zh-form-grid-2">
                    <input
                      type="text"
                      required
                      maxLength={100}
                      placeholder="Sustancia, alimento o medicamento"
                      value={allergySubstance}
                      onChange={(e) => setAllergySubstance(e.target.value)}
                    />
                    <select
                      value={allergyType}
                      onChange={(e) =>
                        setAllergyType(
                          e.target.value as
                            | 'alimentaria'
                            | 'farmacologica'
                            | 'ambiental'
                            | 'contacto'
                            | 'otra'
                        )
                      }
                    >
                      <option value="alimentaria">Alimentaria</option>
                      <option value="farmacologica">Farmacológica</option>
                      <option value="ambiental">Ambiental</option>
                      <option value="contacto">De contacto</option>
                      <option value="otra">Otra</option>
                    </select>
                  </div>
                  <div className="zh-mini-form-row">
                    <input
                      type="text"
                      maxLength={180}
                      placeholder="Reacción observada (ej. prurito, vómito, eritema)"
                      value={allergyReaction}
                      onChange={(e) => setAllergyReaction(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="pp-btn pp-btn-secondary"
                      disabled={allergyBusy}
                    >
                      {allergyBusy ? 'Guardando...' : 'Reportar alergia'}
                    </button>
                  </div>
                </form>
              ) : null}
            </div>

            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>Enfermedades, diagnósticos y crónicos ({profile.diseases.length})</h4>
              </div>
              {profile.diseases.length === 0 ? (
                <p className="zh-muted-copy">
                  Sin diagnósticos o condiciones crónicas documentadas.
                </p>
              ) : (
                <ul className="zh-clean-list">
                  {profile.diseases.map((dis) => (
                    <li key={dis.id} className="zh-list-row is-stacked">
                      <div className="zh-list-row-top">
                        <strong>{dis.name}</strong>
                        {renderVerificationBadge(dis.verificationStatus)}
                      </div>
                      <small>
                        Estado: <strong>{dis.clinicalStatus}</strong> · Certeza: {dis.certainty} ·{' '}
                        <span className="tabular-nums">{formatClinicalDate(dis.diagnosisDate) || 'Sin fecha'}</span>
                        {dis.clinicName ? ` · ${dis.clinicName}` : ''}
                      </small>
                      {dis.followUpPlan ? (
                        <p className="zh-row-detail">{dis.followUpPlan}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Section 5: Tratamientos y medicamentos */}
      {activeSection === 'tratamientos' ? (
        <div className="zh-section-stack">
          <TreatmentsRemindersSection
            activePetId={pet.id}
            activePetName={pet.name}
            events={treatmentEvents}
            medicationPlans={medicationPlans}
            doseLogs={doseLogs}
            ownerAdherenceLogs={ownerAdherenceLogs}
            isCloudMode={isCloudMode}
            canEdit={canManageClinicalProtected}
            showPushSection={false}
            showCalendarSection={false}
            clinics={clinics}
            onCreateMedicationPlan={onCreateMedicationPlan}
            onUpdateMedicationPlanStatus={onUpdateMedicationPlanStatus}
            onToggleDoseTaken={onToggleDoseTaken}
            onToggleOwnerAdherence={onToggleOwnerAdherence}
            onContactClinic={onContactClinicFromPlan}
          />

          <div className="zh-panel-card">
            <div className="zh-panel-head">
              <h4>Detalle farmacológico longitudinal ({profile.medications.length})</h4>
            </div>
            {profile.medications.length === 0 ? (
              <p className="zh-muted-copy">Sin fármacos o planes registrados.</p>
            ) : (
              <div className="zh-table-wrap">
                <table className="zh-table" aria-label={`Detalle farmacológico de ${pet.name}`}>
                  <thead>
                    <tr>
                      <th scope="col">Medicamento</th>
                      <th scope="col">Principio / Presentación</th>
                      <th scope="col">Posología y vía</th>
                      <th scope="col">Duración</th>
                      <th scope="col">Prescriptor / Origen</th>
                      <th scope="col">Adherencia</th>
                      <th scope="col">Verificación</th>
                    </tr>
                  </thead>
                  <tbody>
                    {profile.medications.map((med) => (
                      <tr key={`${med.source}_${med.id}`}>
                        <td>
                          <strong>{med.name}</strong>
                        </td>
                        <td>
                          {[med.activeIngredient, med.presentation, med.concentration]
                            .filter(Boolean)
                            .join(' · ') || '—'}
                        </td>
                        <td>
                          {med.dosage} · {med.frequencyLabel} ({med.route})
                        </td>
                        <td className="tabular-nums">{med.durationLabel}</td>
                        <td>{med.prescribedBy}</td>
                        <td className="tabular-nums">
                          {med.compliancePercent !== null
                            ? `Clínica ${med.compliancePercent}% · Tutor hoy: ${med.ownerLoggedTodayCount}`
                            : 'Seguimiento histórico'}
                        </td>
                        <td>{renderVerificationBadge(med.verificationStatus)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Section 6: Exámenes y laboratorio */}
      {activeSection === 'examenes' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Exámenes diagnósticos y laboratorio</h3>
              <p>
                Órdenes, resultados clínicos y archivos PDF/imagen consolidados por fecha.
              </p>
            </div>
            {canManageClinicalProtected && onOpenQuickRecord ? (
              <button
                type="button"
                className="pp-btn pp-btn-primary"
                onClick={() => onOpenQuickRecord('resultado')}
              >
                <Plus size={15} />
                Registrar examen / resultado
              </button>
            ) : null}
          </div>

          <div className="zh-panel-card">
            {profile.examsAndLabs.length === 0 ? (
              <p className="zh-muted-copy">
                No hay exámenes o resultados de laboratorio registrados para {pet.name}.
              </p>
            ) : (
              <ul className="zh-clean-list">
                {profile.examsAndLabs.map((ex) => (
                  <li key={`${ex.sourceType}_${ex.id}`} className="zh-list-row">
                    <div>
                      <div className="zh-list-row-top">
                        <strong>{ex.title}</strong>
                        {renderVerificationBadge(ex.verificationStatus)}
                      </div>
                      <small>
                        <span className="tabular-nums">{formatClinicalDate(ex.date)}</span> · Estado: {ex.status}
                        {ex.clinicName ? ` · ${ex.clinicName}` : ''}
                        {ex.professionalName ? ` (${ex.professionalName})` : ''}
                      </small>
                      {ex.notes ? <p className="zh-row-detail">{ex.notes}</p> : null}
                    </div>
                    {ex.fileDataUrl ? (
                      <div className="zh-inline-actions">
                        <button
                          type="button"
                          className="pp-btn pp-btn-secondary"
                          onClick={() =>
                            onPreviewDocument({
                              title: ex.title,
                              fileName: ex.fileName || `${ex.title}.pdf`,
                              fileDataUrl: ex.fileDataUrl!,
                            })
                          }
                        >
                          <Eye size={14} /> Ver
                        </button>
                        <button
                          type="button"
                          className="pp-btn pp-btn-secondary"
                          onClick={() =>
                            onDownloadDocument(ex.fileName || `${ex.title}.pdf`, ex.fileDataUrl!)
                          }
                        >
                          <Download size={14} /> Descargar
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {/* Section 7: Procedimientos y hospitalizaciones */}
      {activeSection === 'procedimientos' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Procedimientos, cirugías y hospitalizaciones</h3>
              <p>
                Eventos quirúrgicos, odontológicos, hospitalarios y recomendaciones al alta médica.
              </p>
            </div>
            {canManageClinicalProtected && onOpenQuickRecord ? (
              <div className="zh-inline-actions">
                <button
                  type="button"
                  className="pp-btn pp-btn-secondary"
                  onClick={() => onOpenQuickRecord('cirugia')}
                >
                  <Plus size={15} />
                  Registrar cirugía / proc.
                </button>
                <button
                  type="button"
                  className="pp-btn pp-btn-primary"
                  onClick={() => onOpenQuickRecord('hospitalizacion')}
                >
                  <Plus size={15} />
                  Registrar hospitalización
                </button>
              </div>
            ) : null}
          </div>

          <div className="zh-two-col-grid">
            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>
                  <Stethoscope size={16} /> Cirugías y procedimientos ({profile.procedures.length})
                </h4>
              </div>
              {profile.procedures.length === 0 ? (
                <p className="zh-muted-copy">Sin cirugías ni procedimientos registrados.</p>
              ) : (
                <ul className="zh-clean-list">
                  {profile.procedures.map((proc) => (
                    <li key={proc.id} className="zh-list-row is-stacked">
                      <div className="zh-list-row-top">
                        <strong>{proc.title}</strong>
                        {renderVerificationBadge(proc.verificationStatus)}
                      </div>
                      <small>
                        <span className="tabular-nums">{formatClinicalDate(proc.date)}</span> · Motivo: {proc.reason} ·
                        Resultado: {proc.outcome}
                      </small>
                      <small>
                        {[proc.facilityName, proc.professionalName].filter(Boolean).join(' · ') ||
                          'Establecimiento registrado'}
                        {proc.followUpDate ? ` · Control: ${proc.followUpDate}` : ''}
                      </small>
                      {proc.clinicalNotes ? (
                        <p className="zh-row-detail">{proc.clinicalNotes}</p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>
                  <Hospital size={16} /> Hospitalizaciones ({profile.hospitalizations.length})
                </h4>
              </div>
              {profile.hospitalizations.length === 0 ? (
                <p className="zh-muted-copy">Sin episodios hospitalarios registrados.</p>
              ) : (
                <ul className="zh-clean-list">
                  {profile.hospitalizations.map((hosp) => (
                    <li key={hosp.id} className="zh-list-row is-stacked">
                      <div className="zh-list-row-top">
                        <strong>{hosp.reason}</strong>
                        {renderVerificationBadge(hosp.verificationStatus)}
                      </div>
                      <small>
                        Ingreso: <span className="tabular-nums">{formatClinicalDate(hosp.admissionDate)}</span>
                        {hosp.dischargeDate ? ` · Alta: ${hosp.dischargeDate}` : ' · En curso'} ·
                        Estado: <strong>{hosp.status}</strong>
                      </small>
                      {hosp.diagnosis ? (
                        <small>Diagnóstico: {hosp.diagnosis}</small>
                      ) : null}
                      {hosp.clinicalEvolutions.length > 0 ? (
                        <p className="zh-row-detail">{hosp.clinicalEvolutions.join(' · ')}</p>
                      ) : null}
                      {hosp.dischargeRecommendations ? (
                        <small>Alta / Recomendaciones: {hosp.dischargeRecommendations}</small>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Section 8: Evolución de peso */}
      {activeSection === 'peso' ? (
        <div className="zh-section-stack">
          <WeightEvolutionTimelineCard
            embedded
            petName={pet.name}
            points={weightPoints}
            theme={theme}
            canEditWeight={isOwnerPortal || canManageClinicalProtected}
            onAddManualWeight={onAddManualWeightCheckpoint}
          />
        </div>
      ) : null}

      {/* Section 9: Documentos clínicos */}
      {activeSection === 'documentos' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Repositorio documental clínico</h3>
              <p>
                Consulta y descarga los documentos de salud, con su procedencia y estado de verificación.
              </p>
            </div>
            <div className="zh-inline-actions">
              {onUploadDocumentModal ? (
                <button
                  type="button"
                  className="pp-btn pp-btn-secondary"
                  onClick={onUploadDocumentModal}
                >
                  <FilePlus2 size={15} />
                  Subir documento
                </button>
              ) : null}
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={() => void onExportQuickFormat('csv')}
              >
                CSV
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-primary"
                onClick={() => void onExportQuickFormat('json')}
              >
                JSON zoovio.health/1.0
              </button>
            </div>
          </div>

          <div className="zh-doc-toolbar">
            <label className="zh-search-box">
              <Search size={15} />
              <input
                aria-label="Buscar documento clínico"
                type="text"
                placeholder="Buscar documento por título, clínica o archivo..."
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
              />
            </label>
            <select
              aria-label="Tipo de documento clínico"
              value={docTypeFilter}
              onChange={(e) =>
                setDocTypeFilter(e.target.value as 'all' | PetDocument['docType'])
              }
            >
              <option value="all">Todos los tipos</option>
              <option value="carne_vacunas">Carné de vacunas</option>
              <option value="formula">Fórmula médica</option>
              <option value="laboratorio">Laboratorio</option>
              <option value="resumen_atencion">Resumen de atención</option>
              <option value="otro">Otro</option>
            </select>
          </div>

          {potentialDuplicateDocs.length > 0 ? (
            <div className="zh-inline-dup-note">
              <AlertTriangle size={14} />
              <span>
                Ya existe un documento coincidente ({potentialDuplicateDocs[0].existingTitle},{' '}
                {potentialDuplicateDocs[0].existingDate}).
              </span>
            </div>
          ) : null}

          <div className="zh-panel-card zws-document-list">
            <p className="zws-results-count" role="status">{filteredDocuments.length} documento(s)</p>
            {filteredDocuments.length === 0 ? (
              <div className="zv-empty-state">
                <p className="zh-muted-copy">
                  No hay documentos clínicos que coincidan con el filtro actual.
                </p>
                {docSearch.trim() || docTypeFilter !== 'all' ? (
                  <button
                    type="button"
                    className="pp-btn pp-btn-secondary"
                    onClick={() => {
                      setDocSearch('');
                      setDocTypeFilter('all');
                    }}
                  >
                    Restablecer filtros
                  </button>
                ) : null}
              </div>
            ) : (
              <ul className="zh-clean-list">
                {filteredDocuments.map((docItem) => (
                  <li key={docItem.id} className="zh-list-row">
                    <div>
                      <div className="zh-list-row-top">
                        <strong>{docItem.title}</strong>
                        <span className="zh-ver-badge tabular-nums">v{docItem.version}</span>
                        {renderVerificationBadge(docItem.verificationStatus)}
                      </div>
                      <small>
                        {DOC_TYPE_LABELS[docItem.docType]} ·{' '}
                        <span className="tabular-nums">{formatClinicalDate(docItem.date)}</span> ·{' '}
                        {docItem.clinicSource || 'Aportado'} ·{' '}
                        {docItem.fileName || 'Sin archivo binario adjunto'}
                      </small>
                    </div>
                    <div className="zh-inline-actions">
                      {docItem.fileDataUrl ? (
                        <>
                          <button
                            type="button"
                            className="pp-btn pp-btn-secondary"
                            onClick={() =>
                              onPreviewDocument({
                                title: docItem.title,
                                fileName: docItem.fileName,
                                fileDataUrl: docItem.fileDataUrl,
                              })
                            }
                          >
                            <Eye size={14} /> Previsualizar
                          </button>
                          <button
                            type="button"
                            className="pp-btn pp-btn-secondary"
                            onClick={() =>
                              onDownloadDocument(docItem.fileName, docItem.fileDataUrl)
                            }
                          >
                            <Download size={14} /> Descargar
                          </button>
                        </>
                      ) : (
                        <span className="zh-muted-inline">Referencia sin adjunto</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}

      {/* Section 10: Autorizaciones, transferencia y auditoría */}
      {activeSection === 'autorizaciones' ? (
        <div className="zh-section-stack">
          <div className="zh-section-head">
            <div>
              <h3>Autorizaciones clínicas, transferencias y auditoría</h3>
              <p>
                Decide qué clínicas pueden consultar o registrar eventos de {pet.name}, con alcance
                granular, expiración automática y revocación inmediata.
              </p>
            </div>
            {isOwnerPortal ? (
              <div className="zh-inline-actions">
                <button
                  type="button"
                  className="pp-btn pp-btn-secondary"
                  onClick={() => onOpenShareModal('export')}
                >
                  <Download size={15} />
                  Exportar portable
                </button>
                <button
                  type="button"
                  className="pp-btn pp-btn-primary"
                  onClick={() => onOpenShareModal('grant')}
                >
                  <Share2 size={15} />
                  Nueva autorización
                </button>
              </div>
            ) : null}
          </div>

          {/* Pending Requests from Clinics */}
          {profile.accessControl.pendingRequests.length > 0 ? (
            <div className="zh-panel-card is-highlighted">
              <div className="zh-panel-head">
                <h4>Solicitudes de acceso pendientes ({profile.accessControl.pendingRequests.length})</h4>
              </div>
              <ul className="zh-clean-list">
                {profile.accessControl.pendingRequests.map((req) => (
                  <li key={req.id} className="zh-list-row">
                    <div>
                      <strong>{req.requesterClinicName}</strong>
                      <small>
                        Solicita:{' '}
                        {req.requestedScope === 'clinical_write'
                          ? 'Lectura y escritura clínica'
                          : 'Solo lectura'}
                        {' · '}Categorías: {req.requestedCategories.map(getCategoryLabel).join(', ')}
                      </small>
                      {req.reason ? <p className="zh-row-detail">Motivo: {req.reason}</p> : null}
                    </div>
                    {isOwnerPortal ? (
                      <div className="zh-inline-actions">
                        <button
                          type="button"
                          className="pp-btn pp-btn-secondary"
                          onClick={() => void onRespondAccessRequest(req.id, 'rejected')}
                        >
                          <XCircle size={14} /> Rechazar
                        </button>
                        <button
                          type="button"
                          className="pp-btn pp-btn-primary"
                          onClick={() => void onRespondAccessRequest(req.id, 'approved')}
                        >
                          <CheckCircle2 size={14} /> Aprobar 30d
                        </button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          <div className="zh-two-col-grid">
            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>
                  Clínicas con acceso vigente ({profile.accessControl.activeGrants.length})
                </h4>
              </div>
              {profile.accessControl.activeGrants.length === 0 ? (
                <p className="zh-muted-copy">
                  Ninguna clínica externa tiene acceso vigente al historial longitudinal de{' '}
                  {pet.name}.
                </p>
              ) : (
                <ul className="zh-clean-list">
                  {profile.accessControl.activeGrants.map((grant) => (
                    <li key={grant.id} className="zh-list-row is-stacked">
                      <div className="zh-list-row-top">
                        <strong>{grant.granteeClinicName}</strong>
                        <span className="zh-verif-tag is-verified">
                          {grant.scope === 'clinical_write'
                            ? 'Lectura + Escritura clínica'
                            : 'Solo lectura'}
                        </span>
                      </div>
                      <small>
                        Vigente hasta:{' '}
                        <span className="tabular-nums">{grant.expiresAtIso.slice(0, 10)}</span> ·{' '}
                        {grant.purpose}
                      </small>
                      <small>
                        Categorías: {grant.allowedCategories.map(getCategoryLabel).join(', ')}
                      </small>
                      {isOwnerPortal ? (
                        <div className="zh-inline-actions">
                          <button
                            type="button"
                            className="pp-btn pp-btn-secondary"
                            onClick={() => void onRevokeGrant(grant)}
                          >
                            <Trash2 size={14} /> Revocar acceso ahora
                          </button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              {profile.accessControl.inactiveGrants.length > 0 ? (
                <details className="zh-details-history">
                  <summary>
                    Autorizaciones revocadas o vencidas (
                    {profile.accessControl.inactiveGrants.length})
                  </summary>
                  <ul className="zh-clean-list">
                    {profile.accessControl.inactiveGrants.map((g) => (
                      <li key={g.id} className="zh-list-row">
                        <div>
                          <strong>{g.granteeClinicName}</strong>
                          <small>
                            Estado: {g.status === 'revoked' ? 'Revocada' : 'Expirada'} ·{' '}
                            <span className="tabular-nums">
                              {(g.revokedAtIso || g.expiresAtIso).slice(0, 10)}
                            </span>
                          </small>
                        </div>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>

            <div className="zh-panel-card">
              <div className="zh-panel-head">
                <h4>
                  Registro de auditoría de privacidad ({profile.auditTrail.length})
                </h4>
              </div>
              {profile.auditTrail.length === 0 ? (
                <p className="zh-muted-copy">
                  Aún no hay eventos registrados en la bitácora de auditoría para esta mascota.
                </p>
              ) : (
                <ul className="zh-clean-list zh-audit-scroll">
                  {profile.auditTrail.slice(0, 30).map((evt) => (
                    <li key={evt.id} className="zh-list-row is-stacked">
                      <div className="zh-list-row-top">
                        <strong>{evt.action.replace(/_/g, ' ')}</strong>
                        <span className="zh-muted-inline tabular-nums">
                          {evt.createdAtIso.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <small>
                        {evt.actorName} ({evt.actorRole}) · {evt.summary}
                      </small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <section
            className="zh-panel-card zi-interop-card"
            aria-labelledby="zhInteropTransferTitle"
          >
            <div className="zh-panel-head">
              <div>
                <h4 id="zhInteropTransferTitle">
                  <FileJson size={16} aria-hidden="true" /> Interoperabilidad y transferencia entre clínicas
                </h4>
                <p className="zh-muted-copy">
                  Comparte el historial clínico estructurado de {pet.name} si cambias de veterinaria o solicitas una segunda opinión, sin reconstruir datos desde cero.
                </p>
              </div>
              <span className="zh-verif-tag is-verified tabular-nums">
                {INTEROPERABILITY_TECHNICAL_DOC.schemaVersion}
              </span>
            </div>

            <ol className="zi-transfer-steps">
              <li>
                <strong>1. Define alcance</strong>
                <span>Autoriza qué categorías puede consultar la nueva clínica y por cuánto tiempo.</span>
              </li>
              <li>
                <strong>2. Exporta formato estructurado</strong>
                <span>Descarga en JSON Zoovio v1.0, JSON inspirado en HL7 FHIR R4, CSV o PDF clínico.</span>
              </li>
              <li>
                <strong>3. Verifica antes de importar</strong>
                <span>La clínica receptora puede validar el paquete .json sin alterar tu expediente.</span>
              </li>
            </ol>

            <div className="zh-inline-actions">
              <button
                type="button"
                className="pp-btn pp-btn-primary"
                onClick={() => void onExportQuickFormat('json')}
              >
                <Download size={14} aria-hidden="true" /> JSON Zoovio v1.0
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={handleExportFhirBundle}
              >
                <FileJson size={14} aria-hidden="true" /> JSON estándar FHIR
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={() => void onExportQuickFormat('csv')}
              >
                CSV estructurado
              </button>
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={() => void onExportQuickFormat('pdf')}
              >
                PDF clínico
              </button>
              <input
                ref={bundleInputRef}
                type="file"
                accept=".json,application/json"
                className="zi-sr-only"
                aria-label="Seleccionar paquete JSON para validar interoperabilidad"
                onChange={(e) => void handleValidateImportedBundle(e)}
              />
              <button
                type="button"
                className="pp-btn pp-btn-secondary"
                onClick={() => bundleInputRef.current?.click()}
              >
                <Upload size={14} aria-hidden="true" /> Validar paquete .json
              </button>
            </div>

            <p className="zi-disclaimer">
              El formato JSON estándar FHIR usa una estructura de Bundle inspirada en recursos HL7 FHIR R4 (Patient, Immunization, AllergyIntolerance, Encounter, MedicationStatement y DocumentReference) con fechas ISO-8601 y unidades métricas (kg) para facilitar la lectura clínica; no declara certificación externa HL7 oficial.
            </p>

            {interopNotice ? (
              <p className="zi-status-feedback" role="status">
                {interopNotice}
              </p>
            ) : null}

            {validatedBundle ? (
              <div
                className={`zi-validator-result ${
                  validatedBundle.valid ? 'is-valid' : 'is-invalid'
                }`}
                role="status"
              >
                <div className="zi-subhead-row">
                  <strong>
                    {validatedBundle.valid
                      ? 'Paquete interoperable válido'
                      : 'Paquete con observaciones'} · {validatedBundle.fileName}
                  </strong>
                  <button
                    type="button"
                    className="zh-text-action"
                    onClick={() => setValidatedBundle(null)}
                  >
                    Cerrar verificación
                  </button>
                </div>
                {validatedBundle.valid ? (
                  <div className="zi-validator-meta tabular-nums">
                    <span>Esquema: {validatedBundle.schemaVersion}</span>
                    <span>Paciente: {validatedBundle.petName} ({validatedBundle.zoovioId})</span>
                    <span>
                      Contenido: {validatedBundle.counts?.events ?? 0} evento(s) ·{' '}
                      {validatedBundle.counts?.medications ?? 0} tratamiento(s) ·{' '}
                      {validatedBundle.counts?.documents ?? 0} documento(s)
                    </span>
                    {validatedBundle.includedCategories && validatedBundle.includedCategories.length > 0 ? (
                      <span>
                        Categorías autorizadas:{' '}
                        {validatedBundle.includedCategories
                          .map((c) => getCategoryLabel(c as HealthAccessCategory))
                          .join(', ')}
                      </span>
                    ) : null}
                    {validatedBundle.integrity?.status === 'verified' ? (
                      <span>
                        Integridad verificada (SHA-256 · {validatedBundle.integrity.digestShort}…)
                      </span>
                    ) : validatedBundle.integrity?.status === 'unsigned' ? (
                      <span>
                        {validatedBundle.integrity.note || 'Respaldo sin sello SHA-256 (exportación anterior).'}
                      </span>
                    ) : null}
                  </div>
                ) : (
                  <ul className="zi-validator-errors">
                    {validatedBundle.errors.slice(0, 8).map((err, idx) => (
                      <li key={idx}>{err}</li>
                    ))}
                  </ul>
                )}
              </div>
            ) : null}
          </section>
        </div>
      ) : null}
    </section>
  );
};

