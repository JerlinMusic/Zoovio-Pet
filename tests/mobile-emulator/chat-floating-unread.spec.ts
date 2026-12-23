import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { jsPDF } from 'jspdf';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

test('el chat flotante conserva el borrador y avisa de mensajes nuevos cuando está minimizado', async ({ context, page }) => {
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080') {
    throw new Error('Use only the isolated Firebase emulators.');
  }
  await context.route('**/*', (route) => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const key = randomUUID().slice(0, 8);
  const admin = initializeApp({ projectId: 'demo-zoovio-mobile' }, 'chat-badge-' + key);
  const db = getFirestore(admin, 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d');
  const ownerId = 'badge-owner-' + key, petId = 'badge-pet-' + key;
  const clinicId = 'badge-clinic-' + key, clinicOwnerId = 'badge-vet-' + key;
  const email = ownerId + '@example.test', password = 'SyntheticChatBadge!2026';
  const user = db.collection('users').doc(ownerId), pet = db.collection('pets').doc(petId);
  const clinic = db.collection('clinics').doc(clinicId);
  const thread = db.collection('chatThreads').doc('chat-badge-' + key);
  const archived = db.collection('chatThreads').doc('chat-archived-' + key);
  const foreign = db.collection('chatThreads').doc('chat-foreign-' + key);
  const msgs = ['owner', 'incoming-1', 'incoming-2'].map(id => thread.collection('messages').doc(id));
  const origin = Timestamp.fromMillis(Date.now() - 5000);
  const threadContext = { ownerId, ownerName: 'Tutor de prueba', petId, petName: 'Luna del chat', clinicId, clinicOwnerId,
    clinicName: 'Veterinaria ficticia', unreadVetCount: 0, archivedByOwner: false, archivedByVet: false, createdAt: origin };
  const message = (role: 'vet' | 'owner', text: string, createdAt: Timestamp) => ({
    threadId: thread.id, ownerId, clinicOwnerId, senderId: role === 'owner' ? ownerId : clinicOwnerId,
    senderName: role === 'owner' ? 'Tutor ficticio' : 'Veterinaria ficticia', senderRole: role, text,
    messageType: 'texto', healthStatus: '', attachmentTitle: '', attachmentPacketId: '', createdAt
  });
  try {
    await getAuth(admin).createUser({ uid: ownerId, email, password, emailVerified: true });
    const seed = db.batch();
    seed.set(user, { uid: ownerId, accountType: 'owner', displayName: 'Tutor de prueba' });
    seed.set(pet, { ownerId, name: 'Luna del chat', species: 'Perro', breed: 'Mestizo', sex: 'Hembra', birthDate: '2023-01-01',
      weightKg: 12, microchip: '', neutered: false, photoUrl: '', emergencyContact: '', notes: '', createdAt: origin, updatedAt: origin });
    seed.set(clinic, { ownerId: clinicOwnerId, name: 'Veterinaria ficticia', specialty: 'Consulta', city: 'Bogotá',
      address: 'Calle ficticia', vetName: 'Doctora de prueba', hours: '08:00 a 18:00', clinicContact: '', avatarUrl: '',
      isActive: true, createdAt: origin, updatedAt: origin });
    seed.set(thread, { ...threadContext, unreadOwnerCount: 0, lastMessage: 'Mensaje previo del tutor', lastSenderRole: 'owner', lastMessageAt: origin, updatedAt: origin });
    seed.set(archived, { ...threadContext, archivedByOwner: true, unreadOwnerCount: 20, lastMessage: 'Archivado', lastSenderRole: 'vet', lastMessageAt: origin, updatedAt: origin });
    seed.set(foreign, { ...threadContext, ownerId: 'other-' + key, petId: 'other-pet-' + key, unreadOwnerCount: 8, lastMessage: 'Ajeno', lastSenderRole: 'vet', lastMessageAt: origin, updatedAt: origin });
    seed.set(msgs[0], message('owner', 'Mensaje previo del tutor', origin));
    await seed.commit();

    await page.goto('/');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    const launcher = page.getByRole('button', { name: /^Abrir chat directo con veterinaria/ });
    const badge = launcher.locator('.direct-chat-unread-badge');
    const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria', exact: true });
    const chat = dialog.getByRole('region', { name: 'Chat veterinaria', exact: true });
    const composer = chat.getByRole('textbox', { name: 'Escribir mensaje directo' });
    await expect(launcher).toBeVisible();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    await expect(badge).toHaveCount(0);
    const conversation = chat.getByRole('button', { name: /^Luna del chat · Veterinaria ficticia/ });
    await launcher.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'Chat con veterinaria' })).toBeFocused();
    await expect(launcher).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('.care-appointments-chat-grid')).not.toBeVisible();
    await conversation.click();
    await expect(chat.getByText('Mensaje previo del tutor', { exact: true }).last()).toBeVisible();

    await composer.fill('Borrador sin enviar del tutor');
    const pdf = new jsPDF();
    pdf.text('Adjunto sintetico de prueba', 20, 20);
    await chat.locator('input[type=file][accept*="pdf"]').setInputFiles({
      name: 'soporte-chat.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')),
    });
    const openAttachment = chat.getByRole('button', { name: 'Ver adjunto: soporte-chat.pdf' });
    await openAttachment.click();
    const preview = page.getByRole('dialog', { name: 'soporte-chat.pdf' });
    await expect(preview.locator('canvas:visible')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(preview).not.toBeVisible();
    await expect(openAttachment).toBeFocused();
    await expect(composer).toHaveValue('Borrador sin enviar del tutor');
    await expect(chat.locator('.chat-attachment-box').filter({ hasText: 'soporte-chat.pdf' })).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();
    await expect(dialog).not.toBeVisible();
    await expect(launcher).toHaveAttribute('aria-expanded', 'false');
    await expect(launcher).toBeFocused();

    for (let count = 1; count <= 2; count++) {
      const now = Timestamp.now();
      const text = 'Respuesta veterinaria ' + count;
      const incoming = db.batch();
      incoming.set(msgs[count], message('vet', text, now));
      incoming.update(thread, { lastSenderRole: 'vet', lastMessage: text, lastMessageAt: now, updatedAt: now, unreadOwnerCount: count });
      await incoming.commit();
      await expect(badge).toHaveText(String(count));
      await expect(launcher).toHaveAccessibleName(new RegExp(count === 1 ? '1 mensaje sin leer' : '2 mensajes sin leer'));
      await expect(badge).toHaveAttribute('aria-hidden', 'true');
    }
    await launcher.click();
    await expect(composer).toHaveValue('Borrador sin enviar del tutor');
    await composer.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(launcher).toBeFocused();
    await launcher.click();
    await expect(composer).toHaveValue('Borrador sin enviar del tutor');
    const markRead = chat.getByRole('button', { name: /Marcar como leído/ });
    await expect(conversation.or(markRead).first()).toBeVisible();
    if (await markRead.isVisible()) {
      await markRead.click();
    } else {
      await conversation.click();
    }
    await expect(chat.getByText('Respuesta veterinaria 2', { exact: true }).last()).toBeVisible();
    const outgoing = chat.locator('.chat-msg-user').filter({ hasText: 'Mensaje previo del tutor' });
    const incoming = chat.locator('.chat-msg-model').filter({ hasText: 'Respuesta veterinaria 2' });
    await expect(outgoing).toBeVisible();
    await expect(incoming).toBeVisible();
    const [sentBox, receivedBox] = await Promise.all([outgoing.boundingBox(), incoming.boundingBox()]);
    expect(sentBox!.x).toBeGreaterThan(receivedBox!.x);
    expect(sentBox!.x + sentBox!.width).toBeGreaterThan(receivedBox!.x + receivedBox!.width);
    await expect(outgoing).not.toHaveCSS('background-color', await incoming.evaluate(el => getComputedStyle(el).backgroundColor));
    await expect(incoming.locator('.direct-chat-message-time')).not.toBeEmpty();
    await expect(chat.locator('.direct-chat-contact')).toContainText('Veterinaria ficticia');
    await expect(chat.locator('.direct-chat-stream')).not.toHaveCSS('background-image', 'none');
    await page.setViewportSize({ width: 320, height: 780 });
    const row = chat.locator('.direct-chat-send-row');
    await expect.poll(() => row.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    for (const action of ['Adjuntar PDF o foto', 'Grabar nota de voz', 'Tomar foto', 'Enviar']) {
      const button = row.getByRole('button', { name: action, exact: true });
      await expect(button).toBeVisible();
      await expect.poll(() => button.evaluate(el => el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    }
    await expect(badge).toHaveCount(0);
    await expect(launcher).toHaveAccessibleName('Abrir chat directo con veterinaria');
    await expect.poll(async () => (await thread.get()).get('unreadOwnerCount')).toBe(0);

    await page.locator('.petbot-launcher-btn').click();
    await expect(page.locator('.petbot-window')).toBeVisible();
    await expect(dialog).not.toBeVisible();
    await launcher.click();
    await expect(page.locator('.petbot-window')).not.toBeVisible();
    await expect(composer).toHaveValue('Borrador sin enviar del tutor');

    await page.setViewportSize({ width: 320, height: 500 });
    const panelBody = dialog.getByRole('log', { name: 'Historial de conversación' });
    await panelBody.evaluate(el => { el.scrollTop = 85; });
    const scrollTop = await panelBody.evaluate(el => el.scrollTop);
    expect(scrollTop).toBeGreaterThan(0);
    await dialog.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();
    await launcher.click();
    await expect.poll(() => panelBody.evaluate(el => el.scrollTop)).toBe(scrollTop);
  } finally {
    try {
      await context.close();
      const cleanup = db.batch();
      for (const ref of [user, pet, clinic, thread, archived, foreign, ...msgs]) cleanup.delete(ref);
      await cleanup.commit();
      await getAuth(admin).deleteUser(ownerId);
    } finally {
      await deleteApp(admin);
    }
  }
});
