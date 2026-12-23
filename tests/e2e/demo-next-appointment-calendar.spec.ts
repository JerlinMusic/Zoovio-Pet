import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('a demo appointment opens the exact row and exports a synthetic calendar file', async ({ page }) => {
  await page.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  const view = page.getByRole('button', { name: /Ver cita de hoy/ }).first();
  await expect(view).toBeVisible();
  await view.click();
  const appointment = page.locator('article[id^="booking-appointment-"]').filter({ hasText: 'Luna Demo' }).first();
  await expect(appointment).toBeFocused();
  await expect.poll(() => page.locator('html').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  const exportButton = page.getByRole('button', { name: /Agregar a mi calendario/ });
  await expect(exportButton).toBeEnabled();
  const downloadPromise = page.waitForEvent('download');
  await exportButton.click();
  const download = await downloadPromise;
  const content = await readFile(await download.path(), 'utf8');
  expect(content).toContain('[DEMO]');
  expect(content).toContain('DTSTART:20261207T203000Z');
  expect(content).not.toContain('BEGIN:VALARM');
});

