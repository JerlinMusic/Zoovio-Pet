import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const projectId = 'demo-zoovio-mobile';
const databaseId = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';
const password = 'ZoovioMobile!2026';

async function isolate(context: BrowserContext) {
  if (
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    process.env.FIREBASE_STORAGE_EMULATOR_HOST !== '127.0.0.1:9199'
  ) throw new Error('Mobile owner auth tests require the isolated Firebase emulators.');
  await context.route('**/*', route =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  );
}

function adminApp(label: string) {
  return initializeApp({ projectId }, 'mobile-owner-auth-' + label);
}

async function seedOwner(label: string) {
  const suffix = randomUUID().slice(0, 8);
  const email = label + '-' + suffix + '@example.test';
  const app = adminApp(suffix);
  const adminAuth = getAuth(app);
  const user = await adminAuth.createUser({ email, password, emailVerified: true, displayName: 'Propietario de prueba' });
  const db = getFirestore(app, databaseId);
  const profileTimestamp = Timestamp.now();
  await db.collection('users').doc(user.uid).set({
    uid: user.uid, accountType: 'owner', preferredPortal: 'owner', displayName: 'Propietario de prueba',
    photoURL: user.photoURL || '', createdAt: profileTimestamp, updatedAt: profileTimestamp,
    vetApprovalStatus: 'none', privacyPolicyAccepted: true, privacyPolicyVersion: 'test', authProvider: 'password',
  });
  const participantId = 'mobile-' + suffix;
  await db.collection('pilotParticipants').doc(participantId).set({
    email, participantType: 'owner', status: 'activo', uid: user.uid,
  });
  await db.collection('pilotEnrollment').doc(email).set({ participantId });
  const petId = 'pet-' + suffix;
  const petTimestamp = Timestamp.now();
  await db.collection('pets').doc(petId).set({
    ownerId: user.uid, name: 'Luna de prueba', species: 'Perro', breed: 'Mestizo',
    birthDate: '2023-01-01', sex: 'Hembra', weightKg: 12, microchip: 'TEST-CHIP-PRIVATE', neutered: false,
    photoUrl: '', emergencyContact: '', notes: '', createdAt: petTimestamp, updatedAt: petTimestamp,
  });
  await db.collection('pets').doc(petId).collection('records').doc('record-' + suffix).set({
    petId, ownerId: user.uid, category: 'consulta', title: 'Consulta preventiva de prueba',
    date: '2026-12-01', clinicOrVet: 'Clínica veterinaria de prueba', severityOrDose: '',
    nextDueDate: '', status: 'completado', notes: 'Registro clínico sintético para pruebas móviles.',
    createdAt: petTimestamp, updatedAt: petTimestamp,
  });
  return { app, auth: adminAuth, db, user, email, petId };
}

async function openLogin(page: Page) {
  await page.goto('/acceso?vista=movil&diag=auth');
  await expect(page.locator('#gateEmailInput')).toBeVisible();
  const diagnosticPanel = page.getByLabel('Diagnóstico temporal de acceso');
  await expect(diagnosticPanel).toBeVisible();
  await expect(diagnosticPanel).toHaveCSS('pointer-events', 'none');
  await expect(page.locator('#loginRoleVet')).toHaveCount(0);
  await expect(page.locator('#loginRoleStore')).toHaveCount(0);
  await expect(page.locator('#gateGoogleSignInBtn')).toBeVisible();
  await expect(page.locator('#gateMicrosoftSignInBtn')).toBeVisible();
  await expect(page.locator('#gateFacebookSignInBtn')).toBeVisible();
}

async function signIn(page: Page, email: string, secret = password) {
  await page.locator('#gateEmailInput').fill(email);
  await page.locator('#gatePasswordInput').fill(secret);
  await page.locator('#gateSubmitLoginBtn').click();
}

const ownerNav = () => ({ name: 'Navegación principal de Zoovio Pet' });

