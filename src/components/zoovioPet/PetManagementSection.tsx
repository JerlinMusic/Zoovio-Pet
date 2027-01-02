import { AvatarInitial } from '../AvatarInitial';
import React, { useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Edit3,
  Fingerprint,
  IdCard,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { DeletePetConfirmModal, type PetToDelete } from './DeletePetConfirmModal';
import {
  COLLABORATOR_ROLE_DEFAULTS,
  PET_PROFILE_STATUS_META,
  buildUniversalIdentitySummary,
  evaluateCollaboratorAccess,
  type IdCorrectionRequestPayload,
} from '../../lib/zoovioPet';
import type {
  OwnerPetEntry,
  PetBirthPrecision,
  PetCollaborator,
  PetCollaboratorRole,
  PetPassport,
  PetProfileStatus,
  PetSizeCategory,
  PetSpecies,
} from '../../types/zoovioPet';

export interface ManagedPetItem {
  id: string;
  name: string;
  species: PetSpecies;
  breed: string;
  sex: 'Hembra' | 'Macho';
  birthDate: string;
  birthDatePrecision?: PetBirthPrecision;
  size?: PetSizeCategory;
  color?: string;
  microchip: string;
  neutered: boolean;
  habitualClinicName: string;
  profileStatus?: PetProfileStatus;
  photoUrl: string;
  completenessPercent: number;
}

interface PetManagementSectionProps {
  pets: ManagedPetItem[];
  activePet: ManagedPetItem | null;
  activePassport: PetPassport | null;
  correctionEntries: OwnerPetEntry[];
  sentCollaborators: PetCollaborator[];
  receivedCollaboratorInvites: PetCollaborator[];
  onSelectPet: (petId: string) => void;
  onOpenNewPetModal?: () => void;
  onOpenEditPetModal?: (step: 1 | 2 | 3) => void;
  demo?: boolean;
  onUpdatePetExtendedMeta: (
    petId: string,
    patch: {
      size?: PetSizeCategory;
      color?: string;
      birthDatePrecision?: PetBirthPrecision;
      profileStatus?: PetProfileStatus;
      habitualClinicName?: string;
    }
  ) => Promise<void>;
  onSubmitIdCorrectionRequest: (
    petId: string,
    payload: IdCorrectionRequestPayload
  ) => Promise<void>;
  onInviteCollaborator: (draft: {
    petId: string;
    collaboratorEmail: string;
    collaboratorName: string;
    role: Exclude<PetCollaboratorRole, 'propietario_principal'>;
    expiresAtIso: string;
  }) => Promise<void>;
  onRevokeCollaborator: (collab: PetCollaborator) => Promise<void>;
  onRespondCollaboratorInvite: (
    collab: PetCollaborator,
    decision: 'activo' | 'rechazado'
  ) => Promise<void>;
  onOpenMarket?: () => void;
  onDeletePet?: (petId: string) => Promise<void>;
}

const SIZE_LABELS: Record<PetSizeCategory, string> = {
  '': 'Sin especificar',
  toy: 'Toy / Miniatura',
  pequeno: 'Pequeño',
  mediano: 'Mediano',
  grande: 'Grande',
  gigante: 'Gigante',
};

export function PetManagementSection({
  pets,
  activePet,
  activePassport,
  correctionEntries,
  sentCollaborators,
  receivedCollaboratorInvites,
  onSelectPet,
  demo = false,
  onOpenNewPetModal,
  onOpenEditPetModal,
  onUpdatePetExtendedMeta,
  onSubmitIdCorrectionRequest,
  onInviteCollaborator,
  onRevokeCollaborator,
  onRespondCollaboratorInvite,
  onOpenMarket,
  onDeletePet,
}: PetManagementSectionProps) {
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaSize, setMetaSize] = useState<PetSizeCategory>(activePet?.size || 'mediano');
  const [metaColor, setMetaColor] = useState(activePet?.color || '');
  const [metaPrecision, setMetaPrecision] = useState<PetBirthPrecision>(
    activePet?.birthDatePrecision || 'aproximada'
  );
  const [metaStatus, setMetaStatus] = useState<PetProfileStatus>(
    activePet?.profileStatus || 'activo'
  );
  const [metaClinic, setMetaClinic] = useState(activePet?.habitualClinicName || '');

  // ID correction request state
  const [corrField, setCorrField] =
    useState<IdCorrectionRequestPayload['field']>('microchip');
  const [corrCurrent, setCorrCurrent] = useState('');
  const [corrRequested, setCorrRequested] = useState('');
  const [corrReason, setCorrReason] = useState('');
  const [savingCorrection, setSavingCorrection] = useState(false);

  // Collaborator invite state
  const [collabEmail, setCollabEmail] = useState('');
  const [collabName, setCollabName] = useState('');
  const [collabRole, setCollabRole] =
    useState<Exclude<PetCollaboratorRole, 'propietario_principal'>>('cuidador');
  const [collabExpiresDate, setCollabExpiresDate] = useState('');
  const [invitingCollab, setInvitingCollab] = useState(false);

  const [feedback, setFeedback] = useState('');
  const [pendingDeletePet, setPendingDeletePet] = useState<PetToDelete | null>(null);

  React.useEffect(() => {
    if (!activePet) return;
    setMetaSize(activePet.size || 'mediano');
    setMetaColor(activePet.color || '');
    setMetaPrecision(activePet.birthDatePrecision || 'aproximada');
    setMetaStatus(activePet.profileStatus || 'activo');
    setMetaClinic(activePet.habitualClinicName || '');
  }, [
    activePet?.id,
    activePet?.size,
    activePet?.color,
    activePet?.birthDatePrecision,
    activePet?.profileStatus,
    activePet?.habitualClinicName,
  ]);

  const identitySummary = useMemo(() => {
    if (!activePet) return null;
    return buildUniversalIdentitySummary({
      petId: activePet.id,
      petName: activePet.name,
      species: activePet.species,
      microchip: activePet.microchip,
      passport: activePassport,
      correctionRequests: correctionEntries,
    });
  }, [activePet, activePassport, correctionEntries]);

  const petCollaborators = useMemo(
    () =>
      activePet
        ? sentCollaborators.filter((c) => c.petId === activePet.id)
        : [],
    [sentCollaborators, activePet]
  );

  const handleSaveExtendedMeta = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet) return;
    setSavingMeta(true);
    setFeedback('');
    try {
      await onUpdatePetExtendedMeta(activePet.id, {
        size: metaSize,
        color: metaColor.trim(),
        birthDatePrecision: metaPrecision,
        profileStatus: metaStatus,
        habitualClinicName: metaClinic.trim(),
      });
      setFeedback(`Datos ampliados y estado (${PET_PROFILE_STATUS_META[metaStatus].label}) guardados.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo actualizar el perfil.');
    } finally {
      setSavingMeta(false);
    }
  };

  const handleSendCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet || !corrRequested.trim() || !corrReason.trim()) return;
    setSavingCorrection(true);
    setFeedback('');
    try {
      await onSubmitIdCorrectionRequest(activePet.id, {
        field: corrField,
        currentValue: corrCurrent.trim(),
        requestedValue: corrRequested.trim(),
        reason: corrReason.trim(),
        reviewStatus: 'pendiente_revision_clinica',
      });
      setCorrCurrent('');
      setCorrRequested('');
      setCorrReason('');
      setFeedback(demo ? 'Corrección registrada temporalmente en la demo.' : 'Solicitud de corrección de identidad registrada en auditoría.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo registrar la solicitud.');
    } finally {
      setSavingCorrection(false);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet || !collabEmail.trim()) return;
    setInvitingCollab(true);
    setFeedback('');
    try {
      const expiresIso = collabExpiresDate
        ? new Date(`${collabExpiresDate}T23:59:59`).toISOString()
        : '';
      await onInviteCollaborator({
        petId: activePet.id,
        collaboratorEmail: collabEmail.trim().toLowerCase(),
        collaboratorName: collabName.trim() || collabEmail.trim().split('@')[0],
        role: collabRole,
        expiresAtIso: expiresIso,
      });
      setCollabEmail('');
      setCollabName('');
      setCollabExpiresDate('');
      setFeedback(demo ? 'Invitación simulada en esta demo. No se envió ningún correo.' : 'Invitación de acceso compartido enviada.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo crear la invitación.');
    } finally {
      setInvitingCollab(false);
    }
  };

  return (
    <div className="zp-stack">
      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      {onDeletePet ? (
        <DeletePetConfirmModal
          pet={pendingDeletePet}
          onCancel={() => setPendingDeletePet(null)}
          onConfirm={async (petId) => {
            const targetName = pendingDeletePet?.name || 'la mascota';
            await onDeletePet(petId);
            setPendingDeletePet(null);
            setFeedback(`Perfil de ${targetName} eliminado.`);
          }}
        />
      ) : null}

      {activePet ? (
        <section className="card" aria-labelledby="zpMarketCompatTitle">
          <div className="bar">
            <div>
              <h2 id="zpMarketCompatTitle">Zoovio Market para {activePet.name}</h2>
              <p className="muted completeness-meta">
                Productos compatibles según especie, tamaño y etapa. Esta vista no comparte alergias, diagnósticos ni medicamentos con proveedores.
              </p>
            </div>
            {onOpenMarket ? (
              <button type="button" className="pp-btn" onClick={onOpenMarket}>
                Ver productos y recompra
              </button>
            ) : null}
          </div>
          <p className="muted">
            Perfil de compra: {activePet.species} · {activePet.size || 'tamaño por completar'} · {activePet.breed}.
            Puedes reponer alimento e higiene desde Zoovio Market sin exponer el expediente clínico.
          </p>
        </section>
      ) : null}

      {/* 1. Multi-Pet Cards + Quick Status Switch */}
      <section className="card" aria-labelledby="zpPetsTitle">
        <div className="bar">
          <div>
            <h2 id="zpPetsTitle">Gestión integral de mascotas ({pets.length})</h2>
            <p className="muted completeness-meta">
              Administra múltiples mascotas, cambia su estado de perfil sin perder historial clínico y completa datos ampliados.
            </p>
          </div>
          {onOpenNewPetModal && <div className="controls">
            <button type="button" className="pp-btn" onClick={onOpenNewPetModal}>
              <Plus size={16} aria-hidden="true" />
              Registrar mascota
            </button>
          </div>}
        </div>

        <div className="zp-pets-grid">
          {pets.map((pet) => {
            const isSelected = activePet?.id === pet.id;
            const statusMeta = PET_PROFILE_STATUS_META[pet.profileStatus || 'activo'];
            return (
              <article
                key={pet.id}
                className={`zp-pet-card ${isSelected ? 'is-selected' : ''}`}
              >
                <div className="zp-pet-card-top">
                  {pet.photoUrl ? (
                    <img src={pet.photoUrl} alt={pet.name} className="zp-pet-card-avatar" loading="lazy" decoding="async" />
                  ) : (
                    <span className="zp-pet-card-fallback" aria-hidden="true">
                      <AvatarInitial name={pet.name} />
                    </span>
                  )}
                  <div className="zp-pet-card-info">
                    <div className="zp-pet-card-title">
                      <strong>{pet.name}</strong>
                      {isSelected && <span className="zp-pet-selection-label">Mascota activa</span>}
                    </div>
                    <span className="muted">
                      {pet.species} · {pet.breed || 'Raza por completar'} · {pet.sex}
                    </span>
                    <span className="zp-meta-line tabular-nums">
                      Estado: {statusMeta.label} · Completitud {pet.completenessPercent}%
                    </span>
                  </div>
                </div>
                <div className="controls">
                  {isSelected ? onOpenEditPetModal && (
                    <button
                      type="button"
                      className="pp-btn"
                      onClick={() => onOpenEditPetModal(2)}
                    >
                      <Edit3 size={15} aria-hidden="true" />
                      Editar ficha base
                    </button>
                  ) : (
                    <button type="button" className="pp-btn alt zv-qr-secondary" onClick={() => onSelectPet(pet.id)}>
                      Seleccionar
                    </button>
                  )}
                  {onDeletePet && !demo ? (
                    <button
                      type="button"
                      className="pp-btn alt zp-danger-btn-outline"
                      aria-label={`Eliminar perfil de ${pet.name}`}
                      onClick={() =>
                        setPendingDeletePet({
                          id: pet.id,
                          name: pet.name,
                          species: pet.species,
                        })
                      }
                    >
                      <Trash2 size={15} aria-hidden="true" />
                      Eliminar
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>

        {activePet ? (
          <form onSubmit={(e) => void handleSaveExtendedMeta(e)} className="zp-form-panel">
            <h3>
              <Archive size={16} aria-hidden="true" /> Datos ampliados y estado del perfil de{' '}
              {activePet.name}
            </h3>
            <div className="wizard-two-col">
              <label className="pp-label">
                Estado del perfil (preserva historial clínico)
                <select
                  className="pp-select"
                  value={metaStatus}
                  onChange={(e) => setMetaStatus(e.target.value as PetProfileStatus)}
                >
                  {(Object.keys(PET_PROFILE_STATUS_META) as PetProfileStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {PET_PROFILE_STATUS_META[st].label} — {PET_PROFILE_STATUS_META[st].description}
                    </option>
                  ))}
                </select>
              </label>

              <label className="pp-label">
                Tamaño / contextura
                <select
                  className="pp-select"
                  value={metaSize}
                  onChange={(e) => setMetaSize(e.target.value as PetSizeCategory)}
                >
                  {(Object.keys(SIZE_LABELS) as PetSizeCategory[]).map((sz) => (
                    <option key={sz} value={sz}>
                      {SIZE_LABELS[sz]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Color o patrón del pelaje
                <input
                  type="text"
                  className="pp-input"
                  maxLength={80}
                  placeholder="Ej. Dorado con pecho blanco"
                  value={metaColor}
                  onChange={(e) => setMetaColor(e.target.value)}
                />
              </label>

              <label className="pp-label">
                Precisión de fecha de nacimiento
                <select
                  className="pp-select"
                  value={metaPrecision}
                  onChange={(e) => setMetaPrecision(e.target.value as PetBirthPrecision)}
                >
                  <option value="exacta">Fecha exacta verificada</option>
                  <option value="aproximada">Fecha aproximada por edad estimada</option>
                </select>
              </label>
            </div>

            <label className="pp-label">
              Clínica veterinaria habitual (sincronizada con Identificación QR)
              <input
                type="text"
                className="pp-input"
                maxLength={120}
                placeholder="Ej. Clínica Veterinaria Norte"
                value={metaClinic}
                onChange={(e) => setMetaClinic(e.target.value)}
              />
            </label>

            <div className="controls">
              <button type="submit" className="pp-btn" disabled={savingMeta}>
                {savingMeta ? 'Guardando…' : 'Guardar datos ampliados y estado'}
              </button>
            </div>
          </form>
        ) : null}
      </section>

      {/* 2. Universal Identity & Correction Audit (§6.3) */}
      {activePet && identitySummary ? (
        <section className="card" aria-labelledby="zpIdentityTitle">
          <div className="bar">
            <div>
              <h2 id="zpIdentityTitle">
                <Fingerprint size={18} aria-hidden="true" /> Identidad Universal de {activePet.name}
              </h2>
              <p className="muted completeness-meta">
                Identificadores únicos trazables entre Zoovio Pet, Zoovio Health y clínicas autorizadas.
              </p>
            </div>
          </div>

          <dl className="passport-dl">
            <div>
              <dt>Identificador Universal Zoovio Health</dt>
              <dd className="tabular-nums">{identitySummary.zoovioId}</dd>
            </div>
            <div>
              <dt>Código de Identificación QR</dt>
              <dd className="tabular-nums">{identitySummary.passportCode}</dd>
            </div>
            <div>
              <dt>Microchip / placa registrada</dt>
              <dd className="tabular-nums">{identitySummary.microchip}</dd>
            </div>
          </dl>

          <form onSubmit={(e) => void handleSendCorrection(e)} className="zp-form-panel">
            <h3>
              <IdCard size={16} aria-hidden="true" /> Solicitar corrección o verificación de identidad
            </h3>
            <p className="muted">
              Toda solicitud queda registrada en la bitácora de auditoría sin alterar los registros clínicos firmados.
            </p>
            <div className="wizard-two-col">
              <label className="pp-label">
                Campo a corregir
                <select
                  className="pp-select"
                  value={corrField}
                  onChange={(e) =>
                    setCorrField(e.target.value as IdCorrectionRequestPayload['field'])
                  }
                >
                  <option value="microchip">Número de microchip</option>
                  <option value="nacimiento">Fecha de nacimiento</option>
                  <option value="raza">Raza o tipo</option>
                  <option value="especie">Especie</option>
                  <option value="sexo">Sexo</option>
                  <option value="nombre">Nombre en certificado</option>
                  <option value="otro">Otro identificador externo</option>
                </select>
              </label>
              <label className="pp-label">
                Valor actual registrado
                <input
                  type="text"
                  className="pp-input"
                  maxLength={120}
                  placeholder="Ej. Sin dato / valor anterior"
                  value={corrCurrent}
                  onChange={(e) => setCorrCurrent(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Valor correcto propuesto *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={120}
                  placeholder="Ej. 900118000492175"
                  value={corrRequested}
                  onChange={(e) => setCorrRequested(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Motivo o soporte documental *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={200}
                  placeholder="Ej. Certificado de implantación de microchip"
                  value={corrReason}
                  onChange={(e) => setCorrReason(e.target.value)}
                />
              </label>
            </div>
            <div className="controls">
              <button type="submit" className="pp-btn alt" disabled={savingCorrection}>
                {savingCorrection ? 'Registrando…' : 'Registrar solicitud auditable'}
              </button>
            </div>
          </form>

          {identitySummary.requests.length > 0 ? (
            <div className="zp-list">
              {identitySummary.requests.map((req) => (
                <article key={req.id} className="zp-list-row">
                  <div className="zp-list-main">
                    <strong>
                      Corrección de {req.payload.field}: «{req.payload.requestedValue}»
                    </strong>
                    <p className="muted tabular-nums">
                      {req.date} · Antes: {req.payload.currentValue || 'No registrado'} · Motivo:{' '}
                      {req.payload.reason}
                    </p>
                  </div>
                  <span className="zp-meta-line">En auditoría</span>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 3. Family & Caregiver Collaborators (§6.15) */}
      <section className="card" aria-labelledby="zpCollabTitle">
        <div className="bar">
          <div>
            <h2 id="zpCollabTitle">
              <UserCheck size={18} aria-hidden="true" /> Familia, cuidadores y colaboradores
            </h2>
            <p className="muted completeness-meta">
              Autoriza acceso temporal o compartido por rol sin ceder la propiedad principal ni permitir cambios clínicos.
            </p>
          </div>
        </div>

        {receivedCollaboratorInvites.length > 0 ? (
          <div className="zp-subpanel">
            <h3>Invitaciones recibidas ({receivedCollaboratorInvites.length})</h3>
            <div className="zp-list">
              {receivedCollaboratorInvites.map((inv) => {
                const accessCheck = evaluateCollaboratorAccess(inv);
                return (
                  <article key={inv.id} className="zp-list-row">
                    <div className="zp-list-main">
                      <strong>
                        {inv.petName || 'Mascota compartida'} ·{' '}
                        {COLLABORATOR_ROLE_DEFAULTS[inv.role]?.label || inv.role}
                      </strong>
                      <p className="muted">
                        Invitado por {inv.ownerName || 'Propietario'} · Estado: {inv.status}
                        {inv.expiresAtIso ? ` · Expira: ${inv.expiresAtIso.slice(0, 10)}` : ''}
                        {!accessCheck.isActive && inv.status === 'activo'
                          ? ` (${accessCheck.reason})`
                          : ''}
                      </p>
                    </div>
                    {inv.status === 'pendiente' ? (
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn"
                          onClick={() => void onRespondCollaboratorInvite(inv, 'activo')}
                        >
                          <Check size={14} aria-hidden="true" />
                          Aceptar
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => void onRespondCollaboratorInvite(inv, 'rechazado')}
                        >
                          <X size={14} aria-hidden="true" />
                          Rechazar
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </div>
        ) : null}

        {activePet ? (
          <form onSubmit={(e) => void handleSendInvite(e)} className="zp-form-panel">
            <h3>
              <UserPlus size={16} aria-hidden="true" /> Invitar colaborador para {activePet.name}
            </h3>
            <div className="wizard-two-col">
              <label className="pp-label">
                Correo de la persona autorizada *
                <input
                  type="email"
                  className="pp-input"
                  required
                  maxLength={120}
                  placeholder="familiar@correo.com"
                  value={collabEmail}
                  onChange={(e) => setCollabEmail(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Nombre o relación
                <input
                  type="text"
                  className="pp-input"
                  maxLength={80}
                  placeholder="Ej. Carolina (Paseadora)"
                  value={collabName}
                  onChange={(e) => setCollabName(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Rol autorizado (sin escalación a propietario principal)
                <select
                  className="pp-select"
                  value={collabRole}
                  onChange={(e) =>
                    setCollabRole(
                      e.target.value as Exclude<PetCollaboratorRole, 'propietario_principal'>
                    )
                  }
                >
                  <option value="cuidador">Cuidador / guardería (bienestar y comidas)</option>
                  <option value="copropietario">Copropietario autorizado (resumen, bienestar, citas)</option>
                  <option value="consulta">Solo consulta temporal (lectura limitada)</option>
                </select>
              </label>

              <label className="pp-label">
                Fecha límite de acceso (opcional)
                <input
                  type="date"
                  className="pp-input"
                  value={collabExpiresDate}
                  onChange={(e) => setCollabExpiresDate(e.target.value)}
                />
              </label>
            </div>

            <p className="muted">
              <ShieldCheck size={14} aria-hidden="true" />{' '}
              {COLLABORATOR_ROLE_DEFAULTS[collabRole].description} Ningún colaborador puede alterar registros clínicos ni peso veterinario.
            </p>

            <div className="controls">
              <button type="submit" className="pp-btn" disabled={invitingCollab}>
                {invitingCollab ? 'Enviando…' : 'Autorizar colaborador'}
              </button>
            </div>
          </form>
        ) : null}

        <div className="zp-list">
          {petCollaborators.length === 0 ? (
            <p className="muted">
              No hay colaboradores registrados para {activePet?.name || 'esta mascota'}.
            </p>
          ) : (
            petCollaborators.map((c) => {
              const check = evaluateCollaboratorAccess(c);
              return (
                <article key={c.id} className="zp-list-row">
                  <div className="zp-list-main">
                    <strong>
                      {c.collaboratorName || c.collaboratorEmail} ·{' '}
                      {COLLABORATOR_ROLE_DEFAULTS[c.role]?.label || c.role}
                    </strong>
                    <p className="muted tabular-nums">
                      {c.collaboratorEmail} · Estado: {c.status}
                      {c.expiresAtIso ? ` · Vigente hasta: ${c.expiresAtIso.slice(0, 10)}` : ''}
                      {!check.isActive && c.status === 'activo' ? ` (${check.reason})` : ''}
                    </p>
                  </div>
                  {c.status !== 'revocado' && c.status !== 'rechazado' ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void onRevokeCollaborator(c)}
                    >
                      Revocar acceso
                    </button>
                  ) : null}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
