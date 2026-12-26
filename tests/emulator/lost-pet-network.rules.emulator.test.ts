import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';

const PROJECT_ID = 'zoovio-vet-rules-ci-test';
let testEnv: RulesTestEnvironment;

const report = {
  petId: 'pet_luna_123',
  ownerId: 'owner1',
  petName: 'Luna',
  species: 'Perro',
  breed: 'Criolla',
  photoUrl: '',
  physicalTraits: 'Blanca con collar azul',
  lostDate: '2026-12-25',
  lastSeenZone: 'Fontibón, Bogotá',
  contactPhone: '3001234567',
  rewardNote: '',
  status: 'activo',
  createdAtIso: '2026-12-25T10:00:00.000Z',
  updatedAtIso: '2026-12-25T10:00:00.000Z',
};

const card = {
  kind: 'extraviada',
  petName: report.petName,
  species: report.species,
  breed: report.breed,
  photoUrl: report.photoUrl,
  physicalTraits: report.physicalTraits,
  lostDate: report.lostDate,
  lastSeenZone: report.lastSeenZone,
  contactPhone: report.contactPhone,
  rewardNote: report.rewardNote,
  status: 'activo',
  createdAtIso: report.createdAtIso,
  updatedAtIso: report.updatedAtIso,
};

test.before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8') },
  });
});
test.after(async () => { await testEnv?.cleanup(); });
test.beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'owner1'), { uid: 'owner1', accountType: 'owner' });
    await setDoc(doc(db, 'users', 'owner2'), { uid: 'owner2', accountType: 'owner' });
    await setDoc(doc(db, 'users', 'vet1'), { uid: 'vet1', accountType: 'vet' });
    await setDoc(doc(db, 'vetRegistrations', 'vet1'), { approvalStatus: 'aprobado' });
    await setDoc(doc(db, 'lostPetReports', 'report_luna_123'), {
      ...report, createdAt: new Date(), updatedAt: new Date(),
    });
  });
});

test('red: dueño publica tarjeta, comunidad con sesión la lee, anónimo no', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const other = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const anon = testEnv.unauthenticatedContext().firestore();
  await assertSucceeds(setDoc(doc(owner, 'lostPetNetworkCards', 'report_luna_123'), {
    ...card, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(getDocs(query(collection(other, 'lostPetNetworkCards'), where('status', '==', 'activo'))));
  await assertFails(getDoc(doc(anon, 'lostPetNetworkCards', 'report_luna_123')));
  // Otro usuario no puede alterar ni retirar la tarjeta ajena.
  await assertFails(setDoc(doc(other, 'lostPetNetworkCards', 'report_luna_123'), {
    ...card, petName: 'Otro', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertFails(deleteDoc(doc(other, 'lostPetNetworkCards', 'report_luna_123')));
  // Tarjeta que no coincide con la fuente se rechaza.
  await assertFails(setDoc(doc(owner, 'lostPetNetworkCards', 'report_luna_123'), {
    ...card, contactPhone: '3110000000', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
});

test('encontrada: clínica aprobada marca en clínica; privado no se lista', async () => {
  const vet = testEnv.authenticatedContext('vet1', { email_verified: true }).firestore();
  const other = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const nowIso = new Date().toISOString();
  const found = {
    reporterKind: 'vet', species: 'Perro', breed: 'Criolla',
    physicalTraits: 'Blanca con collar azul', zone: 'Fontibón, Bogotá', photoUrl: '',
    contactPhone: '3109876543', notes: 'Resguardada', clinicName: 'Clínica Central',
    inClinic: true, status: 'activo', createdAtIso: nowIso, updatedAtIso: nowIso,
  };
  const batch = writeBatch(vet);
  batch.set(doc(vet, 'foundPetReports', 'found_luna_123'), {
    ...found, reporterId: 'vet1', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  batch.set(doc(vet, 'foundPetNetworkCards', 'found_luna_123'), {
    kind: 'encontrada', species: found.species, breed: found.breed,
    physicalTraits: found.physicalTraits, zone: found.zone, photoUrl: found.photoUrl,
    contactPhone: found.contactPhone, notes: found.notes, reporterKind: found.reporterKind,
    clinicName: found.clinicName, inClinic: true, status: 'activo',
    createdAtIso: nowIso, updatedAtIso: nowIso,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDocs(query(collection(other, 'foundPetNetworkCards'), where('status', '==', 'activo'))));
  await assertFails(getDoc(doc(other, 'foundPetReports', 'found_luna_123')));
});
