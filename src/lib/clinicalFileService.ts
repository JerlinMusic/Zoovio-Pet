import crypto from 'node:crypto';
import type {
  ClinicalFileAccessScope,
  ClinicalFileAuditAction,
  ClinicalFileAuditRecord,
  ClinicalFileMetadata,
  ClinicalFileQuarantineRecord,
  ClinicVetOpType,
  LegacyFileMigrationReport,
  VetRoleId,
} from '../types/zoovioPet';
import {
  buildPrivateClinicalStoragePath,
  buildQuarantineStoragePath,
  CLINICAL_FILE_MAX_BYTES,
  computeSha256Hex,
  decodeBase64PayloadToBuffer,
  validateClinicalFileBuffer,
} from './clinicalFileSecurity.ts';
import { verifyVetEndpointAccess } from './serverVetAuth.ts';

export interface VerifiedVetCaller {
  uid: string;
  emailVerified: boolean;
  signInProvider: string;
}

export const CLINICAL_FILE_WRITE_ROLES: ReadonlySet<VetRoleId> = new Set([
  'admin_establecimiento',
  'director_medico',
  'medico_veterinario',
  'especialista',
  'auxiliar',
  'laboratorio',
]);

export const CLINICAL_FILE_READ_ROLES: ReadonlySet<VetRoleId> = new Set([
  'admin_establecimiento',
  'director_medico',
  'medico_veterinario',
  'especialista',
  'auxiliar',
  'laboratorio',
  'consulta_profesional',
]);

export const CLINICAL_FILE_DELETE_ROLES: ReadonlySet<VetRoleId> = new Set([
  'admin_establecimiento',
  'director_medico',
  'medico_veterinario',
  'especialista',
]);

export interface ClinicalFileStoreAdapter {
  getDocument: (collectionPath: string, docId: string) => Promise<Record<string, unknown> | null>;
  setDocument: (collectionPath: string, docId: string, data: Record<string, unknown>) => Promise<void>;
  updateDocument: (collectionPath: string, docId: string, patch: Record<string, unknown>) => Promise<void>;
  queryEqual: (collectionPath: string, field: string, value: string, limit?: number) => Promise<Array<{ id: string; data: Record<string, unknown> }>>;
  listSubcollectionDocs: (parentCollection: string, parentId: string, subcollection: string, limit?: number) => Promise<Array<{ id: string; data: Record<string, unknown> }>>;
  listCollectionDocs: (collectionPath: string, limit?: number) => Promise<Array<{ id: string; data: Record<string, unknown> }>>;
  saveBinary: (
    storagePath: string,
    buffer: Buffer,
    contentType: string,
    customMetadata: Record<string, string>
  ) => Promise<void>;
  readBinary: (storagePath: string) => Promise<Buffer>;
  deleteBinary: (storagePath: string) => Promise<void>;
  getShortLivedSignedDownloadUrl?: (
    storagePath: string,
    ttlSeconds: number,
    downloadFileName: string
  ) => Promise<string | null>;
}

export class ClinicalFileServiceError extends Error {
  status: number;
  code: string;
  quarantineId?: string;

