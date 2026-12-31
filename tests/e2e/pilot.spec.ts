import { formatClinicalDate } from '../../src/lib/zoovioDesign';
import { expect, test, type Page } from '@playwright/test';

async function attachErrorCollectors(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith('http://127.0.0.1:3000') && res.status() >= 500) {
      serverErrors.push(`${res.status()} ${url}`);
    }
  });
  return { pageErrors, serverErrors };
}

async function assertNoHorizontalOverflow(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - window.innerWidth),
    { message: 'Horizontal overflow' }).toBeLessThanOrEqual(1);
}


/** Synthetic benchmark only: measures scripted actions and completion, not human usability. */
async function measureTask(
  page: Page, task: string, budget: number,
  execute: (action: (run: () => Promise<unknown>) => Promise<void>) => Promise<void>
) {
  const started = performance.now();
  let actions = 0, passed = false;
  const errors = await attachErrorCollectors(page);
  try {
    await execute(async run => { actions++; await run(); });
    expect(actions, task + ' action budget').toBeLessThanOrEqual(budget);
    await assertNoHorizontalOverflow(page);
    expect(errors.pageErrors).toEqual([]);
    expect(errors.serverErrors).toEqual([]);
    passed = true;
  } finally {
    const result = { task, project: test.info().project.name, actions, budget,
      elapsedMs: Math.round(performance.now() - started), passed,
      pageErrors: errors.pageErrors.length, serverErrors: errors.serverErrors.length };
    console.log('ZOOVIO_UX_METRIC ' + JSON.stringify(result));
    await test.info().attach('ux-' + task, {body: JSON.stringify(result), contentType:'application/json'});
  }
}

