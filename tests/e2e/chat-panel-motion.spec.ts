import { expect, test } from '@playwright/test';

test('el panel se ancla a su lanzador sin mover el otro y resiste minimizar/restaurar rápido', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/tests/fixtures/chat-panel-motion-host.html');
  const chatLauncher = page.getByRole('button', { name: /^Abrir chat directo con tutores/ });
  const botLauncher = page.getByRole('button', { name: 'Abrir PetBot' });
  await expect(chatLauncher).toBeVisible();
  await expect(botLauncher).toBeVisible();
  const before = (await chatLauncher.boundingBox())!;
  const petBotAnchor = (await page.locator('.petbot-launcher-slot').boundingBox())!;
  await botLauncher.click();
  const bot = page.getByRole('dialog', { name: 'PetBot IA', exact: true });
  await expect(bot).toHaveAttribute('data-chat-panel-phase', 'open');
  await expect(bot.getByRole('heading', { name: 'PetBot IA', exact: true })).toBeFocused();
  expect(await page.locator('.petbot-launcher-slot').boundingBox()).toEqual(petBotAnchor);
  const during = (await chatLauncher.boundingBox())!;
  expect(during.x).toBeCloseTo(before.x, 0);
  expect(during.y).toBeCloseTo(before.y, 0);
  const rawBot = page.locator('.petbot-window');
  const transformAnchor = await rawBot.evaluate(element => {
    const css = getComputedStyle(element);
    return [parseFloat(css.getPropertyValue('--zv-floating-anchor-x')), parseFloat(css.getPropertyValue('--zv-floating-anchor-y'))];
  });
  expect(transformAnchor[0]).toBeLessThan(0);
  expect(transformAnchor[1]).toBeGreaterThan(20);

  await bot.getByRole('button', { name: 'Minimizar PetBot' }).click();
  const restore = page.getByRole('button', { name: 'Restaurar PetBot' });
  await expect(restore).toBeFocused();
  await restore.click();
  await expect(bot).toHaveAttribute('data-chat-panel-phase', 'open');
  await expect(bot).not.toHaveAttribute('inert');
  // The neighboring launcher's exact footprint also survives the minimized bar.
  expect(await page.locator('.petbot-launcher-slot').boundingBox()).toEqual(petBotAnchor);
  await chatLauncher.click();
  await expect(bot).toBeHidden();
  const chat = page.getByRole('dialog', { name: 'Chat con tutores' });
  await expect(chat).toHaveAttribute('data-chat-panel-phase', 'open');
  await expect(chat.getByRole('heading', { name: 'Chat con tutores', exact: true })).toBeFocused();
  await chat.getByRole('button', { name: 'Minimizar chat con tutores' }).click();
  await expect(chatLauncher).toBeFocused();
  await chatLauncher.click();
  await expect(chat).toHaveAttribute('data-chat-panel-phase', 'open');
  await expect(chat).not.toHaveAttribute('inert');
});

test('el compositor del chat acompaña el teclado visual y no abre el teclado por sí solo', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 820 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    const viewport = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, width: innerWidth, height: innerHeight });
    Object.defineProperty(window, 'visualViewport', { value: viewport });
  });
  await page.goto('/tests/fixtures/direct-chat-composer.html');
  const launcher = page.getByRole('button', { name: 'Abrir chat directo con veterinaria' });
  await launcher.click();
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  await expect(dialog).toHaveAttribute('data-chat-panel-phase', 'open');
  await expect(dialog.getByRole('heading', { name: 'Chat con veterinaria' })).toBeFocused();
  const input = dialog.getByRole('textbox', { name: 'Escribir mensaje directo' });
  await input.fill('Borrador conservado mientras aparece el teclado');
  await page.evaluate(() => {
    Object.assign(window.visualViewport!, { offsetTop: 45, height: 353 });
    window.visualViewport!.dispatchEvent(new Event('resize'));
    window.visualViewport!.dispatchEvent(new Event('scroll'));
  });
  await expect.poll(async () => {
    const { y, height } = (await dialog.boundingBox())!;
    return y >= 45 && y + height <= 398;
  }).toBe(true);
  const inputBox = (await input.boundingBox())!;
  expect(inputBox.y).toBeGreaterThanOrEqual(45);
  expect(inputBox.y + inputBox.height).toBeLessThanOrEqual(398);
  await expect(input).toBeFocused();
  await input.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(launcher).toBeFocused();
  await launcher.click();
  await expect(input).toHaveValue('Borrador conservado mientras aparece el teclado');
  await expect(input).not.toBeFocused();
});
