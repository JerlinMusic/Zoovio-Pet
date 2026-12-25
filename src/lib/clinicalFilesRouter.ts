import busboy from 'busboy';
import express from 'express';
import type { ClinicalFileAccessScope, ClinicVetOpType } from '../types/zoovioPet';
import { CLINICAL_FILE_MAX_BYTES } from './clinicalFileSecurity.ts';
import {
  ClinicalFileService,
  ClinicalFileServiceError,
  type ClinicalFileStoreAdapter,
  type VerifiedVetCaller,
} from './clinicalFileService.ts';
import { getAdminFirestore, getAdminStorageBucket, hasAdminCredentials } from './firebaseAdmin.ts';

function stripUndefinedFields(data: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

export function createAdminClinicalFileStoreAdapter(): ClinicalFileStoreAdapter {
  const db = getAdminFirestore();
  const bucket = getAdminStorageBucket();

  return {
    async getDocument(collectionPath: string, docId: string) {
      const snap = await db.collection(collectionPath).doc(docId).get();
      return snap.exists ? ((snap.data() as Record<string, unknown>) || null) : null;
    },
    async setDocument(collectionPath: string, docId: string, data: Record<string, unknown>) {
      await db.collection(collectionPath).doc(docId).set(stripUndefinedFields(data));
    },
    async updateDocument(collectionPath: string, docId: string, patch: Record<string, unknown>) {
      await db.collection(collectionPath).doc(docId).update(stripUndefinedFields(patch));
    },
    async queryEqual(collectionPath: string, field: string, value: string, limitCount: number = 100) {
      const snap = await db.collection(collectionPath).where(field, '==', value).limit(limitCount).get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    },
    async listSubcollectionDocs(
      parentCollection: string,
      parentId: string,
      subcollection: string,
      limitCount: number = 100
    ) {
      const snap = await db
        .collection(parentCollection)
        .doc(parentId)
        .collection(subcollection)
        .limit(limitCount)
        .get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    },
    async listCollectionDocs(collectionPath: string, limitCount: number = 100) {
      const snap = await db.collection(collectionPath).limit(limitCount).get();
      return snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }));
    },
    async saveBinary(storagePath, buffer, contentType, customMetadata) {
      const file = bucket.file(storagePath);
      await file.save(buffer, {
        resumable: false,
        contentType,
        metadata: {
          contentType,
          cacheControl: 'private, no-store',
          metadata: customMetadata,
        },
      });
    },
    async readBinary(storagePath) {
      const [bytes] = await bucket.file(storagePath).download();
      return bytes;
    },
    async deleteBinary(storagePath) {
      await bucket.file(storagePath).delete({ ignoreNotFound: true });
    },
    async getShortLivedSignedDownloadUrl(storagePath, ttlSeconds, downloadFileName) {
      if (process.env.FIREBASE_STORAGE_EMULATOR_HOST) {
        return null;
      }
      const safeDownloadName = downloadFileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 140) || 'documento';
      const [signedUrl] = await bucket.file(storagePath).getSignedUrl({
        version: 'v4',
        action: 'read',
        expires: Date.now() + Math.min(Math.max(Math.floor(ttlSeconds), 30), 600) * 1000,
        responseDisposition: `attachment; filename="${safeDownloadName}"`,
      });
      return signedUrl;
    },
  };
}

export interface ClinicalFilesRouterDeps {
  requireVerifiedBearerToken: (authHeader: string | undefined) => Promise<VerifiedVetCaller>;
  isAllowedApiOrigin: (req: express.Request) => boolean;
  checkRateLimit: (key: string, limit: number, windowMs: number) => boolean;
  sanitizeText: (value: unknown, maxLen: number) => string;
  service?: ClinicalFileService;
}

interface ParsedMultipartUpload {
  fields: Record<string, string>;
  hasFilePart: boolean;
  tooManyFiles: boolean;
  fileTooLarge: boolean;
  originalFileName: string;
  declaredMimeType: string;
  buffer: Buffer;
}

