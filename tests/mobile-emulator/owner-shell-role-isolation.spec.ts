import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const projectId = 'demo-zoovio-mobile';
const databaseId = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';
const password = 'SyntheticMobile!2026';
const forbiddenCollections = [
  'vetRegistrations',
  'clinicMemberships',
  'clinicInvites',
  'clinicRosterMemberships',
  'clinicRosterInvites',
  'clinicVetOps',
  'clinicBindings',
  'clinics',
  'clinicServices',
  'appointments',
  'sharedPackets',
  'medicationPlans',
  'chatThreads',
  'healthAccessGrants',
  'healthAccessRequests',
  'pilotAnalyticsEvents',
];

async function isolate(context: BrowserContext) {
  if (
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080'
  ) {
    throw new Error('This role-isolation suite requires the local demo Firebase emulators.');
  }
  await context.route('**/*', route =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  );
}

function captureFirestoreTraffic(page: Page) {
  const payloads: string[] = [];
  page.on('request', request => {
    if (!request.url().includes('127.0.0.1:8080')) return;
    const raw = `${request.url()}\n${request.postData() || ''}`;
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw.replace(/\\+/g, ' '));
    } catch {
      // Keep the raw request if it is not URI encoded.
    }
    const params = new URLSearchParams(request.postData() || '');
    const values = [...params.values()].join('\n');
    payloads.push(`${decoded}\n${values}`);
  });
  return payloads;
}

async function signIn(page: Page, email: string) {
  await page.goto('/acceso?vista=movil');
  await page.locator('#gateEmailInput').fill(email);
  await page.locator('#gatePasswordInput').fill(password);
  await page.locator('#gateSubmitLoginBtn').click();
}

test('el shell móvil rechaza roles ajenos antes de abrir sus colecciones o listeners', async ({ browser }) => {
  test.setTimeout(120_000);
  const suffix = randomUUID();
  const adminApp = initializeApp({ projectId }, `role-isolation-${suffix}`);
  const authAdmin = getAuth(adminApp);
  const db = getFirestore(adminApp, databaseId);

  const cases: Array<{ label: string; accountType: string | null; profile: boolean; adminRecord?: boolean }> = [
    { label: 'administrador', accountType: 'admin', profile: true, adminRecord: true },
    { label: 'clínica/veterinario', accountType: 'vet', profile: true },
    { label: 'tienda', accountType: 'store', profile: true },
    { label: 'perfil desconocido', accountType: 'unknown', profile: true },
    { label: 'perfil null', accountType: null, profile: false },
  ];

  try {
    for (const [index, role] of cases.entries()) {
      const uid = `mobile-role-${index}-${suffix}`;
      const email = `${uid}@example.test`;
      await authAdmin.createUser({ uid, email, password, emailVerified: true, displayName: 'Cuenta sintética' });
      if (role.profile) {
        await db.collection('users').doc(uid).set({
          uid,
          accountType: role.accountType,
          displayName: 'Cuenta sintética',
        });
      }
      if (role.adminRecord) {
        await db.collection('admins').doc(uid).set({ uid, role: 'admin' });
      }

      const context = await browser.newContext({
        baseURL: 'http://127.0.0.1:4174',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        serviceWorkers: 'block',
      });
      try {
        await isolate(context);
        const page = await context.newPage();
        const traffic = captureFirestoreTraffic(page);
        const syncRequests: string[] = [];
        page.on('request', request => {
          if (request.url().includes('/api/sql/sync-user')) syncRequests.push(request.url());
        });
        await signIn(page, email);
        if (role.profile) {
          await expect(page.getByRole('heading', {
            name: 'Zoovio Pet móvil es exclusivamente para propietarios',
          })).toBeVisible({ timeout: 20_000 });
        } else {
          await expect(page.getByRole('heading', { name: 'Acceso por invitación' })).toBeVisible({ timeout: 20_000 });
          await expect(page.getByLabel('Perfil de invitación')).toHaveCount(0);
        }
        await page.waitForTimeout(350);

        const requests = traffic.join('\n');
        for (const collection of forbiddenCollections) {
          expect(requests, `${role.label} must not initialize ${collection}`).not.toContain(collection);
        }
        await expect(page.getByRole('button', { name: 'Cerrar sesión' })).toBeVisible();
        await expect(page.getByRole('navigation', { name: /navegación/i })).toHaveCount(0);
        expect(syncRequests).toHaveLength(0);
        const privateInfo = await db.collection('users').doc(uid).collection('private').doc('info').get();
        expect(privateInfo.exists).toBe(false);
      } finally {
        await context.close();
      }
    }
  } finally {
    await deleteApp(adminApp);
  }
});

test('sin sesión el shell móvil no consulta colecciones de datos', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4174',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  try {
    await isolate(context);
    const page = await context.newPage();
    const traffic = captureFirestoreTraffic(page);
    await page.goto('/acceso?vista=movil');
    await expect(page.locator('#gateEmailInput')).toBeVisible();
    await page.waitForTimeout(350);
    const requests = traffic.join('\n');
    for (const collection of forbiddenCollections) {
      expect(requests, `signed-out shell must not read ${collection}`).not.toContain(collection);
    }
  } finally {
    await context.close();
  }
});
