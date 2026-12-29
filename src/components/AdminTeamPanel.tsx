import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCog,
  UserPlus,
} from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAIL, db } from '../lib/firebase';
import {
  ADMIN_MEMBER_STATUS_LABELS,
  ADMIN_PERMISSION_KEYS,
  ADMIN_PERMISSION_LABELS,
  ADMIN_ROLE_LABELS,
  ADMIN_ROLE_PRESETS,
  canModifyAdminMember,
  getRoleDefaultPermissions,
  isAdminMemberStatus,
  isAdminTeamRole,
  sanitizeAdminPermissions,
  validateAdminTeamInviteInput,
  type AdminMemberStatus,
  type AdminPermissionKey,
  type AdminPermissions,
  type AdminTeamMemberRecord,
  type AdminTeamRole,
} from '../lib/adminTeam';

interface AdminTeamPanelProps {
  adminUid: string;
  adminEmail: string;
}

interface MemberDraft {
  role: AdminTeamRole;
  permissions: AdminPermissions;
  notes: string;
}

function mapMember(id: string, data: Record<string, unknown>): AdminTeamMemberRecord {
  const role: AdminTeamRole = isAdminTeamRole(data.role) ? data.role : 'approvals';
  const status: AdminMemberStatus = isAdminMemberStatus(data.status) ? data.status : 'pendiente';
  const rawPerms =
    data.permissions && typeof data.permissions === 'object'
      ? (data.permissions as Partial<AdminPermissions>)
      : null;
  return {
    id,
    email: typeof data.email === 'string' ? data.email : id,
    displayName: typeof data.displayName === 'string' ? data.displayName : id,
    role,
    permissions: sanitizeAdminPermissions(role, rawPerms),
    status,
    notes: typeof data.notes === 'string' ? data.notes : '',
    boundUid: typeof data.boundUid === 'string' ? data.boundUid : '',
    invitedByUid: typeof data.invitedByUid === 'string' ? data.invitedByUid : '',
    invitedByEmail: typeof data.invitedByEmail === 'string' ? data.invitedByEmail : '',
    createdAtIso: typeof data.createdAtIso === 'string' ? data.createdAtIso : '',
    updatedAtIso: typeof data.updatedAtIso === 'string' ? data.updatedAtIso : '',
  };
}

