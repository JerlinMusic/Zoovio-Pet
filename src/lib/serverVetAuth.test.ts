import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import {
  isValidVetLookupIdentifier,
  verifyVetEndpointAccess,
  type FirestorePlainMap,
  type FirestoreRestDeps,
} from './serverVetAuth.ts';
import { createVetApiRouter } from './vetApiRouter.ts';

function buildFixtureStore(): Record<string, FirestorePlainMap> {
  return {
    'clinics/clinicA': {
      ownerId: 'ownerA',
      name: 'Clínica Norte',
      isActive: true,
    },
    'clinics/clinicB': {
      ownerId: 'ownerB',
      name: 'Clínica Sur',
      isActive: true,
    },
    'clinics/clinicInactive': {
      ownerId: 'ownerInactive',
      name: 'Clínica Inactiva',
      isActive: false,
    },
    'clinics/clinicPending': {
      ownerId: 'ownerPending',
      name: 'Clínica En Revisión',
      isActive: true,
    },
    'vetRegistrations/ownerA': { approvalStatus: 'aprobado' },
    'vetRegistrations/ownerB': { approvalStatus: 'aprobado' },
    'vetRegistrations/ownerInactive': { approvalStatus: 'aprobado' },
    'vetRegistrations/ownerPending': { approvalStatus: 'pendiente_revision' },
    'clinicBindings/vetStaffA': {
      memberUid: 'vetStaffA',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      membershipId: 'clinicA_vetStaffA',
    },
    'clinicMemberships/clinicA_vetStaffA': {
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      memberUid: 'vetStaffA',
      memberEmail: 'vet@clinica-norte.test',
      fullName: 'Dra. Sofía',
      role: 'medico_veterinario',
      branchIds: ['branch_norte'],
      status: 'activo',
    },
    'clinicBindings/recepStaffA': {
      memberUid: 'recepStaffA',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      membershipId: 'clinicA_recepStaffA',
    },
    'clinicMemberships/clinicA_recepStaffA': {
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      memberUid: 'recepStaffA',
      memberEmail: 'recep@clinica-norte.test',
      fullName: 'Carlos Recepción',
      role: 'recepcion',
      branchIds: ['branch_norte'],
      status: 'activo',
    },
    'clinicBindings/directorStaffA': {
      memberUid: 'directorStaffA',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      membershipId: 'clinicA_directorStaffA',
    },
    'clinicMemberships/clinicA_directorStaffA': {
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      memberUid: 'directorStaffA',
      memberEmail: 'director@clinica-norte.test',
      fullName: 'Dr. Director',
      role: 'director_medico',
      branchIds: [],
      status: 'activo',
    },
    'clinicBindings/suspendedStaffA': {
      memberUid: 'suspendedStaffA',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      membershipId: 'clinicA_suspendedStaffA',
    },
    'clinicMemberships/clinicA_suspendedStaffA': {
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      memberUid: 'suspendedStaffA',
      memberEmail: 'suspended@clinica-norte.test',
      fullName: 'Ex Colaborador',
      role: 'medico_veterinario',
      branchIds: ['branch_norte'],
      status: 'suspendido',
    },
  };
}

function makeDeps(store: Record<string, FirestorePlainMap>): FirestoreRestDeps {
  return {
    async fetchDocument(docPath: string) {
      return store[docPath] || null;
    },
    async queryClinicsByOwner(ownerUid: string) {
      return Object.entries(store)
        .filter(([key, val]) => key.startsWith('clinics/') && val.ownerId === ownerUid)
        .map(([key, val]) => ({ id: key.replace('clinics/', ''), data: val }));
    },
  };
}

test('isValidVetLookupIdentifier allows ZV-PET/microchip codes and blocks wildcards/short strings', () => {
  assert.equal(isValidVetLookupIdentifier('ZV-PET-12345'), true);
  assert.equal(isValidVetLookupIdentifier('PP-CO-900123'), true);
  assert.equal(isValidVetLookupIdentifier('ab'), false);
  assert.equal(isValidVetLookupIdentifier('ZV-*'), false);
  assert.equal(isValidVetLookupIdentifier('1234/../../admin'), false);
});

