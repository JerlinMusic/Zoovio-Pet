import { expect, test } from '@playwright/test';

test('Optimization: PDF code downloads only when an export is requested', async ({page}) => {
  let requests = 0;
  await page.route('**/src/lib/pdfExport.ts*', route => { requests++; return route.continue(); });
  await page.goto('/');
  await expect(page.locator('#authGateWelcomeTitle')).toBeVisible();
  expect(requests).toBe(0);
  await page.locator('#launchOwnerDemoBtn').click();
  await page.getByRole('button', {name:'Identificación QR', exact:true}).click();
  const btn = page.locator('#downloadPassportPdfBtn');
  await expect(btn).toBeVisible();
  expect(requests).toBe(0);
  const download = page.waitForEvent('download');
  await btn.click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/\.pdf$/i);
  expect(requests).toBe(1);
});
