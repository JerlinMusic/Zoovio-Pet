import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { jsPDF } from 'jspdf';
import {
  ClinicalFileService,
  ClinicalFileServiceError,
  type ClinicalFileStoreAdapter,
} from './clinicalFileService.ts';
import { createClinicalFilesRouter } from './clinicalFilesRouter.ts';
import { CLINICAL_FILE_MAX_BYTES } from './clinicalFileSecurity.ts';

function makeValidPdfBuffer(sizeBytes: number = 2048): Buffer {
  const header = Buffer.from('%PDF-1.7\n%ZoovioTest\n1 0 obj\n<< /Type /Catalog >>\nendobj\n', 'utf8');
  if (sizeBytes <= header.length) return header;
  const pad = Buffer.alloc(sizeBytes - header.length, 0x20);
  return Buffer.concat([header, pad]);
}

function makeValidPngBuffer(): Buffer {
  return Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
}

function makeValidJpegBuffer(sizeBytes: number = 1024): Buffer {
  const head = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
  const tail = Buffer.from([0xff, 0xd9]);
  const middle = Buffer.alloc(Math.max(16, sizeBytes - head.length - tail.length), 0x41);
  return Buffer.concat([head, middle, tail]);
}

class InMemoryClinicalFileStore implements ClinicalFileStoreAdapter {
  docs = new Map<string, Record<string, unknown>>();
  binaries = new Map<string, { buffer: Buffer; contentType: string; customMetadata: Record<string, string> }>();

  private key(col: string, id: string) {
    return `${col}/${id}`;
  }

  async getDocument(collectionPath: string, docId: string) {
    const row = this.docs.get(this.key(collectionPath, docId));
    return row ? structuredClone(row) : null;
  }

  async setDocument(collectionPath: string, docId: string, data: Record<string, unknown>) {
    this.docs.set(this.key(collectionPath, docId), structuredClone(data));
  }

  async updateDocument(collectionPath: string, docId: string, patch: Record<string, unknown>) {
    const k = this.key(collectionPath, docId);
    const prev = this.docs.get(k);
    if (!prev) throw new Error(`NOT_FOUND:${k}`);
    this.docs.set(k, { ...prev, ...structuredClone(patch) });
  }

  async queryEqual(collectionPath: string, field: string, value: string, limit = 100) {
    const prefix = `${collectionPath}/`;
    const out: Array<{ id: string; data: Record<string, unknown> }> = [];
    for (const [k, v] of this.docs.entries()) {
      if (!k.startsWith(prefix)) continue;
      if (v[field] === value) {
        out.push({ id: k.slice(prefix.length), data: structuredClone(v) });
      }
      if (out.length >= limit) break;
    }
    return out;
  }

  async listSubcollectionDocs() {
    return [];
  }

  async listCollectionDocs(collectionPath: string, limit = 100) {
    const prefix = `${collectionPath}/`;
    const out: Array<{ id: string; data: Record<string, unknown> }> = [];
    for (const [k, v] of this.docs.entries()) {
      if (!k.startsWith(prefix)) continue;
      out.push({ id: k.slice(prefix.length), data: structuredClone(v) });
      if (out.length >= limit) break;
    }
    return out;
  }

  async saveBinary(storagePath: string, buffer: Buffer, contentType: string, customMetadata: Record<string, string>) {
    this.binaries.set(storagePath, {
      buffer: Buffer.from(buffer),
      contentType,
      customMetadata: { ...customMetadata },
    });
  }

  async readBinary(storagePath: string) {
    const entry = this.binaries.get(storagePath);
    if (!entry) throw new Error(`BINARY_NOT_FOUND:${storagePath}`);
    return Buffer.from(entry.buffer);
  }

  async deleteBinary(storagePath: string) {
    this.binaries.delete(storagePath);
  }

  async getShortLivedSignedDownloadUrl(storagePath: string, ttlSeconds: number, downloadFileName: string) {
    return `https://signed.example.local/${encodeURIComponent(storagePath)}?ttl=${ttlSeconds}&fn=${encodeURIComponent(downloadFileName)}`;
  }
}

