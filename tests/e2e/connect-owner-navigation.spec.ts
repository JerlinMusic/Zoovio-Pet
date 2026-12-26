import { expect, test } from '@playwright/test';

test('owner Connect highlights the active destination and puts appointments next to chat', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const drawer = page.locator('#zoovioModuleDrawer');
  async function openMenu() {
    // In the desktop layout the navigation is docked and its toggle is
    // intentionally hidden. Wait for the demo's lazy workspace to mount.
    if ((page.viewportSize()?.width ?? 0) >= 1100) {
      await expect(drawer).toBeVisible();
      return;
    }
    const toggle = page.locator('#toggleModuleDrawerBtn');
    // The closing drawer remains painted briefly, but is already inactive.
    if (await toggle.getAttribute('aria-expanded') !== 'true') {
      await toggle.click();
    }
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(drawer.getByRole('searchbox')).toBeVisible();
  }
  await openMenu();
  const connect = drawer.getByRole('button', { name: 'Zoovio Connect', exact: true });
  await expect(connect).toContainText('Citas y reservas');
  await expect(connect.locator('svg.lucide-message-square')).toBeVisible();
  await connect.click();
  const reservationsTitle = page.locator('#appointmentsListTitle');
  await expect(reservationsTitle).toContainText('Mis citas y estado de reservas');
  await expect(reservationsTitle).toBeFocused();
  await openMenu();
  await drawer.getByRole('button', { name: 'Catálogo de servicios', exact: true }).click();
  await expect(page.locator('#serviceCatalogTitle')).toBeFocused();
  await openMenu();
  const catalog = drawer.getByRole('button', { name: 'Catálogo de servicios', exact: true });
  const appointments = drawer.getByRole('button', { name: /^Reservas y chat/ });
  await expect(catalog).toHaveAttribute('aria-current', 'page');
  await expect(appointments).not.toHaveAttribute('aria-current', 'page');
  await appointments.click();
  await expect(page.locator('#appointmentsListTitle')).toBeFocused();
  const chat = page.locator('.care-appointments-chat-slot').getByRole('heading', { name: 'Chat veterinaria' });
  await expect(chat).toBeVisible();
  const nextAction = page.locator('.care-next-action');
  await expect(nextAction.getByRole('button')).toHaveCount(1);
  await expect(nextAction.getByRole('link', { name: 'Cómo llegar' })).toHaveCount(0);
  const go = nextAction.getByRole('button');
  const name = (await go.innerText()).trim();
  await go.click();
  if (name === 'Buscar servicio') {
    await expect(page.locator('#careClinicSearchInput')).toBeFocused();
  } else {
    expect(name).toMatch(/^Ver (estado|cita)$/);
    await expect(page.locator('.care-appt-row:focus')).toHaveCount(1);
  }
  await expect(page.locator('#bookingsMapTitle')).toHaveCount(0);
  await expect(page.locator('.care-directory-list .care-clinic-card').first()).toBeVisible();
  // Fictional clinics intentionally do not open routes to a real address.
  await expect(page.locator('.care-directory-list').getByRole('link', { name: /Cómo llegar/ })).toHaveCount(0);
  await openMenu();
  await expect(drawer.getByRole('button', { name: /^Reservas y chat/ })).toHaveAttribute('aria-current', 'page');
  await drawer.locator('.module-drawer-group').filter({ hasText: 'Zoovio Connect · Atención' })
    .getByRole('button', { name: 'Tratamientos y dosis', exact: true }).click();
  await expect(page.locator('#medAdherenceTitle')).toBeFocused();
  await expect(page.locator('#unifiedCalendarTitle')).toHaveCount(0);
});

test('demo owner minimizes and restores the floating chat without leaving the workspace', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const dashboard = page.getByRole('heading', { name: 'Hola, aquí está tu resumen', exact: true });
  const launch = page.getByRole('button', { name: /^Abrir chat directo con veterinaria/ });
  const panel = page.getByRole('dialog', { name: 'Chat con veterinaria', exact: true });
  const draft = panel.getByRole('textbox', { name: 'Escribir mensaje directo' });
  await expect(dashboard).toBeVisible();
  const url = page.url();
  await launch.click();
  await expect(panel).toBeVisible();
  await panel.getByRole('button', { name: /Clínica Veterinaria Alba Demo/ }).first().click();
  await expect(panel.locator('.direct-chat-conv-header')).toContainText('Clínica Veterinaria Alba Demo');
  await expect(dashboard).toBeVisible();
  await expect(page.locator('#appointmentsListTitle')).toHaveCount(0);
  await draft.fill('Borrador ficticio de prueba');
  await panel.getByRole('button', { name: 'Minimizar chat con veterinaria', exact: true }).click();
  await expect(panel).not.toBeVisible();
  await expect(launch).toBeFocused();
  await launch.click();
  await expect(draft).toHaveValue('Borrador ficticio de prueba');
  await expect(panel.locator('.direct-chat-conv-header')).toContainText('Clínica Veterinaria Alba Demo');
  await expect(page).toHaveURL(url);
});
