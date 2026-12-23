import type {
  Clinic,
  ClinicMembership,
  VetApprovalStatus,
  VetRoleId,
  VetStaffStatus,
} from '../types/zoovioPet';
import {
  evaluateVetAccess,
  resolveInstitutionalMembership,
  type VetActionId,
  type VetAccessEvaluationResult,
} from './zoovioVetPermissions';

export type VetServerEndpointId = 'storage_policy' | 'patient_lookup' | 'export_reports';

export type FirestorePlainMap = Record<string, unknown>;

export interface FirestoreRestDeps {
  fetchDocument: (docPath: string) => Promise<FirestorePlainMap | null>;
  queryClinicsByOwner: (
    ownerUid: string
  ) => Promise<Array<{ id: string; data: FirestorePlainMap }>>;
}

export interface VerifyVetEndpointAccessInput {
  callerUid: string;
  bearerToken?: string;
  endpoint: VetServerEndpointId;
  requestedClinicId?: string;
  requestedBranchId?: string;
  projectId: string;
  databaseId: string;
  emulatorHost?: string;
  deps?: Partial<FirestoreRestDeps>;
}

export interface VetEndpointAuthSuccess {
  ok: true;
  context: {
    uid: string;
    clinicId: string;
    clinicOwnerId: string;
    clinicName: string;
    role: VetRoleId;
    staffStatus: VetStaffStatus;
    allowedBranchIds: string[];
    isClinicOwner: boolean;
    clinicActive: boolean;
    approvalStatus: VetApprovalStatus;
  };
}

export interface VetEndpointAuthFailure {
  ok: false;
  status: 400 | 403 | 502;
  code: string;
  error: string;
}

export type VetEndpointAuthResult = VetEndpointAuthSuccess | VetEndpointAuthFailure;

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidFirestoreDocId(value: string | undefined | null): value is string {
  return typeof value === 'string' && VALID_DOC_ID_RE.test(value);
}

export function isValidVetLookupIdentifier(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 4 || trimmed.length > 48) return false;
  if (/[*?$\\/<>{}[\]]/.test(trimmed)) return false;
  return /^[a-zA-Z0-9._:-]+$/.test(trimmed);
}

type FirestoreTypedValue = {
  stringValue?: string;
  booleanValue?: boolean;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreTypedValue[] };
  mapValue?: { fields?: Record<string, FirestoreTypedValue> };
};

export function decodeFirestoreValue(val: FirestoreTypedValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if (typeof val.stringValue === 'string') return val.stringValue;
  if (typeof val.booleanValue === 'boolean') return val.booleanValue;
  if (typeof val.integerValue === 'string') {
    const num = Number(val.integerValue);
    return Number.isSafeInteger(num) ? num : val.integerValue;
  }
  if (typeof val.doubleValue === 'number') return val.doubleValue;
  if (typeof val.timestampValue === 'string') return val.timestampValue;
  if ('nullValue' in val) return null;
  if (val.arrayValue) {
    return Array.isArray(val.arrayValue.values)
      ? val.arrayValue.values.map((item) => decodeFirestoreValue(item))
      : [];
  }
  if (val.mapValue) {
    return decodeFirestoreFields(val.mapValue.fields || {});
  }
  return undefined;
}

export function decodeFirestoreFields(
  fields: Record<string, FirestoreTypedValue> | undefined
): FirestorePlainMap {
  const out: FirestorePlainMap = {};
  if (!fields) return out;
  for (const [key, value] of Object.entries(fields)) {
    out[key] = decodeFirestoreValue(value);
  }
  return out;
}

