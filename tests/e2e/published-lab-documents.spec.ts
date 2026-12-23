import { expect, test } from '@playwright/test';
import { jsPDF } from 'jspdf';

test('a published lab PDF opens from owner Documents without leaving this pet or downloading automatically', async ({ page }) => {
  const pdf = new jsPDF();
  pdf.setFillColor(20, 110, 54);
  pdf.rect(0, 0, 210, 297, 'F');
  const bytes = Buffer.from(pdf.output('arraybuffer'));
  let catalogRequests = 0;
  let binaryRequests = 0;
  let downloads = 0;
  page.on('download', () => { downloads++; });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return route.abort();
    if (!url.pathname.startsWith('/api/files/clinical')) return route.continue();
    expect(route.request().headers().authorization).toBe('Bearer synthetic-owner-token');
    expect(url.searchParams.get('view')).toBe('published_lab_results');
    if (url.pathname.endsWith('/download')) {
      expect(url.searchParams.get('petId')).toBe('fixture_luna');
      binaryRequests++;
      return route.fulfill({ body: bytes, contentType: 'application/pdf' });
    }
    catalogRequests++;
    return route.fulfill({ json: { files: url.searchParams.get('petId') === 'fixture_luna' ? [{
      fileId: 'fixture_pdf', petId: 'fixture_luna', title: 'Hemograma ficticio', date: '2026-12-08',
      fileName: 'resultado-ficticio.pdf', mimeType: 'application/pdf',
    }] : [] } });
  });

  await page.goto('/tests/fixtures/published-lab-documents.html');
  await page.getByRole('button', { name: 'Documentos', exact: true }).click();
  await page.getByLabel('Origen').selectOption('zoovio_health');
  await page.getByRole('searchbox', { name: 'Buscar en documentos' }).fill('hemograma');
  const row = page.getByRole('article').filter({ hasText: 'Hemograma ficticio' });
  const openButton = row.getByRole('button', { name: 'Ver documento' });
  await expect(openButton).toBeVisible();
  expect(binaryRequests).toBe(0);
  await openButton.click();
  const viewer = page.getByRole('dialog', { name: 'Hemograma ficticio' });
  await expect(viewer.locator('canvas:visible')).toHaveCount(1);
  await expect(viewer.getByRole('link', { name: 'Descargar' })).toHaveAttribute('download', 'resultado-ficticio.pdf');
  expect(binaryRequests).toBe(1);
  expect(downloads).toBe(0);
  await page.keyboard.press('Escape');
  await expect(openButton).toBeFocused();

  await page.getByLabel('Perfil de mascota').selectOption('fixture_milo');
  await expect.poll(() => catalogRequests).toBe(2);
  await expect(row).toHaveCount(0);
  await expect(viewer).not.toBeVisible();
  expect(binaryRequests).toBe(1);
});
