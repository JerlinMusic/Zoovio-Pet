import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

const PROJECT_ID = 'zoovio-adopta-rules-ci-test';
let testEnv: RulesTestEnvironment;

const listing = {
  publisherType: 'owner',
  publisherUid: 'owner1',
  clinicId: '',
  clinicOwnerUid: '',
  publisherName: 'María',
  petName: 'Luna',
  species: 'Perro',
  breed: 'Criolla',
  ageText: '2 años',
  sex: 'Hembra',
  size: 'Mediano',
  city: 'Bogotá',
  department: 'Cundinamarca',
  description: 'Es una perrita tranquila y sociable que busca un hogar responsable.',
  healthSummary: 'Vacunación reportada al día.',
  photoUrls: ['https://images.example.org/luna.webp'],
  status: 'disponible',
  createdAtIso: '2026-12-30T10:00:00.000Z',
  updatedAtIso: '2026-12-30T10:00:00.000Z',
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
    await setDoc(doc(db, 'users', 'store1'), { uid: 'store1', accountType: 'store' });
    await setDoc(doc(db, 'users', 'vet1'), { uid: 'vet1', accountType: 'vet' });
    await setDoc(doc(db, 'vetRegistrations', 'vet1'), { approvalStatus: 'aprobado' });
    await setDoc(doc(db, 'clinics', 'clinic1'), {
      ownerId: 'vet1', isActive: true,
    });
  });
});

test('owners publish and verified owners/approved clinics can browse; stores and anonymous users cannot', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const otherOwner = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const vet = testEnv.authenticatedContext('vet1', { email_verified: true }).firestore();
  const store = testEnv.authenticatedContext('store1', { email_verified: true }).firestore();
  const anonymous = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(setDoc(doc(owner, 'adoptionListings', 'adoption_luna_001'), {
    ...listing, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  // Contact details belong in the private companion document, never in the public listing.
  await assertSucceeds(setDoc(doc(owner, 'adoptionPrivateContacts', 'adoption_luna_001'), {
    listingId: 'adoption_luna_001',
    publisherUid: 'owner1',
    clinicId: '',
    clinicOwnerUid: '',
    whatsappConsent: true,
    whatsappPhone: '+573001234567',
    emailConsent: false,
    contactEmail: '',
    createdAtIso: '2026-12-30T10:00:00.000Z',
    updatedAtIso: '2026-12-30T10:00:00.000Z',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(doc(owner, 'adoptionPrivateContacts', 'adoption_luna_001'), {
    whatsappPhone: '+573009876543',
    updatedAtIso: '2026-12-30T11:00:00.000Z',
    updatedAt: serverTimestamp(),
  }));
  const active = query(collection(otherOwner, 'adoptionListings'), where('status', 'in', ['disponible', 'en_proceso']));
  await assertSucceeds(getDocs(active));
  await assertSucceeds(getDocs(query(collection(vet, 'adoptionListings'), where('status', 'in', ['disponible', 'en_proceso']))));
  await assertFails(getDocs(query(collection(store, 'adoptionListings'), where('status', 'in', ['disponible', 'en_proceso']))));
  await assertFails(getDocs(collection(anonymous, 'adoptionListings')));
});

test('clinic owner can publish for an active approved clinic', async () => {
  const vet = testEnv.authenticatedContext('vet1', { email_verified: true }).firestore();
  await assertSucceeds(setDoc(doc(vet, 'adoptionListings', 'adoption_clinic_001'), {
    ...listing,
    publisherType: 'clinic',
    publisherUid: 'vet1',
    clinicId: 'clinic1',
    clinicOwnerUid: 'vet1',
    publisherName: 'Clínica Central',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});

test('adoption removes listing from active directory and another user cannot change it', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const other = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const id = 'adoption_luna_001';
  await assertSucceeds(setDoc(doc(owner, 'adoptionListings', id), {
    ...listing, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(other, 'adoptionListings', id), {
    status: 'adoptada', updatedAtIso: '2026-12-30T11:00:00.000Z', updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(doc(owner, 'adoptionListings', id), {
    status: 'adoptada', updatedAtIso: '2026-12-30T11:00:00.000Z', updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(getDocs(query(collection(other, 'adoptionListings'), where('status', 'in', ['disponible', 'en_proceso']))));
});

test('public listing rejects private contact fields without consent', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  await assertFails(setDoc(doc(owner, 'adoptionListings', 'adoption_private_001'), {
    ...listing,
    contactConsent: false,
    contactPhone: '+573001234567',
    contactMethod: 'whatsapp',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});

test('public listing rejects private contact fields even when consent is present', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  await assertFails(setDoc(doc(owner, 'adoptionListings', 'adoption_private_with_consent'), {
    ...listing,
    contactConsent: true,
    contactPhone: '+573001234567',
    contactMethod: 'whatsapp',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
});