async function expectMobileOwnerWorkspace(page: Page) {
  const nav = page.getByRole('navigation', ownerNav());
  try {
    await expect(nav).toBeVisible({ timeout: 8_000 });
  } catch (error) {
    const diagnostic = await page.getByLabel('Diagnóstico temporal de acceso').innerText({ timeout: 1_000 }).catch(() => 'panel no disponible');
    const exception = await page.getByLabel('Diagnóstico de error').innerText({ timeout: 1_000 }).catch(() => 'sin excepción capturada');
    const body = await page.locator('body').innerText({ timeout: 1_000 }).catch(() => 'body no disponible');
    throw new Error(`${error instanceof Error ? error.message : String(error)}\n[mobile-owner-auth-diagnostic] ${JSON.stringify({
      diagnostic,
      exception,
      body: body.slice(0, 1800),
    })}`);
  }
  return nav;
}

test('correo y contraseña abren el espacio de propietario', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('login-owner');
  try {
    await test.step('abrir sesión de propietario', async () => {
      await openLogin(page);
      await signIn(page, fixture.email);
    });
    const mobileNav = await test.step('confirmar workspace propietario', () => expectMobileOwnerWorkspace(page));
    await test.step('confirmar inicio y navegación a mascotas', async () => {
      await expect(page.getByRole('region', { name: 'Accesos rápidos' })).toBeVisible();
      await expect(page.locator('#gateEmailInput')).toHaveCount(0);
      await mobileNav.getByRole('button', { name: 'Mascotas' }).click();
      await expect(mobileNav.getByRole('button', { name: 'Mascotas' })).toHaveAttribute('aria-current', 'page');
    });
    await test.step('navegar a citas y regresar por historial', async () => {
      await mobileNav.getByRole('button', { name: 'Citas' }).click();
      await expect(mobileNav.getByRole('button', { name: 'Citas' })).toHaveAttribute('aria-current', 'page');
      await page.evaluate(() => window.history.back());
      await expect(mobileNav.getByRole('button', { name: 'Mascotas' })).toHaveAttribute('aria-current', 'page');
      await page.evaluate(() => window.history.back());
      await expect(mobileNav.getByRole('button', { name: 'Inicio' })).toHaveAttribute('aria-current', 'page');
    });
  } finally { await deleteApp(fixture.app); }
});

test('el propietario registra una mascota desde el flujo móvil y respeta el bloqueo clínico de peso', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('mobile-pet-create');
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    const mobileNav = await expectMobileOwnerWorkspace(page);
    await mobileNav.getByRole('button', { name: 'Mascotas' }).click();
    await expect(page.getByRole('heading', { name: /Gestión integral de mascotas \(1\)/ })).toBeVisible();

    await page.getByRole('button', { name: 'Registrar mascota' }).click();
    const dialog = page.locator('#progressivePetDialog');
    await expect(dialog).toBeVisible();
    await dialog.getByPlaceholder('Ej. Luna').fill('Nube de prueba');
    await dialog.getByRole('button', { name: 'Siguiente paso' }).click();
    await expect(dialog.getByLabel(/Peso actual \(kg\)/)).toBeDisabled();
    await dialog.getByRole('button', { name: 'Guardar y continuar después' }).click();
    await expect(dialog).toBeHidden();

    await expect.poll(async () => {
      const pets = await fixture.db.collection('pets').where('ownerId', '==', fixture.user.uid).get();
      return pets.docs.filter(doc => doc.get('name') === 'Nube de prueba').length;
    }).toBe(1);
    await expect(page.getByRole('heading', { name: 'Nube de prueba', exact: true })).toBeVisible();
  } finally {
    await deleteApp(fixture.app);
  }
});

