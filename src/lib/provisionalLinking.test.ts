import assert from 'node:assert/strict';
import test from 'node:test';
import { Timestamp } from 'firebase/firestore';
import {
  planProvisionalChildOpRelinks,
  planProvisionalClinicalFileRelinks,
  validateProvisionalLinkCandidate,
} from './provisionalLinking.ts';
import type {
  ClinicalFileMetadata,
  ClinicVetOp,
  HealthAccessGrant,
  ProvisionalPatientRecord,
} from '../types/zoovioPet.ts';

const baseProvisional: ProvisionalPatientRecord = {
  id: 'prov_001',
  clinicId: 'clinicA',
  clinicOwnerId: 'ownerA',
  name: 'Luna',
  species: 'Perro',
  breed: 'Criolla',
  sex: 'Hembra',
  approxAgeLabel: '2 años',
  microchip: '900123456',
  ownerContactName: 'María López',
  ownerContactPhone: '+573001112233',
  consentNote: 'Atención de urgencias',
  status: 'provisional',
  createdAtIso: '2026-11-28T08:00:00Z',
  updatedAtIso: '2026-11-28T08:00:00Z',
};

const activeWriteGrant: HealthAccessGrant = {
  id: 'pet1_ownerA',
  petId: 'pet1',
  petName: 'Luna',
  ownerId: 'owner1',
  ownerName: 'María López',
  granteeClinicId: 'clinicA',
  granteeClinicName: 'Clínica Alfa',
  granteeClinicOwnerUid: 'ownerA',
  scope: 'clinical_write',
  allowedCategories: ['consultas', 'examenes_laboratorio'],
  status: 'active',
  purpose: 'Atención clínica',
  expiresAtIso: '2029-12-31T23:59:59Z',
  createdAt: Timestamp.fromDate(new Date('2026-11-01T00:00:00Z')),
};

test('validateProvisionalLinkCandidate enforces clinical roles and rejects recepcion/auxiliar/laboratorio/consulta_profesional', () => {
  for (const role of ['recepcion', 'auxiliar', 'laboratorio', 'consulta_profesional'] as const) {
    const res = validateProvisionalLinkCandidate({
      operatorRole: role,
      provisional: baseProvisional,
      targetPet: { id: 'pet1', name: 'Luna', species: 'Perro', ownerId: 'owner1', microchip: '900123456' },
      activeGrant: activeWriteGrant,
      verification: { identityConfirmed: true, confirmationNote: 'Verificación presencial con tutor y microchip' },
      isCloudMode: true,
    });
    assert.equal(res.allowed, false);
    assert.equal(res.code, 'ROLE_FORBIDDEN');
  }
});

test('validateProvisionalLinkCandidate blocks unconfirmed identity, short notes, name-only species mismatch, and microchip mismatch', () => {
  const unconfirmed = validateProvisionalLinkCandidate({
    operatorRole: 'medico_veterinario',
    provisional: baseProvisional,
    targetPet: { id: 'pet1', name: 'Luna', species: 'Perro', ownerId: 'owner1', microchip: '900123456' },
    activeGrant: activeWriteGrant,
    verification: { identityConfirmed: false, confirmationNote: 'Verificación presencial' },
    isCloudMode: true,
  });
  assert.equal(unconfirmed.allowed, false);
  assert.equal(unconfirmed.code, 'IDENTITY_CONFIRMATION_REQUIRED');

  const shortNote = validateProvisionalLinkCandidate({
    operatorRole: 'medico_veterinario',
    provisional: baseProvisional,
    targetPet: { id: 'pet1', name: 'Luna', species: 'Perro', ownerId: 'owner1', microchip: '900123456' },
    activeGrant: activeWriteGrant,
    verification: { identityConfirmed: true, confirmationNote: 'ok' },
    isCloudMode: true,
  });
  assert.equal(shortNote.allowed, false);
  assert.equal(shortNote.code, 'CONFIRMATION_NOTE_TOO_SHORT');

  const speciesMismatch = validateProvisionalLinkCandidate({
    operatorRole: 'medico_veterinario',
    provisional: baseProvisional,
    targetPet: { id: 'pet2', name: 'Luna', species: 'Gato', ownerId: 'owner1', microchip: '900123456' },
    activeGrant: activeWriteGrant,
    verification: { identityConfirmed: true, confirmationNote: 'Mismo nombre pero especie distinta' },
    isCloudMode: true,
  });
  assert.equal(speciesMismatch.allowed, false);
  assert.equal(speciesMismatch.code, 'SPECIES_MISMATCH_BLOCKED');

  const chipMismatch = validateProvisionalLinkCandidate({
    operatorRole: 'medico_veterinario',
    provisional: baseProvisional,
    targetPet: { id: 'pet1', name: 'Luna', species: 'Perro', ownerId: 'owner1', microchip: '999888777' },
    activeGrant: activeWriteGrant,
    verification: { identityConfirmed: true, confirmationNote: 'Microchip no coincide' },
    isCloudMode: true,
  });
  assert.equal(chipMismatch.allowed, false);
  assert.equal(chipMismatch.code, 'MICROCHIP_MISMATCH_BLOCKED');

  const expiredGrant = validateProvisionalLinkCandidate({
    operatorRole: 'medico_veterinario',
    provisional: baseProvisional,
    targetPet: { id: 'pet1', name: 'Luna', species: 'Perro', ownerId: 'owner1', microchip: '900123456' },
    activeGrant: { ...activeWriteGrant, expiresAtIso: '2020-01-01T00:00:00Z' },
    verification: { identityConfirmed: true, confirmationNote: 'Autorización vencida' },
    isCloudMode: true,
  });
  assert.equal(expiredGrant.allowed, false);
  assert.equal(expiredGrant.code, 'CLINICAL_WRITE_GRANT_REQUIRED');

  const valid = validateProvisionalLinkCandidate({
    operatorRole: 'medico_veterinario',
    provisional: baseProvisional,
    targetPet: { id: 'pet1', name: 'Luna', species: 'Perro', ownerId: 'owner1', microchip: '900123456' },
    activeGrant: activeWriteGrant,
    verification: { identityConfirmed: true, confirmationNote: 'Tutor confirmó microchip y carné ZV-PET' },
    isCloudMode: true,
  });
  assert.equal(valid.allowed, true);
});

