import type {
  Clinic,
  ClinicMembership,
  HealthAccessCategory,
  HealthAccessGrant,
  PortalMode,
  VetApprovalStatus,
  VetRoleId,
  VetStaffStatus,
} from '../types/zoovioPet';

export type VetActionId =
  | 'manage_branches_staff'
  | 'configure_catalog'
  | 'manage_schedule'
  | 'perform_triage'
  | 'edit_consultation_draft'
  | 'finalize_consultation'
  | 'add_clinical_addendum'
  | 'prescribe_medication'
  | 'administer_kardex'
  | 'manage_hospitalization_discharge'
  | 'record_surgery'
  | 'edit_odontogram'
  | 'manage_lab_orders'
  | 'manage_imaging'
  | 'issue_consent'
  | 'issue_certificate'
  | 'export_reports'
  | 'view_audit'
  | 'access_patient_emr'
  | 'edit_vitals_clinical';

export interface VetRoleDefinition {
  id: VetRoleId;
  label: string;
  shortLabel: string;
  description: string;
  clinicalSigner: boolean;
  permissions: VetActionId[];
}

const ALL_CLINICAL_ACTIONS: VetActionId[] = [
  'manage_schedule',
  'perform_triage',
  'edit_consultation_draft',
  'finalize_consultation',
  'add_clinical_addendum',
  'prescribe_medication',
  'administer_kardex',
  'manage_hospitalization_discharge',
  'record_surgery',
  'edit_odontogram',
  'manage_lab_orders',
  'manage_imaging',
  'issue_consent',
  'issue_certificate',
  'access_patient_emr',
  'edit_vitals_clinical',
];

export const VET_ROLES: Record<VetRoleId, VetRoleDefinition> = {
  admin_establecimiento: {
    id: 'admin_establecimiento',
    label: 'Administrador de establecimiento',
    shortLabel: 'Admin clínica',
    description:
      'Gobierno completo de sedes, equipo, roles RBAC/ABAC, catálogo de servicios, reportes y auditoría.',
    clinicalSigner: true,
    permissions: [
      'manage_branches_staff',
      'configure_catalog',
      'export_reports',
      'view_audit',
      ...ALL_CLINICAL_ACTIONS,
    ],
  },
  director_medico: {
    id: 'director_medico',
    label: 'Director médico veterinario',
    shortLabel: 'Director médico',
    description:
      'Supervisión clínica integral, protocolos, altas hospitalarias, auditoría clínica y reportes.',
    clinicalSigner: true,
    permissions: [
      'configure_catalog',
      'export_reports',
      'view_audit',
      ...ALL_CLINICAL_ACTIONS,
    ],
  },
  medico_veterinario: {
    id: 'medico_veterinario',
    label: 'Médico veterinario tratante',
    shortLabel: 'Médico vet',
    description:
      'Consulta, historia clínica, signos vitales, diagnósticos, fórmulas médicas, cirugía, odontograma y certificados.',
    clinicalSigner: true,
    permissions: [...ALL_CLINICAL_ACTIONS],
  },
  especialista: {
    id: 'especialista',
    label: 'Especialista veterinario',
    shortLabel: 'Especialista',
    description:
      'Atención especializada, procedimientos quirúrgicos, imagenología, odontología y prescripción.',
    clinicalSigner: true,
    permissions: [...ALL_CLINICAL_ACTIONS],
  },
  auxiliar: {
    id: 'auxiliar',
    label: 'Auxiliar veterinario / Enfermería',
    shortLabel: 'Auxiliar',
    description:
      'Triaje inicial, toma de signos vitales, preparación prequirúrgica y registro de administración en Kardex.',
    clinicalSigner: false,
    permissions: [
      'perform_triage',
      'administer_kardex',
      'issue_consent',
      'access_patient_emr',
      'edit_vitals_clinical',
    ],
  },
  recepcion: {
    id: 'recepcion',
    label: 'Recepción y coordinación',
    shortLabel: 'Recepción',
    description:
      'Agenda, lista de espera, bloqueos de horario, fichas pre-consulta y consentimientos administrativos. Sin acceso a fórmulas ni HCE.',
    clinicalSigner: false,
    permissions: ['manage_schedule', 'issue_consent'],
  },
  auxiliar_administrativo: {
    id: 'auxiliar_administrativo',
    label: 'Auxiliar administrativo',
    shortLabel: 'Aux. administrativo',
    description: 'Apoyo administrativo: catálogo, agenda, lista de espera y registro de pacientes provisionales. Sin firma, prescripción ni edición clínica.',
    clinicalSigner: false,
    permissions: ['configure_catalog', 'manage_schedule'],
  },
  laboratorio: {
    id: 'laboratorio',
    label: 'Laboratorio e imagenología',
    shortLabel: 'Laboratorio',
    description:
      'Gestión de órdenes de laboratorio, carga de resultados, estudios diagnósticos e imágenes médicas.',
    clinicalSigner: false,
    permissions: ['manage_lab_orders', 'manage_imaging', 'access_patient_emr'],
  },
  consulta_profesional: {
    id: 'consulta_profesional',
    label: 'Consulta profesional (solo lectura)',
    shortLabel: 'Solo lectura',
    description:
      'Visualización controlada de historia clínica autorizada sin capacidad de prescribir ni modificar registros.',
    clinicalSigner: false,
    permissions: ['access_patient_emr'],
  },
};