test('el propietario actualiza la ficha base de su mascota sin alterar peso ni historial clínico', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('mobile-pet-update');
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    const mobileNav = await expectMobileOwnerWorkspace(page);
    await mobileNav.getByRole('button', { name: 'Mascotas' }).click();
    await expect(page.getByRole('heading', { name: /Gestión integral de mascotas \(1\)/ })).toBeVisible();

    await page.getByRole('button', { name: 'Editar ficha base' }).click();
    const dialog = page.locator('#progressivePetDialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('tab', { name: 'Básico' }).click();
    await dialog.getByPlaceholder('Ej. Luna').fill('Luna actualizada');
    await dialog.getByRole('tab', { name: 'Identificación' }).click();
    await expect(dialog.getByLabel(/Peso actual \(kg\)/)).toBeDisabled();
    await dialog.getByRole('button', { name: 'Guardar y continuar después' }).click();
    await expect(dialog).toBeHidden();

    await expect.poll(async () => {
      const pet = await fixture.db.collection('pets').doc(fixture.petId).get();
      return pet.get('name');
    }).toBe('Luna actualizada');
    const pet = await fixture.db.collection('pets').doc(fixture.petId).get();
    expect(pet.get('weightKg')).toBe(12);
    const records = await fixture.db.collection('pets').doc(fixture.petId).collection('records').get();
    expect(records.size).toBe(1);
    await expect(page.getByRole('heading', { name: 'Luna actualizada', exact: true })).toBeVisible();
  } finally {
    await deleteApp(fixture.app);
  }
});

test('el propietario actualiza su nombre visible y lo sincroniza con Auth y Firestore', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('owner-profile');
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    await expectMobileOwnerWorkspace(page);
    await page.locator('#headerUserMenuBtn').click();
    await page.getByRole('menuitem', { name: 'Mi perfil' }).click();
    const dialog = page.locator('#ownerProfileModal');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#ownerProfileEmail')).toHaveValue(fixture.email);
    await expect(dialog.locator('#ownerProfileEmail')).toHaveAttribute('readonly', '');
    await expect(dialog.locator('#ownerProfilePhone')).toHaveValue('No registrado');
    await expect(dialog.locator('#ownerProfilePhone')).toHaveAttribute('readonly', '');
    await expect(dialog.getByText('Cuenta de propietario')).toBeVisible();
    await expect(dialog.getByText(/Correo verificado|Correo pendiente de verificación/)).toBeVisible();
    await dialog.locator('#ownerProfileDisplayName').fill('  Jerlin   de prueba  ');
    await dialog.getByRole('button', { name: 'Guardar perfil' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(async () => {
      const profile = await fixture.db.collection('users').doc(fixture.user.uid).get();
      return profile.get('displayName');
    }).toBe('Jerlin de prueba');
    await expect(page.locator('#headerUserMenuBtn')).toContainText('Jerlin de prueba');
  } finally {
    await deleteApp(fixture.app);
  }
});

