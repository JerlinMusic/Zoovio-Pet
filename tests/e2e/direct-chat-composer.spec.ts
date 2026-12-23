import { expect, test } from '@playwright/test';

test('el chat flotante mantiene fijo el campo y todos los controles al desplazar el historial', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{ width: 320, height: 500 }, { width: 1330, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/tests/fixtures/direct-chat-composer.html');
    await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
    const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
    const log = dialog.getByRole('log');
    const composer = dialog.locator('.direct-chat-composer');
    const controls = [
      composer.getByRole('textbox', { name: 'Escribir mensaje directo' }),
      ...['Adjuntar PDF o foto', 'Grabar nota de voz', 'Tomar foto', 'Enviar'].map(name => composer.getByRole('button', { name, exact: true })),
    ];
    await expect(log.getByText('Mensaje sintético 38', { exact: true })).toBeVisible();
    const frame = await dialog.boundingBox();
    const beforeScroll = await Promise.all(controls.map(control => control.boundingBox()));
    for (const box of beforeScroll) {
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(frame!.y);
      expect(box!.y + box!.height).toBeLessThanOrEqual(frame!.y + frame!.height + 1);
    }
    const surface = dialog.locator('.owner-floating-chat-body');
    await expect(surface).toHaveCSS('overflow-y', 'clip');
    const before = await log.evaluate(el => { el.scrollTop = el.scrollHeight; return el.scrollTop; });
    expect(before).toBeGreaterThan(100);
    await log.evaluate(el => { el.scrollTop = 0; });
    await expect.poll(() => log.evaluate(el => el.scrollTop)).toBe(0);
    const afterScroll = await Promise.all(controls.map(control => control.boundingBox()));
    expect(afterScroll).toEqual(beforeScroll);
  }
});

test('el chat en línea del tutor y la clínica conservan el compositor fuera del historial', async ({ page }) => {
  for (const view of ['owner', 'vet']) {
    await page.goto('/tests/fixtures/direct-chat-composer.html?view=' + view);
    const log = page.getByRole('log');
    const composer = page.locator('.direct-chat-composer');
    await expect(composer.getByRole('textbox', { name: 'Escribir mensaje directo' })).toBeVisible();
    const original = await composer.boundingBox();
    await log.evaluate(el => { el.scrollTop = el.scrollHeight; });
    expect(await log.evaluate(el => el.scrollTop)).toBeGreaterThan(100);
    await log.evaluate(el => { el.scrollTop = 0; });
    expect(await composer.boundingBox()).toEqual(original);
  }
});


test('floating chat starts in direct message and toggles secondary tools without mixing drafts', async ({ page }) => {
  await page.goto('/tests/fixtures/direct-chat-composer.html');
  const launcher = page.getByRole('button', { name: 'Abrir chat directo con veterinaria' });
  await launcher.click();
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  const field = dialog.getByRole('textbox', { name: 'Escribir mensaje directo' });
  const tools = dialog.getByRole('group', { name: 'Herramientas de mensaje' });
  const follow = tools.getByRole('button', { name: 'Seguimiento', exact: true });
  const notice = tools.getByRole('button', { name: 'Aviso de cita', exact: true });
  const clinicalStatus = dialog.getByLabel('Estado clínico de seguimiento');
  const appointment = dialog.getByLabel('Vincular cita activa (opcional)');
  await expect(tools.getByRole('button')).toHaveCount(2);
  await expect(field).toHaveAttribute('placeholder', 'Escribe un mensaje directo…');
  await field.fill('Borrador directo');
  await follow.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'true');
  await expect(clinicalStatus).toBeVisible();
  await expect(field).toBeEmpty();
  await field.fill('Borrador de seguimiento');
  await follow.click();
  await expect(clinicalStatus).toHaveCount(0);
  await expect(field).toHaveValue('Borrador directo');
  await notice.click();
  await expect(notice).toHaveAttribute('aria-pressed', 'true');
  await appointment.selectOption('appointment-fixture');
  await expect(field).toHaveValue(/Aviso de cita.*Consulta de prueba/);
  await notice.click();
  await expect(appointment).toHaveCount(0);
  await expect(field).toHaveValue('Borrador directo');
  await notice.click();
  await dialog.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();
  await launcher.click();
  await expect(notice).toHaveAttribute('aria-pressed', 'false');
  await expect(field).toHaveValue('Borrador directo');
  await follow.click();
  await expect(field).toHaveValue('Borrador de seguimiento');
  await notice.click();
  await expect(follow).toHaveAttribute('aria-pressed', 'false');
  await expect(appointment).toHaveValue('appointment-fixture');
  await expect(field).toHaveValue(/Aviso de cita.*Consulta de prueba/);
});