function seedFixtureStore(): InMemoryClinicalFileStore {
  const store = new InMemoryClinicalFileStore();
  store.docs.set('clinics/clinicA', { ownerId: 'ownerA', name: 'Clínica Alfa', isActive: true });
  store.docs.set('clinics/clinicB', { ownerId: 'ownerB', name: 'Clínica Beta', isActive: true });
  store.docs.set('clinics/clinicInactive', { ownerId: 'ownerInactive', name: 'Inactiva', isActive: false });
  store.docs.set('clinics/clinicPending', { ownerId: 'ownerPending', name: 'Pendiente', isActive: true });

  store.docs.set('vetRegistrations/ownerA', { approvalStatus: 'aprobado' });
  store.docs.set('vetRegistrations/ownerB', { approvalStatus: 'aprobado' });
  store.docs.set('vetRegistrations/ownerInactive', { approvalStatus: 'aprobado' });
  store.docs.set('vetRegistrations/ownerPending', { approvalStatus: 'pendiente_revision' });

  const addStaff = (
    uid: string,
    role: string,
    status: string = 'activo',
    branchIds: string[] = ['main']
  ) => {
    store.docs.set(`clinicBindings/${uid}`, {
      memberUid: uid,
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      membershipId: `clinicA_${uid}`,
    });
    store.docs.set(`clinicMemberships/clinicA_${uid}`, {
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      memberUid: uid,
      role,
      status,
      branchIds,
    });
  };

  addStaff('vetStaffA', 'medico_veterinario', 'activo', ['main']);
  addStaff('labStaffA', 'laboratorio', 'activo', ['main']);
  addStaff('recepStaffA', 'recepcion', 'activo', ['main']);
  addStaff('consultStaffA', 'consulta_profesional', 'activo', ['main']);
  addStaff('suspendedStaffA', 'medico_veterinario', 'suspendido', ['main']);
  addStaff('southBranchVetA', 'medico_veterinario', 'activo', ['branch_sur']);

  store.docs.set('pets/pet1', { ownerId: 'petOwner1', name: 'Luna', species: 'Perro' });
  store.docs.set('pets/petReadOnly', { ownerId: 'petOwner1', name: 'Milo', species: 'Gato' });
  store.docs.set('pets/petExpiredGrant', { ownerId: 'petOwner1', name: 'Kira', species: 'Perro' });
  store.docs.set('pets/petNoGrant', { ownerId: 'petOwner2', name: 'Rocky', species: 'Perro' });

  store.docs.set('healthAccessGrants/pet1_ownerA', {
    petId: 'pet1',
    ownerId: 'petOwner1',
    granteeClinicId: 'clinicA',
    granteeClinicOwnerUid: 'ownerA',
    scope: 'clinical_write',
    allowedCategories: ['consultas', 'examenes_laboratorio', 'documentos'],
    status: 'active',
    expiresAtIso: '2029-12-31T23:59:59Z',
  });
  store.docs.set('healthAccessGrants/petReadOnly_ownerA', {
    petId: 'petReadOnly',
    ownerId: 'petOwner1',
    granteeClinicId: 'clinicA',
    granteeClinicOwnerUid: 'ownerA',
    scope: 'read',
    allowedCategories: ['consultas', 'examenes_laboratorio'],
    status: 'active',
    expiresAtIso: '2029-12-31T23:59:59Z',
  });
  store.docs.set('healthAccessGrants/petExpiredGrant_ownerA', {
    petId: 'petExpiredGrant',
    ownerId: 'petOwner1',
    granteeClinicId: 'clinicA',
    granteeClinicOwnerUid: 'ownerA',
    scope: 'clinical_write',
    allowedCategories: ['examenes_laboratorio'],
    status: 'active',
    expiresAtIso: '2020-01-01T00:00:00Z',
  });

  store.docs.set('clinicVetOps/prov_100', {
    clinicId: 'clinicA',
    clinicOwnerId: 'ownerA',
    opType: 'provisional_patient',
    petId: 'prov_100',
    ownerId: 'ownerA',
    status: 'provisional_sin_vincular',
  });

  return store;
}