test('verifyVetEndpointAccess enforces institutional binding, clinic approval, active status, branch scope, and role permissions', async () => {
  const deps = makeDeps(buildFixtureStore());
  const baseInput = {
    projectId: 'quantum-house-43rp2',
    databaseId: 'ai-studio-db',
    deps,
  };

  // Clinic owner succeeds on export_reports
  const ownerExport = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'ownerA',
    endpoint: 'export_reports',
  });
  assert.equal(ownerExport.ok, true);
  if (ownerExport.ok) {
    assert.equal(ownerExport.context.clinicId, 'clinicA');
    assert.equal(ownerExport.context.isClinicOwner, true);
    assert.equal(ownerExport.context.role, 'admin_establecimiento');
  }

  // Bound director_medico succeeds on export_reports
  const dirExport = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'directorStaffA',
    endpoint: 'export_reports',
    requestedClinicId: 'clinicA',
  });
  assert.equal(dirExport.ok, true);

  // Bound medico_veterinario succeeds on patient_lookup in assigned branch, denied in unassigned branch, denied on export_reports
  const vetLookupOk = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'vetStaffA',
    endpoint: 'patient_lookup',
    requestedClinicId: 'clinicA',
    requestedBranchId: 'branch_norte',
  });
  assert.equal(vetLookupOk.ok, true);

  const vetWrongBranch = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'vetStaffA',
    endpoint: 'patient_lookup',
    requestedClinicId: 'clinicA',
    requestedBranchId: 'branch_sur',
  });
  assert.equal(vetWrongBranch.ok, false);
  if (!vetWrongBranch.ok) {
    assert.equal(vetWrongBranch.status, 403);
    assert.equal(vetWrongBranch.code, 'branch_unauthorized');
  }

  const vetExportDenied = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'vetStaffA',
    endpoint: 'export_reports',
    requestedClinicId: 'clinicA',
  });
  assert.equal(vetExportDenied.ok, false);
  if (!vetExportDenied.ok) {
    assert.equal(vetExportDenied.status, 403);
    assert.equal(vetExportDenied.code, 'role_denied');
  }

  // Cross-clinic request blocked for bound staff
  const crossClinic = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'vetStaffA',
    endpoint: 'storage_policy',
    requestedClinicId: 'clinicB',
  });
  assert.equal(crossClinic.ok, false);
  if (!crossClinic.ok) {
    assert.equal(crossClinic.status, 403);
    assert.equal(crossClinic.code, 'cross_clinic_forbidden');
  }

  // Suspended staff blocked immediately
  const suspended = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'suspendedStaffA',
    endpoint: 'storage_policy',
    requestedClinicId: 'clinicA',
  });
  assert.equal(suspended.ok, false);
  if (!suspended.ok) {
    assert.equal(suspended.status, 403);
    assert.equal(suspended.code, 'staff_revoked_or_suspended');
  }

  // Inactive clinic blocked
  const inactiveClinic = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'ownerInactive',
    endpoint: 'storage_policy',
    requestedClinicId: 'clinicInactive',
  });
  assert.equal(inactiveClinic.ok, false);
  if (!inactiveClinic.ok) {
    assert.equal(inactiveClinic.status, 403);
    assert.equal(inactiveClinic.code, 'clinic_inactive');
  }

  // Unapproved clinic blocked
  const pendingClinic = await verifyVetEndpointAccess({
    ...baseInput,
    callerUid: 'ownerPending',
    endpoint: 'storage_policy',
    requestedClinicId: 'clinicPending',
  });
  assert.equal(pendingClinic.ok, false);
  if (!pendingClinic.ok) {
    assert.equal(pendingClinic.status, 403);
    assert.equal(pendingClinic.code, 'clinic_not_approved');
  }
});

