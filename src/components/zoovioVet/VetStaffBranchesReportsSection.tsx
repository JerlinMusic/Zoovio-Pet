import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Download,
  FileSpreadsheet,
  Lock,
  MailCheck,
  Plus,
  Pencil,
  Trash2,
  ShieldAlert,
  ShieldCheck,
  Tag,
  UserPlus,
  Users,
} from 'lucide-react';
import { sanitizeDocId } from '../../lib/files';
import {
  SERVICE_CATEGORIES,
  SERVICE_CATEGORY_META,
  formatCop,
} from '../../lib/careHub';
import {
  buildClinicReportPdfBlob,
  buildMinimizedClinicReportCsv,
  CLINICAL_STANDARDS_DVM_REVIEW_NOTICE,
  computeClinicKpiMetrics,
} from '../../lib/zoovioVet';
import { VET_ROLE_LIST } from '../../lib/zoovioVetPermissions';
import { formatClinicTimeZone, getCountryTimeZoneOptions } from '../../lib/countryTimeZones';
import { CUSTOM_BRANCH_CITY, DEFAULT_BRANCH_COUNTRY, getBranchCities, getBranchCountries, getBranchLocationDefaults, getBranchTimeZones, getCountryLabel, isValidBranchLocation } from '../../lib/branchGeography';
import type {
  ClinicService,
  ServiceCategory,
  VetClinicBranch,
  VetRoleId,
  VetStaffMember,
  VetStaffStatus,
} from '../../types/zoovioPet';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

interface Props extends VetWorkspaceSharedProps {
  mode: 'equipo_sedes' | 'reportes_auditoria';
  onChangeActiveRole?: (role: VetRoleId) => void;
  onChangeActiveBranch?: (branchId: string) => void;
  focusCatalog?: boolean;
  onCatalogFocused?: () => void;
}