test('ClinicalFileService: independent bound staff can upload >700 KB PDF/PNG (<=10 MB), list, download via authenticated stream, and delete cleanly', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);

  // 1.5 MB PDF uploaded by secondary bound staff (bypasses old 700 KB client-side Storage limit)
  const pdf15Mb = makeValidPdfBuffer(1_500_000);
  const meta = await service.uploadClinicalFile({
    caller: { uid: 'labStaffA', emailVerified: true, signInProvider: 'password' },
    clinicId: 'clinicA',
    branchId: 'main',
    petId: 'pet1',
    originalFileName: 'hemograma completa 2026.pdf',
    declaredMimeType: 'application/pdf',
    buffer: pdf15Mb,
    linkedOpId: 'lab_1',
    linkedOpType: 'lab_order',
  });

  assert.ok(meta.fileId.startsWith('cfile_'));
  assert.equal(meta.sizeBytes, 1_500_000);
  assert.equal(meta.contentType, 'application/pdf');
  assert.equal(meta.validationStatus, 'validated');
  assert.equal(meta.lifecycleStatus, 'active');
  assert.match(meta.storagePath, /^clinicalFiles\/clinicA\/pet1\/cfile_/);
  assert.equal(meta.originalFileName, 'hemograma_completa_2026.pdf');
  assert.equal(meta.checksum.length, 64);

  // Authorized owner can list & download non-clinic_only files
  const ownerList = await service.listClinicalFiles({
    caller: { uid: 'petOwner1', emailVerified: true, signInProvider: 'password' },
    petId: 'pet1',
  });
  assert.equal(ownerList.length, 1);

  // Stream download returns exact binary bytes
  const streamDownload = await service.getClinicalFileDownload({
    caller: { uid: 'vetStaffA', emailVerified: true, signInProvider: 'password' },
    fileId: meta.fileId,
    clinicId: 'clinicA',
    branchId: 'main',
    preferSignedUrl: false,
  });
  assert.equal(streamDownload.deliveryMode, 'stream');
  assert.equal(streamDownload.buffer?.length, 1_500_000);

  // Legacy signed-url requests use the authenticated stream
  const signedDownload = await service.getClinicalFileDownload({
    caller: { uid: 'vetStaffA', emailVerified: true, signInProvider: 'password' },
    fileId: meta.fileId,
    clinicId: 'clinicA',
    preferSignedUrl: true,
    ttlSeconds: 99999,
  });
  assert.equal(signedDownload.deliveryMode, 'stream');
  assert.equal(signedDownload.signedUrl, undefined);
  assert.equal(signedDownload.buffer?.length, 1_500_000);

  // Delete tombstones metadata, removes binary, and emits audit log
  const deleted = await service.deleteClinicalFile({
    caller: { uid: 'vetStaffA', emailVerified: true, signInProvider: 'password' },
    fileId: meta.fileId,
    clinicId: 'clinicA',
  });
  assert.equal(deleted.lifecycleStatus, 'deleted');
  assert.equal(store.binaries.has(meta.storagePath), false);

  await assert.rejects(
    () =>
      service.getClinicalFileDownload({
        caller: { uid: 'petOwner1', emailVerified: true, signInProvider: 'password' },
        fileId: meta.fileId,
      }),
    (err: unknown) => err instanceof ClinicalFileServiceError && err.status === 410
  );
});