test('appointment notice explains the empty state and still accepts a manual notice', async ({ page }) => {
  await page.goto('/tests/fixtures/direct-chat-composer.html?sinCitas');
  await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  const notice = dialog.getByRole('button', { name: 'Aviso de cita', exact: true });
  await notice.click();
  await expect(dialog.getByText('No hay citas para vincular en este chat. Puedes escribir un aviso manual.')).toBeInViewport();
  const field = dialog.getByRole('textbox', { name: 'Escribir mensaje directo' });
  await field.fill('Aviso manual de prueba');
  await expect(dialog.getByRole('button', { name: 'Enviar', exact: true })).toBeEnabled();
  await notice.click();
  await expect(field).toBeEmpty();
  await notice.click();
  await expect(field).toHaveValue('Aviso manual de prueba');
});


test('the native follow-up menu fits comfortably inside the floating chat', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [320, 1330]) {
    await page.setViewportSize({ width, height: width === 320 ? 500 : 740 });
    await page.goto('/tests/fixtures/direct-chat-composer.html');
    await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
    const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
    const follow = dialog.getByRole('button', { name: 'Seguimiento', exact: true });
    await follow.click();
    const select = dialog.getByRole('combobox', { name: 'Estado clínico de seguimiento' });
    if (width === 320) await select.scrollIntoViewIfNeeded();
    await expect(select).toBeInViewport({ ratio: 1 });
    const optionsArea = await dialog.locator('.direct-chat-composer-options').boundingBox();
    const menu = await select.boundingBox();
    expect(menu!.width).toBeLessThanOrEqual(250);
    expect(menu!.x - optionsArea!.x).toBeGreaterThanOrEqual(7);
    expect(optionsArea!.x + optionsArea!.width - (menu!.x + menu!.width)).toBeGreaterThanOrEqual(7);
    await expect(select.locator('option')).toHaveCount(3);
    await select.selectOption('en_observacion');
    await expect(select).toHaveValue('en_observacion');
    await expect(dialog.getByRole('textbox', { name: 'Escribir mensaje directo' })).toBeInViewport({ ratio: 1 });
    await follow.click();
    await follow.click();
    await expect(select).toHaveValue('en_observacion');
  }
});


