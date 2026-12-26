import { expect, test } from '@playwright/test';
import { jsPDF } from 'jspdf';

const pdf = new jsPDF();
pdf.setFillColor(191, 18, 48);
pdf.rect(0, 0, 210, 297, 'F');
pdf.addPage();
pdf.setFillColor(15, 117, 49);
pdf.rect(0, 0, 210, 297, 'F');
const fakePdf = { name: 'soporte-prueba.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf.output('arraybuffer')) };
const openPdfCanvas = (dialog: ReturnType<import('@playwright/test').Page['getByRole']>) => dialog.locator('canvas:visible');

test.beforeEach(async ({ page }) => {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    return ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort();
  });
});

test('owner sees a real multi-page PDF before and after saving it privately', async ({ page }) => {
  let releaseRenderer!: () => void;
  const renderAllowed = new Promise<void>(resolve => { releaseRenderer = resolve; });
  let rendererRequests = 0;
  await page.route('**/*PdfDocumentCanvas*', async route => {
    rendererRequests++;
    await renderAllowed;
    await route.continue();
  });
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(page.getByRole('heading', { name: 'Luna Demo', level: 1 })).toBeVisible();
  const drawer = page.locator('#zoovioModuleDrawer');
  if ((page.viewportSize()?.width || 0) < 1100) await page.locator('#toggleModuleDrawerBtn').click();
  await drawer.getByRole('button', { name: 'Zoovio Pet', exact: true }).click();
  if ((page.viewportSize()?.width || 0) < 1100 && await page.locator('#toggleModuleDrawerBtn').getAttribute('aria-expanded') !== 'true') {
    await page.locator('#toggleModuleDrawerBtn').click();
  }
  const group = drawer.getByRole('button', { name: 'Documentos', exact: true });
  if (await group.getAttribute('aria-expanded') !== 'true') await group.click();
  await drawer.getByRole('button', { name: /Bóveda.*seguros|Documentos.*privacidad/i }).click();
  const vault = page.locator('.zws-vault-upload');
  await vault.locator('summary').first().click();
  await vault.locator('input[type=file]').setInputFiles(fakePdf);
  const viewDraft = vault.getByRole('button', { name: 'Ver documento: soporte-prueba.pdf' });
  const downloads: string[] = [];
  page.on('download', d => downloads.push(d.suggestedFilename()));
  const url = page.url();
  expect(rendererRequests).toBe(0);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await viewDraft.click();
  const draftViewer = page.getByRole('dialog', { name: fakePdf.name });
  const frame = draftViewer.locator('.zv-pdf-stage');
  let loadingBox: Awaited<ReturnType<typeof frame.boundingBox>>;
  try {
    await expect(draftViewer).toBeVisible();
    await expect(draftViewer.getByText('Preparando visor de PDF…')).toBeVisible();
    await expect(draftViewer.getByRole('button', { name: 'Cerrar vista previa' })).toBeFocused();
    await expect(draftViewer.getByRole('button', { name: 'Imprimir' })).toBeDisabled();
    await expect(draftViewer.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
    await expect(draftViewer.locator('.zds-document-dialog')).toHaveCSS('animation-name', 'none');
    await expect.poll(() => rendererRequests).toBeGreaterThan(0);
    await page.keyboard.press('Escape');
    await expect(draftViewer).not.toBeVisible();
    await expect(viewDraft).toBeFocused();
    await viewDraft.click();
    await expect(draftViewer.getByText('Preparando visor de PDF…')).toBeVisible();
    loadingBox = await frame.boundingBox();
  } finally {
    releaseRenderer();
  }
  const canvas = openPdfCanvas(draftViewer);
  const sample = () => canvas.evaluate((el: HTMLCanvasElement) => [...el.getContext('2d')!.getImageData(40, 40, 1, 1).data]);
  await expect.poll(async () => (await sample()).every((v, i) => Math.abs(v - [191, 18, 48, 255][i]) <= 2)).toBe(true);
  expect(await frame.boundingBox()).toEqual(loadingBox!);
  await expect(draftViewer.getByRole('button', { name: 'Imprimir' })).toBeEnabled();
  await draftViewer.getByRole('button', { name: 'Siguiente' }).click();
  await expect(draftViewer.getByText('Página 2 de 2')).toBeVisible();
  await expect.poll(async () => (await sample()).every((v, i) => Math.abs(v - [15, 117, 49, 255][i]) <= 2)).toBe(true);
  await expect(draftViewer.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  await draftViewer.getByRole('button', { name: 'Ampliar PDF' }).click();
  await expect(draftViewer.getByLabel('Página ampliada desplazable')).toHaveJSProperty('tabIndex', 0);
  expect(downloads).toEqual([]);
  await expect(page).toHaveURL(url);
  await page.keyboard.press('Escape');
  await expect(draftViewer).not.toBeVisible();
  await expect(viewDraft).toBeFocused();
  await vault.getByRole('textbox', { name: /Nombre del documento/ }).fill('Soporte ficticio del visor');
  await vault.getByRole('button', { name: 'Guardar en bóveda privada' }).click();
  await page.locator('article').filter({ hasText: 'Soporte ficticio del visor' }).getByRole('button', { name: 'Ver documento' }).click();
  const saved = page.getByRole('dialog', { name: 'Soporte ficticio del visor' });
  await expect(openPdfCanvas(saved)).toBeVisible();
  await page.evaluate(() => {
    window.print = () => {
      document.documentElement.dataset.documentPrintPages = String(document.querySelectorAll('.zv-document-print img').length);
      window.dispatchEvent(new Event('afterprint'));
    };
  });
  await saved.getByRole('button', { name: 'Imprimir' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-document-print-pages', '2');
  await expect(saved.getByRole('button', { name: 'Imprimir' })).toBeEnabled();
  const [download] = await Promise.all([page.waitForEvent('download'), saved.getByRole('link', { name: 'Descargar' }).click()]);
  expect(download.suggestedFilename()).toBe(fakePdf.name);
  const dialogRect = await saved.locator('.zds-document-dialog').boundingBox();
  expect(dialogRect && dialogRect.x + dialogRect.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});

test('clinic previews the uploaded laboratory file and reopens it from a saved order', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
  const context = page.locator('.zds-clinical-context');
  const patient = context.getByLabel('Cambiar paciente');
  await patient.selectOption('demo_pet_luna');
  await context.getByRole('navigation', { name: 'Herramientas del paciente' })
    .getByRole('button', { name: 'Exámenes', exact: true }).click();
  const form = page.locator('form.zv-vet-form-card').filter({ has: page.getByRole('button', { name: 'Guardar orden de laboratorio' }) });
  await expect(form).toBeVisible();
  await form.getByLabel('Nombre de la orden').fill('Informe de laboratorio sintético');
  await form.locator('input[type=file]').setInputFiles(fakePdf);
  const draft = form.getByRole('button', { name: 'Ver adjunto: soporte-prueba.pdf' });
  await draft.click();
  const viewer = page.getByRole('dialog', { name: fakePdf.name });
  await expect(openPdfCanvas(viewer)).toBeVisible();
  await viewer.getByRole('button', { name: 'Cerrar vista previa' }).click();
  await expect(draft).toBeFocused();
  await form.getByRole('button', { name: 'Guardar orden de laboratorio' }).click();
  const row = page.locator('article').filter({ hasText: 'Informe de laboratorio sintético' });
  await row.getByRole('button', { name: 'Ver adjunto: soporte-prueba.pdf' }).click();
  await expect(openPdfCanvas(viewer)).toBeVisible();
  await expect(viewer.getByRole('link', { name: 'Descargar' })).toBeVisible();
  await expect(viewer.getByRole('button', { name: 'Imprimir' })).toBeVisible();
});

test('clinic can read an issued certificate without exporting it first', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Veterinaria', exact: true }).click();
  await page.locator('.zds-clinical-context').getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  const drawer = page.locator('#zoovioModuleDrawer');
  const toggleDrawer = page.locator('#toggleModuleDrawerBtn');
  if ((page.viewportSize()?.width || 0) < 1100 && await toggleDrawer.getAttribute('aria-expanded') !== 'true') await toggleDrawer.click();
  const clinica = drawer.getByRole('button', { name: 'Clínica', exact: true });
  if (await clinica.getAttribute('aria-expanded') !== 'true') await clinica.click();
  await drawer.getByRole('button', { name: 'Equipo y sedes', exact: true }).click();
  await page.getByRole('navigation', { name: 'Secciones relacionadas' })
    .getByRole('button', { name: 'Documentos legales', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Certificados clínicos veterinarios' })).toBeVisible();
  await page.getByLabel('Matrícula / Registro profesional').fill('DEMO-000');
  await page.getByRole('button', { name: 'Emitir certificado verificable' }).click();
  await page.getByRole('button', { name: /^Ver certificado:/ }).first().click();
  const viewer = page.locator('dialog.zv-document-overlay[open]');
  await expect(openPdfCanvas(viewer)).toBeVisible();
  await expect(viewer.getByRole('link', { name: 'Descargar' })).toHaveAttribute('download', /\.pdf$/);
});