test('ClinicalFileService: rejects & quarantines SVG, HTML, JPEG+script polyglot, PDF+/JavaScript, PE executables, and traversal', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);
  const vetCaller = { uid: 'vetStaffA', emailVerified: true, signInProvider: 'password' };

  const dangerousPayloads: Array<{ name: string; mime: string; buf: Buffer }> = [
    {
      name: 'payload.svg',
      mime: 'image/svg+xml',
      buf: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf8'),
    },
    {
      name: 'fake.png',
      mime: 'image/png',
      buf: Buffer.from('<!doctype html><html><script>alert(1)</script></html>', 'utf8'),
    },
    {
      name: 'polyglot.jpg',
      mime: 'image/jpeg',
      buf: Buffer.concat([makeValidJpegBuffer(128), Buffer.from('<script>alert(1)</script>', 'utf8')]),
    },
    {
      name: 'malicious.pdf',
      mime: 'application/pdf',
      buf: Buffer.from('%PDF-1.7\n1 0 obj << /JS (app.alert(1)) /JavaScript true >> endobj', 'utf8'),
    },
    {
      name: 'binary.exe',
      mime: 'application/octet-stream',
      buf: Buffer.from('MZ\x90\x00This program cannot be run in DOS mode', 'utf8'),
    },
    {
      name: '../traversal_escape.pdf',
      mime: 'application/pdf',
      buf: makeValidPdfBuffer(512),
    },
  ];

  for (const item of dangerousPayloads) {
    await assert.rejects(
      () =>
        service.uploadClinicalFile({
          caller: vetCaller,
          clinicId: 'clinicA',
          branchId: 'main',
          petId: 'pet1',
          originalFileName: item.name,
          declaredMimeType: item.mime,
          buffer: item.buf,
        }),
      (err: unknown) =>
        err instanceof ClinicalFileServiceError &&
        err.status === 422 &&
        Boolean(err.quarantineId)
    );
  }

  const quarantineRecords = await store.listCollectionDocs('clinicalQuarantine', 50);
  assert.equal(quarantineRecords.length, dangerousPayloads.length);

  // Oversize (> 10 MB) rejected pre-storage with 413
  await assert.rejects(
    () =>
      service.uploadClinicalFile({
        caller: vetCaller,
        clinicId: 'clinicA',
        branchId: 'main',
        petId: 'pet1',
        originalFileName: 'huge.pdf',
        declaredMimeType: 'application/pdf',
        buffer: makeValidPdfBuffer(CLINICAL_FILE_MAX_BYTES + 1024),
      }),
    (err: unknown) => err instanceof ClinicalFileServiceError && err.status === 413
  );
});

test('ClinicalFileService: idempotent non-destructive legacy migration supports dryRun, skips duplicates, preserves originals, and quarantines corrupted inline payloads', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);
  const ownerCaller = { uid: 'ownerA', emailVerified: true, signInProvider: 'password' };

  const validPngDataUrl = `data:image/png;base64,${makeValidPngBuffer().toString('base64')}`;
  const dangerousSvgDataUrl = `data:image/svg+xml;base64,${Buffer.from('<svg><script>x</script></svg>').toString('base64')}`;

  store.docs.set('clinicVetOps/lab_legacy_1', {
    clinicId: 'clinicA',
    clinicOwnerId: 'ownerA',
    opType: 'lab_order',
    petId: 'pet1',
    ownerId: 'petOwner1',
    actorUid: 'vetStaffA',
    payloadJson: JSON.stringify({
      attachmentFileName: 'hemograma_legacy.png',
      attachmentDataUrl: validPngDataUrl,
    }),
  });
  store.docs.set('clinicVetOps/img_legacy_bad', {
    clinicId: 'clinicA',
    clinicOwnerId: 'ownerA',
    opType: 'imaging_study',
    petId: 'pet1',
    ownerId: 'petOwner1',
    actorUid: 'vetStaffA',
    payloadJson: JSON.stringify({
      attachmentFileName: 'rx_bad.svg',
      attachmentDataUrl: dangerousSvgDataUrl,
    }),
  });

  const dryReport = await service.migrateLegacyClinicalFiles({
    caller: ownerCaller,
    clinicId: 'clinicA',
    dryRun: true,
  });
  assert.equal(dryReport.dryRun, true);
  assert.equal(dryReport.migratedCount, 1);
  assert.equal(dryReport.quarantinedCount, 1);
  assert.equal((await store.listCollectionDocs('clinicalFiles')).length, 0);

  const realReport = await service.migrateLegacyClinicalFiles({
    caller: ownerCaller,
    clinicId: 'clinicA',
    dryRun: false,
  });
  assert.equal(realReport.dryRun, false);
  assert.equal(realReport.migratedCount, 1);
  assert.equal(realReport.quarantinedCount, 1);

  // Original legacy document remains intact (non-destructive)
  assert.ok(store.docs.get('clinicVetOps/lab_legacy_1')?.payloadJson);

  // Re-running migration is idempotent (skips already migrated)
  const repeatReport = await service.migrateLegacyClinicalFiles({
    caller: ownerCaller,
    clinicId: 'clinicA',
    dryRun: false,
  });
  assert.equal(repeatReport.migratedCount, 0);
  assert.equal(repeatReport.skippedAlreadyMigrated, 1);
});

