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
  test.setTimeout(120_000);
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
    await page.goto('/');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();

    const activePet = page.getByLabel('Cambiar mascota activa');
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

    const homeTab = page.getByRole('button', { name: 'Volver al inicio', exact: true });
    const quick = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
    const openAppointments = async () => {
      if (await homeTab.isVisible()) await homeTab.click();
      await quick.getByRole('button', { name: /^Citas y chat con la clínica/ }).click();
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
    await catalog.getByRole('button', { name: new RegExp(serviceName) }).click();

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
    await page.setViewportSize({ width: 1440, height: 900 });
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

    const chatFilters = directChat.getByRole('button', { name: 'Conversaciones y filtros', exact: true });
    await expect(chatFilters).toBeVisible();
    await expect.poll(async () => {
      const [button, panel] = await Promise.all([chatFilters.boundingBox(), directChat.boundingBox()]);
      return Boolean(button && panel && button.width < panel.width * 0.85);
    }).toBe(true);
    await chatFilters.click();
    const threadSearch = directChat.getByRole('searchbox', { name: /Buscar conversaciones por mascota/ });
    await expect(threadSearch).toBeVisible();
    await expect.poll(() => threadSearch.evaluate(input => {
      const icon = input.parentElement?.querySelector('svg');
      return icon ? input.getBoundingClientRect().left + parseFloat(getComputedStyle(input).paddingLeft)
        - icon.getBoundingClientRect().right : -1;
    })).toBeGreaterThanOrEqual(4);
    await chatFilters.click();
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
    await expect(messageInput).toHaveValue('');
    await context.setOffline(false);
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
    if (!(await drawer.isVisible())) {
      await page.locator('#toggleModuleDrawerBtn').click();
    }
    const combinedNav = drawer.getByRole('button', { name: /Reservas y chat/ });
    await expect(combinedNav).toBeVisible();
    await expect(combinedNav).toHaveAttribute('aria-current', 'page');
    await expect(drawer.getByRole('button', { name: 'Chat Veterinaria', exact: true })).toHaveCount(0);
    // Settle the preceding navigation before asserting the floating panel leaves the page in place.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await drawer.getByRole('button', { name: 'Catálogo de servicios', exact: true }).click();
    await expect(drawer).toHaveCount(0);
    await expect(catalog).toBeVisible();
    await expect(page.locator('#serviceCatalogTitle')).toBeFocused();
    await expect(page.locator('#serviceCatalogTitle')).toBeInViewport();
    const floatingChat = page.getByRole('dialog', { name: 'Chat con veterinaria', exact: true });
    const minimize = floatingChat.getByRole('button', { name: 'Minimizar chat con veterinaria', exact: true });
    const currentScroll = await page.evaluate(() => window.scrollY);
    await launcher.click();
    await expect(floatingChat).toBeVisible();
    await expect(floatingChat.locator('.direct-chat-conv-header')).toContainText(clinicName);
    await expect(floatingChat.getByLabel('Escribir mensaje directo')).toHaveValue('Borrador sin enviar');
    await expect(catalog).toBeVisible();
    expect(Math.abs(await page.evaluate(() => window.scrollY) - currentScroll)).toBeLessThanOrEqual(2);
    await expect.poll(() => floatingChat.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await minimize.click();
    await expect(floatingChat).not.toBeVisible();
    await expect(launcher).toBeFocused();
    await launcher.click();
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
    await clinicPage.goto('/');
    await clinicPage.locator('#loginRoleVet').click();
    await clinicPage.locator('#gateEmailInput').fill(vetEmail);
    await clinicPage.locator('#gatePasswordInput').fill(password);
    await clinicPage.locator('#gateSubmitLoginBtn').click();
    await clinicPage.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })
      .getByRole('button', { name: 'Atención clínica', exact: true }).click();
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
    await clinicPage.getByRole('button', { name: 'HCE y vitales', exact: true }).click();
    const clinicalEntry = clinicPage.getByText(title, { exact: true }).first();
    await expect(clinicalEntry).toBeVisible();
    await page.getByRole('button', { name: 'Núcleo Zoovio Health' }).click();
    await page.getByRole('button', { name: 'Autorizaciones y privacidad' }).click();
    const clinicGrant = page.getByRole('listitem').filter({ hasText: clinicName })
      .filter({ has: page.getByRole('button', { name: 'Revocar acceso ahora' }) });
    await clinicGrant.getByRole('button', { name: 'Revocar acceso ahora' }).click();
    await expect(clinicGrant).toHaveCount(0);
    await expect(clinicalEntry).toHaveCount(0);
    await clinicPage.getByRole('button', { name: 'Agenda', exact: true }).click();
    await clinicPage.getByLabel('Fecha referencia').fill(requestedDate);
    await clinicBooking.getByRole('button', { name: 'Consulta', exact: true }).click();
    await expect(consultation.getByRole('button', { name: 'Guardar en historial' })).toBeDisabled();
    await page.reload();
    await activePet.selectOption(pet.id);
    await historyTab.click();
    await returnToPet.click();
    await page.locator('#expedienteTabRecords').click();
    await expect(entry).toContainText(note);

    // The global Health shortcuts select their exact tabs without changing pets.
    await page.getByRole('button', { name: 'Núcleo Zoovio Health' }).click();
    const healthNav = page.getByRole('navigation', { name: 'Secciones de Zoovio Health' });
    const healthOptions = healthNav.locator('.zws-health-more');
    await expect(healthOptions).toHaveAttribute('open', '');
    await healthOptions.getByText('Más opciones del expediente', { exact: true }).click();
    await expect(healthOptions).not.toHaveAttribute('open', '');
    const openHealthShortcut = async (label: string) => {
      if (!(await drawer.isVisible())) await page.locator('#toggleModuleDrawerBtn').click();
      await drawer.getByRole('button', { name: label, exact: true }).click();
      await expect(activePet).toHaveValue(pet.id);
    };
    await openHealthShortcut('Expediente y documentos');
    await expect(healthOptions).toHaveAttribute('open', '');
    await expect(healthNav.getByRole('button', { name: 'Documentos clínicos', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: 'Repositorio documental clínico' })).toBeVisible();
    await openHealthShortcut('Historial de salud y peso');
    await expect(healthNav.getByRole('button', { name: 'Historial de salud', exact: true })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('region', { name: new RegExp('Expediente longitudinal de ' + petName) })).toBeVisible();
    await openHealthShortcut('Expediente y documentos');
    await expect(healthNav.getByRole('button', { name: 'Documentos clínicos', exact: true })).toHaveAttribute('aria-current', 'page');
    console.info(`Verified appointment ${appointments.docs[0].id} and owner history for ${petName}: ${title}`);
  } finally {
    await clinicContext.close();
    await deleteApp(admin);
  }
});

