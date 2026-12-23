import express from 'express';
import {
  isValidVetLookupIdentifier,
  verifyVetEndpointAccess,
  type FirestoreRestDeps,
} from './serverVetAuth';

export interface VetVerifiedCaller {
  uid: string;
  emailVerified: boolean;
  signInProvider: string;
}

export interface VetApiRouterDeps {
  projectId: string;
  databaseId: string;
  emulatorHost?: string;
  requireVerifiedBearerToken: (authHeader: string | undefined) => Promise<VetVerifiedCaller>;
  isAllowedApiOrigin: (req: express.Request) => boolean;
  checkRateLimit: (bucketKey: string, maxRequests: number, windowMs: number) => boolean;
  sanitizeText: (value: unknown, maxLen: number) => string;
  firestoreDeps?: Partial<FirestoreRestDeps>;
}

export function createVetApiRouter(deps: VetApiRouterDeps): express.Router {
  const router = express.Router();

  router.get('/storage-policy', async (req, res) => {
    let authUser: VetVerifiedCaller;
    try {
      authUser = await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      const status = code === 'UNVERIFIED_ACCOUNT' ? 403 : 401;
      res.status(status).json({ error: 'Authentication with verified account required.' });
      return;
    }

    if (!deps.checkRateLimit(`vet-storage:${authUser.uid}`, 60, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }

    const authz = await verifyVetEndpointAccess({
      callerUid: authUser.uid,
      bearerToken: req.headers.authorization,
      endpoint: 'storage_policy',
      requestedClinicId: deps.sanitizeText(req.query?.clinicId, 128) || undefined,
      requestedBranchId: deps.sanitizeText(req.query?.branchId, 128) || undefined,
      projectId: deps.projectId,
      databaseId: deps.databaseId,
      emulatorHost: deps.emulatorHost,
      deps: deps.firestoreDeps,
    });

    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error, code: authz.code });
      return;
    }

    res.json({
      clinicId: authz.context.clinicId,
      role: authz.context.role,
      imagingStoragePathPattern: '/clinicImaging/{clinicOwnerId}/{petId}/{fileName}',
      imagingMaxBytes: 10 * 1024 * 1024,
      firestoreFallbackMaxDataUrlBytes: 700000,
      namedFirestoreDatabaseId: deps.databaseId,
      publicDownloadLinksAllowed: false,
      provisionalPatientPolicy: 'isolated_clinic_vet_ops_only_no_auto_owner_account',
      storageNamedDbLimitationNote:
        'Cloud Storage rules cannot query named Firestore databases directly; imaging uploads above 700 KB require clinicOwnerId path authorization, while <=700 KB clinical attachments persist under /pets/{petId}/documents or clinicVetOps governed by multi-account Firestore rules.',
    });
  });

  router.post('/patient-lookup-request', async (req, res) => {
    if (!deps.isAllowedApiOrigin(req)) {
      res.status(403).json({ error: 'Forbidden API origin.' });
      return;
    }

    let authUser: VetVerifiedCaller;
    try {
      authUser = await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      const status = code === 'UNVERIFIED_ACCOUNT' ? 403 : 401;
      res.status(status).json({ error: 'Authentication with verified clinic account required.' });
      return;
    }

    if (!deps.checkRateLimit(`vet-lookup:${authUser.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }

    const authz = await verifyVetEndpointAccess({
      callerUid: authUser.uid,
      bearerToken: req.headers.authorization,
      endpoint: 'patient_lookup',
      requestedClinicId: deps.sanitizeText(req.body?.clinicId, 128) || undefined,
      requestedBranchId: deps.sanitizeText(req.body?.branchId, 128) || undefined,
      projectId: deps.projectId,
      databaseId: deps.databaseId,
      emulatorHost: deps.emulatorHost,
      deps: deps.firestoreDeps,
    });

    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error, code: authz.code });
      return;
    }

    const identifier = deps.sanitizeText(req.body?.identifier, 64);
    if (!isValidVetLookupIdentifier(identifier)) {
      res.status(400).json({
        error:
          'Ingresa un código ZV-PET, pasaporte PP-CO o microchip alfanumérico válido (4 a 48 caracteres, sin comodines).',
      });
      return;
    }

    // Anti-enumeration: identical normalized policy acknowledgement without probing global pet directory
    res.json({
      accepted: true,
      clinicId: authz.context.clinicId,
      role: authz.context.role,
      normalizedQuery: identifier.toUpperCase(),
      requiresOwnerGrant: true,
      policy:
        'Las búsquedas por ZV-PET/pasaporte nunca listan directorios globales de tutores ni exponen expedientes sin HealthAccessGrant activo.',
    });
  });

  router.post('/reports/export', async (req, res) => {
    if (!deps.isAllowedApiOrigin(req)) {
      res.status(403).json({ error: 'Forbidden API origin.' });
      return;
    }

    let authUser: VetVerifiedCaller;
    try {
      authUser = await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      const status = code === 'UNVERIFIED_ACCOUNT' ? 403 : 401;
      res.status(status).json({ error: 'Authentication with verified clinic account required.' });
      return;
    }

    if (!deps.checkRateLimit(`vet-export:${authUser.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }

    const authz = await verifyVetEndpointAccess({
      callerUid: authUser.uid,
      bearerToken: req.headers.authorization,
      endpoint: 'export_reports',
      requestedClinicId: deps.sanitizeText(req.body?.clinicId, 128) || undefined,
      requestedBranchId: deps.sanitizeText(req.body?.branchId, 128) || undefined,
      projectId: deps.projectId,
      databaseId: deps.databaseId,
      emulatorHost: deps.emulatorHost,
      deps: deps.firestoreDeps,
    });

    if (!authz.ok) {
      res.status(authz.status).json({ error: authz.error, code: authz.code });
      return;
    }

    if (req.body?.metrics !== undefined && !Array.isArray(req.body.metrics)) {
      res.status(400).json({ error: 'Formato inválido en métricas para exportación.' });
      return;
    }

    const clinicName =
      deps.sanitizeText(req.body?.clinicName, 100) || authz.context.clinicName || 'Clínica Zoovio Vet';
    const scopeLabel =
      deps.sanitizeText(req.body?.branchId || req.body?.scopeLabel || 'general', 60) || 'general';
    const metrics = Array.isArray(req.body?.metrics) ? req.body.metrics.slice(0, 30) : [];

    const safeCell = (v: unknown) => {
      const raw = deps.sanitizeText(
        typeof v === 'string' || typeof v === 'number' ? String(v) : '',
        300
      );
      const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };

    const generatedAtIso = new Date().toISOString();
    const lines = [
      'clinic_name,scope,generated_at_iso,kpi_id,kpi_label,value,sample_size,formula',
      ...metrics
        .filter((m: unknown): m is Record<string, unknown> => Boolean(m) && typeof m === 'object')
        .map((m: Record<string, unknown>) =>
          [
            safeCell(clinicName),
            safeCell(scopeLabel),
            safeCell(generatedAtIso),
            safeCell(m?.id),
            safeCell(m?.label),
            safeCell(m?.value),
            safeCell(typeof m?.sampleSize === 'number' && Number.isFinite(m.sampleSize) ? m.sampleSize : 0),
            safeCell(m?.formula),
          ].join(',')
        ),
    ];

    const csvText = lines.join('\n');
    res.json({
      format: 'csv',
      dataMinimized: true,
      clinicId: authz.context.clinicId,
      exportedByRole: authz.context.role,
      filename: `Zoovio-Vet-KPI-${generatedAtIso.slice(0, 10)}.csv`,
      csv: csvText,
      content: csvText,
    });
  });

  return router;
}
