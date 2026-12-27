import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { jsPDF } from 'jspdf';

const projectId = 'demo-zoovio-mobile';
const databaseId = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';
const bucket = projectId + '.appspot.com';

async function isolate(context: BrowserContext) {
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.hostname === '127.0.0.1' ? route.continue() : route.abort();
  });
}
async function login(page: Page, kind: 'vet' | 'owner', email: string, password: string) {
  await page.goto('/acceso');
  if (kind === 'vet') await page.locator('#loginRoleVet').check();
  await page.locator('#gateEmailInput').fill(email);
  await page.locator('#gatePasswordInput').fill(password);
  await page.locator('#gateSubmitLoginBtn').click();
}

test('authenticated clinic publishes the original PDF for the authorized owner under Documents', async ({ browser, page, context }) => {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
      process.env.FIREBASE_STORAGE_EMULATOR_HOST !== '127.0.0.1:9199') throw new Error('Use only the isolated emulators.');
  await Promise.all([9099, 8080, 9199].map(port => fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(3000) })));
  await isolate(context);
  const ownerContext = await browser.newContext({
    baseURL: 'http://127.0.0.1:3293', viewport: { width: 390, height: 844 }, serviceWorkers: 'block',
  });
  await isolate(ownerContext);
  const ownerPage = await ownerContext.newPage();
  const suffix = randomUUID().slice(0, 8);
  const admin = initializeApp({ projectId, storageBucket: bucket }, 'private-lab-' + suffix);
  const db = getFirestore(admin, databaseId), adminAuth = getAuth(admin);
  const tutorId = `lab-owner-${suffix}`, vetId = `lab-vet-${suffix}`, clinicId = `lab-clinic-${suffix}`;
  const authorizedPet = `lab-pet-${suffix}`, otherPet = `lab-other-${suffix}`;
  const ownerEmail = tutorId + '@example.test', vetEmail = vetId + '@example.test';
  const password = 'PrivateLabFixture!2026';
  const labTitle = 'Hemograma ficticio ' + suffix;
  const now = Timestamp.now(), expiry = Timestamp.fromMillis(now.toMillis() + 3600000);
  const grants = db.collection('healthAccessGrants').doc(`${authorizedPet}_${vetId}`);
  const vetReg = db.collection('vetRegistrations').doc(vetId);
  const clinic = db.collection('clinics').doc(clinicId);
  try {
    await Promise.all([
      adminAuth.createUser({ uid: tutorId, email: ownerEmail, password, emailVerified: true, displayName: 'Tutor ficticio' }),
      adminAuth.createUser({ uid: vetId, email: vetEmail, password, emailVerified: true, displayName: 'Veterinaria ficticia' }),
    ]);
    const seed = db.batch();
    seed.set(db.collection('users').doc(tutorId), { uid: tutorId, accountType: 'owner', displayName: 'Tutor ficticio' });
    seed.set(db.collection('users').doc(vetId), { uid: vetId, accountType: 'vet', displayName: 'Veterinaria ficticia' });
    seed.set(vetReg, { ownerId: vetId, approvalStatus: 'aprobado', commercialName: 'Clínica ficticia', corporateEmail: vetEmail,
      responsibleVetName: 'Veterinaria ficticia', createdAt: now, updatedAt: now });
    seed.set(clinic, { ownerId: vetId, name: 'Clínica ficticia', specialty: 'Medicina veterinaria general', address: 'Calle ficticia',
      city: 'Bogotá', hours: '08:00 a 18:00', clinicContact: '', vetName: 'Veterinaria ficticia', avatarUrl: '', isActive: true,
      createdAt: now, updatedAt: now });
    for (const [petId, name] of [[authorizedPet, 'Luna ficticia'], [otherPet, 'Milo ficticio']]) {
      seed.set(db.collection('pets').doc(petId), {
        ownerId: tutorId, name, species: 'Perro', breed: 'Mestizo', birthDate: '2023-01-01', sex: 'Hembra',
        weightKg: 12, microchip: '', neutered: false, photoUrl: '', emergencyContact: '', notes: '', createdAt: now, updatedAt: now,
      });
    }
    seed.set(grants, { ownerId: tutorId, petId: authorizedPet, granteeClinicId: clinicId, granteeClinicOwnerUid: vetId,
      scope: 'clinical_write', allowedCategories: ['consultas', 'examenes_laboratorio', 'documentos'], status: 'active',
      expiresAt: expiry, expiresAtIso: expiry.toDate().toISOString(), createdAtIso: now.toDate().toISOString(),
      updatedAtIso: now.toDate().toISOString() });
    await seed.commit();

    await login(page, 'vet', vetEmail, password);
    const clinicContext = page.locator('.zds-clinical-context');
    await clinicContext.getByLabel('Cambiar paciente').selectOption(authorizedPet);
    await clinicContext.getByRole('navigation', { name: 'Herramientas del paciente' })
      .getByRole('button', { name: 'Exámenes', exact: true }).click();
    const form = page.locator('form.zv-vet-form-card').filter({ has: page.getByRole('button', { name: 'Guardar orden de laboratorio' }) });
    await form.getByLabel('Nombre de la orden').fill(labTitle);
    const pdf = new jsPDF();
    pdf.setFillColor(25, 125, 45);
    pdf.rect(0, 0, 210, 297, 'F');
    pdf.text('Laboratorio veterinario ficticio', 20, 20);
    const bytes = Buffer.from(pdf.output('arraybuffer'));
    const syntheticAttachment = { name: 'hemograma-fixture.pdf', mimeType: 'application/pdf', buffer: bytes };
    await page.route('**/api/files/clinical/upload', route => route.fulfill({
      status: 503,
      json: { code: 'STORAGE_BACKEND_IAM_OR_BILLING_REQUIRED', error: 'Storage no disponible en la prueba.' },
    }), { times: 1 });
    await form.locator('input[type=file]').setInputFiles(syntheticAttachment);
    await expect(form.getByRole('alert')).toContainText('El PDF no se adjuntó');
    await expect(form.getByRole('button', { name: 'Guardar orden de laboratorio' })).toBeDisabled();
    await expect(form.getByRole('button', { name: /Ver adjunto/ })).toHaveCount(0);
    expect((await db.collection('clinicalFiles').where('petId', '==', authorizedPet).get()).empty).toBe(true);

    const uploaded = page.waitForResponse(response => new URL(response.url()).pathname === '/api/files/clinical/upload');
    await form.locator('input[type=file]').setInputFiles(syntheticAttachment);
    expect((await uploaded).status()).toBe(201);
    await expect(form.getByText(/Adjunto verificado: hemograma-fixture\.pdf.*Vault seguro/)).toBeVisible();
    await form.getByRole('button', { name: 'Guardar orden de laboratorio' }).click();
    const labRow = page.getByRole('article').filter({ hasText: labTitle });
    await expect(labRow).toContainText('solicitado');

    await login(ownerPage, 'owner', ownerEmail, password);
    const ownerActive = ownerPage.getByLabel('Cambiar mascota activa');
    await ownerActive.selectOption(authorizedPet);
    const drawer = ownerPage.locator('#zoovioModuleDrawer');
    const toggle = ownerPage.locator('#toggleModuleDrawerBtn');
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    await drawer.getByRole('button', { name: 'Zoovio Pet', exact: true }).click();
    if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
    const docsGroup = drawer.getByRole('button', { name: 'Documentos', exact: true });
    if (await docsGroup.getAttribute('aria-expanded') !== 'true') await docsGroup.click();
    const catalogMatch = (url: string) => new URL(url).pathname === '/api/files/clinical' && new URL(url).searchParams.get('petId') === authorizedPet;
    const pendingCatalog = ownerPage.waitForResponse(response => catalogMatch(response.url()));
    await drawer.getByRole('button', { name: /Bóveda.*seguros|Documentos.*privacidad/i }).click();
    expect((await pendingCatalog).status()).toBe(200);
    expect(await (await pendingCatalog).json()).toMatchObject({ files: [] });
    const ownerRow = ownerPage.getByRole('article').filter({ hasText: labTitle });
    await expect(ownerRow).toHaveCount(0);

    await labRow.getByRole('button', { name: 'Completar', exact: true }).click();
    await expect(labRow).toContainText('completado');
    await expect(page.getByRole('article').filter({ hasText: labTitle })).toHaveCount(1);
    const rows = await db.collection('clinicVetOps').where('petId', '==', authorizedPet).get();
    expect(rows.docs.filter(row => row.get('opType') === 'lab_order')).toHaveLength(1);

    const catalog = ownerPage.waitForResponse(response => catalogMatch(response.url()));
    // Switch away and back to re-enter Documents for the authorized profile with a fresh server read.
    await ownerActive.selectOption(otherPet);
    await expect(ownerRow).toHaveCount(0);
    await ownerActive.selectOption(authorizedPet);
    expect((await catalog).status()).toBe(200);
    await expect(ownerRow).toBeVisible();
    const downloadResponse = ownerPage.waitForResponse(response => response.url().includes('/download?') && response.url().includes('published_lab_results'));
    await ownerRow.getByRole('button', { name: 'Ver documento' }).click();
    const response = await downloadResponse;
    expect(response.status()).toBe(200);
    expect(await response.body()).toEqual(bytes);
    const shown = ownerPage.getByRole('dialog', { name: labTitle });
    await expect(shown.locator('canvas:visible')).toBeVisible();
    await ownerPage.keyboard.press('Escape');
    await expect(shown).not.toBeVisible();
    await ownerActive.selectOption(otherPet);
    await expect(ownerRow).toHaveCount(0);
  } finally {
    await Promise.allSettled([context.close(), ownerContext.close()]);
    const labRows = await db.collection('clinicVetOps').where('petId', '==', authorizedPet).get();
    const files = await db.collection('clinicalFiles').where('petId', '==', authorizedPet).get();
    const audit = await db.collection('clinicalFileAudit').where('petId', '==', authorizedPet).get();
    await Promise.allSettled(files.docs.map(row => {
      const storagePath = row.get('storagePath');
      return getStorage(admin).bucket(bucket).file(storagePath).delete({ ignoreNotFound: true });
    }));
    const clean = db.batch();
    for (const ref of [grants, vetReg, clinic, ...labRows.docs.map(d=>d.ref), ...files.docs.map(d=>d.ref), ...audit.docs.map(d=>d.ref)]) clean.delete(ref);
    for (const uid of [tutorId, vetId]) clean.delete(db.collection('users').doc(uid));
    for (const petId of [authorizedPet, otherPet]) clean.delete(db.collection('pets').doc(petId));
    await Promise.allSettled([clean.commit(), adminAuth.deleteUser(tutorId), adminAuth.deleteUser(vetId)]);
    await deleteApp(admin);
  }
});
