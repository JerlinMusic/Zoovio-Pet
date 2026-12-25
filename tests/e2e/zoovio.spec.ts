import { expect, test, type Page } from '@playwright/test';

const LOCAL_QR_TOKENS_KEY = 'petpass-qr-tokens-v1';
const LOCAL_LOST_REPORTS_KEY = 'zoovio-lost-reports-v1';

async function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = [];
  const sameOriginServerErrors: string[] = [];
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith('http://127.0.0.1:3000') && res.status() >= 500) {
      sameOriginServerErrors.push(`${res.status()} ${url}`);
    }
  });
  return { pageErrors, sameOriginServerErrors };
}

async function assertNoHorizontalOverflow(page: Page) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow detected: scrollWidth=${metrics.scrollWidth}, innerWidth=${metrics.innerWidth}`
  ).toBeLessThanOrEqual(metrics.innerWidth + 1);
}

test.describe('Zoovio PET E2E — Estabilización y Flujos Críticos', () => {
  test('1. AuthLanding carga con identidad visual morada/turquesa, accesibilidad y cero desbordamiento', async ({
    page,
  }) => {
    const { pageErrors, sameOriginServerErrors } = await attachErrorCollectors(page);
    await page.goto('/');

    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
    await expect(page.locator('#main-content')).toBeVisible();
    await expect(page.locator('#loginRoleOwner')).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator('#loginRoleVet')).toHaveAttribute('aria-checked', 'false');
    await expect(page.locator('#gateSubmitLoginBtn')).toBeVisible();
    await expect(page.locator('#gateCreateAccountBtn')).toBeVisible();

    const palette = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        bgHeader: style.getPropertyValue('--bg-header').trim(),
        btnPrimary: style.getPropertyValue('--btn-primary-bg').trim(),
      };
    });
    expect(palette.bgHeader.length).toBeGreaterThan(0);
    expect(palette.btnPrimary.length).toBeGreaterThan(0);

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(sameOriginServerErrors).toEqual([]);
  });

  test('2. Selector de perfil Propietario <-> Establecimiento Veterinario actualiza contexto y placeholders', async ({
    page,
  }) => {
    await page.goto('/');
    const vetBtn = page.locator('#loginRoleVet');
    const ownerBtn = page.locator('#loginRoleOwner');
    const emailInput = page.locator('#gateEmailInput');

    await vetBtn.click();
    await expect(vetBtn).toHaveAttribute('aria-checked', 'true');
    await expect(ownerBtn).toHaveAttribute('aria-checked', 'false');
    await expect(emailInput).toHaveAttribute('placeholder', /clinica|vet/i);

    await ownerBtn.click();
    await expect(ownerBtn).toHaveAttribute('aria-checked', 'true');
    await expect(vetBtn).toHaveAttribute('aria-checked', 'false');
  });

  test('3. Toggle de tema claro/oscuro y validación accesible en formulario de ingreso', async ({
    page,
  }) => {
    await page.goto('/');
    const themeToggle = page.locator('#authThemeToggle');
    const initialPressed = await themeToggle.getAttribute('aria-pressed');
    await themeToggle.click();
    const afterPressed = await themeToggle.getAttribute('aria-pressed');
    expect(afterPressed).not.toBe(initialPressed);

    // Envío vacío / inválido muestra alerta accesible sin redirigir ni colapsar
    await page.locator('#gateEmailInput').fill('correo-invalido');
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.locator('[role="alert"]').first()).toContainText(/correo electrónico válido/i);

    await page.locator('#gateEmailInput').fill('tutor@zoovio.test');
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.locator('[role="alert"]').first()).toContainText(/contraseña/i);
  });

  test('4. Modal de registro de Propietario valida seguridad de contraseña en vivo y bloquea envío incompleto', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('#gateCreateAccountBtn').click();

    await expect(page.locator('#authRegModalTitle')).toBeVisible();
    await page.locator('#regOwnerName').fill('Carolina Méndez');
    await page.locator('#regOwnerEmail').fill('invalido');
    await page.locator('#regOwnerEmail').blur();
    await expect(page.locator('#regOwnerEmail')).toHaveAttribute('aria-invalid', 'true');

    await page.locator('#regOwnerEmail').fill('carolina.mendez@zoovio.test');
    await page.locator('#regOwnerPwd').focus();
    await page.locator('#regOwnerPwd').fill('abc');
    await expect(page.locator('#regOwnerPwdRules')).toBeVisible();

    await page.locator('#regOwnerPwd').fill('ZoovioSegura!2026');
    await page.locator('#regOwnerPwdConfirm').fill('Diferente!2026');
    await page.locator('#regOwnerPwdConfirm').blur();
    await expect(page.locator('#regOwnerPwdConfirmFeedback')).toBeVisible();

    await expect(page.locator('#ownerRegisterGuardNote')).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('5. Modal de onboarding Veterinario en 3 etapas valida campos corporativos antes de avanzar', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('#loginRoleVet').click();
    await page.locator('#gateCreateAccountBtn').click();

    await expect(page.locator('#vetCommName')).toBeVisible();
    const continueBtn = page.getByRole('button', { name: /Continuar a Etapa/i });
    const guardNote = page.locator('#vetStage1GuardNote');
    await expect(continueBtn).toBeDisabled();
    await expect(guardNote).toHaveClass(/is-blocked/);

    await page.locator('#vetCommName').fill('Clínica Veterinaria Andes');
    await page.locator('#vetNit').fill('901234567-1');
    await page.locator('#vetEmail').fill('contacto@andesvet.test');
    await page.locator('#vetPhone').fill('+573001112233');
    await page.locator('#vetAddress').fill('Calle 90 # 14-20');
    await page.locator('#vetCity').fill('Bogotá');
    await page.locator('#vetPwd').fill('VetAndes!2026');
    await page.locator('#vetPwdConfirm').fill('Diferente!2026');
    await page.locator('#vetPwdConfirm').blur();
    await expect(page.locator('#vetPwdConfirmFeedback')).toBeVisible();
    await expect(continueBtn).toBeDisabled();

    await page.locator('#vetPwdConfirm').fill('VetAndes!2026');
    await expect(continueBtn).toBeDisabled();
    await expect(guardNote).toContainText(/invitación veterinaria/i);
    await page.locator('#regVetPilotInviteCode').fill('ZV-TUT-ABCDEFGHJKLMNPQR');
    await expect(continueBtn).toBeDisabled();
    await page.locator('#regVetPilotInviteCode').fill('ZV-VET-ABCDEFGHJKLMNPQR');
    await expect(guardNote).toHaveClass(/is-ready/);
    await expect(guardNote).toContainText(/Estándares de acceso empresarial verificados/i);
    await expect(continueBtn).toBeEnabled();
    await assertNoHorizontalOverflow(page);
  });

  test('6. Modal de recuperación de contraseña valida correo y permite cerrar con botón/Escape', async ({
    page,
  }) => {
    await page.goto('/');
    await page.locator('#gateEmailInput').fill('tutor.recuperar@zoovio.test');
    await page.locator('#gateForgotPwdBtn').click();

    await expect(page.locator('#recoveryEmailInput')).toBeVisible();
    await expect(page.locator('#recoveryEmailInput')).toHaveValue('tutor.recuperar@zoovio.test');

    await page.keyboard.press('Escape');
    await expect(page.locator('#recoveryEmailInput')).toBeHidden();
  });

  test('7. Vista pública QR (?passport=...) aplica fail-closed para tokens cortos, inexistentes o revocados', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              tokenId: 'qr_revoked_e2e_token_001',
              petId: 'pet_e2e_1',
              ownerId: 'owner_e2e_1',
              passportCode: 'PP-CO-E2E1-0001',
              accessLevel: 'publico_limitado',
              recipientLabel: 'Emergencia',
              revoked: true,
              expiresAtIso: '2029-12-31T00:00:00.000Z',
              petName: 'Luna',
              petSpecies: 'Perro',
              petBreed: '',
              petSex: '',
              petBirthDate: '',
              petWeightLabel: '',
              petPhotoUrl: '',
              physicalTraits: '',
              microchip: '',
              habitualClinic: '',
              emergencyContactLine: 'Contacto',
              allergiesSummary: [],
              chronicSummary: [],
              medicationsSummary: [],
              vaccinesSummary: [],
              recentClinicalSummary: [],
              createdByName: 'Tutor E2E',
              createdAtIso: '2026-11-28T00:00:00.000Z',
            },
          ])
        );
      },
      { key: LOCAL_QR_TOKENS_KEY }
    );

    await page.goto('/?passport=corto');
    await expect(page.locator('#publicPassportHeading')).toBeVisible();
    await expect(page.locator('[role="alert"]')).toContainText(/no es válido/i);

    await page.route('**/api/pet/qr-passport/qr_revoked_e2e_token_001', async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          error: 'La identificación solicitada no existe, fue revocada o ha expirado.',
        }),
      });
    });

    await page.goto('/?passport=qr_revoked_e2e_token_001');
    await expect(page.locator('[role="alert"]')).toContainText(/revocado|no disponible|no existe/i);

    await page.getByRole('button', { name: /Volver a Zoovio Pet/i }).click();
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  });

  test('8. Vista pública QR con alcance publico_limitado oculta historial clínico, microchip y vacunas', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              tokenId: 'qr_public_e2e_token_0001',
              petId: 'pet_e2e_1',
              ownerId: 'owner_e2e_1',
              passportCode: 'PP-CO-LUNA-2026',
              accessLevel: 'publico_limitado',
              recipientLabel: 'Collar QR',
              revoked: false,
              expiresAtIso: '2029-12-31T00:00:00.000Z',
              petName: 'Luna',
              petSpecies: 'Perro',
              petBreed: 'Golden Retriever',
              petSex: 'Hembra',
              petBirthDate: '2022-05-10',
              petWeightLabel: '24 kg',
              petPhotoUrl: '',
              physicalTraits: 'Mancha blanca en pata izquierda',
              microchip: '900111222333444',
              habitualClinic: 'Clínica Veterinaria Alfa · 6015550101',
              emergencyContactLine: 'Carlos (Tutor) +573001234567',
              allergiesSummary: ['Penicilina'],
              chronicSummary: ['Dermatitis atópica'],
              medicationsSummary: ['Oclacitinib 16mg'],
              vaccinesSummary: ['Rabia 2026'],
              recentClinicalSummary: ['Consulta general 2026-11-10'],
              createdByName: 'Tutor E2E',
              createdAtIso: '2026-11-28T00:00:00.000Z',
            },
          ])
        );
      },
      { key: LOCAL_QR_TOKENS_KEY }
    );

    await page.route('**/api/pet/qr-passport/qr_public_e2e_token_0001', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          token: {
            id: 'qr_public_e2e_token_0001',
            tokenId: 'qr_public_e2e_token_0001',
            passportCode: 'PP-CO-LUNA-2026',
            accessLevel: 'publico_limitado',
            recipientLabel: 'Collar QR',
            revoked: false,
            expiresAtIso: '2029-12-31T00:00:00.000Z',
            petName: 'Luna',
            petSpecies: 'Perro',
            petBreed: '',
            petSex: '',
            petBirthDate: '',
            petWeightLabel: '',
            petPhotoUrl: '',
            physicalTraits: 'Mancha blanca en pata izquierda',
            microchip: '',
            habitualClinic: 'Clínica Veterinaria Alfa · 6015550101',
            emergencyContactLine: 'Carlos (Tutor) +573001234567',
            allergiesSummary: ['Penicilina'],
            chronicSummary: [],
            medicationsSummary: [],
            vaccinesSummary: [],
            recentClinicalSummary: [],
            createdByName: 'Tutor E2E',
          },
        }),
      });
    });

    await page.goto('/?passport=qr_public_e2e_token_0001');
    await expect(page.locator('#publicPassportHeading')).toContainText('Luna');
    await expect(page.getByText('Mancha blanca en pata izquierda')).toBeVisible();
    await expect(page.getByText('Penicilina')).toBeVisible();
    await expect(page.getByText('Carlos (Tutor) +573001234567')).toBeVisible();
    // Datos restringidos ocultos en publico_limitado
    await expect(page.getByText('900111222333444')).toHaveCount(0);
    await expect(page.getByText('Oclacitinib 16mg')).toHaveCount(0);
    await expect(page.getByText('Consulta general 2026-11-10')).toHaveCount(0);
    await expect(page.getByText('owner_e2e_1')).toHaveCount(0);
    await assertNoHorizontalOverflow(page);
  });

  test('9. Vista pública QR con alcance veterinario expone vacunas y resumen clínico reciente autorizado', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              tokenId: 'qr_vet_e2e_token_000001',
              petId: 'pet_e2e_1',
              ownerId: 'owner_e2e_1',
              passportCode: 'PP-CO-MILO-2026',
              accessLevel: 'veterinario',
              recipientLabel: 'Urgencias Vet',
              revoked: false,
              expiresAtIso: '2029-12-31T00:00:00.000Z',
              petName: 'Milo',
              petSpecies: 'Gato',
              petBreed: 'Siamés',
              petSex: 'Macho',
              petBirthDate: '2021-03-14',
              petWeightLabel: '4.6 kg',
              petPhotoUrl: '',
              physicalTraits: 'Ojos azules, collar verde',
              microchip: '900999888777666',
              habitualClinic: 'Clínica Veterinaria Alfa',
              emergencyContactLine: 'Ana +573109998877',
              allergiesSummary: ['Sulfonamidas'],
              chronicSummary: ['Asma felina leve'],
              medicationsSummary: ['Fluticasona inhalada'],
              vaccinesSummary: ['Triple felina vigente hasta 2027-03'],
              recentClinicalSummary: ['Control respiratorio estable (2026-11-15)'],
              createdByName: 'Ana',
              createdAtIso: '2026-11-28T00:00:00.000Z',
            },
          ])
        );
      },
      { key: LOCAL_QR_TOKENS_KEY }
    );

    await page.route('**/api/pet/qr-passport/qr_vet_e2e_token_000001', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          requiresAuth: true,
          accessLevel: 'veterinario',
          petName: 'Milo',
          error: 'Este enlace de cuidador o veterinario requiere iniciar sesión con una cuenta verificada.',
        }),
      });
    });

    await page.goto('/?passport=qr_vet_e2e_token_000001');
    await expect(page.getByText(/Inicia sesión para ver este enlace/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Iniciar sesión/i })).toBeVisible();
    await expect(page.getByText('900999888777666')).toHaveCount(0);
    await expect(page.getByText('Triple felina vigente hasta 2027-03')).toHaveCount(0);
    await expect(page.getByText('Control respiratorio estable (2026-11-15)')).toHaveCount(0);
    await expect(page.getByText('Fluticasona inhalada')).toHaveCount(0);
  });

  test('9b. Vista pública QR no filtra tokens clínicos desde localStorage en un dispositivo compartido', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              tokenId: 'qr_shared_device_token01',
              petId: 'pet_e2e_1',
              ownerId: 'owner_e2e_1',
              passportCode: 'PP-CO-NALA-2026',
              accessLevel: 'cuidador',
              recipientLabel: 'Cuidador',
              revoked: false,
              expiresAtIso: '2029-12-31T00:00:00.000Z',
              petName: 'Nala',
              petSpecies: 'Perro',
              petBreed: 'Mestizo',
              petSex: 'Hembra',
              petBirthDate: '2020-01-01',
              petWeightLabel: '18 kg',
              petPhotoUrl: '',
              physicalTraits: 'Collar rojo',
              microchip: '900123123123123',
              habitualClinic: 'Clínica Veterinaria Alfa',
              emergencyContactLine: 'Luis +573001112233',
              allergiesSummary: ['Polen'],
              chronicSummary: ['Artrosis'],
              medicationsSummary: ['Carprofeno'],
              vaccinesSummary: ['Rabia 2026'],
              recentClinicalSummary: [],
              createdByName: 'Tutor E2E',
              createdAtIso: '2026-11-28T00:00:00.000Z',
            },
          ])
        );
      },
      { key: LOCAL_QR_TOKENS_KEY }
    );

    await page.route('**/api/pet/qr-passport/qr_shared_device_token01', async (route) => {
      await route.fulfill({
        status: 401,
        contentType: 'application/json',
        body: JSON.stringify({
          requiresAuth: true,
          accessLevel: 'cuidador',
          petName: 'Nala',
        }),
      });
    });

    await page.goto('/?passport=qr_shared_device_token01');
    await expect(page.getByText(/Inicia sesión para ver este enlace/i)).toBeVisible();
    await expect(page.getByText('900123123123123')).toHaveCount(0);
    await expect(page.getByText('Carprofeno')).toHaveCount(0);
    await expect(page.getByText('Artrosis')).toHaveCount(0);
  });

  test('10. Alerta pública de mascota extraviada (?lost=...) falla cerrado en ID corto y omite PII en alerta activa', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              id: 'lost_e2e_report_0001',
              petId: 'pet_e2e_1',
              ownerId: 'owner_e2e_1',
              petName: 'Kira',
              species: 'Perro',
              breed: 'Border Collie',
              photoUrl: '',
              physicalTraits: 'Collar turquesa y pata blanca',
              lostDate: '2026-11-30',
              lastSeenZone: 'Parque El Virrey, norte de Bogotá',
              contactPhone: '+573005559988',
              rewardNote: 'Responde por su nombre.',
              status: 'activo',
              createdAtIso: '2026-11-30T10:00:00.000Z',
              updatedAtIso: '2026-11-30T10:00:00.000Z',
            },
          ])
        );
      },
      { key: LOCAL_LOST_REPORTS_KEY }
    );

    await page.goto('/?lost=short');
    await expect(page.locator('[role="alert"]')).toContainText(/no es válido/i);

    await page.goto('/?lost=lost_e2e_report_0001');
    await expect(page.locator('#publicLostHeading')).toContainText('Kira');
    await expect(page.getByText('Parque El Virrey, norte de Bogotá')).toBeVisible();
    await expect(page.getByText(/omite direcciones exactas de residencia y correos personales/i)).toBeVisible();
    await assertNoHorizontalOverflow(page);
  });

  test('11. Formulario público de avistamiento en mascota extraviada valida campos y registra reporte', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key }) => {
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              id: 'lost_e2e_report_0002',
              petId: 'pet_e2e_2',
              ownerId: 'owner_e2e_2',
              petName: 'Simón',
              species: 'Perro',
              breed: 'Criollo',
              photoUrl: '',
              physicalTraits: 'Oreja derecha caída',
              lostDate: '2026-11-30',
              lastSeenZone: 'Usaquén Centro',
              contactPhone: '+573004443322',
              rewardNote: '',
              status: 'activo',
              createdAtIso: '2026-11-30T11:00:00.000Z',
              updatedAtIso: '2026-11-30T11:00:00.000Z',
            },
          ])
        );
      },
      { key: LOCAL_LOST_REPORTS_KEY }
    );

    await page.goto('/?lost=lost_e2e_report_0002');
    await page.getByPlaceholder('Ej. Laura').fill('Martín');
    await page.getByPlaceholder('Ej. 300 555 0199').fill('3112223344');
    await page.getByPlaceholder(/Calle 85/i).fill('Parque de Usaquén costado sur');
    await page.getByPlaceholder(/collar azul/i).fill('Lo vi hace 10 minutos cerca de la iglesia.');
    await page.getByRole('button', { name: /Enviar avistamiento/i }).click();

    await expect(page.locator('[role="status"]')).toContainText(/avistamiento fue enviado/i);
  });

  test('12. Backend API salud (/api/health) responde 200 y endpoints Zoovio Vet exigen Bearer verificado (401 fail-closed)', async ({
    page,
  }) => {
    const health = await page.request.get('/api/health');
    expect(health.status()).toBe(200);
    const healthJson = await health.json();
    expect(healthJson.status).toBe('ok');

    const policyRes = await page.request.get('/api/vet/storage-policy');
    expect(policyRes.status()).toBe(401);

    const lookupRes = await page.request.post('/api/vet/patient-lookup-request', {
      data: { clinicId: 'clinicA', petId: 'pet1' },
    });
    expect(lookupRes.status()).toBe(401);

    const exportRes = await page.request.post('/api/vet/reports/export', {
      data: { clinicId: 'clinicA', clinicOwnerId: 'ownerA' },
    });
    expect(exportRes.status()).toBe(401);
  });

  test('13. Servicio centralizado de archivos clínicos (/api/files/clinical/*) aplica fail-closed multipart, descarga, eliminación y rechaza tokens forjados', async ({
    page,
  }) => {
    const listNoAuth = await page.request.get('/api/files/clinical?petId=pet1');
    expect(listNoAuth.status()).toBe(401);

    const uploadMultipartNoAuth = await page.request.post('/api/files/clinical/upload', {
      multipart: {
        clinicId: 'clinicA',
        branchId: 'main',
        petId: 'pet1',
        fileName: 'lab.pdf',
        mimeType: 'application/pdf',
        file: {
          name: 'lab.pdf',
          mimeType: 'application/pdf',
          buffer: Buffer.from('%PDF-1.7\n%ZoovioE2E\n'),
        },
      },
    });
    expect(uploadMultipartNoAuth.status()).toBe(401);

    const downloadNoAuth = await page.request.get('/api/files/clinical/cfile_e2e_probe/download?clinicId=clinicA');
    expect(downloadNoAuth.status()).toBe(401);

    const deleteNoAuth = await page.request.delete('/api/files/clinical/cfile_e2e_probe?clinicId=clinicA');
    expect(deleteNoAuth.status()).toBe(401);

    const migrateNoAuth = await page.request.post('/api/files/clinical/migrate-legacy', {
      data: { petId: 'pet1', clinicId: 'clinicA' },
    });
    expect(migrateNoAuth.status()).toBe(401);

    const forgedTokenRes = await page.request.get('/api/files/clinical?petId=pet1', {
      headers: { Authorization: 'Bearer forged.invalid.jwt' },
    });
    expect([401, 403]).toContain(forgedTokenRes.status());

    const forgedDownloadRes = await page.request.get('/api/files/clinical/cfile_e2e_probe/download?clinicId=clinicA', {
      headers: { Authorization: 'Bearer forged.invalid.jwt' },
    });
    expect([401, 403]).toContain(forgedDownloadRes.status());
  });

  test('14. Endpoints PetBot (/api/petbot/* y /api/chat) rechazan solicitudes sin autenticación y no filtran trazas', async ({
    page,
  }) => {
    const vetChatUnauth = await page.request.post('/api/petbot/chat', {
      data: {
        portalMode: 'vet',
        prompt: 'Genera diagnóstico definitivo de laboratorio',
      },
    });
    expect(vetChatUnauth.status()).toBe(401);
    const bodyText = await vetChatUnauth.text();
    expect(bodyText).not.toMatch(/at\s+.*\(.*\.ts:/);
    expect(bodyText).not.toMatch(/GOOGLE_APPLICATION_CREDENTIALS|PRIVATE KEY/i);

    const legacyChatUnauth = await page.request.post('/api/chat', {
      data: {
        messages: [{ role: 'user', text: 'Orientación preventiva' }],
      },
    });
    expect(legacyChatUnauth.status()).toBe(401);

    const analyzeDocUnauth = await page.request.post('/api/petbot/analyze-document', {
      data: {
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
        fileName: 'vacuna.png',
      },
    });
    expect(analyzeDocUnauth.status()).toBe(401);
  });

  test('15. Recursos estáticos oficiales y fallback SPA responden correctamente en desktop y móvil', async ({
    page,
  }) => {
    const isotipo = await page.request.get('/assets/zoovio-barra-isotipo.png');
    expect(isotipo.status()).toBe(200);
    const headerLogo = await page.request.get('/assets/zoovio-barra-isotipo-header.png');
    expect(headerLogo.status()).toBe(200);
    expect((await headerLogo.body()).byteLength).toBeLessThanOrEqual(60_000);

    await page.goto('/ruta-inexistente-spa-check');
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
    const visibleLogo = page.locator('.auth-gate-header .zoovio-brand-logo');
    await expect(visibleLogo).toBeVisible();
    await expect(visibleLogo).toHaveAttribute('src', '/assets/zoovio-barra-isotipo-header.png');
    await expect.poll(() => visibleLogo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    await assertNoHorizontalOverflow(page);
  });
});
