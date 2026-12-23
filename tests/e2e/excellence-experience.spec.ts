import { test, expect } from '@playwright/test';

test('Excellence search handles accent, empty results and keyboard without leaving the workspace', async ({page})=>{
 await page.goto('/');
 await page.locator('#launchOwnerDemoBtn').click();
 await page.locator('#headerContextualSearchBtn').click();
 const dialog=page.getByRole('dialog',{name:'Buscar en Zoovio PET'});
 const input=dialog.getByRole('textbox',{name:'Buscar en Zoovio PET'});
 await input.fill('LÚNA');
 await expect(dialog.locator('.zds-search-result').first()).toBeVisible();
 await input.fill('zzznomatch987');
 await expect(dialog.getByRole('status')).toContainText('0 resultados');
 await expect(dialog.getByText('No encontramos coincidencias.')).toBeVisible();
 await input.fill('Luna');
 await input.press('ArrowDown');
 await expect(dialog.locator('.zds-search-result').first()).toBeFocused();
 await page.keyboard.press('Escape');
 await expect(dialog).toHaveCount(0);
 await expect(page.locator('#zpDashboardTitle')).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
});
