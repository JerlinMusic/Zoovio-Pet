import { expect, test } from '@playwright/test';

test('Refinement: direct navigation and grouped settings preserve the tutor preferences', async ({page}) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const pet = page.locator('#activePetProfileSection');
  await expect(pet.getByRole('button',{name:'Luna Demo',exact:true})).toHaveAttribute('aria-pressed','true');
  const openMenu = page.getByRole('button', { name: 'Abrir menú de módulos', exact: true });
  if (await openMenu.isVisible()) await openMenu.click();
  const drawer = page.locator('#zoovioModuleDrawer');
  const docs = drawer.getByRole('button', { name: 'Documentación', exact: true });
  if (await docs.getAttribute('aria-expanded') === 'false') await docs.click();
  await drawer.getByRole('button', { name: 'Bóveda, seguros y privacidad', exact: true }).click();
  const shortcuts = page.getByRole('navigation',{name:'Accesos a documentos y privacidad'});
  await shortcuts.getByRole('button',{name:'Ir a privacidad'}).click();
  const heading = page.locator('#zpPrivacyCenterTitle');
  await expect(heading).toBeFocused();
  const visual = page.getByRole('region',{name:'Preferencias de visualización'});
  const consent = page.getByRole('region',{name:'Privacidad y consentimientos'});
  const portability = page.getByRole('region',{name:'Portabilidad de datos'});
  await expect(visual).toBeVisible();
  await expect(consent).toBeVisible();
  await expect(portability.getByRole('button',{name:'Exportar portabilidad JSON'})).toBeVisible();
  const units = visual.getByLabel('Sistema de unidades para peso y visualización');
  await units.selectOption('imperial');
  await expect(page.locator('.zrf-privacy-status')).toHaveText('Preferencia actualizada.');
  await expect(units).toHaveValue('imperial');
  const analytics = consent.getByRole('checkbox',{name:/Autorizar métricas anónimas/});
  const initial = await analytics.isChecked();
  await analytics.setChecked(!initial);
  await expect(page.locator('.zrf-privacy-status')).toHaveText('Preferencia actualizada.');
  if(initial) await expect(analytics).not.toBeChecked(); else await expect(analytics).toBeChecked();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth+1)).toBe(true);
});

test('Refinement: pilot badge contrast and touch targets hold in both themes and roles',async ({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const badge=page.locator('#pilotDemoBanner .pilot-demo-badge');
  const contrast=()=>badge.evaluate(el=>{
    const style=getComputedStyle(el);
    const luminance=(color:string)=>{
      const values=color.match(/[\d.]+/g)?.slice(0,3).map(Number)??[];
      return values.map(v=>{const n=v/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;}).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
    };
    const a=luminance(style.color),b=luminance(style.backgroundColor);
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  });
  await expect(badge).toBeVisible();
  expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  const actions=page.locator('#pilotDemoBanner .pilot-demo-banner-actions button');
  expect(await actions.evaluateAll(els=>els.every(el=>el.getBoundingClientRect().height>=44))).toBe(true);
  await page.locator('#themeToggleBtn').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  await page.locator('#demoSwitchVetBtn').click();
  await expect(page.locator('#pilotDemoBanner')).toContainText('Veterinaria Independiente Demo');
  expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= window.innerWidth+1)).toBe(true);
  await page.locator('#themeToggleBtn').click();
  await page.locator('#demoExitBtn').click();
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
});


test('Premium Workspace: primary care actions stay visible in both themes', async ({page}) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const actions = page.getByRole('group',{name:'Acciones de salud'});
  await expect(page.locator('#zpDashboardTitle')).toBeVisible();
  await expect(actions.getByRole('button',{name:'Preparar consulta'})).toBeVisible();
  await expect(actions.getByRole('button')).toHaveCount(1);
  await expect(actions.getByRole('button',{name:'Nueva mascota'})).toHaveCount(0);
  await expect(actions.locator('summary')).toHaveCount(0);
  const customize=page.getByRole('region',{name:'Accesos rápidos',exact:true}).getByRole('button',{name:'Personalizar accesos rápidos'});
  await customize.click();
  await expect(customize).toHaveAttribute('aria-expanded','true');
  await expect(page.locator('.zds-customize')).toBeVisible();
  await customize.click();
  await expect(customize).toHaveAttribute('aria-expanded','false');
  const validate=async()=>{
    expect(await actions.getByRole('button').evaluateAll(els=>els.every(e=>e.getBoundingClientRect().height>=44))).toBe(true);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  };
  await validate();
  await page.locator('#themeToggleBtn').click();
  await expect(page.locator('html')).toHaveClass(/dark/);
  await validate();
  await expect(customize).toBeVisible();
  await expect(actions.getByRole('button')).toHaveCount(1);
  await expect(actions.getByRole('button',{name:'Preparar consulta'})).toBeVisible();
  await page.locator('#themeToggleBtn').click();
});

