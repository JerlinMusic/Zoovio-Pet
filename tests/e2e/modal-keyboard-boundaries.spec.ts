import { expect, test } from '@playwright/test';

for (const profile of ['Owner', 'Vet']) {
  test(`${profile} demo alert dialog owns the keyboard until it closes`, async ({ page }) => {
    await page.goto('/');
    await page.locator(`#launch${profile}DemoBtn`).click();
    const trigger = page.locator('#openPushAlertsBtn');
    await trigger.click();
    const alerts = page.getByRole('dialog', { name: 'Centro de notificaciones' });
    const search = page.getByRole('dialog', { name: profile === 'Vet' ? 'Buscar en Zoovio Vet' : 'Buscar en Zoovio PET' });
    const close = alerts.getByRole('button', { name: 'Cerrar panel de notificaciones' });
    await expect(close).toBeFocused();
    await close.press('Control+k');
    await expect(alerts).toBeVisible();
    await expect(search).toHaveCount(0);
    await expect(close).toBeFocused();

    if (profile === 'Owner') {
      const summary = alerts.locator('details > summary').filter({ hasText: 'Preferencias de recordatorios (demo)' });
      await close.press('Shift+Tab');
      await expect.poll(() => alerts.evaluate(dialog => dialog.contains(document.activeElement))).toBe(true);
      await summary.focus();
      await expect(summary).toBeFocused();
      const vaccines = alerts.getByLabel('Recordatorios de vacunas', { exact: true });
      await expect(vaccines).toBeVisible();
      for (let step = 0; step < 8 && !(await vaccines.evaluate(el => el === document.activeElement)); step++) {
        await page.keyboard.press('Tab');
      }
      await expect(vaccines).toBeFocused();
    }

    await page.keyboard.press('Escape');
    await expect(alerts).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await trigger.press('Control+k');
    await expect(search.getByRole('textbox')).toBeFocused();
  });
}