test('pending clinic sees the review gate even with an existing directory listing', async ({ context, page }) => {
  await isolate(context);
  const suffix = randomUUID().slice(0, 8);
  const admin = initializeApp({ projectId }, suffix);
  try {
    const email = `pending-${suffix}@example.test`;
    const password = 'ZoovioMobile!2026';
    const vet = await getAuth(admin).createUser({ email, password, emailVerified: true });
    const db = getFirestore(admin, nominalDatabaseId);
    await db.collection('users').doc(vet.uid).set({uid:vet.uid,accountType:'vet',displayName:'Pendiente'});
    await db.collection('vetRegistrations').doc(vet.uid).set({
      ownerId: vet.uid, commercialName: 'Clínica pendiente', approvalStatus: 'pendiente_revision',
    });
    await db.collection('clinics').doc(`pending-${suffix}`).set({
      ownerId: vet.uid, name: 'Clínica pendiente', isActive: true,
    });
    await page.goto('/');
    await page.locator('#loginRoleVet').click();
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.locator('#vetGateTitle')).toContainText('en revisión administrativa');
    await expect(page.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Guardar en historial' })).toHaveCount(0);
  } finally {
    await deleteApp(admin);
  }
});

test('public owner registration requires verified email and explicit privacy consent, without an invitation code', async ({ context, page, request }) => {
  await isolate(context);
  const suffix = randomUUID().slice(0, 8);
  const email = `registration-${suffix}@example.test`;
  const admin = initializeApp({ projectId }, suffix);
  try {
    await page.goto('/');
    await page.locator('#gateCreateAccountBtn').click();
    await page.locator('#regOwnerName').fill('Propietario de prueba');
    await page.locator('#regOwnerEmail').fill(email);
    await page.locator('#regOwnerPwd').fill('ZoovioMobile!2026');
    await page.locator('#regOwnerPwdConfirm').fill('ZoovioMobile!2026');
    const register = page.getByRole('button', { name: 'Registrarme con correo' });
    await expect(register).toBeDisabled();
    await page.getByRole('checkbox').check();
    await expect(register).toBeEnabled();
    await expect(page.locator('#regPilotInviteCode')).toHaveCount(0);
    await register.click();
    await expect(page.locator('#verifyEmailTitle')).toBeVisible();

    const account = await getAuth(admin).getUserByEmail(email);
    expect(account.emailVerified).toBe(false);
    const profile = getFirestore(admin, nominalDatabaseId).collection('users').doc(account.uid);
    expect((await profile.get()).exists).toBe(false);
    expect((await profile.collection('private').doc('info').get()).exists).toBe(false);

    let code = '';
    await expect.poll(async () => {
      const outbox = await request.get(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/oobCodes`);
      const { oobCodes } = await outbox.json();
      code = oobCodes.find((item: { email: string; requestType: string }) =>
        item.email === email && item.requestType === 'VERIFY_EMAIL')?.oobCode || '';
      return Boolean(code);
    }).toBe(true);

    // The profile must not exist until the email is verified and the user confirms the privacy policy.
    await page.reload();
    await expect(page.locator('#verifyEmailTitle')).toBeVisible();
    expect((await profile.get()).exists).toBe(false);
    const verification = await request.post('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=local-emulator-key', { data: { oobCode: code } });
    expect(verification.ok()).toBe(true);

    await page.reload();
    await expect(page.locator('#publicRegistrationTitle')).toBeVisible();
    await expect(page.locator('#pilotAdmissionCode')).toHaveCount(0);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();
    await expect(page.locator('#zpDashboardTitle')).toBeVisible();
    await expect.poll(async () => (await profile.get()).get('privacyPolicyVersion')).toBe('1.0-2026-12-26');
    expect((await profile.get()).get('accountType')).toBe('owner');
  } finally {
    await deleteApp(admin);
  }
});

test('public veterinarian email signup defers profile and private data until verification and consent', async ({ context, page, request }) => {
  await isolate(context);
  const suffix = randomUUID().slice(0, 8);
  const email = `vet-registration-${suffix}@example.test`;
  const admin = initializeApp({ projectId }, `vet-registration-${suffix}`);
  try {
    const db = getFirestore(admin, nominalDatabaseId);
    await page.goto('/');
    await page.locator('#loginRoleVet').click();
    await page.locator('#gateCreateAccountBtn').click();
    await page.locator('#vetCommName').fill('Clínica veterinaria de prueba');
    await page.locator('#vetNit').fill('901234567-1');
    await page.locator('#vetEmail').fill(email);
    await page.locator('#vetPhone').fill('+573001112233');
    await page.locator('#vetAddress').fill('Calle de prueba 90');
    await page.locator('#vetCity').fill('Bogotá');
    await page.locator('#vetPwd').fill('ZoovioMobile!2026');
    await page.locator('#vetPwdConfirm').fill('ZoovioMobile!2026');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: /Continuar a Etapa/i }).click();

    await expect(page.locator('#verifyEmailTitle')).toBeVisible();
    const account = await getAuth(admin).getUserByEmail(email);
    expect(account.emailVerified).toBe(false);
    const profile = db.collection('users').doc(account.uid);
    expect((await profile.get()).exists).toBe(false);
    expect((await profile.collection('private').doc('info').get()).exists).toBe(false);

    let code = '';
    await expect.poll(async () => {
      const response = await request.get(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/oobCodes`);
      const { oobCodes } = await response.json();
      code = oobCodes.find((item: { email: string; requestType: string }) =>
        item.email === email && item.requestType === 'VERIFY_EMAIL')?.oobCode || '';
      return Boolean(code);
    }).toBe(true);

    const verification = await request.post(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=local-emulator-key',
      { data: { oobCode: code } },
    );
    expect(verification.ok()).toBe(true);

    await page.reload();
    await expect(page.locator('#publicRegistrationTitle')).toBeVisible();
    await expect(page.locator('#publicProfileRole')).toHaveValue('vet');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();

    await expect(page.locator('#vetGateTitle')).toContainText('validación administrativa');
    expect((await profile.get()).get('accountType')).toBe('vet');
    expect((await profile.get()).get('vetApprovalStatus')).toBe('pendiente_revision');
    expect((await profile.get()).get('privacyPolicyAccepted')).toBe(true);
    expect((await profile.get()).get('privacyPolicyVersion')).toBe('1.0-2026-12-26');
    expect((await profile.collection('private').doc('info').get()).exists).toBe(true);
    await expect(page.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })).toHaveCount(0);
  } finally {
    await deleteApp(admin);
  }
});

