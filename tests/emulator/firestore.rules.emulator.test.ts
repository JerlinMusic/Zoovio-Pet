import assert from 'node:assert/strict';
import fs from 'node:fs';
import { releaseRetiredClinicSlot } from '../../src/lib/clinicSlotLifecycle';
import path from 'node:path';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  connectFirestoreEmulator,
  collection, getDocs, query, where,
  deleteDoc,
  doc,
  getDoc,
  getFirestore as getClientFirestore,
  runTransaction,
  serverTimestamp,
  setDoc,
  terminate,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { deleteApp as deleteClientApp, initializeApp as initializeClientApp } from 'firebase/app';
import { connectAuthEmulator, getAuth as getClientAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import { getFirestore as getAdminFirestore, Timestamp as AdminTimestamp } from 'firebase-admin/firestore';

const PROJECT_ID = 'zoovio-vet-rules-ci-test';
const NOMINAL_DATABASE_ID = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

test.before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
    },
  });
});

test.after(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

test.beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db=ctx.firestore();
    for (const uid of ['admin_emu', 'clinicA_owner', 'clinicB_owner', 'outsider', 'outsider_emu', 'owner1', 'owner2', 'staff_1', 'staff_2', 'staff_admin_assist', 'staff_admin_scope', 'staff_admin_suspended', 'staff_aux_nosign', 'staff_continuity', 'staff_recep', 'staff_recep_link', 'staff_rx', 'staff_vet_1', 'staff_vet_link', 'staff_weight_vet', 'vet_pending'] ) await setDoc(doc(db,'users',uid),{uid,displayName:'Existing fixture'});
  });
});

async function seedClinicAndPet() {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'vetRegistrations', 'clinicA_owner'), {
      ownerId: 'clinicA_owner',
      commercialName: 'Clínica Veterinaria Alfa',
      nit: '900111222',
      corporateEmail: 'alfa@zoovio.test',
      address: 'Calle 10 # 20-30',
      city: 'Bogotá',
      businessPhone: '3001112233',
      contactName: 'Dra. Laura Ruiz',
      contactEmail: 'laura@zoovio.test',
      contactPhone: '3001112233',
      responsibleVetName: 'Dra. Laura Ruiz',
      responsibleVetProfession: 'Médico Veterinario',
      professionalLicenseNumber: 'MP-12345',
      licenseIssuingEntity: 'COMVEZCOL',
      supportingDocNames: ['tarjeta.pdf'],
      privacyPolicyAccepted: true,
      privacyPolicyVersion: '1.0',
      approvalStatus: 'aprobado',
      reviewedByUid: 'admin1',
      reviewNotes: 'Aprobada',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'clinics', 'clinicA'), {
      ownerId: 'clinicA_owner',
      name: 'Clínica Veterinaria Alfa',
      specialty: 'Medicina general y urgencias',
      address: 'Calle 10 # 20-30',
      city: 'Bogotá',
      hours: '08:00 - 20:00',
      clinicContact: '3001112233',
      vetName: 'Dra. Laura Ruiz',
      avatarUrl: '',
      isActive: true,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'clinics', 'clinicB'), {
      ownerId: 'clinicB_owner',
      name: 'Clínica Veterinaria Beta',
      specialty: 'Cirugía',
      address: 'Cra 15 # 80-20',
      city: 'Medellín',
      hours: '08:00 - 18:00',
      clinicContact: '3009998877',
      vetName: 'Dr. Carlos Gómez',
      avatarUrl: '',
      isActive: true,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'vetRegistrations', 'clinicB_owner'), {
      ownerId: 'clinicB_owner',
      commercialName: 'Clínica Veterinaria Beta',
      nit: '900222333',
      corporateEmail: 'beta@zoovio.test',
      address: 'Cra 15 # 80-20',
      city: 'Medellín',
      businessPhone: '3009998877',
      contactName: 'Dr. Carlos Gómez',
      contactEmail: 'carlos@zoovio.test',
      contactPhone: '3009998877',
      responsibleVetName: 'Dr. Carlos Gómez',
      responsibleVetProfession: 'Médico Veterinario',
      professionalLicenseNumber: 'MP-54321',
      licenseIssuingEntity: 'COMVEZCOL',
      supportingDocNames: ['tarjeta.pdf'],
      privacyPolicyAccepted: true,
      privacyPolicyVersion: '1.0',
      approvalStatus: 'aprobado',
      reviewedByUid: 'admin1',
      reviewNotes: 'Aprobada',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'pets', 'pet1'), {
      ownerId: 'owner1',
      name: 'Luna',
      species: 'Perro',
      breed: 'Criolla',
      birthDate: '2021-05-10',
      weightKg: 14.5,
      sex: 'Hembra',
      microchip: '900123456',
      neutered: true,
      photoUrl: '',
      emergencyContact: '3001234567',
      notes: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
  });
}

async function seedStaffMember(params: {
  uid: string;
  email: string;
  clinicId?: string;
  clinicOwnerId?: string;
  role: string;
  status?: 'activo' | 'suspendido' | 'revocado';
  branchIds?: string[];
}) {
  const clinicId = params.clinicId || 'clinicA';
  const clinicOwnerId = params.clinicOwnerId || 'clinicA_owner';
  const membershipId = `${clinicId}_${params.uid}`;
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'clinicMemberships', membershipId), {
      clinicId,
      clinicOwnerId,
      clinicName: 'Clínica Veterinaria Alfa',
      memberUid: params.uid,
      memberEmail: params.email,
      fullName: 'Profesional Vinculado',
      role: params.role,
      branchIds: params.branchIds || ['branch_norte'],
      status: params.status || 'activo',
      createdAtIso: '2026-11-28T08:00:00Z',
      updatedAtIso: '2026-11-28T08:00:00Z',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'clinicBindings', params.uid), {
      memberUid: params.uid,
      clinicId,
      clinicOwnerId,
      membershipId,
      updatedAtIso: '2026-11-28T08:00:00Z',
      updatedAt: Timestamp.now(),
    });
  });
}