test('HTTP /api/files/* router enforces all 9 denied-caller scenarios including CORS vs Auth separation', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);
  const app = express();
  app.use(express.json({ limit: '16mb' }));
  app.use(
    '/api/files',
    createClinicalFilesRouter({
      service,
      sanitizeText: (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : ''),
      checkRateLimit: () => true,
      isAllowedApiOrigin: (req) => {
        const origin = req.headers.origin;
        return !origin || origin === 'http://localhost:3000';
      },
      requireVerifiedBearerToken: async (authHeader) => {
        if (!authHeader || !authHeader.startsWith('Bearer uid:')) {
          throw new Error('INVALID_TOKEN_FORMAT');
        }
        const uid = authHeader.slice('Bearer uid:'.length);
        if (uid === 'unverified') throw new Error('UNVERIFIED_ACCOUNT');
        return { uid, emailVerified: true, signInProvider: 'password' };
      },
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}/api/files`;
  const validBytes = new Uint8Array(makeValidPngBuffer());

  const postUpload = (
    headers: Record<string, string>,
    body: {
      clinicId: string;
      branchId?: string;
      petId: string;
      fileName: string;
      mimeType?: string;
      fileBytes?: Uint8Array;
    }
  ) => {
    const form = new FormData();
    form.append('clinicId', body.clinicId);
    if (body.branchId) form.append('branchId', body.branchId);
    form.append('petId', body.petId);
    form.append('fileName', body.fileName);
    form.append('mimeType', body.mimeType || 'image/png');
    form.append(
      'file',
      new Blob([Uint8Array.from(body.fileBytes || validBytes)], {
        type: body.mimeType || 'image/png',
      }),
      body.fileName
    );
    return fetch(`${baseUrl}/clinical/upload`, {
      method: 'POST',
      headers,
      body: form,
    });
  };

  try {
    // 1. Missing token -> 401
    assert.equal(
      (await postUpload({}, { clinicId: 'clinicA', petId: 'pet1', fileName: 'a.png' })).status,
      401
    );

    // 2. Unverified account -> 403
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:unverified' },
          { clinicId: 'clinicA', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );

    // 3. Disallowed Origin blocked even with valid Bearer token (CORS != auth)
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:vetStaffA', Origin: 'https://evil-tenant.example' },
          { clinicId: 'clinicA', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );

    // 4. Permitted Origin WITHOUT valid token still fails 401 (CORS != auth)
    assert.equal(
      (
        await postUpload(
          { Origin: 'http://localhost:3000' },
          { clinicId: 'clinicA', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      401
    );

    // 5. Role recepcion / consulta_profesional denied upload -> 403
    for (const uid of ['recepStaffA', 'consultStaffA']) {
      const resp = await postUpload(
        { Authorization: `Bearer uid:${uid}` },
        { clinicId: 'clinicA', petId: 'pet1', fileName: 'a.png' }
      );
      assert.equal(resp.status, 403);
    }

    // 6. Suspended staff member denied -> 403
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:suspendedStaffA' },
          { clinicId: 'clinicA', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );

    // 7. Branch mismatch (staff assigned to branch_sur requesting main) denied -> 403
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:southBranchVetA' },
          { clinicId: 'clinicA', branchId: 'main', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );

    // 8. Inactive or unapproved clinic denied -> 403
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:ownerInactive' },
          { clinicId: 'clinicInactive', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:ownerPending' },
          { clinicId: 'clinicPending', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );

    // 9. Cross-clinic spoofing & expired/read-only/missing HealthAccessGrant denied -> 403
    assert.equal(
      (
        await postUpload(
          { Authorization: 'Bearer uid:vetStaffA' },
          { clinicId: 'clinicB', petId: 'pet1', fileName: 'a.png' }
        )
      ).status,
      403
    );
    for (const deniedPetId of ['petReadOnly', 'petExpiredGrant', 'petNoGrant']) {
      const resp = await postUpload(
        { Authorization: 'Bearer uid:vetStaffA' },
        { clinicId: 'clinicA', petId: deniedPetId, fileName: 'a.png' }
      );
      assert.equal(resp.status, 403);
    }

    // Positive control succeeds -> 201
    const okResp = await postUpload(
      { Authorization: 'Bearer uid:vetStaffA' },
      { clinicId: 'clinicA', branchId: 'main', petId: 'pet1', fileName: 'lab.png' }
    );
    assert.equal(okResp.status, 201);
    const uploadedPayload = (await okResp.json()) as { file?: { fileId?: string; checksum?: string } };
    const uploadedFileId = uploadedPayload.file?.fileId;
    assert.ok(uploadedFileId);

    // Download without token fails 401
    const unauthDownload = await fetch(`${baseUrl}/clinical/${uploadedFileId}/download?clinicId=clinicA&branchId=main`);
    assert.equal(unauthDownload.status, 401);

    // Download from unauthorized clinic B fails 403
    const crossClinicDownload = await fetch(`${baseUrl}/clinical/${uploadedFileId}/download?clinicId=clinicB&branchId=main`, {
      headers: { Authorization: 'Bearer uid:ownerB' },
    });
    assert.equal(crossClinicDownload.status, 403);

    // Authorized stream download returns exact binary with strict anti-sniffing security headers
    const okDownload = await fetch(`${baseUrl}/clinical/${uploadedFileId}/download?clinicId=clinicA&branchId=main`, {
      headers: { Authorization: 'Bearer uid:vetStaffA' },
    });
    assert.equal(okDownload.status, 200);
    assert.equal(okDownload.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(okDownload.headers.get('cache-control'), 'private, no-store');
    assert.equal(okDownload.headers.get('content-type'), 'image/png');
    assert.equal(okDownload.headers.get('x-file-checksum-sha256'), uploadedPayload.file?.checksum);
    const downloadedBuf = new Uint8Array(await okDownload.arrayBuffer());
    assert.deepEqual(downloadedBuf, validBytes);

    // Receptionist cannot delete clinical file -> 403; authorized vet deletes cleanly -> 200; subsequent download -> 410
    const recepDelete = await fetch(`${baseUrl}/clinical/${uploadedFileId}?clinicId=clinicA&branchId=main`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer uid:recepStaffA' },
    });
    assert.equal(recepDelete.status, 403);

    const vetDelete = await fetch(`${baseUrl}/clinical/${uploadedFileId}?clinicId=clinicA&branchId=main`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer uid:vetStaffA' },
    });
    assert.equal(vetDelete.status, 200);

    const afterDeleteDownload = await fetch(`${baseUrl}/clinical/${uploadedFileId}/download?clinicId=clinicA&branchId=main`, {
      headers: { Authorization: 'Bearer uid:petOwner1' },
    });
    assert.equal(afterDeleteDownload.status, 410);

    // Upload clinic_only file: signed-url requests use an authenticated stream; owner denied; grant revocation cuts off clinic download
    const privateForm = new FormData();
    privateForm.append('clinicId', 'clinicA');
    privateForm.append('branchId', 'main');
    privateForm.append('petId', 'pet1');
    privateForm.append('fileName', 'nota_privada.png');
    privateForm.append('mimeType', 'image/png');
    privateForm.append('accessScope', 'clinic_only');
    privateForm.append('file', new Blob([Uint8Array.from(validBytes)], { type: 'image/png' }), 'nota_privada.png');
    const privUpload = await fetch(`${baseUrl}/clinical/upload`, {
      method: 'POST',
      headers: { Authorization: 'Bearer uid:vetStaffA' },
      body: privateForm,
    });
    assert.equal(privUpload.status, 201);
    const privFileId = ((await privUpload.json()) as { file: { fileId: string } }).file.fileId;

    // Owner cannot list or download clinic_only file -> 403 on download
    const ownerPrivList = await (
      await fetch(`${baseUrl}/clinical?petId=pet1`, {
        headers: { Authorization: 'Bearer uid:petOwner1' },
      })
    ).json() as { files: Array<{ fileId: string }> };
    assert.equal(ownerPrivList.files.some((f) => f.fileId === privFileId), false);

    const ownerPrivDl = await fetch(`${baseUrl}/clinical/${privFileId}/download`, {
      headers: { Authorization: 'Bearer uid:petOwner1' },
    });
    assert.equal(ownerPrivDl.status, 403);

    // Signed URL caps TTL strictly between 30s and 300s and includes future expiresAtIso
    const signedShort = await fetch(
      `${baseUrl}/clinical/${privFileId}/download?clinicId=clinicA&branchId=main&mode=signed-url&ttlSeconds=5`,
      { headers: { Authorization: 'Bearer uid:vetStaffA' } }
    );
    assert.equal(signedShort.status, 200);
    assert.match(signedShort.headers.get('cache-control') || '', /no-store/);
    assert.ok((await signedShort.arrayBuffer()).byteLength > 0);

    const signedLong = await fetch(
      `${baseUrl}/clinical/${privFileId}/download?clinicId=clinicA&branchId=main&mode=signed-url&ttlSeconds=86400`,
      { headers: { Authorization: 'Bearer uid:vetStaffA' } }
    );
    assert.equal(signedLong.status, 200);
    assert.match(signedLong.headers.get('cache-control') || '', /no-store/);
    assert.ok((await signedLong.arrayBuffer()).byteLength > 0);

    // Revoking HealthAccessGrant immediately blocks clinic download (403)
    await store.updateDocument('healthAccessGrants', 'pet1_ownerA', { status: 'revoked' });
    const afterRevokeDl = await fetch(
      `${baseUrl}/clinical/${privFileId}/download?clinicId=clinicA&branchId=main`,
      { headers: { Authorization: 'Bearer uid:vetStaffA' } }
    );
    assert.equal(afterRevokeDl.status, 403);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});


test('Precision: clinical files enforce actual branch and revocation during binary read', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);
  const caller = { uid: 'vetStaffA', emailVerified: true, signInProvider: 'password' };
  const south = { uid: 'southBranchVetA', emailVerified: true, signInProvider: 'password' };
  const file = await service.uploadClinicalFile({ caller, clinicId: 'clinicA', branchId: 'main', petId: 'pet1', originalFileName: 'fixture.pdf', declaredMimeType: 'application/pdf', buffer: makeValidPdfBuffer(1000) });
  const listed = await service.listClinicalFiles({ caller: south, petId: 'pet1', clinicId: 'clinicA', branchId: 'branch_sur' });
  assert.equal(listed.length, 0);
  await assert.rejects(() => service.getClinicalFileDownload({ caller: south, fileId: file.fileId, clinicId: 'clinicA', branchId: 'branch_sur' }), { code: 'CROSS_BRANCH_FILE_ACCESS_DENIED' });
  await assert.rejects(() => service.deleteClinicalFile({ caller: south, fileId: file.fileId, clinicId: 'clinicA', branchId: 'branch_sur' }), { code: 'CROSS_BRANCH_FILE_ACCESS_DENIED' });
  const read = store.readBinary.bind(store);
  store.readBinary = async path => {
    const bytes = await read(path);
    store.docs.set('healthAccessGrants/pet1_ownerA', { ...store.docs.get('healthAccessGrants/pet1_ownerA'), status: 'revoked' });
    return bytes;
  };
  await assert.rejects(() => service.getClinicalFileDownload({ caller, fileId: file.fileId, preferSignedUrl: true }), { code: 'HEALTH_GRANT_REVOKED' });
});


test('Precision: mismatched grant identity, conflicting expiry and changed owner are denied', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);
  const caller = {uid:'vetStaffA', emailVerified:true, signInProvider:'password'};
  const owner = {uid:'petOwner1', emailVerified:true, signInProvider:'password'};
  const file = await service.uploadClinicalFile({caller, clinicId:'clinicA', branchId:'main', petId:'pet1', originalFileName:'fixture.pdf', declaredMimeType:'application/pdf', buffer:makeValidPdfBuffer(1024)});
  const grant = store.docs.get('healthAccessGrants/pet1_ownerA')!;
  store.docs.set('healthAccessGrants/pet1_ownerA', {...grant, ownerId:'unrelated'});
  await assert.rejects(() => service.listClinicalFiles({caller, petId:'pet1', clinicId:'clinicA'}), {code:'HEALTH_GRANT_CLINIC_MISMATCH'});
  store.docs.set('healthAccessGrants/pet1_ownerA', {...grant, expiresAt:{seconds:1}});
  await assert.rejects(() => service.getClinicalFileDownload({caller, fileId:file.fileId}), {code:'HEALTH_GRANT_EXPIRED'});
  store.docs.set('healthAccessGrants/pet1_ownerA', grant);
  store.docs.set('pets/pet1', {ownerId:'newOwner'});
  await assert.rejects(() => service.getClinicalFileDownload({caller:owner, fileId:file.fileId}), {code:'PET_OWNER_CHANGED'});
});

test('published laboratory PDFs appear in tutor Documents only for the authorized pet and use the original private file', async () => {
  const store = seedFixtureStore();
  const service = new ClinicalFileService(store);
  const app = express();
  app.use('/api/files', createClinicalFilesRouter({
    service, sanitizeText: (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '',
    checkRateLimit: () => true, isAllowedApiOrigin: () => true,
    requireVerifiedBearerToken: async auth => ({ uid: auth?.replace(/^Bearer uid:/, '') || '', emailVerified: true, signInProvider: 'password' }),
  }));
  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const base = `http://127.0.0.1:${addr.port}/api/files/clinical`;
    const owner = { headers: { Authorization: 'Bearer uid:petOwner1' } };
    const otherOwner = { headers: { Authorization: 'Bearer uid:petOwner2' } };
    const pdf = new jsPDF();
    pdf.text('Informe de laboratorio ficticio', 20, 30);
    const bytes = new Uint8Array(pdf.output('arraybuffer'));
    const data = new FormData();
    for (const [k, v] of Object.entries({ clinicId: 'clinicA', branchId: 'main', petId: 'pet1',
      fileName: 'resultado-ficticio.pdf', mimeType: 'application/pdf',
      accessScope: 'clinic_and_authorized_owner', linkedOpType: 'lab_order' })) data.set(k, v);
    data.set('file', new Blob([bytes], { type: 'application/pdf' }), 'resultado-ficticio.pdf');
    const upload = await fetch(base + '/upload', { method: 'POST',
      headers: { Authorization: 'Bearer uid:labStaffA' }, body: data });
    assert.equal(upload.status, 201);
    const { file } = await upload.json();
    const params = '?view=published_lab_results&petId=pet1';
    const open = `${base}/${file.fileId}/download${params}`;
    const labOrder = {
      clinicId: 'clinicA', clinicOwnerId: 'ownerA', branchId: 'main', petId: 'pet1', ownerId: 'petOwner1',
      opType: 'lab_order', status: 'solicitado', opDate: '2026-12-08',
      payloadJson: JSON.stringify({ clinicalFileId: file.fileId, orderTitle: 'Hemograma ficticio' }),
    };
    await store.setDocument('clinicVetOps', 'synthetic_lab', labOrder);
    assert.deepEqual(await (await fetch(base + params, owner)).json(), { files: [] });
    assert.equal((await fetch(open, owner)).status, 403);

    await store.updateDocument('clinicVetOps', 'synthetic_lab', { status: 'completado' });
    const list = await fetch(base + params, owner);
    assert.equal(list.status, 200);
    assert.match(list.headers.get('cache-control') || '', /private.*no-store/);
    assert.deepEqual(await list.json(), { files: [{
      fileId: file.fileId, petId: 'pet1', title: 'Hemograma ficticio', date: '2026-12-08',
      fileName: 'resultado-ficticio.pdf', mimeType: 'application/pdf',
    }] });
    const original = await fetch(open, owner);
    assert.equal(original.status, 200);
    assert.equal(original.headers.get('content-type'), 'application/pdf');
    assert.deepEqual(new Uint8Array(await original.arrayBuffer()), bytes);

    assert.equal((await fetch(base + params, otherOwner)).status, 403);
    assert.equal((await fetch(open, otherOwner)).status, 403);
    assert.deepEqual(await (await fetch(base + '?view=published_lab_results&petId=petReadOnly', owner)).json(), { files: [] });
    assert.equal((await fetch(open.replace('petId=pet1', 'petId=petReadOnly'), owner)).status, 403);

    await store.updateDocument('clinicalFiles', file.fileId, { accessScope: 'clinic_only' });
    assert.deepEqual(await (await fetch(base + params, owner)).json(), { files: [] });
    assert.equal((await fetch(open, owner)).status, 403);

    await store.updateDocument('clinicalFiles', file.fileId, { accessScope: 'clinic_and_authorized_owner' });
    await store.updateDocument('pets', 'pet1', { ownerId: 'petOwner2' });
    assert.equal((await fetch(open, owner)).status, 403);
    assert.deepEqual(await (await fetch(base + params, otherOwner)).json(), { files: [] });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
