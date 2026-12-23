import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import express from 'express';
import { jsPDF } from 'jspdf';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { ref, uploadBytes, getBytes } from 'firebase/storage';
import { Timestamp } from 'firebase-admin/firestore';

const PROJECT_ID = 'zoovio-vet-rules-ci-test';
const STORAGE_RULES_PATH = path.resolve(process.cwd(), 'storage.rules');
const BUCKET_NAME = `${PROJECT_ID}.firebasestorage.app`;

process.env.FIREBASE_PROJECT_ID = PROJECT_ID;
process.env.FIRESTORE_DATABASE_ID =
  process.env.FIRESTORE_DATABASE_ID || 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';
process.env.FIREBASE_STORAGE_BUCKET = BUCKET_NAME;

let storageTestEnv: RulesTestEnvironment;

function makePdfBytes(sizeBytes: number): Uint8Array {
  const header = Buffer.from('%PDF-1.7\n1 0 obj << /Type /Catalog >> endobj\n', 'utf8');
  if (sizeBytes <= header.length) return new Uint8Array(header);
  const pad = Buffer.alloc(sizeBytes - header.length, 0x20);
  return new Uint8Array(Buffer.concat([header, pad]));
}

function makePngBytes(): Uint8Array {
  return new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
}

async function createAuthEmulatorUserAndGetIdToken(params: {
  uid: string;
  email: string;
  password: string;
  emailVerified: boolean;
}): Promise<string> {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  assert.ok(authHost, 'FIREBASE_AUTH_EMULATOR_HOST must be set by Firebase Emulator');

  const { getAdminAuth } = await import('../../src/lib/firebaseAdmin.ts');
  const adminAuth = getAdminAuth();
  try {
    await adminAuth.deleteUser(params.uid);
  } catch {
    // ignore if absent
  }
  await adminAuth.createUser({
    uid: params.uid,
    email: params.email,
    password: params.password,
    emailVerified: params.emailVerified,
  });

  const { getAdminFirestore } = await import('../../src/lib/firebaseAdmin.ts');
  await getAdminFirestore().collection('users').doc(params.uid).set({ uid: params.uid }, {merge:true});
  const signInResp = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: params.email,
        password: params.password,
        returnSecureToken: true,
      }),
    }
  );
  assert.equal(signInResp.status, 200);
  const json = (await signInResp.json()) as { idToken?: string };
  assert.ok(json.idToken);
  return json.idToken;
}

test.before(async () => {
  storageTestEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    storage: {
      rules: fs.readFileSync(STORAGE_RULES_PATH, 'utf8'),
      host: '127.0.0.1',
      port: 9199,
    },
  });
});

test.after(async () => {
  if (storageTestEnv) {
    await storageTestEnv.cleanup();
  }
});