export function createFirestoreRestDeps(params: {
  projectId: string;
  databaseId: string;
  bearerToken?: string;
  emulatorHost?: string;
  fetchImpl?: typeof fetch;
}): FirestoreRestDeps {
  const fetchFn = params.fetchImpl || fetch;
  const baseHost = params.emulatorHost
    ? `http://${params.emulatorHost.replace(/^https?:\/\//, '')}/v1`
    : 'https://firestore.googleapis.com/v1';
  const dbRoot = `projects/${encodeURIComponent(params.projectId)}/databases/${encodeURIComponent(
    params.databaseId || '(default)'
  )}/documents`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (params.bearerToken) {
    headers.Authorization = params.bearerToken.startsWith('Bearer ')
      ? params.bearerToken
      : `Bearer ${params.bearerToken}`;
  }

  return {
    async fetchDocument(docPath: string): Promise<FirestorePlainMap | null> {
      const cleanPath = docPath.replace(/^\/+/, '');
      const url = `${baseHost}/${dbRoot}/${cleanPath}`;
      const resp = await fetchFn(url, { method: 'GET', headers });
      if (resp.status === 404 || resp.status === 403) {
        return null;
      }
      if (!resp.ok) {
        throw new Error(`FIRESTORE_REST_ERROR_${resp.status}`);
      }
      const json = (await resp.json()) as { fields?: Record<string, FirestoreTypedValue> };
      return json?.fields ? decodeFirestoreFields(json.fields) : null;
    },

    async queryClinicsByOwner(
      ownerUid: string
    ): Promise<Array<{ id: string; data: FirestorePlainMap }>> {
      const url = `${baseHost}/${dbRoot}:runQuery`;
      const resp = await fetchFn(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'clinics' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'ownerId' },
                op: 'EQUAL',
                value: { stringValue: ownerUid },
              },
            },
            limit: 5,
          },
        }),
      });
      if (resp.status === 403 || resp.status === 404) {
        return [];
      }
      if (!resp.ok) {
        throw new Error(`FIRESTORE_QUERY_ERROR_${resp.status}`);
      }
      const rows = (await resp.json()) as Array<{
        document?: { name?: string; fields?: Record<string, FirestoreTypedValue> };
      }>;
      const results: Array<{ id: string; data: FirestorePlainMap }> = [];
      for (const row of rows || []) {
        const name = row?.document?.name || '';
        const fields = row?.document?.fields;
        if (name && fields) {
          const segments = name.split('/');
          const id = segments[segments.length - 1] || '';
          if (id) {
            results.push({ id, data: decodeFirestoreFields(fields) });
          }
        }
      }
      return results;
    },
  };
}

const VALID_VET_ROLES = new Set<VetRoleId>([
  'admin_establecimiento',
  'director_medico',
  'medico_veterinario',
  'especialista',
  'auxiliar',
  'recepcion',
  'auxiliar_administrativo',
  'laboratorio',
  'consulta_profesional',
]);

function mapEndpointToAction(endpoint: VetServerEndpointId, role: VetRoleId): VetActionId {
  if (endpoint === 'export_reports') return 'export_reports';
  if (endpoint === 'patient_lookup') {
    return role === 'recepcion' || role === 'auxiliar_administrativo' ? 'manage_schedule' : 'access_patient_emr';
  }
  return role === 'recepcion' ? 'manage_schedule' : 'access_patient_emr';
}

