import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const styles = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8') +
  fs.readFileSync('src/components/floating-chat-motion.css', 'utf8');

test('both labeled launchers fit on one line at 320px without blocking the left action', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.setContent(`<style>${styles}</style>
    <button id="underlying" style="position:fixed;left:4px;bottom:12px;width:48px;height:48px" type="button">Ir</button>
    <div class="zoovio-floating-actions">
      <button type="button" class="direct-chat-launcher" aria-label="Abrir chat directo con veterinaria">
        <svg width="24" height="24" aria-hidden="true"></svg><span aria-hidden="true">Chat veterinaria</span>
      </button>
      <div class="petbot-root">
        <button type="button" class="petbot-launcher-btn" aria-label="Abrir PetBot">
          <svg width="26" height="26" aria-hidden="true"></svg><span aria-hidden="true">PetBot</span>
        </button>
      </div>
    </div>`);
  const chat = page.getByRole('button', { name: 'Abrir chat directo con veterinaria' });
  const bot = page.getByRole('button', { name: 'Abrir PetBot' });
  await expect(chat.getByText('Chat veterinaria')).toBeVisible();
  await expect(bot.getByText('PetBot')).toBeVisible();
  const [a, b] = await Promise.all([chat.boundingBox(), bot.boundingBox()]);
  expect(a).not.toBeNull();
  expect(b).not.toBeNull();
  expect(a!.height).toBeGreaterThanOrEqual(44);
  expect(b!.height).toBeGreaterThanOrEqual(44);
  expect(a!.y + a!.height).toBeCloseTo(b!.y + b!.height, 0);
  expect(a!.x + a!.width).toBeLessThan(b!.x);
  expect(b!.x + b!.width).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: 'Ir', exact: true }).click();
});


test('desktop launchers stack with a gap, veterinary chat above PetBot', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: false, isMobile: false, reducedMotion: 'reduce' });
  try {
    const page = await context.newPage();
    for (const width of [768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.setContent(`<style>${styles}</style>
        <div class="zoovio-floating-actions">
          <button type="button" class="direct-chat-launcher">Chat veterinaria</button>
          <div class="petbot-root" data-petbot-transition="true">
            <div class="petbot-launcher-slot">
              <button type="button" class="petbot-launcher-btn">PetBot</button>
            </div>
          </div>
        </div>`);
      const chat = page.getByRole('button', { name: 'Chat veterinaria' });
      const bot = page.getByRole('button', { name: 'PetBot' });
      const [a, b] = await Promise.all([chat.boundingBox(), bot.boundingBox()]);
      expect(a).not.toBeNull();
      expect(b).not.toBeNull();
      expect(a!.x + a!.width).toBeCloseTo(b!.x + b!.width, 0);
      expect(b!.y - (a!.y + a!.height)).toBeGreaterThanOrEqual(16);
      expect(b!.y + b!.height).toBeLessThanOrEqual(800);
      expect(b!.x + b!.width).toBeLessThanOrEqual(width);
      await chat.click({ trial: true });
      await bot.click({ trial: true });
    }
  } finally {
    await context.close();
  }
});