export const VetStaffBranchesReportsSection: React.FC<Props> = ({
  mode,
  signedIn,
  userUid,
  activeClinic,
  branches,
  staffMembers,
  clinicMemberships = [],
  clinicInvites = [],
  institutionalMembership,
  onInviteStaff,
  onRespondInvite,
  onUpdateStaffMembership,
  clinicServices,
  appointments,
  triageEntries,
  hospitalizations,
  labOrders,
  medicationPlans,
  doseLogs,
  ownerAdherenceLogs,
  timelineEventsByPet,
  healthAuditLogs = [],
  clinicVetOps = [],
  accessHelpers,
  getIdToken,
  onSaveVetOp,
  onCreateService,
  onToggleServiceActive,
  onEditService,
  onDeleteService,
  onChangeActiveRole,
  onChangeActiveBranch,
  focusCatalog,
  onCatalogFocused,
  onStatusFeedback,
}) => {
  const todayIso = new Date().toISOString().slice(0, 10);

  const catalogHeadingRef = useRef<HTMLHeadingElement>(null);
  // This view is lazy-loaded, so focus only after its heading actually mounts.
  useEffect(() => {
    if (!focusCatalog || mode !== 'equipo_sedes') return;
    const frame = window.requestAnimationFrame(() => {
      const heading = catalogHeadingRef.current;
      if (!heading) return;
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'center' });
      onCatalogFocused?.();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusCatalog, mode, onCatalogFocused]);

  // Branch form
  const [branchName, setBranchName] = useState('');
  const timezones = useMemo(getCountryTimeZoneOptions, []);
  const countries = useMemo(getBranchCountries, []);
  const [branchLocation, setBranchLocation] = useState(() => getBranchLocationDefaults(DEFAULT_BRANCH_COUNTRY, timezones));
  const [customBranchCity, setCustomBranchCity] = useState('');
  const branchCities = useMemo(() => getBranchCities(branchLocation.countryCode), [branchLocation.countryCode]);
  const branchTimeZones = useMemo(() => getBranchTimeZones(branchLocation.countryCode, timezones), [branchLocation.countryCode, timezones]);
  const branchCity = branchLocation.city === CUSTOM_BRANCH_CITY ? customBranchCity : branchLocation.city;
  const [branchAddress, setBranchAddress] = useState('');
  const [branchPhone, setBranchPhone] = useState('');
  const [branchHours, setBranchHours] = useState('Lun-Sáb 08:00-19:00');


  // Staff / institutional invite form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffRole, setStaffRole] = useState<VetRoleId>('medico_veterinario');
  const [staffSpecialty, setStaffSpecialty] = useState('Medicina interna');
  const [staffLicense, setStaffLicense] = useState('');
  const [staffBranchIds, setStaffBranchIds] = useState<string[]>([]);
  const [staffBusy, setStaffBusy] = useState(false);

  // Service form
  const [svcCategory, setSvcCategory] = useState<ServiceCategory>('consulta');
  const [svcName, setSvcName] = useState('');
  const [svcDesc, setSvcDesc] = useState('');
  const [svcDuration, setSvcDuration] = useState(30);
  const [svcPrice, setSvcPrice] = useState(75000);
  const [editingService, setEditingService] = useState<ClinicService | null>(null);
  const [catalogBusy, setCatalogBusy] = useState(false);
  useEffect(() => {
    setEditingService(null);
    setSvcName(''); setSvcDesc('');
    setSvcCategory('consulta'); setSvcDuration(30); setSvcPrice(75000);
  }, [activeClinic?.id]);
  const [exportingCsv, setExportingCsv] = useState(false);

  const canManageTeam = accessHelpers.canPerform('manage_branches_staff', null);
  const canConfigCatalog = accessHelpers.canPerform('configure_catalog', null);
  const canExport = accessHelpers.canPerform('export_reports', null);
  const canViewAudit = accessHelpers.canPerform('view_audit', null);
  const isRoleLocked = Boolean(institutionalMembership?.membership) || !onChangeActiveRole;

  const syntheticRecords = useMemo(() => {
    const list: Array<{
      id: string;
      petId: string;
      ownerId: string;
      category: 'consulta';
      title: string;
      date: string;
      clinicOrVet: string;
      severityOrDose: string;
      nextDueDate: string;
      status: 'vigente';
      notes: string;
      verificationStatus?: 'registro_clinico_verificado' | 'corregido_adenda' | 'aportado_propietario';
      createdAt: never;
      updatedAt: never;
    }> = [];
    for (const [petId, evts] of Object.entries(timelineEventsByPet)) {
      for (const ev of evts) {
        list.push({
          id: ev.id,
          petId,
          ownerId: '',
          category: 'consulta',
          title: ev.title,
          date: ev.date,
          clinicOrVet: ev.clinicName,
          severityOrDose: ev.rawRecord?.severityOrDose || '',
          nextDueDate: ev.followUpDate || '',
          status: 'vigente',
          notes: ev.description || '',
          verificationStatus:
            ev.verificationStatus === 'registro_clinico_verificado' ||
            ev.verificationStatus === 'corregido_adenda'
              ? ev.verificationStatus
              : 'aportado_propietario',
          createdAt: undefined as never,
          updatedAt: undefined as never,
        });
      }
    }
    return list;
  }, [timelineEventsByPet]);

  const kpis = useMemo(
    () =>
      computeClinicKpiMetrics({
        appointments,
        triageEntries,
        hospitalizations,
        labOrders,
        medicationPlans,
        doseLogs,
        ownerAdherenceLogs,
        medicalRecords: syntheticRecords,
      }),
    [
      appointments,
      triageEntries,
      hospitalizations,
      labOrders,
      medicationPlans,
      doseLogs,
      ownerAdherenceLogs,
      syntheticRecords,
    ]
  );

  // ============================================================================
  // MODE 1: SEDES, EQUIPO, ROLES Y CATÁLOGO (§6.24, §6.26)
  // ============================================================================
  if (mode === 'equipo_sedes') {
    const handleAddBranch = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!canManageTeam.allowed || !activeClinic || !branchName.trim()) {
        onStatusFeedback(canManageTeam.message);
        return;
      }
      if (!isValidBranchLocation(branchLocation.countryCode, branchCity, branchLocation.timezone, timezones)) {
        onStatusFeedback('Selecciona el país, una ciudad y una zona horaria válida para la sede.');
        return;
      }
      const id = sanitizeDocId('br');
      const payload: VetClinicBranch = {
        id,
        clinicId: activeClinic.id,
        clinicOwnerId: activeClinic.ownerId,
        name: branchName.trim(),
        countryCode: branchLocation.countryCode,
        city: branchCity.trim(),
        address: branchAddress.trim() || activeClinic.address,
        phone: branchPhone.trim() || activeClinic.phone || '',
        hours: branchHours.trim(),
        timezone: branchLocation.timezone,
        isMain: branches.length === 0,
        isActive: true,
        createdAtIso: new Date().toISOString(),
      };
      await onSaveVetOp({
        id,
        opType: 'branch',
        opDate: todayIso,
        title: `Sede ${payload.name}`,
        status: 'activa',
        branchId: id,
        payload,
      });
      setBranchName('');
      setBranchAddress('');
      setBranchPhone('');
      setBranchLocation(getBranchLocationDefaults(DEFAULT_BRANCH_COUNTRY, timezones));
      setCustomBranchCity('');
      onStatusFeedback(`Sede "${payload.name}" creada correctamente.`);
    };

    const handleAddStaff = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!canManageTeam.allowed || !activeClinic || !staffName.trim()) {
        onStatusFeedback(canManageTeam.message);
        return;
      }
      setStaffBusy(true);
      try {
        const chosenBranchIds =
          staffBranchIds.length > 0
            ? staffBranchIds
            : accessHelpers.activeBranchId
            ? [accessHelpers.activeBranchId]
            : [];

        if (signedIn && staffEmail.trim() && onInviteStaff) {
          await onInviteStaff({
            invitedEmail: staffEmail.trim(),
            fullName: staffName.trim(),
            role: staffRole,
            specialty: staffSpecialty.trim() || 'General',
            professionalLicense: staffLicense.trim(),
            branchIds: chosenBranchIds,
          });
          setStaffName('');
          setStaffEmail('');
          setStaffLicense('');
          setStaffBranchIds([]);
          return;
        }

        const id = sanitizeDocId('stf');
        const nowIso = new Date().toISOString();
        const payload: VetStaffMember = {
          id,
          clinicId: activeClinic.id,
          clinicOwnerId: activeClinic.ownerId,
          memberUid: id,
          fullName: staffName.trim(),
          email: staffEmail.trim(),
          role: staffRole,
          specialty: staffSpecialty.trim() || 'General',
          professionalLicense: staffLicense.trim(),
          branchIds: chosenBranchIds,
          status: 'activo',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };
        await onSaveVetOp({
          id,
          opType: 'staff',
          opDate: todayIso,
          title: `${payload.fullName} (${payload.role})`,
          status: 'activo',
          branchId: accessHelpers.activeBranchId || 'main',
          payload,
        });
        setStaffName('');
        setStaffEmail('');
        setStaffLicense('');
        onStatusFeedback(`Colaborador operativo "${payload.fullName}" añadido al directorio de clínica.`);
      } finally {
        setStaffBusy(false);
      }
    };

    const handleChangeStaffStatus = async (member: VetStaffMember, status: VetStaffStatus) => {
      if (!canManageTeam.allowed) {
        onStatusFeedback(canManageTeam.message);
        return;
      }
      await onSaveVetOp({
        id: member.id,
        opType: 'staff',
        opDate: todayIso,
        title: `${member.fullName} (${member.role})`,
        status,
        payload: { ...member, status, updatedAtIso: new Date().toISOString() },
      });
      onStatusFeedback(`Acceso operativo de ${member.fullName} actualizado a "${status}".`);
    };

    const resetServiceForm = () => {
      setEditingService(null);
      setSvcCategory('consulta'); setSvcName(''); setSvcDesc('');
      setSvcDuration(30); setSvcPrice(75000);
    };

    const handleAddService = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!canConfigCatalog.allowed || !activeClinic || catalogBusy) return;
      if (svcName.trim().length < 2 || svcName.trim().length > 100 || svcDesc.trim().length > 300 ||
          !Number.isInteger(svcDuration) || svcDuration < 10 || svcDuration > 480 ||
          !Number.isFinite(svcPrice) || svcPrice < 0 || svcPrice > 50000000) {
        onStatusFeedback('Revisa el nombre, la descripción, la duración y la tarifa.');
        return;
      }
      if (editingService && editingService.clinicId !== activeClinic.id) return;
      const draft = { category: svcCategory, name: svcName.trim(), description: svcDesc.trim(), durationMinutes: svcDuration, priceCop: svcPrice };
      if (!window.confirm(editingService ? `¿Guardar los cambios de «${editingService.name}»?` : `¿Agregar «${draft.name}» al catálogo?`)) return;
      setCatalogBusy(true);
      try {
        if (editingService) {
          await onEditService(editingService, draft);
          onStatusFeedback('Servicio actualizado correctamente.');
        } else {
          await onCreateService({ clinic: activeClinic, ...draft });
          onStatusFeedback('Servicio agregado al catálogo.');
        }
        resetServiceForm();
      } catch {
        onStatusFeedback('No se pudo guardar el servicio. Verifica tu autorización y la conexión e inténtalo de nuevo.');
      } finally { setCatalogBusy(false); }
    };

    const startServiceEdit = (service: ClinicService) => {
      if (!canConfigCatalog.allowed || catalogBusy || service.clinicId !== activeClinic?.id) return;
      setEditingService(service);
      setSvcCategory(service.category); setSvcName(service.name); setSvcDesc(service.description);
      setSvcDuration(service.durationMinutes); setSvcPrice(service.priceCop);
      document.getElementById('zvServiceName')?.focus();
    };

    const handleServiceAction = async (service: ClinicService, remove: boolean) => {
      if (!canConfigCatalog.allowed || catalogBusy || service.clinicId !== activeClinic?.id) return;
      const action = remove ? 'eliminar' : service.isActive ? 'pausar' : 'activar';
      if (!window.confirm(remove
        ? `¿Eliminar «${service.name}» del catálogo? No estará disponible para nuevas reservas. Las citas existentes se conservan.`
        : `¿Confirmas ${action} «${service.name}»?`)) return;
      setCatalogBusy(true);
      try {
        if (remove) await onDeleteService(service);
        else await onToggleServiceActive(service);
        if (remove && editingService?.id === service.id) resetServiceForm();
        onStatusFeedback(remove ? 'Servicio eliminado del catálogo.' : service.isActive ? 'Servicio pausado.' : 'Servicio activado.');
      } catch {
        onStatusFeedback('No se pudo modificar el servicio. Verifica tu autorización y la conexión.');
      } finally { setCatalogBusy(false); }
    };

    const clinicInvitesForActiveClinic = clinicInvites.filter(
      (inv) => !activeClinic || inv.clinicId === activeClinic.id
    );
    const activeRoleMeta = VET_ROLE_LIST.find((r) => r.id === accessHelpers.activeRole);

    return (
      <div className="zv-vet-stack">
        <section className="card" aria-labelledby="zvRoleSimTitle">
          <div className="bar">
            <div>
              <h2 id="zvRoleSimTitle">
                <ShieldCheck size={18} aria-hidden="true" /> Gobierno RBAC / ABAC institucional ({VET_ROLE_LIST.length} roles) y contexto multisede
              </h2>
              <p className="muted completeness-meta">
                El rol se determina de forma autoritativa desde la membresía verificada de la clínica. En cuentas de equipo, la auto-elevación de privilegios está bloqueada en interfaz, Firestore y backend.
              </p>
            </div>
          </div>

          <div className="wizard-two-col">
            <div className="pp-label">
              Rol activo verificado en sesión
              {isRoleLocked ? (
                <div className="zv-vet-role-pill" role="status">
                  <Lock size={14} aria-hidden="true" />
                  <span>
                    {activeRoleMeta?.label || accessHelpers.activeRole} ·{' '}
                    {institutionalMembership?.membership
                      ? `Membresía verificada (${institutionalMembership.staffStatus})`
                      : 'Titular / Modo verificado'}
                  </span>
                </div>
              ) : (
                <select
                  className="pp-select"
                  value={accessHelpers.activeRole}
                  onChange={(e) => onChangeActiveRole?.(e.target.value as VetRoleId)}
                >
                  {VET_ROLE_LIST.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <label className="pp-label">
              Sede operativa activa
              <select
                className="pp-select"
                value={accessHelpers.activeBranchId}
                onChange={(e) => onChangeActiveBranch?.(e.target.value)}
              >
                {!accessHelpers.allowedBranchIds?.length ? (
                  <option value="">Todas las sedes ({branches.length || 1})</option>
                ) : null}
                {branches
                  .filter(
                    (b) =>
                      !accessHelpers.allowedBranchIds?.length ||
                      accessHelpers.allowedBranchIds.includes(b.id)
                  )
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} · {b.city}
                    </option>
                  ))}
              </select>
            </label>
          </div>

          {accessHelpers.clinicActive === false ? (
            <div className="zv-vet-guard-banner" role="alert">
              <ShieldAlert size={16} aria-hidden="true" />
              <span>
                Establecimiento marcado como inactivo. Las escrituras clínicas y exportaciones se encuentran bloqueadas.
              </span>
            </div>
          ) : null}

          <div className="zv-vet-roles-grid">
            {VET_ROLE_LIST.map((role) => (
              <article
                key={role.id}
                className={`zv-vet-role-card ${accessHelpers.activeRole === role.id ? 'is-active' : ''}`}
              >
                <strong>{role.label}</strong>
                <small className="muted">{role.description}</small>
                <small className="muted tabular-nums">
                  Permisos RBAC: {role.permissions.length} · Firma clínica: {role.clinicalSigner ? 'Sí' : 'No'}
                </small>
              </article>
            ))}
          </div>
        </section>

        <div className="vet-two-col">
          <section className="card zvh-branches-panel" aria-labelledby="zvBranchesTitle">
            <h3 id="zvBranchesTitle" className="zvh-section-heading">
              <Building2 size={18} aria-hidden="true" /> Sedes del establecimiento <span className="zvh-count">{branches.length}</span>
            </h3>
            {canManageTeam.allowed ? (
              <form className="zv-vet-form-card zvh-branch-form" onSubmit={handleAddBranch}>
                <label className="pp-label zvh-full">
                  Nombre de sede
                  <input className="pp-input" required value={branchName}
                    onChange={(e) => setBranchName(e.target.value)} placeholder="Ej. Sede Norte / Quirófano Central" />
                </label>
                <label className="pp-label">
                  País
                  <select className="pp-select" aria-label="País" required value={branchLocation.countryCode} onChange={(e) => {
                    setBranchLocation(getBranchLocationDefaults(e.target.value, timezones));
                    setCustomBranchCity('');
                  }}>
                    {countries.map((country) => <option key={country.code} value={country.code}>{country.label}</option>)}
                  </select>
                </label>
                <label className="pp-label">
                  Ciudad
                  <select className="pp-select" aria-label="Ciudad" required value={branchLocation.city} onChange={(e) => setBranchLocation((previous) => ({ ...previous, city: e.target.value }))}>
                    {branchCities.map((city) => <option key={city} value={city}>{city}</option>)}
                    <option value={CUSTOM_BRANCH_CITY}>Otra ciudad o municipio…</option>
                  </select>
                </label>
                {branchLocation.city === CUSTOM_BRANCH_CITY && (
                  <label className="pp-label zvh-full">
                    Ciudad o municipio
                    <input className="pp-input" required maxLength={120} value={customBranchCity}
                      onChange={(e) => setCustomBranchCity(e.target.value)} placeholder="Escribe el nombre" />
                  </label>
                )}
                <label className="pp-label zvh-full">
                  Dirección
                  <input className="pp-input" value={branchAddress} onChange={(e) => setBranchAddress(e.target.value)} placeholder="Dirección de la sede" />
                </label>
                <label className="pp-label">
                  Teléfono
                  <input className="pp-input" type="tel" value={branchPhone} onChange={(e) => setBranchPhone(e.target.value)} placeholder="Tel." />
                </label>
                <label className="pp-label">
                  Horario
                  <input className="pp-input" value={branchHours} onChange={(e) => setBranchHours(e.target.value)} />
                </label>
                <label className="pp-label zvh-full">
                  Zona horaria
                  <select className="pp-select" aria-label="Zona horaria" aria-describedby={branchTimeZones.length > 1 ? "zvh-timezone-hint" : undefined} value={branchLocation.timezone} onChange={(e) => setBranchLocation((previous) => ({ ...previous, timezone: e.target.value }))} required>
                    {!branchLocation.timezone && <option value="">Selecciona una zona horaria</option>}
                    {branchTimeZones.map((zone) => <option key={zone.value} value={zone.value}>{zone.label}</option>)}
                  </select>
                  {branchTimeZones.length > 1 && <small id="zvh-timezone-hint" className="muted zvh-field-hint">Comprueba la zona horaria de la ciudad seleccionada.</small>}
                </label>
                <button type="submit" className="pp-btn zvh-full">
                  <Plus size={16} aria-hidden="true" /> Registrar sede
                </button>
              </form>
            ) : null}

            <div className="zv-vet-list">
              {branches.length === 0 ? (
                <p className="muted">Operando con sede principal predeterminada del establecimiento.</p>
              ) : (
                branches.map((b) => (
                  <article key={b.id} className="row">
                    <div>
                      <strong>
                        {b.name} ({b.city}{getCountryLabel(b.countryCode) ? ', ' + getCountryLabel(b.countryCode) : ''})
                      </strong>
                      <small className="muted">
                        {b.address} · {b.hours} · {formatClinicTimeZone(b.timezone, timezones)}
                      </small>
                    </div>
                    <span className="zv-vet-status-text">{b.isActive ? 'Activa' : 'Inactiva'}</span>
                  </article>
                ))
              )}
            </div>
          </section>

          <section className="card" aria-labelledby="zvStaffTitle">
            <h3 id="zvStaffTitle">
              <Users size={17} aria-hidden="true" /> Equipo institucional y cuentas independientes ({clinicMemberships.length + staffMembers.length})
            </h3>
            {canManageTeam.allowed ? (
              <form className="zv-vet-form-card" onSubmit={handleAddStaff}>
                <div className="wizard-two-col">
                  <label className="pp-label">
                    Nombre completo *
                    <input
                      className="pp-input"
                      required
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="Dra. Camila Rojas"
                    />
                  </label>
                  <label className="pp-label">
                    Rol institucional asignado
                    <select
                      className="pp-select"
                      value={staffRole}
                      onChange={(e) => setStaffRole(e.target.value as VetRoleId)}
                    >
                      {VET_ROLE_LIST.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="wizard-three-col">
                  <label className="pp-label">
                    Correo de cuenta Firebase (invitación real)
                    <input
                      type="email"
                      className="pp-input"
                      value={staffEmail}
                      onChange={(e) => setStaffEmail(e.target.value)}
                      placeholder="colega@clinica.com"
                    />
                  </label>
                  <label className="pp-label">
                    Especialidad
                    <input
                      className="pp-input"
                      value={staffSpecialty}
                      onChange={(e) => setStaffSpecialty(e.target.value)}
                    />
                  </label>
                  <label className="pp-label">
                    Tarjeta / Matrícula
                    <input
                      className="pp-input"
                      value={staffLicense}
                      onChange={(e) => setStaffLicense(e.target.value)}
                    />
                  </label>
                </div>
                {branches.length > 0 ? (
                  <div className="zv-vet-check-grid" aria-label="Sedes habilitadas para este colaborador">
                    {branches.map((b) => {
                      const checked = staffBranchIds.includes(b.id);
                      return (
                        <label key={b.id} className="zv-vet-check-inline">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setStaffBranchIds((prev) =>
                                checked ? prev.filter((id) => id !== b.id) : [...prev, b.id]
                              )
                            }
                          />
                          <span>{b.name}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : null}
                <button type="submit" className="pp-btn alt" disabled={staffBusy}>
                  <UserPlus size={14} aria-hidden="true" />
                  {signedIn && staffEmail.trim() && onInviteStaff
                    ? 'Enviar invitación por correo'
                    : 'Añadir colaborador operativo'}
                </button>
              </form>
            ) : null}

            {clinicMemberships.length > 0 ? (
              <div className="zv-vet-list">
                <h4 className="muted">Membresías multi-cuenta vinculadas ({clinicMemberships.length})</h4>
                {clinicMemberships.map((mem) => {
                  const isOwnerRow = mem.memberUid === activeClinic?.ownerId || mem.memberUid === userUid;
                  return (
                    <article key={mem.id} className="row">
                      <div>
                        <strong>
                          {mem.fullName || mem.memberEmail} · {mem.role}
                        </strong>
                        <small className="muted">
                          {mem.memberEmail} · Estado: {mem.status} · Sedes:{' '}
                          {mem.branchIds.length ? mem.branchIds.join(', ') : 'Todas'}
                        </small>
                      </div>
                      {canManageTeam.allowed && onUpdateStaffMembership && !isOwnerRow ? (
                        <div className="controls">
                          <select
                            className="pp-select"
                            aria-label={`Rol de ${mem.fullName || mem.memberEmail}`}
                            value={mem.role}
                            onChange={(e) =>
                              void onUpdateStaffMembership(mem, { role: e.target.value as VetRoleId })
                            }
                          >
                            {VET_ROLE_LIST.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                          {mem.status === 'activo' ? (
                            <button
                              type="button"
                              className="pp-btn alt"
                              onClick={() =>
                                void onUpdateStaffMembership(mem, { status: 'suspendido' })
                              }
                            >
                              Suspender
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="pp-btn alt"
                              onClick={() =>
                                void onUpdateStaffMembership(mem, { status: 'activo' })
                              }
                            >
                              Reactivar
                            </button>
                          )}
                        </div>
                      ) : null}
                    </article>
                  );
                })}
              </div>
            ) : null}

            {clinicInvitesForActiveClinic.length > 0 ? (
              <div className="zv-vet-list">
                <h4 className="muted">
                  <MailCheck size={14} aria-hidden="true" /> Invitaciones enviadas ({clinicInvitesForActiveClinic.length})
                </h4>
                {clinicInvitesForActiveClinic.map((inv) => (
                  <article key={inv.id} className="row">
                    <div>
                      <strong>
                        {inv.fullName || inv.invitedEmail} · {inv.role}
                      </strong>
                      <small className="muted">
                        {inv.invitedEmail} · Estado: {inv.status}
                      </small>
                    </div>
                    {canManageTeam.allowed && inv.status === 'pendiente' && onRespondInvite ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => void onRespondInvite(inv, 'revocada')}
                      >
                        Revocar invitación
                      </button>
                    ) : null}
                  </article>
                ))}
              </div>
            ) : null}

            <div className="zv-vet-list">
              {staffMembers.length === 0 && clinicMemberships.length === 0 ? (
                <p className="muted">Solo el administrador titular del establecimiento está activo.</p>
              ) : (
                staffMembers.map((m) => (
                  <article key={m.id} className="row">
                    <div>
                      <strong>
                        {m.fullName} · {m.role}
                      </strong>
                      <small className="muted">
                        {m.specialty} {m.professionalLicense ? `· Reg: ${m.professionalLicense}` : ''} · Estado: {m.status}
                      </small>
                    </div>
                    {canManageTeam.allowed ? (
                      <div className="controls">
                        {m.status === 'activo' ? (
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => void handleChangeStaffStatus(m, 'revocado')}
                          >
                            Revocar
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => void handleChangeStaffStatus(m, 'activo')}
                          >
                            Reactivar
                          </button>
                        )}
                      </div>
                    ) : null}
                  </article>
                ))
              )}
            </div>
          </section>
        </div>

        <section className="card" aria-labelledby="zvCatalogTitle">
          <h3 id="zvCatalogTitle" ref={catalogHeadingRef} tabIndex={-1}>
            <Tag size={17} aria-hidden="true" /> Catálogo de servicios veterinarios ({clinicServices.length})
          </h3>
          {canConfigCatalog.allowed ? (
            <form className="zv-vet-form-card" onSubmit={handleAddService} aria-label={editingService ? 'Editar servicio' : 'Agregar servicio'}>
              {editingService ? <strong>Editar · {editingService.name}</strong> : null}
              <div className="wizard-three-col">
                <label className="pp-label">
                  Categoría
                  <select
                    className="pp-select"
                    value={svcCategory}
                    onChange={(e) => setSvcCategory(e.target.value as ServiceCategory)}
                  >
                    {SERVICE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {SERVICE_CATEGORY_META[c].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="pp-label">
                  Nombre del servicio
                  <input
                    className="pp-input"
                    id="zvServiceName"
                    required
                    minLength={2}
                    maxLength={100}
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    placeholder="Ej. Consulta de especialidad cardiológica"
                  />
                </label>
                <label className="pp-label">
                  Duración (min) / Tarifa COP
                  <div className="controls">
                    <input
                      type="number"
                      min={10}
                      max={480}
                      aria-label="Duración del servicio"
                      className="pp-input"
                      value={svcDuration}
                      onChange={(e) => setSvcDuration(Number(e.target.value))}
                    />
                    <input
                      type="number"
                      min={0}
                      max={50000000}
                      aria-label="Tarifa del servicio"
                      className="pp-input"
                      value={svcPrice}
                      onChange={(e) => setSvcPrice(Number(e.target.value))}
                    />
                  </div>
                </label>
              </div>
              <label className="pp-label">Descripción del servicio
                <textarea className="pp-input" maxLength={300} value={svcDesc} onChange={(e) => setSvcDesc(e.target.value)} rows={2} />
              </label>
              <div className="controls">
                <button type="submit" className="pp-btn alt" disabled={catalogBusy}>
                  {editingService ? <><Pencil size={14} aria-hidden="true" /> Guardar cambios</> : <><Plus size={14} aria-hidden="true" /> Agregar servicio al catálogo</>}
                </button>
                {editingService ? <button type="button" className="pp-btn alt" disabled={catalogBusy} onClick={resetServiceForm}>Cancelar edición</button> : null}
              </div>
            </form>
          ) : null}
          <div className="zv-vet-list">
            {clinicServices.length === 0 ? <p className="muted">No hay servicios en el catálogo.</p> : null}
            {clinicServices.map((s) => (
              <article key={s.id} className="row">
                <div>
                  <strong>
                    {s.name} · {SERVICE_CATEGORY_META[s.category]?.label || s.category}
                  </strong>
                  <small className="muted tabular-nums">
                    {s.durationMinutes} min · {formatCop(s.priceCop)} · {s.isActive ? 'Publicado' : 'Pausado'}
                  </small>
                </div>
                {canConfigCatalog.allowed ? (
                  <div className="controls zv-catalog-actions">
                    <button type="button" className="pp-btn alt" disabled={catalogBusy} aria-label={`Editar ${s.name}`} onClick={() => startServiceEdit(s)}><Pencil size={14} aria-hidden="true" /> Editar</button>
                    <button type="button" className="pp-btn alt" disabled={catalogBusy} aria-label={`${s.isActive ? 'Pausar' : 'Activar'} ${s.name}`} onClick={() => void handleServiceAction(s, false)}>{s.isActive ? 'Pausar' : 'Activar'}</button>
                    <button type="button" className="pp-btn alt" disabled={catalogBusy} aria-label={`Eliminar ${s.name}`} onClick={() => void handleServiceAction(s, true)}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>

        <p className="zv-vet-disclaimer" role="note">
          {CLINICAL_STANDARDS_DVM_REVIEW_NOTICE}
        </p>
      </div>
    );
  }

  // ============================================================================
  // MODE 2: REPORTES KPI Y AUDITORÍA (§6.25, §6.28)
  // ============================================================================
  const handleDownloadCsv = async () => {
    if (!canExport.allowed) {
      onStatusFeedback(canExport.message);
      return;
    }
    setExportingCsv(true);
    try {
      const generatedAtIso = new Date().toISOString();
      const scopeLabel = accessHelpers.activeBranchId || 'Todas las sedes';

      if (signedIn && getIdToken) {
        const token = await getIdToken();
        if (!token) {
          onStatusFeedback('Sesión expirada o sin token válido para exportar reportes autorizados.');
          return;
        }
        const resp = await fetch('/api/vet/reports/export', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            clinicId: activeClinic?.id || '',
            clinicName: activeClinic?.name || 'Establecimiento',
            scopeLabel,
            metrics: kpis,
          }),
        });
        const payload = (await resp.json().catch(() => ({}))) as {
          csv?: string;
          filename?: string;
          error?: string;
        };
        if (!resp.ok || !payload.csv) {
          onStatusFeedback(
            payload.error ||
              `Exportación denegada por el servidor (${resp.status}). Verifica rol administrativo y membresía activa.`
          );
          return;
        }
        const blob = new Blob([payload.csv], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = payload.filename || `Zoovio-Vet-KPI-${generatedAtIso.slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        onStatusFeedback(`Reporte CSV minimizado exportado (${a.download}).`);
        return;
      }

      // Local demo guest fallback only when signedIn === false
      const fallback = buildMinimizedClinicReportCsv(kpis, {
        clinicName: activeClinic?.name || 'Establecimiento',
        generatedAtIso,
        scopeLabel,
      });
      const blob = new Blob([fallback.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fallback.filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onStatusFeedback(`Reporte CSV minimizado (modo demostración) exportado (${fallback.filename}).`);
    } finally {
      setExportingCsv(false);
    }
  };

  const handleDownloadPdf = () => {
    if (!canExport.allowed) {
      onStatusFeedback(canExport.message);
      return;
    }
    const { blob, filename } = buildClinicReportPdfBlob(kpis, {
      clinicName: activeClinic?.name || 'Establecimiento',
      generatedAtIso: new Date().toISOString(),
      scopeLabel: accessHelpers.activeBranchId || 'Todas las sedes',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    onStatusFeedback(`Reporte PDF de KPIs descargado (${filename}).`);
  };

  return (
    <div className="zv-vet-stack">
      <section className="card" aria-labelledby="zvReportsTitle">
        <div className="bar">
          <div>
            <h2 id="zvReportsTitle">
              <FileSpreadsheet size={18} aria-hidden="true" /> Reportes KPI reales y trazabilidad clínica
            </h2>
            <p className="muted completeness-meta">
              Todos los indicadores se calculan con datos reales de la clínica, muestran su fórmula explícita y exportan CSV/PDF con minimización de datos personales.
            </p>
          </div>
          <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              disabled={!canExport.allowed || exportingCsv}
              onClick={() => void handleDownloadCsv()}
            >
              <Download size={14} aria-hidden="true" /> Exportar CSV minimizado
            </button>
            <button
              type="button"
              className="pp-btn"
              disabled={!canExport.allowed}
              onClick={handleDownloadPdf}
            >
              <Download size={14} aria-hidden="true" /> Exportar PDF KPIs
            </button>
          </div>
        </div>

        <div className="zv-vet-kpi-grid">
          {kpis.map((kpi) => (
            <article key={kpi.id} className="zv-vet-kpi-card">
              <span className="zv-vet-kpi-label">{kpi.label}</span>
              <strong className="zv-vet-kpi-value tabular-nums">{kpi.value}</strong>
              <small className="muted tabular-nums">n={kpi.sampleSize}</small>
              <p className="zv-vet-kpi-formula">Fórmula: {kpi.formula}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="card" aria-labelledby="zvAuditLogTitle">
        <h3 id="zvAuditLogTitle">
          <ShieldCheck size={17} aria-hidden="true" /> Bitácora append-only de auditoría clínica y operativa
        </h3>
        {!canViewAudit.allowed ? (
          <div className="zv-vet-guard-banner" role="alert">
            <ShieldAlert size={16} aria-hidden="true" />
            <span>{canViewAudit.message}</span>
          </div>
        ) : (
          <div className="zv-vet-list">
            {healthAuditLogs.length === 0 && clinicVetOps.length === 0 ? (
              <p className="muted">Sin eventos auditados registrados todavía.</p>
            ) : (
              <>
                {healthAuditLogs.slice(0, 12).map((evt) => (
                  <article key={evt.id} className="row">
                    <div>
                      <strong>
                        {evt.action} · {evt.summary}
                      </strong>
                      <small className="muted tabular-nums">
                        {evt.createdAtIso} · Actor: {evt.actorName} ({evt.actorRole}) · Target: {evt.targetType}/{evt.targetId}
                      </small>
                    </div>
                  </article>
                ))}
                {clinicVetOps.slice(0, 8).map((op) => (
                  <article key={op.id} className="row">
                    <div>
                      <strong>
                        [{op.opType}] {op.title}
                      </strong>
                      <small className="muted tabular-nums">
                        {op.updatedAtIso} · Actor: {op.actorName} · Estado: {op.status}
                      </small>
                    </div>
                  </article>
                ))}
              </>
            )}
          </div>
        )}
      </section>

      <p className="zv-vet-disclaimer" role="note">
        {CLINICAL_STANDARDS_DVM_REVIEW_NOTICE}
      </p>
    </div>
  );
};