export async function verifyVetEndpointAccess(
  input: VerifyVetEndpointAccessInput
): Promise<VetEndpointAuthResult> {
  if (!isValidFirestoreDocId(input.callerUid)) {
    return {
      ok: false,
      status: 403,
      code: 'invalid_uid',
      error: 'Identificador de usuario inválido para operaciones clínicas.',
    };
  }

  if (input.requestedClinicId && !isValidFirestoreDocId(input.requestedClinicId)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_clinic_id',
      error: 'El identificador de clínica proporcionado no es válido.',
    };
  }

  if (input.requestedBranchId && !isValidFirestoreDocId(input.requestedBranchId)) {
    return {
      ok: false,
      status: 400,
      code: 'invalid_branch_id',
      error: 'El identificador de sede proporcionado no es válido.',
    };
  }

  const defaultDeps = createFirestoreRestDeps({
    projectId: input.projectId,
    databaseId: input.databaseId,
    bearerToken: input.bearerToken,
    emulatorHost: input.emulatorHost,
  });
  const fetchDocument = input.deps?.fetchDocument || defaultDeps.fetchDocument;
  const queryClinicsByOwner =
    input.deps?.queryClinicsByOwner || defaultDeps.queryClinicsByOwner;

  try {
    const binding = await fetchDocument(`clinicBindings/${input.callerUid}`);
    const boundClinicId = typeof binding?.clinicId === 'string' ? binding.clinicId : '';
    const boundOwnerUid =
      typeof binding?.clinicOwnerId === 'string' ? binding.clinicOwnerId : '';

    if (
      input.requestedClinicId &&
      boundClinicId &&
      input.requestedClinicId !== boundClinicId &&
      boundOwnerUid !== input.callerUid
    ) {
      return {
        ok: false,
        status: 403,
        code: 'cross_clinic_forbidden',
        error: 'Acceso denegado: la sesión pertenece a otra clínica veterinaria independiente.',
      };
    }

    let clinicId = input.requestedClinicId || boundClinicId;
    let clinicData: FirestorePlainMap | null = null;

    if (clinicId && isValidFirestoreDocId(clinicId)) {
      clinicData = await fetchDocument(`clinics/${clinicId}`);
    } else {
      const ownedClinics = await queryClinicsByOwner(input.callerUid);
      const preferred =
        ownedClinics.find((c) => c.data.isActive === true) || ownedClinics[0] || null;
      if (preferred) {
        clinicId = preferred.id;
        clinicData = preferred.data;
      }
    }

    if (!clinicId || !clinicData) {
      return {
        ok: false,
        status: 403,
        code: 'clinic_membership_required',
        error:
          'Esta operación requiere una clínica veterinaria aprobada y vinculación institucional activa.',
      };
    }

    const clinicOwnerId = typeof clinicData.ownerId === 'string' ? clinicData.ownerId : '';
    const clinicName =
      typeof clinicData.name === 'string' ? clinicData.name : 'Clínica Zoovio Vet';
    const clinicActive = clinicData.isActive === true;

    if (!isValidFirestoreDocId(clinicOwnerId)) {
      return {
        ok: false,
        status: 403,
        code: 'invalid_clinic_owner',
        error: 'La clínica no tiene un titular verificado válido.',
      };
    }

    const [vetReg, membershipRaw] = await Promise.all([
      fetchDocument(`vetRegistrations/${clinicOwnerId}`),
      fetchDocument(`clinicMemberships/${clinicId}_${input.callerUid}`),
    ]);

    const approvalStatus: VetApprovalStatus =
      vetReg?.approvalStatus === 'aprobado'
        ? 'aprobado'
        : vetReg?.approvalStatus === 'rechazado'
        ? 'rechazado'
        : vetReg?.approvalStatus === 'observado'
        ? 'observado'
        : vetReg?.approvalStatus === 'pendiente_revision'
        ? 'pendiente_revision'
        : 'none';

    const memberships: ClinicMembership[] = [];
    if (membershipRaw && typeof membershipRaw.role === 'string') {
      const roleCandidate = membershipRaw.role as VetRoleId;
      if (VALID_VET_ROLES.has(roleCandidate)) {
        memberships.push({
          id: `${clinicId}_${input.callerUid}`,
          clinicId:
            typeof membershipRaw.clinicId === 'string' ? membershipRaw.clinicId : clinicId,
          clinicOwnerId:
            typeof membershipRaw.clinicOwnerId === 'string'
              ? membershipRaw.clinicOwnerId
              : clinicOwnerId,
          clinicName,
          memberUid:
            typeof membershipRaw.memberUid === 'string'
              ? membershipRaw.memberUid
              : input.callerUid,
          memberEmail:
            typeof membershipRaw.memberEmail === 'string' ? membershipRaw.memberEmail : '',
          fullName:
            typeof membershipRaw.fullName === 'string' ? membershipRaw.fullName : 'Profesional',
          role: roleCandidate,
          specialty:
            typeof membershipRaw.specialty === 'string' ? membershipRaw.specialty : '',
          professionalLicense:
            typeof membershipRaw.professionalLicense === 'string'
              ? membershipRaw.professionalLicense
              : '',
          branchIds: Array.isArray(membershipRaw.branchIds)
            ? membershipRaw.branchIds.filter((b): b is string => typeof b === 'string')
            : [],
          status:
            membershipRaw.status === 'activo' ||
            membershipRaw.status === 'suspendido' ||
            membershipRaw.status === 'revocado'
              ? membershipRaw.status
              : 'revocado',
          createdAtIso:
            typeof membershipRaw.createdAtIso === 'string' ? membershipRaw.createdAtIso : '',
          updatedAtIso:
            typeof membershipRaw.updatedAtIso === 'string' ? membershipRaw.updatedAtIso : '',
        });
      }
    }

    const clinicSummary: Pick<Clinic, 'id' | 'ownerId' | 'isActive'> = {
      id: clinicId,
      ownerId: clinicOwnerId,
      isActive: clinicActive,
    };

    const resolution = resolveInstitutionalMembership({
      callerUid: input.callerUid,
      activeClinic: clinicSummary,
      memberships,
    });

    const evalResult: VetAccessEvaluationResult = evaluateVetAccess({
      signedIn: true,
      verifiedAccount: true,
      portalMode: 'vet',
      approvalStatus,
      role: resolution.authoritativeRole,
      staffStatus: resolution.staffStatus,
      clinicActive,
      activeBranchId: input.requestedBranchId || '',
      allowedBranchIds: resolution.allowedBranchIds,
      action: mapEndpointToAction(input.endpoint, resolution.authoritativeRole),
    });

    if (!evalResult.allowed || !resolution.canOperateInClinic) {
      return {
        ok: false,
        status: 403,
        code: evalResult.code || 'forbidden',
        error: evalResult.message || 'No tienes autorización institucional para esta operación.',
      };
    }

    return {
      ok: true,
      context: {
        uid: input.callerUid,
        clinicId,
        clinicOwnerId,
        clinicName,
        role: resolution.authoritativeRole,
        staffStatus: resolution.staffStatus,
        allowedBranchIds: resolution.allowedBranchIds,
        isClinicOwner: resolution.isClinicOwner,
        clinicActive,
        approvalStatus,
      },
    };
  } catch (err) {
    return {
      ok: false,
      status: 502,
      code: 'firestore_verification_failed',
      error:
        err instanceof Error && err.message.startsWith('FIRESTORE_')
          ? 'No fue posible validar la membresía institucional en Firestore en este momento.'
          : 'Error verificando credenciales de clínica.',
    };
  }
}
