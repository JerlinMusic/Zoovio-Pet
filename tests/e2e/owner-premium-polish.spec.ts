import { expect, test } from '@playwright/test';

test('health overview visibly follows the active pet and keeps one primary action', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Hola, aquí está tu resumen', exact: true })).toBeVisible();
  const context = page.locator('.zpw-active-pet');
  await expect(context).toContainText('Luna Demo');
  await expect(context.getByText('Perfil activo', { exact: true })).toBeVisible();
  const actions = page.getByRole('group', { name: 'Acciones de salud' });
  await expect(actions.getByRole('button')).toHaveCount(1);
  await expect(actions.getByRole('button', { name: 'Preparar consulta', exact: true })).not.toHaveClass(/\balt\b/);
  await expect(page.locator('.zp-dashboard .zaw-task-list .pp-btn:not(.alt)')).toHaveCount(0);

  const pets = page.getByRole('region', { name: 'Mis mascotas (2)' });
  await pets.locator('.zp-list-row').filter({ hasText: 'Milo Demo' }).getByRole('button', { name: 'Cambiar', exact: true }).click();
  await expect(context).toContainText('Milo Demo');
  await expect(context).not.toContainText('Luna Demo');
  await expect(pets.locator('.zpw-active-pet-chip')).toHaveCount(1);
  await expect(pets.locator('.zp-list-row').filter({ hasText: 'Milo Demo' }).getByText('Activa', { exact: true })).toBeVisible();
});

test('allergy information matches the vaccination card without becoming a button', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  const health = page.getByRole('region', { name: 'Ficha sanitaria inteligente' });
  const allergy = health.locator('.zds-health-fact--static');
  const vaccination = health.getByRole('button', { name: /^Vacunación/ });

  await expect(allergy).toContainText('Alergias y antecedentes');
  for (const dark of [false, true]) {
    if (dark) await page.locator('#themeToggleBtn').click();
    await expect(vaccination).toBeVisible();
    await expect.poll(async () => {
      const style = (el: Element) => {
        const css = getComputedStyle(el);
        return [css.backgroundImage, css.borderTopColor, css.borderRadius];
      };
      const left = await allergy.evaluate(style);
      const right = await vaccination.evaluate(style);
      return left[0] !== 'none' && left.every((value, i) => value === right[i]);
    }).toBe(true);
    await expect(allergy).toHaveCSS('cursor', 'default');
    await expect(health.getByRole('button', { name: /^Alergias y antecedentes/ })).toHaveCount(0);
  }
});
