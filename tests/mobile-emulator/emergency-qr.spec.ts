import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

test('an authenticated tutor issues and revokes the emergency QR from the mobile app', async ({ page, context }) => {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
      process.env.FIREBASE_STORAGE_EMULATOR_HOST !== '127.0.0.1:9199') {
    throw new Error('Isolated Zoovio mobile emulators are required');
  }
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const suffix = randomUUID().slice(0, 8);
  const email = `qr-${suffix}@example.test`;
  const password = 'ZoovioSynthetic!2026';
  const admin = initializeApp({ projectId: 'demo-zoovio-mobile' }, suffix);
  try {
    const owner = await getAuth(admin).createUser({ email, password, emailVerified: true, displayName: 'Tutor ficticio' });
    const db = getFirestore(admin, 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d');
    const petId = `qr-pet-${suffix}`;
    await db.collection('users').doc(owner.uid).set({uid: owner.uid, accountType: 'owner', displayName: 'Tutor ficticio'});
    await db.collection('pilotParticipants').doc(`qr-${suffix}`).set({email, participantType: 'owner', status: 'activo', uid: owner.uid});
    await db.collection('pilotEnrollment').doc(email).set({participantId: `qr-${suffix}`});
    await db.collection('pets').doc(petId).set({
      ownerId: owner.uid, name: 'Luna ficticia', species: 'Perro', breed: 'Mestizo', birthDate: '2023-01-01',
      sex: 'Hembra', weightKg: 12, microchip: '', neutered: false, photoUrl: '', emergencyContact: '',
      notes: '', createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    await page.goto('/acceso');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.getByRole('combobox', { name: /mascota activa/i }).filter({ visible: true })).toHaveValue(petId);
    const qrButton = page.locator('#quickEmergencyQrBtn');
    const summary = page.getByRole('button', { name: 'Resumen rápido', exact: true });
    await expect(qrButton).toHaveCSS('border-top-style', 'solid');
    await expect(qrButton).toHaveCSS('border-top-width', '1px');
    await expect(qrButton).toHaveCSS('border-top-color', await summary.evaluate(el => getComputedStyle(el).borderTopColor));
    await qrButton.click();
    const modal = page.getByRole('dialog', {name: /QR de emergencia · Luna ficticia/});
    await expect(modal.getByAltText('Código QR de emergencia de Luna ficticia')).toBeVisible();
    const query = db.collection('qrAccessTokens').where('ownerId', '==', owner.uid);
    const token = (await query.get()).docs.find(doc => doc.get('petId') === petId);
    expect(token?.get('accessLevel')).toBe('publico_limitado');
    expect(token?.get('medicationsSummary')).toEqual([]);
    expect(token?.get('revoked')).toBe(false);
    await modal.getByRole('button', {name: 'Revocar QR', exact: true}).click();
    await expect(modal.getByRole('button', {name: 'Generar nuevo QR de 24 h'})).toBeVisible();
    await expect.poll(async () => (await token?.ref.get())?.get('revoked')).toBe(true);
  } finally {
    await deleteApp(admin);
  }
});
