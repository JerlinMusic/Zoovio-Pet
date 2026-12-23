import { AvatarInitial } from '../AvatarInitial';
import React, { useDeferredValue, useMemo, useState } from 'react';
import { AlertTriangle, Link2, Search, ShieldCheck, UserPlus, Users } from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import {
  findPotentialPatientDuplicates,
  PROVISIONAL_PATIENT_POLICY_NOTE,
} from '../../lib/zoovioVet';
import type { PetSpecies, ProvisionalPatientRecord } from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export const VetPatientsDirectorySection: React.FC<VetWorkspaceSharedProps> = ({
  patients,
  activePatient,
  onSelectPatient,
  onNavigateSection,
  accessRequests,
  activeClinic,
  userUid,
  provisionalPatients,
  knownPetsForDuplicates = [],
  onLinkProvisionalPatient,
  accessHelpers,
  onCreateAccessRequest,
  onSaveVetOp,
  onEmitAudit,
  onStatusFeedback,
  getIdToken,
  signedIn,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupResultNote, setLookupResultNote] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [reqBusyId, setReqBusyId] = useState('');

  // Provisional patient form
  const [showProvForm, setShowProvForm] = useState(false);
  const [provName, setProvName] = useState('');
  const [provSpecies, setProvSpecies] = useState<PetSpecies>('Perro');
  const [provBreed, setProvBreed] = useState('');
  const [provSex, setProvSex] = useState<'Hembra' | 'Macho' | 'No especificado'>('No especificado');
  const [provAge, setProvAge] = useState('');
  const [provWeight, setProvWeight] = useState('');
  const [provMicrochip, setProvMicrochip] = useState('');
  const [provTutorName, setProvTutorName] = useState('');
  const [provTutorPhone, setProvTutorPhone] = useState('');
  const [provConsentNote, setProvConsentNote] = useState('Consentimiento presencial registrado en recepción.');
  const [savingProv, setSavingProv] = useState(false);

  // Link prov_* -> ZV-PET state
  const [linkingProvId, setLinkingProvId] = useState<string | null>(null);
  const [selectedLinkPetId, setSelectedLinkPetId] = useState('');
  const [identityConfirmed, setIdentityConfirmed] = useState(false);
  const [confirmationNote, setConfirmationNote] = useState('');
  const [linkingBusy, setLinkingBusy] = useState(false);

  const deferredQuery = useDeferredValue(searchQuery);

  const filteredPatients = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) =>
      [p.petName, p.species, p.breed, p.ownerName, p.zoovioId || '', p.microchip || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    );
  }, [patients, deferredQuery]);

  const linkablePets = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        species: PetSpecies;
        breed: string;
        zoovioId?: string;
        microchip?: string;
        ownerId: string;
        hasClinicalWrite?: boolean;
      }
    >();
    for (const kp of knownPetsForDuplicates) {
      const pt = patients.find((p) => p.petId === kp.id);
      map.set(kp.id, {
        ...kp,
        zoovioId: typeof kp.zoovioId === 'string' ? kp.zoovioId : undefined,
        microchip: typeof kp.microchip === 'string' ? kp.microchip : undefined,
        hasClinicalWrite: pt ? pt.isOwnedPet || pt.grant?.scope === 'clinical_write' : false,
      });
    }
    for (const pt of patients) {
      if (pt.isProvisional) continue;
      if (!map.has(pt.petId)) {
        map.set(pt.petId, {
          id: pt.petId,
          name: pt.petName,
          species: pt.species,
          breed: pt.breed,
          zoovioId: pt.zoovioId,
          microchip: pt.microchip,
          ownerId: pt.ownerId,
          hasClinicalWrite: pt.isOwnedPet || pt.grant?.scope === 'clinical_write',
        });
      }
    }
    return Array.from(map.values());
  }, [knownPetsForDuplicates, patients]);

  const provisionalDuplicates = useMemo(() => {
    if (!showProvForm || (!provName.trim() && !provMicrochip.trim())) return [];
    return findPotentialPatientDuplicates(
      {
        name: provName,
        species: provSpecies,
        microchip: provMicrochip,
        ownerContactPhone: provTutorPhone,
      },
      linkablePets
    );
  }, [showProvForm, provName, provSpecies, provMicrochip, provTutorPhone, linkablePets]);

  const handleUniversalLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim();
    if (clean.length < 4) {
      setLookupResultNote('Ingresa al menos 4 caracteres de código ZV-PET, pasaporte PP-CO o microchip.');
      return;
    }
    setLookupBusy(true);
    setLookupResultNote('');
    try {
      const localMatch = patients.find(
        (p) =>
          (p.zoovioId && p.zoovioId.toLowerCase() === clean.toLowerCase()) ||
          (p.microchip && p.microchip.toLowerCase() === clean.toLowerCase()) ||
          p.petId.toLowerCase() === clean.toLowerCase()
      );
      if (localMatch) {
        onSelectPatient(localMatch.petId);
        setLookupResultNote(
          `Paciente localizado en tu directorio autorizado: ${localMatch.petName} (${localMatch.sourceLabel}).`
        );
        return;
      }

      if (signedIn && getIdToken) {
        const token = await getIdToken();
        if (token) {
          const resp = await fetch('/api/vet/patient-lookup-request', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              identifier: clean,
              clinicId: activeClinic?.id || '',
              branchId: accessHelpers.activeBranchId || 'main',
            }),
          });
          const payload = (await resp.json().catch(() => ({}))) as { policy?: string; error?: string };
          if (!resp.ok) {
            setLookupResultNote(
              payload.error || `Validación rechazada (${resp.status}). Verifica membresía y rol activo.`
            );
            return;
          }
          setLookupResultNote(
            `${payload.policy || ''} Para acceder a un expediente externo, el tutor debe compartir ficha o aprobar una autorización Zoovio Health desde Zoovio Pet.`
          );
          return;
        }
      }

      setLookupResultNote(
        'No se encontró coincidencia vinculada a tu clínica. Por privacidad, Zoovio Vet nunca expone directorios globales ni expedientes sin HealthAccessGrant aprobado por el tutor.'
      );
    } finally {
      setLookupBusy(false);
    }
  };

  const handleCreateProvisional = async (e: React.FormEvent) => {
    e.preventDefault();
    const canWrite = accessHelpers.canPerform('edit_consultation_draft', null);
    const canReception = accessHelpers.canPerform('manage_schedule', null);
    if (!canWrite.allowed && !canReception.allowed) {
      onStatusFeedback(canWrite.message);
      return;
    }
    if (!activeClinic || !provName.trim() || !provTutorName.trim()) return;

    setSavingProv(true);
    try {
      const nowIso = new Date().toISOString();
      const provId = sanitizeDocId('prov');
      const clinicOwnerUid = activeClinic.ownerId || userUid;
      const payload: ProvisionalPatientRecord = {
        id: provId,
        clinicId: activeClinic.id,
        clinicOwnerId: clinicOwnerUid,
        branchId: accessHelpers.activeBranchId || undefined,
        name: provName.trim().slice(0, 60),
        species: provSpecies,
        breed: provBreed.trim().slice(0, 80) || 'Por definir',
        sex: provSex,
        approxAgeLabel: provAge.trim().slice(0, 40) || 'No especificada',
        weightKg: provWeight ? Number(provWeight) : undefined,
        microchip: provMicrochip.trim().slice(0, 40),
        ownerContactName: provTutorName.trim().slice(0, 80),
        ownerContactPhone: provTutorPhone.trim().slice(0, 40),
        consentNote: provConsentNote.trim().slice(0, 240),
        status: 'provisional',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      await onSaveVetOp({
        id: provId,
        opType: 'provisional_patient',
        opDate: nowIso.slice(0, 10),
        title: `Paciente provisional: ${payload.name}`,
        status: 'provisional',
        branchId: accessHelpers.activeBranchId || undefined,
        petId: provId,
        payload,
      });
      await onEmitAudit?.({
        petId: provId,
        ownerId: clinicOwnerUid,
        action: 'crear_paciente_provisional_vet',
        targetType: 'vet_op',
        targetId: provId,
        summary: `Ficha clínica provisional registrada para ${payload.name} (${payload.species}) sin cuenta automática.`,
      });
      onSelectPatient(provId);
      setProvName('');
      setProvBreed('');
      setProvAge('');
      setProvWeight('');
      setProvMicrochip('');
      setProvTutorName('');
      setProvTutorPhone('');
      setShowProvForm(false);
      onStatusFeedback(
        `Paciente provisional "${payload.name}" registrado de forma aislada en tu clínica.`
      );
    } finally {
      setSavingProv(false);
    }
  };

  return (
    <div className="zv-vet-stack zws-patient-directory">
      <section className="card" aria-labelledby="zvPatientsTitle">
        <div className="bar">
          <div>
            <h2 id="zvPatientsTitle">
              <Users size={18} aria-hidden="true" /> Directorio de pacientes
            </h2>
            <p className="muted completeness-meta">
              Consulta pacientes vinculados, expedientes autorizados en Zoovio Health o crea fichas clínicas provisionales aisladas para atención presencial.
            </p>
          </div>
          <div className="controls">
            <button
              type="button"
              className="pp-btn"
              onClick={() => setShowProvForm((v) => !v)}
            >
              <UserPlus size={15} aria-hidden="true" />
              {showProvForm ? 'Cerrar ficha provisional' : 'Nuevo paciente provisional'}
            </button>
          </div>
        </div>

        <form className="zv-vet-search-bar" onSubmit={handleUniversalLookup}>
          <label className="pp-label zv-vet-search-field">
            Buscar por nombre, tutor, ZV-PET, pasaporte PP-CO o microchip
            <input
              id="vetPatientsSearchInput"
              type="search"
              className="pp-input"
              placeholder="Nombre, tutor o identificador…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </label>
          <button type="submit" className="pp-btn alt" disabled={lookupBusy}>
            <Search size={15} aria-hidden="true" />
            {lookupBusy ? 'Validando…' : 'Validar identificador'}
          </button>
          {searchQuery ? (
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => {
                setSearchQuery('');
                setLookupResultNote('');
              }}
            >
              Limpiar
            </button>
          ) : null}
        </form>

        {lookupResultNote ? (
          <p className="vet-patient-readonly-note" role="status">
            {lookupResultNote}
          </p>
        ) : null}

        {showProvForm ? (
          <form className="card zv-vet-subcard" onSubmit={handleCreateProvisional}>
            <h3>Registrar paciente provisional en clínica</h3>
            <p className="muted completeness-meta">
              <ShieldCheck size={14} aria-hidden="true" /> {PROVISIONAL_PATIENT_POLICY_NOTE}
            </p>
            {provisionalDuplicates.length > 0 ? (
              <div className="zv-vet-allergy-alert" role="alert">
                <AlertTriangle size={16} aria-hidden="true" />
                <div>
                  <strong>Posible duplicado detectado con ficha ZV-PET existente:</strong>
                  <ul className="zv-vet-compact-list">
                    {provisionalDuplicates.slice(0, 3).map((dup) => (
                      <li key={dup.petId}>
                        {dup.petName} ({dup.species}) {dup.zoovioId ? `· ${dup.zoovioId}` : ''} — {dup.matchReason}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            ) : null}
            <div className="wizard-two-col">
              <label className="pp-label">
                Nombre del paciente *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={60}
                  value={provName}
                  onChange={(e) => setProvName(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Especie *
                <select
                  className="pp-select"
                  value={provSpecies}
                  onChange={(e) => setProvSpecies(e.target.value as PetSpecies)}
                >
                  <option value="Perro">Perro</option>
                  <option value="Gato">Gato</option>
                  <option value="Conejo">Conejo</option>
                  <option value="Otro">Otro</option>
                </select>
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Raza
                <input
                  type="text"
                  className="pp-input"
                  maxLength={80}
                  value={provBreed}
                  onChange={(e) => setProvBreed(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Sexo
                <select
                  className="pp-select"
                  value={provSex}
                  onChange={(e) =>
                    setProvSex(e.target.value as 'Hembra' | 'Macho' | 'No especificado')
                  }
                >
                  <option value="No especificado">No especificado</option>
                  <option value="Hembra">Hembra</option>
                  <option value="Macho">Macho</option>
                </select>
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Edad aproximada
                <input
                  type="text"
                  className="pp-input"
                  maxLength={40}
                  placeholder="Ej. 3 años"
                  value={provAge}
                  onChange={(e) => setProvAge(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Peso inicial (kg)
                <input
                  type="number"
                  step="0.1"
                  min={0.1}
                  max={200}
                  className="pp-input"
                  value={provWeight}
                  onChange={(e) => setProvWeight(e.target.value)}
                />
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Nombre tutor acompañante *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={80}
                  value={provTutorName}
                  onChange={(e) => setProvTutorName(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Teléfono de contacto
                <input
                  type="text"
                  className="pp-input"
                  maxLength={40}
                  value={provTutorPhone}
                  onChange={(e) => setProvTutorPhone(e.target.value)}
                />
              </label>
            </div>
            <div className="wizard-two-col">
              <label className="pp-label">
                Microchip (opcional)
                <input
                  type="text"
                  className="pp-input"
                  maxLength={40}
                  value={provMicrochip}
                  onChange={(e) => setProvMicrochip(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Nota de consentimiento presencial
                <input
                  type="text"
                  className="pp-input"
                  maxLength={240}
                  value={provConsentNote}
                  onChange={(e) => setProvConsentNote(e.target.value)}
                />
              </label>
            </div>
            <div className="controls">
              <button type="submit" className="pp-btn" disabled={savingProv}>
                {savingProv ? 'Guardando…' : 'Crear ficha provisional aislada'}
              </button>
            </div>
          </form>
        ) : null}

        {filteredPatients.length === 0 ? (
          <div className="zv-empty-state">
            <p className="muted">
              {searchQuery.trim()
                ? `No se encontraron pacientes que coincidan con “${searchQuery.trim()}”.`
                : 'Aún no hay pacientes vinculados ni fichas provisionales en esta clínica.'}
            </p>
            {searchQuery.trim() ? (
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  setSearchQuery('');
                  setLookupResultNote('');
                }}
              >
                Mostrar todos los pacientes
              </button>
            ) : null}
          </div>
        ) : (
          <div className="zv-vet-list zws-patient-list">
            <p className="zws-results-count" role="status">{filteredPatients.length} de {patients.length} pacientes</p>
            {filteredPatients.map((pt) => {
              const isSelected = activePatient?.petId === pt.petId;
              const pendingReq = accessRequests.some(
                (r) => r.petId === pt.petId && r.status === 'pending'
              );
              const provRec = pt.provisionalRecord;
              const canLinkProv = Boolean(
                pt.isProvisional &&
                  provRec &&
                  provRec.status !== 'vinculado_con_consentimiento' &&
                  onLinkProvisionalPatient
              );
              const candidateDuplicates = provRec
                ? findPotentialPatientDuplicates(provRec, linkablePets)
                : [];

              return (
                <article
                  key={pt.petId}
                  className={`row zws-patient-row ${isSelected ? 'zv-vet-row-active' : ''}`}
                >
                  <div className="zws-patient-info">
                    <div className="zws-patient-identity"><span className="zws-patient-avatar" aria-hidden="true"><AvatarInitial name={pt.petName} /></span><div><strong>{pt.petName}</strong><small className="muted">{pt.species} · {pt.breed}</small></div></div>
                    <small className="muted">
                      Tutor: {pt.ownerName} · {pt.sourceLabel}
                      {pt.zoovioId ? ` · ${pt.zoovioId}` : ''}
                      {pt.microchip ? ` · Chip ${pt.microchip}` : ''}
                    </small>
                    {pt.isProvisional ? (
                      <small className="muted">
                        {provRec?.status === 'vinculado_con_consentimiento'
                          ? `Vinculado a expediente ZV-PET (${provRec.linkedPetId}).`
                          : 'Ficha provisional local · Sin cuenta automática de tutor.'}
                      </small>
                    ) : null}
                    {linkingProvId === pt.petId && canLinkProv && provRec ? (
                      <div className="zv-vet-inline-drawer">
                        {candidateDuplicates.length > 0 ? (
                          <p className="muted">
                            Coincidencias sugeridas:{' '}
                            {candidateDuplicates
                              .slice(0, 3)
                              .map((d) => `${d.petName} (${d.zoovioId || d.petId} · ${d.matchReason})`)
                              .join(' | ')}
                          </p>
                        ) : null}
                        <label className="pp-label">
                          Seleccionar expediente ZV-PET autorizado (requiere clinical_write vigente)
                          <select
                            className="pp-select"
                            value={selectedLinkPetId}
                            onChange={(e) => setSelectedLinkPetId(e.target.value)}
                          >
                            <option value="">Selecciona mascota ZV-PET...</option>
                            {linkablePets.map((lp) => (
                              <option key={lp.id} value={lp.id}>
                                {lp.name} ({lp.species}) · {lp.zoovioId || lp.id}{' '}
                                {lp.hasClinicalWrite ? '· Escritura clínica activa' : '· Sin clinical_write'}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="pp-label">
                          Nota de verificación de identidad clínica (mín. 8 caracteres) *
                          <input
                            type="text"
                            className="pp-input"
                            maxLength={240}
                            placeholder="Ej. Tutor presentó ZV-PET y microchip validado presencialmente"
                            value={confirmationNote}
                            onChange={(e) => setConfirmationNote(e.target.value)}
                          />
                        </label>
                        <label className="pp-checkbox-row">
                          <input
                            type="checkbox"
                            checked={identityConfirmed}
                            onChange={(e) => setIdentityConfirmed(e.target.checked)}
                          />
                          <span>
                            Confirmo manualmente que la ficha provisional ({provRec.name}, {provRec.species}) corresponde al mismo paciente que el expediente ZV-PET seleccionado. No se realizan fusiones automáticas.
                          </span>
                        </label>
                        <div className="controls">
                          <button
                            type="button"
                            className="pp-btn"
                            disabled={
                              !selectedLinkPetId ||
                              !identityConfirmed ||
                              confirmationNote.trim().length < 8 ||
                              linkingBusy
                            }
                            onClick={async () => {
                              if (!onLinkProvisionalPatient || !selectedLinkPetId) return;
                              setLinkingBusy(true);
                              try {
                                await onLinkProvisionalPatient(provRec, selectedLinkPetId, {
                                  identityConfirmed,
                                  confirmationNote: confirmationNote.trim(),
                                });
                                setLinkingProvId(null);
                                setSelectedLinkPetId('');
                                setIdentityConfirmed(false);
                                setConfirmationNote('');
                              } catch (err) {
                                onStatusFeedback(
                                  err instanceof Error ? err.message : 'No se pudo vincular el paciente provisional.'
                                );
                              } finally {
                                setLinkingBusy(false);
                              }
                            }}
                          >
                            <Link2 size={14} aria-hidden="true" />
                            {linkingBusy ? 'Vinculando…' : 'Confirmar vínculo atómico'}
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => {
                              setLinkingProvId(null);
                              setSelectedLinkPetId('');
                              setIdentityConfirmed(false);
                              setConfirmationNote('');
                            }}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                  <div className="controls">
                    {canLinkProv ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => {
                          setLinkingProvId(linkingProvId === pt.petId ? null : pt.petId);
                          setSelectedLinkPetId(candidateDuplicates[0]?.petId || '');
                        }}
                      >
                        <Link2 size={14} aria-hidden="true" /> Vincular a ZV-PET
                      </button>
                    ) : null}
                    {!pt.isOwnedPet && !pt.hasActiveGrant && !pt.isProvisional && onCreateAccessRequest && activeClinic ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={pendingReq || reqBusyId === pt.petId}
                        onClick={async () => {
                          setReqBusyId(pt.petId);
                          try {
                            await onCreateAccessRequest({
                              petId: pt.petId,
                              petName: pt.petName,
                              ownerId: pt.ownerId,
                              clinic: activeClinic,
                              reason: 'Continuidad clínica solicitada desde directorio de Zoovio Vet.',
                            });
                            onStatusFeedback(`Solicitud de acceso enviada al tutor de ${pt.petName}.`);
                          } finally {
                            setReqBusyId('');
                          }
                        }}
                      >
                        {pendingReq ? 'Solicitud pendiente' : 'Solicitar acceso HCE'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={isSelected ? 'pp-btn' : 'pp-btn alt'}
                      onClick={() => {
                        onSelectPatient(pt.petId);
                        onNavigateSection('historia');
                      }}
                    >
                      {isSelected ? 'Activo en consulta' : 'Abrir expediente'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {provisionalPatients.length > 0 ? (
          <p className="muted completeness-meta">
            Total de fichas provisionales activas en clínica: {provisionalPatients.length}.
          </p>
        ) : null}
      </section>
    </div>
  );
};

