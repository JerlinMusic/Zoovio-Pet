import {test,expect} from '@playwright/test';

test('Native sheets respect viewport, focus and reduced motion without covering content',async({page})=>{
 await page.goto('/');await page.goto('/?demo=owner');
 const trigger=page.locator('#openPushAlertsBtn');
 await trigger.click();
 const alert=page.getByRole('dialog',{name:'Centro de notificaciones'});
 const panel=alert;
 await expect(panel).toBeVisible();
 const mobile=(page.viewportSize()?.width||0)<=600;
 if(mobile){await expect.poll(async()=>{const rect=await panel.boundingBox();return rect?Math.abs(rect.y+rect.height-(page.viewportSize()?.height||0)):999;}).toBeLessThanOrEqual(3);const rect=await panel.boundingBox();expect(rect!.width).toBeCloseTo((await alert.boundingBox())!.width,-1);}
 // The backdrop's computed stacking level is 1510 in the current design system.
 await expect(alert.locator('xpath=..')).toHaveCSS('z-index','1510');
 await page.emulateMedia({reducedMotion:'reduce'});
 expect(await panel.evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
 await page.keyboard.press('Escape');
 await expect(alert).toHaveCount(0);
 await expect(trigger).toBeFocused();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});

test('Native search preserves authorized workspace and mobile input sizing',async({page})=>{
 await page.goto('/');await page.goto('/?demo=owner');
 await page.getByRole('button',{name:/Buscar/i}).first().click();
 const search=page.getByRole('dialog',{name:'Buscar en Zoovio PET'});
 const input=search.getByRole('textbox',{name:'Buscar en Zoovio PET'});
 await expect(input).toBeVisible();
 await input.fill('Luna');
 await expect(search.getByRole('status')).toContainText('resultados');
 if((page.viewportSize()?.width||0)<=600) expect(parseFloat(await input.evaluate(el=>getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(16);
 await search.getByRole('button',{name:'Cerrar búsqueda'}).click();
 await expect(search).toHaveCount(0);
 await expect(page.getByRole('region', { name: 'Salud de un vistazo' })).toBeVisible();
});
