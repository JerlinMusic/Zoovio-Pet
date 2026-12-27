import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { deleteApp as deleteClient, initializeApp as initializeClient } from 'firebase/app';
import { connectAuthEmulator, GoogleAuthProvider, inMemoryPersistence, initializeAuth, signInWithCredential } from 'firebase/auth';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = 'demo-zoovio-mobile';
const databaseId = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';
const host = 'http://127.0.0.1:9099';
const localCodes = host + '/emulator/v1/projects/' + projectId;
const localIdentity = host + '/identitytoolkit.googleapis.com/v1/accounts:';
const sandboxPassword = 'SyntheticQA!147';
const resetPassword = 'SyntheticQA!258';

async function isolate(context: BrowserContext) {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
    throw new Error('This browser suite requires the local demo Firebase emulators.');
  }
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1'
    ? route.continue() : route.abort());
}
async function login(page: Page, email: string, password: string) {
  await page.locator('#gateEmailInput').fill(email);
  await page.locator('#gatePasswordInput').fill(password);
  await page.locator('#gateSubmitLoginBtn').click();
}
async function accountOperation(action: string, body: Record<string, string>) {
  const r = await fetch(localIdentity + action + '?key=fake-api-key', {
    method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body),
  });
  expect(r.ok).toBe(true);
}
async function codeFor(email: string, requestType: string) {
  let code = '';
  await expect.poll(async () => {
    const response = await fetch(localCodes + '/oobCodes');
    const data = await response.json() as { oobCodes?: Array<{ email: string; requestType: string; oobCode: string }> };
    code = data.oobCodes?.filter(x => x.email === email && x.requestType === requestType).at(-1)?.oobCode || '';
    return Boolean(code);
  }).toBe(true);
  return code;
}

test('Zoovio checks email verification, sends recovery to the emulator, and accepts the reset password', async ({ browser, context, page }) => {
  await isolate(context);
  const uid = 'auth-browser-' + randomUUID();
  const email = uid + '@example.invalid';
  const admin = initializeApp({ projectId }, uid);
  try {
    const identities = getAuth(admin);
    await identities.createUser({uid, email, password: sandboxPassword, emailVerified: false});
    await getFirestore(admin, databaseId).collection('users').doc(uid)
      .set({uid, accountType: 'owner', displayName: 'Tutor sintético'});
    await page.goto('/acceso');
    await login(page, email, sandboxPassword);
    await expect(page.getByRole('heading', {name: 'Verifica tu correo electrónico para continuar'})).toBeVisible();
    await page.getByRole('button', {name:'Reenviar correo de verificación'}).click();
    const oobCode = await codeFor(email, 'VERIFY_EMAIL');
    await accountOperation('update', {oobCode});
    expect((await identities.getUser(uid)).emailVerified).toBe(true);
    await page.getByRole('button', {name:'Ya verifiqué mi correo'}).click();
    await expect(page.getByRole('heading', {name: 'Verifica tu correo electrónico para continuar'})).toHaveCount(0);

    const signedOutContext = await browser.newContext({baseURL: new URL(page.url()).origin, serviceWorkers: 'block'});
    try {
      await isolate(signedOutContext);
      const recovery = await signedOutContext.newPage();
      await recovery.goto('/acceso');
      await recovery.locator('#gateEmailInput').fill(email);
      await recovery.locator('#gateForgotPwdBtn').click();
      await recovery.getByRole('button', { name: 'Enviar enlace de recuperación', exact: true }).click();
      await accountOperation('resetPassword', {oobCode: await codeFor(email, 'PASSWORD_RESET'), newPassword: resetPassword});
      const signInResult = await fetch(localIdentity + 'signInWithPassword?key=fake-api-key', {
        method: 'POST', headers: {'Content-Type':'application/json'},
        body: JSON.stringify({email, password: resetPassword, returnSecureToken: true}),
      });
      expect(signInResult.ok).toBe(true);
    } finally {
      await signedOutContext.close();
    }
  } finally {
    await deleteApp(admin);
  }
});

test('Zoovio accepts the six-digit code from the SMS emulator without contacting a carrier', async ({ context, page }) => {
  await isolate(context);
  const phone = '+16505550173';
  await page.goto('/acceso');
  await page.locator('#gatePhoneSignInBtn').click();
  await page.locator('#gateSmsDisplayNameInput').fill('Tutor móvil sintético');
  await page.locator('#gateSmsPhoneInput').fill(phone);
  await page.locator('#gateSendSmsCodeBtn').click();
  const pin = page.locator('#gateSmsCodeInput');
  await expect(pin).toBeVisible();
  const r = await fetch(localCodes + '/verificationCodes');
  const data = await r.json() as { verificationCodes?: Array<{ phoneNumber: string; code: string }> };
  const code = data.verificationCodes?.filter(x => x.phoneNumber === phone).at(-1)?.code || '';
  expect(code).toMatch(/^\d{6}$/);
  await pin.fill(code);
  await page.locator('#gateConfirmSmsCodeBtn').click();
  await expect(page.locator('#gateSmsCodeInput')).toHaveCount(0);
  const project = initializeApp({projectId}, randomUUID());
  try { expect((await getAuth(project).getUserByPhoneNumber(phone)).phoneNumber).toBe(phone); }
  finally { await deleteApp(project); }
});

test('Zoovio exposes Google sign-in and local Auth accepts a synthetic Google identity', async ({ context, page }) => {
  await isolate(context);
  const id = randomUUID();
  const email = 'google-auth-' + id + '@example.invalid';
  await page.goto('/acceso');
  await expect(page.locator('#gateGoogleSignInBtn')).toBeVisible();
  const project = initializeClient({apiKey: 'local-emulator-key', projectId, authDomain: 'localhost'}, id);
  try {
    const auth = initializeAuth(project, {persistence: inMemoryPersistence});
    connectAuthEmulator(auth, host, {disableWarnings: true});
    const signIn = await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({
      sub: id, email, email_verified: true, displayName: 'Tutor Google sintético',
    })));
    expect(signIn.user.providerData[0]?.providerId).toBe('google.com');
  } finally { await deleteClient(project); }
});