test('planProvisionalChildOpRelinks and planProvisionalClinicalFileRelinks preserve originProvisionalId and isolate other clinics', () => {
  const clinicOps: ClinicVetOp[] = [
    {
      id: 'prov_001',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      opType: 'provisional_patient',
      opDate: '2026-11-28',
      title: 'Luna provisional',
      status: 'provisional_sin_vincular',
      petId: 'prov_001',
      actorUid: 'vet1',
      actorName: 'Dra. Laura',
      payloadJson: '{}',
      createdAtIso: '2026-11-28T08:00:00Z',
      updatedAtIso: '2026-11-28T08:00:00Z',
    },
    {
      id: 'triage_1',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Triaje urgencia',
      status: 'en_espera',
      petId: 'prov_001',
      actorUid: 'vet1',
      actorName: 'Dra. Laura',
      payloadJson: JSON.stringify({ petId: 'prov_001', priority: 'urgente_II' }),
      createdAtIso: '2026-11-28T08:10:00Z',
      updatedAtIso: '2026-11-28T08:10:00Z',
    },
    {
      id: 'other_clinic_op',
      clinicId: 'clinicB',
      clinicOwnerId: 'ownerB',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Otra clínica',
      status: 'en_espera',
      petId: 'prov_001',
      actorUid: 'vetB',
      actorName: 'Dr. B',
      payloadJson: '{}',
      createdAtIso: '2026-11-28T08:10:00Z',
      updatedAtIso: '2026-11-28T08:10:00Z',
    },
  ];

  const childPlans = planProvisionalChildOpRelinks({
    provisionalId: 'prov_001',
    targetPetId: 'pet1',
    targetOwnerId: 'owner1',
    clinicId: 'clinicA',
    clinicOps,
    nowIso: '2026-11-28T09:00:00Z',
  });
  assert.equal(childPlans.length, 1);
  assert.equal(childPlans[0].opId, 'triage_1');
  assert.equal(childPlans[0].patch.petId, 'pet1');
  assert.equal(childPlans[0].patch.ownerId, 'owner1');
  const parsed = JSON.parse(childPlans[0].patch.payloadJson) as { originProvisionalId?: string; petId?: string };
  assert.equal(parsed.originProvisionalId, 'prov_001');
  assert.equal(parsed.petId, 'pet1');

  const files: ClinicalFileMetadata[] = [
    {
      fileId: 'cfile_1',
      clinicId: 'clinicA',
      clinicOwnerId: 'ownerA',
      branchId: 'main',
      petId: 'prov_001',
      uploadedBy: 'vet1',
      storagePath: 'clinicalFiles/clinicA/prov_001/cfile_1_lab.pdf',
      originalFileName: 'lab.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1000,
      checksum: 'abc',
      createdAt: '2026-11-28T08:15:00Z',
      accessScope: 'clinic_and_authorized_owner',
      validationStatus: 'validated',
      lifecycleStatus: 'active',
    },
  ];
  const filePlans = planProvisionalClinicalFileRelinks({
    provisionalId: 'prov_001',
    targetPetId: 'pet1',
    targetOwnerId: 'owner1',
    clinicId: 'clinicA',
    files,
    nowIso: '2026-11-28T09:00:00Z',
  });
  assert.equal(filePlans.length, 1);
  assert.equal(filePlans[0].petId, 'pet1');
  assert.equal(filePlans[0].originProvisionalId, 'prov_001');
});