test.describe('Zoovio PET — Piloto Controlado: Demo Aislada, Onboarding, Ayuda y Feedback', () => {
  test('los avisos de seguridad del acceso no desbordan sus tarjetas en distintos tamaños', async ({ page }) => {
    for (const width of [320, 375, 588, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const cards = page.locator('.auth-gate-pillars li');
      await expect(cards).toHaveCount(2);
      const measurements = await cards.evaluateAll((items) => items.map((item) => {
        const content = item.querySelector('div');
        if (!content) return { missingContent: true };
        const cardRect = item.getBoundingClientRect();
        const contentRect = content.getBoundingClientRect();
        return {
          cardClientWidth: item.clientWidth,
          cardScrollWidth: item.scrollWidth,
          contentClientWidth: content.clientWidth,
          contentScrollWidth: content.scrollWidth,
          contentRight: contentRect.right,
          cardRight: cardRect.right,
        };
      }));
      for (const measurement of measurements) {
        expect('missingContent' in measurement, `Missing copy container at viewport ${width}px`).toBe(false);
        if ('missingContent' in measurement) continue;
        expect(measurement.cardScrollWidth, `Card overflow at ${width}px`)
          .toBeLessThanOrEqual(measurement.cardClientWidth + 1);
        expect(measurement.contentScrollWidth, `Copy overflow at ${width}px`)
          .toBeLessThanOrEqual(measurement.contentClientWidth + 1);
        expect(measurement.contentRight, `Copy outside card at ${width}px`)
          .toBeLessThanOrEqual(measurement.cardRight - 12);
      }
    }
  });

  test('1. AuthLanding abre Centro de Ayuda / FAQ y lanza Demo Propietario aislada sin errores', async ({
    page,
  }) => {
    const { pageErrors, serverErrors } = await attachErrorCollectors(page);
    await page.goto('/');

    // Abrir Centro de Ayuda desde Landing
    await page.locator('#openHelpFromLandingBtn').click();
    await expect(page.locator('#pilotHelpCenterModal')).toBeVisible();
    await page.locator('#helpCenterSearchInput').fill('pasaporte');
    await expect(page.locator('.zhelp-answer-card')).toHaveCount(1);
    await page.locator('#helpTabLegalBtn').click();
    await expect(page.locator('#pilotHelpCenterModal')).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar centro de ayuda' }).click();
    await expect(page.locator('#pilotHelpCenterModal')).toHaveCount(0);

    // Iniciar Demo Propietario
    await page.goto('/?demo=owner');
    await expect(page.locator('#pilotDemoBanner')).toBeVisible();
    await expect(page.locator('#pilotDemoBanner')).toContainText(/Propietario Demo/i);
    await expect(page.locator('#activePetProfileSection')).toContainText(/Luna Demo/i);

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('2. Modo Demo alterna Propietario <-> Veterinaria, ejecuta Recorrido Guiado, Asistente, Feedback, Reset y Salir', async ({
    page,
  }) => {
    const { pageErrors, serverErrors } = await attachErrorCollectors(page);
    await page.goto('/');

    // Entrar directo a Veterinaria Demo desde Landing
    await page.goto('/?demo=vet');
    await expect(page.locator('#pilotDemoBanner')).toContainText(/Veterinaria Independiente Demo/i);
    await expect(page.locator('#vetOverviewTitle')).toBeVisible();

    // Cambiar a Propietario Demo desde el banner
    await page.locator('#demoSwitchOwnerBtn').click();
    await expect(page.locator('#pilotDemoBanner')).toContainText(/Propietario Demo/i);
    await expect(page.locator('#activePetProfileSection')).toContainText(/Luna Demo/i);

    // Recorrido guiado completo
    await page.locator('#demoStartTourBtn').click();
    await expect(page.locator('#pilotGuidedTourModal')).toBeVisible();
    await expect(page.locator('#pilotTourTitle')).toContainText(/1\. Perfil activo/i);
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.locator('#pilotTourTitle')).toContainText(/2\. Expediente/i);
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await page.getByRole('button', { name: 'Siguiente' }).click();
    await expect(page.locator('#pilotTourTitle')).toContainText(/4\. PetBot IA/i);
    await page.getByRole('button', { name: 'Finalizar recorrido' }).click();
    await expect(page.locator('#pilotGuidedTourModal')).toHaveCount(0);

    // Asistente de configuración inicial (verifica bloqueo sin consentimiento y guardado al marcarlo)
    await page.locator('#demoOpenSetupBtn').click();
    await expect(page.locator('#pilotSetupWizardModal')).toBeVisible();
    await page.getByRole('button', { name: 'Guardar configuración' }).click();
    await expect(page.locator('#pilotSetupWizardModal')).toContainText(/consentimiento/i);
    await page.getByRole('checkbox', { name: /consentimiento/i }).click();
    await page.getByRole('button', { name: 'Guardar configuración' }).click();
    await expect(page.locator('#pilotSetupWizardModal')).toHaveCount(0);

    // Centro de ayuda en demo (incluye textos legales de ejemplo)
    await page.locator('#demoOpenHelpBtn').click();
    await expect(page.locator('#pilotHelpCenterModal')).toBeVisible();
    await page.locator('#helpTabLegalBtn').click();
    await expect(page.locator('.pilot-legal-card').first()).toBeVisible();
    await page.getByRole('button', { name: 'Cerrar centro de ayuda' }).click();

    // Feedback en demo (en memoria, sin red real)
    await page.locator('#demoOpenFeedbackBtn').click();
    await expect(page.locator('#pilotFeedbackModal')).toBeVisible();
    await page.locator('#feedbackTitleInput').fill('Prueba UX en módulo Zoovio Health');
    await page
      .locator('#feedbackDescriptionInput')
      .fill('El recorrido guiado y el resumen de expediente funcionan con claridad en la demo.');
    await page.getByRole('button', { name: 'Enviar reporte' }).click();
    await expect(page.locator('#pilotFeedbackModal')).toContainText(/Reporte enviado correctamente/i);
    await expect(page.locator('#pilotFeedbackModal')).toContainText(/Prueba UX en módulo Zoovio Health/i);
    await page.getByRole('button', { name: 'Cerrar canal de retroalimentación' }).click();

    // Reiniciar demo limpia el estado en memoria y salir regresa a AuthLanding
    await page.locator('#demoResetBtn').click();
    await page.locator('#demoExitBtn').click();
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();

    await assertNoHorizontalOverflow(page);
    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });

  test('3. Vista móvil (390x844) en Demo Aislada sin desbordamiento horizontal', async ({ page }) => {
    const { pageErrors, serverErrors } = await attachErrorCollectors(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await assertNoHorizontalOverflow(page);
    await page.goto('/?demo=owner');
    await expect(page.locator('#pilotDemoBanner')).toBeVisible();
    await assertNoHorizontalOverflow(page);

    await page.locator('#demoStartTourBtn').click();
    await expect(page.locator('#pilotGuidedTourModal')).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await page.getByRole('button', { name: 'Cerrar recorrido guiado' }).click();

    expect(pageErrors).toEqual([]);
    expect(serverErrors).toEqual([]);
  });
});

test('Navegación modular permanece en escritorio y se cierra en móvil', async ({page})=>{
  await page.goto('/'); await page.goto('/?demo=owner');
  const drawer=page.locator('#zoovioModuleDrawer'); const toggle=page.locator('#toggleModuleDrawerBtn');
  const desktop=(page.viewportSize()?.width || 0)>=1100;
  if(desktop){await expect(toggle).toBeVisible();await expect(drawer).toBeVisible();await toggle.click();await expect(drawer).toBeVisible();await toggle.click();}
  else {await expect(toggle).toBeVisible();await toggle.click();await expect(drawer).toBeVisible();await page.keyboard.press('Escape');await expect(drawer).toHaveCount(0);}
  await page.locator('#demoSwitchVetBtn').click();await expect(page.locator('#vetOverviewTitle')).toBeVisible();
  if(!desktop) await toggle.click();await expect(drawer).toBeVisible();await assertNoHorizontalOverflow(page);
});

test('Navegación compacta conserva accesos y preferencia en escritorio', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1100, 'Modo compacto exclusivo de escritorio');
  // Start from an explicit expanded baseline; this test separately verifies persistence after reload.
  await page.goto('/?demo=owner');
  await page.evaluate(() => window.localStorage.setItem('zoovio.navigation.compact', 'false'));
  await page.reload();
  const drawer = page.locator('#zoovioModuleDrawer');
  await expect(drawer.getByRole('button', { name: 'Inicio', exact: true })).toHaveAttribute('aria-current', 'page');
  const toggle = page.locator('#toggleModuleDrawerBtn');
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.module-drawer-docked')).toHaveClass(/is-compact/);
  expect(await page.evaluate(() => localStorage.getItem('zoovio.navigation.compact'))).toBe('true');
  await expect(drawer.getByRole('button', { name: 'Inicio', exact: true })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.reload();
  await page.goto('/?demo=owner');
  await expect(page.locator('.module-drawer-docked')).toHaveClass(/is-compact/);
  await toggle.click();
  await expect(page.locator('.module-drawer-docked')).not.toHaveClass(/is-compact/);
  await assertNoHorizontalOverflow(page);
});

test('Zoovio Design System: personalización, búsqueda y calendario aislado', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  await expect(page.getByRole('region',{name:'Ficha sanitaria inteligente'})).toBeVisible();
  await page.getByRole('button',{name:'Personalizar accesos rápidos'}).click();
  const fixedShortcuts = page.getByRole('region',{name:'Accesos rápidos'});
  const wellness = page.getByRole('checkbox',{name:'Peso y bienestar',exact:true});
  await wellness.uncheck();
  await expect(fixedShortcuts.getByRole('button',{name:/Peso y bienestar/})).toBeVisible();
  await page.getByRole('button',{name:'Aplicar',exact:true}).click();
  await expect(fixedShortcuts.getByRole('button',{name:/Peso y bienestar/})).toHaveCount(0);
  await page.getByRole('button',{name:'Personalizar accesos rápidos'}).click();
  await page.getByRole('button',{name:'Restablecer diseño'}).click();
  await expect(fixedShortcuts.getByRole('button',{name:/Peso y bienestar/})).toHaveCount(0);
  await page.getByRole('button',{name:'Aplicar',exact:true}).click();
  await expect(fixedShortcuts.getByRole('button',{name:/Peso y bienestar/})).toBeVisible();
  await page.getByRole('button',{name:'Buscar en Zoovio PET'}).click();
  await page.getByRole('textbox',{name:'Buscar en Zoovio PET'}).fill('Milo Demo');
  await page.getByRole('dialog',{name:'Buscar en Zoovio PET'}).getByRole('button',{name:/^Milo Demo/}).click();
  await expect(page.locator('#demoPetProfileTitle')).toContainText('Milo Demo');
  await page.getByRole('button',{name:'Buscar en Zoovio PET'}).click();
  await page.getByRole('textbox',{name:'Buscar en Zoovio PET'}).fill('Calendario');
  await page.getByRole('dialog',{name:'Buscar en Zoovio PET'}).getByRole('button',{name:/^Calendario y alertas/}).click();
  await expect(page.locator('#zpCalendarTitle')).toBeVisible();
  await page.getByRole('button',{name:'Mes',exact:true}).click();
  await expect(page.locator('.zds-calendar-grid')).toHaveClass(/is-month/);
  await page.getByRole('button',{name:'Periodo siguiente'}).click();
  await assertNoHorizontalOverflow(page);
});

test('Madurez: bienvenida corporativa y calendario accesible en un paso', async ({page})=>{
  await page.goto('/');
  await expect(page.locator('#authGateWelcomeTitle')).toHaveCSS('font-family', /Fredoka/);
  await page.goto('/?demo=owner');
  const today = page.getByRole('region',{name:'Tu día con tu mascota'});
  await expect(today).toBeVisible();
  await measureTask(page, 'owner-calendar', 1, async action => {
    await action(() => today.getByRole('button',{name:'Ver calendario'}).click());
    await expect(page.locator('#zpCalendarTitle')).toBeVisible();
  });
});

test('Excelencia operativa: observación anónima por perfil sin telemetría', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  const study=page.getByRole('region',{name:'Evaluación de usabilidad'});
  await study.getByRole('button',{name:'Evaluar tareas'}).click();
  await study.getByRole('button',{name:'Iniciar medición'}).click();
  await page.getByRole('region',{name:'Tu día con tu mascota'}).getByRole('button',{name:'Ver calendario'}).click();
  await expect(page.locator('#zpCalendarTitle')).toBeVisible();
  await expect(study).toContainText('1 clics o activaciones observadas');
  await study.getByRole('button',{name:'Completada sin ayuda'}).click();
  await expect(study).toContainText('1/1 sin ayuda (100%)');
  await expect(study.getByRole('button',{name:'Exportar CSV anónimo'})).toBeEnabled();
  await page.locator('#demoSwitchVetBtn').click();
  await expect(study.getByLabel('Tarea a evaluar')).toHaveValue('vet_patient');
  await study.getByRole('button',{name:'Iniciar medición'}).click();
  await page.locator('#demoResetBtn').click();
  await expect(study).toContainText('Medición cancelada');
  await expect(study).toContainText('Resultados observados (1)');
  await assertNoHorizontalOverflow(page);
});