function parseClinicalMultipartStream(
  req: express.Request,
  sanitizeText: (value: unknown, maxLen: number) => string
): Promise<ParsedMultipartUpload> {
  return new Promise((resolve, reject) => {
    const bb = busboy({
      headers: req.headers,
      limits: {
        fileSize: CLINICAL_FILE_MAX_BYTES,
        files: 1,
        fields: 16,
        fieldSize: 8192,
      },
    });

    const fields: Record<string, string> = {};
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let hasFilePart = false;
    let tooManyFiles = false;
    let fileTooLarge = false;
    let originalFileName = '';
    let declaredMimeType = '';
    let pendingFiles = 0;
    let bbDone = false;
    let settled = false;

    const finishIfReady = () => {
      if (settled || !bbDone || pendingFiles > 0) return;
      settled = true;
      resolve({
        fields,
        hasFilePart,
        tooManyFiles,
        fileTooLarge,
        originalFileName,
        declaredMimeType,
        buffer: fileTooLarge ? Buffer.alloc(0) : Buffer.concat(chunks),
      });
    };

    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      req.unpipe(bb);
      req.resume();
      reject(err);
    };

    bb.on('field', (name, val) => {
      fields[sanitizeText(name, 64)] = sanitizeText(val, 240);
    });

    bb.on('file', (_fieldname, fileStream, info) => {
      if (hasFilePart) {
        tooManyFiles = true;
        fileStream.resume();
        return;
      }
      hasFilePart = true;
      pendingFiles += 1;
      originalFileName = sanitizeText(info.filename || '', 180);
      declaredMimeType = sanitizeText(info.mimeType || '', 100);

      fileStream.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > CLINICAL_FILE_MAX_BYTES) {
          fileTooLarge = true;
          chunks.length = 0;
          return;
        }
        if (!fileTooLarge) {
          chunks.push(chunk);
        }
      });

      fileStream.on('limit', () => {
        fileTooLarge = true;
        chunks.length = 0;
      });

      fileStream.on('end', () => {
        pendingFiles = Math.max(0, pendingFiles - 1);
        finishIfReady();
      });

      fileStream.on('error', (err) => {
        pendingFiles = Math.max(0, pendingFiles - 1);
        fail(err instanceof Error ? err : new Error('MULTIPART_FILE_STREAM_ERROR'));
      });
    });

    bb.on('filesLimit', () => {
      tooManyFiles = true;
    });

    bb.on('fieldsLimit', () => {
      fail(new Error('TOO_MANY_MULTIPART_FIELDS'));
    });

    bb.on('error', (err) => {
      fail(err instanceof Error ? err : new Error('INVALID_MULTIPART_PAYLOAD'));
    });

    bb.on('finish', () => {
      bbDone = true;
      finishIfReady();
    });

    bb.on('close', () => {
      bbDone = true;
      finishIfReady();
    });

    req.pipe(bb);
  });
}