test('el historial clínico del propietario muestra registros y mantiene edición clínica bloqueada', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('owner-history');
  const clinicalTimestamp = Timestamp.now();
  await fixture.db.collection('pets').doc(fixture.petId).collection('records').doc('vaccine-record-test').set({
    petId: fixture.petId, ownerId: fixture.user.uid, category: 'vacuna',
    title: 'Vacuna antirrábica de prueba', date: '2026-12-10',
    clinicOrVet: 'Clínica veterinaria de prueba', severityOrDose: 'Dosis anual',
    nextDueDate: '2027-12-10', status: 'completado',
    notes: 'Registro de vacunación sintético emitido por clínica.',
    sourceType: 'clinic_emr', verificationStatus: 'registro_clinico_verificado',
    createdAt: clinicalTimestamp, updatedAt: clinicalTimestamp,
  });
  await fixture.db.collection('pets').doc(fixture.petId).collection('documents').doc('vaccine-document-test').set({
    petId: fixture.petId, ownerId: fixture.user.uid, title: 'Carné de vacunación adjunto de prueba',
    docType: 'carne_vacunas', availability: 'disponible', date: '2026-12-10',
    clinicSource: 'Clínica veterinaria de prueba', fileName: 'carnet-vacunas-prueba.pdf',
    mimeType: 'application/pdf', fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJUVPRg==',
    notes: 'Documento sintético para validar lectura del propietario.',
    sourceType: 'clinic_emr', verificationStatus: 'documento_importado',
    createdAt: clinicalTimestamp, updatedAt: clinicalTimestamp,
  });
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    await expectMobileOwnerWorkspace(page);
    await page.getByRole('button', { name: 'Ficha sanitaria' }).click();
    await page.getByRole('navigation', { name: 'Secciones de Zoovio Health' }).getByRole('button', { name: 'Historial de salud' }).click();
    await expect(page.getByRole('heading', { name: /Línea cronológica clínica de Luna de prueba/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Consulta preventiva de prueba' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Vacuna antirrábica de prueba' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Carné de vacunación adjunto de prueba' })).toBeVisible();
    // Owner can read the document attachment but cannot alter clinical data.
    const documentEvent = page.locator('.timeline-item').filter({ hasText: 'Carné de vacunación adjunto de prueba' });
    await documentEvent.getByRole('button', { name: 'Ver detalle' }).click();
    const detail = page.locator('dialog[aria-labelledby="tlDetailTitle"]');
    await expect(detail.getByRole('heading', { name: 'Carné de vacunación adjunto de prueba' })).toBeVisible();
    await expect(detail.getByText('Documento clínico de solo lectura')).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Ver adjunto' })).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Descargar adjunto' })).toBeVisible();
    await expect(detail.getByRole('button', { name: 'Editar borrador' })).toHaveCount(0);
    await detail.press('Escape');
    // PetTimelinePanel is embedded in the Zoovio Health workspace, not the
    // legacy expedientePanelTimeline tabpanel. Assert against the rendered
    // timeline itself so the test follows the actual owner navigation path.
    await expect(page.getByText('Solo visualización · Eventos administrados por clínica', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Registrar evento clínico' })).toHaveCount(0);
  } finally {
    await deleteApp(fixture.app);
  }
});

test('el propietario genera y revoca un QR público limitado sin exponer datos clínicos', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('owner-passport');
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    await expectMobileOwnerWorkspace(page);
    await page.getByRole('button', { name: 'Identificación QR' }).click();
    await expect(page.getByRole('heading', { name: /Pasaporte digital inteligente de Luna de prueba/ })).toBeVisible();
    await page.getByRole('tab', { name: /Compartir y QR/ }).click();
    await page.getByRole('button', { name: 'Generar enlace y código QR' }).click();
    // Other hidden dialogs also use .quick-summary-status. Scope to the
    // passport card so we observe this form's own async feedback, not a hidden
    // quick-summary dialog with an empty status paragraph.
    await expect(page.locator('.passport-section .quick-summary-status'))
      .toContainText('Enlace QR seguro generado', { timeout: 15_000 });

    await expect.poll(async () => {
      const snapshot = await fixture.db.collection('qrAccessTokens').where('petId', '==', fixture.petId).get();
      return snapshot.size;
    }).toBe(1);

    const tokenSnapshot = await fixture.db.collection('qrAccessTokens').where('petId', '==', fixture.petId).get();
    const token = tokenSnapshot.docs[0].data();
    expect(token.accessLevel).toBe('publico_limitado');
    expect(token.ownerId).toBe(fixture.user.uid);
    expect(Object.keys(token)).toHaveLength(20);
    for (const privateField of [
      'microchip', 'petBreed', 'petSex', 'petBirthDate', 'petWeightLabel',
      'chronicSummary', 'medicationsSummary', 'vaccinesSummary', 'recentClinicalSummary',
    ]) expect(token).not.toHaveProperty(privateField);

    await page.getByRole('button', { name: 'Revocar' }).click();
    await expect.poll(async () => {
      const current = await fixture.db.collection('qrAccessTokens').doc(token.tokenId).get();
      return current.get('revoked');
    }).toBe(true);
  } finally {
    await deleteApp(fixture.app);
  }
});

