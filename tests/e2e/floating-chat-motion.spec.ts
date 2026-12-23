import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const styles = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const launchers = `<div class="zoovio-floating-actions">
  <button type="button" class="direct-chat-launcher">Chat veterinaria</button>
  <div class="petbot-root"><button type="button" class="petbot-launcher-btn">PetBot</button></div>
</div>`;
const lifted = 'matrix(1, 0, 0, 1, 0, -2)';

test('veterinary chat and PetBot share lift and duration without sharing their visual identity', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.setContent(`<style>${styles}</style>${launchers}`);
  const chat = page.getByRole('button', { name: 'Chat veterinaria' });
  const bot = page.getByRole('button', { name: 'PetBot' });
  const idle = (await chat.evaluate(el => getComputedStyle(el).backgroundColor));
  expect(idle).not.toBe(await bot.evaluate(el => getComputedStyle(el).backgroundColor));
  for (const button of [chat, bot]) {
    await button.hover();
    await expect(button).toHaveCSS('transform', lifted);
    const transition = await button.evaluate(el => {
      const css = getComputedStyle(el);
      return [css.transitionProperty.split(',')[0].trim(), css.transitionDuration.split(',')[0].trim()];
    });
    expect(transition).toEqual(['transform', '0.16s']);
    await page.mouse.move(0, 0);
    await expect(button).toHaveCSS('transform', 'none');
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const button of [chat, bot]) {
    await button.hover();
    const maxDuration = await button.evaluate(el => Math.max(
      ...getComputedStyle(el).transitionDuration.split(',').map(value => parseFloat(value)),
    ));
    expect(maxDuration).toBeLessThanOrEqual(0.00001);
    await expect(button).toHaveCSS('transform', 'none');
  }
  await page.mouse.move(0, 0);
  await page.keyboard.press('Tab');
  await expect(chat).toBeFocused();
  await expect(chat).toHaveCSS('outline-style', 'solid');
});

test('touch does not leave either launcher lifted', async ({ browser }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await page.setContent(`<style>${styles}</style>${launchers}`);
    for (const name of ['Chat veterinaria', 'PetBot']) {
      const button = page.getByRole('button', { name });
      await button.tap();
      await expect(button).toHaveCSS('transform', 'none');
    }
  } finally {
    await context.close();
  }
});