test('public store signup preserves the selected store role through email verification', async ({ context, page, request }) => {
  await isolate(context);
  const suffix = randomUUID().slice(0, 8);
  const email = `store-public-${suffix}@example.test`;
  const admin = initializeApp({ projectId }, `store-public-${suffix}`);
  try {
    const db = getFirestore(admin, nominalDatabaseId);
    await page.goto('/');
    await page.locator('#gateCreateAccountBtn').click();
    await page.getByRole('radio', { name: /Tienda.*Socio Market/ }).click();
    await page.locator('#regOwnerName').fill('Tienda pública de prueba');
    await page.locator('#regOwnerEmail').fill(email);
    await page.locator('#regOwnerPwd').fill('ZoovioMobile!2026');
    await page.locator('#regOwnerPwdConfirm').fill('ZoovioMobile!2026');

    const register = page.getByRole('button', { name: 'Registrarme con correo' });
    await expect(register).toBeDisabled();
    await page.getByRole('checkbox').check();
    await expect(register).toBeEnabled();
    await expect(page.locator('#regPilotInviteCode')).toHaveCount(0);
    await register.click();
    await expect(page.locator('#verifyEmailTitle')).toBeVisible();

    const storeUser = await getAuth(admin).getUserByEmail(email);
    expect(storeUser.emailVerified).toBe(false);
    const profileRef = db.collection('users').doc(storeUser.uid);
    expect((await profileRef.get()).exists).toBe(false);
    expect((await profileRef.collection('private').doc('info').get()).exists).toBe(false);

    let code = '';
    await expect.poll(async () => {
      const response = await request.get(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/oobCodes`);
      const { oobCodes } = await response.json();
      code = oobCodes.find((item: { email: string; requestType: string }) =>
        item.email === email && item.requestType === 'VERIFY_EMAIL')?.oobCode || '';
      return Boolean(code);
    }).toBe(true);

    const verification = await request.post(
      'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:update?key=local-emulator-key',
      { data: { oobCode: code } },
    );
    expect(verification.ok()).toBe(true);

    await page.getByRole('button', { name: 'Ya verifiqué mi correo', exact: true }).click();
    await expect(page.locator('#publicRegistrationTitle')).toBeVisible();
    await expect(page.locator('#publicProfileRole')).toHaveValue('store');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();

    const navigation = page.getByRole('navigation', { name: 'Menú de gestión de la tienda' });
    await expect(navigation).toBeVisible();
    await expect(navigation.getByRole('tab', { name: 'Perfil de la tienda', exact: true })).toBeVisible();

    const profile = await profileRef.get();
    expect(profile.get('accountType')).toBe('store');
    expect(profile.get('preferredPortal')).toBe('store');
    expect(profile.get('privacyPolicyAccepted')).toBe(true);
    expect(profile.get('privacyPolicyVersion')).toBe('1.0-2026-12-26');
    await expect.poll(() => page.evaluate(() =>
      document.documentElement.scrollWidth <= window.innerWidth + 1
    )).toBe(true);
  } finally {
    await deleteApp(admin);
  }
});

test('SMS authentication without verified pilot email cannot create a pet', async ({ context, page, request }) => {
  await isolate(context);
  const phone = '+16505550123';
  const admin = initializeApp({ projectId }, randomUUID());
  try {
    await page.goto('/');
    await page.getByRole('button', { name: /Continuar con Teléfono/ }).click();
    await page.locator('#gateSmsPhoneInput').fill(phone);
    await page.locator('#gateSendSmsCodeBtn').click();
    await expect(page.locator('#gateSmsCodeInput')).toBeVisible();
    const codes = await request.get(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/verificationCodes`);
    const { verificationCodes } = await codes.json();
    const entry = verificationCodes.find((item: { phoneNumber: string }) => item.phoneNumber === phone);
    expect(entry).toBeDefined();
    await page.locator('#gateSmsCodeInput').fill(entry.code);
    await page.locator('#gateConfirmSmsCodeBtn').click();
    await expect(page.locator('#gateConfirmSmsCodeBtn')).toBeHidden();
    const account = await getAuth(admin).getUserByPhoneNumber(phone);
    expect(account.emailVerified).toBe(false);
    const pets = getFirestore(admin, nominalDatabaseId).collection('pets').where('ownerId', '==', account.uid);
    await page.reload();
    await expect(page.getByLabel('Cambiar mascota activa')).toHaveCount(0);
    expect((await pets.get()).size).toBe(0);
  } finally {
    await deleteApp(admin);
  }
});

test('public veterinarian registration creates a pending profile and keeps clinical access gated until approval', async ({ context, page }) => {
  await isolate(context);
  const suffix = randomUUID().slice(0, 8);
  const email = `vet-public-${suffix}@example.test`;
  const password = 'ZoovioMobile!2026';
  const admin = initializeApp({ projectId }, `vet-public-${suffix}`);
  try {
    const vet = await getAuth(admin).createUser({ email, password, emailVerified: true, displayName: 'Clínica Pública' });
    const db = getFirestore(admin, nominalDatabaseId);
    await page.goto('/');
    await page.locator('#loginRoleVet').click();
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.locator('#publicRegistrationTitle')).toBeVisible();
    await page.locator('#publicProfileRole').selectOption('vet');
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Crear mi perfil' }).click();
    await expect(page.locator('#vetGateTitle')).toContainText('validación administrativa');
    expect((await db.collection('users').doc(vet.uid).get()).get('vetApprovalStatus')).toBe('pendiente_revision');
    await page.getByRole('button',{name:'Registrar establecimiento veterinario'}).click();
    await page.locator('#vetCommName').fill('Clínica Invitada');
    await page.locator('#vetNit').fill('901234567-1');
    await page.locator('#vetEmail').fill(email);
    await page.locator('#vetPhone').fill('+573001112233');
    await page.locator('#vetAddress').fill('Calle de prueba 90');
    await page.locator('#vetCity').fill('Bogotá');
    await page.getByRole('checkbox').check();
    await page.getByRole('button',{name:/Continuar a Etapa 2/}).click();
    await page.getByLabel('Nombre completo *').fill('Contacto de prueba');
    await page.locator('#vetContactEmailInput').fill(email);
    await page.getByLabel('Teléfono *',{exact:true}).fill('+573001112233');
    await page.getByLabel('Nombre del médico veterinario *').fill('Veterinario de prueba');
    await page.getByLabel('Número de matrícula / registro profesional *').fill('DEMO-12345');
    await page.getByLabel('Entidad que expide *').fill('Entidad de prueba');
    await page.locator('.vet-docs-upload-box input[type=file]').setInputFiles({name:'soporte-sintetico.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n% Zoovio emulator fixture\n%%EOF')});
    await page.getByRole('button',{name:/Continuar a Etapa 3/}).click();
    await page.getByRole('button',{name:'Enviar solicitud para validación'}).click();
    await expect.poll(async()=> (await db.collection('vetRegistrations').doc(vet.uid).get()).get('approvalStatus')).toBe('pendiente_revision');
    await expect.poll(async()=> (await db.collection('vetRegistrations').doc(vet.uid).collection('documents').get()).size).toBe(1);
    await page.reload();
    await expect(page.locator('#vetGateTitle')).toContainText('en revisión administrativa');
    await expect(page.getByRole('navigation',{name:'Grupos clínicos de Zoovio Vet'})).toHaveCount(0);
  } finally { await deleteApp(admin); }
});
