import {test,expect} from '@playwright/test';

test('Signature surfaces, bento hierarchy and responsive controls',async({page})=>{
 await page.goto('/');await page.locator('#launchOwnerDemoBtn').click();
 const grid=page.locator('.zsig-bento-owner');
 await expect(grid).toBeVisible();
 await expect(grid.locator('.zp-kpi-card')).toHaveCount(4);
 await expect(grid.locator('.zsig-kpi-emphasis')).toHaveCount(2);
 const widths=await grid.locator('.zp-kpi-card').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().width));
 if((page.viewportSize()?.width||0)>=1200)expect(widths[0]).toBeGreaterThan(widths[3]);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2)).toBe(true);
 await page.locator('#openPushAlertsBtn').click();
 const modal=page.getByRole('dialog',{name:'Centro de notificaciones'});
 await expect(modal.locator('.zsig-modal-surface')).toBeVisible();
 await page.emulateMedia({reducedMotion:'reduce'});
 expect(await modal.locator('.zsig-modal-surface').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
 await modal.getByRole('button',{name:'Cerrar panel de notificaciones'}).click();
 await page.locator('#demoSwitchVetBtn').click();
 await expect(page.locator('.zsig-bento-clinic')).toBeVisible();
 await expect(page.getByText('Indicadores de gestión clínica',{exact:true})).toBeVisible();
 await expect(page.locator('.zsig-bento-clinic').locator('xpath=..')).toHaveAttribute('open','');
});

test('Signature clinical focus preserves form and patient across stages',async({page})=>{
 await page.goto('/');await page.locator('#launchVetDemoBtn').click();
 await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
 await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
 const form=page.locator('.zsig-consult-focus');
 await expect(form).toBeVisible();
 await expect(form.getByLabel('Paciente activo')).toBeVisible();
 const title=form.getByLabel(/Título clínico de la consulta/);
 await title.fill('Consulta de prueba Signature');
 await expect(form.getByLabel('Paciente activo').getByRole('status')).toContainText('No publicado');
 const steps=form.getByRole('navigation',{name:'Etapas de consulta'});
 await steps.getByRole('button').nth(1).click();
 await expect(form.locator('.zsig-stage-indicator')).toHaveText('Etapa 2 de 4');
 await steps.getByRole('button').first().click();
 await expect(title).toHaveValue('Consulta de prueba Signature');
});
