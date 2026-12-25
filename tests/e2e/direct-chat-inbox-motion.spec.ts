import { expect, test, type Page } from '@playwright/test';

async function watchPaneMotion(page: Page) {
  await page.addInitScript(() => {
    const native = Element.prototype.animate;
    document.addEventListener('DOMContentLoaded', () => { document.documentElement.dataset.chatAnimations = ''; }, { once: true });
    Element.prototype.animate = function (...args: Parameters<typeof native>) {
      if (this.matches('.direct-chat-main, .direct-chat-sidebar')) {
        document.documentElement.dataset.chatAnimations += this.className + ';';
      }
      return native.apply(this, args);
    };
  });
}

test('la bandeja móvil vuelve a la posición anterior, con buscador y filtros reservados', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await watchPaneMotion(page);
  await page.goto('/tests/fixtures/direct-chat-composer.html?inbox');
  await page.getByRole('button', { name: 'Abrir chat directo con veterinaria' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chat con veterinaria' });
  const inbox = dialog.getByRole('complementary', { name: 'Conversaciones' });
  const list = inbox.locator('.direct-chat-thread-list');
  const search = inbox.getByRole('searchbox');
  const filters = inbox.getByRole('group', { name: 'Filtros rápidos de conversaciones' });
  await expect(list.getByRole('button')).toHaveCount(2);
  // Conserve fixture data while making these two rows overflow reliably.
  await page.addStyleTag({ content: '.direct-chat-shell .direct-chat-thread-list { max-block-size: 86px !important; }' });
  await expect.poll(async () => {
    const first = await search.boundingBox();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    const second = await search.boundingBox();
    return first && second && Math.abs(first.y - second.y) < 0.5 && Math.abs(first.x - second.x) < 0.5;
  }).toBe(true);
  const toolbar = await Promise.all([search.boundingBox(), filters.boundingBox()]);
  await list.evaluate(element => { element.scrollTop = element.scrollHeight; });
  expect(await list.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  const afterScroll = await Promise.all([search.boundingBox(), filters.boundingBox()]);
  for (const [index, box] of afterScroll.entries()) {
    expect(box).not.toBeNull();
    for (const key of ['x', 'y', 'width', 'height'] as const) {
      expect(Math.abs(box![key] - toolbar[index]![key])).toBeLessThan(1);
    }
  }
  const thread = list.getByRole('button', { name: /Centro Veterinario Sur/ });
  await thread.click();
  await expect(inbox).toBeHidden();
  await expect(dialog.getByRole('log')).toContainText('Historial solo de Sur');
  await expect(page.locator('html')).toHaveAttribute('data-chat-animations', /direct-chat-main/);
  await dialog.getByRole('button', { name: 'Volver a conversaciones' }).click();
  await expect(thread).toBeFocused();
  await expect.poll(() => list.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await expect(page.locator('html')).toHaveAttribute('data-chat-animations', /direct-chat-main;direct-chat-sidebar;/);
});

test('en escritorio de clínica solo se anima el panel derecho y movimiento reducido se respeta', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 820 });
  await watchPaneMotion(page);
  for (const motion of ['no-preference', 'reduce'] as const) {
    await page.emulateMedia({ reducedMotion: motion });
    await page.goto('/tests/fixtures/direct-chat-composer.html?view=vet-inbox');
    const panel = page.getByRole('region', { name: 'Chat con propietarios' });
    const sidebar = panel.getByRole('complementary', { name: 'Conversaciones' });
    await sidebar.getByRole('button', { name: /Tutor ficticio/ }).click();
    await expect(panel.getByRole('log')).toContainText('Mensaje sintético 38');
    await expect(sidebar).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('data-chat-animations', motion === 'reduce' ? '' : 'direct-chat-main;');
  }
});