test('credenciales incorrectas muestran un error y no abren el workspace', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('login-invalid');
  try {
    await openLogin(page);
    await signIn(page, fixture.email, 'ContraseñaIncorrecta!2026');
    await expect(page.getByRole('alert')).toContainText(/correo o contraseña incorrectos/i);
    await expect(page.locator('#gateEmailInput')).toBeVisible();
    await expect(page.locator('.zoovio-mobile-tabbar')).toHaveCount(0);
  } finally { await deleteApp(fixture.app); }
});

test('recuperación envía y aplica el código de restablecimiento del emulador', async ({ context, page, request }) => {
  await isolate(context);
  const fixture = await seedOwner('login-recovery');
  try {
    await openLogin(page);
    await page.locator('#gateForgotPwdBtn').click();
    await page.locator('#recoveryEmailInput').fill(fixture.email);
    await page.getByRole('button', { name: 'Enviar enlace de recuperación' }).click();
    await expect(page.getByText(/enviamos un correo con instrucciones/i)).toBeVisible();
    let oobCode = '';
    await expect.poll(async () => {
      const response = await request.get('http://127.0.0.1:9099/emulator/v1/projects/' + projectId + '/oobCodes');
      const body = await response.json();
      oobCode = body.oobCodes.find((item: { email: string; requestType: string }) =>
        item.email === fixture.email && item.requestType === 'PASSWORD_RESET')?.oobCode || '';
      return Boolean(oobCode);
    }).toBe(true);
    const reset = await request.post(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:resetPassword?key=local-emulator-key',
      { data: { oobCode, newPassword: 'ZoovioNueva!2027' } },
    );
    expect(reset.ok()).toBe(true);
    await page.reload();
    await signIn(page, fixture.email, 'ZoovioNueva!2027');
    await expectMobileOwnerWorkspace(page);
  } finally { await deleteApp(fixture.app); }
});

test('cerrar sesión elimina la sesión Firebase y vuelve al login', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('login-logout');
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    await expectMobileOwnerWorkspace(page);
    await page.locator('#headerUserMenuBtn').click();
    await page.getByRole('menuitem', { name: 'Cerrar sesión' }).click();
    await expect(page.locator('#gateEmailInput')).toBeVisible();
    await expect(page.locator('.zoovio-mobile-tabbar')).toHaveCount(0);
  } finally { await deleteApp(fixture.app); }
});

test('una cuenta deshabilitada invalida el token y cierra la sesión móvil', async ({ context, page }) => {
  await isolate(context);
  const fixture = await seedOwner('login-expired');
  try {
    await openLogin(page);
    await signIn(page, fixture.email);
    await expectMobileOwnerWorkspace(page);
    await fixture.auth.updateUser(fixture.user.uid, { disabled: true });
    await page.evaluate(async () => {
      const firebaseModulePath: string = '/src/lib/firebase.ts';
      const { auth, getCurrentAuthIdToken } = await import(/* @vite-ignore */ firebaseModulePath);
      await getCurrentAuthIdToken(true);
      if (auth.currentUser) throw new Error('A revoked Firebase refresh token must close the local session.');
    });
    await expect(page.locator('#gateEmailInput')).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.zoovio-mobile-tabbar')).toHaveCount(0);
  } finally { await deleteApp(fixture.app); }
});

