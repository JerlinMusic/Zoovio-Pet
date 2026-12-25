import fs from 'node:fs';
import { expect, test } from '@playwright/test';

const styles = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') +
  fs.readFileSync('src/premium-ui.css', 'utf8');
const fixture = `<style>${styles}</style>
  <div id="test-backdrop" style="position:fixed;inset:0;pointer-events:none" aria-hidden="true"></div>
  <button id="underlying" style="position:fixed;left:4px;bottom:12px;width:48px;height:48px" type="button">Ir</button>
  <div class="zoovio-floating-actions">
    <button type="button" class="direct-chat-launcher" aria-label="Abrir chat directo con veterinaria, 100 mensajes sin leer">
      <svg width="24" height="24" aria-hidden="true"></svg><span aria-hidden="true">Chat veterinaria</span>
      <span class="direct-chat-unread-badge" aria-hidden="true">99+</span>
    </button>
    <div class="petbot-root">
      <button type="button" class="petbot-launcher-btn" aria-label="Abrir PetBot">
        <svg width="26" height="26" aria-hidden="true"></svg><span aria-hidden="true">PetBot</span>
      </button>
    </div>
  </div>`;

function luminance(rgb: number[]): number {
  const [r, g, b] = rgb.map(channel => {
    const s = channel / 255;
    return s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4;
  });
  return .2126 * r + .7152 * g + .0722 * b;
}

test('actual page detail shows through both buttons while foreground stays legible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setContent(fixture);
  const buttons = [
    page.getByRole('button', { name: /100 mensajes sin leer/ }),
    page.getByRole('button', { name: 'Abrir PetBot' }),
  ];
  const badge = buttons[0].locator('.direct-chat-unread-badge');

  // Read rendered pixels, not just the opacity declared in the stylesheet.
  const sample = async (x: number, y: number) => {
    const data = (await page.screenshot({ clip: { x, y, width: 2, height: 2 }, scale: 'css' })).toString('base64');
    return page.evaluate(async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      return [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3);
    }, data);
  };
  for (const dark of [false, true]) {
    await page.locator('html').evaluate((el, enabled) => el.classList.toggle('dark', enabled), dark);
    await expect.poll(async () => buttons[0].evaluate(el => getComputedStyle(el).color)).toBe(dark ? 'rgb(255, 255, 255)' : 'rgb(9, 24, 19)');
    const tints: string[] = [];
    for (const button of buttons) {
      await expect(button).toHaveCSS('opacity', '1');
      const { color, backdropFilter, backgroundColor } = await button.evaluate(el => {
        const s = getComputedStyle(el);
        return { color: s.color, backdropFilter: s.backdropFilter, backgroundColor: s.backgroundColor };
      });
      expect(backdropFilter).toMatch(/^blur\(1px\)/);
      tints.push(backgroundColor);
      const box = (await button.boundingBox())!;
      const center = Math.round(box.x + box.width / 2);
      const y = Math.round(box.y + 10);
      await page.locator('#test-backdrop').evaluate((el, x) => {
        el.style.background = `linear-gradient(90deg,#000 ${x}px,#fff ${x}px)`;
      }, center);
      const black = luminance(await sample(center - 7, y));
      const white = luminance(await sample(center + 7, y));
      expect(white - black).toBeGreaterThan(.12);
      const text = luminance(color.match(/\d+/g)!.map(Number));
      const ratio = dark ? (text + .05) / (white + .05) : (black + .05) / (text + .05);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
    }
    expect(tints[0]).not.toBe(tints[1]);
    await expect(badge).toHaveCSS('background-color', 'rgb(181, 30, 53)');
    await expect(badge).toHaveCSS('color', 'rgb(255, 255, 255)');
  }
});

test('large badge cannot obstruct neighboring actions at 320 px', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.setContent(fixture);
  const chat = page.getByRole('button', { name: /100 mensajes sin leer/ });
  const petbot = page.getByRole('button', { name: 'Abrir PetBot' });
  const badge = chat.locator('.direct-chat-unread-badge');
  await expect(badge).toHaveText('99+');
  await expect(badge).toHaveCSS('pointer-events', 'none');
  const [chatBox, badgeBox, botBox] = await Promise.all([chat.boundingBox(), badge.boundingBox(), petbot.boundingBox()]);
  expect(chatBox!.height).toBeGreaterThanOrEqual(44);
  expect(botBox!.height).toBeGreaterThanOrEqual(44);
  expect(badgeBox!.x + badgeBox!.width).toBeLessThan(botBox!.x);
  expect(botBox!.x + botBox!.width).toBeLessThanOrEqual(320);
  await page.getByRole('button', { name: 'Ir', exact: true }).click();
  await petbot.click();
});

test('forced colors drops transparency and keyboard focus remains visible', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await page.setContent(fixture);
  const chat = page.getByRole('button', { name: /100 mensajes sin leer/ });
  const bot = page.getByRole('button', { name: 'Abrir PetBot' });
  for (const button of [chat, bot]) {
    await expect(button).toHaveCSS('backdrop-filter', 'none');
    await expect(button).toHaveCSS('background-image', 'none');
    await expect(button).toHaveCSS('transform', 'none');
  }
  await page.getByRole('button', { name: 'Ir', exact: true }).focus();
  await page.keyboard.press('Tab');
  await expect(chat).toBeFocused();
  await expect(chat).toHaveCSS('outline-style', 'solid');
});
