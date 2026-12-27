import {test,expect} from '@playwright/test';
test('Access profile selection is immediate, isolated and preserves the form', async ({page}) => {
  await page.goto('/acceso');
  const owner = page.locator('#loginRoleOwner');
  const vet = page.locator('#loginRoleVet');
  const email = page.locator('#gateEmailInput');
  const password = page.locator('#gatePasswordInput');
  await expect(owner).toHaveAttribute('aria-checked','true');
  await email.fill('pilot-example@example.invalid');
  await password.fill('test-only-not-a-real-password');
  for (let i=0;i<4;i++) {
    await vet.click();
    await expect(vet).toHaveAttribute('aria-checked','true');
    await expect(email).toHaveAttribute('placeholder','contacto@clinicaveterinaria.com');
    await owner.click();
    await expect(owner).toHaveAttribute('aria-checked','true');
    await expect(email).toHaveAttribute('placeholder','nombre@correo.com');
  }
  await expect(email).toHaveValue('pilot-example@example.invalid');
  await expect(password).toHaveValue('test-only-not-a-real-password');
  await expect(page.locator('main.zoovio-workspace-main')).toHaveCount(0);
  await vet.focus();
  await page.keyboard.press('Space');
  await expect(vet).toHaveAttribute('aria-checked','true');
  await expect(owner).toHaveAttribute('aria-checked','false');
});
