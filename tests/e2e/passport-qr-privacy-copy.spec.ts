import { expect, test } from '@playwright/test';

test('passport explains temporary QR link access before sharing', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await page.locator('#headerContextualSearchBtn').click();
  const search = page.getByRole('dialog', { name: 'Buscar en Zoovio PET' });
  await search.getByRole('textbox').fill('Pasaporte y QR');
  await search.getByRole('button', { name: /^Identificación QR/ }).click();
  await page.getByRole('tab', { name: /Compartir y QR/ }).click();
  await expect(page.getByText(/Cualquiera con un enlace vigente puede consultar/)).toBeVisible();
  await expect(page.getByLabel('Nivel de acceso')).toBeVisible();
});

test('printing uses the identification PDF even with popups blocked', async ({ page }) => {
  await page.addInitScript(() => { window.open = () => null; });
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  await page.locator('#activePetProfileSection').getByRole('button', { name: 'Identificación QR', exact: true }).click();
  const footer = page.locator('.passport-download-footer');
  await footer.getByRole('button', { name: 'Imprimir pasaporte', exact: true }).click();
  const fallback = footer.getByRole('link', { name: 'Abrir PDF para imprimir' });
  await expect(fallback).toHaveAttribute('href', /^blob:/);
  const printBytes = await fallback.evaluate(async (el: HTMLAnchorElement) => {
    const response = await fetch(el.href);
    return Array.from(new Uint8Array(await response.arrayBuffer()));
  });
  const download = page.waitForEvent('download');
  await footer.getByRole('button', { name: 'Descargar PDF', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Zoovio-Pet-Identificacion-QR-luna-demo.pdf');
  const stream = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(Buffer.from(chunk));
  const printed = Buffer.from(printBytes).toString('latin1');
  const downloaded = Buffer.concat(chunks).toString('latin1');
  const pageStreams = (pdf: string) => Array.from(pdf.matchAll(/\bstream\r?\n([\s\S]*?)\r?\nendstream/g), match => match[1]);
  expect(printed).toMatch(/\/S \/Named\s+\/Type \/Action\s+\/N \/Print/);
  expect(downloaded).not.toContain('/N /Print');
  expect(pageStreams(downloaded).length).toBeGreaterThan(0);
  expect(pageStreams(printed)).toEqual(pageStreams(downloaded));
});