export const VET_ROLE_LIST: VetRoleDefinition[] = Object.values(VET_ROLES);

export function roleHasVetPermission(role: VetRoleId, action: VetActionId): boolean {
  const def = VET_ROLES[role];
  if (!def) return false;
  return def.permissions.includes(action);
}

export interface VetAccessEvaluationInput {
  signedIn: boolean;
  verifiedAccount: boolean;
  portalMode: PortalMode;
  approvalStatus: VetApprovalStatus;
  role: VetRoleId;
  staffStatus?: VetStaffStatus;
  activeBranchId?: string;
  allowedBranchIds?: string[];
  clinicActive?: boolean;
  action: VetActionId;
  // ABAC patient & grant checks
  isOwnedPet?: boolean;
  isProvisionalPatient?: boolean;
  requiresPatientGrant?: boolean;
  requiresClinicalWrite?: boolean;
  grant?: HealthAccessGrant | null;
  requiredCategory?: HealthAccessCategory;
  nowMs?: number;
}

export type VetAccessDenyCode =
  | 'allowed'
  | 'not_signed_in'
  | 'unverified_account'
  | 'wrong_portal'
  | 'clinic_not_approved'
  | 'clinic_inactive'
  | 'staff_revoked_or_suspended'
  | 'branch_unauthorized'
  | 'role_denied'
  | 'missing_patient_grant'
  | 'expired_or_revoked_grant'
  | 'grant_readonly'
  | 'category_not_shared';

export interface VetAccessEvaluationResult {
  allowed: boolean;
  code: VetAccessDenyCode;
  title: string;
  message: string;
}

export function isGrantCurrentlyActive(
  grant: HealthAccessGrant | null | undefined,
  nowMs = Date.now()
): boolean {
  if (!grant) return false;
  if (grant.status !== 'active') return false;
  if (!grant.expiresAtIso) return false;
  const expiresMs = Date.parse(grant.expiresAtIso);
  if (!Number.isFinite(expiresMs)) return false;
  return expiresMs > nowMs;
}

