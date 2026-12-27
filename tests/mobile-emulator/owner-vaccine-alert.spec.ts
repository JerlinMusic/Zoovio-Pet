import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

test('owner vaccine and exam notifications open their sections for the referenced pet', async ({ context, page }) => {
  const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST;
  if (authHost !== '127.0.0.1:9099' || firestoreHost !== '127.0.0.1:8080') {
    throw new Error('Use the isolated mobile Firebase emulators.');
  }
  await context.route('**/*', route =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const id = 'alert-owner-' + randomUUID();
  const email = id + '@example.test';
  const password = 'ZoovioSynthetic!2026';
  const admin = initializeApp({ projectId: 'demo-zoovio-mobile' }, id);
  try {
    await getAuth(admin).createUser({ uid: id, email, password, emailVerified: true });
    const db = getFirestore(admin, 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d');
    const user = db.collection('users').doc(id);
    const stamp = Timestamp.now();
    const batch = db.batch();
    batch.set(user, { uid: id, accountType: 'owner', displayName: 'Tutor de prueba' });
    for (const name of ['Luna', 'Milo']) {
      batch.set(db.collection('pets').doc(id + '-' + name), {
        ownerId: id, name, species: 'Perro', breed: 'Mestizo', sex: 'Hembra', birthDate: '2023-01-01',
        weightKg: 12, microchip: '', neutered: false, photoUrl: '', emergencyContact: '', notes: '',
        createdAt: stamp, updatedAt: stamp,
      });
    }
    batch.set(user.collection('pushAlerts').doc(id + '-notice'), {
      uid: id, alertKey: id + '-key', alertType: 'vacuna_proxima', title: 'Refuerzo ficticio de Milo',
      body: 'Vacunación de prueba', petId: id + '-Milo', petName: 'Milo', referenceId: id + '-ref',
      deliveryChannel: 'in_app', read: false, createdAt: stamp, updatedAt: stamp,
    });
    batch.set(user.collection('pushAlerts').doc(id + '-exam'), {
      uid: id, alertKey: id + '-exam-key', alertType: 'examen_confirmado', title: 'Examen ficticio de Luna',
      body: 'Examen de prueba', petId: id + '-Luna', petName: 'Luna', referenceId: id + '-exam-ref',
      deliveryChannel: 'in_app', read: false, createdAt: stamp, updatedAt: stamp,
    });
    await batch.commit();
    await page.goto('/acceso');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    const pet = page.getByRole('combobox', { name: /mascota activa/i }).filter({ visible: true });
    await pet.selectOption(id + '-Luna');
    await page.locator('#openPushAlertsBtn').click();
    const alerts = page.getByRole('dialog', { name: 'Centro de notificaciones' });
    await alerts.getByRole('button', { name: 'Abrir Refuerzo ficticio de Milo' }).click();
    await expect(alerts).toHaveCount(0);
    await expect(pet).toHaveValue(id + '-Milo');
    await expect(page.getByRole('heading', { name: 'Vacunación clínica de Milo' })).toBeVisible();
    await page.locator('#openPushAlertsBtn').click();
    await alerts.getByRole('button', { name: 'Abrir Examen ficticio de Luna' }).click();
    await expect(alerts).toHaveCount(0);
    await expect(pet).toHaveValue(id + '-Luna');
    await expect(page.getByRole('heading', { name: 'Documentos de Luna' })).toBeVisible();

    // Simulate the app's UI event, not remote FCM or delivery by the phone OS.
    await page.evaluate(petId => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
      data: { type: 'ZOOVIO_NOTIFICATION_CLICK', data: { alertType: 'vacuna_proxima', petId } },
    })), id + '-Milo');
    await expect(page.getByRole('heading', { name: 'Vacunación clínica de Milo' })).toBeVisible();
    await page.evaluate(petId => navigator.serviceWorker.dispatchEvent(new MessageEvent('message', {
      data: { type: 'ZOOVIO_NOTIFICATION_CLICK', data: { alertType: 'examen_confirmado', petId } },
    })), id + '-Luna');
    await expect(page.getByRole('heading', { name: 'Documentos de Luna' })).toBeVisible();
  } finally {
    await deleteApp(admin);
  }
});