export function createClinicalFilesRouter(deps: ClinicalFilesRouterDeps): express.Router {
  const router = express.Router();
  const getService = () => {
    if (deps.service) return deps.service;
    if (process.env.NODE_ENV === 'production' && !hasAdminCredentials()) {
      throw new ClinicalFileServiceError(
        503,
        'CLINICAL_STORAGE_UNAVAILABLE',
        'Los archivos clínicos no están disponibles temporalmente.'
      );
    }
    return new ClinicalFileService(createAdminClinicalFileStoreAdapter());
  };
  const jsonBodyParser = express.json({ limit: '1mb' });

  // Parse small JSON payloads only on non-upload control routes; /clinical/upload streams multipart directly.
  router.use((req, res, next) => {
    // Both metadata and binary/error responses are private and must never be cached by shared proxies.
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (req.path === '/clinical/upload' && req.method === 'POST') {
      next();
      return;
    }
    jsonBodyParser(req, res, next);
  });

  const authenticate = async (
    req: express.Request,
    res: express.Response
  ): Promise<VerifiedVetCaller | null> => {
    if (!deps.isAllowedApiOrigin(req)) {
      res.status(403).json({ error: 'Origen no permitido para operaciones clínicas de archivos.' });
      return null;
    }
    try {
      return await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      res.status(code === 'UNVERIFIED_ACCOUNT' ? 403 : 401).json({
        error:
          code === 'UNVERIFIED_ACCOUNT'
            ? 'Cuenta verificada requerida para gestionar archivos clínicos.'
            : 'Token Bearer inválido o ausente.',
      });
      return null;
    }
  };

  const handleError = (res: express.Response, err: unknown) => {
    if (err instanceof ClinicalFileServiceError) {
      res.status(err.status).json({
        error: err.message,
        code: err.code,
        ...(err.quarantineId ? { quarantineId: err.quarantineId } : {}),
      });
      return;
    }
    res.status(500).json({
      error: 'Error interno procesando la operación de archivos clínicos.',
      code: 'INTERNAL_FILE_SERVICE_ERROR',
    });
  };

  router.post('/clinical/upload', async (req, res) => {
    const caller = await authenticate(req, res);
    if (!caller) {
      req.resume();
      return;
    }
    if (!deps.checkRateLimit(`files:upload:${caller.uid}`, 20, 60_000)) {
      req.resume();
      res.status(429).json({ error: 'Límite de carga alcanzado. Intenta nuevamente en unos segundos.' });
      return;
    }

    if (!req.is('multipart/form-data')) {
      req.resume();
      res.status(415).json({
        error: 'Se requiere multipart/form-data (streaming) para cargar archivos clínicos.',
        code: 'MULTIPART_REQUIRED',
      });
      return;
    }

    let parsed: ParsedMultipartUpload;
    try {
      parsed = await parseClinicalMultipartStream(req, deps.sanitizeText);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'INVALID_MULTIPART_PAYLOAD';
      res.status(400).json({
        error:
          message === 'TOO_MANY_MULTIPART_FIELDS'
            ? 'Demasiados campos en el formulario multipart.'
            : 'Cuerpo multipart/form-data inválido o incompleto.',
        code: 'INVALID_MULTIPART_PAYLOAD',
      });
      return;
    }

    if (parsed.fileTooLarge) {
      res.status(413).json({
        error: 'El archivo excede el límite máximo de 10 MB para archivos clínicos.',
        code: 'FILE_TOO_LARGE',
      });
      return;
    }

    if (parsed.tooManyFiles) {
      res.status(400).json({
        error: 'Solo se permite cargar un archivo clínico por solicitud.',
        code: 'TOO_MANY_FILES',
      });
      return;
    }

    const clinicId = deps.sanitizeText(parsed.fields.clinicId, 128);
    const branchId = deps.sanitizeText(parsed.fields.branchId || 'main', 128) || 'main';
    const petId = deps.sanitizeText(parsed.fields.petId, 128);
    const fileName = deps.sanitizeText(parsed.fields.fileName || parsed.originalFileName, 180);
    const declaredMimeType = deps.sanitizeText(
      parsed.fields.mimeType || parsed.declaredMimeType,
      100
    );
    const accessScope =
      parsed.fields.accessScope === 'clinic_only' ||
      parsed.fields.accessScope === 'clinic_and_authorized_owner'
        ? (parsed.fields.accessScope as ClinicalFileAccessScope)
        : undefined;
    const linkedOpId = parsed.fields.linkedOpId
      ? deps.sanitizeText(parsed.fields.linkedOpId, 128)
      : undefined;
    const linkedOpType = parsed.fields.linkedOpType
      ? (deps.sanitizeText(parsed.fields.linkedOpType, 64) as
          | ClinicVetOpType
          | 'owner_document'
          | 'pet_document')
      : undefined;

    if (!clinicId || !petId || !fileName || !parsed.hasFilePart) {
      res.status(400).json({
        error: 'Se requieren clinicId, petId, fileName y archivo multipart.',
        code: 'MISSING_UPLOAD_FIELDS',
      });
      return;
    }

    try {
      const metadata = await getService().uploadClinicalFile({
        caller,
        clinicId,
        branchId,
        petId,
        originalFileName: fileName,
        declaredMimeType,
        buffer: parsed.buffer,
        accessScope,
        linkedOpId,
        linkedOpType,
      });
      res.status(201).json({ file: metadata });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/clinical', async (req, res) => {
    const caller = await authenticate(req, res);
    if (!caller) return;
    if (!deps.checkRateLimit(`files:list:${caller.uid}`, 60, 60_000)) {
      res.status(429).json({ error: 'Límite de consultas alcanzado.' });
      return;
    }

    const petId = deps.sanitizeText(req.query.petId, 128);
    const clinicId = deps.sanitizeText(req.query.clinicId, 128);
    const branchId = deps.sanitizeText(req.query.branchId, 128);

    try {
      if (req.query.view === 'published_lab_results') {
        const files = await getService().listPublishedLabResults({ caller, petId });
        res.json({ files });
        return;
      }
      const files = await getService().listClinicalFiles({
        caller,
        petId,
        clinicId: clinicId || undefined,
        branchId: branchId || undefined,
      });
      res.json({ files });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.get('/clinical/:fileId/download', async (req, res) => {
    const caller = await authenticate(req, res);
    if (!caller) return;
    if (!deps.checkRateLimit(`files:download:${caller.uid}`, 60, 60_000)) {
      res.status(429).json({ error: 'Límite de descargas alcanzado.' });
      return;
    }

    const fileId = deps.sanitizeText(req.params.fileId, 128);
    const clinicId = deps.sanitizeText(req.query.clinicId, 128);
    const branchId = deps.sanitizeText(req.query.branchId, 128);
    const preferSignedUrl = req.query.mode === 'signed-url';
    const rawTtl = Number(req.query.ttlSeconds);
    const ttlSeconds = Number.isFinite(rawTtl) ? Math.min(Math.max(Math.floor(rawTtl), 30), 600) : 180;

    try {
      const result = await getService().getClinicalFileDownload({
        caller,
        fileId,
        clinicId: clinicId || undefined,
        branchId: branchId || undefined,
        preferSignedUrl,
        ttlSeconds,
        ...(req.query.view === 'published_lab_results'
          ? { publishedLabPetId: deps.sanitizeText(req.query.petId, 128) }
          : {}),
      });

      if (result.deliveryMode === 'signed_url' && result.signedUrl) {
        res.json({
          deliveryMode: 'signed_url',
          signedUrl: result.signedUrl,
          expiresAtIso: result.expiresAtIso,
          file: result.metadata,
        });
        return;
      }

      const safeFileName = result.metadata.originalFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Type', result.metadata.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('X-File-Checksum-Sha256', result.metadata.checksum);
      res.status(200).send(result.buffer);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.delete('/clinical/:fileId', async (req, res) => {
    const caller = await authenticate(req, res);
    if (!caller) return;
    if (!deps.checkRateLimit(`files:delete:${caller.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Límite de eliminaciones alcanzado.' });
      return;
    }

    const fileId = deps.sanitizeText(req.params.fileId, 128);
    const clinicId = deps.sanitizeText(req.query.clinicId || req.body?.clinicId, 128);
    const branchId = deps.sanitizeText(req.query.branchId || req.body?.branchId, 128);
    if (!clinicId) {
      res.status(400).json({ error: 'clinicId requerido para eliminar el archivo.', code: 'CLINIC_ID_REQUIRED' });
      return;
    }

    try {
      const deleted = await getService().deleteClinicalFile({
        caller,
        fileId,
        clinicId,
        branchId: branchId || undefined,
      });
      res.json({ deleted });
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/clinical/relink-provisional', async (req, res) => {
    const caller = await authenticate(req, res);
    if (!caller) return;
    if (!deps.checkRateLimit(`files:relink:${caller.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Límite de solicitudes alcanzado.' });
      return;
    }

    const clinicId = deps.sanitizeText(req.body?.clinicId, 128);
    const branchId = deps.sanitizeText(req.body?.branchId || 'main', 128);
    const provisionalId = deps.sanitizeText(req.body?.provisionalId, 128);
    const targetPetId = deps.sanitizeText(req.body?.targetPetId, 128);

    if (!clinicId || !provisionalId || !targetPetId) {
      res.status(400).json({ error: 'clinicId, provisionalId y targetPetId son obligatorios.' });
      return;
    }

    try {
      const result = await getService().relinkProvisionalFiles({
        caller,
        clinicId,
        branchId,
        provisionalId,
        targetPetId,
      });
      res.json(result);
    } catch (err) {
      handleError(res, err);
    }
  });

  router.post('/clinical/migrate-legacy', async (req, res) => {
    const caller = await authenticate(req, res);
    if (!caller) return;
    if (!deps.checkRateLimit(`files:migrate:${caller.uid}`, 10, 60_000)) {
      res.status(429).json({ error: 'Límite de migración alcanzado.' });
      return;
    }

    const clinicId = deps.sanitizeText(req.body?.clinicId, 128);
    const branchId = deps.sanitizeText(req.body?.branchId || 'main', 128);
    if (!clinicId) {
      res.status(400).json({ error: 'clinicId requerido para migrar archivos heredados.' });
      return;
    }

    try {
      const report = await getService().migrateLegacyClinicalFiles({
        caller,
        clinicId,
        branchId,
        dryRun: req.body?.dryRun !== false,
        limit: Number(req.body?.limit) || 50,
      });
      res.json({ report });
    } catch (err) {
      handleError(res, err);
    }
  });

  return router;
}