test('Storage Emulator: enforces storage.rules direct-client boundaries, path isolation, size limits, MIME checks, and blocks /clinicalFiles & /quarantine', async () => {
  const ownerCtx = storageTestEnv.authenticatedContext('owner_stor_1', { email_verified: true });
  const otherCtx = storageTestEnv.authenticatedContext('owner_stor_2', { email_verified: true });
  const clinicCtx = storageTestEnv.authenticatedContext('clinic_stor_1', { email_verified: true });
  const unverifiedCtx = storageTestEnv.authenticatedContext('unver_stor_1', { email_verified: false });

  const ownerStorage = ownerCtx.storage(`gs://${BUCKET_NAME}`);
  const otherStorage = otherCtx.storage(`gs://${BUCKET_NAME}`);
  const clinicStorage = clinicCtx.storage(`gs://${BUCKET_NAME}`);
  const unverifiedStorage = unverifiedCtx.storage(`gs://${BUCKET_NAME}`);

  // 1. Valid owner pet photo/doc upload <=5MB succeeds; reading by other user fails
  const petRefOwner = ref(ownerStorage, 'pets/owner_stor_1/pet1/foto.png');
  await assertSucceeds(uploadBytes(petRefOwner, makePngBytes(), { contentType: 'image/png' }));
  await assertSucceeds(getBytes(petRefOwner));
  await assertFails(getBytes(ref(otherStorage, 'pets/owner_stor_1/pet1/foto.png')));

  // 2. Unverified account blocked even on own path
  await assertFails(
    uploadBytes(ref(unverifiedStorage, 'pets/unver_stor_1/pet1/foto.png'), makePngBytes(), {
      contentType: 'image/png',
    })
  );

  // 3. Reject dangerous MIME (SVG / HTML) and path traversal
  await assertFails(
    uploadBytes(
      ref(ownerStorage, 'pets/owner_stor_1/pet1/evil.svg'),
      Buffer.from('<svg><script>alert(1)</script></svg>'),
      { contentType: 'image/svg+xml' }
    )
  );
  await assertFails(
    uploadBytes(
      ref(ownerStorage, 'pets/owner_stor_1/pet1/..hidden.png'),
      makePngBytes(),
      { contentType: 'image/png' }
    )
  );

  // 4. Reject >5MB on /pets, allow up to 10MB on /clinicImaging for clinic owner, reject >10MB
  await assertFails(
    uploadBytes(ref(ownerStorage, 'pets/owner_stor_1/pet1/too_big.pdf'), makePdfBytes(5 * 1024 * 1024 + 512), {
      contentType: 'application/pdf',
    })
  );
  await assertSucceeds(
    uploadBytes(
      ref(clinicStorage, 'clinicImaging/clinic_stor_1/pet1/rx_6mb.pdf'),
      makePdfBytes(6 * 1024 * 1024),
      { contentType: 'application/pdf' }
    )
  );
  await assertFails(
    uploadBytes(
      ref(clinicStorage, 'clinicImaging/clinic_stor_1/pet1/rx_11mb.pdf'),
      makePdfBytes(11 * 1024 * 1024),
      { contentType: 'application/pdf' }
    )
  );

  // 5. Centralized /clinicalFiles/**, /quarantine/**, and legacy /chatAttachments/** strictly forbid direct client reads & writes
  await assertFails(
    uploadBytes(ref(clinicStorage, 'clinicalFiles/clinicA/pet1/direct.pdf'), makePdfBytes(1024), {
      contentType: 'application/pdf',
    })
  );
  await assertFails(
    uploadBytes(ref(ownerStorage, 'quarantine/clinicA/quar1/evil.png'), makePngBytes(), {
      contentType: 'image/png',
    })
  );
  await assertFails(
    uploadBytes(
      ref(ownerStorage, 'chatAttachments/thread1/owner_stor_1/doc.pdf'),
      makePdfBytes(1024),
      { contentType: 'application/pdf' }
    )
  );
});