test('registro móvil solo admite propietario y completa verificación e invitación', async ({ context, page, request }) => {
  await isolate(context);
  const suffix = randomUUID().slice(0, 8);
  const email = 'registro-owner-' + suffix + '@example.test';
  const code = 'ZV-TUT-ABCDEFGHJKLMNPQR';
  const app = adminApp(suffix);
  try {
    const db = getFirestore(app, databaseId);
    const participantId = 'registro-owner-' + suffix;
    await db.collection('pilotParticipants').doc(participantId).set({
      email, participantType: 'owner', status: 'invitado', inviteCode: code,
    });
    await db.collection('pilotEnrollment').doc(email).set({ participantId });
    await openLogin(page);
    await page.locator('#gateCreateAccountBtn').click();
    await expect(page.locator('#regOwnerName')).toBeVisible();
    await expect(page.getByRole('radiogroup', { name: 'Selecciona el tipo de cuenta' })).toHaveCount(0);
    const registrationDialog = page.locator('[role="dialog"][aria-labelledby="authRegModalTitle"]');
    await expect(registrationDialog.getByText('Continuar con Google', { exact: true })).toHaveCount(0);
    await expect(registrationDialog.getByText('Microsoft / Outlook', { exact: true })).toHaveCount(0);
    await expect(registrationDialog.getByText('Continuar con Facebook', { exact: true })).toHaveCount(0);
    await page.locator('#regOwnerName').fill('Propietario de prueba');
    await page.locator('#regOwnerEmail').fill(email);
    await page.locator('#regOwnerContinueBtn').click();
    await page.locator('#regOwnerPwd').fill(password);
    await page.locator('#regOwnerPwdConfirm').fill(password);
    await page.getByRole('checkbox', { name: /Acepto el tratamiento/ }).check();
    await page.locator('#regPilotInviteCode').fill(code);
    await page.getByRole('button', { name: 'Registrarme con correo' }).click();
    await expect(page.locator('#verifyEmailTitle')).toBeVisible();
    const account = await getAuth(app).getUserByEmail(email);
    expect(account.emailVerified).toBe(false);
    expect((await db.collection('users').doc(account.uid).get()).exists).toBe(false);

    let oobCode = '';
    await expect.poll(async () => {
      const response = await request.get('http://127.0.0.1:9099/emulator/v1/projects/' + projectId + '/oobCodes');
      const body = await response.json();
      oobCode = body.oobCodes.find((item: { email: string; requestType: string }) =>
        item.email === email && item.requestType === 'VERIFY_EMAIL')?.oobCode || '';
      return Boolean(oobCode);
    }).toBe(true);
    const verify = await request.post(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=local-emulator-key',
      { data: { oobCode } },
    );
    expect(verify.ok()).toBe(true);
    await page.reload();
    const pilotAdmission = page.locator('#pilotAdmissionTitle');
    const refreshVerification = page.getByRole('button', { name: 'Ya verifiqué mi correo' });
    await expect(pilotAdmission.or(refreshVerification).first()).toBeVisible({ timeout: 20_000 });
    if (!(await pilotAdmission.isVisible().catch(() => false)) && (await refreshVerification.isVisible().catch(() => false))) {
      await refreshVerification.click();
    }
    try {
      await expect(page.locator('#pilotAdmissionTitle')).toBeVisible({ timeout: 30_000 });
    } catch (error) {
      const diagnostic = await page.getByLabel('Diagnóstico temporal de acceso').innerText({ timeout: 1_000 }).catch(() => 'panel no disponible');
      const body = await page.locator('body').innerText({ timeout: 1_000 }).catch(() => 'body no disponible');
      throw new Error(`${error instanceof Error ? error.message : String(error)}\\n[mobile-registration-admission] ${JSON.stringify({ diagnostic, body: body.slice(0, 1800) })}`);
    }
    await expect(page.getByLabel('Perfil de invitación')).toHaveCount(0);
    await page.locator('#pilotAdmissionCode').fill(code);
    await page.getByRole('checkbox', { name: /Confirmo la aceptación/ }).check();
    await page.getByRole('button', { name: 'Validar invitación' }).click();
    await expectMobileOwnerWorkspace(page);
    const profile = await db.collection('users').doc(account.uid).get();
    expect(profile.get('accountType')).toBe('owner');
  } finally { await deleteApp(app); }
});