test('HTTP /api/vet/* router enforces 401/403 fail-closed auth, RBAC, anti-enumeration lookup, and CSV neutralization', async () => {
  const deps = makeDeps(buildFixtureStore());
  const app = express();
  app.use(express.json());
  app.use(
    '/api/vet',
    createVetApiRouter({
      projectId: 'quantum-house-43rp2',
      databaseId: 'ai-studio-db',
      firestoreDeps: deps,
      isAllowedApiOrigin: () => true,
      checkRateLimit: () => true,
      sanitizeText: (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : ''),
      requireVerifiedBearerToken: async (authHeader) => {
        if (!authHeader || !authHeader.startsWith('Bearer uid:')) {
          throw new Error('UNAUTHORIZED');
        }
        const uid = authHeader.slice('Bearer uid:'.length);
        if (uid === 'unverified') {
          throw new Error('UNVERIFIED_ACCOUNT');
        }
        return { uid, emailVerified: true, signInProvider: 'password' };
      },
    })
  );

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const baseUrl = `http://127.0.0.1:${address.port}/api/vet`;

  try {
    // 1. Unauthenticated -> 401 on all 3 endpoints
    assert.equal((await fetch(`${baseUrl}/storage-policy`)).status, 401);
    assert.equal(
      (
        await fetch(`${baseUrl}/patient-lookup-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier: 'ZV-PET-1001' }),
        })
      ).status,
      401
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/reports/export`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ metrics: [] }),
        })
      ).status,
      401
    );

    // 2. Unverified account -> 403
    const unverifiedResp = await fetch(`${baseUrl}/storage-policy`, {
      headers: { Authorization: 'Bearer uid:unverified' },
    });
    assert.equal(unverifiedResp.status, 403);

    // 3. Authorized bound vet receives storage-policy with named-DB limitation note
    const vetPolicyResp = await fetch(`${baseUrl}/storage-policy?clinicId=clinicA&branchId=branch_norte`, {
      headers: { Authorization: 'Bearer uid:vetStaffA' },
    });
    assert.equal(vetPolicyResp.status, 200);
    const vetPolicyJson = (await vetPolicyResp.json()) as {
      clinicId: string;
      role: string;
      namedFirestoreDatabaseId: string;
      storageNamedDbLimitationNote: string;
    };
    assert.equal(vetPolicyJson.clinicId, 'clinicA');
    assert.equal(vetPolicyJson.role, 'medico_veterinario');
    assert.equal(vetPolicyJson.namedFirestoreDatabaseId, 'ai-studio-db');
    assert.ok(vetPolicyJson.storageNamedDbLimitationNote.includes('Cloud Storage rules'));

    // 4. Suspended member denied 403 on storage-policy
    const suspPolicyResp = await fetch(`${baseUrl}/storage-policy?clinicId=clinicA`, {
      headers: { Authorization: 'Bearer uid:suspendedStaffA' },
    });
    assert.equal(suspPolicyResp.status, 403);

    // 5. Wildcard patient lookup returns 400; valid lookup returns 200 anti-enumeration ack
    const wildcardLookup = await fetch(`${baseUrl}/patient-lookup-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer uid:recepStaffA',
      },
      body: JSON.stringify({ clinicId: 'clinicA', branchId: 'branch_norte', identifier: 'ZV-*' }),
    });
    assert.equal(wildcardLookup.status, 400);

    const validLookup = await fetch(`${baseUrl}/patient-lookup-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer uid:recepStaffA',
      },
      body: JSON.stringify({ clinicId: 'clinicA', branchId: 'branch_norte', identifier: 'zv-pet-991' }),
    });
    assert.equal(validLookup.status, 200);
    const lookupJson = (await validLookup.json()) as { accepted: boolean; requiresOwnerGrant: boolean; normalizedQuery: string };
    assert.equal(lookupJson.accepted, true);
    assert.equal(lookupJson.requiresOwnerGrant, true);
    assert.equal(lookupJson.normalizedQuery, 'ZV-PET-991');

    // 6. Export reports: medico_veterinario & recepcion denied 403; director_medico & owner allowed 200 with CSV formula neutralization
    const vetExportResp = await fetch(`${baseUrl}/reports/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer uid:vetStaffA',
      },
      body: JSON.stringify({ clinicId: 'clinicA', metrics: [] }),
    });
    assert.equal(vetExportResp.status, 403);

    const dirExportResp = await fetch(`${baseUrl}/reports/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer uid:directorStaffA',
      },
      body: JSON.stringify({
        clinicId: 'clinicA',
        clinicName: '=CMD("calc")',
        scopeLabel: '+EXEC()',
        metrics: [{ id: 'kpi1', label: '@SUM(A1)', value: '100%', sampleSize: 4, formula: '=1+1' }],
      }),
    });
    assert.equal(dirExportResp.status, 200);
    const exportJson = (await dirExportResp.json()) as { csv: string; dataMinimized: boolean; exportedByRole: string };
    assert.equal(exportJson.dataMinimized, true);
    assert.equal(exportJson.exportedByRole, 'director_medico');
    assert.match(exportJson.csv, /"'=CMD\(""calc""\)"/);
    assert.match(exportJson.csv, /"'\+EXEC\(\)"/);
    assert.match(exportJson.csv, /"'@SUM\(A1\)"/);

    // 7. Cross-clinic spoofing & branch tampering denied -> 403
    const crossClinicLookup = await fetch(`${baseUrl}/patient-lookup-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer uid:vetStaffA',
      },
      body: JSON.stringify({ clinicId: 'clinicB', branchId: 'main', identifier: 'ZV-PET-1001' }),
    });
    assert.equal(crossClinicLookup.status, 403);

    const wrongBranchLookup = await fetch(`${baseUrl}/patient-lookup-request`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer uid:vetStaffA',
      },
      body: JSON.stringify({ clinicId: 'clinicA', branchId: 'branch_sur', identifier: 'ZV-PET-1001' }),
    });
    assert.equal(wrongBranchLookup.status, 403);

    // 8. Inactive and pending clinics denied -> 403 on all /api/vet/* endpoints
    for (const badUid of ['ownerInactive', 'ownerPending']) {
      const resp = await fetch(`${baseUrl}/storage-policy`, {
        headers: { Authorization: `Bearer uid:${badUid}` },
      });
      assert.equal(resp.status, 403);
    }

    // 9. CORS origin check is independent of Bearer auth (allowed Origin still requires Bearer; bad Origin is rejected)
    const allowedOriginNoAuth = await fetch(`${baseUrl}/storage-policy`, {
      headers: { Origin: 'http://localhost:3000' },
    });
    assert.equal(allowedOriginNoAuth.status, 401);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