export const AdminTeamPanel: React.FC<AdminTeamPanelProps> = ({ adminUid, adminEmail }) => {
  const [members, setMembers] = useState<AdminTeamMemberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busyId, setBusyId] = useState('');

  // Invite form state
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminTeamRole>('approvals');
  const [permissions, setPermissions] = useState<AdminPermissions>(() =>
    getRoleDefaultPermissions('approvals')
  );
  const [notes, setNotes] = useState('');

  // Per-member edit drafts & inline confirmation
  const [drafts, setDrafts] = useState<Record<string, MemberDraft>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<{
    memberId: string;
    action: 'suspend' | 'remove';
  } | null>(null);

  const loadMembers = async () => {
    setLoading(true);
    setError('');
    try {
      const snap = await getDocs(query(collection(db, 'adminInvites'), limit(200)));
      const list = snap.docs
        .map((d) => mapMember(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => (b.updatedAtIso || b.createdAtIso).localeCompare(a.updatedAtIso || a.createdAtIso));
      setMembers(list);
    } catch {
      setError('No se pudo actualizar la lista del equipo administrativo.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    const q = query(collection(db, 'adminInvites'), limit(200));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapMember(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => (b.updatedAtIso || b.createdAtIso).localeCompare(a.updatedAtIso || a.createdAtIso));
        setMembers(list);
        setError('');
        setLoading(false);
      },
      () => {
        setError('No se pudo cargar el equipo administrativo. Verifica tus permisos de administrador principal.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, []);

  const activeRolePreset = useMemo(
    () => ADMIN_ROLE_PRESETS.find((preset) => preset.role === role),
    [role]
  );

  const handleRoleChange = (nextRole: AdminTeamRole) => {
    setRole(nextRole);
    setPermissions(getRoleDefaultPermissions(nextRole));
  };

  const handleTogglePermission = (key: AdminPermissionKey) => {
    if (role === 'super_admin' || key === 'team') return;
    setPermissions((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback('');
    setError('');
    const validated = validateAdminTeamInviteInput({
      email,
      displayName,
      role,
      permissions,
      notes,
      bootstrapEmail: BOOTSTRAP_ADMIN_EMAIL,
    });
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    if (members.some((m) => m.email === validated.data.email)) {
      setError('Ya existe un integrante registrado con ese correo. Puedes editar sus permisos abajo.');
      return;
    }
    setBusyId('new_member');
    try {
      const nowIso = new Date().toISOString();
      const record: Omit<AdminTeamMemberRecord, 'id'> = {
        email: validated.data.email,
        displayName: validated.data.displayName,
        role: validated.data.role,
        permissions: validated.data.permissions,
        status: 'pendiente',
        notes: validated.data.notes,
        boundUid: '',
        invitedByUid: adminUid,
        invitedByEmail: adminEmail,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      await setDoc(doc(db, 'adminInvites', validated.data.email), record);
      setDisplayName('');
      setEmail('');
      setNotes('');
      setRole('approvals');
      setPermissions(getRoleDefaultPermissions('approvals'));
      setFeedback(
        `Invitación creada para ${validated.data.displayName} (${validated.data.email}) con rol «${ADMIN_ROLE_LABELS[validated.data.role]}». Cuando inicie sesión con su correo verificado, recibirá automáticamente los permisos asignados.`
      );
    } catch {
      setError('No se pudo guardar la invitación del administrador. Revisa tu conexión y permisos.');
    } finally {
      setBusyId('');
    }
  };

  const startEditing = (member: AdminTeamMemberRecord) => {
    setEditingId(member.id);
    setDrafts((prev) => ({
      ...prev,
      [member.id]: {
        role: member.role,
        permissions: { ...member.permissions },
        notes: member.notes,
      },
    }));
  };

  const updateDraftRole = (memberId: string, nextRole: AdminTeamRole) => {
    setDrafts((prev) => ({
      ...prev,
      [memberId]: {
        ...(prev[memberId] || { notes: '' }),
        role: nextRole,
        permissions: getRoleDefaultPermissions(nextRole),
      },
    }));
  };

  const toggleDraftPermission = (memberId: string, key: AdminPermissionKey) => {
    setDrafts((prev) => {
      const current = prev[memberId];
      if (!current || current.role === 'super_admin' || key === 'team') return prev;
      return {
        ...prev,
        [memberId]: {
          ...current,
          permissions: {
            ...current.permissions,
            [key]: !current.permissions[key],
          },
        },
      };
    });
  };

  const handleSaveMemberEdit = async (member: AdminTeamMemberRecord) => {
    const draft = drafts[member.id];
    if (!draft) return;
    setFeedback('');
    setError('');
    const validated = validateAdminTeamInviteInput({
      email: member.email,
      displayName: member.displayName,
      role: draft.role,
      permissions: draft.permissions,
      notes: draft.notes,
      bootstrapEmail: BOOTSTRAP_ADMIN_EMAIL,
    });
    if (!validated.ok) {
      setError(validated.error);
      return;
    }
    setBusyId(member.id);
    try {
      const nowIso = new Date().toISOString();
      const batch = writeBatch(db);
      batch.update(doc(db, 'adminInvites', member.id), {
        role: validated.data.role,
        permissions: validated.data.permissions,
        notes: validated.data.notes,
        updatedAtIso: nowIso,
      });
      if (member.boundUid && member.status === 'activo') {
        batch.set(doc(db, 'admins', member.boundUid), {
          email: member.email,
          displayName: member.displayName,
          role: validated.data.role,
          permissions: validated.data.permissions,
          status: 'activo',
          updatedAtIso: nowIso,
        });
      }
      await batch.commit();
      setEditingId(null);
      setFeedback(`Permisos actualizados para ${member.displayName}.`);
    } catch {
      setError('No se pudieron actualizar los permisos del integrante.');
    } finally {
      setBusyId('');
    }
  };

  const handleToggleStatus = async (member: AdminTeamMemberRecord, nextStatus: 'activo' | 'suspendido') => {
    setFeedback('');
    setError('');
    if (
      !canModifyAdminMember({
        actorIsSuperAdmin: true,
        targetEmail: member.email,
        bootstrapEmail: BOOTSTRAP_ADMIN_EMAIL,
      })
    ) {
      setError('No es posible modificar la cuenta principal de administración.');
      return;
    }
    setBusyId(member.id);
    try {
      const nowIso = new Date().toISOString();
      const effectiveStatus: AdminMemberStatus =
        nextStatus === 'suspendido' ? 'suspendido' : member.boundUid ? 'activo' : 'pendiente';
      const batch = writeBatch(db);
      batch.update(doc(db, 'adminInvites', member.id), {
        status: effectiveStatus,
        updatedAtIso: nowIso,
      });
      if (member.boundUid) {
        if (nextStatus === 'suspendido') {
          batch.delete(doc(db, 'admins', member.boundUid));
        } else {
          batch.set(doc(db, 'admins', member.boundUid), {
            email: member.email,
            displayName: member.displayName,
            role: member.role,
            permissions: member.permissions,
            status: 'activo',
            updatedAtIso: nowIso,
          });
        }
      }
      await batch.commit();
      setPendingConfirm(null);
      setFeedback(
        nextStatus === 'suspendido'
          ? `Acceso administrativo suspendido para ${member.displayName}.`
          : `Acceso administrativo reactivado para ${member.displayName}.`
      );
    } catch {
      setError('No se pudo actualizar el estado del integrante.');
    } finally {
      setBusyId('');
    }
  };

  const handleRemoveMember = async (member: AdminTeamMemberRecord) => {
    setFeedback('');
    setError('');
    if (
      !canModifyAdminMember({
        actorIsSuperAdmin: true,
        targetEmail: member.email,
        bootstrapEmail: BOOTSTRAP_ADMIN_EMAIL,
      })
    ) {
      setError('No es posible eliminar la cuenta principal de administración.');
      return;
    }
    setBusyId(member.id);
    try {
      const batch = writeBatch(db);
      batch.delete(doc(db, 'adminInvites', member.id));
      if (member.boundUid) {
        batch.delete(doc(db, 'admins', member.boundUid));
      }
      await batch.commit();
      setPendingConfirm(null);
      setFeedback(`Se eliminó el acceso administrativo de ${member.displayName}.`);
    } catch {
      setError('No se pudo eliminar al integrante del equipo.');
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="zoovio-admin-approvals-stack">
      <section className="card" aria-labelledby="adminTeamCreateTitle">
        <div className="bar">
          <div>
            <h2 id="adminTeamCreateTitle">
              <UserCog size={18} aria-hidden="true" /> Equipo administrativo y permisos por rol
            </h2>
            <p className="muted completeness-meta">
              Agrega integrantes de tu equipo de trabajo y asigna exactamente qué módulos puede gestionar cada uno.
              Solo el administrador principal puede crear, editar o revocar accesos.
            </p>
          </div>
          <span className="pilot-count-tag tabular-nums">
            <ShieldCheck size={14} aria-hidden="true" />
            {members.length + 1} integrantes
          </span>
        </div>

        {feedback ? (
          <p className="quick-summary-status" role="status">
            {feedback}
          </p>
        ) : null}
        {error ? (
          <p className="quick-summary-status" role="alert">
            {error}
          </p>
        ) : null}

        <form className="zoovio-admin-team-form" onSubmit={(e) => void handleInviteSubmit(e)}>
          <div className="zoovio-admin-team-grid">
            <label className="pp-label">
              Nombre completo *
              <input
                type="text"
                className="pp-input"
                maxLength={80}
                required
                placeholder="Ej. Laura Gómez"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
              />
            </label>

            <label className="pp-label">
              Correo electrónico verificado *
              <input
                type="email"
                className="pp-input"
                maxLength={160}
                required
                placeholder="empleado@tuempresa.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>

            <label className="pp-label">
              Rol asignado
              <select
                className="pp-select"
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as AdminTeamRole)}
              >
                {ADMIN_ROLE_PRESETS.map((preset) => (
                  <option key={preset.role} value={preset.role}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="pp-label">
              Notas o área (opcional)
              <input
                type="text"
                className="pp-input"
                maxLength={300}
                placeholder="Ej. Turno mañana · Validación comercial"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>
          </div>

          {activeRolePreset ? (
            <p className="muted zoovio-admin-role-hint">{activeRolePreset.description}</p>
          ) : null}

          <fieldset className="zoovio-admin-perms-fieldset">
            <legend className="zoovio-admin-perms-legend">Permisos habilitados para este integrante</legend>
            <div className="zoovio-admin-perms-grid">
              {ADMIN_PERMISSION_KEYS.map((key) => {
                const disabled = role === 'super_admin' || key === 'team';
                return (
                  <label key={key} className={`zoovio-admin-perm-check ${disabled ? 'is-locked' : ''}`}>
                    <input
                      type="checkbox"
                      checked={permissions[key]}
                      disabled={disabled}
                      onChange={() => handleTogglePermission(key)}
                    />
                    <span>{ADMIN_PERMISSION_LABELS[key]}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <div className="pilot-admin-form-submit">
            <button
              type="submit"
              className="pp-btn"
              disabled={busyId === 'new_member'}
            >
              <UserPlus size={15} aria-hidden="true" />
              <span>{busyId === 'new_member' ? 'Guardando…' : 'Agregar administrador'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="card" aria-labelledby="adminTeamListTitle">
        <div className="bar">
          <div>
            <h2 id="adminTeamListTitle">Integrantes con acceso administrativo</h2>
            <p className="muted completeness-meta">
              El acceso de cada colaborador se activa automáticamente al iniciar sesión con su correo verificado.
            </p>
          </div>
          <button
            type="button"
            className="pp-btn alt"
            disabled={loading}
            onClick={() => void loadMembers()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>Actualizar</span>
          </button>
        </div>

        <div className="admin-vet-list">
          <article className="row admin-vet-row">
            <div className="admin-vet-info">
              <strong>
                Administrador principal · <bdi>{BOOTSTRAP_ADMIN_EMAIL}</bdi>
              </strong>
              <small>
                Estado: <strong>Activo permanente</strong> · Rol: <strong>Administrador principal</strong>
              </small>
              <small className="muted">Acceso total a aprobaciones, participantes, métricas, textos legales, Market y equipo.</small>
            </div>
          </article>

          {loading ? (
            <p className="muted">Cargando integrantes del equipo…</p>
          ) : members.length === 0 ? (
            <p className="muted">Aún no has agregado otros administradores o colaboradores.</p>
          ) : (
            members.map((member) => {
              const isEditing = editingId === member.id;
              const draft = drafts[member.id];
              const enabledLabels = ADMIN_PERMISSION_KEYS.filter((k) => member.permissions[k]).map(
                (k) => ADMIN_PERMISSION_LABELS[k]
              );
              return (
                <article key={member.id} className="row admin-vet-row">
                  <div className="admin-vet-info">
                    <strong>
                      {member.displayName} · <bdi>{member.email}</bdi>
                    </strong>
                    <small>
                      Estado: <strong>{ADMIN_MEMBER_STATUS_LABELS[member.status]}</strong> · Rol:{' '}
                      <strong>{ADMIN_ROLE_LABELS[member.role]}</strong>
                      {member.boundUid ? ' · Cuenta vinculada' : ' · Esperando primer inicio de sesión'}
                    </small>
                    {member.notes ? <small>Área / nota: {member.notes}</small> : null}
                    {!isEditing ? (
                      <div className="zoovio-admin-perm-tags" aria-label={`Permisos de ${member.displayName}`}>
                        {enabledLabels.map((label) => (
                          <span key={label} className="zoovio-admin-perm-tag">
                            {label}
                          </span>
                        ))}
                      </div>
                    ) : draft ? (
                      <div className="zoovio-admin-team-edit">
                        <div className="zoovio-admin-team-grid">
                          <label className="pp-label">
                            Rol
                            <select
                              className="pp-select"
                              value={draft.role}
                              onChange={(e) => updateDraftRole(member.id, e.target.value as AdminTeamRole)}
                            >
                              {ADMIN_ROLE_PRESETS.map((preset) => (
                                <option key={preset.role} value={preset.role}>
                                  {preset.label}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="pp-label">
                            Notas
                            <input
                              type="text"
                              className="pp-input"
                              maxLength={300}
                              value={draft.notes}
                              onChange={(e) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [member.id]: { ...draft, notes: e.target.value },
                                }))
                              }
                            />
                          </label>
                        </div>
                        <div className="zoovio-admin-perms-grid">
                          {ADMIN_PERMISSION_KEYS.map((key) => {
                            const disabled = draft.role === 'super_admin' || key === 'team';
                            return (
                              <label key={key} className={`zoovio-admin-perm-check ${disabled ? 'is-locked' : ''}`}>
                                <input
                                  type="checkbox"
                                  checked={draft.permissions[key]}
                                  disabled={disabled}
                                  onChange={() => toggleDraftPermission(member.id, key)}
                                />
                                <span>{ADMIN_PERMISSION_LABELS[key]}</span>
                              </label>
                            );
                          })}
                        </div>
                        <div className="controls">
                          <button
                            type="button"
                            className="pp-btn"
                            disabled={busyId === member.id}
                            onClick={() => void handleSaveMemberEdit(member)}
                          >
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>Guardar permisos</span>
                          </button>
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => setEditingId(null)}
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {!isEditing ? (
                      pendingConfirm?.memberId === member.id ? (
                        <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar acción sobre integrante del equipo">
                          <p>
                            {pendingConfirm.action === 'remove'
                              ? `¿Confirmas eliminar el acceso administrativo de ${member.displayName} (${member.email})?`
                              : `¿Confirmas suspender temporalmente el acceso administrativo de ${member.displayName}?`}
                          </p>
                          <div className="controls">
                            <button
                              type="button"
                              className="pp-btn is-danger"
                              disabled={busyId === member.id}
                              onClick={() =>
                                pendingConfirm.action === 'remove'
                                  ? void handleRemoveMember(member)
                                  : void handleToggleStatus(member, 'suspendido')
                              }
                            >
                              {pendingConfirm.action === 'remove' ? <Trash2 size={14} aria-hidden="true" /> : <PauseCircle size={14} aria-hidden="true" />}
                              <span>
                                {pendingConfirm.action === 'remove'
                                  ? 'Confirmar eliminación'
                                  : 'Confirmar suspensión'}
                              </span>
                            </button>
                            <button
                              type="button"
                              className="pp-btn alt"
                              onClick={() => setPendingConfirm(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="controls">
                          <button
                            type="button"
                            className="pp-btn alt"
                            disabled={busyId === member.id}
                            onClick={() => startEditing(member)}
                          >
                            <UserCog size={14} aria-hidden="true" />
                            <span>Editar rol y permisos</span>
                          </button>
                          {member.status === 'suspendido' ? (
                            <button
                              type="button"
                              className="pp-btn alt"
                              disabled={busyId === member.id}
                              onClick={() => void handleToggleStatus(member, 'activo')}
                            >
                              <PlayCircle size={14} aria-hidden="true" />
                              <span>Reactivar</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="pp-btn alt"
                              disabled={busyId === member.id}
                              onClick={() => setPendingConfirm({ memberId: member.id, action: 'suspend' })}
                            >
                              <PauseCircle size={14} aria-hidden="true" />
                              <span>Suspender</span>
                            </button>
                          )}
                          <button
                            type="button"
                            className="pp-btn alt is-danger"
                            disabled={busyId === member.id}
                            onClick={() => setPendingConfirm({ memberId: member.id, action: 'remove' })}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                            <span>Eliminar acceso</span>
                          </button>
                        </div>
                      )
                    ) : null}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
