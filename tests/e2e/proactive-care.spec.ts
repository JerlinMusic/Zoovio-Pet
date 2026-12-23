import { expect, test } from '@playwright/test';

test('Proactive Care: operational panel is visible without disrupting existing journeys', async ({page})=>{
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  const panel=page.getByRole('region',{name:'Seguimiento operativo'});
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('Acciones basadas en registros autorizados');
  await expect(page.getByRole('region',{name:'Agenda de atención'})).toBeVisible();
  await page.locator('#demoSwitchOwnerBtn').click();
  const today=page.getByRole('region',{name:'Tu día con tu mascota'});
  await expect(today).toBeVisible();
  await expect(today.getByRole('button',{name:/Consultar 1 tratamiento activo/})).toBeVisible();
  await today.getByRole('button',{name:'Ver calendario'}).click();
  await expect(page.locator('#zpCalendarTitle')).toBeVisible();
  const geometry=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth}));
  expect(geometry.scroll).toBeLessThanOrEqual(geometry.width+1);
});
