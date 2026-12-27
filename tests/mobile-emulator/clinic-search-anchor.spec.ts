import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

test('clinic mobile search keeps its field in place and opens the selected clinical section', async ({ context, page }) => {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
    throw new Error('Start the isolated Zoovio mobile emulators.');
  }
  await context.route('**/*', route =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const uid = `clinic-search-${randomUUID()}`;
  const email = `${uid}@example.test`;
  const password = 'ZoovioMobile!Search';
  const admin = initializeApp({ projectId: 'demo-zoovio-mobile' }, uid);

  try {
    const auth = getAuth(admin);
    const db = getFirestore(admin, 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d');
    await auth.createUser({ uid, email, password, emailVerified: true, displayName: 'Veterinaria de prueba' });
    const now = Timestamp.now();
    const name = 'Clínica de prueba para buscador';
    const batch = db.batch();
    batch.set(db.collection('users').doc(uid), { uid, accountType: 'vet', displayName: name });
    batch.set(db.collection('vetRegistrations').doc(uid), {
      ownerId: uid, commercialName: name, corporateEmail: email,
      responsibleVetName: 'Veterinaria de prueba', approvalStatus: 'aprobado', createdAt: now, updatedAt: now,
    });
    batch.set(db.collection('clinics').doc(uid), {
      ownerId: uid, name, address: 'Calle de prueba 15', city: 'Bogotá', isActive: true,
      specialty: 'Medicina veterinaria general', hours: '08:00 a 18:00',
      vetName: 'Veterinaria de prueba', createdAt: now, updatedAt: now,
    });
    await batch.commit();

    await page.goto('/acceso');
    await page.locator('#loginRoleVet').click();
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })).toBeVisible();
    await page.locator('#headerContextualSearchBtn').click();

    const search = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
    const input = search.getByRole('textbox');
    await expect(input).toBeFocused();
    const top = (await input.boundingBox())!.y;
    await input.fill('Agenda profesional');
    const agenda = search.getByRole('button', { name: /^Agenda profesional/ });
    await expect(agenda).toBeVisible();
    await expect.poll(async () => Math.abs(((await input.boundingBox())?.y ?? Number.POSITIVE_INFINITY) - top)).toBeLessThan(2);
    await agenda.click();
    await expect(search).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Agenda profesional', exact: true }).first()).toBeVisible();
    await page.locator('#headerContextualSearchBtn').click();
    await input.fill('catalogo');
    await search.getByRole('button', { name: /^Catálogo de servicios veterinarios/ }).click();
    await expect(search).toHaveCount(0);
    await expect(page.locator('#zvCatalogTitle')).toBeFocused();
  } finally {
    await deleteApp(admin);
  }
});