  constructor(status: number, code: string, message: string, quarantineId?: string) {
    super(message);
    this.status = status;
    this.code = code;
    this.quarantineId = quarantineId;
  }
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(5).toString('hex')}`;
}

function parseTimestampMs(raw: unknown): number {
  if (!raw) return 0;
  if (typeof raw === 'string') {
    const ms = new Date(raw).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  }
  if (typeof raw === 'object' && raw !== null) {
    const obj = raw as { toDate?: () => Date; seconds?: number; _seconds?: number };
    if (typeof obj.toDate === 'function') return obj.toDate().getTime();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
    if (typeof obj._seconds === 'number') return obj._seconds * 1000;
  }
  return 0;
}

function isStorageBackendUnavailableError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    /permission|iam|credentials|billing|not found|bucket|ENOTFOUND|ECONNREFUSED|Could not load the default credentials/i.test(
      msg
    )
  );
}

export class ClinicalFileService {
  private readonly store: ClinicalFileStoreAdapter;

  constructor(store: ClinicalFileStoreAdapter) {
    this.store = store;
  }

  private async emitAudit(entry: Omit<ClinicalFileAuditRecord, 'auditId' | 'createdAt'>): Promise<void> {
    const auditId = makeId('cfa');
    const createdAt = new Date().toISOString();
    const record: ClinicalFileAuditRecord = {
      auditId,
      createdAt,
      ...entry,
    };
    await this.store.setDocument('clinicalFileAudit', auditId, record as unknown as Record<string, unknown>);
  }

  private async authorizeClinicCaller(params: {
    caller: VerifiedVetCaller;
    clinicId: string;
    branchId: string;
    allowedRoles: ReadonlySet<VetRoleId>;
    actionLabel: string;
  }) {
    const clinicDoc = await this.store.getDocument('clinics', params.clinicId);
    if (!clinicDoc) {
      throw new ClinicalFileServiceError(404, 'CLINIC_NOT_FOUND', 'Establecimiento veterinario no encontrado.');
    }
    const evaluation = await verifyVetEndpointAccess({
      callerUid: params.caller.uid,
      endpoint: 'storage_policy',
      requestedClinicId: params.clinicId,
      requestedBranchId: params.branchId,
      projectId: 'zoovio-clinical-files',
      databaseId: 'named',
      deps: {
        fetchDocument: async (docPath: string) => {
          const idx = docPath.indexOf('/');
          if (idx <= 0) return null;
          return this.store.getDocument(docPath.slice(0, idx), docPath.slice(idx + 1));
        },
        queryClinicsByOwner: async (ownerUid: string) => {
          return this.store.queryEqual('clinics', 'ownerId', ownerUid, 5);
        },
      },
    });

    if (!evaluation.ok) {
      throw new ClinicalFileServiceError(
        403,
        evaluation.code,
        `Acceso denegado (${evaluation.code}) para ${params.actionLabel}.`
      );
    }

    if (!params.allowedRoles.has(evaluation.context.role)) {
      throw new ClinicalFileServiceError(
        403,
        'ROLE_FORBIDDEN',
        `El rol "${evaluation.context.role}" no está autorizado para ${params.actionLabel}.`
      );
    }

    return {
      clinicOwnerId: evaluation.context.clinicOwnerId,
      clinicName: evaluation.context.clinicName,
      role: evaluation.context.role,
      branchId: params.branchId || evaluation.context.allowedBranchIds[0] || 'main',
    };
  }

  private async authorizePetScopeForClinic(params: {
    petId: string;
    clinicId: string;
    clinicOwnerId: string;
    requireWrite: boolean;
  }): Promise<{ ownerId?: string; isProvisional: boolean }> {
    if (params.petId.startsWith('prov_')) {
      const provDoc = await this.store.getDocument('clinicVetOps', params.petId);
      if (!provDoc || provDoc.opType !== 'provisional_patient' || provDoc.clinicId !== params.clinicId) {
        throw new ClinicalFileServiceError(
          403,
          'PROVISIONAL_PATIENT_ISOLATION_DENIED',
          'La ficha provisional no pertenece a la clínica autorizada.'
        );
      }
      return {
        ownerId: typeof provDoc.ownerId === 'string' ? provDoc.ownerId : params.clinicOwnerId,
        isProvisional: true,
      };
    }

    const petDoc = await this.store.getDocument('pets', params.petId);
    if (!petDoc) {
      throw new ClinicalFileServiceError(404, 'PET_NOT_FOUND', 'Paciente ZV-PET no encontrado.');
    }
    const petOwnerId = typeof petDoc.ownerId === 'string' ? petDoc.ownerId : '';

    // Same owner operating their own clinic account on their own pet is explicitly permitted
    if (petOwnerId && petOwnerId === params.clinicOwnerId) {
      return { ownerId: petOwnerId, isProvisional: false };
    }

    const grantId = `${params.petId}_${params.clinicOwnerId}`;
    const grantDoc = await this.store.getDocument('healthAccessGrants', grantId);
    if (!grantDoc) {
      throw new ClinicalFileServiceError(
        403,
        'HEALTH_GRANT_MISSING',
        'El establecimiento no tiene un HealthAccessGrant vigente para este paciente.'
      );
    }

    if (grantDoc.status !== 'active') {
      throw new ClinicalFileServiceError(
        403,
        'HEALTH_GRANT_REVOKED',
        'La autorización Zoovio Health del tutor fue revocada o está inactiva.'
      );
    }

    if (grantDoc.granteeClinicId !== params.clinicId || grantDoc.granteeClinicOwnerUid !== params.clinicOwnerId || grantDoc.petId !== params.petId || grantDoc.ownerId !== petOwnerId) {
      throw new ClinicalFileServiceError(
        403,
        'HEALTH_GRANT_CLINIC_MISMATCH',
        'La autorización clínica no corresponde al establecimiento solicitante.'
      );
    }

    const expiryIso = parseTimestampMs(grantDoc.expiresAtIso);
    const expiryServer = grantDoc.expiresAt == null ? expiryIso : parseTimestampMs(grantDoc.expiresAt);
    const expiresMs = Math.min(expiryIso, expiryServer);
    if (!expiresMs || expiresMs <= Date.now()) {
      throw new ClinicalFileServiceError(
        403,
        'HEALTH_GRANT_EXPIRED',
        'La autorización Zoovio Health del tutor ha expirado.'
      );
    }

    if (params.requireWrite && grantDoc.scope !== 'clinical_write') {
      throw new ClinicalFileServiceError(
        403,
        'HEALTH_GRANT_READ_ONLY',
        'La autorización actual es solo de lectura; se requiere scope clinical_write.'
      );
    }

    const categories = Array.isArray(grantDoc.allowedCategories)
      ? (grantDoc.allowedCategories as string[])
      : [];
    const allowsDiagnosticFiles =
      categories.includes('examenes_laboratorio') ||
      categories.includes('documentos') ||
      categories.includes('consultas');
    if (!allowsDiagnosticFiles) {
      throw new ClinicalFileServiceError(
        403,
        'HEALTH_GRANT_CATEGORY_FORBIDDEN',
        'El alcance de categorías autorizado por el tutor no incluye exámenes ni documentos clínicos.'
      );
    }

    return { ownerId: petOwnerId, isProvisional: false };
  }

  async uploadClinicalFile(params: {
    caller: VerifiedVetCaller;
    clinicId: string;
    branchId: string;
    petId: string;
    originalFileName: string;
    declaredMimeType?: string;
    buffer: Buffer;
    accessScope?: ClinicalFileAccessScope;
    linkedOpId?: string;
    linkedOpType?: ClinicVetOpType | 'owner_document' | 'pet_document';
  }): Promise<ClinicalFileMetadata> {
    if (!params.caller.emailVerified && params.caller.signInProvider !== 'phone') {
      throw new ClinicalFileServiceError(403, 'UNVERIFIED_ACCOUNT', 'Cuenta verificada requerida.');
    }

    const cleanClinicId = params.clinicId.trim();
    const cleanPetId = params.petId.trim();
    if (!cleanClinicId || !cleanPetId) {
      throw new ClinicalFileServiceError(400, 'INVALID_PARAMETERS', 'clinicId y petId son obligatorios.');
    }

    const authCtx = await this.authorizeClinicCaller({
      caller: params.caller,
      clinicId: cleanClinicId,
      branchId: params.branchId || 'main',
      allowedRoles: CLINICAL_FILE_WRITE_ROLES,
      actionLabel: 'cargar archivos clínicos',
    });

    const petCtx = await this.authorizePetScopeForClinic({
      petId: cleanPetId,
      clinicId: cleanClinicId,
      clinicOwnerId: authCtx.clinicOwnerId,
      requireWrite: true,
    });

    const validation = validateClinicalFileBuffer({
      buffer: params.buffer,
      originalFileName: params.originalFileName,
      declaredMimeType: params.declaredMimeType,
      maxBytes: CLINICAL_FILE_MAX_BYTES,
    });

    if (!validation.valid) {
      if (validation.shouldQuarantine) {
        const quarantineId = makeId('quar');
        const quarantineStoragePath = buildQuarantineStoragePath({
          clinicId: cleanClinicId,
          quarantineId,
          safeFileName: validation.sanitizedFileName,
        });
        if (params.buffer.length > 0 && params.buffer.length <= CLINICAL_FILE_MAX_BYTES) {
          try {
            await this.store.saveBinary(
              quarantineStoragePath,
              params.buffer,
              'application/octet-stream',
              {
                quarantineId,
                clinicId: cleanClinicId,
                uploadedBy: params.caller.uid,
                reasonCode: validation.reasonCode || 'SECURITY_QUARANTINE',
              }
            );
          } catch {
            // Quarantine metadata still persists even if binary storage is unavailable
          }
        }
        const quarantineRecord: ClinicalFileQuarantineRecord = {
          quarantineId,
          clinicId: cleanClinicId,
          clinicOwnerId: authCtx.clinicOwnerId,
          branchId: authCtx.branchId,
          petId: cleanPetId,
          uploadedBy: params.caller.uid,
          originalFileName: params.originalFileName.slice(0, 160),
          declaredMimeType: String(params.declaredMimeType || '').slice(0, 100),
          detectedMimeType: validation.detectedMime,
          sizeBytes: validation.sizeBytes,
          checksum: validation.checksumSha256,
          quarantineStoragePath,
          reasonCode: validation.reasonCode || 'QUARANTINED',
          reasonMessage: validation.reasonMessage || 'Archivo rechazado por validación de seguridad.',
          createdAt: new Date().toISOString(),
        };
        await this.store.setDocument(
          'clinicalQuarantine',
          quarantineId,
          quarantineRecord as unknown as Record<string, unknown>
        );
        await this.emitAudit({
          fileId: quarantineId,
          clinicId: cleanClinicId,
          clinicOwnerId: authCtx.clinicOwnerId,
          branchId: authCtx.branchId,
          petId: cleanPetId,
          actorUid: params.caller.uid,
          actorRole: authCtx.role,
          action: 'quarantine',
          outcome: 'quarantined',
          details: `${validation.reasonCode}: ${validation.reasonMessage}`.slice(0, 320),
          checksum: validation.checksumSha256,
        });
        throw new ClinicalFileServiceError(
          422,
          validation.reasonCode || 'CLINICAL_FILE_QUARANTINED',
          validation.reasonMessage || 'Archivo inválido puesto en cuarentena.',
          quarantineId
        );
      }

      await this.emitAudit({
        fileId: 'rejected_prestorage',
        clinicId: cleanClinicId,
        clinicOwnerId: authCtx.clinicOwnerId,
        branchId: authCtx.branchId,
        petId: cleanPetId,
        actorUid: params.caller.uid,
        actorRole: authCtx.role,
        action: 'upload_rejected',
        outcome: 'denied',
        details: `${validation.reasonCode}: ${validation.reasonMessage}`.slice(0, 320),
        checksum: validation.checksumSha256,
      });

      throw new ClinicalFileServiceError(
        validation.reasonCode === 'FILE_TOO_LARGE' ? 413 : 400,
        validation.reasonCode || 'INVALID_CLINICAL_FILE',
        validation.reasonMessage || 'Archivo clínico inválido.'
      );
    }

    const fileId = makeId('cfile');
    const storagePath = buildPrivateClinicalStoragePath({
      clinicId: cleanClinicId,
      petId: cleanPetId,
      fileId,
      safeFileName: validation.sanitizedFileName,
    });

    try {
      await this.store.saveBinary(
        storagePath,
        params.buffer,
        validation.detectedMime || 'application/octet-stream',
        {
          fileId,
          clinicId: cleanClinicId,
          clinicOwnerId: authCtx.clinicOwnerId,
          branchId: authCtx.branchId,
          petId: cleanPetId,
          uploadedBy: params.caller.uid,
          checksum: validation.checksumSha256,
        }
      );
    } catch (err) {
      if (isStorageBackendUnavailableError(err)) {
        throw new ClinicalFileServiceError(
          503,
          'STORAGE_BACKEND_IAM_OR_BILLING_REQUIRED',
          'El servicio centralizado de Storage no cuenta con credenciales IAM/facturación activas en este entorno.'
        );
      }
      throw new ClinicalFileServiceError(500, 'STORAGE_WRITE_FAILED', 'No se pudo persistir el archivo en Storage.');
    }

    const nowIso = new Date().toISOString();
    const metadata: ClinicalFileMetadata = {
      fileId,
      clinicId: cleanClinicId,
      clinicOwnerId: authCtx.clinicOwnerId,
      branchId: authCtx.branchId,
      petId: cleanPetId,
      ownerId: petCtx.ownerId,
      uploadedBy: params.caller.uid,
      storagePath,
      originalFileName: validation.sanitizedFileName,
      contentType: validation.detectedMime || 'application/octet-stream',
      sizeBytes: validation.sizeBytes,
      checksum: validation.checksumSha256,
      createdAt: nowIso,
      updatedAtIso: nowIso,
      accessScope: params.accessScope || 'clinic_and_authorized_owner',
      validationStatus: 'validated',
      lifecycleStatus: 'active',
      linkedOpId: params.linkedOpId,
      linkedOpType: params.linkedOpType,
      originProvisionalId: petCtx.isProvisional ? cleanPetId : undefined,
    };

    await this.store.setDocument('clinicalFiles', fileId, metadata as unknown as Record<string, unknown>);
    await this.emitAudit({
      fileId,
      clinicId: cleanClinicId,
      clinicOwnerId: authCtx.clinicOwnerId,
      branchId: authCtx.branchId,
      petId: cleanPetId,
      actorUid: params.caller.uid,
      actorRole: authCtx.role,
      action: 'upload',
      outcome: 'allowed',
      details: `Carga segura (${metadata.contentType}, ${metadata.sizeBytes} B) en ruta privada.`,
      checksum: metadata.checksum,
    });

    return metadata;
  }

  private async authorizeFileReadOrDownload(params: {
    caller: VerifiedVetCaller;
    fileDoc: ClinicalFileMetadata;
    requestedClinicId?: string;
    requestedBranchId?: string;
  }): Promise<{ actorRole: string }> {
    if (params.fileDoc.lifecycleStatus === 'quarantined' || params.fileDoc.validationStatus === 'quarantined') {
      throw new ClinicalFileServiceError(403, 'FILE_IN_QUARANTINE', 'Archivo bloqueado en cuarentena de seguridad.');
    }
    if (params.fileDoc.lifecycleStatus === 'deleted') {
      throw new ClinicalFileServiceError(410, 'FILE_DELETED', 'El archivo clínico fue eliminado.');
    }
    if (params.fileDoc.lifecycleStatus !== 'active' || params.fileDoc.validationStatus !== 'validated') {
      throw new ClinicalFileServiceError(403, 'FILE_NOT_AVAILABLE', 'Archivo no disponible para consulta.');
    }

    // Verified pet owner can read/download non-clinic_only files belonging to their pet
    if (
      params.fileDoc.ownerId &&
      params.fileDoc.ownerId === params.caller.uid &&
      params.fileDoc.accessScope === 'clinic_and_authorized_owner'
    ) {
      const currentPet = await this.store.getDocument('pets', params.fileDoc.petId);
      if (currentPet?.ownerId === params.caller.uid) return { actorRole: 'owner' };
      throw new ClinicalFileServiceError(403, 'PET_OWNER_CHANGED', 'La titularidad del paciente ya no autoriza este archivo.');
    }

    const clinicIdToCheck = params.requestedClinicId?.trim() || params.fileDoc.clinicId;
    if (clinicIdToCheck !== params.fileDoc.clinicId) {
      throw new ClinicalFileServiceError(
        403,
        'CROSS_CLINIC_FILE_ACCESS_DENIED',
        'No se permite acceder a archivos clínicos de otro establecimiento.'
      );
    }

    if (params.requestedBranchId && params.requestedBranchId !== params.fileDoc.branchId) {
      throw new ClinicalFileServiceError(403, 'CROSS_BRANCH_FILE_ACCESS_DENIED', 'El archivo corresponde a otra sede.');
    }
    const authCtx = await this.authorizeClinicCaller({
      caller: params.caller,
      clinicId: params.fileDoc.clinicId,
      branchId: params.fileDoc.branchId,
      allowedRoles: CLINICAL_FILE_READ_ROLES,
      actionLabel: 'consultar o descargar archivos clínicos',
    });

    await this.authorizePetScopeForClinic({
      petId: params.fileDoc.petId,
      clinicId: params.fileDoc.clinicId,
      clinicOwnerId: authCtx.clinicOwnerId,
      requireWrite: false,
    });

    return { actorRole: authCtx.role };
  }

  async listClinicalFiles(params: {
    caller: VerifiedVetCaller;
    petId: string;
    clinicId?: string;
    branchId?: string;
  }): Promise<ClinicalFileMetadata[]> {
    const cleanPetId = params.petId.trim();
    if (!cleanPetId) {
      throw new ClinicalFileServiceError(400, 'INVALID_PET_ID', 'petId es obligatorio.');
    }

    const petDoc = cleanPetId.startsWith('prov_') ? null : await this.store.getDocument('pets', cleanPetId);
    const isOwner = Boolean(petDoc && petDoc.ownerId === params.caller.uid);

    let actorRole = 'owner';
    let clinicId = params.clinicId?.trim() || '';
    let clinicOwnerId = '';

    if (!isOwner || clinicId) {
      if (!clinicId) {
        throw new ClinicalFileServiceError(403, 'CLINIC_ID_REQUIRED', 'clinicId requerido para consultar archivos.');
      }
      const authCtx = await this.authorizeClinicCaller({
        caller: params.caller,
        clinicId,
        branchId: params.branchId || 'main',
        allowedRoles: CLINICAL_FILE_READ_ROLES,
        actionLabel: 'listar archivos clínicos',
      });
      await this.authorizePetScopeForClinic({
        petId: cleanPetId,
        clinicId,
        clinicOwnerId: authCtx.clinicOwnerId,
        requireWrite: false,
      });
      actorRole = authCtx.role;
      clinicOwnerId = authCtx.clinicOwnerId;
    }

    const rows = await this.store.queryEqual('clinicalFiles', 'petId', cleanPetId, 100);
    const items = rows
      .map((r) => r.data as unknown as ClinicalFileMetadata)
      .filter((item) => {
        if (item.lifecycleStatus !== 'active') return false;
        if (item.validationStatus !== 'validated') return false;
        if (isOwner && !clinicId) {
          return item.accessScope === 'clinic_and_authorized_owner' && item.ownerId === params.caller.uid;
        }
        return item.clinicId === clinicId && item.branchId === (params.branchId || 'main');
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    if (clinicId) {
      const refreshedCtx = await this.authorizeClinicCaller({caller: params.caller, clinicId, branchId: params.branchId || 'main', allowedRoles: CLINICAL_FILE_READ_ROLES, actionLabel: 'listar archivos clínicos'});
      await this.authorizePetScopeForClinic({petId: cleanPetId, clinicId, clinicOwnerId: refreshedCtx.clinicOwnerId, requireWrite: false});
    } else if ((await this.store.getDocument('pets', cleanPetId))?.ownerId !== params.caller.uid) {
      throw new ClinicalFileServiceError(403, 'PET_OWNER_CHANGED', 'La titularidad del paciente ya no autoriza este listado.');
    }
    await this.emitAudit({
      fileId: `list_${cleanPetId}`,
      clinicId: clinicId || 'owner_portal',
      clinicOwnerId: clinicOwnerId || params.caller.uid,
      branchId: params.branchId || 'main',
      petId: cleanPetId,
      actorUid: params.caller.uid,
      actorRole,
      action: 'list',
      outcome: 'allowed',
      details: `Listado autorizado (${items.length} archivos activos).`,
    });

    return items;
  }

  private async publishedLabOperations(petId: string, ownerId: string) {
    const rows = await this.store.queryEqual('clinicVetOps', 'petId', petId, 100);
    return rows.flatMap(({ id, data: op }) => {
      if (op.opType !== 'lab_order' || op.status !== 'completado' || op.petId !== petId ||
          op.ownerId !== ownerId || typeof op.payloadJson !== 'string') return [];
      try {
        const payload = JSON.parse(op.payloadJson);
        if (typeof payload?.clinicalFileId !== 'string') return [];
        return [{ id, clinicId: op.clinicId, clinicOwnerId: op.clinicOwnerId,
          branchId: op.branchId || 'main', fileId: payload.clinicalFileId,
          title: typeof payload.orderTitle === 'string' ? payload.orderTitle.trim().slice(0, 120) : '',
          date: typeof op.opDate === 'string' ? op.opDate.slice(0, 10) : '',
        }];
      } catch { return []; }
    });
  }

  private matchingPublishedLabOperation(file: ClinicalFileMetadata, ops: Awaited<ReturnType<ClinicalFileService['publishedLabOperations']>>) {
    if (file.contentType !== 'application/pdf' || file.linkedOpType !== 'lab_order') return undefined;
    return ops.find(op => op.fileId === file.fileId && op.clinicId === file.clinicId &&
      op.clinicOwnerId === file.clinicOwnerId && op.branchId === file.branchId &&
      (!file.linkedOpId || op.id === file.linkedOpId));
  }

  /** Owner catalog returns display metadata only; no storage paths or signed URLs. */
  async listPublishedLabResults(params: { caller: VerifiedVetCaller; petId: string }) {
    const petId = params.petId.trim();
    const files = await this.listClinicalFiles({ caller: params.caller, petId });
    const ops = await this.publishedLabOperations(petId, params.caller.uid);
    const items = files.flatMap(file => {
      if (file.petId !== petId) return [];
      const op = this.matchingPublishedLabOperation(file, ops);
      if (!op) return [];
      return [{ fileId: file.fileId, petId, title: op.title || file.originalFileName,
        date: op.date || (file.createdAt || '').slice(0, 10),
        fileName: file.originalFileName, mimeType: 'application/pdf' as const }];
    });
    if ((await this.store.getDocument('pets', petId))?.ownerId !== params.caller.uid) {
      throw new ClinicalFileServiceError(403, 'PET_OWNER_CHANGED', 'La titularidad del paciente ya no autoriza este listado.');
    }
    return items;
  }

  private async requirePublishedLabOwnerAccess(params: {
    ownerId: string; petId: string; metadata: ClinicalFileMetadata; actorRole: string;
  }) {
    if (params.actorRole !== 'owner' || params.metadata.petId !== params.petId ||
        params.metadata.ownerId !== params.ownerId ||
        !this.matchingPublishedLabOperation(params.metadata, await this.publishedLabOperations(params.petId, params.ownerId))) {
      throw new ClinicalFileServiceError(403, 'LAB_RESULT_NOT_AVAILABLE', 'El resultado no está disponible para este perfil.');
    }
  }

  async getClinicalFileDownload(params: {
    caller: VerifiedVetCaller;
    fileId: string;
    clinicId?: string;
    branchId?: string;
    preferSignedUrl?: boolean;
    ttlSeconds?: number;
    publishedLabPetId?: string;
  }): Promise<{
    metadata: ClinicalFileMetadata;
    signedUrl?: string;
    buffer?: Buffer;
    deliveryMode: 'signed_url' | 'stream';
    expiresAtIso?: string;
  }> {
    const rawDoc = await this.store.getDocument('clinicalFiles', params.fileId.trim());
    if (!rawDoc) {
      throw new ClinicalFileServiceError(404, 'FILE_NOT_FOUND', 'Archivo clínico no encontrado.');
    }
    const metadata = rawDoc as unknown as ClinicalFileMetadata;

    const { actorRole } = await this.authorizeFileReadOrDownload({
      caller: params.caller,
      fileDoc: metadata,
      requestedClinicId: params.clinicId,
      requestedBranchId: params.branchId,
    });

    if (params.publishedLabPetId !== undefined) {
      await this.requirePublishedLabOwnerAccess({ ownerId: params.caller.uid,
        petId: params.publishedLabPetId, metadata, actorRole });
    }

    // Never issue bearer-capability URLs for clinical files: a copied URL survives revocation.
    // Keep the existing stream fallback contract for older clients requesting signed-url mode.
    const buffer = await this.store.readBinary(metadata.storagePath);
    // Re-read metadata and permission after I/O; a revoke or deletion during the read must fail closed.
    const latest = await this.store.getDocument('clinicalFiles', params.fileId.trim()) as unknown as ClinicalFileMetadata | null;
    if (!latest || latest.storagePath !== metadata.storagePath || latest.checksum !== metadata.checksum) {
      throw new ClinicalFileServiceError(403, 'FILE_CHANGED', 'El archivo cambió durante la descarga. Vuelve a consultar.');
    }
    const refreshedAccess = await this.authorizeFileReadOrDownload({
      caller: params.caller, fileDoc: latest, requestedClinicId: params.clinicId, requestedBranchId: params.branchId,
    });
    if (params.publishedLabPetId !== undefined) {
      await this.requirePublishedLabOwnerAccess({ ownerId: params.caller.uid, petId: params.publishedLabPetId,
        metadata: latest, actorRole: refreshedAccess.actorRole });
    }
    await this.emitAudit({
      fileId: metadata.fileId,
      clinicId: metadata.clinicId,
      clinicOwnerId: metadata.clinicOwnerId,
      branchId: metadata.branchId,
      petId: metadata.petId,
      actorUid: params.caller.uid,
      actorRole,
      action: 'download_streamed',
      outcome: 'allowed',
      details: `Descarga segura transmitida vía backend (${buffer.length} B).`,
      checksum: metadata.checksum,
    });

    return {
      metadata,
      buffer,
      deliveryMode: 'stream',
    };
  }

  async deleteClinicalFile(params: {
    caller: VerifiedVetCaller;
    fileId: string;
    clinicId: string;
    branchId?: string;
  }): Promise<ClinicalFileMetadata> {
    const rawDoc = await this.store.getDocument('clinicalFiles', params.fileId.trim());
    if (!rawDoc) {
      throw new ClinicalFileServiceError(404, 'FILE_NOT_FOUND', 'Archivo clínico no encontrado.');
    }
    const metadata = rawDoc as unknown as ClinicalFileMetadata;
    if (metadata.clinicId !== params.clinicId.trim()) {
      throw new ClinicalFileServiceError(
        403,
        'CROSS_CLINIC_DELETE_DENIED',
        'No se puede eliminar un archivo perteneciente a otra clínica.'
      );
    }
    if (params.branchId && params.branchId !== metadata.branchId) {
      throw new ClinicalFileServiceError(403, 'CROSS_BRANCH_FILE_ACCESS_DENIED', 'El archivo corresponde a otra sede.');
    }
    if (metadata.lifecycleStatus === 'deleted') {
      throw new ClinicalFileServiceError(410, 'ALREADY_DELETED', 'El archivo ya fue eliminado previamente.');
    }

    const authCtx = await this.authorizeClinicCaller({
      caller: params.caller,
      clinicId: metadata.clinicId,
      branchId: metadata.branchId,
      allowedRoles: CLINICAL_FILE_DELETE_ROLES,
      actionLabel: 'eliminar archivos clínicos',
    });

    await this.authorizePetScopeForClinic({
      petId: metadata.petId,
      clinicId: metadata.clinicId,
      clinicOwnerId: authCtx.clinicOwnerId,
      requireWrite: true,
    });

    try {
      await this.store.deleteBinary(metadata.storagePath);
    } catch {
      // Proceed with logical tombstoning even if binary object was already absent
    }

    const nowIso = new Date().toISOString();
    const patch = {
      lifecycleStatus: 'deleted',
      deletedBy: params.caller.uid,
      deletedAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    await this.store.updateDocument('clinicalFiles', metadata.fileId, patch);

    await this.emitAudit({
      fileId: metadata.fileId,
      clinicId: metadata.clinicId,
      clinicOwnerId: metadata.clinicOwnerId,
      branchId: metadata.branchId,
      petId: metadata.petId,
      actorUid: params.caller.uid,
      actorRole: authCtx.role,
      action: 'delete',
      outcome: 'allowed',
      details: `Archivo eliminado por ${authCtx.role}.`,
      checksum: metadata.checksum,
    });

    return {
      ...metadata,
      lifecycleStatus: 'deleted',
      deletedBy: params.caller.uid,
      deletedAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  }

  async relinkProvisionalFiles(params: {
    caller: VerifiedVetCaller;
    clinicId: string;
    branchId?: string;
    provisionalId: string;
    targetPetId: string;
  }): Promise<{ relinkedCount: number }> {
    const authCtx = await this.authorizeClinicCaller({
      caller: params.caller,
      clinicId: params.clinicId.trim(),
      branchId: params.branchId || 'main',
      allowedRoles: CLINICAL_FILE_DELETE_ROLES,
      actionLabel: 'vincular archivos clínicos provisionales',
    });

    const targetScope = await this.authorizePetScopeForClinic({
      petId: params.targetPetId.trim(),
      clinicId: params.clinicId.trim(),
      clinicOwnerId: authCtx.clinicOwnerId,
      requireWrite: true,
    });

    const rows = await this.store.queryEqual('clinicalFiles', 'petId', params.provisionalId.trim(), 100);
    const nowIso = new Date().toISOString();
    let relinkedCount = 0;

    for (const row of rows) {
      const f = row.data as unknown as ClinicalFileMetadata;
      if (f.clinicId !== params.clinicId.trim() || f.lifecycleStatus !== 'active') continue;
      await this.store.updateDocument('clinicalFiles', f.fileId, {
        petId: params.targetPetId.trim(),
        ownerId: targetScope.ownerId || f.ownerId || authCtx.clinicOwnerId,
        originProvisionalId: f.originProvisionalId || params.provisionalId.trim(),
        updatedAtIso: nowIso,
      });
      await this.emitAudit({
        fileId: f.fileId,
        clinicId: f.clinicId,
        clinicOwnerId: f.clinicOwnerId,
        branchId: f.branchId,
        petId: params.targetPetId.trim(),
        actorUid: params.caller.uid,
        actorRole: authCtx.role,
        action: 'relink_provisional',
        outcome: 'allowed',
        details: `Revinculado desde ${params.provisionalId} hacia ${params.targetPetId}.`,
        checksum: f.checksum,
      });
      relinkedCount += 1;
    }

    return { relinkedCount };
  }

  async migrateLegacyClinicalFiles(params: {
    caller: VerifiedVetCaller;
    clinicId: string;
    branchId?: string;
    dryRun?: boolean;
    limit?: number;
  }): Promise<LegacyFileMigrationReport> {
    const cleanClinicId = params.clinicId.trim();
    const dryRun = Boolean(params.dryRun);
    const maxDocs = Math.min(Math.max(params.limit ?? 50, 1), 100);

    const authCtx = await this.authorizeClinicCaller({
      caller: params.caller,
      clinicId: cleanClinicId,
      branchId: params.branchId || 'main',
      allowedRoles: new Set<VetRoleId>(['admin_establecimiento', 'director_medico']),
      actionLabel: 'migrar adjuntos clínicos heredados',
    });

    const report: LegacyFileMigrationReport = {
      dryRun,
      scannedDocs: 0,
      migratedCount: 0,
      skippedAlreadyMigrated: 0,
      skippedEmptyOrInlineMissing: 0,
      quarantinedCount: 0,
      failedCount: 0,
      items: [],
    };

    const existingMigrated = await this.store.queryEqual('clinicalFiles', 'clinicId', cleanClinicId, 200);
    const migratedSourcePaths = new Set<string>();
    const migratedPetChecksums = new Set<string>();
    for (const row of existingMigrated) {
      const m = row.data as unknown as ClinicalFileMetadata;
      if (m.migratedFromLegacyPath) migratedSourcePaths.add(m.migratedFromLegacyPath);
      if (m.petId && m.checksum) migratedPetChecksums.add(`${m.petId}:${m.checksum}`);
    }

    const vetOps = await this.store.queryEqual('clinicVetOps', 'clinicId', cleanClinicId, maxDocs);
    for (const opRow of vetOps) {
      const op = opRow.data;
      if (op.opType !== 'lab_order' && op.opType !== 'imaging_study') continue;
      report.scannedDocs += 1;

      const sourcePath = `clinicVetOps/${opRow.id}`;
      const petId = typeof op.petId === 'string' ? op.petId : '';
      if (migratedSourcePaths.has(sourcePath)) {
        report.skippedAlreadyMigrated += 1;
        report.items.push({
          sourceCollection: 'clinicVetOps',
          sourcePath,
          petId,
          status: 'skipped_existing',
        });
        continue;
      }

      let payloadObj: Record<string, unknown> = {};
      try {
        payloadObj = JSON.parse(String(op.payloadJson || '{}')) as Record<string, unknown>;
      } catch {
        payloadObj = {};
      }

      const rawDataUrl =
        (typeof payloadObj.attachmentDataUrl === 'string' && payloadObj.attachmentDataUrl) ||
        (typeof payloadObj.fileDataUrl === 'string' && payloadObj.fileDataUrl) ||
        '';
      const rawFileName =
        (typeof payloadObj.attachmentFileName === 'string' && payloadObj.attachmentFileName) ||
        (typeof payloadObj.fileName === 'string' && payloadObj.fileName) ||
        `${opRow.id}.pdf`;

      if (!rawDataUrl || !petId) {
        report.skippedEmptyOrInlineMissing += 1;
        report.items.push({
          sourceCollection: 'clinicVetOps',
          sourcePath,
          petId: petId || 'unknown',
          status: 'skipped_no_binary',
        });
        continue;
      }

      try {
        const decoded = decodeBase64PayloadToBuffer(rawDataUrl);
        const checksum = computeSha256Hex(decoded.buffer);
        if (migratedPetChecksums.has(`${petId}:${checksum}`)) {
          report.skippedAlreadyMigrated += 1;
          report.items.push({
            sourceCollection: 'clinicVetOps',
            sourcePath,
            petId,
            status: 'skipped_existing',
            reason: 'Checksum SHA-256 ya migrado previamente para este paciente.',
          });
          continue;
        }

        const validation = validateClinicalFileBuffer({
          buffer: decoded.buffer,
          originalFileName: rawFileName,
          declaredMimeType: decoded.declaredMime,
        });

        if (!validation.valid) {
          report.quarantinedCount += 1;
          report.items.push({
            sourceCollection: 'clinicVetOps',
            sourcePath,
            petId,
            status: 'quarantined',
            reason: validation.reasonMessage,
          });
          continue;
        }

        const fileId = makeId('cfile_mig');
        const storagePath = buildPrivateClinicalStoragePath({
          clinicId: cleanClinicId,
          petId,
          fileId,
          safeFileName: validation.sanitizedFileName,
        });

        if (dryRun) {
          report.migratedCount += 1;
          report.items.push({
            sourceCollection: 'clinicVetOps',
            sourcePath,
            petId,
            fileId,
            storagePath,
            status: 'would_migrate',
          });
          continue;
        }

        await this.store.saveBinary(
          storagePath,
          decoded.buffer,
          validation.detectedMime || 'application/octet-stream',
          {
            fileId,
            clinicId: cleanClinicId,
            petId,
            checksum: validation.checksumSha256,
            migratedFromLegacyPath: sourcePath,
          }
        );

        const nowIso = new Date().toISOString();
        const metadata: ClinicalFileMetadata = {
          fileId,
          clinicId: cleanClinicId,
          clinicOwnerId: authCtx.clinicOwnerId,
          branchId: typeof op.branchId === 'string' && op.branchId ? op.branchId : 'main',
          petId,
          ownerId: typeof op.ownerId === 'string' ? op.ownerId : undefined,
          uploadedBy: typeof op.actorUid === 'string' ? op.actorUid : params.caller.uid,
          storagePath,
          originalFileName: validation.sanitizedFileName,
          contentType: validation.detectedMime || 'application/octet-stream',
          sizeBytes: validation.sizeBytes,
          checksum: validation.checksumSha256,
          createdAt: nowIso,
          updatedAtIso: nowIso,
          accessScope: 'clinic_and_authorized_owner',
          validationStatus: 'validated',
          lifecycleStatus: 'active',
          linkedOpId: opRow.id,
          linkedOpType: op.opType as ClinicVetOpType,
          migratedFromLegacyPath: sourcePath,
        };

        await this.store.setDocument('clinicalFiles', fileId, metadata as unknown as Record<string, unknown>);
        await this.emitAudit({
          fileId,
          clinicId: cleanClinicId,
          clinicOwnerId: authCtx.clinicOwnerId,
          branchId: metadata.branchId,
          petId,
          actorUid: params.caller.uid,
          actorRole: authCtx.role,
          action: 'migrate_legacy',
          outcome: 'allowed',
          details: `Migración idempotente no destructiva desde ${sourcePath}.`,
          checksum: metadata.checksum,
        });

        migratedSourcePaths.add(sourcePath);
        migratedPetChecksums.add(`${petId}:${checksum}`);
        report.migratedCount += 1;
        report.items.push({
          sourceCollection: 'clinicVetOps',
          sourcePath,
          petId,
          fileId,
          storagePath,
          status: 'migrated',
        });
      } catch (err) {
        report.failedCount += 1;
        report.items.push({
          sourceCollection: 'clinicVetOps',
          sourcePath,
          petId,
          status: 'failed',
          reason: err instanceof Error ? err.message : 'Error de migración',
        });
      }
    }

    return report;
  }
}