export function evaluateVetAccess(input: VetAccessEvaluationInput): VetAccessEvaluationResult {
  if (!input.signedIn) {
    return {
      allowed: false,
      code: 'not_signed_in',
      title: 'Sesión requerida',
      message: 'Inicia sesión con una cuenta veterinaria verificada para operar en Zoovio Vet.',
    };
  }
  if (!input.verifiedAccount) {
    return {
      allowed: false,
      code: 'unverified_account',
      title: 'Cuenta sin verificar',
      message: 'Debes verificar tu correo o teléfono antes de acceder a módulos clínicos.',
    };
  }
  if (input.portalMode !== 'vet') {
    return {
      allowed: false,
      code: 'wrong_portal',
      title: 'Acción exclusiva de Zoovio Vet',
      message: 'Cambia al portal veterinario autorizado para ejecutar acciones profesionales.',
    };
  }
  if (input.approvalStatus !== 'aprobado') {
    return {
      allowed: false,
      code: 'clinic_not_approved',
      title: 'Establecimiento pendiente de aprobación',
      message:
        'La clínica requiere estado aprobado en Zoovio Admin para acceder a expedientes y funciones clínicas.',
    };
  }
  if (input.clinicActive === false) {
    return {
      allowed: false,
      code: 'clinic_inactive',
      title: 'Clínica inactiva o suspendida',
      message:
        'La sede o establecimiento veterinario se encuentra deshabilitado temporalmente para operaciones clínicas.',
    };
  }
  if (input.staffStatus && input.staffStatus !== 'activo') {
    return {
      allowed: false,
      code: 'staff_revoked_or_suspended',
      title: 'Credencial de colaborador inactiva',
      message: `El acceso del miembro del equipo está en estado "${input.staffStatus}".`,
    };
  }
  if (
    input.activeBranchId &&
    input.allowedBranchIds &&
    input.allowedBranchIds.length > 0 &&
    input.role !== 'admin_establecimiento' &&
    input.role !== 'director_medico' &&
    !input.allowedBranchIds.includes(input.activeBranchId)
  ) {
    return {
      allowed: false,
      code: 'branch_unauthorized',
      title: 'Sede no asignada',
      message: 'Tu perfil profesional no está habilitado para operar en la sede seleccionada.',
    };
  }
  if (!roleHasVetPermission(input.role, input.action)) {
    return {
      allowed: false,
      code: 'role_denied',
      title: `Acción restringida para rol ${VET_ROLES[input.role]?.label || input.role}`,
      message: 'Tu rol actual no tiene permisos RBAC para ejecutar esta operación clínica o administrativa.',
    };
  }

  if (input.requiresPatientGrant && !input.isOwnedPet && !input.isProvisionalPatient) {
    if (!input.grant) {
      return {
        allowed: false,
        code: 'missing_patient_grant',
        title: 'Autorización del propietario requerida',
        message: 'El paciente externo requiere una autorización activa de Zoovio Health otorgada por su tutor.',
      };
    }
    if (!isGrantCurrentlyActive(input.grant, input.nowMs)) {
      return {
        allowed: false,
        code: 'expired_or_revoked_grant',
        title: 'Autorización vencida o revocada',
        message: 'La autorización de Zoovio Health para este paciente fue revocada o expiró.',
      };
    }
    if (input.requiresClinicalWrite && input.grant.scope !== 'clinical_write') {
      return {
        allowed: false,
        code: 'grant_readonly',
        title: 'Autorización de solo lectura',
        message: 'El propietario compartió este expediente solo para lectura; solicita permiso de escritura clínica.',
      };
    }
    if (
      input.requiredCategory &&
      Array.isArray(input.grant.allowedCategories) &&
      input.grant.allowedCategories.length > 0 &&
      !input.grant.allowedCategories.includes(input.requiredCategory)
    ) {
      return {
        allowed: false,
        code: 'category_not_shared',
        title: 'Categoría sanitaria no autorizada',
        message: `El propietario excluyó la categoría "${input.requiredCategory}" del alcance compartido.`,
      };
    }
  }

  return {
    allowed: true,
    code: 'allowed',
    title: 'Acceso autorizado',
    message: 'Cumple validación RBAC y ABAC de Zoovio Vet.',
  };
}

export interface InstitutionalMembershipResolution {
  isClinicOwner: boolean;
  clinicId: string;
  clinicOwnerId: string;
  membership: ClinicMembership | null;
  authoritativeRole: VetRoleId;
  staffStatus: VetStaffStatus;
  allowedBranchIds: string[];
  canOperateInClinic: boolean;
}

export function resolveInstitutionalMembership(input: {
  callerUid: string;
  activeClinic: Pick<Clinic, 'id' | 'ownerId' | 'isActive'> | null | undefined;
  memberships: ClinicMembership[];
  fallbackOwnerName?: string;
}): InstitutionalMembershipResolution {
  const clinicId = input.activeClinic?.id || '';
  const clinicOwnerId = input.activeClinic?.ownerId || '';
  const isClinicOwner = Boolean(input.callerUid && clinicOwnerId && input.callerUid === clinicOwnerId);

  const matchingMembership =
    input.memberships.find(
      (m) =>
        m.memberUid === input.callerUid &&
        (!clinicId || m.clinicId === clinicId) &&
        (!clinicOwnerId || m.clinicOwnerId === clinicOwnerId)
    ) || null;

  if (isClinicOwner) {
    const clinicActive = input.activeClinic?.isActive !== false;
    return {
      isClinicOwner: true,
      clinicId,
      clinicOwnerId,
      membership: matchingMembership,
      authoritativeRole:
        matchingMembership && matchingMembership.status === 'activo'
          ? matchingMembership.role
          : 'admin_establecimiento',
      staffStatus: matchingMembership?.status || 'activo',
      allowedBranchIds: matchingMembership?.branchIds || [],
      canOperateInClinic: clinicActive && (!matchingMembership || matchingMembership.status === 'activo'),
    };
  }

  if (matchingMembership) {
    const clinicActive = input.activeClinic ? input.activeClinic.isActive !== false : true;
    return {
      isClinicOwner: false,
      clinicId: matchingMembership.clinicId,
      clinicOwnerId: matchingMembership.clinicOwnerId,
      membership: matchingMembership,
      authoritativeRole: matchingMembership.role,
      staffStatus: matchingMembership.status,
      allowedBranchIds: matchingMembership.branchIds || [],
      canOperateInClinic: clinicActive && matchingMembership.status === 'activo',
    };
  }

  return {
    isClinicOwner: false,
    clinicId,
    clinicOwnerId,
    membership: null,
    authoritativeRole: 'consulta_profesional',
    staffStatus: 'revocado',
    allowedBranchIds: [],
    canOperateInClinic: false,
  };
}

