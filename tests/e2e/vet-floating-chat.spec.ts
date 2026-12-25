import { expect, test } from '@playwright/test';

test('la clínica abre el chat flotante, conserva el borrador y responde al tutor', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const ownerLauncher = page.getByRole('button', { name: /^Abrir chat directo con veterinaria/ });
  await ownerLauncher.click();
  const ownerChat = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  await ownerChat.getByRole('button', { name: /Alba Demo/ }).click();
  const question = 'Pregunta ficticia para la clínica.';
  const answer = 'Respuesta ficticia desde el chat flotante.';
  const input = 'Escribir mensaje directo';
  const send = { name: 'Enviar', exact: true };
  await ownerChat.getByRole('textbox', { name: input }).fill(question);
  await ownerChat.getByRole('button', send).click();
  await expect(ownerChat.getByRole('log')).toContainText(question);
  await ownerChat.getByRole('button', { name: 'Minimizar chat con veterinaria' }).click();

  await page.locator('#demoSwitchVetBtn').click();
  const launcher = page.getByRole('button', { name: /^Abrir chat directo con tutores/ });
  const clinicChat = page.getByRole('dialog', { name: 'Chat con tutores' });
  await expect(ownerLauncher).toHaveCount(0);
  await expect(launcher).toHaveAccessibleName(/1 mensaje sin leer/);
  await expect(launcher).toHaveAttribute('aria-expanded', 'false');
  await launcher.click();
  await expect(clinicChat).toBeVisible();
  await expect(launcher).toHaveAttribute('aria-expanded', 'true');
  await expect(launcher).toHaveAccessibleName(/1 mensaje sin leer/);

  const launchBox = await launcher.boundingBox();
  const dialogBox = await clinicChat.boundingBox();
  expect(launchBox).not.toBeNull();
  expect(dialogBox).not.toBeNull();
  expect(dialogBox!.y).toBeGreaterThanOrEqual(0);
  expect(dialogBox!.y + dialogBox!.height).toBeLessThanOrEqual(launchBox!.y);
  expect(dialogBox!.x).toBeGreaterThanOrEqual(-1);
  expect(dialogBox!.x + dialogBox!.width).toBeLessThanOrEqual(page.viewportSize()!.width + 1);

  await clinicChat.getByRole('button', { name: /Ana Tutor Demo.*Luna Demo/ }).click();
  await expect(clinicChat.getByRole('log')).toContainText(question);
  await expect(launcher).toHaveAccessibleName('Abrir chat directo con tutores');
  await expect(clinicChat.getByRole('button', { name: /Marcar como leído/ })).toHaveCount(0);
  const textbox = clinicChat.getByRole('textbox', { name: input });
  await textbox.fill(answer);
  await clinicChat.getByRole('button', { name: 'Minimizar chat con tutores' }).click();
  await expect(clinicChat).toBeHidden();
  await expect(launcher).toBeFocused();

  // The clinic's regular Messages entry and the floating chat share the draft.
  await page.getByRole('button', { name: 'Mensajes de tutores', exact: true }).click();
  const workspaceChat = page.getByRole('region', { name: 'Chat con propietarios' });
  await workspaceChat.getByRole('button', { name: /Ana Tutor Demo.*Luna Demo/ }).click();
  await expect(workspaceChat.getByRole('textbox', { name: input })).toHaveValue(answer);

  await launcher.click();
  await expect(textbox).toHaveValue(answer);
  await clinicChat.getByRole('button', send).click();
  await expect(clinicChat.getByRole('log')).toContainText(answer);
  await textbox.press('Escape');
  await expect(clinicChat).toBeHidden();
  await expect(launcher).toBeFocused();
  await expect(workspaceChat.getByRole('textbox', { name: input })).toHaveValue('');

  await page.locator('#demoSwitchOwnerBtn').click();
  await expect(launcher).toHaveCount(0);
  await expect(ownerLauncher).toHaveAccessibleName(/1 mensaje sin leer/);
  await ownerLauncher.click();
  await ownerChat.getByRole('button', { name: /Alba Demo/ }).click();
  await expect(ownerChat.getByRole('log')).toContainText(answer);
});

