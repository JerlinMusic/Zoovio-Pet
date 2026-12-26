import {test,expect} from '@playwright/test';
test('Alertas por perfil, preferencias predeterminadas y expediente desplegado',async({page})=>{
 await page.goto('/'); await page.locator('#launchOwnerDemoBtn').click();
 await page.locator('#openPushAlertsBtn').click();
 const dialog=page.getByRole('dialog',{name:'Centro de notificaciones'});
 await expect(dialog.getByText('Notificaciones de tus mascotas')).toBeVisible();
 const enabled=dialog.getByRole('checkbox',{name:'Notificaciones activas'});
 await expect(enabled).toBeChecked();await enabled.uncheck();await expect(enabled).not.toBeChecked();
 await dialog.getByRole('button',{name:'Cerrar panel de notificaciones'}).click();
 await page.locator('#openPushAlertsBtn').click();await expect(enabled).not.toBeChecked();
 await dialog.getByRole('button',{name:'Cerrar panel de notificaciones'}).click();
 const drawer=page.locator('#zoovioModuleDrawer');
 if(!await drawer.isVisible())await page.locator('#toggleModuleDrawerBtn').click();
 await expect(drawer.getByRole('button',{name:'Zoovio Health',exact:true})).toHaveCount(0);
 const miMascota=drawer.getByRole('button',{name:'Mi mascota',exact:true});
 if(await miMascota.getAttribute('aria-expanded')!=='true')await miMascota.click();
 await drawer.getByRole('button',{name:'Historial de salud',exact:true}).click();
 await expect(page.locator('.zws-health-more')).toHaveAttribute('open','');
 await page.locator('#demoSwitchVetBtn').click();await page.locator('#openPushAlertsBtn').click();
 await expect(dialog.getByText('Notificaciones de la clínica')).toBeVisible();await expect(enabled).toBeChecked();
 await expect(dialog.getByText('Notificaciones de tus mascotas')).toHaveCount(0);
});

test('Smart Experience filters, read receipts and clear empty states',async({page})=>{
 await page.goto('/');await page.locator('#launchOwnerDemoBtn').click();
 await page.locator('#openPushAlertsBtn').click();
 const dialog=page.getByRole('dialog',{name:'Centro de notificaciones'});
 const filters=dialog.getByRole('group',{name:'Filtrar notificaciones'});
 await filters.getByRole('button',{name:'Citas',exact:true}).click();
 await expect(filters.getByRole('button',{name:'Citas',exact:true})).toHaveAttribute('aria-pressed','true');
 const rows=dialog.locator('.zse-feed-row');
 await expect(rows.first()).toBeVisible();
 const mark=rows.first().getByRole('button',{name:/Marcar como leído/});
 if(await mark.count()){await mark.click();await expect(rows.first()).toHaveAttribute('data-unread','false');}
 await filters.getByRole('button',{name:'Salud y alertas',exact:true}).click();
 await expect(rows.first()).toBeVisible();
 await expect(dialog.getByLabel('Recordatorios de vacunas',{exact:true})).toBeVisible();
 await dialog.getByLabel('Recordatorios de vacunas',{exact:true}).uncheck();
 await expect(dialog.getByText('No hay avisos en esta categoría')).toBeVisible();
 await dialog.getByRole('button',{name:'Ver todas',exact:true}).click();
 await expect(filters.getByRole('button',{name:'Todas',exact:true})).toHaveAttribute('aria-pressed','true');
 await dialog.getByRole('button',{name:'Cerrar panel de notificaciones'}).click();
 await page.locator('#openPushAlertsBtn').click();
 await filters.getByRole('button',{name:'Citas',exact:true}).click();
 await expect(rows.first()).toBeVisible();
});

test('Las alertas de ambos perfiles se leen sin desbordar en claro y oscuro', async ({ page }) => {
 await page.goto('/');
 await page.locator('#launchOwnerDemoBtn').click();
 for (const mode of ['owner', 'vet'] as const) {
  if (mode === 'vet') {
   await page.locator('#demoSwitchVetBtn').click();
   await page.locator('#themeToggleBtn').click();
  }
  await page.locator('#openPushAlertsBtn').click();
  const dialog = page.getByRole('dialog', { name: 'Centro de notificaciones' });
  await expect(dialog.getByRole('heading', { name: mode === 'owner' ? 'Notificaciones de tus mascotas' : 'Notificaciones de la clínica' })).toBeVisible();
  const row = dialog.locator('.zse-feed-row').first();
  await expect(row.getByRole('button', { name: /^Abrir / })).toHaveText('Abrir');
  await expect(dialog.locator('.zse-inbox-count')).toContainText(/aviso.*leer/);
  if (mode === 'vet') await expect(dialog.locator('.zse-status-priority').first()).toHaveText('Prioritaria');
  const fits = await row.evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
  expect(fits).toBe(true);
  await dialog.getByRole('button', { name: 'Cerrar panel de notificaciones' }).click();
 }
});
