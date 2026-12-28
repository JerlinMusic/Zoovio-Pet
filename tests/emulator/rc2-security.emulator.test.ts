import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch } from 'firebase/firestore';

test('RC2 clinical isolation, provenance, addenda and pilot enrollment', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-zoovio-rc2', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
  const ts = Timestamp.now();
  const pet = { ownerId: 'owner', name: 'Nina', species: 'Perro', breed: 'Mestizo', birthDate: '2024-01-01', weightKg: 8, sex: 'Hembra', microchip: '', neutered: false, photoUrl: '', emergencyContact: '', notes: '', createdAt: ts, updatedAt: ts };
  const rec = { petId: 'pet1', ownerId: 'owner', category: 'consulta', title: 'Consulta', date: '2026-12-01', clinicOrVet: 'Vet', severityOrDose: '', nextDueDate: '', status: 'completado', notes: '', creatorUid: 'vet', verificationStatus: 'pendiente_confirmacion', createdAt: ts, updatedAt: ts };
  const file = { petId: 'pet1', ownerId: 'owner', title: 'Documento', docType: 'resumen_atencion', availability: 'disponible', date: '2026-12-01', clinicSource: '', fileName: '', mimeType: '', fileDataUrl: '', notes: '', createdAt: ts, updatedAt: ts };
  try {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      const batch = writeBatch(db);
      for (const uid of ['owner','vet','vet2','outsider']) batch.set(doc(db,'users',uid),{uid});
      batch.set(doc(db, 'pets/pet1'), pet);
      batch.set(doc(db, 'clinics/clinic1'), { ownerId: 'vet', isActive: true });
      batch.set(doc(db, 'clinics/clinic2'), { ownerId: 'vet2', isActive: true });
      batch.set(doc(db, 'vetRegistrations/vet2'), { approvalStatus: 'aprobado' });
      batch.set(doc(db, 'qrAccessTokens/signature_valid_token'), { ownerId: 'owner', accessLevel: 'publico_limitado', revoked: false, expiresAt: Timestamp.fromMillis(Date.now()+86400000) });
      batch.set(doc(db, 'qrAccessTokens/signature_expired_token'), { ownerId: 'owner', accessLevel: 'publico_limitado', revoked: false, expiresAt: Timestamp.fromMillis(Date.now()-86400000) });
      batch.set(doc(db, 'qrAccessTokens/signature_revoked_token'), { ownerId: 'owner', accessLevel: 'publico_limitado', revoked: true, expiresAt: Timestamp.fromMillis(Date.now()+86400000) });
      batch.set(doc(db, 'qrAccessTokens/signature_cuidador_token'), { ownerId: 'owner', accessLevel: 'cuidador', revoked: false, expiresAt: Timestamp.fromMillis(Date.now()+86400000) });
      batch.set(doc(db, 'qrAccessTokens/signature_vet_token_0001'), { ownerId: 'owner', accessLevel: 'veterinario', revoked: false, expiresAt: Timestamp.fromMillis(Date.now()+86400000) });
      batch.set(doc(db, 'vetRegistrations/vet'), { approvalStatus: 'aprobado' });
      batch.set(doc(db, 'healthAccessGrants/pet1_vet'), { petId: 'pet1', granteeClinicOwnerUid: 'vet', granteeClinicId: 'clinic1', scope: 'clinical_write', status: 'active', expiresAt: Timestamp.fromMillis(Date.now() + 86400000), allowedCategories: ['consultas'] });
      batch.set(doc(db, 'pets/pet1/records/consulta'), rec);
      batch.set(doc(db, 'pets/pet1/records/vacuna'), { ...rec, category: 'vacuna' });
      batch.set(doc(db, 'pets/pet1/records/ownerDraft'), { ...rec, creatorUid: 'owner' });
      batch.set(doc(db, 'pets/pet1/records/final'), { ...rec, verificationStatus: 'registro_clinico_verificado', verifiedByUid: 'vet', verifiedAtIso: '2026-12-01T12:00:00Z' });
      batch.set(doc(db, 'pets/pet1/documents/consulta'), file);
      batch.set(doc(db, 'pets/pet1/documents/vacuna'), { ...file, docType: 'carne_vacunas' });
      batch.set(doc(db, 'pilotParticipants/part1'), { email: 'owner@example.test', participantType: 'owner', status: 'activo', uid: 'owner' });
      batch.set(doc(db, 'pilotEnrollment/owner@example.test'), { participantId: 'part1' });
      await batch.commit();
    });
    const vet = env.authenticatedContext('vet', { email_verified: true, email: 'vet@example.test' }).firestore();
    const owner = env.authenticatedContext('owner', { email_verified: true, email: 'owner@example.test' }).firestore();
    const unsigned = env.authenticatedContext('outsider', { email_verified: true, email: 'outside@example.test' }).firestore();
    const vet2 = env.authenticatedContext('vet2', {email_verified: true, email:'vet2@example.test'}).firestore();
    const publicDb = env.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(vet2, 'pets/pet1/records/consulta')));
    await assertFails(getDoc(doc(vet2, 'pets/pet1/documents/consulta')));
    // QR token documents carry internal owner/pet IDs. All direct SDK reads
    // are owner-only; public/recipient access goes through the sanitized API.
    await assertFails(getDoc(doc(publicDb, 'qrAccessTokens/signature_valid_token')));
    await assertFails(getDoc(doc(publicDb, 'qrAccessTokens/signature_expired_token')));
    await assertFails(getDoc(doc(publicDb, 'qrAccessTokens/signature_revoked_token')));
    await assertFails(getDoc(doc(publicDb, 'qrAccessTokens/signature_cuidador_token')));
    await assertFails(getDoc(doc(publicDb, 'qrAccessTokens/signature_vet_token_0001')));
    await assertFails(getDoc(doc(vet, 'qrAccessTokens/signature_cuidador_token')));
    await assertFails(getDoc(doc(vet, 'qrAccessTokens/signature_vet_token_0001')));
    await assertSucceeds(getDoc(doc(owner, 'qrAccessTokens/signature_valid_token')));
    await assertSucceeds(getDoc(doc(owner, 'qrAccessTokens/signature_cuidador_token')));
    await assertSucceeds(getDoc(doc(owner, 'qrAccessTokens/signature_vet_token_0001')));
    await assertFails(getDocs(collection(publicDb, 'qrAccessTokens')));
    await assertSucceeds(getDoc(doc(vet, 'pets/pet1/records/consulta')));
    await assertFails(getDoc(doc(vet, 'pets/pet1/records/vacuna')));
    await assertFails(getDocs(collection(vet, 'pets/pet1/records')));
    await assertSucceeds(getDocs(query(collection(vet, 'pets/pet1/records'), where('category', '==', 'consulta'))));
    await assertFails(getDocs(collection(vet, 'pets/pet1/documents')));
    await assertSucceeds(getDocs(query(collection(vet, 'pets/pet1/documents'), where('docType', '==', 'resumen_atencion'))));
    await assertFails(setDoc(doc(owner, 'pets/pet1/documents/forged'), { ...file, verificationStatus: 'registro_clinico_verificado', verifiedByUid: 'owner', verifiedAtIso: '2026-12-01T12:00:00Z', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(vet, 'pets/pet1/records/final'), { verificationStatus: 'corregido_adenda', addendaCount: 1, latestAddendumId: 'missing', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(owner, 'pets/pet1/records/ownerDraft'), { verificationStatus: 'corregido_adenda', updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(vet, 'pets/pet1/records/consulta'), { category: 'vacuna', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(unsigned, 'pets/outsiderPet'), { ...pet, ownerId: 'outsider', createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(owner, 'pets/ownerPet'), { ...pet, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(), 'healthAccessGrants/pet1_vet'), { expiresAt: Timestamp.fromMillis(Date.now()-1000) }));
    await assertFails(getDoc(doc(vet, 'pets/pet1/records/consulta')));
    await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(), 'healthAccessGrants/pet1_vet'), { status: 'revoked' }));
    await assertFails(getDoc(doc(vet, 'pets/pet1/records/consulta')));
    // Paused and revoked enrollment may not create new real records.
    await assertFails(getDoc(doc(unsigned, 'pilotEnrollment/owner@example.test')));
    await assertFails(setDoc(doc(unsigned,'pilotEnrollment/owner@example.test'),{participantId:'part1'}));
    await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(), 'pilotParticipants/part1'), { status: 'pausado' }));
    await assertFails(setDoc(doc(owner, 'pets/pausedPet'), { ...pet, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(), 'pilotParticipants/part1'), { status: 'activo' }));
    await assertSucceeds(setDoc(doc(owner, 'pets/resumedPet'), { ...pet, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
    await env.withSecurityRulesDisabled(async ctx => updateDoc(doc(ctx.firestore(), 'pilotParticipants/part1'), { status: 'revocado' }));
    await assertFails(setDoc(doc(owner, 'pets/revokedPet'), { ...pet, createdAt: serverTimestamp(), updatedAt: serverTimestamp() }));
  } finally { await env.cleanup(); }
});