test('los flotantes de clínica y PetBot no se tapan y solo uno queda abierto', async ({ page }, project) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  const clinicButton = page.getByRole('button', { name: /^Abrir chat directo con tutores/ });
  const petBotButton = page.getByRole('button', { name: 'Abrir PetBot' });
  await expect(clinicButton).toBeVisible();
  await expect(petBotButton).toBeVisible();
  const clinicBox = (await clinicButton.boundingBox())!;
  const botBox = (await petBotButton.boundingBox())!;
  const vertical = clinicBox.y + clinicBox.height <= botBox.y;
  const horizontal = clinicBox.x + clinicBox.width <= botBox.x;
  expect(vertical || horizontal).toBe(true);
  if (project.project.name === 'desktop-chromium') expect(vertical).toBe(true);

  const clinic = page.getByRole('dialog', { name: 'Chat con tutores' });
  const bot = page.getByRole('dialog', { name: 'PetBot IA', exact: true });
  await clinicButton.click();
  await expect(clinic).toBeVisible();
  await petBotButton.click();
  await expect(clinic).toBeHidden();
  await expect(bot).toBeVisible();
  await clinicButton.click();
  await expect(bot).toBeHidden();
  await expect(clinic).toBeVisible();
});

test('la bandeja clínica muestra los activos por defecto y conserva su lista a la izquierda en ancho amplio', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 820 });
  await page.goto('/tests/fixtures/direct-chat-composer.html?view=vet-inbox');
  const panel = page.getByRole('region', { name: 'Chat con propietarios' });
  const list = panel.getByRole('complementary', { name: 'Conversaciones' });
  const archived = list.getByRole('button', { name: 'Archivados', exact: true });
  const active = list.getByRole('button', { name: /Tutor ficticio/ });
  const old = list.getByRole('button', { name: /Tutor archivado/ });
  const stream = panel.getByRole('log');
  const back = panel.getByRole('button', { name: 'Volver a conversaciones' });
  await expect(list.getByRole('button', { name: 'Activos', exact: true })).toHaveCount(0);
  await expect(list.getByRole('button', { name: 'Sin leer 1', exact: true })).toBeVisible();
  await expect(archived).toHaveAttribute('aria-pressed', 'false');
  await expect(old).toHaveCount(0);
  await expect(stream).toHaveCount(0);
  await expect(panel.getByText('Selecciona una conversación para leer mensajes', { exact: false })).toBeVisible();

  await active.click();
  await expect(active).toHaveAttribute('aria-current', 'true');
  await expect(list.getByRole('button', { name: 'Sin leer 0', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Marcar como leído/ })).toHaveCount(0);
  await expect(stream).toContainText('Mensaje sintético 38');
  await expect(back).toBeHidden();
  expect((await list.boundingBox())!.x + (await list.boundingBox())!.width).toBeLessThanOrEqual((await stream.boundingBox())!.x);
  const textbox = panel.getByRole('textbox', { name: 'Escribir mensaje directo' });
  await textbox.fill('Borrador de la bandeja clínica');

  await archived.click();
  await expect(archived).toHaveAttribute('aria-pressed', 'true');
  await expect(old).toBeVisible();
  await expect(active).toHaveCount(0);
  await expect(stream).toHaveCount(0);
  await old.click();
  await expect(stream).toContainText('Historial solo de Sur');
  await expect(textbox).toHaveValue('');

  await archived.click();
  await active.click();
  await expect(textbox).toHaveValue('Borrador de la bandeja clínica');
  await panel.getByRole('button', { name: 'Archivar', exact: true }).click();
  await expect(active).toHaveCount(0);
  await expect(stream).toHaveCount(0);
  await archived.click();
  await active.click();
  await expect(textbox).toHaveValue('Borrador de la bandeja clínica');
  await panel.getByRole('button', { name: 'Desarchivar', exact: true }).click();
  await expect(active).toHaveCount(0);
  await archived.click();
  await expect(active).toBeVisible();

  await page.setViewportSize({ width: 390, height: 820 });
  await active.click();
  await expect(list).toBeHidden();
  await expect(back).toBeVisible();
  await back.click();
  await expect(active).toBeVisible();
  await expect(active).toBeFocused();
});

test('un acceso directo a un chat archivado mantiene abierta su carpeta, sin seleccionar otro hilo', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 820 });
  await page.goto('/tests/fixtures/direct-chat-composer.html?view=vet-inbox&archivedDeepLink');
  const panel = page.getByRole('region', { name: 'Chat con propietarios' });
  await expect(panel.getByRole('button', { name: 'Archivados', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(panel.getByRole('button', { name: /Tutor ficticio/ })).toHaveCount(0);
  await expect(panel.getByRole('log')).toContainText('Historial solo de Sur');
  await expect(panel.getByRole('button', { name: 'Sin leer 0', exact: true })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Marcar como leído/ })).toHaveCount(0);
});
