import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';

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
  contactConsent: true,
  contactPhone: '+573001234567',
  contactMethod: 'whatsapp',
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
    contactConsent: false,
    contactPhone: '',
    contactMethod: 'none',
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

test('phone is not allowed in the public listing without explicit consent', async () => {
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

test('adoption inquiries reuse chatThreads and authorize only the two participants', async () => {
  const ownerPublisher = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const ownerRequester = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const store = testEnv.authenticatedContext('store1', { email_verified: true }).firestore();
  const listingId = 'adoption_luna_001';
  const threadId = 'adoption_chat_owner_001';

  await assertSucceeds(setDoc(doc(ownerPublisher, 'adoptionListings', listingId), {
    ...listing, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  await assertSucceeds(setDoc(doc(ownerRequester, 'chatThreads', threadId), {
    ownerId: 'owner2',
    ownerName: 'Juan',
    petId: `adoption_${listingId}`,
    petName: 'Luna',
    clinicId: 'adoption_owner',
    clinicName: 'María',
    clinicOwnerId: 'owner1',
    lastMessage: 'Consulta por adopción de Luna',
    lastSenderRole: 'owner',
    threadType: 'adoption',
    adoptionListingId: listingId,
    adoptionRecipientUid: 'owner1',
    adoptionRecipientType: 'owner',
    archivedByOwner: false,
    archivedByVet: false,
    unreadOwnerCount: 0,
    unreadVetCount: 1,
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertSucceeds(getDocs(query(
    collection(ownerPublisher, 'chatThreads'),
    where('threadType', '==', 'adoption'),
    where('adoptionRecipientUid', '==', 'owner1')
  )));

  await assertSucceeds(setDoc(doc(ownerPublisher, 'chatThreads', threadId, 'messages', 'msg_owner1'), {
    threadId,
    ownerId: 'owner2',
    clinicOwnerId: 'owner1',
    senderId: 'owner1',
    senderName: 'María',
    senderRole: 'vet',
    messageType: 'texto',
    healthStatus: '',
    text: 'Hola, con gusto te comparto más información sobre Luna.',
    attachmentPacketId: '',
    attachmentTitle: '',
    createdAt: serverTimestamp(),
  }));

  await assertFails(getDoc(doc(store, 'chatThreads', threadId)));
  await assertFails(setDoc(doc(store, 'chatThreads', threadId, 'messages', 'msg_store1'), {
    threadId,
    ownerId: 'owner2',
    clinicOwnerId: 'owner1',
    senderId: 'store1',
    senderName: 'Tienda',
    senderRole: 'vet',
    messageType: 'texto',
    healthStatus: '',
    text: 'Mensaje no autorizado.',
    attachmentPacketId: '',
    attachmentTitle: '',
    createdAt: serverTimestamp(),
  }));
});
