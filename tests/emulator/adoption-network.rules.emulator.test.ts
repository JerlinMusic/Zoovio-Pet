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

test('private contacts deny bulk listing, restrict non-publishers after adoptada/retirada, and validate phone format', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'admins', 'admin1'), { uid: 'admin1', role: 'admin' });
    await setDoc(doc(ctx.firestore(), 'users', 'admin1'), { uid: 'admin1', accountType: 'owner' });
  });
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const other = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const admin = testEnv.authenticatedContext('admin1', { email_verified: true }).firestore();
  const id = 'adoption_privacy_001';

  await assertSucceeds(setDoc(doc(owner, 'adoptionListings', id), {
    ...listing, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  // Reject malformed phone strings (spaces/letters only)
  await assertFails(setDoc(doc(owner, 'adoptionPrivateContacts', id), {
    listingId: id,
    publisherUid: 'owner1',
    clinicId: '',
    clinicOwnerUid: '',
    whatsappConsent: true,
    whatsappPhone: '       ',
    emailConsent: false,
    contactEmail: '',
    createdAtIso: '2026-12-30T10:00:00.000Z',
    updatedAtIso: '2026-12-30T10:00:00.000Z',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertFails(setDoc(doc(owner, 'adoptionPrivateContacts', id), {
    listingId: id,
    publisherUid: 'owner1',
    clinicId: '',
    clinicOwnerUid: '',
    whatsappConsent: true,
    whatsappPhone: '123456',
    emailConsent: false,
    contactEmail: '',
    createdAtIso: '2026-12-30T10:00:00.000Z',
    updatedAtIso: '2026-12-30T10:00:00.000Z',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertSucceeds(setDoc(doc(owner, 'adoptionPrivateContacts', id), {
    listingId: id,
    publisherUid: 'owner1',
    clinicId: '',
    clinicOwnerUid: '',
    whatsappConsent: true,
    whatsappPhone: '+57 300 123 4567',
    emailConsent: false,
    contactEmail: '',
    createdAtIso: '2026-12-30T10:00:00.000Z',
    updatedAtIso: '2026-12-30T10:00:00.000Z',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  // Non-admin cannot bulk list adoptionPrivateContacts; admin can.
  await assertFails(getDocs(collection(other, 'adoptionPrivateContacts')));
  await assertFails(getDocs(collection(owner, 'adoptionPrivateContacts')));
  await assertSucceeds(getDocs(collection(admin, 'adoptionPrivateContacts')));

  // Revoke consent clears phone.
  await assertSucceeds(updateDoc(doc(owner, 'adoptionPrivateContacts', id), {
    whatsappConsent: false,
    whatsappPhone: '',
    updatedAtIso: '2026-12-30T10:30:00.000Z',
    updatedAt: serverTimestamp(),
  }));

  // Re-enable consent so we can test post-adoption access revocation.
  await assertSucceeds(updateDoc(doc(owner, 'adoptionPrivateContacts', id), {
    whatsappConsent: true,
    whatsappPhone: '+573001234567',
    updatedAtIso: '2026-12-30T10:45:00.000Z',
    updatedAt: serverTimestamp(),
  }));

  const { getDoc } = await import('firebase/firestore');
  await assertSucceeds(getDoc(doc(other, 'adoptionPrivateContacts', id)));

  // Mark listing adoptada -> other owner can no longer read private contact; publisher & admin still can.
  await assertSucceeds(updateDoc(doc(owner, 'adoptionListings', id), {
    status: 'adoptada',
    updatedAtIso: '2026-12-30T11:00:00.000Z',
    updatedAt: serverTimestamp(),
  }));
  await assertFails(getDoc(doc(other, 'adoptionPrivateContacts', id)));
  await assertSucceeds(getDoc(doc(owner, 'adoptionPrivateContacts', id)));
  await assertSucceeds(getDoc(doc(admin, 'adoptionPrivateContacts', id)));
});

test('public listing update cannot re-introduce legacy personal contact fields', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const id = 'adoption_legacy_lock_001';
  await assertSucceeds(setDoc(doc(owner, 'adoptionListings', id), {
    ...listing, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(owner, 'adoptionListings', id), {
    contactConsent: true,
    contactPhone: '+573001234567',
    contactMethod: 'whatsapp',
    updatedAtIso: '2026-12-30T11:00:00.000Z',
    updatedAt: serverTimestamp(),
  }));
  await assertFails(updateDoc(doc(owner, 'adoptionListings', id), {
    externalContact: 'secreto@correo.org',
    updatedAtIso: '2026-12-30T11:00:00.000Z',
    updatedAt: serverTimestamp(),
  }));
});

test('adoption chat enforces participant integrity and blocks clinic-owner self-chat', async () => {
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'vet2'), { uid: 'vet2', accountType: 'vet' });
    await setDoc(doc(db, 'vetRegistrations', 'vet2'), { approvalStatus: 'aprobado' });
    await setDoc(doc(db, 'clinicMemberships', 'clinic1_vet2'), {
      clinicId: 'clinic1',
      clinicOwnerId: 'vet1',
      memberUid: 'vet2',
      memberEmail: 'vet2@example.org',
      fullName: 'Profesional Veterinario de Prueba',
      role: 'medico_veterinario',
      branchIds: [],
      status: 'activo',
      createdAtIso: '2026-12-30T10:00:00.000Z',
      updatedAtIso: '2026-12-30T10:00:00.000Z',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const owner1 = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const owner2 = testEnv.authenticatedContext('owner2', { email_verified: true }).firestore();
  const vet1 = testEnv.authenticatedContext('vet1', { email_verified: true }).firestore();
  const vet2 = testEnv.authenticatedContext('vet2', { email_verified: true }).firestore();
  const store1 = testEnv.authenticatedContext('store1', { email_verified: true }).firestore();

  const lid = 'adoption_chat_001';
  await assertSucceeds(setDoc(doc(owner1, 'adoptionListings', lid), {
    ...listing, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));

  const validThreadId = `adopt_${lid}_owner2`;
  const threadBase = {
    ownerId: 'owner2',
    ownerName: 'Carlos',
    petId: `adoption_${lid}`,
    petName: 'Luna',
    clinicId: `adoption_${lid}`,
    clinicName: 'María',
    clinicOwnerId: 'owner1',
    threadContext: 'adoption',
    adoptionListingId: lid,
    lastMessage: 'Consulta de adopción sobre Luna',
    lastSenderRole: 'owner',
    archivedByOwner: false,
    archivedByVet: false,
    unreadOwnerCount: 0,
    unreadVetCount: 1,
    lastMessageAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  // Store cannot initiate adoption chat; owner2 can.
  await assertFails(setDoc(doc(store1, 'chatThreads', `adopt_${lid}_store1`), {
    ...threadBase, ownerId: 'store1',
  }));
  await assertSucceeds(setDoc(doc(owner2, 'chatThreads', validThreadId), threadBase));

  // Unrelated user cannot read or send messages in adoption thread.
  await assertFails(getDocs(query(collection(vet1, 'chatThreads', validThreadId, 'messages'), where('ownerId', '==', 'owner2'))));
  await assertFails(setDoc(doc(owner2, 'chatThreads', validThreadId, 'messages', 'msg_bad_001'), {
    ownerId: 'owner2',
    clinicOwnerId: 'owner1',
    senderId: 'owner2',
    senderName: 'Carlos',
    senderRole: 'vet', // role spoofing must fail
    messageType: 'texto',
    healthStatus: '',
    text: 'Spoofed senderRole',
    attachmentPacketId: '',
    attachmentTitle: '',
    createdAt: serverTimestamp(),
  }));

  // Authorized owner-publisher (clinicOwnerId == owner1) can query and reply as 'vet'.
  await assertSucceeds(getDocs(query(collection(owner1, 'chatThreads', validThreadId, 'messages'), where('clinicOwnerId', '==', 'owner1'))));
  await assertSucceeds(setDoc(doc(owner1, 'chatThreads', validThreadId, 'messages', 'msg_pub_001'), {
    ownerId: 'owner2',
    clinicOwnerId: 'owner1',
    senderId: 'owner1',
    senderName: 'María',
    senderRole: 'vet',
    messageType: 'texto',
    healthStatus: '',
    text: 'Hola Carlos, sigue disponible.',
    attachmentPacketId: '',
    attachmentTitle: '',
    createdAt: serverTimestamp(),
  }));

  // Clinic staff publishes listing for clinic1 (owned by vet1); vet1 must NOT be able to self-chat.
  const clinicLid = 'adoption_clinic_self_001';
  await assertSucceeds(setDoc(doc(vet2, 'adoptionListings', clinicLid), {
    ...listing,
    publisherType: 'clinic',
    publisherUid: 'vet2',
    clinicId: 'clinic1',
    clinicOwnerUid: 'vet1',
    publisherName: 'Clínica Central',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(vet1, 'chatThreads', `adopt_${clinicLid}_vet1`), {
    ...threadBase,
    ownerId: 'vet1',
    petId: `adoption_${clinicLid}`,
    clinicId: 'clinic1',
    clinicOwnerId: 'vet1',
    adoptionListingId: clinicLid,
  }));
});