test('Excelencia operativa: borrador sintético se recupera sin cruzar pacientes', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=vet');
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const title=page.getByLabel(/Título clínico de la consulta/);
  await title.fill('Borrador de prueba Luna');
  await expect(page.locator('.zv-autosave-indicator')).toContainText('No publicado');
  await expect(page.getByRole('region',{name:'Continuidad de la atención'})).toHaveCount(0);
  await page.locator('#demoSwitchOwnerBtn').click();
  await expect(page.getByRole('region',{name:'Tu día con tu mascota'})).not.toContainText('Borrador de prueba Luna');
  await page.getByRole('group',{name:'Próximo cuidado indicado'}).getByRole('button').click();
  await expect(page.locator('#expedienteSection')).toBeVisible();
  await expect(page.locator('#expedienteSection')).not.toContainText('Borrador de prueba Luna');
  await page.locator('#demoSwitchVetBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  // Resuming the local draft is explicit; it was never visible to the tutor.
  if (await page.getByRole('button',{name:'Modo consulta',exact:true}).isVisible()) {
    await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  }
  await page.getByRole('button',{name:'Continuar consulta'}).click();
  await expect(title).toHaveValue('Borrador de prueba Luna');
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_milo');
  await expect(title).toHaveValue('');
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Continuar consulta'}).click();
  await expect(title).toHaveValue('Borrador de prueba Luna');
  await page.locator('#demoResetBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  await expect(title).toHaveValue('');
  await assertNoHorizontalOverflow(page);
});

test('Bienvenida: título en una línea y controles visibles en resoluciones habituales', async ({page})=>{
  await page.goto('/');
  const heading=page.locator('#authGateWelcomeTitle');
  for(const width of [320,390,768,1024,1366,1600]){
    await page.setViewportSize({width,height:900});
    await expect(heading).toBeVisible();
    await expect(heading).toHaveCSS('font-family',/Fredoka/);
    const geometry=await heading.evaluate(el=>{
      const range=document.createRange();range.selectNodeContents(el);
      const text=range.getBoundingClientRect(),box=el.getBoundingClientRect();
      const subtitle=el.parentElement?.querySelector('.auth-gate-subtitle');
      return {lines:range.getClientRects().length,textWidth:text.width,boxWidth:box.width,left:box.left,subtitleLeft:subtitle?.getBoundingClientRect().left};
    });
    expect(geometry.lines, 'title lines at '+width).toBe(1);
    if (width >= 1366) expect(await heading.evaluate(el => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThan(39);
    expect(geometry.textWidth, 'title fit at '+width).toBeLessThanOrEqual(geometry.boxWidth+1);
    expect(geometry.subtitleLeft, 'subtitle exists').toBeDefined();
    expect(Math.abs(geometry.left - geometry.subtitleLeft!), 'left margin at '+width).toBeLessThanOrEqual(1);
    await assertNoHorizontalOverflow(page);
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('#loginRoleVet').click();
  await expect(page.locator('#loginRoleVet')).toHaveAttribute('aria-checked','true');
  await page.locator('#authThemeToggle').click();
  await expect(page.locator('#authThemeToggle')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#gateSubmitLoginBtn')).toBeVisible();
  await expect(page.locator('#launchOwnerDemoBtn')).toHaveCount(0);
  await assertNoHorizontalOverflow(page);
});

test('ZDS: módulos identificables sin puertas Health/Connect ni Admin en demo', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  const toggle=page.locator('#toggleModuleDrawerBtn');
  if(await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
  const overview=page.getByRole('region',{name:'Tus módulos disponibles'});
  await expect(overview).toBeVisible();
  await expect(overview.getByRole('button',{name:'Zoovio Pet',exact:true})).toHaveAttribute('aria-current','true');
  await expect(overview.getByRole('button',{name:'Zoovio Admin',exact:true})).toHaveCount(0);
  // Health y Connect son capacidad, no otra puerta dentro del rol.
  await expect(overview.getByRole('button',{name:'Zoovio Health',exact:true})).toHaveCount(0);
  await expect(overview.getByRole('button',{name:'Zoovio Connect',exact:true})).toHaveCount(0);
  const drawer=page.locator('#zoovioModuleDrawer');
  const miMascota=drawer.getByRole('button',{name:'Mi mascota',exact:true});
  if(await miMascota.getAttribute('aria-expanded')!=='true') await miMascota.click();
  await drawer.getByRole('button',{name:'Historial de salud',exact:true}).click();
  await expect(page.locator('#expedienteSection')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test('ZDS: clínica llega a historia y mensajes desde su menú, sin puertas Health/Connect',async({page})=>{
  await page.goto('/');
  await page.goto('/?demo=vet');
  const toggle=page.locator('#toggleModuleDrawerBtn');
  if(await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
  const overview=page.getByRole('region',{name:'Tus módulos disponibles'});
  await expect(overview.getByRole('button',{name:'Zoovio Health',exact:true})).toHaveCount(0);
  await expect(overview.getByRole('button',{name:'Zoovio Connect',exact:true})).toHaveCount(0);
  await expect(overview.getByRole('button',{name:'Zoovio Vet',exact:true})).toHaveAttribute('aria-current','true');
  await page.keyboard.press('Escape');
  await page.getByRole('navigation',{name:'Grupos clínicos de Zoovio Vet'})
    .getByRole('button',{name:'Atención',exact:true}).click();
  await page.getByRole('navigation',{name:'Secciones de Atención'})
    .getByRole('button',{name:'Historia',exact:true}).click();
  await expect(page.locator('#vetOverviewTitle')).toBeVisible();
  await page.getByRole('navigation',{name:'Grupos clínicos de Zoovio Vet'})
    .getByRole('button',{name:'Clínica',exact:true}).scrollIntoViewIfNeeded();
  await page.getByRole('navigation',{name:'Grupos clínicos de Zoovio Vet'})
    .getByRole('button',{name:'Clínica',exact:true}).click();
  await page.getByRole('navigation', { name: 'Secciones de Clínica' })
    .getByRole('button', { name: 'Mensajes', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Secciones de Clínica' })
    .getByRole('button', { name: 'Mensajes', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('heading', { name: 'Seguimientos activos post-atención' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chat con propietarios' })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await expect(page.locator('.zds-clinical-context')).toHaveCSS('position','relative');
});

test('Accesibilidad: búsqueda lateral sin tildes y acceso de teclado a resultados', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  const toggle=page.locator('#toggleModuleDrawerBtn');
  if(await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
  const drawer=page.locator('#zoovioModuleDrawer');
  const search=drawer.getByRole('searchbox',{name:'Filtrar secciones en el menú lateral'});
  await search.fill('alimentacion');
  await expect(drawer.getByRole('button',{name:'Alimentación y peso',exact:true})).toBeVisible();
  await search.fill('');
  if((page.viewportSize()?.width ?? 0)<1100) {
    await page.keyboard.press('Escape');
    await expect(toggle).toBeFocused();
  }
  await page.getByRole('button',{name:'Buscar en Zoovio PET'}).click();
  const dialog=page.getByRole('dialog',{name:'Buscar en Zoovio PET'});
  const input=dialog.getByRole('textbox',{name:'Buscar en Zoovio PET'});
  await input.fill('Calendario');
  await input.press('ArrowDown');
  await expect(dialog.locator('.zds-search-result').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#zpCalendarTitle')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});


test('Identidad visual: fondo compartido y un único selector modular en ambos perfiles', async ({page})=>{
  await page.goto('/');
  await expect(page.locator('.auth-gate-shell')).toHaveCSS('background-image', /data:image/);
  for (const role of ['Owner','Vet']) {
    await page.goto('/?demo=' + role.toLowerCase());
    await expect(page.locator('body')).toHaveCSS('background-image', /data:image/);
    await expect(page.getByRole('combobox',{name:'Seleccionar módulo'})).toHaveCount(0);
    const drawer=page.locator('#zoovioModuleDrawer');
    if (!(await drawer.isVisible())) await page.locator('#toggleModuleDrawerBtn').click();
    await expect(drawer.getByRole('region',{name:'Tus módulos disponibles'})).toBeVisible();
    await expect(drawer.getByRole('button',{name:role==='Owner'?'Zoovio Pet':'Zoovio Vet',exact:true})).toBeVisible();
    if ((page.viewportSize()?.width ?? 0) < 1100) await drawer.getByRole('button',{name:'Cerrar menú lateral'}).click();
    await page.locator('#demoExitBtn').click();
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  }
});

test('Workspace 2.0: herramientas secundarias se revelan bajo demanda', async ({page}) => {
  await page.goto('/');
  await page.goto('/?demo=vet');
  const toggle = page.locator('#toggleModuleDrawerBtn');
  if (await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  const drawer = page.locator('#zoovioModuleDrawer');
  const specialized = drawer.getByRole('button', {name:'Servicios', exact:true});
  await expect(specialized).toHaveAttribute('aria-expanded','false');
  await specialized.click();
  await expect(drawer.getByRole('button',{name:'Laboratorio',exact:true})).toBeVisible();
  await specialized.click();
  await expect(drawer.getByRole('button',{name:'Laboratorio',exact:true})).toHaveCount(0);
  if ((page.viewportSize()?.width ?? 0) < 1100) await drawer.getByRole('button',{name:'Cerrar menú lateral'}).click();
  const metrics = page.locator('details.zws-disclosure').filter({hasText:'Indicadores de gestión clínica'});
  await expect(metrics).toHaveJSProperty('open', true);
  await expect(metrics.locator('.zv-vet-kpi-grid')).toBeVisible();
  await metrics.locator('summary').click();
  await expect(metrics).toHaveJSProperty('open', false);
  await expect(metrics.locator('.zv-vet-kpi-grid')).toBeHidden();
  await metrics.locator('summary').click();
  await expect(metrics.locator('.zv-vet-kpi-grid')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test('Workspace consulta: etapas y antecedentes sin perder el borrador', async ({page}) => {
  await page.goto('/');
  await page.goto('/?demo=vet');
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const form = page.locator('.zws-consult-form');
  await form.getByLabel(/Título clínico de la consulta/).fill('Consulta de prueba');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(form.locator('[aria-current="step"]')).toContainText('Evaluación SOAP');
  await expect(form.locator('.zds-interaction-stage')).toBeFocused();
  await form.getByLabel('S · Anamnesis / Subjetivo').fill('Observación sintética');
  const reference = page.locator('.zws-consult-reference');
  await reference.locator('summary').click();
  await expect(reference.locator('.zws-reference-grid')).toBeVisible();
  await expect(form.getByLabel('S · Anamnesis / Subjetivo')).toHaveValue('Observación sintética');
  await reference.locator('summary').click();
  await form.getByRole('button',{name:'Anterior',exact:true}).click();
  await expect(form.getByLabel(/Título clínico de la consulta/)).toHaveValue('Consulta de prueba');
  await expect(form.locator('.zds-interaction-stage')).toBeFocused();
  await form.getByRole('button',{name:'Revisión',exact:false}).click();
  await expect(form.getByRole('navigation',{name:'Editar datos de consulta'})).toBeVisible();
  await form.getByRole('button',{name:'Editar evaluación SOAP'}).click();
  await expect(form.getByLabel('S · Anamnesis / Subjetivo')).toHaveValue('Observación sintética');
  await expect(form.locator('.zds-interaction-stage')).toBeFocused();
  await assertNoHorizontalOverflow(page);
});

test('Workspace: directorio y agenda con filtros progresivos', async ({page}) => {
  await page.goto('/');
  await page.goto('/?demo=vet');
  await page.getByRole('button',{name:'Pacientes',exact:true}).first().click();
  const search = page.locator('#vetPatientsSearchInput');
  await search.fill('Luna');
  await expect(page.locator('.zws-patient-list .zws-results-count')).toContainText('1 de 2');
  await expect(page.locator('.zws-patient-row')).toHaveCount(1);
  await search.fill('');
  await expect(page.locator('.zws-patient-row')).toHaveCount(2);
  await assertNoHorizontalOverflow(page);
  const toggle=page.locator('#toggleModuleDrawerBtn');
  if(await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
  const drawer=page.locator('#zoovioModuleDrawer');
  await drawer.getByRole('searchbox',{name:'Filtrar secciones en el menú lateral'}).fill('Agenda');
  await drawer.getByRole('button',{name:'Agenda',exact:true}).click();
  await expect(page.locator('#zvAgendaTitle')).toBeVisible();
  await expect(page.getByLabel('Fecha referencia')).toBeVisible();
  const filters=page.locator('.zws-agenda-filters');
  await expect(filters).not.toHaveAttribute('open','');
  await filters.locator('summary').click();
  await expect(filters.getByLabel('Especialidad')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});



test('Adaptive Workspace: tareas de la mascota activa y agenda clínica contextual', async ({page}) => {
  await page.goto('/');
  await page.goto('/?demo=owner');
  const today = page.getByRole('region',{name:'Tu día con tu mascota'});
  await expect(today.getByRole('button',{name:/Consultar 1 tratamiento activo/})).toBeVisible();
  await expect(today.getByRole('button',{name:/Ver cita de hoy/})).toBeVisible();
  await measureTask(page, 'owner-switch-pet', 1, async action => {
    await action(() => page.locator('.zp-dashboard .zp-list-row').filter({hasText:'Milo Demo'}).getByRole('button',{name:'Cambiar',exact:true}).click());
    await expect(today).toContainText('Milo Demo');
    await expect(today.getByRole('button',{name:/Consultar 1 tratamiento activo/})).toHaveCount(0);
    await expect(today.getByRole('button',{name:/Ver cita de hoy/})).toHaveCount(0);
  });
  await page.locator('#demoSwitchVetBtn').click();
  const queue = page.getByRole('region',{name:'Agenda de atención'});
  const filters = queue.getByRole('group',{name:'Filtrar agenda de atención'});
  await expect(filters.getByRole('button',{name:/Hoy/})).toHaveAttribute('aria-pressed','true');
  await filters.getByRole('button',{name:/Pendientes/}).click();
  await expect(filters.getByRole('button',{name:/Pendientes/})).toHaveAttribute('aria-pressed','true');
  await expect(queue.getByText('Sin citas en esta vista')).toBeVisible();
  await measureTask(page, 'vet-empty-queue-recovery', 1, async action => {
    await action(() => queue.getByRole('button',{name:/Ver todas las citas/}).click());
    await expect(filters.getByRole('button',{name:/Todas/})).toHaveAttribute('aria-pressed','true');
    await expect(queue.getByRole('button',{name:'Abrir consulta'})).toBeVisible();
  });
});

test('Intelligent Continuity: a finalized synthetic consultation becomes the same control in the owner calendar', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=vet');
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const form=page.locator('.zws-consult-form');
  const title='Continuidad clínica sintética';
  await form.getByLabel(/Título clínico de la consulta/).fill(title);
  const clinicalDate=await form.getByLabel('Fecha clínica').inputValue();
  await form.getByLabel('Estado de la consulta').selectOption('finalizado');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await form.getByLabel('Próximo control sugerido').fill(clinicalDate);
  await form.getByLabel('Peso registrado en consulta (kg, opcional)').fill('14.2');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await form.getByLabel('Confirmo que revisé la información del paciente.').check();
  await form.getByRole('button',{name:'Finalizar y publicar en Zoovio Health'}).click();
  const continuity=page.getByRole('region',{name:'Continuidad de la atención'});
  await expect(continuity).toContainText(title);
  await expect(continuity).toContainText('Control indicado: '+formatClinicalDate(clinicalDate));
  await expect(form.getByLabel(/Título clínico de la consulta/)).toHaveValue('');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(form.getByLabel('Próximo control sugerido')).toHaveValue('');
  await expect(form.getByLabel('Peso registrado en consulta (kg, opcional)')).toHaveValue('');
  await page.locator('#demoSwitchOwnerBtn').click();
  const today=page.getByRole('region',{name:'Tu día con tu mascota'});
  await expect(today.getByRole('button',{name:new RegExp(title)})).toBeVisible();
  await today.getByRole('button',{name:'Ver calendario'}).click();
  await page.getByRole('button',{name:'Mes',exact:true}).click();
  await page.getByLabel('Fecha',{exact:true}).fill(clinicalDate);
  const event=page.getByRole('button',{name:new RegExp('Control indicado: '+title)});
  await expect(event).toHaveCount(1);
  await event.click();
  const detail=page.getByRole('region',{name:'Detalle del evento'});
  await expect(detail).toContainText('no es una cita reservada');
  await detail.getByRole('button',{name:'Ver historia clínica'}).click();
  await expect(page.locator('#expedienteSection')).toBeVisible();
  await assertNoHorizontalOverflow(page);
});

test('Intelligent Continuity: calendar navigates to the pet that owns a selected activity', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  await page.locator('.zp-dashboard .zp-list-row').filter({hasText:'Milo Demo'}).getByRole('button',{name:'Cambiar',exact:true}).click();
  await page.getByRole('region',{name:'Tu día con tu mascota'}).getByRole('button',{name:'Ver calendario'}).click();
  await page.getByRole('button',{name:'Todas las mascotas',exact:true}).click();
  await page.getByRole('button',{name:'Día',exact:true}).click();
  const dose=page.locator('.zds-calendar-event.is-medicamento').first();
  await expect(dose).toBeVisible();
  await dose.click();
  const detail=page.getByRole('region',{name:'Detalle del evento'});
  await expect(detail).toContainText('Luna Demo');
  await detail.getByRole('button',{name:'Ir a la sección'}).click();
  await expect(page.locator('#demoPetProfileTitle')).toContainText('Luna Demo');
  await assertNoHorizontalOverflow(page);
});

test('Anticipatory Experience: preparation follows the selected patient and consultation stage', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  const todayVisit=page.getByRole('region',{name:'Tu día con tu mascota'}).getByRole('button',{name:/Ver cita de hoy/});
  await expect(todayVisit).toBeVisible();
  await page.locator('.zp-dashboard .zp-list-row').filter({hasText:'Milo Demo'}).getByRole('button',{name:'Cambiar',exact:true}).click();
  await expect(todayVisit).toHaveCount(0);
  await page.locator('#demoSwitchVetBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const review=page.getByRole('region',{name:'Antes de la consulta'});
  await expect(review).toContainText('Luna Demo');
  await expect(review).toContainText('No establece urgencia');
  const form=page.locator('.zws-consult-form');
  await expect(form.getByLabel(/Título clínico de la consulta/)).toHaveValue('');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(review).toHaveCount(0);
  await assertNoHorizontalOverflow(page);
});

test('Contextual Intelligence: more visible paw pattern in light and dark in all three spaces', async ({page})=>{
  await page.goto('/');
  const pattern=async(selector:string)=>page.locator(selector).evaluate(el=>getComputedStyle(el).backgroundImage.replace(/%([0-9a-f]{2})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16))).replace(/\\"/g,'"'));
  const theme=async(dark:boolean,button:string)=>{
    const root=page.locator('html');
    if((await root.getAttribute('class')||'').split(/\s+/).includes('dark')!==dark) await page.locator(button).click();
    if(dark) await expect(root).toHaveClass(/\bdark\b/);
    else await expect(root).not.toHaveClass(/\bdark\b/);
  };
  for(const dark of [false,true]){
    await theme(dark,'#authThemeToggle');
    const opacity=dark?'opacity=".16"':'opacity=".115"';
    await expect.poll(()=>pattern('.auth-gate-shell')).toContain(opacity);
    for(const role of ['Owner','Vet']){
      await page.goto('/?demo=' + role.toLowerCase());
      await theme(dark,'#themeToggleBtn');
      await expect.poll(()=>pattern('body')).toContain(opacity);
      await assertNoHorizontalOverflow(page);
      await page.locator('#demoExitBtn').click();
      await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
    }
  }
  await theme(false,'#authThemeToggle');
});

test('Contextual Intelligence: operational scope and clinical references adapt without changing data', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=vet');
  const patient=page.getByLabel('Cambiar paciente');
  await patient.selectOption('demo_pet_luna');
  const panel=page.getByRole('region',{name:'Seguimiento operativo'});
  const active=panel.getByRole('button',{name:/Paciente activo/});
  const all=panel.getByRole('button',{name:/Toda la clínica/});
  await expect(active).toHaveAttribute('aria-pressed','true');
  await all.click();
  await expect(all).toHaveAttribute('aria-pressed','true');
  await patient.selectOption('demo_pet_milo');
  await expect(active).toHaveAttribute('aria-pressed','true');
  await expect(panel.locator('.zaw-care-task').filter({hasText:'Luna Demo'})).toHaveCount(0);
  await patient.selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const references=page.locator('details.zws-consult-reference');
  await references.locator('summary').click();
  const groups=references.locator('.zws-reference-grid > section');
  await expect(groups.first()).toHaveAttribute('aria-label','Consultas y controles');
  const form=page.locator('.zws-consult-form');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(groups.first()).toHaveAttribute('aria-label','Antecedentes y diagnósticos');
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(groups.first()).toHaveAttribute('aria-label','Tratamientos registrados');
  await expect(form.getByLabel('Próximo control sugerido')).toHaveValue('');
  await assertNoHorizontalOverflow(page);
});

test('Intelligent Flow: owner identifies the next clinical care without a new screen or duplicated indication', async ({page})=>{
  await page.goto('/');
  await page.goto('/?demo=owner');
  const summary=page.locator('.zp-dashboard');
  const care=page.getByRole('group',{name:'Próximo cuidado indicado'});
  await expect(care).toBeVisible();
  await expect(care).toContainText('Luna Demo');
  await expect(care).toContainText('No equivale a una cita reservada');
  await expect(page.locator('.zp-dashboard-overview button.pp-btn:not(.alt)')).toHaveCount(0);
  const indication=await care.locator('strong').innerText();
  await expect(care.getByRole('button',{name:new RegExp(indication.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))})).toHaveCount(1);
  await expect(page.getByRole('region',{name:'Accesos rápidos',exact:true}).getByRole('button',{name:'Personalizar accesos rápidos'})).toBeVisible();
  await expect(summary.getByRole('group',{name:'Acciones de salud'}).locator('summary')).toHaveCount(0);
  await page.locator('#themeToggleBtn').click();
  await expect(care).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.locator('#themeToggleBtn').click();
  await measureTask(page,'owner-next-clinical-care',1,async action=>{
    await action(()=>care.getByRole('button').click());
    await expect(page.locator('#expedienteSection')).toBeVisible();
  });
  await page.locator('#demoSwitchVetBtn').click();
  await page.locator('#demoSwitchOwnerBtn').click();
  // The patient switch must never surface Luna's indicated control for Milo.
  const home = page.getByRole('button', { name: 'Volver al inicio', exact: true });
  if (await home.isVisible()) await home.click();
  await page.locator('.zp-dashboard .zp-list-row').filter({hasText:'Milo Demo'}).getByRole('button',{name:'Cambiar',exact:true}).click();
  await expect(page.locator('#demoPetProfileTitle')).toContainText('Milo Demo');
  await expect(care).toHaveCount(0);
  await assertNoHorizontalOverflow(page);
});


test('SQA home: both profiles, long synthetic names, critical notices and direct actions in light and dark', async ({page}, testInfo)=>{
  test.setTimeout(90_000);
  const width = testInfo.project.name.includes('mobile') ? 320 : 1280;
  await page.setViewportSize({width,height:900});
  const longName = 'Luna Demostración Nombre Extraordinariamente Largo de las Montañas';
  // Test-only response fixtures: no production data or demo defaults are changed.
  await page.route('**/src/lib/pilotDemoData.ts*', async route=>{
    const response=await route.fetch();
    const original=await response.text();
    const fixture=original.replaceAll('Luna Demo',longName).replace(/priority:\s*["']electivo_IV["']/g,'priority: "critico_I"');
    expect(fixture).not.toBe(original);
    await route.fulfill({response,body:fixture});
  });
  await page.route('**/src/components/pilot/PilotDemoWorkspace.tsx*', async route=>{
    const response=await route.fetch();
    const original=await response.text();
    const fixture=original.replace(/notifications:\s*\[\s*\]/g,'notifications: [{id:"sqa-fixture",priority:"alta",category:"vacuna",title:"Vacuna vencida · prueba sintética",description:"Aviso prioritario ficticio para validar la presentación",petId:"demo_pet_luna",actionSection:"prevencion",actionLabel:"Revisar vacuna"}]');
    expect(fixture).not.toBe(original);
    await route.fulfill({response,body:fixture});
  });
  const ensureTheme=async(dark:boolean,button:string)=>{
    const root=page.locator('html');
    if((await root.getAttribute('class')||'').split(/\s+/).includes('dark')!==dark) await page.locator(button).click();
    if(dark) await expect(root).toHaveClass(/\bdark\b/); else await expect(root).not.toHaveClass(/\bdark\b/);
  };
  const focusVisible=async(locator:ReturnType<Page['locator']>)=>{
    await locator.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(locator).toBeFocused();
    const ring=await locator.evaluate(el=>({visible:el.matches(':focus-visible'),width:parseFloat(getComputedStyle(el).outlineWidth),style:getComputedStyle(el).outlineStyle}));
    expect(ring.visible).toBe(true);
    expect(ring.width).toBeGreaterThanOrEqual(2);
    expect(ring.style).not.toBe('none');
  };
  await page.goto('/');
  for(const dark of [false,true]){
    await ensureTheme(dark,'#authThemeToggle');
    await page.goto('/?demo=owner');
    await ensureTheme(dark,'#themeToggleBtn');
    await expect(page.locator('#demoPetProfileTitle')).toHaveText(longName);
    const owner=page.locator('.zp-dashboard');
    const alert=owner.locator('button.zaw-task-row').filter({hasText:'Vacuna vencida · prueba sintética'});
    const care=owner.getByRole('group',{name:'Próximo cuidado indicado'});
    await expect(alert).toBeVisible();
    await expect(alert.locator('svg').first()).toBeVisible();
    await expect(alert).toContainText('Alerta prioritaria');
    await expect(care).toBeVisible();
    await expect(care.locator('time')).toContainText(/\d{1,2} [a-záéíóúñ]{3,4}\.? \d{4}/i);
    await assertNoHorizontalOverflow(page);
    await focusVisible(care.getByRole('button'));
    await care.getByRole('button').click();
    await expect(page.locator('#expedienteSection')).toBeVisible();
    await page.locator('#demoSwitchVetBtn').click();
    await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
    const ctx=page.getByRole('region',{name:'Contexto del paciente'});
    await expect(ctx.locator('.zaw-patient-identity strong')).toHaveText(longName);
    const allergy=ctx.locator('.zds-allergy-notice');
    await expect(allergy).toContainText('Alergias registradas');
    await expect(allergy.locator('svg')).toBeVisible();
    const status=page.getByRole('status',{name:'Estado de la consulta del paciente'});
    await expect(status).toContainText('Consulta publicada');
    const triage=page.locator('.zv-vet-triage-row.is-critical');
    await expect(triage).toBeVisible();
    await expect(triage).toContainText('Crítico');
    await assertNoHorizontalOverflow(page);
    const primary=page.locator('.zpw-clinic-overview').getByRole('button',{name:'Nueva consulta',exact:true});
    await focusVisible(primary);
    await primary.click();
    await expect(page.locator('.zws-consult-form')).toBeVisible();
    await page.getByLabel(/Título clínico de la consulta/).fill('Borrador sintético SQA');
    await expect(page.locator('.zv-autosave-indicator')).toContainText('No publicado');
    await page.locator('#demoSwitchOwnerBtn').click();
    await page.locator('#demoSwitchVetBtn').click();
    // Role switching preserves the last veterinary section. Return to the existing dashboard
    // before asserting its draft status; do not alter navigation in the product.
    await page.getByRole('navigation',{name:'Grupos clínicos de Zoovio Vet'}).getByRole('button',{name:'Hoy',exact:true}).click();
    await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
    await expect(status).toContainText('Borrador local · No publicado');
    const resume=page.locator('.zpw-clinic-overview').getByRole('button',{name:'Continuar consulta',exact:true});
    await expect(resume).toBeVisible();
    await assertNoHorizontalOverflow(page);
    await resume.click();
    const draftResume=page.getByRole('region',{name:'Borrador de consulta disponible'}).getByRole('button',{name:'Continuar consulta',exact:true});
    if (await draftResume.isVisible()) await draftResume.click();
    await expect(page.locator('.zws-consult-form')).toBeVisible();
    await expect(page.getByLabel(/Título clínico de la consulta/)).toHaveValue('Borrador sintético SQA');
    await page.locator('#demoResetBtn').click();
    await page.locator('#demoExitBtn').click();
  }
});

test('service catalogue: confirm edits, pause, reactivate and remove without duplicate', async ({page}) => {
  await page.goto('/');
  await page.goto('/?demo=vet');
  await page.getByRole('navigation',{name:'Grupos clínicos de Zoovio Vet'}).getByRole('button',{name:'Clínica',exact:true}).click();
  await page.getByRole('navigation',{name:'Secciones de Clínica'}).getByRole('button',{name:'Equipo y sedes',exact:true}).click();
  const catalog=page.locator('section[aria-labelledby="zvCatalogTitle"]');
  await expect(catalog).toBeVisible();
  const zone = page.getByRole('combobox',{name:'Zona horaria',exact:true});
  await expect(zone).toBeVisible();
  await expect(zone).toHaveValue('America/Bogota');
  const country = page.getByRole('combobox',{name:'País',exact:true});
  const city = page.getByRole('combobox',{name:'Ciudad',exact:true});
  await expect(country).toHaveValue('CO');
  await expect(city).toHaveValue('Bogotá');
  await expect(zone.locator('option:checked')).toHaveText('(UTC-05:00) Bogotá, Lima, Quito, Rio Branco');
  await expect(city.locator('option[value="Medellín"]')).toHaveCount(1);
  await expect(zone.locator('option[value="Europe/Madrid"]')).toHaveCount(0);
  expect(await country.locator('option').count()).toBeGreaterThan(230);
  await country.selectOption('PE');
  await expect(city).toHaveValue('Lima');
  await expect(zone).toHaveValue('America/Lima');
  await expect(zone.locator('option:checked')).toHaveText('(UTC-05:00) Lima');
  await country.selectOption('ES');
  await expect(city).toHaveValue('Madrid');
  await expect(city.locator('option[value="Medellín"]')).toHaveCount(0);
  await expect(zone).toHaveValue('Europe/Madrid');
  await expect(zone.locator('option[value="Europe/Madrid"]')).toHaveText(/\(UTC\+0[12]:00\) Madrid/);
  await expect(zone.locator('option[value="Atlantic/Canary"]')).toHaveText(/\(UTC\+0[01]:00\) Islas Canarias/);
  await zone.selectOption('Atlantic/Canary');
  await expect(zone).toHaveValue('Atlantic/Canary');
  await expect(page.locator('.zoovio-footer-copy')).toHaveText('© 2026 Zoovio Pet Colombia. Todos los derechos reservados.');
  await expect(page.getByRole('combobox',{name:'Rol institucional asignado',exact:true}).locator('option[value="auxiliar_administrativo"]')).toHaveText('Auxiliar administrativo');
  await catalog.getByRole('button',{name:'Editar Consulta médica general',exact:true}).click();
  await expect(catalog.locator('#zvServiceName')).toHaveValue('Consulta médica general');
  await catalog.locator('#zvServiceName').fill('Consulta médica actualizada');
  page.once('dialog',d=>d.dismiss());
  await catalog.getByRole('button',{name:'Guardar cambios'}).click();
  await expect(catalog.getByRole('button',{name:'Editar Consulta médica general',exact:true})).toBeVisible();
  page.once('dialog',d=>d.accept());
  await catalog.getByRole('button',{name:'Guardar cambios'}).click();
  await expect(catalog.getByRole('button',{name:'Editar Consulta médica actualizada',exact:true})).toHaveCount(1);
  await expect(catalog.getByRole('button',{name:'Editar Consulta médica general',exact:true})).toHaveCount(0);
  page.once('dialog',d=>d.dismiss());
  await catalog.getByRole('button',{name:'Pausar Consulta médica actualizada',exact:true}).click();
  await expect(catalog.getByRole('button',{name:'Pausar Consulta médica actualizada',exact:true})).toBeVisible();
  page.once('dialog',d=>d.accept());
  await catalog.getByRole('button',{name:'Pausar Consulta médica actualizada',exact:true}).click();
  await expect(catalog.getByRole('button',{name:'Activar Consulta médica actualizada',exact:true})).toBeVisible();
  page.once('dialog',d=>d.accept());
  await catalog.getByRole('button',{name:'Activar Consulta médica actualizada',exact:true}).click();
  await expect(catalog.getByRole('button',{name:'Pausar Consulta médica actualizada',exact:true})).toBeVisible();
  page.once('dialog',d=>d.dismiss());
  await catalog.getByRole('button',{name:'Eliminar Consulta médica actualizada',exact:true}).click();
  await expect(catalog.getByRole('button',{name:'Editar Consulta médica actualizada',exact:true})).toBeVisible();
  page.once('dialog',d=>d.accept());
  await catalog.getByRole('button',{name:'Eliminar Consulta médica actualizada',exact:true}).click();
  await expect(catalog.getByRole('button',{name:'Editar Consulta médica actualizada',exact:true})).toHaveCount(0);
  await expect(catalog.getByRole('button',{name:'Editar Refuerzo de vacunación',exact:true})).toBeVisible();
  await assertNoHorizontalOverflow(page);
});



test('profile placeholders retain the initial and subtle institutional paw', async ({page}) => {
  await page.goto('/');
  await page.goto('/?demo=owner');
  const initials = page.locator('.zoovio-avatar-initial:visible');
  await expect(initials.first()).toBeVisible();
  const luna = initials.filter({has:page.locator('.zoovio-avatar-initial-letter').getByText('L',{exact:true})}).first();
  await expect(luna).toBeVisible();
  await expect(luna.locator('.zoovio-avatar-initial-paw')).toBeVisible();
  const opacity = await luna.locator('.zoovio-avatar-initial-paw').evaluate(el => Number(getComputedStyle(el).opacity));
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(0.5);
  await assertNoHorizontalOverflow(page);
});

test('institutional footer is localized on landing and both demo profiles', async ({ page }) => {
  await page.goto('/');
  const footer = page.locator('.zoovio-footer-copy');
  const copy = '© 2026 Zoovio Pet Colombia. Todos los derechos reservados.';
  await expect(footer).toHaveText(copy);
  if ((page.viewportSize()?.width || 1280) < 500) {
    await page.setViewportSize({ width: 320, height: 740 });
  }
  await assertNoHorizontalOverflow(page);
  for (const role of ['Owner', 'Vet']) {
    await page.goto('/?demo=' + role.toLowerCase());
    await expect(footer).toHaveText(copy);
    await assertNoHorizontalOverflow(page);
    await page.locator('#themeToggleBtn').click();
    await expect(footer).toHaveText(copy);
    await assertNoHorizontalOverflow(page);
    await page.locator('#themeToggleBtn').click();
    await page.locator('#demoExitBtn').click();
    await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  }
});

test('mensajes de tutores: el propietario escribe y la clínica responde desde su bandeja', async ({ page }) => {
  const errors = await attachErrorCollectors(page);
  await page.goto('/');
  await page.goto('/?demo=owner');
  const launcher = page.getByRole('button', { name: 'Abrir chat directo con veterinaria' });
  await launcher.click();
  const ownerChat = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  await ownerChat.getByRole('complementary', { name: 'Conversaciones' })
    .getByRole('button', { name: /Alba Demo/ }).click();
  const ownerMessage = 'Consulta ficticia: ¿puedo ajustar el horario de la cita?';
  const reply = 'Respuesta ficticia: sí, confirmemos un nuevo horario.';
  await ownerChat.getByRole('textbox', { name: 'Escribir mensaje directo' }).fill(ownerMessage);
  await ownerChat.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(ownerChat.getByRole('log')).toContainText(ownerMessage);
  await ownerChat.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();

  await page.locator('#demoSwitchVetBtn').click();
  const entry = page.getByRole('button', { name: 'Mensajes (1 sin leer)', exact: true });
  await expect(entry).toBeVisible();
  await entry.click();
  const inbox = page.getByRole('region', { name: 'Chat con propietarios' });
  const list = inbox.getByRole('complementary', { name: 'Conversaciones' });
  const tutor = list.getByRole('button', { name: /Ana Tutor Demo.*Luna Demo/ });
  await expect(tutor).toContainText(ownerMessage);
  await expect(inbox.getByRole('textbox', { name: 'Escribir mensaje directo' })).toHaveCount(0);
  await expect(inbox.getByRole('button', { name: 'Nueva conversación' })).toHaveCount(0);
  const search = list.getByRole('searchbox', { name: 'Buscar por tutor, mascota o mensaje' });
  await search.fill('Otro tutor');
  await expect(tutor).toHaveCount(0);
  await search.fill('Ana Tutor');
  await list.getByRole('button', { name: /Sin leer 1/ }).click();
  await tutor.click();

  const log = inbox.getByRole('log');
  await expect(log).toContainText(ownerMessage);
  await expect(inbox.locator('.direct-chat-conv-header')).toContainText('Ana Tutor Demo');
  await expect(page.getByRole('button', { name: 'Mensajes', exact: true })).toBeVisible();
  const composer = inbox.getByRole('textbox', { name: 'Escribir mensaje directo' });
  await composer.fill(reply);
  await inbox.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(log).toContainText(reply);
  const backToInbox = inbox.getByRole('button', { name: 'Volver a conversaciones' });
  if (await backToInbox.isVisible()) await backToInbox.click();
  await expect(tutor).toHaveCount(0);
  await expect(list.getByRole('button', { name: /Sin leer 0/ })).toBeVisible();
  await list.getByRole('button', { name: /Todos 1/ }).click();
  await expect(tutor).toContainText('Tú: ' + reply);
  await assertNoHorizontalOverflow(page);

  await page.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' }).getByRole('button', { name: 'Clínica', exact: true }).click();
  await page.getByRole('navigation', { name: 'Secciones de Clínica' }).getByRole('button', { name: 'Mensajes', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Fichas pre-consulta y paquetes compartidos' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Seguimientos activos post-atención' })).toBeVisible();
  await expect(inbox).toBeVisible();
  const shortcuts = page.getByRole('navigation', { name: 'Atajos de seguimiento y chat' });
  await shortcuts.getByRole('button', { name: 'Ir al chat con propietarios' }).click();
  await expect(page.locator('#vetCoordinationChat')).toBeFocused();
  await shortcuts.getByRole('button', { name: 'Ir a seguimientos y fichas' }).click();
  await expect(page.locator('#vetCoordinationFollowups')).toBeFocused();

  await page.locator('#demoSwitchOwnerBtn').click();
  await launcher.click();
  if (await ownerChat.getByRole('complementary', { name: 'Conversaciones' }).isVisible()) {
    await ownerChat.getByRole('complementary', { name: 'Conversaciones' })
      .getByRole('button', { name: /Alba Demo/ }).click();
  }
  await expect(ownerChat.getByRole('log')).toContainText(reply);
  expect(errors.pageErrors).toEqual([]);
  expect(errors.serverErrors).toEqual([]);
});