test('message search stays collapsed until the magnifier is used and restores the full chat on Escape', async ({ page }) => {
  await page.goto('/tests/fixtures/direct-chat-composer.html');
  await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  const magnifier = dialog.getByRole('button', { name: 'Buscar mensajes', exact: true });
  const input = dialog.getByRole('searchbox', { name: 'Buscar mensajes antiguos por palabra clave' });
  const log = dialog.getByRole('log');
  await expect(magnifier).toHaveAttribute('aria-expanded', 'false');
  await expect(input).toHaveCount(0);
  await magnifier.click();
  await expect(magnifier).toHaveAttribute('aria-expanded', 'true');
  await expect(input).toBeFocused();
  await input.fill('sintético');
  await expect(dialog.getByText('1/38 coincidencias', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Siguiente coincidencia' }).click();
  await expect(dialog.getByText('2/38 coincidencias', { exact: true })).toBeVisible();
  await input.fill('sintético 38');
  await dialog.getByRole('button', { name: 'Solo coincidencias' }).click();
  await expect(log.locator('.chat-msg-text')).toHaveCount(1);
  await input.press('Escape');
  await expect(dialog).toBeVisible();
  await expect(input).toHaveCount(0);
  await expect(magnifier).toBeFocused();
  await expect(log.locator('.chat-msg-text')).toHaveCount(38);
  await magnifier.click();
  await expect(input).toHaveValue('');
  await dialog.getByRole('button', { name: 'Cerrar búsqueda de mensajes' }).click();
  await expect(magnifier).toHaveAttribute('aria-expanded', 'false');
});

test('la bandeja del propietario abre cada historial por separado, incluso si está archivado', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{ width: 320, height: 500 }, { width: 1330, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/tests/fixtures/direct-chat-composer.html?inbox');
    const launcher = page.getByRole('button', { name: 'Abrir chat directo con veterinaria' });
    await launcher.click();
    const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
    const inboxPanel = dialog.getByRole('complementary', { name: 'Conversaciones' });
    const north = inboxPanel.getByRole('button', { name: /Veterinaria ficticia/ });
    const south = inboxPanel.getByRole('button', { name: /Centro Veterinario Sur/ });
    const list = inboxPanel.locator('.direct-chat-thread-list');
    await expect(list.getByRole('button')).toHaveCount(2);
    await expect(list.getByRole('button').first()).toHaveText(/Veterinaria ficticia.*Mensaje sintético 38/);
    await expect(south).toContainText('Historial archivado');
    await expect(dialog.getByRole('log')).toHaveCount(0);
    await expect(dialog.getByRole('tab', { name: 'Archivados' })).toHaveCount(0);
    await expect(list.locator('time')).toHaveCount(2);
    const inboxSearch = inboxPanel.getByRole('searchbox');
    await expect(inboxSearch).toBeVisible();
    await inboxSearch.fill('Centro Veterinario Sur');
    await expect(list.getByRole('button')).toHaveCount(1);
    await expect(south).toBeVisible();
    await inboxSearch.press('Escape');
    await expect(inboxSearch).toBeFocused();
    await expect(list.getByRole('button')).toHaveCount(2);
    for (const row of [north, south]) {
      expect(await row.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }

    await south.click();
    const log = dialog.getByRole('log');
    await expect(inboxPanel).toBeHidden();
    await expect(log.getByText('Historial solo de Sur')).toBeVisible();
    await expect(log.getByText('Mensaje sintético', { exact: false })).toHaveCount(0);
    const field = dialog.getByRole('textbox', { name: 'Escribir mensaje directo' });
    await field.fill('Borrador de Sur');
    await dialog.getByRole('button', { name: 'Desarchivar', exact: true }).click();
    await expect(log.getByText('Historial solo de Sur')).toBeVisible();
    await dialog.getByRole('button', { name: 'Archivar', exact: true }).click();
    await expect(log.getByText('Historial solo de Sur')).toBeVisible();
    await dialog.getByRole('button', { name: 'Volver a conversaciones' }).click();
    await expect(south).toBeFocused();
    await north.click();
    await expect(log.getByText('Mensaje sintético 38', { exact: true })).toBeVisible();
    await expect(log.getByText('Historial solo de Sur')).toHaveCount(0);
    const header = dialog.locator('.direct-chat-conv-header');
    await expect(header).toContainText('Veterinaria ficticia');
    await expect(header).toContainText('Luna de prueba');
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(60);
    await expect(dialog.locator('.chat-composer-destination')).toHaveCount(0);
    await expect(field).toBeEmpty();
    await dialog.getByRole('button', { name: 'Volver a conversaciones' }).click();
    await south.click();
    await expect(field).toHaveValue('Borrador de Sur');
    await dialog.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();
    await launcher.click();
    await expect(field).toHaveValue('Borrador de Sur');
  }
});

test('la bandeja mantiene sus filtros y el buscador de mensajes iguala el ancho de la cabecera', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const viewport of [{ width: 320, height: 500 }, { width: 1330, height: 900 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/tests/fixtures/direct-chat-composer.html?inbox');
    await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
    const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
    const inbox = dialog.getByRole('complementary', { name: 'Conversaciones' });
    const inboxSearch = inbox.getByRole('searchbox');
    const filters = inbox.getByRole('group', { name: 'Filtros rápidos de conversaciones' });
    const headerBox = await dialog.locator('.owner-floating-chat-header').boundingBox();
    const searchBox = await inboxSearch.boundingBox();
    const filtersBox = await filters.boundingBox();
    expect(searchBox!.y - (headerBox!.y + headerBox!.height)).toBeLessThanOrEqual(24);
    expect(filtersBox!.y).toBeGreaterThanOrEqual(searchBox!.y + searchBox!.height - 1);
    await expect(filters.getByRole('button')).toHaveCount(4);
    await expect(filters).toBeInViewport({ ratio: 1 });
    const list = inbox.locator('.direct-chat-thread-list');
    await expect(list.getByRole('button')).toHaveCount(2);
    await filters.getByRole('button', { name: 'Avisos de citas 1', exact: true }).click();
    await expect(list.getByRole('button')).toHaveCount(1);
    await list.getByRole('button', { name: /Veterinaria ficticia/ }).click();
    const log = dialog.getByRole('log');
    await expect(log.getByText('Mensaje sintético 38', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Buscar mensajes', exact: true }).click();
    const search = dialog.getByRole('searchbox', { name: 'Buscar mensajes antiguos por palabra clave' });
    const searchPanel = dialog.getByRole('search', { name: 'Buscar mensajes en este hilo' });
    const panelBox = await searchPanel.boundingBox();
    const toolsBox = await dialog.locator('.direct-chat-conversation-tools').boundingBox();
    const fieldBox = await search.boundingBox();
    const close = searchPanel.getByRole('button', { name: 'Cerrar búsqueda de mensajes' });
    const closeBox = await close.boundingBox();
    expect(Math.abs(fieldBox!.width - toolsBox!.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(fieldBox!.x - toolsBox!.x)).toBeLessThanOrEqual(2);
    expect(Math.abs(fieldBox!.width - panelBox!.width)).toBeLessThanOrEqual(2);
    expect(fieldBox!.height).toBeLessThanOrEqual(44);
    expect(closeBox!.x + closeBox!.width).toBeLessThanOrEqual(fieldBox!.x + fieldBox!.width + 1);
    await search.fill('sintético 38');
    await expect(dialog.getByText('1/1 coincidencia', { exact: true })).toBeVisible();
    await search.press('Escape');
    await dialog.getByRole('button', { name: 'Volver a conversaciones' }).click();
    await expect(filters.getByRole('button', { name: 'Avisos de citas 1', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(list.getByRole('button')).toHaveCount(1);
  }
});


test('solo el historial usa el fondo de huellas en los temas claro y oscuro', async ({ page }) => {
  await page.goto('/tests/fixtures/direct-chat-composer.html');
  await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  const log = dialog.getByRole('log');
  const background = async () => decodeURIComponent(await log.evaluate(el => getComputedStyle(el).backgroundImage));
  const light = await background();
  expect(light).toContain('data-motif="dog"');
  expect(light).toContain('data-motif="cat"');
  await page.locator('body').evaluate(el => el.classList.add('dark'));
  const dark = await background();
  expect(dark).toContain('data-motif="dog"');
  expect(dark).toContain('data-motif="cat"');
  expect(dark).not.toEqual(light);
  expect(await dialog.locator('.direct-chat-composer').evaluate(el => getComputedStyle(el).backgroundImage))
    .not.toContain('data-motif');
  await page.emulateMedia({ forcedColors: 'active' });
  await expect(log).toHaveCSS('background-image', 'none');
});