test('Firestore Emulator: approved clinic A can write clinicVetOps and blocks cross-tenant clinic B & unapproved vets', async () => {
  await seedClinicAndPet();

  const clinicACtx = testEnv.authenticatedContext('clinicA_owner', { email_verified: true });
  const clinicBCtx = testEnv.authenticatedContext('clinicB_owner', { email_verified: true });
  const unapprovedCtx = testEnv.authenticatedContext('vet_pending', { email_verified: true });

  const opRefA = doc(clinicACtx.firestore(), 'clinicVetOps', 'triage_op_1');
  await assertSucceeds(
    setDoc(opRefA, {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'pet1',
      ownerId: 'owner1',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Triaje ingreso Luna',
      status: 'en_espera',
      actorUid: 'clinicA_owner',
      actorName: 'Dra. Laura Ruiz',
      payloadJson: '{"priority":"urgente_II"}',
      createdAtIso: '2026-11-28T10:00:00Z',
      updatedAtIso: '2026-11-28T10:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Cross-tenant clinic B cannot read or mutate clinic A ops
  await assertFails(getDoc(doc(clinicBCtx.firestore(), 'clinicVetOps', 'triage_op_1')));
  await assertFails(
    updateDoc(doc(clinicBCtx.firestore(), 'clinicVetOps', 'triage_op_1'), {
      status: 'atendido',
      updatedAt: serverTimestamp(),
    })
  );

  // Unapproved clinic cannot create clinicVetOps
  await assertFails(
    setDoc(doc(unapprovedCtx.firestore(), 'clinicVetOps', 'triage_op_unapproved'), {
      clinicOwnerId: 'vet_pending',
      clinicId: 'clinicA',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Triaje no autorizado',
      status: 'en_espera',
      actorUid: 'vet_pending',
      actorName: 'Sin Aprobar',
      payloadJson: '{}',
      createdAtIso: '2026-11-28T10:00:00Z',
      updatedAtIso: '2026-11-28T10:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

test('Firestore Emulator: multi-account staff member accepts invite, operates with clinicOwnerId != auth.uid, and loses access when suspended or clinic deactivated', async () => {
  await seedClinicAndPet();

  const ownerACtx = testEnv.authenticatedContext('clinicA_owner', {
    email: 'laura@zoovio.test',
    email_verified: true,
  });
  const staffUid = 'staff_vet_1';
  const staffEmail = 'sofia.vet@zoovio.test';
  const staffCtx = testEnv.authenticatedContext(staffUid, {
    email: staffEmail,
    email_verified: true,
  });

  // 1. Clinic owner creates an invitation for medico_veterinario
  await assertSucceeds(
    setDoc(doc(ownerACtx.firestore(), 'clinicInvites', 'inv_staff_1'), {
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      clinicName: 'Clínica Veterinaria Alfa',
      invitedEmail: staffEmail,
      fullName: 'Dra. Sofía Mendoza',
      role: 'medico_veterinario',
      branchIds: ['branch_norte'],
      status: 'pendiente',
      invitedByUid: 'clinicA_owner',
      invitedByName: 'Dra. Laura Ruiz',
      createdAtIso: '2026-11-28T09:00:00Z',
      updatedAtIso: '2026-11-28T09:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 2. Staff CANNOT escalate role when accepting invite
  await assertFails(
    setDoc(doc(staffCtx.firestore(), 'clinicMemberships', `clinicA_${staffUid}`), {
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      clinicName: 'Clínica Veterinaria Alfa',
      memberUid: staffUid,
      memberEmail: staffEmail,
      fullName: 'Dra. Sofía Mendoza',
      role: 'admin_establecimiento', // escalation! invite was medico_veterinario
      branchIds: ['branch_norte'],
      status: 'activo',
      inviteId: 'inv_staff_1',
      createdAtIso: '2026-11-28T09:05:00Z',
      updatedAtIso: '2026-11-28T09:05:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 3. Staff accepts invite with exact role & branchIds -> creates membership + binding
  await assertSucceeds(
    setDoc(doc(staffCtx.firestore(), 'clinicMemberships', `clinicA_${staffUid}`), {
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      clinicName: 'Clínica Veterinaria Alfa',
      memberUid: staffUid,
      memberEmail: staffEmail,
      fullName: 'Dra. Sofía Mendoza',
      role: 'medico_veterinario',
      branchIds: ['branch_norte'],
      status: 'activo',
      inviteId: 'inv_staff_1',
      createdAtIso: '2026-11-28T09:05:00Z',
      updatedAtIso: '2026-11-28T09:05:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(staffCtx.firestore(), 'clinicInvites', 'inv_staff_1'), {
      status: 'aceptada',
      acceptedByUid: staffUid,
      updatedAtIso: '2026-11-28T09:05:00Z',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(staffCtx.firestore(), 'clinicBindings', staffUid), {
      memberUid: staffUid,
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      membershipId: `clinicA_${staffUid}`,
      updatedAtIso: '2026-11-28T09:05:00Z',
      updatedAt: serverTimestamp(),
    })
  );

  // 4. Staff member cannot self-promote membership or self-create /admins/{uid}
  await assertFails(
    updateDoc(doc(staffCtx.firestore(), 'clinicMemberships', `clinicA_${staffUid}`), {
      role: 'admin_establecimiento',
      updatedAtIso: '2026-11-28T09:06:00Z',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(staffCtx.firestore(), 'admins', staffUid), { email: staffEmail })
  );

  // 5. Bound staff member can operate on clinicA ops even though staffUid != clinicA_owner
  await assertSucceeds(
    setDoc(doc(staffCtx.firestore(), 'clinicVetOps', 'triage_staff_1'), {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      branchId: 'branch_norte',
      petId: 'pet1',
      ownerId: 'owner1',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Triaje por médico staff',
      status: 'en_espera',
      actorUid: staffUid,
      actorName: 'Dra. Sofía Mendoza',
      payloadJson: '{"priority":"urgente_II"}',
      createdAtIso: '2026-11-28T09:10:00Z',
      updatedAtIso: '2026-11-28T09:10:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Staff cannot write to clinicB (cross-clinic isolation)
  await assertFails(
    setDoc(doc(staffCtx.firestore(), 'clinicVetOps', 'triage_staff_cross'), {
      clinicOwnerId: 'clinicB_owner',
      clinicId: 'clinicB',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Intento cross-clinic',
      status: 'en_espera',
      actorUid: staffUid,
      actorName: 'Dra. Sofía Mendoza',
      payloadJson: '{}',
      createdAtIso: '2026-11-28T09:11:00Z',
      updatedAtIso: '2026-11-28T09:11:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 6. When owner suspends staff member -> immediate cutoff
  await assertSucceeds(
    updateDoc(doc(ownerACtx.firestore(), 'clinicMemberships', `clinicA_${staffUid}`), {
      status: 'suspendido',
      updatedAtIso: '2026-11-28T09:15:00Z',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(getDoc(doc(staffCtx.firestore(), 'clinicVetOps', 'triage_staff_1')));
  await assertFails(
    setDoc(doc(staffCtx.firestore(), 'clinicVetOps', 'triage_staff_after_suspend'), {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      opType: 'triage',
      opDate: '2026-11-28',
      title: 'Post suspensión',
      status: 'en_espera',
      actorUid: staffUid,
      actorName: 'Dra. Sofía Mendoza',
      payloadJson: '{}',
      createdAtIso: '2026-11-28T09:16:00Z',
      updatedAtIso: '2026-11-28T09:16:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // 7. Reactivate staff, then deactivate clinic -> staff & owner ops blocked when clinic.isActive == false
  await assertSucceeds(
    updateDoc(doc(ownerACtx.firestore(), 'clinicMemberships', `clinicA_${staffUid}`), {
      status: 'activo',
      updatedAtIso: '2026-11-28T09:17:00Z',
      updatedAt: serverTimestamp(),
    })
  );
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'clinics', 'clinicA'), { isActive: false });
  });
  await assertFails(getDoc(doc(staffCtx.firestore(), 'clinicVetOps', 'triage_staff_1')));
});

test('Firestore Emulator: Kardex requires active parent hospitalization, blocks post-discharge & mutations; completed lab/imaging/surgery/odontogram/consent/certificate are immutable', async () => {
  await seedClinicAndPet();
  const clinicACtx = testEnv.authenticatedContext('clinicA_owner', { email_verified: true });
  const dbA = clinicACtx.firestore();

  // Create active hospitalization first
  const hospRef = doc(dbA, 'clinicVetOps', 'hosp_case_1');
  await assertSucceeds(
    setDoc(hospRef, {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'pet1',
      opType: 'hospitalization',
      opDate: '2026-11-28',
      title: 'Hospitalización Luna',
      status: 'hospitalizado',
      actorUid: 'clinicA_owner',
      actorName: 'Dra. Laura Ruiz',
      payloadJson: '{"wardOrCage":"C-01"}',
      createdAtIso: '2026-11-28T07:00:00Z',
      updatedAtIso: '2026-11-28T07:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Orphaned kardex_admin without valid active parentOpId fails
  await assertFails(
    setDoc(doc(dbA, 'clinicVetOps', 'kardex_orphan'), {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'pet1',
      parentOpId: 'nonexistent_hosp',
      opType: 'kardex_admin',
      opDate: '2026-11-28',
      title: 'Amoxicilina 08:00',
      status: 'administrado',
      actorUid: 'clinicA_owner',
      actorName: 'Dra. Laura Ruiz',
      payloadJson: '{"orderId":"ord1","scheduledSlot":"08:00"}',
      createdAtIso: '2026-11-28T08:02:00Z',
      updatedAtIso: '2026-11-28T08:02:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Valid kardex_admin succeeds, then cannot be updated or deleted
  const kardexRef = doc(dbA, 'clinicVetOps', 'kardex_hosp1_ord1_20261128_0800');
  await assertSucceeds(
    setDoc(kardexRef, {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'pet1',
      parentOpId: 'hosp_case_1',
      opType: 'kardex_admin',
      opDate: '2026-11-28',
      title: 'Amoxicilina 08:00',
      status: 'administrado',
      actorUid: 'clinicA_owner',
      actorName: 'Dra. Laura Ruiz',
      payloadJson: '{"orderId":"ord1","scheduledSlot":"08:00"}',
      createdAtIso: '2026-11-28T08:02:00Z',
      updatedAtIso: '2026-11-28T08:02:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(updateDoc(kardexRef, { status: 'anulado', updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(kardexRef));

  // Discharge hospitalization -> alta_clinica is immutable AND blocks subsequent kardex_admin
  await assertSucceeds(
    updateDoc(hospRef, {
      status: 'alta_clinica',
      updatedAtIso: '2026-11-28T18:00:00Z',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(doc(dbA, 'clinicVetOps', 'kardex_post_alta'), {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'pet1',
      parentOpId: 'hosp_case_1',
      opType: 'kardex_admin',
      opDate: '2026-11-28',
      title: 'Dosis tras alta',
      status: 'administrado',
      actorUid: 'clinicA_owner',
      actorName: 'Dra. Laura Ruiz',
      payloadJson: '{"orderId":"ord1","scheduledSlot":"20:00"}',
      createdAtIso: '2026-11-28T20:00:00Z',
      updatedAtIso: '2026-11-28T20:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Completed lab_order, informado imaging_study, finalizada surgery, saved odontogram, consent & certificate are immutable
  for (const [opId, opType, status] of [
    ['lab_done', 'lab_order', 'completado'],
    ['img_done', 'imaging_study', 'informado'],
    ['surg_done', 'surgery', 'finalizada'],
    ['odo_done', 'odontogram', 'registrado'],
    ['cons_done', 'consent', 'aceptado_digitalmente'],
    ['cert_done', 'certificate', 'emitido'],
  ] as const) {
    const ref = doc(dbA, 'clinicVetOps', opId);
    await assertSucceeds(
      setDoc(ref, {
        clinicOwnerId: 'clinicA_owner',
        clinicId: 'clinicA',
        petId: 'pet1',
        opType,
        opDate: '2026-11-28',
        title: `Registro ${opType}`,
        status,
        actorUid: 'clinicA_owner',
        actorName: 'Dra. Laura Ruiz',
        payloadJson: '{"ok":true}',
        createdAtIso: '2026-11-28T12:00:00Z',
        updatedAtIso: '2026-11-28T12:00:00Z',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(updateDoc(ref, { title: 'Alterado', updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(ref));
  }
});

test('Firestore Emulator: medicationPlans immutability + rectification lineage, and medicalRecords addendum-only after verification', async () => {
  await seedClinicAndPet();
  await seedStaffMember({ uid: 'staff_rx', email: 'rx@alfa.test', role: 'medico_veterinario' });
  await seedStaffMember({ uid: 'staff_recep', email: 'recep@alfa.test', role: 'recepcion' });

  const ownerCtx = testEnv.authenticatedContext('owner1', { email_verified: true });
  const vetStaffCtx = testEnv.authenticatedContext('staff_rx', { email_verified: true });
  const recepCtx = testEnv.authenticatedContext('staff_recep', { email_verified: true });

  // Active clinical_write grant for clinicA
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'healthAccessGrants', 'pet1_clinicA_owner'), {
      petId: 'pet1',
      petName: 'Luna',
      ownerId: 'owner1',
      ownerName: 'Tutor Uno',
      granteeClinicId: 'clinicA',
      granteeClinicName: 'Clínica Veterinaria Alfa',
      granteeClinicOwnerUid: 'clinicA_owner',
      scope: 'clinical_write',
      allowedCategories: ['consultas', 'tratamientos_medicamentos', 'vacunas'],
      status: 'active',
      purpose: 'Atención clínica',
      expiresAtIso: '2028-12-31T00:00:00Z',
      expiresAt: Timestamp.fromDate(new Date('2028-12-31T00:00:00Z')),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
  });

  // Reception CANNOT prescribe medication even with grant
  await assertFails(
    setDoc(doc(recepCtx.firestore(), 'medicationPlans', 'plan_recep'), {
      ownerId: 'owner1',
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'pet1',
      petName: 'Luna',
      medicationName: 'Amoxicilina',
      dosage: '10 mg/kg',
      timesPerDay: 2,
      dailyTimes: ['08:00', '20:00'],
      startDate: '2026-11-28',
      durationDays: 7,
      instructions: 'Con alimento',
      prescribedBy: 'Recepción',
      status: 'activo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Authorized vet staff CAN prescribe medication; dosage/drug is immutable; only status can change; rectification creates linked plan
  const planRef = doc(vetStaffCtx.firestore(), 'medicationPlans', 'plan_1');
  await assertSucceeds(
    setDoc(planRef, {
      ownerId: 'owner1',
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      branchId: 'branch_norte',
      petId: 'pet1',
      petName: 'Luna',
      medicationName: 'Meloxicam',
      dosage: '0.1 mg/kg',
      timesPerDay: 1,
      dailyTimes: ['08:00'],
      startDate: '2026-11-28',
      durationDays: 5,
      instructions: 'Administrar tras comida.',
      prescribedBy: 'Dra. Sofía',
      status: 'activo',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(updateDoc(planRef, { dosage: '0.5 mg/kg', updatedAt: serverTimestamp() }));
  await assertFails(deleteDoc(planRef));
  await assertSucceeds(updateDoc(planRef, { status: 'pausado', updatedAt: serverTimestamp() }));
  await assertSucceeds(
    setDoc(doc(vetStaffCtx.firestore(), 'medicationPlans', 'plan_1_rect'), {
      ownerId: 'owner1',
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      branchId: 'branch_norte',
      petId: 'pet1',
      petName: 'Luna',
      medicationName: 'Meloxicam',
      dosage: '0.05 mg/kg',
      timesPerDay: 1,
      dailyTimes: ['08:00'],
      startDate: '2026-11-29',
      durationDays: 4,
      instructions: 'Dosis rectificada de mantenimiento.',
      prescribedBy: 'Dra. Sofía',
      status: 'activo',
      rectifiesPlanId: 'plan_1',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Verified medicalRecord blocks in-place mutation by owner & vet, allows append-only addendum + metadata counter
  const recRef = doc(vetStaffCtx.firestore(), 'pets', 'pet1', 'records', 'rec_verified_1');
  await assertSucceeds(
    setDoc(recRef, {
      petId: 'pet1',
      ownerId: 'owner1',
      category: 'consulta',
      title: 'Consulta inicial',
      date: '2026-11-28',
      clinicOrVet: 'Clínica Veterinaria Alfa',
      severityOrDose: 'Normal',
      nextDueDate: '',
      status: 'completado',
      notes: 'Paciente estable',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      creatorUid: 'staff_rx',
      verificationStatus: 'registro_clinico_verificado',
      verifiedByUid: 'staff_rx',
      verifiedAtIso: '2026-11-28T10:00:00Z',
      addendaCount: 0,
      latestAddendumId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertFails(updateDoc(recRef, { notes: 'Alterado por tutor', updatedAt: serverTimestamp() }));
  await assertFails(updateDoc(doc(ownerCtx.firestore(), 'pets', 'pet1', 'records', 'rec_verified_1'), { notes: 'Hack' }));
  await assertFails(deleteDoc(recRef));

  const addRef = doc(vetStaffCtx.firestore(), 'pets', 'pet1', 'records', 'rec_verified_1', 'addenda', 'add_1');
  const addBatch = writeBatch(vetStaffCtx.firestore());
  addBatch.set(addRef, {
      petId: 'pet1',
      recordId: 'rec_verified_1',
      ownerId: 'owner1',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      clinicName: 'Clínica Veterinaria Alfa',
      professionalName: 'Dra. Sofía',
      authorUid: 'staff_rx',
      correctionReason: 'Precisión en auscultación cardiaca',
      previousSnapshot: { notes: 'Paciente estable' },
      newSnapshot: { notes: 'Soplo grado I/VI detectado' },
      parentVersionId: 'rec_verified_1',
      createdAtIso: '2026-11-28T10:30:00Z',
      createdAt: serverTimestamp(),
    });
  addBatch.update(recRef, {
      verificationStatus: 'corregido_adenda',
      addendaCount: 1,
      latestAddendumId: 'add_1',
      updatedAt: serverTimestamp(),
    });
  await assertSucceeds(addBatch.commit());
  await assertFails(updateDoc(addRef, { correctionReason: 'Editado' }));
  await assertFails(deleteDoc(addRef));

  // Auxiliar role CANNOT sign/verify clinical records or create clinical addenda (even with clinical_write grant)
  await seedStaffMember({ uid: 'staff_aux_nosign', email: 'aux@alfa.test', role: 'auxiliar' });
  const auxCtx = testEnv.authenticatedContext('staff_aux_nosign', { email_verified: true });
  await assertFails(
    setDoc(doc(auxCtx.firestore(), 'pets', 'pet1', 'records', 'rec_aux_signed'), {
      petId: 'pet1',
      ownerId: 'owner1',
      category: 'consulta',
      title: 'Intento de firma por auxiliar',
      date: '2026-11-28',
      clinicOrVet: 'Clínica Veterinaria Alfa',
      severityOrDose: 'Normal',
      nextDueDate: '',
      status: 'completado',
      notes: 'Intento sin matrícula clínica',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      creatorUid: 'staff_aux_nosign',
      verificationStatus: 'registro_clinico_verificado',
      verifiedByUid: 'staff_aux_nosign',
      verifiedAtIso: '2026-11-28T11:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'pets', 'pet1', 'records', 'rec_pending_ocr'), {
      petId: 'pet1',
      ownerId: 'owner1',
      category: 'consulta',
      title: 'Pendiente revisión',
      date: '2026-11-28',
      clinicOrVet: 'Aporte tutor',
      severityOrDose: '',
      nextDueDate: '',
      status: 'completado',
      notes: 'Pendiente',
      creatorUid: 'owner1',
      verificationStatus: 'ocr_pendiente_revision',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
  });

  await assertFails(
    updateDoc(doc(auxCtx.firestore(), 'pets', 'pet1', 'records', 'rec_pending_ocr'), {
      verificationStatus: 'registro_clinico_verificado',
      verifiedByUid: 'staff_aux_nosign',
      verifiedAtIso: '2026-11-28T11:05:00Z',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(vetStaffCtx.firestore(), 'pets', 'pet1', 'records', 'rec_pending_ocr'), {
      verificationStatus: 'registro_clinico_verificado',
      verifiedByUid: 'staff_rx',
      verifiedAtIso: '2026-11-28T11:06:00Z',
      updatedAt: serverTimestamp(),
    })
  );
});

test('Firestore Emulator: concurrent slot holds have one winner, cancellation releases and rescheduling moves the lock', async () => {
  await seedClinicAndPet();
  await seedStaffMember({ uid: 'staff_1', email: 's1@alfa.test', role: 'recepcion' });
  await seedStaffMember({ uid: 'staff_2', email: 's2@alfa.test', role: 'medico_veterinario' });

  const ctx1 = testEnv.authenticatedContext('staff_1', { email_verified: true });
  const ctx2 = testEnv.authenticatedContext('staff_2', { email_verified: true });

  const lockId = 'slot_clinicA_main_vet1_2026-12-01_10_00';
  const tryAcquireSlot = async (ctx: typeof ctx1, uid: string, apptId: string, targetId = lockId, time = '10:00') => {
    const db = ctx.firestore();
    const lockRef = doc(db, 'vetSlotLocks', targetId);
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(lockRef);
      if (existing.exists()) {
        throw new Error('SLOT_ALREADY_LOCKED');
      }
      tx.set(lockRef, {
        clinicId: 'clinicA',
        clinicOwnerId: 'clinicA_owner',
        branchId: 'main',
        professionalId: 'vet1',
        date: '2026-12-01',
        time,
        appointmentId: apptId,
        lockedByUid: uid,
        lockedAtIso: '2026-11-28T12:00:00Z',
        createdAt: serverTimestamp(),
      });
    });
  };

  const results = await Promise.allSettled([
    tryAcquireSlot(ctx1, 'staff_1', 'appt_1'),
    tryAcquireSlot(ctx2, 'staff_2', 'appt_2'),
  ]);
  const fulfilled = results.filter((r) => r.status === 'fulfilled');
  const rejected = results.filter((r) => r.status === 'rejected');
  assert.equal(fulfilled.length, 1);
  assert.equal(rejected.length, 1);

  const slots = ctx1.firestore();
  const originalSlot = doc(slots, 'vetSlotLocks', lockId);
  const rescheduleId = 'slot_clinicA_main_vet1_2026-12-01_10_30';
  const replacement = doc(slots, 'vetSlotLocks', rescheduleId);
  const destinationUid = 'staff_1';
  const original = await getDoc(originalSlot);
  assert.ok(original.exists());
  // Change the lock atomically. A competing booking keeps the old lock intact.
  const tryMove = async () => runTransaction(slots, async (tx) => {
    const source = await tx.get(originalSlot);
    const target = await tx.get(replacement);
    if (!source.exists() || target.exists()) throw new Error('SLOT_NOT_AVAILABLE');
    tx.set(replacement, {
      ...source.data(),
      time: '10:30',
      lockedByUid: destinationUid,
      createdAt: serverTimestamp(),
    });
    tx.delete(originalSlot);
  });
  await tryAcquireSlot(ctx2, 'staff_2', 'another_appt', rescheduleId, '10:30');
  await assert.rejects(tryMove(), /SLOT_NOT_AVAILABLE/);
  assert.equal((await getDoc(originalSlot)).get('appointmentId'), original.get('appointmentId'));
  await assertSucceeds(deleteDoc(doc(ctx2.firestore(), 'vetSlotLocks', rescheduleId)));
  await assertSucceeds(tryMove());
  assert.equal((await getDoc(originalSlot)).exists(), false);
  assert.equal((await getDoc(replacement)).get('appointmentId'), original.get('appointmentId'));
  await assertSucceeds(deleteDoc(replacement));
  await assertSucceeds(tryAcquireSlot(ctx2, 'staff_2', 'next_appointment', rescheduleId, '10:30'));
  assert.equal((await getDoc(replacement)).get('appointmentId'), 'next_appointment');

  // Idempotency lock is strictly create-once (update/delete forbidden)
  const idemRef1 = doc(ctx1.firestore(), 'vetIdempotencyLocks', 'idem_consent_issue_pet1_01');
  const idemRef2 = doc(ctx2.firestore(), 'vetIdempotencyLocks', 'idem_consent_issue_pet1_01');
  await assertSucceeds(
    setDoc(idemRef1, {
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      operationType: 'consent_issue',
      targetId: 'cons_01',
      createdByUid: 'staff_1',
      createdAtIso: '2026-11-28T12:05:00Z',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(
    setDoc(idemRef2, {
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      operationType: 'consent_issue',
      targetId: 'cons_01',
      createdByUid: 'staff_2',
      createdAtIso: '2026-11-28T12:05:01Z',
      createdAt: serverTimestamp(),
    })
  );
  await assertFails(deleteDoc(idemRef1));
});

test('Firestore Emulator: clinic reclaims a released owner slot without exposing locks to owners', async () => {
  await seedClinicAndPet();
  await seedStaffMember({ uid: 'staff_1', email: 's1@alfa.test', role: 'recepcion' });
  await seedStaffMember({ uid: 'staff_2', email: 's2@alfa.test', role: 'medico_veterinario' });
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const foreignClinic = testEnv.authenticatedContext('clinicB_owner', { email_verified: true }).firestore();
  const staff = [
    { db: testEnv.authenticatedContext('staff_1', { email_verified: true }).firestore(), uid: 'staff_1' },
    { db: testEnv.authenticatedContext('staff_2', { email_verified: true }).firestore(), uid: 'staff_2' },
  ];

  for (const { transition, date } of [
    { transition: 'cancelada', date: new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10) },
    { transition: 'reprogramada', date: new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10) },
  ] as const) {
    const time = '10:00';
    const expected = { clinicId: 'clinicA', clinicOwnerId: 'clinicA_owner', branchId: 'main', professionalId: 'general', date, time };
    const lockId = `slot_clinicA_main_general_${date}_10_00`;
    const previousId = `previous_${transition}`;
    const candidates = staff.map((entry) => ({ ...entry, appointmentId: `candidate_${transition}_${entry.uid}` }));
    const apptData = {
      ownerId: 'owner1',
      ownerName: 'Tutor sintético',
      petId: 'pet1',
      petName: 'Luna sintética',
      petSpecies: 'Perro',
      clinicId: expected.clinicId,
      clinicName: 'Clínica Alfa',
      clinicOwnerId: expected.clinicOwnerId,
      packetId: '',
      reason: 'Consulta ficticia',
      requestedDate: date,
      requestedTime: time,
      status: 'solicitada',
      clinicNotes: '',
      ownerNotes: '',
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'appointments', previousId), { ...apptData, status: 'confirmada' });
      for (const { appointmentId } of candidates) {
        await setDoc(doc(db, 'appointments', appointmentId), apptData);
      }
      await setDoc(doc(db, 'vetSlotLocks', lockId), {
        ...expected, appointmentId: previousId, lockedByUid: 'clinicA_owner',
        lockedAtIso: '2026-12-01T14:00:00Z', createdAt: Timestamp.now(),
      });
    });
    // The owner uses their existing appointment permissions only. Slot data
    // and lock mutations remain unavailable to both the owner and other clinics.
    await assertFails(getDoc(doc(owner, 'vetSlotLocks', lockId)));
    await assertFails(deleteDoc(doc(owner, 'vetSlotLocks', lockId)));
    await assertFails(getDoc(doc(foreignClinic, 'vetSlotLocks', lockId)));
    await assertFails(deleteDoc(doc(foreignClinic, 'vetSlotLocks', lockId)));

    assert.equal(await releaseRetiredClinicSlot(staff[0].db as unknown as Firestore, lockId, expected, candidates[0].appointmentId),
      false, 'active appointments retain their lock');
    await assertSucceeds(updateDoc(doc(owner, 'appointments', previousId), {
      status: transition,
      ...(transition === 'reprogramada' ? { requestedTime: '10:30' } : {}),
      updatedAt: serverTimestamp(),
    }));

    // Both staff see a released booking. Only one can delete its former
    // lock, and only one can separately claim the now-available interval.
    const clearResults = await Promise.all(candidates.map(({ db, appointmentId }) => releaseRetiredClinicSlot(db as unknown as Firestore, lockId, expected, appointmentId)));
    assert.equal(clearResults.filter(Boolean).length, 1);
    const claim = async ({ db, uid, appointmentId }: typeof candidates[number]) => runTransaction(db, async (tx) => {
      const lockRef = doc(db, 'vetSlotLocks', lockId);
      const appointmentRef = doc(db, 'appointments', appointmentId);
      const snapshot = await tx.get(appointmentRef);
      const existingLock = await tx.get(lockRef);
      assert.equal(snapshot.get('status'), 'solicitada');
      if (existingLock.exists()) return false;
      tx.set(lockRef, {
        ...expected, appointmentId, lockedByUid: uid,
        lockedAtIso: '2026-12-01T14:00:00Z', createdAt: serverTimestamp(),
      });
      tx.update(appointmentRef, { status: 'confirmada', updatedAt: serverTimestamp() });
      return true;
    });
    const claims = await Promise.allSettled(candidates.map(claim));
    const won = (result: PromiseSettledResult<boolean>) => result.status === 'fulfilled' && result.value;
    assert.equal(claims.filter(won).length, 1);
    for (const rejected of claims.filter((result) => result.status === 'rejected')) {
      assert.equal(rejected.reason?.code, 'permission-denied');
    }
    const winner = candidates[claims.findIndex(won)];
    assert.equal((await getDoc(doc(staff[0].db, 'vetSlotLocks', lockId))).get('appointmentId'), winner.appointmentId);
    for (const { appointmentId } of candidates) {
      assert.equal((await getDoc(doc(owner, 'appointments', appointmentId))).get('status'),
        appointmentId === winner.appointmentId ? 'confirmada' : 'solicitada');
    }
    assert.equal((await getDoc(doc(owner, 'appointments', previousId))).get('status'), transition);
  }
});

test('Firestore Emulator: owner cancellation requires four hours on the Bogotá server clock; clinic management still works', async () => {
  await seedClinicAndPet();
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const clinic = testEnv.authenticatedContext('clinicA_owner', { email_verified: true }).firestore();
  const now = Date.now();
  const bogotaParts = (when: number) => {
    const localClock = new Date(when - 5 * 60 * 60 * 1000).toISOString();
    return { requestedDate: localClock.slice(0, 10), requestedTime: localClock.slice(11, 16) };
  };
  const beforeCutoff = bogotaParts(now + (4 * 60 + 5) * 60_000);
  const afterCutoff = bogotaParts(now + (4 * 60 - 5) * 60_000);

  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const appointment = {
      ownerId: 'owner1', ownerName: 'Tutor sintético', petId: 'pet1', petName: 'Luna sintética',
      petSpecies: 'Perro', clinicId: 'clinicA', clinicName: 'Clínica Alfa', clinicOwnerId: 'clinicA_owner',
      packetId: '', reason: 'Consulta ficticia', status: 'confirmada', clinicNotes: '', ownerNotes: '',
      createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    };
    // Older appointments have canonical date/time but no saved timezone.
    await setDoc(doc(db, 'appointments', 'early_legacy'), { ...appointment, ...beforeCutoff });
    await setDoc(doc(db, 'appointments', 'early_pending'), { ...appointment, ...beforeCutoff, status: 'solicitada' });
    await setDoc(doc(db, 'appointments', 'early_move'), { ...appointment, ...beforeCutoff });
    await setDoc(doc(db, 'appointments', 'late_confirmed'), { ...appointment, ...afterCutoff });
    await setDoc(doc(db, 'appointments', 'late_pending'), { ...appointment, ...afterCutoff, status: 'solicitada' });
    await setDoc(doc(db, 'appointments', 'legacy_invalid'), { ...appointment, ...beforeCutoff, requestedTime: '9:05' });
    await setDoc(doc(db, 'appointments', 'invalid_date'), { ...appointment, ...beforeCutoff, requestedDate: '2096-02-30' });
  });

  for (const id of ['early_legacy', 'early_pending']) {
    await assertSucceeds(updateDoc(doc(owner, 'appointments', id), {
      status: 'cancelada', ownerNotes: 'Cancelación sintética', updatedAt: serverTimestamp(),
    }));
    assert.equal((await getDoc(doc(owner, 'appointments', id))).get('status'), 'cancelada');
  }

  for (const id of ['late_confirmed', 'late_pending', 'legacy_invalid', 'invalid_date']) {
    await assertFails(updateDoc(doc(owner, 'appointments', id), {
      status: 'cancelada', ownerNotes: 'Cancelación sintética fuera del plazo', updatedAt: serverTimestamp(),
    }));
    assert.notEqual((await getDoc(doc(owner, 'appointments', id))).get('status'), 'cancelada');
  }

  const replacement = bogotaParts(now + 8 * 60 * 60_000);
  await assertSucceeds(updateDoc(doc(owner, 'appointments', 'early_move'), {
    status: 'reprogramada', ...replacement, updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(owner, 'appointments', 'late_confirmed'), {
    status: 'reprogramada', ...replacement, updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(owner, 'appointments', 'late_pending'), {
    ...replacement, updatedAt: serverTimestamp(),
  }));
  for (const id of ['late_confirmed', 'late_pending']) {
    await assertSucceeds(updateDoc(doc(owner, 'appointments', id), {
      ownerNotes: 'Nota sintética; la cita no cambió de horario.', updatedAt: serverTimestamp(),
    }));
  }

  // A clinic may still cancel after the tutor deadline, including correction of an old malformed booking.
  for (const id of ['late_confirmed', 'legacy_invalid']) {
    await assertSucceeds(updateDoc(doc(clinic, 'appointments', id), {
      status: 'cancelada', clinicNotes: 'Revisión clínica sintética', updatedAt: serverTimestamp(),
    }));
    assert.equal((await getDoc(doc(owner, 'appointments', id))).get('status'), 'cancelada');
  }
});

test('Firestore Emulator: release exactly four hours before a Bogotá slot is inclusive', async () => {
  // Reuse the exact production predicate with a deterministic clock. This
  // probe exists only in its isolated emulator project; the live rule uses request.time.
  const predicate = fs.readFileSync(RULES_PATH, 'utf8')
    .match(/^    function bookingBogotaWithinCancellationWindow\([\s\S]*?^    }/m)?.[0];
  assert.ok(predicate, 'production cancellation predicate must be present');
  const clockEnv = await initializeTestEnvironment({
    projectId: `${PROJECT_ID}-cancellation-clock`,
    firestore: { rules: `rules_version = '2';
      service cloud.firestore {
        match /databases/{database}/documents {
          ${predicate}
          match /cutoffProof/{id} {
            allow get: if bookingBogotaWithinCancellationWindow(
              resource.data.date, resource.data.time, resource.data.now
            );
          }
        }
      }` },
  });
  try {
    // Midnight crosses a local day but the UTC server clock never changes its zone.
    const deadline = Date.parse('2026-12-08T03:15:00Z');
    await clockEnv.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      for (const [id, now] of [['before', deadline - 1], ['exact', deadline], ['after', deadline + 1]] as const) {
        await setDoc(doc(db, 'cutoffProof', id), {
          date: '2026-12-08', time: '02:15', now: Timestamp.fromMillis(now),
        });
      }
    });
    const db = clockEnv.unauthenticatedContext().firestore();
    await assertSucceeds(getDoc(doc(db, 'cutoffProof', 'before')));
    await assertSucceeds(getDoc(doc(db, 'cutoffProof', 'exact')));
    await assertFails(getDoc(doc(db, 'cutoffProof', 'after')));
  } finally {
    await clockEnv.clearFirestore();
    await clockEnv.cleanup();
  }
});

test('Firestore Emulator: owner cannot alter Pet.weightKg directly; approved clinic requires clinical_write grant and category scope', async () => {
  await seedClinicAndPet();
  const ownerCtx = testEnv.authenticatedContext('owner1', { email_verified: true });
  const clinicACtx = testEnv.authenticatedContext('clinicA_owner', { email_verified: true });

  // Owner blocked from changing weightKg directly on Pet
  await assertFails(
    updateDoc(doc(ownerCtx.firestore(), 'pets', 'pet1'), {
      weightKg: 16.0,
      updatedAt: serverTimestamp(),
    })
  );
  // Owner CRUD regression on non-weight profile field succeeds
  await assertSucceeds(
    updateDoc(doc(ownerCtx.firestore(), 'pets', 'pet1'), {
      notes: 'Le gusta caminar por la mañana.',
      updatedAt: serverTimestamp(),
    })
  );

  // Clinic A without grant blocked from changing pet1 weightKg
  await assertFails(
    updateDoc(doc(clinicACtx.firestore(), 'pets', 'pet1'), {
      weightKg: 15.2,
      updatedAt: serverTimestamp(),
    })
  );

  // Grant read-only -> clinic A still blocked from changing weightKg
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'healthAccessGrants', 'pet1_clinicA_owner'), {
      petId: 'pet1',
      petName: 'Luna',
      ownerId: 'owner1',
      ownerName: 'Tutor Uno',
      granteeClinicId: 'clinicA',
      granteeClinicName: 'Clínica Veterinaria Alfa',
      granteeClinicOwnerUid: 'clinicA_owner',
      scope: 'read',
      allowedCategories: ['resumen_sanitario', 'vacunas'],
      status: 'active',
      purpose: 'Consulta',
      expiresAtIso: '2027-12-31T00:00:00Z',
      expiresAt: Timestamp.fromDate(new Date('2027-12-31T00:00:00Z')),
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
  });

  await assertFails(
    updateDoc(doc(clinicACtx.firestore(), 'pets', 'pet1'), {
      weightKg: 15.2,
      updatedAt: serverTimestamp(),
    })
  );

  // Upgrade grant to clinical_write -> clinic A can update weightKg + updatedAt only, NOT owner fields or excluded categories
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), 'healthAccessGrants', 'pet1_clinicA_owner'), {
      scope: 'clinical_write',
    });
  });

  await assertSucceeds(
    updateDoc(doc(clinicACtx.firestore(), 'pets', 'pet1'), {
      weightKg: 15.2,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(clinicACtx.firestore(), 'pets', 'pet1'), {
      emergencyContact: '9999999',
      updatedAt: serverTimestamp(),
    })
  );
  // Bound staff member (medico_veterinario) with active membership & clinic grant can update weightKg
  await seedStaffMember({ uid: 'staff_weight_vet', email: 'weight@alfa.test', role: 'medico_veterinario' });
  const staffWeightCtx = testEnv.authenticatedContext('staff_weight_vet', { email_verified: true });
  await assertSucceeds(
    updateDoc(doc(staffWeightCtx.firestore(), 'pets', 'pet1'), {
      weightKg: 15.4,
      updatedAt: serverTimestamp(),
    })
  );

  // Excluded category ('examen') blocked even with clinical_write
  await assertFails(
    setDoc(doc(clinicACtx.firestore(), 'pets', 'pet1', 'records', 'rec_excluded_cat'), {
      petId: 'pet1',
      ownerId: 'owner1',
      category: 'examen',
      title: 'Hemograma no autorizado',
      date: '2026-11-28',
      clinicOrVet: 'Clínica Veterinaria Alfa',
      severityOrDose: '',
      nextDueDate: '',
      status: 'completado',
      notes: '',
      creatorUid: 'clinicA_owner',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
});

test('Firestore Emulator: provisional patient linking enforces clinical role + idempotency lock, and clinicalFiles/Quarantine/Audit block direct client mutations', async () => {
  await seedClinicAndPet();
  await seedStaffMember({ uid: 'staff_vet_link', email: 'vetlink@alfa.test', role: 'medico_veterinario' });
  await seedStaffMember({ uid: 'staff_recep_link', email: 'receplink@alfa.test', role: 'recepcion' });

  const owner1Ctx = testEnv.authenticatedContext('owner1', { email_verified: true });
  const clinicBCtx = testEnv.authenticatedContext('clinicB_owner', { email_verified: true });
  const staffVetCtx = testEnv.authenticatedContext('staff_vet_link', { email_verified: true });
  const staffRecepCtx = testEnv.authenticatedContext('staff_recep_link', { email_verified: true });

  // Reception creates provisional patient during intake
  const provRef = doc(staffRecepCtx.firestore(), 'clinicVetOps', 'prov_emu_intake_1');
  await assertSucceeds(
    setDoc(provRef, {
      clinicOwnerId: 'clinicA_owner',
      clinicId: 'clinicA',
      petId: 'prov_emu_intake_1',
      ownerId: 'clinicA_owner',
      opType: 'provisional_patient',
      opDate: '2026-11-28',
      title: 'Luna Provisional',
      status: 'provisional_sin_vincular',
      actorUid: 'staff_recep_link',
      actorName: 'Recepción',
      payloadJson: '{"tempName":"Luna","species":"Perro"}',
      createdAtIso: '2026-11-28T08:00:00Z',
      updatedAtIso: '2026-11-28T08:00:00Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  // Reception CANNOT promote provisional_patient to vinculado_con_consentimiento
  await assertFails(
    updateDoc(provRef, {
      petId: 'pet1',
      ownerId: 'owner1',
      status: 'vinculado_con_consentimiento',
      updatedAtIso: '2026-11-28T09:00:00Z',
      updatedAt: serverTimestamp(),
    })
  );

  // Parallel idempotency lock race for provisional linking allows exactly 1 winner
  const linkLockId = 'idem_provisional_link_clinicA_prov_emu_intake_1';
  const tryLock = async (ctx: typeof staffVetCtx, uid: string) => {
    const db = ctx.firestore();
    const lockRef = doc(db, 'vetIdempotencyLocks', linkLockId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(lockRef);
      if (snap.exists()) throw new Error('ALREADY_LINKED');
      tx.set(lockRef, {
        clinicId: 'clinicA',
        clinicOwnerId: 'clinicA_owner',
        operationType: 'provisional_link',
        targetId: 'prov_emu_intake_1',
        createdByUid: uid,
        createdAtIso: '2026-11-28T09:01:00Z',
        createdAt: serverTimestamp(),
      });
    });
  };
  const lockRace = await Promise.allSettled([
    tryLock(staffVetCtx, 'staff_vet_link'),
    tryLock(staffRecepCtx, 'staff_recep_link'),
  ]);
  assert.equal(lockRace.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(lockRace.filter((r) => r.status === 'rejected').length, 1);

  // Authorized veterinarian CAN transition provisional_patient to vinculado_con_consentimiento
  await assertSucceeds(
    updateDoc(doc(staffVetCtx.firestore(), 'clinicVetOps', 'prov_emu_intake_1'), {
      petId: 'pet1',
      ownerId: 'owner1',
      status: 'vinculado_con_consentimiento',
      updatedAtIso: '2026-11-28T09:02:00Z',
      updatedAt: serverTimestamp(),
    })
  );

  // Seed clinicalFiles (standard + clinic_only) / clinicalQuarantine / clinicalFileAudit as Admin would
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'clinicalFiles', 'cfile_emu_1'), {
      fileId: 'cfile_emu_1',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      petId: 'pet1',
      ownerId: 'owner1',
      accessScope: 'clinic_and_authorized_owner',
      storagePath: 'clinicalFiles/clinicA/pet1/cfile_emu_1_rx.pdf',
      contentType: 'application/pdf',
      sizeBytes: 1500000,
      checksum: 'a'.repeat(64),
      uploadedBy: 'staff_vet_link',
      validationStatus: 'validated',
      lifecycleStatus: 'active',
      createdAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'clinicalFiles', 'cfile_emu_clinic_only'), {
      fileId: 'cfile_emu_clinic_only',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      petId: 'pet1',
      ownerId: 'owner1',
      accessScope: 'clinic_only',
      storagePath: 'clinicalFiles/clinicA/pet1/cfile_emu_clinic_only_internal.pdf',
      contentType: 'application/pdf',
      sizeBytes: 950000,
      checksum: 'b'.repeat(64),
      uploadedBy: 'staff_vet_link',
      validationStatus: 'validated',
      lifecycleStatus: 'active',
      createdAt: Timestamp.now(),
    });
    await setDoc(doc(db, 'healthAccessGrants', 'pet1_clinicB_owner'), {
      petId: 'pet1',
      ownerId: 'owner1',
      granteeClinicId: 'clinicB',
      granteeClinicOwnerUid: 'clinicB_owner',
      scope: 'read',
      allowedCategories: ['consultas', 'documentos'],
      status: 'active',
      expiresAtIso: '2029-12-31T00:00:00Z',
      expiresAt: Timestamp.fromDate(new Date('2029-12-31T00:00:00Z')),
    });
    await setDoc(doc(db, 'clinicalQuarantine', 'cquar_emu_1'), {
      quarantineId: 'cquar_emu_1',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      reasonCode: 'DANGEROUS_EXTENSION',
    });
    await setDoc(doc(db, 'clinicalFileAudit', 'cfaud_emu_1'), {
      auditId: 'cfaud_emu_1',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
      action: 'upload',
      outcome: 'allowed',
    });
  });

  // Authorized owner & clinic staff can read shared clinicalFiles; owner cannot read clinic_only; cross-clinic B cannot even with a pet grant; ALL client writes fail
  await assertSucceeds(getDoc(doc(owner1Ctx.firestore(), 'clinicalFiles', 'cfile_emu_1')));
  await assertFails(getDoc(doc(owner1Ctx.firestore(), 'clinicalFiles', 'cfile_emu_clinic_only')));
  await assertSucceeds(getDoc(doc(staffVetCtx.firestore(), 'clinicalFiles', 'cfile_emu_1')));
  await assertSucceeds(getDoc(doc(staffVetCtx.firestore(), 'clinicalFiles', 'cfile_emu_clinic_only')));
  await assertFails(getDoc(doc(clinicBCtx.firestore(), 'clinicalFiles', 'cfile_emu_1')));

  await assertFails(
    setDoc(doc(staffVetCtx.firestore(), 'clinicalFiles', 'cfile_client_forged'), {
      fileId: 'cfile_client_forged',
      clinicId: 'clinicA',
      clinicOwnerId: 'clinicA_owner',
    })
  );
  await assertFails(
    updateDoc(doc(owner1Ctx.firestore(), 'clinicalFiles', 'cfile_emu_1'), { lifecycleStatus: 'deleted' })
  );
  await assertFails(deleteDoc(doc(staffVetCtx.firestore(), 'clinicalFiles', 'cfile_emu_1')));

  // Quarantine is completely invisible to clients; Audit is read-only for clinic & denied to clinicB/owner
  await assertFails(getDoc(doc(staffVetCtx.firestore(), 'clinicalQuarantine', 'cquar_emu_1')));
  await assertFails(setDoc(doc(staffVetCtx.firestore(), 'clinicalQuarantine', 'cquar_client'), { x: 1 }));
  await assertSucceeds(getDoc(doc(staffVetCtx.firestore(), 'clinicalFileAudit', 'cfaud_emu_1')));
  await assertFails(getDoc(doc(clinicBCtx.firestore(), 'clinicalFileAudit', 'cfaud_emu_1')));
  await assertFails(setDoc(doc(staffVetCtx.firestore(), 'clinicalFileAudit', 'cfaud_forged'), { x: 1 }));
});

test('Firestore Emulator: suspended admin documents lose admin access while active and legacy admin documents remain compatible', async () => {
  const activeUid = 'admin_active_status';
  const suspendedUid = 'admin_suspended_status';
  const legacyUid = 'admin_legacy_status';
  const bootstrapUid = 'admin_bootstrap_suspended_status';
  const applicantUid = 'vet_applicant_status_check';

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'admins', activeUid), { email: 'active@zoovio.test', status: 'activo' });
    await setDoc(doc(db, 'admins', suspendedUid), { email: 'suspended@zoovio.test', status: 'suspendido' });
    await setDoc(doc(db, 'admins', legacyUid), { email: 'legacy@zoovio.test' });
    await setDoc(doc(db, 'admins', bootstrapUid), {
      email: 'jerlinmurillomoreno@gmail.com',
      status: 'suspendido',
    });
    await setDoc(doc(db, 'vetRegistrations', applicantUid), {
      ownerId: applicantUid,
      approvalStatus: 'pendiente_revision',
    });
  });

  const activeCtx = testEnv.authenticatedContext(activeUid, { email: 'active@zoovio.test', email_verified: true });
  const suspendedCtx = testEnv.authenticatedContext(suspendedUid, { email: 'suspended@zoovio.test', email_verified: true });
  const legacyCtx = testEnv.authenticatedContext(legacyUid, { email: 'legacy@zoovio.test', email_verified: true });
  const bootstrapSuspendedCtx = testEnv.authenticatedContext(bootstrapUid, {
    email: 'jerlinmurillomoreno@gmail.com',
    email_verified: true,
  });
  const bootstrapFallbackCtx = testEnv.authenticatedContext('admin_bootstrap_without_doc', {
    email: 'jerlinmurillomoreno@gmail.com',
    email_verified: true,
  });

  await assertSucceeds(getDoc(doc(activeCtx.firestore(), 'vetRegistrations', applicantUid)));
  await assertFails(getDoc(doc(suspendedCtx.firestore(), 'vetRegistrations', applicantUid)));
  await assertFails(getDoc(doc(bootstrapSuspendedCtx.firestore(), 'vetRegistrations', applicantUid)));
  // Older admin documents without a status field remain accepted during migration.
  await assertSucceeds(getDoc(doc(legacyCtx.firestore(), 'vetRegistrations', applicantUid)));
  // Keep the bootstrap email fallback only while its admin document is absent.
  await assertSucceeds(getDoc(doc(bootstrapFallbackCtx.firestore(), 'vetRegistrations', applicantUid)));
});

test('Firestore Emulator: admin workflow approves/rejects vetRegistrations and blocks applicant self-approval or post-rejection reset', async () => {
  const applicantUid = 'vet_applicant_emu';
  const adminUid = 'admin_emu';
  const outsiderUid = 'outsider_emu';

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'admins', adminUid), { email: 'admin@zoovio.test' });
  });

  const applicantCtx = testEnv.authenticatedContext(applicantUid, { email_verified: true });
  const adminCtx = testEnv.authenticatedContext(adminUid, {
    email: 'admin@zoovio.test',
    email_verified: true,
  });
  const outsiderCtx = testEnv.authenticatedContext(outsiderUid, { email_verified: true });

  // The registration wizard must be able to check for a missing own record.
  await assertSucceeds(getDoc(doc(applicantCtx.firestore(), 'vetRegistrations', applicantUid)));
  await assertFails(getDoc(doc(outsiderCtx.firestore(), 'vetRegistrations', applicantUid)));

  // Applicant was admitted before submitting a pending vet registration.
  await testEnv.withSecurityRulesDisabled(async ctx =>
    setDoc(doc(ctx.firestore(), 'users', applicantUid), {
      uid: applicantUid,
      displayName: 'Clínica Aspirante',
      photoURL: '',
      preferredPortal: 'vet',
      accountType: 'vet',
      vetApprovalStatus: 'pendiente_revision',
      privacyPolicyAccepted: true,
      privacyPolicyVersion: '1.0',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    setDoc(doc(applicantCtx.firestore(), 'vetRegistrations', applicantUid), {
      ownerId: applicantUid,
      commercialName: 'Clínica Aspirante S.A.S.',
      nit: '901999888-1',
      corporateEmail: 'aspirante@zoovio.test',
      address: 'Av 19 # 100-10',
      city: 'Bogotá',
      businessPhone: '3007776655',
      contactName: 'Dr. Mateo',
      contactEmail: 'mateo@zoovio.test',
      contactPhone: '3007776655',
      responsibleVetName: 'Dr. Mateo',
      responsibleVetProfession: 'Médico Veterinario',
      professionalLicenseNumber: 'MP-99887',
      licenseIssuingEntity: 'COMVEZCOL',
      supportingDocNames: ['diploma.pdf'],
      privacyPolicyAccepted: true,
      privacyPolicyVersion: '1.0',
      approvalStatus: 'pendiente_revision',
      reviewedByUid: '',
      reviewNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  );

  await assertSucceeds(updateDoc(doc(applicantCtx.firestore(), 'vetRegistrations', applicantUid), {
    supportingDocNames: ['diploma.pdf', 'licencia.pdf', 'certificado.pdf', 'registro.pdf', 'anexo.pdf'],
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(applicantCtx.firestore(), 'vetRegistrations', applicantUid), {
    supportingDocNames: ['diploma.pdf', { notAString: true }],
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(applicantCtx.firestore(), 'vetRegistrations', applicantUid), {
    supportingDocNames: ['diploma.pdf', 'x'.repeat(201)],
    updatedAt: serverTimestamp(),
  }));
  // Applicant and outsider CANNOT self-approve registration or user status
  await assertFails(
    updateDoc(doc(applicantCtx.firestore(), 'vetRegistrations', applicantUid), {
      approvalStatus: 'aprobado',
      reviewedByUid: applicantUid,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(outsiderCtx.firestore(), 'vetRegistrations', applicantUid), {
      approvalStatus: 'aprobado',
      reviewedByUid: outsiderUid,
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(applicantCtx.firestore(), 'users', applicantUid), {
      vetApprovalStatus: 'aprobado',
      updatedAt: serverTimestamp(),
    })
  );

  // Verified Admin can approve, then reject, and rejected applicant cannot reset status back to pendiente_revision
  await assertSucceeds(
    updateDoc(doc(adminCtx.firestore(), 'vetRegistrations', applicantUid), {
      approvalStatus: 'aprobado',
      reviewedByUid: adminUid,
      reviewNotes: 'Documentos validados',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(adminCtx.firestore(), 'users', applicantUid), {
      vetApprovalStatus: 'aprobado',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(adminCtx.firestore(), 'vetRegistrations', applicantUid), {
      approvalStatus: 'rechazado',
      reviewedByUid: adminUid,
      reviewNotes: 'Matrícula vencida',
      updatedAt: serverTimestamp(),
    })
  );
  await assertSucceeds(
    updateDoc(doc(adminCtx.firestore(), 'users', applicantUid), {
      vetApprovalStatus: 'rechazado',
      updatedAt: serverTimestamp(),
    })
  );
  await assertFails(
    updateDoc(doc(applicantCtx.firestore(), 'users', applicantUid), {
      vetApprovalStatus: 'pendiente_revision',
      updatedAt: serverTimestamp(),
    })
  );
});

test('Firestore Emulator (nominal database): enforces firestore.rules directly on ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d in isolated emulator project', async () => {
  const firestoreHostPort = process.env.FIRESTORE_EMULATOR_HOST;
  const authHostPort = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  assert.ok(firestoreHostPort, 'FIRESTORE_EMULATOR_HOST must be set by Firebase Emulator');
  assert.ok(authHostPort, 'FIREBASE_AUTH_EMULATOR_HOST must be set by Firebase Emulator');

  const fsUrl = new URL(`http://${firestoreHostPort}`);
  const fsHost = fsUrl.hostname;
  const fsPort = Number(fsUrl.port || '8080');

  const adminApp = initializeAdminApp({ projectId: PROJECT_ID }, 'nominal-db-rules-admin');
  const adminDb = getAdminFirestore(adminApp, NOMINAL_DATABASE_ID);
  const adminAuth = getAdminAuth(adminApp);
  const password = 'NominalRules!2026';

  const ensureAuthUser = async (uid: string, email: string, emailVerified: boolean) => {
    try {
      await adminAuth.deleteUser(uid);
    } catch {
      // ignore if not present
    }
    await adminAuth.createUser({ uid, email, password, emailVerified });
  };

  const withSignedInNominalClient = async (
    email: string,
    fn: (db: Firestore) => Promise<void>
  ) => {
    const clientApp = initializeClientApp(
      { apiKey: 'local-emulator-key', projectId: PROJECT_ID },
      `nominal-client-${Date.now()}-${Math.random()}`
    );
    const clientAuth = getClientAuth(clientApp);
    connectAuthEmulator(clientAuth, `http://${authHostPort}`, { disableWarnings: true });
    await signInWithEmailAndPassword(clientAuth, email, password);
    const nominalDb = getClientFirestore(clientApp, NOMINAL_DATABASE_ID);
    connectFirestoreEmulator(nominalDb, fsHost, fsPort);
    try {
      await fn(nominalDb);
    } finally {
      await terminate(nominalDb);
      await deleteClientApp(clientApp);
    }
  };

  try {
    await Promise.all([
      ensureAuthUser('nom_owner', 'nom.owner@emu.test', true),
      ensureAuthUser('nom_clinic_a', 'nom.clinica@emu.test', true),
      ensureAuthUser('nom_clinic_b', 'nom.clinicb@emu.test', true),
      ensureAuthUser('nom_staff_vet', 'nom.staffvet@emu.test', true),
      ensureAuthUser('nom_unverified', 'nom.unver@emu.test', false),
      ensureAuthUser('nom_admin', 'nom.admin@emu.test', true),
    ]);

    const now = AdminTimestamp.now();
    await Promise.all([
      adminDb.collection('admins').doc('nom_admin').set({ email: 'nom.admin@emu.test' }),
      adminDb.collection('vetRegistrations').doc('nom_clinic_a').set({
        ownerId: 'nom_clinic_a',
        commercialName: 'Clínica Nominal Alfa',
        approvalStatus: 'aprobado',
        updatedAt: now,
      }),
      adminDb.collection('clinics').doc('nomClinicA').set({
        ownerId: 'nom_clinic_a',
        name: 'Clínica Nominal Alfa',
        isActive: true,
        updatedAt: now,
      }),
      adminDb.collection('vetRegistrations').doc('nom_clinic_b').set({
        ownerId: 'nom_clinic_b',
        commercialName: 'Clínica Nominal Beta',
        approvalStatus: 'aprobado',
        updatedAt: now,
      }),
      adminDb.collection('clinics').doc('nomClinicB').set({
        ownerId: 'nom_clinic_b',
        name: 'Clínica Nominal Beta',
        isActive: true,
        updatedAt: now,
      }),
      adminDb.collection('clinicMemberships').doc('nomClinicA_nom_staff_vet').set({
        clinicId: 'nomClinicA',
        clinicOwnerId: 'nom_clinic_a',
        clinicName: 'Clínica Nominal Alfa',
        memberUid: 'nom_staff_vet',
        memberEmail: 'nom.staffvet@emu.test',
        fullName: 'Dra. Nominal Staff',
        role: 'medico_veterinario',
        branchIds: ['main'],
        status: 'activo',
        createdAtIso: '2026-12-01T09:00:00Z',
        updatedAtIso: '2026-12-01T09:00:00Z',
        createdAt: now,
        updatedAt: now,
      }),
      adminDb.collection('clinicBindings').doc('nom_staff_vet').set({
        memberUid: 'nom_staff_vet',
        clinicId: 'nomClinicA',
        clinicOwnerId: 'nom_clinic_a',
        membershipId: 'nomClinicA_nom_staff_vet',
        updatedAtIso: '2026-12-01T09:00:00Z',
        updatedAt: now,
      }),
      adminDb.collection('pets').doc('nomPet1').set({
        ownerId: 'nom_owner',
        name: 'Kiwi',
        species: 'Perro',
        breed: 'Criolla',
        birthDate: '2022-04-01',
        weightKg: 12.0,
        sex: 'Hembra',
        microchip: '',
        neutered: true,
        photoUrl: '',
        emergencyContact: '3001112233',
        notes: '',
        createdAt: now,
        updatedAt: now,
      }),
      adminDb.collection('users').doc('nom_owner').set({uid:'nom_owner'}),
      adminDb.collection('users').doc('nom_staff_vet').set({uid:'nom_staff_vet'}),
      adminDb.collection('users').doc('nom_clinic_a').set({uid:'nom_clinic_a'}),
      adminDb.collection('users').doc('nom_clinic_b').set({uid:'nom_clinic_b'}),
      adminDb.collection('healthAccessGrants').doc('nomPet1_nom_clinic_a').set({
        petId: 'nomPet1',
        petName: 'Kiwi',
        ownerId: 'nom_owner',
        ownerName: 'Propietario Nominal',
        granteeClinicId: 'nomClinicA',
        granteeClinicName: 'Clínica Nominal Alfa',
        granteeClinicOwnerUid: 'nom_clinic_a',
        scope: 'clinical_write',
        allowedCategories: ['consultas', 'documentos'],
        status: 'active',
        purpose: 'Atención clínica',
        createdAt: now,
        updatedAt: now,
        expiresAtIso: '2029-12-31T00:00:00Z',
        expiresAt: AdminTimestamp.fromDate(new Date('2029-12-31T00:00:00Z')),
      }),
      adminDb.collection('healthAccessGrants').doc('nomPet1_nom_clinic_b').set({
        petId: 'nomPet1',
        petName: 'Kiwi',
        ownerId: 'nom_owner',
        ownerName: 'Propietario Nominal',
        granteeClinicId: 'nomClinicB',
        granteeClinicName: 'Clínica Nominal Beta',
        granteeClinicOwnerUid: 'nom_clinic_b',
        scope: 'read',
        allowedCategories: ['consultas', 'documentos'],
        status: 'active',
        purpose: 'Atención clínica',
        createdAt: now,
        updatedAt: now,
        expiresAtIso: '2029-12-31T00:00:00Z',
        expiresAt: AdminTimestamp.fromDate(new Date('2029-12-31T00:00:00Z')),
      }),
      adminDb.collection('clinicalFiles').doc('nom_cfile_shared').set({
        fileId: 'nom_cfile_shared',
        clinicId: 'nomClinicA',
        clinicOwnerId: 'nom_clinic_a',
        petId: 'nomPet1',
        ownerId: 'nom_owner',
        accessScope: 'clinic_and_authorized_owner',
        storagePath: 'clinicalFiles/nomClinicA/nomPet1/nom_cfile_shared.pdf',
        contentType: 'application/pdf',
        sizeBytes: 1_100_000,
        checksum: 'c'.repeat(64),
        uploadedBy: 'nom_staff_vet',
        validationStatus: 'validated',
        lifecycleStatus: 'active',
        createdAt: now,
      }),
      adminDb.collection('clinicalFiles').doc('nom_cfile_clinic_only').set({
        fileId: 'nom_cfile_clinic_only',
        clinicId: 'nomClinicA',
        clinicOwnerId: 'nom_clinic_a',
        petId: 'nomPet1',
        ownerId: 'nom_owner',
        accessScope: 'clinic_only',
        storagePath: 'clinicalFiles/nomClinicA/nomPet1/nom_cfile_clinic_only.pdf',
        contentType: 'application/pdf',
        sizeBytes: 900_000,
        checksum: 'd'.repeat(64),
        uploadedBy: 'nom_staff_vet',
        validationStatus: 'validated',
        lifecycleStatus: 'active',
        createdAt: now,
      }),
      adminDb.collection('clinicalQuarantine').doc('nom_quar_1').set({
        quarantineId: 'nom_quar_1',
        clinicId: 'nomClinicA',
        clinicOwnerId: 'nom_clinic_a',
      }),
      adminDb.collection('clinicalFileAudit').doc('nom_aud_1').set({
        auditId: 'nom_aud_1',
        clinicId: 'nomClinicA',
        clinicOwnerId: 'nom_clinic_a',
        action: 'upload',
      }),
      adminDb.collection('vetRegistrations').doc('nom_applicant').set({
        ownerId: 'nom_applicant',
        commercialName: 'Clínica Aspirante Nominal',
        nit: '900888777',
        corporateEmail: 'asp@zoovio.test',
        address: 'Calle 50 # 10-20',
        city: 'Cali',
        businessPhone: '3004445566',
        contactName: 'Dr. Nominal',
        contactEmail: 'dr@zoovio.test',
        contactPhone: '3004445566',
        responsibleVetName: 'Dr. Nominal',
        responsibleVetProfession: 'Médico Veterinario',
        professionalLicenseNumber: 'MP-55555',
        licenseIssuingEntity: 'COMVEZCOL',
        supportingDocNames: ['tarjeta.pdf'],
        privacyPolicyAccepted: true,
        privacyPolicyVersion: '1.0',
        approvalStatus: 'pendiente_revision',
        reviewedByUid: '',
        reviewNotes: '',
        createdAt: now,
        updatedAt: now,
      }),
    ]);

    // 1. Unverified account is blocked on nominal DB
    await withSignedInNominalClient('nom.unver@emu.test', async (db) => {
      await assertFails(getDoc(doc(db, 'pets', 'nomPet1')));
    });

    // 2. Owner reads shared pet & shared clinicalFile, is blocked from weightKg mutation, clinic_only file, and direct clinicalFiles write
    await withSignedInNominalClient('nom.owner@emu.test', async (db) => {
      await assertSucceeds(getDoc(doc(db, 'pets', 'nomPet1')));
      await assertSucceeds(getDoc(doc(db, 'clinicalFiles', 'nom_cfile_shared')));
      await assertFails(getDoc(doc(db, 'clinicalFiles', 'nom_cfile_clinic_only')));
      await assertFails(
        updateDoc(doc(db, 'pets', 'nomPet1'), { weightKg: 13.5, updatedAt: serverTimestamp() })
      );
      await assertFails(
        setDoc(doc(db, 'clinicalFiles', 'nom_forged'), { fileId: 'nom_forged', clinicId: 'nomClinicA' })
      );
    });

    // 3. Bound Clinic A staff operates on nominal DB, reads clinic_only & audit, cannot touch quarantine or bypass clinicalFiles write lock
    await withSignedInNominalClient('nom.staffvet@emu.test', async (db) => {
      await assertSucceeds(getDoc(doc(db, 'clinicalFiles', 'nom_cfile_shared')));
      await assertSucceeds(getDoc(doc(db, 'clinicalFiles', 'nom_cfile_clinic_only')));
      await assertSucceeds(getDoc(doc(db, 'clinicalFileAudit', 'nom_aud_1')));
      await assertFails(getDoc(doc(db, 'clinicalQuarantine', 'nom_quar_1')));
      await assertFails(
        setDoc(doc(db, 'clinicalFiles', 'nom_staff_forged'), { fileId: 'nom_staff_forged' })
      );
      await assertSucceeds(
        setDoc(doc(db, 'clinicVetOps', 'nom_triage_1'), {
          clinicOwnerId: 'nom_clinic_a',
          clinicId: 'nomClinicA',
          branchId: 'main',
          petId: 'nomPet1',
          ownerId: 'nom_owner',
          opType: 'triage',
          opDate: '2026-12-01',
          title: 'Triaje nominal',
          status: 'en_espera',
          actorUid: 'nom_staff_vet',
          actorName: 'Dra. Nominal Staff',
          payloadJson: '{"priority":"urgente_II"}',
          createdAtIso: '2026-12-01T10:00:00Z',
          updatedAtIso: '2026-12-01T10:00:00Z',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    });

    // 4. Cross-tenant Clinic B is blocked from Clinic A clinicalFiles (even with active pet grant), clinicVetOps, and clinicalFileAudit
    await withSignedInNominalClient('nom.clinicb@emu.test', async (db) => {
      await assertFails(getDoc(doc(db, 'clinicalFiles', 'nom_cfile_shared')));
      await assertFails(getDoc(doc(db, 'clinicVetOps', 'nom_triage_1')));
      await assertFails(getDoc(doc(db, 'clinicalFileAudit', 'nom_aud_1')));
      await assertFails(
        updateDoc(doc(db, 'vetRegistrations', 'nom_applicant'), {
          approvalStatus: 'aprobado',
          reviewedByUid: 'nom_clinic_b',
          updatedAt: serverTimestamp(),
        })
      );
    });

    // 5. Verified Admin can approve registration on nominal DB
    await withSignedInNominalClient('nom.admin@emu.test', async (db) => {
      await assertSucceeds(
        updateDoc(doc(db, 'vetRegistrations', 'nom_applicant'), {
          approvalStatus: 'aprobado',
          reviewedByUid: 'nom_admin',
          reviewNotes: 'Validado en DB nominal',
          updatedAt: serverTimestamp(),
        })
      );
    });

    // 6. Owner revokes Clinic A access grant -> Clinic A immediately loses read access to the patient
    await withSignedInNominalClient('nom.owner@emu.test', async (db) => {
      await assertSucceeds(
        updateDoc(doc(db, 'healthAccessGrants', 'nomPet1_nom_clinic_a'), {
          status: 'revoked',
          revokedAtIso: '2026-12-02T12:00:00Z',
          updatedAt: serverTimestamp(),
        })
      );
    });
    await withSignedInNominalClient('nom.staffvet@emu.test', async (db) => {
      await assertFails(getDoc(doc(db, 'pets', 'nomPet1')));
    });

    // 7. Pilot collections, onboarding, review-gated legal publication & acceptance on nominal DB
    await withSignedInNominalClient('nom.owner@emu.test', async (db) => {
      // Onboarding state: owner can create/read own, blocked from another user's onboarding
      await assertSucceeds(
        setDoc(doc(db, 'users', 'nom_owner', 'onboarding', 'state'), {
          uid: 'nom_owner',
          roleContext: 'owner',
          completedSteps: ['perfil_mascota'],
          setupCompleted: false,
          tourCompleted: false,
          tourStep: 1,
          updatedAtIso: '2026-12-02T12:00:00Z',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(getDoc(doc(db, 'users', 'nom_clinic_a', 'onboarding', 'state')));

      // Pilot feedback: owner can create nuevo, cannot self-resolve
      await assertSucceeds(
        setDoc(doc(db, 'pilotFeedback', 'nom_fb_1'), {
          authorUid: 'nom_owner',
          authorName: 'Propietario Nominal',
          portalMode: 'owner',
          moduleId: 'salud',
          category: 'sugerencia',
          severity: 'media',
          status: 'nuevo',
          title: 'Recordatorio de vacuna',
          description: 'Sería útil ver la fecha sugerida en el encabezado de la tarjeta.',
          createdAtIso: '2026-12-02T12:05:00Z',
          updatedAtIso: '2026-12-02T12:05:00Z',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(db, 'pilotFeedback', 'nom_fb_1'), {
          status: 'resuelto',
          updatedAtIso: '2026-12-02T12:06:00Z',
          updatedAt: serverTimestamp(),
        })
      );

      // Pilot analytics event: immutable after creation
      await assertSucceeds(
        setDoc(doc(db, 'pilotAnalyticsEvents', 'nom_evt_1'), {
          uid: 'nom_owner',
          roleContext: 'owner',
          moduleId: 'salud',
          eventType: 'module_visit',
          actionName: 'open_salud',
          dayKey: '2026-12-02',
          createdAtIso: '2026-12-02T12:07:00Z',
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(deleteDoc(doc(db, 'pilotAnalyticsEvents', 'nom_evt_1')));
    });

    // Admin manages pilotParticipants & review-gated legalDocuments on nominal DB
    await withSignedInNominalClient('nom.admin@emu.test', async (db) => {
      await assertSucceeds(
        setDoc(doc(db, 'pilotParticipants', 'nom_part_1'), {
          email: 'nom.owner@emu.test',
          uid: 'nom_owner',
          displayName: 'Propietario Piloto',
          participantType: 'owner',
          status: 'invitado',
          inviteCode: 'ZOOVIO-01',
          cohortTag: 'piloto-dic',
          invitedByUid: 'nom_admin',
          createdAtIso: '2026-12-02T12:10:00Z',
          updatedAtIso: '2026-12-02T12:10:00Z',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );

      // Create draft legal document -> cannot skip review directly to publicado
      await assertSucceeds(
        setDoc(doc(db, 'legalDocuments', 'nom_legal_v1'), {
          docType: 'consentimiento_piloto',
          version: '1.0',
          title: 'Consentimiento Piloto Zoovio PET',
          summary: 'Términos de participación en piloto controlado sin costo.',
          bodyMarkdown: 'Documento legal de prueba para validar flujo de revisión y publicación.',
          status: 'borrador',
          requiresReacceptance: true,
          authorUid: 'nom_admin',
          createdAtIso: '2026-12-02T12:11:00Z',
          updatedAtIso: '2026-12-02T12:11:00Z',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      await assertFails(
        updateDoc(doc(db, 'legalDocuments', 'nom_legal_v1'), {
          status: 'publicado',
          publishedByUid: 'nom_admin',
          publishedAtIso: '2026-12-02T12:12:00Z',
          updatedAtIso: '2026-12-02T12:12:00Z',
          updatedAt: serverTimestamp(),
        })
      );
    });

    // Owner reads active participant invite, CANNOT read unpublished legal draft or accept it
    await withSignedInNominalClient('nom.owner@emu.test', async (db) => {
      await assertSucceeds(getDoc(doc(db, 'pilotParticipants', 'nom_part_1')));
      await assertFails(getDoc(doc(db, 'legalDocuments', 'nom_legal_v1')));
      await assertFails(
        setDoc(doc(db, 'legalAcceptances', 'nom_owner_nom_legal_v1'), {
          uid: 'nom_owner',
          docId: 'nom_legal_v1',
          docType: 'consentimiento_piloto',
          version: '1.0',
          roleContext: 'owner',
          acceptedAtIso: '2026-12-02T12:13:00Z',
          createdAt: serverTimestamp(),
        })
      );
    });

    // Admin completes review workflow: borrador -> en_revision -> aprobado -> publicado, and revokes participant
    await withSignedInNominalClient('nom.admin@emu.test', async (db) => {
      await assertSucceeds(
        updateDoc(doc(db, 'legalDocuments', 'nom_legal_v1'), {
          status: 'en_revision',
          updatedAtIso: '2026-12-02T12:14:00Z',
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(db, 'legalDocuments', 'nom_legal_v1'), {
          status: 'aprobado',
          reviewerUid: 'nom_admin',
          reviewerName: 'Revisor Legal Zoovio',
          reviewNotes: 'Cláusulas de piloto verificadas y aprobadas.',
          reviewedAtIso: '2026-12-02T12:15:00Z',
          updatedAtIso: '2026-12-02T12:15:00Z',
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(db, 'legalDocuments', 'nom_legal_v1'), {
          status: 'publicado',
          publishedByUid: 'nom_admin',
          publishedAtIso: '2026-12-02T12:16:00Z',
          updatedAtIso: '2026-12-02T12:16:00Z',
          updatedAt: serverTimestamp(),
        })
      );
      await assertSucceeds(
        updateDoc(doc(db, 'pilotParticipants', 'nom_part_1'), {
          status: 'revocado',
          updatedAtIso: '2026-12-02T12:17:00Z',
          updatedAt: serverTimestamp(),
        })
      );
    });

    // Owner can now read & accept published legal document, and is blocked from reading revoked pilot participant record
    await withSignedInNominalClient('nom.owner@emu.test', async (db) => {
      await assertFails(getDoc(doc(db, 'pilotParticipants', 'nom_part_1')));
      await assertSucceeds(getDoc(doc(db, 'legalDocuments', 'nom_legal_v1')));
      await assertSucceeds(
        setDoc(doc(db, 'legalAcceptances', 'nom_owner_nom_legal_v1'), {
          uid: 'nom_owner',
          docId: 'nom_legal_v1',
          docType: 'consentimiento_piloto',
          version: '1.0',
          roleContext: 'owner',
          acceptedAtIso: '2026-12-02T12:18:00Z',
          createdAt: serverTimestamp(),
        })
      );
      await assertFails(deleteDoc(doc(db, 'legalAcceptances', 'nom_owner_nom_legal_v1')));
    });
  } finally {
    await deleteAdminApp(adminApp);
  }
});




test('Firestore Emulator: consultation and health audit commit atomically with granted clinical role', async () => {
  await seedClinicAndPet();
  await seedStaffMember({ uid: 'staff_continuity', email: 'continuity@alfa.test', role: 'medico_veterinario' });
  await testEnv.withSecurityRulesDisabled(async(ctx)=>{
    await setDoc(doc(ctx.firestore(),'healthAccessGrants','pet1_clinicA_owner'),{
      petId:'pet1',petName:'Luna',ownerId:'owner1',ownerName:'Tutor Uno',
      granteeClinicId:'clinicA',granteeClinicName:'Clínica Veterinaria Alfa',granteeClinicOwnerUid:'clinicA_owner',
      scope:'clinical_write',allowedCategories:['consultas'],status:'active',purpose:'Atención clínica',
      expiresAtIso:'2028-12-31T00:00:00Z',expiresAt:Timestamp.fromDate(new Date('2028-12-31T00:00:00Z')),
      createdAt:Timestamp.now(),updatedAt:Timestamp.now(),
    });
  });
  const clinicDb=testEnv.authenticatedContext('staff_continuity',{email_verified:true}).firestore();
  const ownerDb=testEnv.authenticatedContext('owner1',{email_verified:true}).firestore();
  const makeBatch=(id:string,actorUid:string)=>{
    const batch=writeBatch(clinicDb);
    batch.set(doc(clinicDb,'pets','pet1','records',id),{
      petId:'pet1',ownerId:'owner1',category:'consulta',title:'Consulta de continuidad',date:'2026-12-04',
      clinicOrVet:'Clínica Veterinaria Alfa',severityOrDose:'14.2 kg',nextDueDate:'2026-12-10',status:'vigente',
      notes:'Análisis / Diagnóstico (A): observación sintética',clinicId:'clinicA',clinicOwnerId:'clinicA_owner',
      professionalId:'Médico veterinario',creatorUid:'staff_continuity',sourceType:'clinic_emr',
      verificationStatus:'registro_clinico_verificado',verifiedByUid:'staff_continuity',verifiedAtIso:'2026-12-04T10:00:00Z',
      createdAt:serverTimestamp(),updatedAt:serverTimestamp()
    });
    batch.set(doc(clinicDb,'healthAuditLogs','audit_'+id),{
      petId:'pet1',ownerId:'owner1',actorUid,actorName:'Clínica Veterinaria Alfa',actorRole:'vet',
      action:'finalizar_consulta_vet',targetType:'record',targetId:id,summary:'Consulta clínica finalizada',
      createdAtIso:'2026-12-04T10:00:00Z',createdAt:serverTimestamp()
    });
    return batch.commit();
  };
  await assertSucceeds(makeBatch('continuity_ok','staff_continuity'));
  assert.equal((await assertSucceeds(getDoc(doc(ownerDb,'pets','pet1','records','continuity_ok')))).data()?.nextDueDate,'2026-12-10');
  assert.equal((await assertSucceeds(getDoc(doc(ownerDb,'healthAuditLogs','audit_continuity_ok')))).data()?.targetId,'continuity_ok');
  await assertFails(makeBatch('continuity_denied','spoofed_actor'));
  await testEnv.withSecurityRulesDisabled(async(ctx)=>{
    assert.equal((await getDoc(doc(ctx.firestore(),'pets','pet1','records','continuity_denied'))).exists(),false);
    assert.equal((await getDoc(doc(ctx.firestore(),'healthAuditLogs','audit_continuity_denied'))).exists(),false);
  });
});


test('Firestore Emulator: Intelligent Flow isolates fictional owners and clinics, for direct reads and lists', async () => {
  await seedClinicAndPet();
  await testEnv.withSecurityRulesDisabled(async(ctx)=>{
    const db=ctx.firestore();
    const pet=(await getDoc(doc(db,'pets','pet1'))).data()!;
    await setDoc(doc(db,'pets','pet2'),{...pet,ownerId:'owner2',name:'Milo',microchip:'900123457'});
    for (const [petId,ownerId] of [['pet1','owner1'],['pet2','owner2']]) {
      await setDoc(doc(db,'pets',petId,'records','care'),{
        petId,ownerId,category:'consulta',title:'Control sintético',date:'2026-12-04',nextDueDate:'2026-12-20',
        clinicOrVet:'Clínica ficticia',severityOrDose:'',status:'vigente',notes:'Registro sintético',
        clinicId:'clinicA',clinicOwnerId:'clinicA_owner',sourceType:'clinic_emr',verificationStatus:'registro_clinico_verificado',
        createdAt:Timestamp.now(),updatedAt:Timestamp.now(),
      });
    }
    await setDoc(doc(db,'healthAccessGrants','pet1_clinicA_owner'),{
      petId:'pet1',petName:'Luna',ownerId:'owner1',ownerName:'Tutor Uno',granteeClinicId:'clinicA',
      granteeClinicName:'Clínica Veterinaria Alfa',granteeClinicOwnerUid:'clinicA_owner',
      scope:'clinical_write',allowedCategories:['consultas'],status:'active',purpose:'Atención clínica',
      expiresAtIso:'2028-12-31T00:00:00Z',expiresAt:Timestamp.fromDate(new Date('2028-12-31T00:00:00Z')),
      createdAt:Timestamp.now(),updatedAt:Timestamp.now(),
    });
  });
  const db=(uid:string)=>testEnv.authenticatedContext(uid,{email_verified:true}).firestore();
  for(const [uid,own,foreign] of [['owner1','pet1','pet2'],['owner2','pet2','pet1']]){
    const owner=db(uid);
    await assertSucceeds(getDoc(doc(owner,'pets',own)));
    await assertFails(getDoc(doc(owner,'pets',foreign)));
    const listed=await assertSucceeds(getDocs(query(collection(owner,'pets'),where('ownerId','==',uid))));
    assert.deepEqual(listed.docs.map(d=>d.id),[own]);
    await assertFails(getDocs(collection(owner,'pets')));
    await assertSucceeds(getDoc(doc(owner,'pets',own,'records','care')));
    await assertFails(getDoc(doc(owner,'pets',foreign,'records','care')));
    await assertFails(getDocs(collection(owner,'pets',foreign,'records')));
  }
  const alfa=db('clinicA_owner'), beta=db('clinicB_owner');
  await assertSucceeds(getDoc(doc(alfa,'pets','pet1','records','care')));
  await assertFails(getDocs(collection(alfa,'pets','pet1','records')));
  await assertSucceeds(getDocs(query(collection(alfa,'pets','pet1','records'),where('category','==','consulta'))));
  await assertFails(getDoc(doc(alfa,'pets','pet2')));
  await assertFails(getDoc(doc(alfa,'pets','pet2','records','care')));
  await assertFails(getDocs(collection(alfa,'pets','pet2','records')));
  await assertFails(getDoc(doc(beta,'pets','pet1')));
  await assertFails(getDoc(doc(beta,'pets','pet1','records','care')));
  await assertFails(getDocs(collection(beta,'pets','pet1','records')));
});

test('administrative assistant can manage only own clinic catalogue and cannot restore archived records', async () => {
  await seedClinicAndPet();
  await seedStaffMember({uid:'staff_admin_assist',email:'assist@alfa.test',role:'auxiliar_administrativo'});
  await seedStaffMember({uid:'staff_admin_suspended',email:'suspended@alfa.test',role:'auxiliar_administrativo',status:'suspendido'});
  const db = testEnv.authenticatedContext('staff_admin_assist',{email_verified:true,email:'assist@alfa.test'}).firestore();
  const suspended = testEnv.authenticatedContext('staff_admin_suspended',{email_verified:true,email:'suspended@alfa.test'}).firestore();
  const ref = doc(db,'clinicServices','service_admin');
  const data = {clinicId:'clinicA',ownerId:'clinicA_owner',category:'consulta',name:'Consulta demo',description:'Descripción',durationMinutes:30,priceCop:65000,isActive:true,createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
  await assertSucceeds(setDoc(ref,data));
  await assertFails(setDoc(doc(db,'clinicServices','service_other'),{...data,clinicId:'clinicB',ownerId:'clinicB_owner'}));
  await assertFails(setDoc(doc(suspended,'clinicServices','service_suspended'),data));
  await assertSucceeds(setDoc(ref,{name:'Consulta corregida',priceCop:70000,updatedAt:serverTimestamp()},{merge:true}));
  await assertFails(setDoc(ref,{ownerId:'clinicB_owner',updatedAt:serverTimestamp()},{merge:true}));
  await assertFails(setDoc(ref,{isArchived:true,updatedAt:serverTimestamp()},{merge:true}));
  await assertSucceeds(setDoc(ref,{isActive:false,updatedAt:serverTimestamp()},{merge:true}));
  await assertSucceeds(setDoc(ref,{isActive:true,updatedAt:serverTimestamp()},{merge:true}));
  await assertSucceeds(setDoc(ref,{isActive:false,isArchived:true,updatedAt:serverTimestamp()},{merge:true}));
  await assertFails(setDoc(ref,{isActive:true,isArchived:false,updatedAt:serverTimestamp()},{merge:true}));
  await assertFails(deleteDoc(ref));
  await assertSucceeds(setDoc(doc(db,'clinics','clinicA'),{catalogConfigured:true,updatedAt:serverTimestamp()},{merge:true}));
  await assertFails(setDoc(doc(db,'clinics','clinicA'),{name:'Cambio no autorizado',updatedAt:serverTimestamp()},{merge:true}));
  await assertFails(setDoc(doc(db,'clinics','clinicB'),{catalogConfigured:true,updatedAt:serverTimestamp()},{merge:true}));
});

test('administrative assistant can read operational entries but not clinical operations or medication plans', async () => {
  await seedClinicAndPet();
  await seedStaffMember({uid:'staff_admin_scope',email:'scope@alfa.test',role:'auxiliar_administrativo'});
  await testEnv.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const common = {clinicId:'clinicA',clinicOwnerId:'clinicA_owner'};
    await setDoc(doc(db,'clinicVetOps','admin_branch'),{...common,opType:'branch'});
    await setDoc(doc(db,'clinicVetOps','admin_wait'),{...common,opType:'waitlist'});
    await setDoc(doc(db,'clinicVetOps','clinical_hospital'),{...common,opType:'hospitalization'});
    await setDoc(doc(db,'medicationPlans','clinical_rx'),{clinicOwnerId:'clinicA_owner',ownerId:'owner1'});
    await setDoc(doc(db,'clinicalFiles','clinical_file'),{clinicOwnerId:'clinicA_owner',ownerId:'owner1'});
    await setDoc(doc(db,'sharedPackets','clinical_packet'),{clinicOwnerId:'clinicA_owner',ownerId:'owner1'});
  });
  const db = testEnv.authenticatedContext('staff_admin_scope',{email_verified:true,email:'scope@alfa.test'}).firestore();
  await assertSucceeds(getDoc(doc(db,'clinicVetOps','admin_branch')));
  await assertSucceeds(getDocs(query(collection(db,'clinicVetOps'),where('clinicOwnerId','==','clinicA_owner'),where('opType','in',['branch','waitlist','schedule_block','provisional_patient']))));
  await assertFails(getDocs(query(collection(db,'clinicVetOps'),where('clinicOwnerId','==','clinicA_owner'))));
  await assertFails(getDoc(doc(db,'clinicVetOps','clinical_hospital')));
  await assertFails(getDoc(doc(db,'medicationPlans','clinical_rx')));
  await assertFails(getDoc(doc(db,'clinicalFiles','clinical_file')));
  await assertFails(getDoc(doc(db,'sharedPackets','clinical_packet')));
});

test('Reliability: atomic direct message replay does not duplicate messages or unread counts', async () => {
  const { executeSyncOperationToFirestore } = await import('../../src/lib/offlineSync');
  await seedClinicAndPet();
  await testEnv.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'chatThreads', 'reliability_thread'), {
      ownerId: 'owner1', ownerName: 'Owner', petId: 'pet1', petName: 'Luna',
      clinicId: 'clinicA', clinicName: 'Clínica Alfa', clinicOwnerId: 'clinicA_owner',
      lastMessage: '', lastSenderRole: 'owner', lastMessageAt: Timestamp.now(),
      createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
      unreadOwnerCount: 0, unreadVetCount: 0, archivedByOwner: false, archivedByVet: false,
    });
  });
  const db = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore() as unknown as Firestore;
  const op = {
    kind: 'send_chat_message' as const, opId: 'reliability_op', createdAtIso: new Date().toISOString(),
    threadId: 'reliability_thread', messageId: 'reliability_msg',
    message: { ownerId: 'owner1', clinicOwnerId: 'clinicA_owner', senderId: 'owner1',
      senderName: 'Owner', senderRole: 'owner' as const, messageType: 'texto' as const,
      healthStatus: '' as const, text: 'Mensaje de prueba', attachmentPacketId: '', attachmentTitle: '' },
  };
  await Promise.all([
    assertSucceeds(executeSyncOperationToFirestore(db, 'owner1', op)),
    assertSucceeds(executeSyncOperationToFirestore(db, 'owner1', op)),
  ]);
  await assertSucceeds(executeSyncOperationToFirestore(db, 'owner1', op));
  const thread = await getDoc(doc(db, 'chatThreads', op.threadId));
  assert.equal(thread.data()?.unreadVetCount, 1);
  const messages = await getDocs(query(collection(db, 'chatThreads', op.threadId, 'messages'), where('ownerId', '==', 'owner1')));
  assert.equal(messages.size, 1);
  // Distinct legitimate sends may share content; only the same operation ID is deduplicated.
  const voiceOp = { ...op, opId: 'reliability_voice_op', messageId: 'reliability_voice_msg',
    message: { ...op.message, messageType: 'nota_voz' as const, text: 'Nota de voz de prueba' },
    attachment: { attachmentId: 'reliability_voice_att', attachmentType: 'nota_voz' as const,
      durationSeconds: 1, transcription: 'Texto ficticio', fileName: 'voice.webm',
      mimeType: 'audio/webm', fileDataUrl: 'data:audio/webm;base64,AAAA' },
  };
  await assertSucceeds(executeSyncOperationToFirestore(db, 'owner1', voiceOp));
  await assertSucceeds(executeSyncOperationToFirestore(db, 'owner1', voiceOp));
  assert.equal((await getDoc(doc(db, 'chatThreads', op.threadId))).data()?.unreadVetCount, 2);
  assert.equal((await getDoc(doc(db, 'chatThreads', op.threadId, 'attachments', voiceOp.attachment.attachmentId))).data()?.transcription, 'Texto ficticio');
  const outsider = testEnv.authenticatedContext('outsider', { email_verified: true }).firestore() as unknown as Firestore;
  await assertFails(executeSyncOperationToFirestore(outsider, 'outsider', op));
});

test('a verified tutor can issue and revoke a minimal emergency QR', async () => {
  const uid = 'owner1';
  const pet = 'pet-emergency-fixture';
  const expiry = new Date(Date.now() + 3_600_000);
  await testEnv.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'pets', pet), { ownerId: uid });
  });
  const owner = testEnv.authenticatedContext(uid, { email_verified: true }).firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  for (const count of [0, 5, 20]) {
    const tokenId = 'emergency-fixture-token-' + count;
    const token = doc(owner, 'qrAccessTokens', tokenId);
    const publicToken = doc(visitor, 'qrAccessTokens', tokenId);
    const audit = doc(owner, 'auditLogs', 'emergency-fixture-audit-' + count);
    const allergiesSummary = Array.from({ length: count }, (_, i) => 'Alergia ficticia ' + i);
    const batch = writeBatch(owner);
    batch.set(token, {
      tokenId, petId: pet, ownerId: uid, passportCode: 'ZV-FICTICIO',
      accessLevel: 'publico_limitado', recipientLabel: 'Acceso rápido de emergencia', revoked: false,
      expiresAtIso: expiry.toISOString(), expiresAt: Timestamp.fromDate(expiry),
      petName: 'Mascota ficticia', petSpecies: 'Perro', petPhotoUrl: '', physicalTraits: '', habitualClinic: '',
      emergencyContactLine: 'Contacto protegido por configuración de privacidad del propietario',
      allergiesSummary,
      publicVisibility: { showAllergies: count > 0, showPhoto: false, showPhysicalTraits: false,
        showEmergencyContact: false, showHabitualClinic: false, showLostBanner: false },
      createdByName: 'Tutor Zoovio Pet', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
    batch.set(audit, {
      ownerId: uid, petId: pet, actorUid: uid, actorName: 'Tutor ficticio',
      action: 'crear_enlace_qr', targetLabel: 'QR publico_limitado', details: 'Emisión sintética',
      createdAt: serverTimestamp(),
    });
    await assertSucceeds(batch.commit());
    const ownerData = (await assertSucceeds(getDoc(token))).data();
    assert.deepEqual(ownerData?.allergiesSummary, allergiesSummary);
    const invalidExtraFieldToken = doc(owner, 'qrAccessTokens', tokenId + '-extra');
    await assertFails(setDoc(invalidExtraFieldToken, {
      ...ownerData,
      tokenId: tokenId + '-extra',
      medicationsSummary: ['Resumen clínico no permitido en QR público'],
    }));
    assert.equal('microchip' in (ownerData || {}), false);
    assert.equal('petWeightLabel' in (ownerData || {}), false);
    assert.equal('medicationsSummary' in (ownerData || {}), false);
    assert.equal('recentClinicalSummary' in (ownerData || {}), false);
    await assertFails(getDoc(publicToken));
    assert.equal((await assertSucceeds(getDoc(audit))).exists(), true);
    await assertSucceeds(updateDoc(token, { revoked: true, updatedAt: serverTimestamp() }));
    await assertFails(getDoc(publicToken));
    assert.equal((await assertSucceeds(getDoc(token))).data()?.revoked, true);
  }
});

test('QR token documents are owner-only; public and recipient views use the sanitized server route', async () => {
  const uid = 'owner1';
  const pet = 'pet-qr-scope-fixture';
  const expiry = new Date(Date.now() + 3_600_000);
  await testEnv.withSecurityRulesDisabled(async ctx => {
    await setDoc(doc(ctx.firestore(), 'pets', pet), { ownerId: uid });
  });
  const owner = testEnv.authenticatedContext(uid, { email_verified: true }).firestore();
  const visitor = testEnv.unauthenticatedContext().firestore();
  const verifiedOutsider = testEnv.authenticatedContext('outsider', { email_verified: true }).firestore();
  const unverifiedOutsider = testEnv.authenticatedContext('outsider', { email_verified: false }).firestore();

  const base = {
    petId: pet, ownerId: uid, passportCode: 'ZV-FICTICIO', recipientLabel: 'Alcance QR', revoked: false,
    expiresAtIso: expiry.toISOString(), expiresAt: Timestamp.fromDate(expiry),
    petName: 'Mascota ficticia', petSpecies: 'Perro', petBreed: '', petSex: '', petBirthDate: '',
    petWeightLabel: '', petPhotoUrl: '', physicalTraits: '', microchip: '', habitualClinic: '',
    emergencyContactLine: 'Contacto protegido por configuración de privacidad del propietario',
    allergiesSummary: [], chronicSummary: [], medicationsSummary: [], vaccinesSummary: [], recentClinicalSummary: [],
    publicVisibility: { showAllergies: false, showPhoto: false, showPhysicalTraits: false,
      showEmergencyContact: false, showHabitualClinic: false, showLostBanner: false },
    createdByName: 'Tutor Zoovio Pet', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };

  const publicId = 'qr-scope-public-token-01';
  await assertSucceeds(setDoc(doc(owner, 'qrAccessTokens', publicId), {
    tokenId: publicId, petId: pet, ownerId: uid, passportCode: 'ZV-FICTICIO',
    accessLevel: 'publico_limitado', recipientLabel: 'Acceso rápido de emergencia', revoked: false,
    expiresAtIso: expiry.toISOString(), expiresAt: Timestamp.fromDate(expiry),
    petName: 'Mascota ficticia', petSpecies: 'Perro', petPhotoUrl: '', physicalTraits: '', habitualClinic: '',
    emergencyContactLine: 'Contacto protegido por configuración de privacidad del propietario',
    allergiesSummary: [],
    publicVisibility: { showAllergies: false, showPhoto: false, showPhysicalTraits: false,
      showEmergencyContact: false, showHabitualClinic: false, showLostBanner: false },
    createdByName: 'Tutor Zoovio Pet', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(visitor, 'qrAccessTokens', publicId)));
  await assertFails(getDoc(doc(verifiedOutsider, 'qrAccessTokens', publicId)));
  await assertSucceeds(getDoc(doc(owner, 'qrAccessTokens', publicId)));

  for (const accessLevel of ['cuidador', 'veterinario'] as const) {
    const tokenId = `qr-scope-${accessLevel}-token-01`;
    await testEnv.withSecurityRulesDisabled(async ctx => {
      await setDoc(doc(ctx.firestore(), 'qrAccessTokens', tokenId), {
        ...base,
        tokenId,
        accessLevel,
        microchip: '900111222333444',
        chronicSummary: ['Condición ficticia'],
        medicationsSummary: ['Medicamento ficticio'],
        vaccinesSummary: ['Vacuna ficticia'],
        recentClinicalSummary: accessLevel === 'veterinario' ? ['Consulta ficticia'] : [],
        createdAt: Timestamp.now(),
        updatedAt: Timestamp.now(),
      });
    });
    await assertFails(getDoc(doc(visitor, 'qrAccessTokens', tokenId)));
    await assertFails(getDoc(doc(unverifiedOutsider, 'qrAccessTokens', tokenId)));
    await assertFails(getDoc(doc(verifiedOutsider, 'qrAccessTokens', tokenId)));
    await assertSucceeds(getDoc(doc(owner, 'qrAccessTokens', tokenId)));
  }
});
