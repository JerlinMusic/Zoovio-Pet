const errorScopes = new Set([
  'api/chat:auth', 'api/chat', 'api/petbot/chat:auth', 'api/petbot/chat',
  'api/petbot/ocr:auth', 'api/petbot/analyze-document',
  'api/chat/transcribe-voice:auth', 'api/chat/transcribe-voice',
  'api/sql/sync-user', 'api/sql/profile', 'api/maps/geocode-clinics:auth',
  'api/maps/geocode-clinics', 'startup', 'db/user-upsert', 'db/user-lookup',
  'db/pet-summary', 'db/pool',
]);
const timedRoutes = new Map<string, string>([
  ['/api/chat', 'chat'],
  ['/api/petbot/chat', 'petbot_chat'],
  ['/api/petbot/analyze-document', 'petbot_document'],
  ['/api/chat/transcribe-voice', 'chat_voice'],
  ['/api/maps/geocode-clinics', 'clinic_geocoding'],
]);
const fixedOperations = new Map<string, string>([
  ['POST /api/files/clinical/upload', 'clinical_upload'],
  ['GET /api/files/clinical', 'clinical_list'],
  ['POST /api/files/clinical/relink-provisional', 'clinical_relink'],
  ['POST /api/files/clinical/migrate-legacy', 'clinical_migration'],
  ['GET /api/health/storage-policy', 'health_storage_policy'],
  ['GET /api/vet/storage-policy', 'vet_storage_policy'],
  ['POST /api/vet/patient-lookup-request', 'vet_patient_lookup'],
  ['POST /api/vet/reports/export', 'vet_report_export'],
  ['POST /api/health/export', 'health_export'],
]);
const clinicalItemPath = /^\/api\/files\/clinical\/[^/?#]+$/;
const clinicalDownloadPath = /^\/api\/files\/clinical\/[^/?#]+\/download$/;
const knownOperationalRoutes = new Set([
  ...timedRoutes.values(),
  ...fixedOperations.values(),
  'clinical_download',
  'clinical_delete',
]);
const operationFailureCodes = new Map<number, string>([
  [401, 'authentication_required'],
  [403, 'access_denied'],
  [409, 'state_conflict'],
  [413, 'payload_too_large'],
  [415, 'unsupported_format'],
  [422, 'unprocessable'],
  [429, 'rate_limited'],
]);
const knownCodes = new Set(['EADDRINUSE','EACCES','ETIMEDOUT','ECONNRESET','ENOTFOUND','ERR_CANCELED','permission-denied','resource-exhausted','unavailable']);

function safeHttpStatus(status: unknown): number {
  return typeof status === 'number' && Number.isInteger(status) && status >= 100 && status <= 599 ? status : 500;
}

export function serverErrorDiagnostic(scope: string, status: number, error: unknown) {
  let code = 'unspecified';
  // Provider messages, stacks, metadata, identifiers and free-form codes are not log fields.
  if (error && typeof error === 'object') {
    try {
      const value: unknown = Object.getOwnPropertyDescriptor(error, 'code')?.value;
      if (typeof value === 'string' && knownCodes.has(value)) code = value;
    } catch {
      // Diagnostics must not interfere with the error response.
    }
  }
  return { event: 'server_error', scope: errorScopes.has(scope) ? scope : 'other', status: safeHttpStatus(status), code };
}

export function timedOperationalRoute(method: string, pathname: string): string | undefined {
  const fixed = fixedOperations.get(`${method} ${pathname}`);
  if (fixed) return fixed;
  if (method === 'GET' && clinicalDownloadPath.test(pathname)) return 'clinical_download';
  if (method === 'DELETE' && clinicalItemPath.test(pathname)) return 'clinical_delete';
  return method === 'POST' ? timedRoutes.get(pathname) : undefined;
}

export function slowRouteDiagnostic(route: string, status: number, elapsedMs: number) {
  if (!knownOperationalRoutes.has(route) || !Number.isFinite(elapsedMs) || elapsedMs < 1200) return null;
  const latencyBand = elapsedMs < 3000 ? '1.2-3s' : elapsedMs < 10000 ? '3-10s' : '10s+';
  return { event: 'slow_request', route, status: safeHttpStatus(status), latencyBand };
}

/** Logs only allowlisted operation names and status-derived codes, never request/response bodies. */
export function operationFailureDiagnostic(route: string, status: unknown) {
  if (!knownOperationalRoutes.has(route) || typeof status !== 'number' ||
      !Number.isInteger(status) || status < 400 || status > 599) return null;
  const code = operationFailureCodes.get(status) ?? (status >= 500 ? 'service_error' : null);
  return code ? { event: 'operation_failed', route, status, code } : null;
}
