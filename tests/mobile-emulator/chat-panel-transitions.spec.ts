import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

test('both chat panels animate in and out without interrupting drafts or focus', async ({ context, page }) => {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
    throw new Error('Use only the isolated Firebase emulators.');
  }
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const uid = 'chat-motion-' + randomUUID();
  const admin = initializeApp({ projectId: 'demo-zoovio-mobile' }, uid);
  const auth = getAuth(admin);
  const db = getFirestore(admin, 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d');
  const email = uid + '@example.test';
  const password = 'SyntheticChatMotion!2026';
  const profile = db.collection('users').doc(uid);
  const pet = db.collection('pets').doc(uid);
  try {
    await auth.createUser({ uid, email, password, emailVerified: true });
    const now = Timestamp.now();
    await profile.set({ uid, accountType: 'owner', displayName: 'Propietario de prueba' });
    await pet.set({ ownerId: uid, name: 'Luna ficticia', species: 'Perro', breed: 'Mestizo', sex: 'Hembra',
      birthDate: '2023-01-01', weightKg: 10, microchip: '', neutered: false, photoUrl: '',
      emergencyContact: '', notes: '', createdAt: now, updatedAt: now });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/acceso');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    const botLaunch = page.getByRole('button', { name: 'Abrir PetBot' });
    const vetLaunch = page.getByRole('button', { name: /^Abrir chat directo con veterinaria/ });
    await expect(botLaunch).toBeVisible();
    await expect(vetLaunch).toBeVisible();
    await page.evaluate(() => {
      const observe = (exit: boolean) => (event: TransitionEvent) => {
        const node = event.target;
        if (event.propertyName !== 'transform' || !(node instanceof HTMLElement) || !node.matches('[data-chat-panel-phase]') || node.inert !== exit) return;
        const type = node.matches('.petbot-window') ? 'bot' : 'vet';
        const key = type + (exit ? 'Out' : 'In');
        document.documentElement.dataset[key] = String(Number(document.documentElement.dataset[key] || '0') + 1);
      };
      document.addEventListener('transitionrun', observe(true), true);
      document.addEventListener('transitionend', observe(false), true);
    });
    const html = page.locator('html');
    const vetPanel = page.locator('.owner-floating-chat');
    const botPanel = page.locator('.petbot-window');
    await vetLaunch.click();
    await expect(html).toHaveAttribute('data-vet-in', '1');
    await expect(vetPanel.getByRole('heading', { name: 'Chat con veterinaria' })).toBeFocused();
    await vetPanel.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();
    await expect(vetLaunch).toBeFocused();
    await expect(vetPanel).toHaveAttribute('inert', '');
    await expect(html).toHaveAttribute('data-vet-out', '1');
    await expect(vetPanel).toBeHidden();

    await botLaunch.click();
    await expect(html).toHaveAttribute('data-bot-in', '1');
    await expect(botPanel.getByRole('heading', { name: 'PetBot IA', exact: true })).toBeFocused();
    const input = botPanel.locator('textarea');
    await input.fill('Pregunta de prueba que no se envía');
    await botPanel.getByRole('button', { name: 'Minimizar PetBot' }).click();
    const restore = page.getByRole('button', { name: 'Restaurar PetBot' });
    await expect(restore).toBeFocused();
    await expect(html).toHaveAttribute('data-bot-out', '1');
    await expect(botPanel).toBeHidden();
    await restore.click();
    await expect(html).toHaveAttribute('data-bot-in', '2');
    await expect(input).toHaveValue('Pregunta de prueba que no se envía');
    await input.press('Escape');
    await expect(restore).toBeFocused();
    // Reverse while the old exit timeout may still be pending.
    await restore.click();
    await expect(botPanel).toHaveAttribute('data-chat-panel-phase', 'open');
    await expect(input).toHaveValue('Pregunta de prueba que no se envía');
    await vetLaunch.click();
    await expect(vetPanel.getByRole('heading', { name: 'Chat con veterinaria' })).toBeFocused();
    await expect(botPanel).toBeHidden();
    // Reduced motion removes both transitions, not keyboard or focus behavior.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await vetPanel.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();
    await expect(vetPanel).toHaveAttribute('data-chat-panel-phase', 'hidden');
    await expect(vetLaunch).toBeFocused();
    await restore.click();
    await expect(botPanel).toHaveAttribute('data-chat-panel-phase', 'open');
    await expect(botPanel).toHaveCSS('transition-property', 'none');
    await expect(input).toHaveValue('Pregunta de prueba que no se envía');
    await input.press('Escape');
    await expect(botPanel).toBeHidden();
    await expect(botPanel).toHaveAttribute('data-chat-panel-phase', 'hidden');
    await expect(restore).toBeFocused();
  } finally {
    await Promise.allSettled([profile.delete(), pet.delete(), auth.deleteUser(uid)]);
    await deleteApp(admin);
  }
});