test('Premium Workspace: professional dashboard and consultation maintain patient context', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  const overview=page.locator('.zpw-clinic-overview');
  await expect(overview.getByRole('button',{name:/Nueva consulta|Continuar consulta/})).toBeVisible();
  await expect(overview.getByLabel('Resumen operativo')).toBeVisible();
  expect(await overview.locator('.premium-clinic-shortcuts button').evaluateAll(els=>els.length===3 && els.every(e=>e.getBoundingClientRect().height>=44))).toBe(true);
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const section=page.locator('.zws-consult-workspace');
  await expect(section.locator('.zpw-eyebrow')).toContainText('Luna');
  const form=section.locator('.zws-consult-form');
  await expect(form.locator('.zpw-stage-count')).toHaveText('Etapa 1 de 4');
  const title=form.getByLabel(/Título clínico de la consulta/);
  await title.fill('Consulta visual de prueba');
  expect(await title.evaluate(e=>e.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  await form.getByRole('button',{name:'Continuar',exact:true}).click();
  await expect(form.locator('.zpw-stage-count')).toHaveText('Etapa 2 de 4');
  await expect(form.locator('[aria-current=step]')).toContainText('Evaluación SOAP');
  await form.getByRole('button',{name:'Anterior',exact:true}).click();
  await expect(title).toHaveValue('Consulta visual de prueba');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});


test('Adaptive Workspace: the owner summary follows the selected pet without hiding other appointments', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const luna=page.getByRole('group',{name:'Indicadores de Luna Demo y avisos de cuenta'});
  const lunaCount=luna.getByRole('button',{name:/Citas de hoy/});
  await expect(lunaCount).toContainText('1 cita(s)');
  await page.locator('#activePetProfileSection').getByRole('button',{name:'Milo Demo',exact:true}).click();
  const milo=page.getByRole('group',{name:'Indicadores de Milo Demo y avisos de cuenta'});
  const miloCount=milo.getByRole('button',{name:/Citas de hoy/});
  await expect(miloCount).toContainText('Ninguna');
  await expect(page.getByRole('region',{name:'Tu día con tu mascota'})).toContainText('Próximos · Milo Demo');
  await expect(page.getByRole('region',{name:'Tu día con tu mascota'}).getByRole('button',{name:/Ver cita de hoy/})).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
});

test('Adaptive Workspace: shortcut hover is subtle and respects reduced motion', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const nav=page.getByRole('region', { name: 'Accesos rápidos', exact: true }).getByRole('button',{name:/^Expediente e historial/});
  await expect(nav).toBeVisible();
  await page.emulateMedia({reducedMotion:'no-preference'});
  // Verify interpolation itself, not only the final hovered position.
  const arrow=nav.locator('.zp-quick-tile-arrow');
  await expect.poll(()=>arrow.evaluate(el=>getComputedStyle(el).transitionProperty.split(',').map(p=>p.trim()).includes('transform'))).toBe(true);
  const desktopHover=await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches);
  if(desktopHover){
    await nav.hover();
    await expect.poll(()=>arrow.evaluate(el=>getComputedStyle(el).transform)).toBe('matrix(1, 0, 0, 1, 2, 0)');
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(()=>arrow.evaluate(el=>getComputedStyle(el).transform)).toBe('none');
  await expect(nav).toHaveCSS('transition-duration','0s');
  await nav.click();
  await expect(page.locator('#activePetProfileSection')).toContainText('Luna Demo');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});


