import { expect, test } from '@playwright/test';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`clinic confirmation preserves status text and only animates accepted transitions (${reducedMotion})`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.route('**/*', (route) => {
      const host = new URL(route.request().url()).hostname;
      return host === '127.0.0.1' || host === 'localhost' ? route.continue() : route.abort();
    });
    await page.clock.setFixedTime(new Date('2026-12-07T12:00:00Z'));
    await page.goto('/');
    await page.locator('#launchOwnerDemoBtn').click();
    const shortcuts = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
    await shortcuts.getByRole('button', { name: /^Citas y chat con la clínica/ }).click();
    const catalog = page.locator('[aria-labelledby="serviceCatalogTitle"]');
    const reason = 'Cita sintética para comprobar su confirmación';
    const generalConsult = catalog.locator('button.care-service-item').filter({ hasText: 'Consulta médica general' });
    if (await generalConsult.getAttribute('aria-pressed') !== 'true') await generalConsult.click();
    await catalog.getByLabel('Motivo / detalle de la reserva').fill(reason);
    await catalog.getByRole('radiogroup', { name: 'Horarios disponibles' })
      .getByRole('button', { name: /\bLibre\b/ }).first().click();
    await catalog.getByRole('button', { name: 'Solicitar cita', exact: true }).click();
    await expect(page.getByRole('article').filter({ hasText: reason })).toContainText('Pendiente por confirmar');

    await page.locator('#demoSwitchVetBtn').click();
    const queue = page.getByRole('region', { name: 'Agenda de atención' });
    const appointment = queue.getByRole('article').filter({ hasText: reason });
    const status = appointment.locator('.zt-status-badge');
    await expect(status).toHaveText('Pendiente por confirmar');
    await expect(queue.locator('[data-confirmation-motion]')).toHaveCount(0);

    await page.evaluate(() => {
      document.documentElement.dataset.confirmationChecks = '0';
      document.addEventListener('animationstart', (event) => {
        if (!(event.target instanceof Element) || !event.target.closest('[data-confirmation-motion]')) return;
        const entry = document.documentElement.dataset;
        entry.confirmationChecks = String(Number(entry.confirmationChecks) + 1);
      });
    });

    await appointment.getByRole('button', { name: 'Confirmar', exact: true }).click();
    await expect(status).toHaveText('Confirmada');
    await expect(status.locator('svg')).toHaveAttribute('aria-hidden', 'true');
    const count = reducedMotion === 'reduce' ? '0' : '1';
    await expect(page.locator('html')).toHaveAttribute('data-confirmation-checks', count);
    await expect(queue.locator('[data-confirmation-motion]')).toHaveCount(0);
    await queue.getByRole('button', { name: 'Abrir agenda', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Agenda profesional', exact: true })).toBeVisible();
    await expect(page.locator('[data-confirmation-motion]')).toHaveCount(0);
    await expect(page.locator('html')).toHaveAttribute('data-confirmation-checks', count);
  });
}
