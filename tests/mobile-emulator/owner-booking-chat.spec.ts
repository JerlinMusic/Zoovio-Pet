import { formatClinicalDate } from '../../src/lib/zoovioDesign';
import { randomUUID } from 'node:crypto';
import { expect, test, type BrowserContext } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

const projectId = 'demo-zoovio-mobile';
const nominalDatabaseId = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';

async function isolate(context: BrowserContext) {
  if (
    process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
    process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
    process.env.FIREBASE_STORAGE_EMULATOR_HOST !== '127.0.0.1:9199'
  ) {
    throw new Error('Start the isolated Zoovio mobile emulators before running this test.');
  }

  await context.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()
  );
}

test('mobile clinic confirms the owner booking and the owner sees the signed visit after reload', async ({ browser, context, page }) => {
  // This full owner→clinic→owner journey exercises two mobile contexts, booking, chat, offline guards, signed records and revocation.
  // Keep every assertion; allow a four-minute CI budget for the integrated emulator flow.
  test.setTimeout(240_000);
  await isolate(context);

  const suffix = randomUUID().slice(0, 8);
  const email = `owner-${suffix}@example.test`;
  const password = 'ZoovioMobile!2026';
  const petName = `Nébula ${suffix}`;
  const admin = initializeApp({ projectId }, suffix);

  const clinicContext = await browser.newContext({
    baseURL: 'http://127.0.0.1:4174',
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    serviceWorkers: 'block',
  });
  try {
    await isolate(clinicContext);
    const owner = await getAuth(admin).createUser({
      email,
      password,
      emailVerified: true,
      displayName: 'Propietario de prueba',
    });
    const db = getFirestore(admin, nominalDatabaseId);
    await db.collection('users').doc(owner.uid).set({uid:owner.uid,accountType:'owner',displayName:'Propietario de prueba'});
    const clinicId = `clinic-${suffix}`;
    const clinicOwnerId = `vet-${suffix}`;
    const clinicName = `Clínica de prueba ${suffix}`;
    const serviceName = 'Consulta general de prueba';
    const baselinePetId = `baseline-${suffix}`;
    await db.collection('pilotParticipants').doc(`mobile-${suffix}`).set({email, participantType: 'owner', status: 'activo', uid: owner.uid});
    await db.collection('pilotEnrollment').doc(email).set({participantId: `mobile-${suffix}`});
    await db.collection('pets').doc(baselinePetId).set({
      ownerId: owner.uid, name: 'Luna de prueba', species: 'Perro', breed: 'Mestizo',
      birthDate: '2023-01-01', sex: 'Hembra', weightKg: 12, microchip: '', neutered: false,
      photoUrl: '', emergencyContact: '', notes: '', createdAt: Timestamp.now(), updatedAt: Timestamp.now(),
    });
    await page.goto('/acceso?vista=movil');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();

    const activePet = page.locator('select[aria-label="Seleccionar mascota activa"], #pets').filter({ visible: true }).first();
    await expect(activePet).toHaveValue(baselinePetId);
    await expect(page.getByRole('region', { name: 'Accesos rápidos' }).getByRole('button', { name: /Peso y bienestar/ })).toBeVisible();

    const newPet = page.getByRole('button', { name: /Nueva mascota|Registrar mascota/ }).filter({ visible: true });
    await newPet.first().click();
    const registration = page.getByRole('dialog');
    await registration.getByPlaceholder('Ej. Luna').fill(petName);
    await registration.getByRole('button', { name: 'Guardar y continuar después' }).click();
    await expect(registration).toBeHidden().catch(async (error: unknown) => {
      const validation = await registration.locator('.form-error, [role="alert"], .wizard-warning-box').allTextContents();
      throw new Error(`Pet registration did not complete: ${validation.join(' | ') || 'no validation message'}`, { cause: error });
    });

    const pets = await db.collection('pets').where('ownerId', '==', owner.uid).get();
    const pet = pets.docs.find((record) => record.get('name') === petName);
    if (!pet) throw new Error('The registered pet must be stored for this owner.');

    await page.reload();
    await expect(page.getByText(petName, { exact: true }).filter({ visible: true }).first()).toBeVisible();

    const now = Timestamp.now();
    const clinic = db.collection('clinics').doc(clinicId);
    const service = db.collection('clinicServices').doc(`service-${suffix}`);
    const fixtures = db.batch();
    const vetEmail = `vet-${suffix}@example.test`;
    const vetName = 'Veterinaria de prueba';
    await getAuth(admin).createUser({ uid: clinicOwnerId, email: vetEmail, emailVerified: true, password, displayName: vetName });
    fixtures.set(db.collection('users').doc(clinicOwnerId),{uid:clinicOwnerId,accountType:'vet',displayName:vetName});
    fixtures.set(db.collection('vetRegistrations').doc(clinicOwnerId), {
      ownerId: clinicOwnerId, commercialName: clinicName, corporateEmail: vetEmail,
      responsibleVetName: vetName, approvalStatus: 'aprobado', createdAt: now, updatedAt: now,
    });
    fixtures.set(clinic, {
      ownerId: clinicOwnerId,
      name: clinicName,
      specialty: 'Medicina veterinaria general',
      address: 'Calle de prueba 15',
      city: 'Bogotá',
      hours: '08:00 a 18:00',
      clinicContact: '',
      vetName: 'Veterinaria de prueba',
      avatarUrl: '',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    fixtures.set(service, {
      clinicId,
      ownerId: clinicOwnerId,
      category: 'consulta',
      name: serviceName,
      description: 'Servicio ficticio para pruebas',
      durationMinutes: 30,
      priceCop: 0,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    await fixtures.commit();
    console.info('[owner-booking] fixtures ready; start owner mobile journey');

    const homeTab = page.getByRole('button', { name: 'Volver al inicio', exact: true });
    const quick = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
    const mobileNavigation = page.getByRole('navigation', {
      name: 'Navegación principal de Zoovio Pet',
      exact: true,
    });
    const openAppointments = async () => {
      const appointmentsTab = mobileNavigation.getByRole('button', { name: 'Citas', exact: true });
      await expect(appointmentsTab).toBeVisible();
      await appointmentsTab.click();
      await expect(appointmentsTab).toHaveAttribute('aria-current', 'page');
    };
    await activePet.selectOption(pet.id);
    await expect(activePet).toHaveValue(pet.id);
    await page.locator('#headerContextualSearchBtn').click();
    const search = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
    await search.getByRole('textbox').fill('catalogo');
    await search.getByRole('button', { name: /^Catálogo de servicios/ }).click();
    await expect(search).toHaveCount(0);
    await expect(page.locator('#serviceCatalogTitle')).toBeFocused();
    const catalog = page.getByRole('region', { name: new RegExp(`Catálogo y agenda · ${clinicName}`) });
    await catalog.locator('button.care-service-item').filter({ hasText: serviceName }).click();

    const requestedDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await catalog.getByLabel('Fecha deseada').fill(requestedDate);
    const slots = catalog.getByRole('radiogroup', { name: 'Horarios disponibles' });
    const slot = slots.getByRole('button', { name: /\b\d{2}:\d{2}\s*Libre\b/ }).first();
    const requestedTime = (await slot.innerText()).match(/\d{2}:\d{2}/)?.[0];
    expect(requestedTime).toBeDefined();
    await slot.click();

    const reason = 'Control preventivo ficticio';
    await catalog.getByLabel('Motivo / detalle de la reserva').fill(reason);
    await catalog.getByRole('button', { name: 'Solicitar cita' }).click();
    await expect(catalog.getByRole('status').filter({ hasText: 'Cita solicitada' })).toBeVisible();

    // Verify the responsive inline chat and direct entry using the real isolated owner workspace.
    // Keep the full booking + chat journey at the actual 390px mobile viewport.
    await expect.poll(() => catalog.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const inlineChat = page.getByRole('region', { name: 'Chat veterinaria', exact: true });
    await expect(inlineChat).toBeVisible();
    await expect.poll(() => inlineChat.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const clinicsAndFilters = page.getByRole('region', { name: 'Clínicas y filtros', exact: true });
    const clinicCard = clinicsAndFilters.locator('.care-clinic-card').filter({ hasText: clinicName });
    await expect(clinicCard).toHaveCount(1);
    await expect(page.locator('.care-clinic-card').filter({ hasText: clinicName })).toHaveCount(1);
    await expect(clinicCard).toBeVisible();
    await clinicCard.getByRole('button', { name: 'Chat directo', exact: true }).click();
    const directChat = inlineChat;
    await expect(page.locator('.direct-chat-shell')).toHaveCount(1);
    await expect(directChat).toBeVisible();
    await expect(directChat.locator('.direct-chat-conv-header')).toContainText(clinicName);
    await expect(directChat.getByLabel('Escribir mensaje directo')).toBeVisible();
    await expect.poll(() => directChat.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const launcher = page.getByRole('button', { name: 'Abrir chat directo con veterinaria', exact: true });
    await expect(launcher).toBeVisible();

    await directChat.getByRole('button', { name: 'Volver a conversaciones', exact: true }).click();
    const threadSearch = directChat.getByRole('searchbox', { name: /Buscar conversaciones por mascota/ });
    await expect(threadSearch).toBeVisible();
    await expect.poll(() => threadSearch.evaluate(input => {
      const icon = input.parentElement?.querySelector('svg');
      return icon ? input.getBoundingClientRect().left + parseFloat(getComputedStyle(input).paddingLeft)
        - icon.getBoundingClientRect().right : -1;
    })).toBeGreaterThanOrEqual(4);
    await directChat.getByRole('button', { name: new RegExp(clinicName) }).filter({ hasText: petName }).click();
    await expect(directChat.getByLabel('Escribir mensaje directo')).toBeVisible();
    const camera = directChat.getByRole('button', { name: 'Tomar foto', exact: true });
    const cameraInput = directChat.getByTestId('direct-chat-camera-input');
    await expect(cameraInput).toHaveAttribute('capture', 'environment');
    const chooserPromise = page.waitForEvent('filechooser');
    await camera.click();
    const chooser = await chooserPromise;
    await chooser.setFiles({
      name: 'foto-ficticia.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK2gAAAAASUVORK5CYII=', 'base64'),
    });
    await expect(directChat.getByAltText('Vista previa de la foto adjunta')).toBeVisible();
    await expect(directChat.getByRole('button', { name: 'Enviar', exact: true })).toBeEnabled();
    await directChat.getByRole('button', { name: 'Quitar archivo adjunto' }).click();
    await expect(directChat.getByAltText('Vista previa de la foto adjunta')).toHaveCount(0);
    const messageInput = directChat.getByLabel('Escribir mensaje directo');
    await messageInput.fill('Borrador sin enviar');
    await expect(directChat.getByRole('button', { name: 'Ampliar chat' })).toHaveCount(0);
    for (const name of ['Adjuntar PDF o foto', 'Grabar nota de voz']) {
      const button = directChat.getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      await expect(button).toHaveText('');
      await expect(button).toHaveAttribute('title', name);
    }
    await expect(messageInput).toHaveValue('Borrador sin enviar');
    // Exercise written transcripts on actual isolated chat attachments without consuming Gemini quota.
    const chatThreads = await db.collection('chatThreads').where('ownerId', '==', owner.uid).get();
    const chatThread = chatThreads.docs.find((item) => item.get('clinicId') === clinicId && item.get('petId') === pet.id);
    if (!chatThread) throw new Error('Expected the selected clinic chat thread');
    const offlineMessage = 'Mensaje de recuperación sin conexión ' + suffix;
    await context.setOffline(true);
    await messageInput.fill(offlineMessage);
    const sendButton = directChat.getByRole('button', { name: 'Enviar', exact: true });
    await sendButton.click();
    // Native mobile does not persist chat content to plain localStorage while secure storage is pending.
    // The safe behavior is to reject the send and keep the draft, never claim it was queued.
    await expect(messageInput).toHaveValue(offlineMessage);
    await expect(directChat.getByRole('alert')).toContainText('Tu borrador se conserva');
    await expect.poll(async () => (await chatThread.ref.collection('messages').where('text', '==', offlineMessage).get()).size, { timeout: 5000 }).toBe(0);
    await context.setOffline(false);
    await sendButton.click();
    await expect(messageInput).toHaveValue('');
    await expect.poll(async () => (await chatThread.ref.collection('messages').where('text', '==', offlineMessage).get()).size, { timeout: 25000 }).toBe(1);
    await messageInput.fill('Borrador sin enviar');

    const voiceFixtures = [
      { id: 'voice-stored-' + suffix, transcription: 'Transcripción sintética ya guardada.' },
      { id: 'voice-pending-' + suffix, transcription: '' },
    ];
    for (const voice of voiceFixtures) {
      await chatThread.ref.collection('messages').doc(voice.id).set({
        threadId: chatThread.id, ownerId: owner.uid, clinicOwnerId, senderId: owner.uid,
        senderName: 'Propietario de prueba', senderRole: 'owner', messageType: 'nota_voz',
        healthStatus: '', text: 'Nota de voz de prueba', attachmentPacketId: '', attachmentTitle: '',
        createdAt: Timestamp.now(),
      });
      await chatThread.ref.collection('attachments').doc(voice.id).set({
        threadId: chatThread.id, messageId: voice.id, ownerId: owner.uid, clinicOwnerId,
        senderId: owner.uid, attachmentType: 'nota_voz', durationSeconds: 1,
        fileName: voice.id + '.webm', mimeType: 'audio/webm',
        fileDataUrl: 'data:audio/webm;base64,AAAA', transcription: voice.transcription,
        createdAt: Timestamp.now(),
      });
    }
    const storedTranscript = directChat.locator('.chat-voice-transcript-disclosure').filter({ hasText: voiceFixtures[0].transcription });
    await expect(storedTranscript).toHaveJSProperty('open', false);
    await storedTranscript.locator('summary').click();
    await expect(storedTranscript.getByText(voiceFixtures[0].transcription, { exact: true })).toBeVisible();
    await storedTranscript.locator('summary').click();
    await expect(storedTranscript).toHaveJSProperty('open', false);
    let transcriptRequests = 0;
    const transcriptText = 'Texto generado por el servicio simulado.';
    await page.route('**/api/chat/transcribe-voice', async (route) => {
      transcriptRequests++;
      await route.fulfill({ json: { transcription: transcriptText } });
    });
    await directChat.getByRole('button', { name: 'Transcribir audio', exact: true }).click();
    await expect(directChat.getByText(transcriptText, { exact: true })).toBeVisible();
    expect(transcriptRequests).toBe(1);
    await expect.poll(async () => (await chatThread.ref.collection('attachments').doc(voiceFixtures[1].id).get()).get('transcription')).toBe(transcriptText);
    await page.unroute('**/api/chat/transcribe-voice');
    await page.setViewportSize({ width: 390, height: 844 });
    const drawer = page.locator('#zoovioModuleDrawer');
    // The catalog is a contextual destination within the active owner
    // workspace. Validate the actual mobile content, not the desktop drawer:
    // the native owner shell intentionally uses its own bottom tab navigation.
    await expect(catalog).toBeVisible();
    await page.locator('#serviceCatalogTitle').scrollIntoViewIfNeeded();
    await expect(page.locator('#serviceCatalogTitle')).toBeInViewport();
    const floatingChat = page.getByRole('dialog', { name: 'Chat con veterinaria', exact: true });
    const minimize = floatingChat.getByRole('button', { name: 'Minimizar chat con veterinaria', exact: true });
    const currentScroll = await page.evaluate(() => window.scrollY);
    await launcher.click();
    await expect(floatingChat).toBeVisible();
    if (!(await floatingChat.locator('.direct-chat-conv-header').isVisible())) {
      await floatingChat.locator('.direct-chat-thread-row').filter({ hasText: petName }).click();
    }
    await expect(floatingChat.locator('.direct-chat-conv-header')).toContainText(clinicName);
    await expect(floatingChat.getByLabel('Escribir mensaje directo')).toHaveValue('Borrador sin enviar');
    await expect(catalog).toBeVisible();
    expect(Math.abs(await page.evaluate(() => window.scrollY) - currentScroll)).toBeLessThanOrEqual(2);
    await expect.poll(() => floatingChat.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await minimize.click();
    await expect(floatingChat).not.toBeVisible();
    await expect(launcher).toBeFocused();
    await launcher.click();
    if (!(await floatingChat.locator('.direct-chat-conv-header').isVisible())) {
      await floatingChat.locator('.direct-chat-thread-row').filter({ hasText: petName }).click();
    }
    await expect(floatingChat.getByLabel('Escribir mensaje directo')).toHaveValue('Borrador sin enviar');
    await expect(floatingChat.locator('.direct-chat-conv-header')).toContainText(clinicName);
    await minimize.click();
    await openAppointments();
    await expect(catalog).toBeVisible();

    const appointments = await db.collection('appointments').where('ownerId', '==', owner.uid).get();
    expect(appointments.size).toBe(1);
    expect(appointments.docs[0].data()).toMatchObject({
      ownerId: owner.uid,
      petId: pet.id,
      petName,
      clinicId,
      clinicOwnerId,
      reason,
      requestedDate,
      requestedTime,
      status: 'solicitada',
    });

    // Reopen the same stored conversation through both entry points on a phone after reload.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await openAppointments();
    await expect(directChat).toBeVisible();
    const threadRow = directChat.locator('.direct-chat-thread-row').filter({ hasText: petName });
    const reopenedHeader = directChat.locator('.direct-chat-conv-header');
    if (!(await reopenedHeader.isVisible())) await threadRow.click();
    await expect(reopenedHeader).toContainText(petName);
    await expect(reopenedHeader).toContainText(clinicName);
    await expect(directChat.getByText(offlineMessage, { exact: true })).toBeVisible();
    await homeTab.click();
    await launcher.click();
    await expect(floatingChat).toBeVisible();
    const floatingHeader = floatingChat.locator('.direct-chat-conv-header');
    if (!(await floatingHeader.isVisible())) {
      await floatingChat.locator('.direct-chat-thread-row').filter({ hasText: petName }).click();
    }
    await expect(floatingHeader).toContainText(petName);
    await expect(floatingChat.getByText(offlineMessage, { exact: true })).toBeVisible();
    await minimize.click();
    await openAppointments();
    const savedAppointment = page.getByRole('article').filter({ hasText: `${petName} · ${reason}` });
    await expect(savedAppointment).toContainText('Pendiente por confirmar');
    await expect(savedAppointment).toContainText(`${clinicName} · ${formatClinicalDate(requestedDate)} a las ${requestedTime}`);

    const clinicPage = await clinicContext.newPage();
    await clinicPage.goto('/acceso');
    await clinicPage.locator('#loginRoleVet').click();
    await clinicPage.locator('#gateEmailInput').fill(vetEmail);
    await clinicPage.locator('#gatePasswordInput').fill(password);
    await clinicPage.locator('#gateSubmitLoginBtn').click();
    console.info('[owner-booking] booking, chat and owner appointment verified; start clinic confirmation');
    await clinicPage.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })
      .getByRole('button', { name: 'Hoy', exact: true }).click();
    await clinicPage.getByRole('navigation', { name: 'Secciones de Hoy' })
      .getByRole('button', { name: 'Agenda', exact: true }).click();
    await clinicPage.getByLabel('Fecha referencia').fill(requestedDate);
    const clinicBooking = clinicPage.getByRole('article').filter({ hasText: petName }).filter({ hasText: reason });
    await clinicBooking.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(clinicBooking).toContainText('Confirmada');
    await expect.poll(async () => (await appointments.docs[0].ref.get()).get('status')).toBe('confirmada');
    await expect(savedAppointment).toContainText(/Confirmada/i);

    await activePet.selectOption(pet.id);
    const historyTab = quick.getByRole('button', { name: /^Expediente e historial/ });
    // Use the current owner's dashboard quick action; Expediente opens the
    // modern Health workspace, not the legacy expediente toolbar.
    await homeTab.click();
    const prepare = page.getByRole('button', { name: 'Preparar consulta', exact: true });

    // Preparation preserves notes while offline, and sends a single packet
    // after reconnection. The clinic destination comes from the confirmed visit.
    await expect(prepare).toBeVisible({timeout:10000});
    await prepare.click();
    const prep = page.getByRole('dialog', { name: /Preparar consulta/ });
    await expect(prep.locator('#prepTargetClinicSelect')).toHaveValue(clinicId);
    await prep.locator('#prepReasonInput').fill('Preparación de prueba sin datos reales');
    const sendPrep = prep.locator('#sendConsultPrepToClinicBtn');
    await context.setOffline(true);
    try {
      await expect(sendPrep).toBeDisabled();
      await expect(prep.getByText(/Sin conexión. Tus notas se conservan/)).toBeVisible();
      expect((await db.collection('sharedPackets').where('ownerId','==',owner.uid).get()).size).toBe(0);
    } finally {
      await context.setOffline(false);
    }
    await expect(sendPrep).toBeEnabled();
    await expect(prep.locator('#prepReasonInput')).toHaveValue('Preparación de prueba sin datos reales');
    await sendPrep.evaluate((button: HTMLButtonElement) => { button.click(); button.click(); });
    await expect(prep.getByText(/Preparación confirmada en las fichas recibidas/)).toBeVisible({timeout:30000});
    const packets = await db.collection('sharedPackets').where('ownerId','==',owner.uid).get();
    expect(packets.size).toBe(1);
    expect(packets.docs[0].data()).toMatchObject({ownerId:owner.uid,petId:pet.id,clinicId,clinicOwnerId});
    await expect(sendPrep).toBeDisabled();
    await prep.getByRole('button',{name:'Cerrar ventana de preparación de consulta'}).click();
    await prepare.click();
    await expect(sendPrep).toBeDisabled();
    await expect(prep.getByText(/Esta preparación ya fue enviada/)).toBeVisible();
    await prep.getByRole('button',{name:'Cerrar ventana de preparación de consulta'}).click();
    expect((await db.collection('sharedPackets').where('ownerId','==',owner.uid).get()).size).toBe(1);

    await historyTab.click();
    await page.getByRole('button', { name: /Transferir \/ Autorizar clínica|Exportar \/ Autorizar/ }).click();
    const grant = page.getByRole('dialog', { name: new RegExp(petName) });
    await grant.getByLabel(/Clínica veterinaria destino/).selectOption(clinicId);
    await grant.getByLabel(/Nivel de permiso/).selectOption('clinical_write');
    await grant.getByLabel(/Vigencia de la autorización/).selectOption('7');
    await grant.getByRole('button', { name: 'Otorgar acceso controlado' }).click();
    await expect(grant).toBeHidden();

    await clinicBooking.getByRole('button', { name: 'Consulta', exact: true }).click();
    const consultation = clinicPage.getByRole('dialog', { name: new RegExp(petName) });
    const title = `Control preventivo de Nébula · ${suffix}`;
    const note = `Seguimiento ficticio documentado por la clínica · ${suffix}`;
    await consultation.getByLabel(/Título clínico/).fill(title);
    await consultation.getByLabel(/Hallazgos y recomendaciones/).fill(note);
    const saveClinical = consultation.getByRole('button', { name: 'Guardar en historial' });
    await clinicContext.setOffline(true);
    try {
      await expect(saveClinical).toBeDisabled();
      await expect(consultation).toContainText('Sin conexión');
      await expect(consultation.getByLabel(/Hallazgos y recomendaciones/)).toHaveValue(note);
      expect((await appointments.docs[0].ref.get()).get('status')).toBe('confirmada');
      expect((await pet.ref.collection('records').where('title','==',title).get()).size).toBe(0);
    } finally {
      await clinicContext.setOffline(false);
    }
    await expect(saveClinical).toBeEnabled();
    await expect(consultation.getByLabel(/Hallazgos y recomendaciones/)).toHaveValue(note);
    await saveClinical.click();
    await expect(consultation).toBeHidden();
    await expect(clinicBooking).toContainText('Completada');
    await expect.poll(async () => (await appointments.docs[0].ref.get()).get('status')).toBe('completada');
    console.info('[owner-booking] clinic visit signed; verify owner history and access revocation');

    await page.reload();
    await activePet.selectOption(pet.id);
    await historyTab.click();
    const returnToPet = page.getByRole('button', { name: 'Volver a Zoovio Pet' });
    await page.locator('#expedienteSection').waitFor();
    const expedienteHeading = page.locator('#expedienteHeading');
    // Wait for the deferred Health view or the direct legacy heading, not only its empty shell.
    await expect(returnToPet.or(expedienteHeading).first()).toBeVisible();
    if (await returnToPet.isVisible()) await returnToPet.click();
    await expect(expedienteHeading).toHaveText(`Expediente de ${petName}`);
    await page.locator('#expedienteTabRecords').click();
    const entry = page.locator('#records .row').filter({ has: page.getByText(title, { exact: true }) });
    await expect(entry).toBeVisible();
    await expect(entry).toContainText(note);
    await expect(entry).toContainText(clinicName);
    await expect(entry).toContainText(formatClinicalDate(requestedDate));
    const records = await pet.ref.collection('records').where('title', '==', title).get();
    expect(records.size).toBe(1);
    expect(records.docs[0].id).toBe('rec_appt_'+appointments.docs[0].id);
    expect(JSON.parse(records.docs[0].get('structuredPayloadJson'))).toEqual({sourceAppointmentId:appointments.docs[0].id});
    await clinicBooking.getByRole('button', {name:'Consulta',exact:true}).click();
    await expect(consultation.getByRole('button',{name:'Guardar en historial'})).toBeDisabled();
    await expect(consultation).toContainText('Cita cerrada');
    await consultation.getByRole('button',{name:'Cancelar',exact:true}).click();
    expect((await pet.ref.collection('records').where('title','==',title).get()).size).toBe(1);
    expect(records.docs[0].data()).toMatchObject({
      ownerId: owner.uid, petId: pet.id, clinicId, creatorUid: clinicOwnerId,
      verifiedByUid: clinicOwnerId, verificationStatus: 'registro_clinico_verificado', category: 'consulta',
    });
    await clinicPage.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })
      .getByRole('button', { name: 'Atención', exact: true }).click();
    await clinicPage.getByRole('navigation', { name: 'Secciones de Atención' })
      .getByRole('button', { name: 'Historia', exact: true }).click();
    const clinicalEntry = clinicPage.getByText(title, { exact: true }).first();
    await expect(clinicalEntry).toBeVisible();
    await page.getByRole('button', { name: 'Núcleo Zoovio Health' }).click();
    await page.getByRole('button', { name: 'Autorizaciones y privacidad' }).click();
    const clinicGrant = page.getByRole('listitem').filter({ hasText: clinicName })
      .filter({ has: page.getByRole('button', { name: 'Revocar acceso ahora' }) });
    await clinicGrant.getByRole('button', { name: 'Revocar acceso ahora' }).click();
    await expect(clinicGrant).toHaveCount(0);
    await expect(clinicalEntry).toHaveCount(0);
    await clinicPage.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })
      .getByRole('button', { name: 'Hoy', exact: true }).click();
    await clinicPage.getByRole('navigation', { name: 'Secciones de Hoy' })
      .getByRole('button', { name: 'Agenda', exact: true }).click();
    await clinicPage.getByLabel('Fecha referencia').fill(requestedDate);
    await clinicBooking.getByRole('button', { name: 'Consulta', exact: true }).click();
    await expect(consultation.getByRole('button', { name: 'Guardar en historial' })).toBeDisabled();
    await page.reload();
    await activePet.selectOption(pet.id);
    await historyTab.click();
    await returnToPet.click();
    await page.locator('#expedienteTabRecords').click();
    await expect(entry).toContainText(note);

    // The global Health shortcuts select their current destinations without changing pets.
    const openDrawerShortcut = async (groupLabel: string, itemLabel: string) => {
      if (!(await drawer.isVisible())) await page.locator('#toggleModuleDrawerBtn').click();
      const groupToggle = drawer.getByRole('button', { name: groupLabel, exact: true });
      if (await groupToggle.getAttribute('aria-expanded') !== 'true') await groupToggle.click();
      await drawer.getByRole('button', { name: itemLabel, exact: true }).click();
      await expect(activePet).toHaveValue(pet.id);
    };
    await openDrawerShortcut('Documentos', 'Documentos y privacidad');
    await expect(page.getByRole('navigation', { name: 'Accesos a documentos y privacidad' })).toBeVisible();
    await openDrawerShortcut('Mi mascota', 'Historial de salud');
    await page.getByRole('button', { name: 'Núcleo Zoovio Health' }).click();
    const healthNav = page.getByRole('navigation', { name: 'Secciones de Zoovio Health' });
    const healthOptions = healthNav.locator('.zws-health-more');
    await expect(healthOptions).toHaveAttribute('open', '');
    await healthOptions.getByText('Más opciones del expediente', { exact: true }).click();
    await expect(healthOptions).not.toHaveAttribute('open', '');
    await healthOptions.getByText('Más opciones del expediente', { exact: true }).click();
    await healthNav.getByRole('button', { name: 'Documentos clínicos', exact: true }).click();
    await expect(healthNav.getByRole('button', { name: 'Documentos clínicos', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Repositorio documental clínico' })).toBeVisible();
    await healthNav.getByRole('button', { name: 'Historial de salud', exact: true }).click();
    await expect(healthNav.getByRole('button', { name: 'Historial de salud', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('region', { name: new RegExp('Expediente longitudinal de ' + petName) })).toBeVisible();
    await expect(activePet).toHaveValue(pet.id);
    console.info(`Verified appointment ${appointments.docs[0].id} and owner history for ${petName}: ${title}`);
  } finally {
    // Playwright may already have disposed the context when its test-level timeout fires.
    await clinicContext.close().catch(() => undefined);
    await deleteApp(admin);
  }
});