test('Experience Precision: active pet has a status, not a redundant action; alerts and the QR passport remain reachable', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const pets=page.getByRole('region',{name:'Mis mascotas (2)'});
  const luna=pets.locator('.zp-list-row').filter({hasText:'Luna Demo'});
  const milo=pets.locator('.zp-list-row').filter({hasText:'Milo Demo'});
  await expect(luna).toContainText('Activa');
  await expect(luna.getByRole('button')).toHaveCount(0);
  await expect(milo.getByRole('button',{name:'Cambiar',exact:true})).toBeVisible();
  await expect(pets.locator('.zp-inline-note')).toHaveCount(0);
  const feed=page.getByRole('region',{name:'Alertas y seguimiento'});
  await expect(feed.getByText('No hay avisos pendientes en los registros disponibles.')).toBeVisible();
  await expect(feed.getByRole('button')).toHaveCount(1);
  await milo.getByRole('button',{name:'Cambiar',exact:true}).click();
  await expect(milo).toContainText('Activa');
  await expect(milo.getByRole('button')).toHaveCount(0);
  await expect(luna.getByRole('button',{name:'Cambiar',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Identificación QR',exact:true})).toBeVisible();
  for(let i=0;i<2;i++){
    expect(await luna.getByRole('button').evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.locator('#themeToggleBtn').click();
  }
  await feed.getByRole('button',{name:'Ver todos los avisos'}).click();
  await expect(page.locator('#zpCalendarTitle')).toBeVisible();
});

test('Experience Precision: empty clinical queue offers a single contextual recovery action',async ({page})=>{
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  const queue=page.getByRole('region',{name:'Agenda de atención'});
  await queue.getByRole('button',{name:/Pendientes/}).click();
  const empty=queue.locator('.zv-empty-state');
  await expect(empty).toBeVisible();
  await expect(empty.getByRole('button')).toHaveCount(1);
  await expect(empty.getByRole('button',{name:/Ver todas las citas/})).toBeVisible();
  await empty.getByRole('button',{name:/Ver todas las citas/}).click();
  await expect(queue.getByRole('button',{name:'Abrir consulta'})).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});


test('Pilot Readiness: the existing observer measures next care in one activation', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const study=page.getByRole('region',{name:'Evaluación de usabilidad del piloto'});
  await study.getByRole('button',{name:'Evaluar tareas'}).click();
  await study.getByLabel('Tarea a evaluar').selectOption('owner_next_care');
  const care=page.getByRole('group',{name:'Próximo cuidado indicado'});
  const action=care.getByRole('button');
  await expect(care).toContainText('No equivale a una cita reservada');
  const contrast=()=>action.evaluate(el=>{
    const css=getComputedStyle(el);
    const luminance=(v:string)=>(v.match(/[\d.]+/g)||[]).slice(0,3).map(Number).map(n=>{const c=n/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;}).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
    const fg=luminance(css.color),bg=luminance(css.backgroundColor);
    return (Math.max(fg,bg)+.05)/(Math.min(fg,bg)+.05);
  });
  expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  expect(await action.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
  // Theme switch is outside the measured task; check contrast before measuring the single activation.
  await page.locator('#themeToggleBtn').click();
  expect(await contrast()).toBeGreaterThanOrEqual(4.5);
  await page.locator('#themeToggleBtn').click();
  await study.getByRole('button',{name:'Iniciar medición'}).click();
  await action.click();
  await expect(page.locator('#expedienteSection')).toBeVisible();
  const indication=page.getByRole('listitem',{name:'Indicación clínica seleccionada'});
  await expect(indication).toBeVisible();
  await expect(indication).toContainText('Evaluación dermatológica de seguimiento');
  await expect(indication).toContainText('Control indicado:');
  await expect(indication).toContainText('No es una cita reservada.');
  await expect(indication).toBeFocused();
  await expect(study).toContainText('1 clics o activaciones observadas');
  await study.getByRole('button',{name:'Completada sin ayuda'}).click();
  await expect(study).toContainText('Encontrar el próximo cuidado');
  await page.locator('#demoSwitchVetBtn').click();
  await study.getByLabel('Tarea a evaluar').selectOption('vet_consultation');
  await expect(study).toContainText('finalízala en la demo aislada');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});

test('Pilot Readiness: one primary action per consultation stage and publication remains explicit',async ({page})=>{
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const form=page.locator('.zws-consult-form');
  const actions=form.getByRole('group',{name:'Acciones de la etapa'});
  await form.getByLabel(/Título clínico de la consulta/).fill('Consulta ficticia de preparación');
  for(let stage=0;stage<3;stage++){
    await expect(actions.locator('button.pp-btn:not(.alt)')).toHaveCount(1);
    await expect(actions.getByRole('button',{name:'Continuar',exact:true})).toBeEnabled();
    await expect(actions.getByRole('button',{name:'Guardar borrador local'})).toBeVisible();
    await expect(actions.locator('button[type=submit]')).toHaveCount(0);
    await actions.getByRole('button',{name:'Continuar',exact:true}).click();
  }
  await expect(actions.locator('button.pp-btn:not(.alt)')).toHaveCount(1);
  await expect(actions.getByRole('button',{name:'Guardar avance local'})).toBeEnabled();
  await expect(actions.getByRole('button',{name:'Guardar borrador local'})).toHaveCount(0);
  await expect(form.locator('.zpr-draft-note')).toContainText('No publicado');
  await expect(form.getByLabel('Confirmo que revisé la información del paciente.')).toHaveCount(0);
  await form.getByRole('button',{name:'Editar datos básicos'}).click();
  await form.getByLabel('Estado de la consulta').selectOption('finalizado');
  await expect(actions.getByRole('button',{name:'Finalizar y publicar en Zoovio Health'})).toHaveCount(0);
  for(let stage=0;stage<3;stage++) await actions.getByRole('button',{name:'Continuar',exact:true}).click();
  const publish=actions.getByRole('button',{name:'Finalizar y publicar en Zoovio Health'});
  await expect(publish).toBeDisabled();
  await form.getByLabel('Confirmo que revisé la información del paciente.').check();
  await expect(publish).toBeEnabled();
  await expect(actions.locator('button.pp-btn:not(.alt)')).toHaveCount(1);
  for(let i=0;i<2;i++){
    expect(await publish.evaluate(el=>el.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    await page.locator('#themeToggleBtn').click();
  }
});

test('Pilot Validation: direct follow-up does not persist across patient or route changes', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const profile=page.locator('#activePetProfileSection');
  await page.getByRole('group',{name:'Próximo cuidado indicado'}).getByRole('button').click();
  const selected=page.getByRole('listitem',{name:'Indicación clínica seleccionada'});
  await expect(selected).toBeVisible();
  await profile.getByRole('button',{name:'Milo Demo',exact:true}).click();
  await expect(selected).toHaveCount(0);
  await expect(page.locator('#expedienteSection')).not.toContainText('Evaluación dermatológica de seguimiento');
  await profile.getByRole('button',{name:'Luna Demo',exact:true}).click();
  await expect(selected).toHaveCount(0);
  await page.getByRole('button', { name: 'Volver al inicio', exact: true }).click();
  await page.getByRole('region', { name: 'Accesos rápidos', exact: true }).getByRole('button',{name:/^Expediente e historial/}).click();
  await expect(selected).toHaveCount(0);
  await expect(page.locator('#expedienteSection')).toContainText('Resumen sanitario consolidado');
});


test.describe('Clinical Harmony: continuity in the local clinical day', () => {
  test.use({timezoneId:'America/Bogota'});
  test('clinical date and prior control remain visible without filling the new plan', async ({page}) => {
    await page.clock.setFixedTime(new Date('2026-12-04T01:00:00Z'));
    await page.goto('/');
    await page.locator('#launchVetDemoBtn').click();
    await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
    await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
    const form=page.locator('.zws-consult-form');
    await expect(form.getByLabel('Fecha clínica')).toHaveValue('2026-12-03');
    await form.getByLabel(/Título clínico de la consulta/).fill('Consulta ficticia de continuidad');
    await form.getByRole('button',{name:'Continuar',exact:true}).click();
    await form.getByRole('button',{name:'Continuar',exact:true}).click();
    await expect(form.getByLabel('Próximo control sugerido')).toHaveValue('');
    const reference=page.locator('details.zws-consult-reference');
    await reference.locator('summary').click();
    const previous=reference.getByRole('region',{name:'Consultas y controles'}).locator('.zws-reference-row').filter({hasText:'Evaluación dermatológica de seguimiento'});
    await expect(previous).toContainText('Control indicado: 20 dic. 2027');
    await expect(previous).toContainText('No es una cita reservada.');
    await expect(form.getByLabel('Próximo control sugerido')).toHaveValue('');
    await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  });
});


test('Premium Refinement: critical triage is identified by text and icon in both themes', async ({page}) => {
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  await page.getByRole('button', {name: /Registrar ingreso a triaje|Gestionar triaje/}).click();
  await page.getByLabel('Paciente activo en atención').selectOption('demo_pet_luna');
  await page.getByLabel('Nivel de prioridad clínica').selectOption('critico_I');
  await page.getByLabel('Motivo de ingreso / signos iniciales').fill('Prueba sintética de alerta crítica');
  await page.getByRole('button', {name:'Registrar en cola de triaje'}).click();
  const critical = page.locator('.zv-vet-triage-row.is-critical').filter({hasText:'Prueba sintética de alerta crítica'});
  await expect(critical).toBeVisible();
  await expect(critical).toContainText('Crítico / Emergencia inmediata');
  await expect(critical.locator('.zpr-triage-icon')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.locator('#themeToggleBtn').click();
  await expect(critical.locator('.zpr-triage-icon')).toBeVisible();
  await expect(critical).toContainText('Crítico / Emergencia inmediata');
  await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
});