test('Auth + Firestore + Storage Emulators: real Express + Firebase Admin SDK handles >700KB staff upload, quarantine, stream download, denied callers, provisional relink, delete, and legacy migration', async () => {
  const { getAdminFirestore } = await import('../../src/lib/firebaseAdmin.ts');
  const { createAdminClinicalFileStoreAdapter, createClinicalFilesRouter } = await import(
    '../../src/lib/clinicalFilesRouter.ts'
  );

  const db = getAdminFirestore();

  const ownerClinicUid = 'emu_clinic_owner';
  const staffVetUid = 'emu_staff_vet';
  const staffRecepUid = 'emu_staff_recep';
  const petOwnerUid = 'emu_pet_owner';
  const outsiderUid = 'emu_outsider_vet';

  const [staffVetToken, staffRecepToken, petOwnerToken, outsiderToken, clinicOwnerToken] =
    await Promise.all([
      createAuthEmulatorUserAndGetIdToken({
        uid: staffVetUid,
        email: 'vet.staff@emu.test',
        password: 'Password123!',
        emailVerified: true,
      }),
      createAuthEmulatorUserAndGetIdToken({
        uid: staffRecepUid,
        email: 'recep.staff@emu.test',
        password: 'Password123!',
        emailVerified: true,
      }),
      createAuthEmulatorUserAndGetIdToken({
        uid: petOwnerUid,
        email: 'pet.owner@emu.test',
        password: 'Password123!',
        emailVerified: true,
      }),
      createAuthEmulatorUserAndGetIdToken({
        uid: outsiderUid,
        email: 'outsider@emu.test',
        password: 'Password123!',
        emailVerified: true,
      }),
      createAuthEmulatorUserAndGetIdToken({
        uid: ownerClinicUid,
        email: 'clinic.owner@emu.test',
        password: 'Password123!',
        emailVerified: true,
      }),
    ]);

  // Seed Firestore Emulator via Admin SDK
  await Promise.all([
    db.collection('clinics').doc('emuClinicA').set({
      ownerId: ownerClinicUid,
      name: 'Clínica Piloto Emulador',
      isActive: true,
    }),
    db.collection('vetRegistrations').doc(ownerClinicUid).set({
      approvalStatus: 'aprobado',
    }),
    db.collection('clinicBindings').doc(staffVetUid).set({
      memberUid: staffVetUid,
      clinicId: 'emuClinicA',
      clinicOwnerId: ownerClinicUid,
      membershipId: `emuClinicA_${staffVetUid}`,
    }),
    db.collection('clinicMemberships').doc(`emuClinicA_${staffVetUid}`).set({
      clinicId: 'emuClinicA',
      clinicOwnerId: ownerClinicUid,
      memberUid: staffVetUid,
      role: 'medico_veterinario',
      branchIds: ['main'],
      status: 'activo',
    }),
    db.collection('clinicBindings').doc(staffRecepUid).set({
      memberUid: staffRecepUid,
      clinicId: 'emuClinicA',
      clinicOwnerId: ownerClinicUid,
      membershipId: `emuClinicA_${staffRecepUid}`,
    }),
    db.collection('clinicMemberships').doc(`emuClinicA_${staffRecepUid}`).set({
      clinicId: 'emuClinicA',
      clinicOwnerId: ownerClinicUid,
      memberUid: staffRecepUid,
      role: 'recepcion',
      branchIds: ['main'],
      status: 'activo',
    }),
    db.collection('pets').doc('emuPet1').set({
      ownerId: petOwnerUid,
      name: 'Luna',
      species: 'Perro',
    }),
    db.collection('pets').doc('emuPet2').set({
      ownerId: petOwnerUid,
      name: 'Nébula de prueba',
      species: 'Gato',
    }),
    db.collection('healthAccessGrants').doc(`emuPet1_${ownerClinicUid}`).set({
      petId: 'emuPet1',
      ownerId: petOwnerUid,
      granteeClinicId: 'emuClinicA',
      granteeClinicOwnerUid: ownerClinicUid,
      scope: 'clinical_write',
      allowedCategories: ['consultas', 'examenes_laboratorio', 'documentos'],
      status: 'active',
      expiresAtIso: '2029-12-31T23:59:59Z',
      expiresAt: Timestamp.fromDate(new Date('2029-12-31T23:59:59Z')),
    }),
    db.collection('clinicVetOps').doc('prov_emu_1').set({
      clinicId: 'emuClinicA',
      clinicOwnerId: ownerClinicUid,
      opType: 'provisional_patient',
      petId: 'prov_emu_1',
      ownerId: ownerClinicUid,
      status: 'provisional_sin_vincular',
    }),
    db.collection('clinicVetOps').doc('lab_emu_legacy').set({
      clinicId: 'emuClinicA',
      clinicOwnerId: ownerClinicUid,
      opType: 'lab_order',
      petId: 'emuPet1',
      ownerId: petOwnerUid,
      actorUid: staffVetUid,
      payloadJson: JSON.stringify({
        attachmentFileName: 'legacy_lab.png',
        attachmentDataUrl: `data:image/png;base64,${Buffer.from(makePngBytes()).toString('base64')}`,
      }),
    }),
  ]);

  // Mount real Express router backed by real Admin Firestore + Storage Emulator adapter
  const app = express();
  app.use(
    '/api/files',
    createClinicalFilesRouter({
      service: undefined,
      sanitizeText: (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : ''),
      checkRateLimit: () => true,
      isAllowedApiOrigin: () => true,
      requireVerifiedBearerToken: (await import('../../src/lib/firebaseSession.ts')).requireVerifiedFirebaseBearerToken,
    })
  );
  // Ensure adapter helper compiles & works directly
  void createAdminClinicalFileStoreAdapter;

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const baseUrl = `http://127.0.0.1:${addr.port}/api/files`;

  try {
    // Generate a valid, synthetic PDF large enough to exercise multipart streaming.
    const pdf = new jsPDF({ compress: false });
    pdf.setProperties({ title: 'Hemograma sintético de Zoovio' });
    pdf.setFontSize(9);
    for (let page = 0; page < 200; page++) {
      if (page > 0) pdf.addPage();
      for (let line = 0; line < 44; line++) {
        pdf.text('Hemograma ficticio de prueba: sin datos personales ni resultados de pacientes.', 10, 12 + line * 5);
      }
    }
    const originalPdf = new Uint8Array(pdf.output('arraybuffer'));
    assert.ok(originalPdf.byteLength > 700 * 1024);
    const uploadForm = new FormData();
    uploadForm.append('clinicId', 'emuClinicA');
    uploadForm.append('branchId', 'main');
    uploadForm.append('petId', 'prov_emu_1');
    uploadForm.append('fileName', 'hemograma_1_2mb.pdf');
    uploadForm.append('mimeType', 'application/pdf');
    uploadForm.append(
      'file',
      new Blob([originalPdf], { type: 'application/pdf' }),
      'hemograma_1_2mb.pdf'
    );
    const uploadResp = await fetch(`${baseUrl}/clinical/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${staffVetToken}`,
      },
      body: uploadForm,
    });
    assert.equal(uploadResp.status, 201);
    const uploaded = (await uploadResp.json()) as { file: { fileId: string; sizeBytes: number } };
    assert.equal(uploaded.file.sizeBytes, originalPdf.byteLength);

    // 2. Reception role and outsider denied 403
    const recepForm = new FormData();
    recepForm.append('clinicId', 'emuClinicA');
    recepForm.append('petId', 'emuPet1');
    recepForm.append('fileName', 'x.png');
    recepForm.append('mimeType', 'image/png');
    recepForm.append(
      'file',
      new Blob([Uint8Array.from(makePngBytes())], { type: 'image/png' }),
      'x.png'
    );
    const recepUpload = await fetch(`${baseUrl}/clinical/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffRecepToken}` },
      body: recepForm,
    });
    assert.equal(recepUpload.status, 403);

    const outsiderDownload = await fetch(
      `${baseUrl}/clinical/${uploaded.file.fileId}/download?clinicId=emuClinicA`,
      { headers: { Authorization: `Bearer ${outsiderToken}` } }
    );
    assert.equal(outsiderDownload.status, 403);

    // 3. Quarantine dangerous SVG disguised as PNG -> 422 + clinicalQuarantine persisted in Firestore Emulator
    const quarForm = new FormData();
    quarForm.append('clinicId', 'emuClinicA');
    quarForm.append('petId', 'emuPet1');
    quarForm.append('fileName', 'disguised.png');
    quarForm.append('mimeType', 'image/png');
    quarForm.append(
      'file',
      new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'], {
        type: 'image/png',
      }),
      'disguised.png'
    );
    const quarResp = await fetch(`${baseUrl}/clinical/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${staffVetToken}` },
      body: quarForm,
    });
    assert.equal(quarResp.status, 422);
    const quarJson = (await quarResp.json()) as { quarantineId?: string };
    assert.ok(quarJson.quarantineId);
    const quarSnap = await db.collection('clinicalQuarantine').doc(quarJson.quarantineId).get();
    assert.equal(quarSnap.exists, true);

    // 4. Relink provisional file to ZV-PET emuPet1, then pet owner downloads it via stream
    const relinkResp = await fetch(`${baseUrl}/clinical/relink-provisional`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffVetToken}` },
      body: JSON.stringify({
        clinicId: 'emuClinicA',
        branchId: 'main',
        provisionalId: 'prov_emu_1',
        targetPetId: 'emuPet1',
      }),
    });
    assert.equal(relinkResp.status, 200);
    assert.equal(((await relinkResp.json()) as { relinkedCount: number }).relinkedCount, 1);

    const ownerDl = await fetch(`${baseUrl}/clinical/${uploaded.file.fileId}/download`, {
      headers: { Authorization: `Bearer ${petOwnerToken}` },
    });
    assert.equal(ownerDl.status, 200);
    assert.equal(ownerDl.headers.get('x-content-type-options'), 'nosniff');
    const bytes = new Uint8Array(await ownerDl.arrayBuffer());
    assert.deepEqual(bytes, originalPdf, 'the owner receives the original PDF, byte for byte');

    const staffHeaders = { Authorization: `Bearer ${staffVetToken}` };
    const ownerHeaders = { Authorization: `Bearer ${petOwnerToken}` };
    const [clinicDl, ownerPetFiles, clinicPetFiles, ownerOtherPetFiles, clinicOtherPetFiles] =
      await Promise.all([
        fetch(`${baseUrl}/clinical/${uploaded.file.fileId}/download?clinicId=emuClinicA`, { headers: staffHeaders }),
        fetch(`${baseUrl}/clinical?petId=emuPet1`, { headers: ownerHeaders }),
        fetch(`${baseUrl}/clinical?petId=emuPet1&clinicId=emuClinicA`, { headers: staffHeaders }),
        fetch(`${baseUrl}/clinical?petId=emuPet2`, { headers: ownerHeaders }),
        fetch(`${baseUrl}/clinical?petId=emuPet2&clinicId=emuClinicA`, { headers: staffHeaders }),
      ]);
    assert.equal(clinicDl.status, 200);
    assert.deepEqual(new Uint8Array(await clinicDl.arrayBuffer()), originalPdf, 'the authorized clinic receives the same original PDF');
    for (const listing of [ownerPetFiles, clinicPetFiles]) {
      assert.equal(listing.status, 200);
      const body = (await listing.json()) as { files: { fileId: string; petId: string }[] };
      assert.ok(body.files.some((file) => file.fileId === uploaded.file.fileId && file.petId === 'emuPet1'));
    }
    assert.equal(ownerOtherPetFiles.status, 200);
    assert.deepEqual(await ownerOtherPetFiles.json(), { files: [] }, 'the file does not follow the owner to a different pet');
    assert.equal(clinicOtherPetFiles.status, 403, 'the clinic grant is scoped to just one pet');

    // 5. Legacy migration (dryRun -> real -> idempotent repeat) against real Firestore + Storage Emulator
    const migDry = await fetch(`${baseUrl}/clinical/migrate-legacy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clinicOwnerToken}` },
      body: JSON.stringify({ clinicId: 'emuClinicA', dryRun: true }),
    });
    assert.equal(migDry.status, 200);
    assert.equal(((await migDry.json()) as { report: { migratedCount: number } }).report.migratedCount, 1);

    const migReal = await fetch(`${baseUrl}/clinical/migrate-legacy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clinicOwnerToken}` },
      body: JSON.stringify({ clinicId: 'emuClinicA', dryRun: false }),
    });
    assert.equal(migReal.status, 200);
    assert.equal(((await migReal.json()) as { report: { migratedCount: number } }).report.migratedCount, 1);

    const migRepeat = await fetch(`${baseUrl}/clinical/migrate-legacy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${clinicOwnerToken}` },
      body: JSON.stringify({ clinicId: 'emuClinicA', dryRun: false }),
    });
    assert.equal(migRepeat.status, 200);
    const repeatJson = (await migRepeat.json()) as {
      report: { migratedCount: number; skippedAlreadyMigrated: number };
    };
    assert.equal(repeatJson.report.migratedCount, 0);
    assert.equal(repeatJson.report.skippedAlreadyMigrated, 1);

    // 6. Revoking healthAccessGrant immediately blocks clinic download (403) while owner still retains access, then delete cleans binary
    await db.collection('healthAccessGrants').doc(`emuPet1_${ownerClinicUid}`).update({
      status: 'revoked',
      revokedReason: 'Fin de autorización en piloto',
    });
    const revokedClinicDl = await fetch(
      `${baseUrl}/clinical/${uploaded.file.fileId}/download?clinicId=emuClinicA`,
      { headers: { Authorization: `Bearer ${staffVetToken}` } }
    );
    assert.equal(revokedClinicDl.status, 403);

    // Restore grant temporarily to verify authorized delete
    await db.collection('healthAccessGrants').doc(`emuPet1_${ownerClinicUid}`).update({
      status: 'active',
    });
    const delResp = await fetch(`${baseUrl}/clinical/${uploaded.file.fileId}?clinicId=emuClinicA`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${staffVetToken}` },
    });
    assert.equal(delResp.status, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('Identity: the same still-unexpired ID token is rejected after revocation on both server auth paths', async () => {
  const { getAdminAuth } = await import('../../src/lib/firebaseAdmin.ts');
  const { requireVerifiedFirebaseBearerToken } = await import('../../src/lib/firebaseSession.ts');
  const { requireAuth } = await import('../../src/middleware/auth.ts');
  const auth = getAdminAuth();
  const account = {
    uid: 'emu_revocation_identity',
    email: 'revocation.identity@emu.test',
    password: 'Password123!',
    emailVerified: true,
  };
  const token = await createAuthEmulatorUserAndGetIdToken(account);
  const otherToken = await createAuthEmulatorUserAndGetIdToken({
    ...account, uid: 'emu_identity_other', email: 'identity.other@emu.test',
  });
  const unverifiedToken = await createAuthEmulatorUserAndGetIdToken({
    ...account, uid: 'emu_identity_unverified', email: 'identity.unverified@emu.test', emailVerified: false,
  });
  const app = express();
  app.get('/bearer', async (req, res) => {
    try {
      const caller = await requireVerifiedFirebaseBearerToken(req.headers.authorization);
      res.json({ uid: caller.uid });
    } catch (err) {
      res.sendStatus(err instanceof Error && err.message === 'UNVERIFIED_ACCOUNT' ? 403 : 401);
    }
  });
  app.get('/middleware', requireAuth, (_req, res) => res.sendStatus(200));
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = `http://127.0.0.1:${addr.port}`;
  const verifyBoth = async (idToken: string, status: number) => {
    for (const route of ['/bearer', '/middleware']) {
      const response = await fetch(base + route, { headers: { Authorization: `Bearer ${idToken}` } });
      assert.equal(response.status, status, route);
      await response.text();
    }
  };
  try {
    await verifyBoth(token, 200);
    await verifyBoth(otherToken, 200);
    await verifyBoth(unverifiedToken, 403);
    await verifyBoth('not-a-token', 401);
    // Firebase revocation timestamps have second-level resolution.
    await new Promise(resolve => setTimeout(resolve, 2100));
    await auth.revokeRefreshTokens(account.uid);
    const decoded = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    assert.ok(decoded.exp > Date.now() / 1000, 'Old token has not expired');
    await assert.rejects(requireVerifiedFirebaseBearerToken(`Bearer ${token}`), /SESSION_REVOKED/);
    await verifyBoth(token, 401);
    await verifyBoth(otherToken, 200);

    // Fresh sign-in restores only the legitimate user's new session.
    const signIn = await fetch(
      `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-api-key`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: account.email, password: account.password, returnSecureToken: true }) }
    );
    assert.equal(signIn.status, 200);
    const freshToken = (await signIn.json() as { idToken: string }).idToken;
    assert.notEqual(freshToken, token);
    await verifyBoth(freshToken, 200);
    await verifyBoth(token, 401);
    await auth.updateUser(account.uid, { disabled: true });
    await verifyBoth(freshToken, 401);
    await verifyBoth(otherToken, 200);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
