import type { ClinicalFileAccessScope, ClinicVetOpType } from '../types/zoovioPet';

export interface UploadedClinicalFileDto {
  fileId: string;
  clinicId: string;
  branchId: string;
  petId: string;
  uploadedBy: string;
  storagePath: string;
  originalFileName: string;
  contentType: string;
  sizeBytes: number;
  checksum: string;
  createdAt: string;
}

export class ClinicalUploadHttpError extends Error {
  status: number;
  code?: string;
  quarantineId?: string;

  constructor(message: string, status: number, code?: string, quarantineId?: string) {
    super(message);
    this.name = 'ClinicalUploadHttpError';
    this.status = status;
    this.code = code;
    this.quarantineId = quarantineId;
  }
}

export function shouldAllowLocalFileFallback(params: {
  signedIn: boolean;
  isOnline: boolean;
  fileSizeBytes: number;
  error: unknown;
  maxInlineBytes?: number;
}): boolean {
  const maxInlineBytes = params.maxInlineBytes ?? 680 * 1024;
  if (params.fileSizeBytes > maxInlineBytes) {
    return false;
  }
  if (!params.signedIn || !params.isOnline) {
    return true;
  }
  if (params.error instanceof ClinicalUploadHttpError) {
    // Strictly forbid bypassing any 4xx authorization, clinic approval, RBAC, ABAC grant,
    // rate-limit, size, or quarantine security denial.
    if (params.error.status >= 400 && params.error.status < 500) {
      return false;
    }
    return (
      params.error.status === 503 &&
      params.error.code === 'STORAGE_BACKEND_IAM_OR_BILLING_REQUIRED'
    );
  }
  return false;
}

export async function uploadClinicalFileMultipart(params: {
  token: string;
  clinicId: string;
  branchId: string;
  petId: string;
  file: File;
  mimeType?: string;
  accessScope?: ClinicalFileAccessScope;
  linkedOpId?: string;
  linkedOpType?: ClinicVetOpType | 'owner_document' | 'pet_document';
  endpoint?: string;
  fetchImpl?: typeof fetch;
}): Promise<UploadedClinicalFileDto> {
  if (!params.token) {
    throw new ClinicalUploadHttpError(
      'Token de sesión ausente. Inicia sesión nuevamente para subir archivos clínicos.',
      401,
      'MISSING_AUTH_TOKEN'
    );
  }

  const formData = new FormData();
  formData.append('clinicId', params.clinicId);
  formData.append('branchId', params.branchId || 'main');
  formData.append('petId', params.petId);
  formData.append('fileName', params.file.name);
  formData.append('mimeType', params.mimeType || params.file.type || '');
  formData.append('accessScope', params.accessScope || 'clinic_and_authorized_owner');
  if (params.linkedOpId) {
    formData.append('linkedOpId', params.linkedOpId);
  }
  if (params.linkedOpType) {
    formData.append('linkedOpType', params.linkedOpType);
  }
  formData.append('file', params.file, params.file.name);

  const doFetch = params.fetchImpl || fetch;
  const resp = await doFetch(params.endpoint || '/api/files/clinical/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.token}`,
    },
    body: formData,
  });

  const json = (await resp.json().catch(() => ({}))) as {
    file?: UploadedClinicalFileDto;
    error?: string;
    code?: string;
    quarantineId?: string;
  };

  if (!resp.ok || !json.file) {
    throw new ClinicalUploadHttpError(
      json.error || `Error ${resp.status} al cargar el archivo clínico.`,
      resp.status,
      json.code,
      json.quarantineId
    );
  }

  return json.file;
}
