export type AdminTeamRole =
  | 'super_admin'
  | 'approvals'
  | 'market'
  | 'participants'
  | 'support'
  | 'legal';

export type AdminPermissionKey =
  | 'approvals'
  | 'participants'
  | 'metrics'
  | 'legal'
  | 'market'
  | 'team';

export type AdminPermissions = Record<AdminPermissionKey, boolean>;

export type AdminMemberStatus = 'pendiente' | 'activo' | 'suspendido';

export interface AdminTeamMemberRecord {
  /** Normalized email (lowercase) used as document ID in `adminInvites`. */
  id: string;
  email: string;
  displayName: string;
  role: AdminTeamRole;
  permissions: AdminPermissions;
  status: AdminMemberStatus;
  notes: string;
  /** Bound Firebase Auth UID once the invited member signs in. */
  boundUid: string;
  invitedByUid: string;
  invitedByEmail: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AdminRolePreset {
  role: AdminTeamRole;
  label: string;
  description: string;
  defaultPermissions: AdminPermissions;
}

export const ADMIN_PERMISSION_KEYS: readonly AdminPermissionKey[] = [
  'approvals',
  'participants',
  'metrics',
  'legal',
  'market',
  'team',
] as const;

export const ADMIN_PERMISSION_LABELS: Record<AdminPermissionKey, string> = {
  approvals: 'Aprobaciones (clínicas, tiendas y propietarios)',
  participants: 'Participantes y accesos',
  metrics: 'Métricas y reportes de feedback',
  legal: 'Textos legales y consentimientos',
  market: 'Zoovio Market',
  team: 'Equipo administrativo y roles',
};

export const FULL_ADMIN_PERMISSIONS: AdminPermissions = {
  approvals: true,
  participants: true,
  metrics: true,
  legal: true,
  market: true,
  team: true,
};

export const EMPTY_ADMIN_PERMISSIONS: AdminPermissions = {
  approvals: false,
  participants: false,
  metrics: false,
  legal: false,
  market: false,
  team: false,
};

export const ADMIN_ROLE_PRESETS: readonly AdminRolePreset[] = [
  {
    role: 'super_admin',
    label: 'Administrador principal',
    description: 'Acceso completo a todos los módulos administrativos, incluida la gestión del equipo.',
    defaultPermissions: { ...FULL_ADMIN_PERMISSIONS },
  },
  {
    role: 'approvals',
    label: 'Validador de clínicas y tiendas',
    description: 'Revisa y aprueba, observa o rechaza solicitudes de clínicas veterinarias y tiendas.',
    defaultPermissions: {
      approvals: true,
      participants: false,
      metrics: true,
      legal: false,
      market: false,
      team: false,
    },
  },
  {
    role: 'market',
    label: 'Gestor de Zoovio Market',
    description: 'Supervisa tiendas, catálogo, inventario, pedidos, promociones y auditoría comercial.',
    defaultPermissions: {
      approvals: true,
      participants: false,
      metrics: true,
      legal: false,
      market: true,
      team: false,
    },
  },
  {
    role: 'participants',
    label: 'Gestor de participantes',
    description: 'Administra invitaciones, estados de acceso y seguimiento de usuarios registrados.',
    defaultPermissions: {
      approvals: false,
      participants: true,
      metrics: true,
      legal: false,
      market: false,
      team: false,
    },
  },
  {
    role: 'support',
    label: 'Soporte y métricas',
    description: 'Consulta indicadores reales de uso y atiende reportes o incidencias del equipo.',
    defaultPermissions: {
      approvals: false,
      participants: false,
      metrics: true,
      legal: false,
      market: false,
      team: false,
    },
  },
  {
    role: 'legal',
    label: 'Responsable legal',
    description: 'Redacta, revisa, aprueba y publica políticas, términos y consentimientos vigentes.',
    defaultPermissions: {
      approvals: false,
      participants: false,
      metrics: false,
      legal: true,
      market: false,
      team: false,
    },
  },
] as const;

export const ADMIN_ROLE_LABELS: Record<AdminTeamRole, string> = Object.fromEntries(
  ADMIN_ROLE_PRESETS.map((preset) => [preset.role, preset.label])
) as Record<AdminTeamRole, string>;

export const ADMIN_MEMBER_STATUS_LABELS: Record<AdminMemberStatus, string> = {
  pendiente: 'Invitación pendiente',
  activo: 'Activo',
  suspendido: 'Suspendido',
};

export function normalizeAdminEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidAdminEmail(raw: string): boolean {
  const email = normalizeAdminEmail(raw);
  return email.length >= 5 && email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function getRoleDefaultPermissions(role: AdminTeamRole): AdminPermissions {
  const found = ADMIN_ROLE_PRESETS.find((preset) => preset.role === role);
  return found ? { ...found.defaultPermissions } : { ...EMPTY_ADMIN_PERMISSIONS };
}

export function sanitizeAdminPermissions(
  role: AdminTeamRole,
  raw?: Partial<AdminPermissions> | null
): AdminPermissions {
  if (role === 'super_admin') {
    return { ...FULL_ADMIN_PERMISSIONS };
  }
  const base = getRoleDefaultPermissions(role);
  if (!raw || typeof raw !== 'object') {
    return { ...base, team: false };
  }
  return {
    approvals: typeof raw.approvals === 'boolean' ? raw.approvals : base.approvals,
    participants: typeof raw.participants === 'boolean' ? raw.participants : base.participants,
    metrics: typeof raw.metrics === 'boolean' ? raw.metrics : base.metrics,
    legal: typeof raw.legal === 'boolean' ? raw.legal : base.legal,
    market: typeof raw.market === 'boolean' ? raw.market : base.market,
    // Non-super-admin roles never gain team management privilege.
    team: false,
  };
}

export function hasAnyNonTeamPermission(permissions: AdminPermissions): boolean {
  return (
    permissions.approvals ||
    permissions.participants ||
    permissions.metrics ||
    permissions.legal ||
    permissions.market
  );
}

export function isAdminTeamRole(value: unknown): value is AdminTeamRole {
  return (
    value === 'super_admin' ||
    value === 'approvals' ||
    value === 'market' ||
    value === 'participants' ||
    value === 'support' ||
    value === 'legal'
  );
}

export function isAdminMemberStatus(value: unknown): value is AdminMemberStatus {
  return value === 'pendiente' || value === 'activo' || value === 'suspendido';
}

export function resolveEffectiveAdminSession(params: {
  isBootstrapAdmin: boolean;
  adminDocData?: Record<string, unknown> | null;
}): { role: AdminTeamRole; permissions: AdminPermissions; isSuperAdmin: boolean } {
  if (params.isBootstrapAdmin) {
    return {
      role: 'super_admin',
      permissions: { ...FULL_ADMIN_PERMISSIONS },
      isSuperAdmin: true,
    };
  }
  const data = params.adminDocData || null;
  if (!data) {
    return {
      role: 'approvals',
      permissions: { ...EMPTY_ADMIN_PERMISSIONS },
      isSuperAdmin: false,
    };
  }
  // Legacy admin docs without an explicit role retain full platform access except team management
  // unless explicitly marked super_admin.
  const role: AdminTeamRole = isAdminTeamRole(data.role) ? data.role : 'approvals';
  const rawPerms =
    data.permissions && typeof data.permissions === 'object'
      ? (data.permissions as Partial<AdminPermissions>)
      : null;
  const permissions =
    role === 'super_admin'
      ? { ...FULL_ADMIN_PERMISSIONS }
      : rawPerms
      ? sanitizeAdminPermissions(role, rawPerms)
      : {
          approvals: true,
          participants: true,
          metrics: true,
          legal: true,
          market: true,
          team: false,
        };
  return {
    role,
    permissions,
    isSuperAdmin: role === 'super_admin' && permissions.team,
  };
}

export function hasAdminPermission(
  permissions: AdminPermissions | null | undefined,
  permission: AdminPermissionKey
): boolean {
  if (!permissions) return false;
  return permissions[permission] === true;
}

export function validateAdminTeamInviteInput(input: {
  email: string;
  displayName: string;
  role: AdminTeamRole;
  permissions: AdminPermissions;
  notes?: string;
  bootstrapEmail?: string;
}):
  | {
      ok: true;
      data: {
        email: string;
        displayName: string;
        role: AdminTeamRole;
        permissions: AdminPermissions;
        notes: string;
      };
    }
  | { ok: false; error: string } {
  const email = normalizeAdminEmail(input.email);
  if (!isValidAdminEmail(email)) {
    return { ok: false, error: 'Ingresa un correo electrónico válido.' };
  }
  if (input.bootstrapEmail && email === normalizeAdminEmail(input.bootstrapEmail)) {
    return {
      ok: false,
      error: 'El correo principal de administración ya cuenta con acceso total permanente.',
    };
  }
  const displayName = input.displayName.trim().slice(0, 80);
  if (displayName.length < 2) {
    return { ok: false, error: 'Ingresa el nombre completo del colaborador (mínimo 2 caracteres).' };
  }
  const role = isAdminTeamRole(input.role) ? input.role : 'approvals';
  const permissions = sanitizeAdminPermissions(role, input.permissions);
  if (role !== 'super_admin' && !hasAnyNonTeamPermission(permissions)) {
    return { ok: false, error: 'Selecciona al menos un permiso para este rol.' };
  }
  const notes = (input.notes || '').trim().slice(0, 300);
  return {
    ok: true,
    data: { email, displayName, role, permissions, notes },
  };
}

export const ADMIN_REASON_REQUIRED_STATUSES = [
  'observado',
  'rechazado',
  'suspendido',
  'pausado',
  'revocado',
] as const;

export function requiresAdminDecisionReason(nextStatus: string): boolean {
  return (ADMIN_REASON_REQUIRED_STATUSES as readonly string[]).includes(nextStatus);
}

export function validateAdminDecisionReason(
  nextStatus: string,
  rawReason: string
): { ok: true; reason: string } | { ok: false; error: string } {
  const reason = rawReason.trim().slice(0, 400);
  if (requiresAdminDecisionReason(nextStatus) && reason.length < 5) {
    return {
      ok: false,
      error: 'Escribe un motivo breve (mínimo 5 caracteres) antes de aplicar esta acción.',
    };
  }
  return { ok: true, reason };
}

export function canModifyAdminMember(params: {
  actorIsSuperAdmin: boolean;
  targetEmail: string;
  bootstrapEmail: string;
}): boolean {
  if (!params.actorIsSuperAdmin) return false;
  return normalizeAdminEmail(params.targetEmail) !== normalizeAdminEmail(params.bootstrapEmail);
}

export function formatBoundedAdminOwnerNote(
  existingNotes: string | undefined,
  actionLabel: string,
  reason: string,
  nowIso: string = new Date().toISOString()
): string {
  const dateTag = nowIso.slice(0, 10);
  const cleanReason = reason.trim().replace(/\s+/g, ' ');
  const entry = `[${dateTag} · ${actionLabel}] ${cleanReason}`;
  const prev = (existingNotes || '').trim();
  const combined = prev ? `${prev} | ${entry}` : entry;
  return combined.length <= 300 ? combined : combined.slice(combined.length - 300);
}

