import {test,expect} from '@playwright/test';
test('Public entry is private and demo switching never exposes admin controls',async({page})=>{
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'La salud de tu mascota, organizada y segura'})).toBeVisible();
 await expect(page.locator('main.zoovio-workspace-main')).toHaveCount(0);
 await page.locator('#launchOwnerDemoBtn').click();
 await expect(page.getByRole('heading',{name:'Hola, aquí está tu resumen'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Zoovio Admin',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Veterinaria Demo',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Agenda de atención'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Zoovio Admin',exact:true})).toHaveCount(0);
 await page.locator('#demoExitBtn').click();
 await expect(page.getByRole('heading',{name:'La salud de tu mascota, organizada y segura'})).toBeVisible();
});
test('Owner demo remains readable on narrow screens, with keyboard focus and no full-page overflow',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 await page.goto('/');
 await page.locator('#launchOwnerDemoBtn').click();
 await expect(page.getByRole('heading',{name:'Hola, aquí está tu resumen'})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
 await page.locator('#headerContextualSearchBtn').click();
 const dialog=page.getByRole('dialog',{name:'Buscar en Zoovio PET'});
 await expect(dialog).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('#headerContextualSearchBtn')).toBeFocused();
});
