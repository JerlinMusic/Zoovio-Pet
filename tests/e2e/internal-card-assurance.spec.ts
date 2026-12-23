import fs from 'node:fs';
import { test, expect } from '@playwright/test';

const css=fs.readFileSync('src/index.css','utf8').replace('@import "tailwindcss";','')+'\n'+fs.readFileSync('src/premium-ui.css','utf8');
const tiles=['zp-quick-tile','zp-kpi-card','zv-vet-kpi-card','zds-health-fact','zp-list-row','zp-pet-card','pet-overview-card','care-clinic-card','care-service-item','care-nearby-service-item','care-event-item','zh-summary-card','zh-list-row','zv-vet-kardex-row','pilot-kpi-card','pilot-admin-row-card','direct-chat-thread-row','zaw-task-row'];
const fixture='<main class="zoovio-main"><section class="card" id="outer"><h2>Resumen de salud</h2><div class="card" id="nested">'+tiles.map((c,i)=>'<button type="button" class="'+c+'" id="tile'+i+'" style="display:block;margin:8px;min-height:36px;border-style:solid">Tarjeta '+i+'</button>').join('')+'<div class="zds-health-fact zds-health-fact--static" id="static">Alergias y antecedentes</div><div class="zh-summary-card is-attention" id="critical">Alerta</div><div class="care-clinic-card" id="group"><button type="button" class="care-service-item" id="child">Servicio</button></div><button type="button" class="zds-health-fact" id="disabled" disabled>No disponible</button></div></section></main>';

for(const theme of ['light','dark']) {
 test('Only actionable inner cards lift and their clinical status stays readable '+theme, async({page})=>{
  await page.setContent('<html class="'+(theme==='dark'?'dark':'')+'"><style>'+css+'</style>'+fixture+'</html>');
  const snap=(selector:string)=>page.locator(selector).evaluate(el=>{const s=getComputedStyle(el);return [s.backgroundColor,s.borderTopColor,s.transform]});
  const parent=await snap('#outer'), nested=await snap('#nested');
  for(let i=0;i<tiles.length;i++){
   const selector='#tile'+i;
   await page.mouse.move(0,0);
   await page.locator(selector).hover();
   await expect.poll(async()=> (await snap(selector))[2]).toBe('matrix(1, 0, 0, 1, 0, -1)');
   expect(await snap('#outer')).toEqual(parent);
   expect(await snap('#nested')).toEqual(nested);
  }
  const group=await snap('#group');
  await page.locator('#child').hover();
  expect(await snap('#group')).toEqual(group);
  for(const selector of ['#static','#critical','#disabled']){
   await page.mouse.move(0,0);
   const before=await snap(selector);
   await page.locator(selector).hover();
   expect(await snap(selector)).toEqual(before);
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.mouse.move(0,0);
  const reduced=await snap('#tile3');
  await page.locator('#tile3').hover();
  await expect(page.locator('#tile3')).toHaveCSS('transition-duration','0s');
  const after=await snap('#tile3');
  expect(after[0]).toBe(reduced[0]);
  expect(after[1]).not.toBe(reduced[1]);
  expect(after[2]).toBe(reduced[2]);
 });
}

test('Touch input does not leave a hover surface',async({browser})=>{
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 try {
  const page=await context.newPage();
  await page.setContent('<style>'+css+'</style>'+fixture);
  const tile=page.locator('#tile0');
  const before=await tile.evaluate(e=>getComputedStyle(e).backgroundColor);
  await tile.tap();
  await expect(tile).toHaveCSS('background-color',before);
 } finally {await context.close();}
});

test('Owner and clinic demo entry and service health are available',async({page,request})=>{
 const response=await request.get('/api/health');
 expect(response.ok()).toBe(true);
 expect((await response.json()).ok).toBe(true);
 for(const id of ['#launchOwnerDemoBtn','#launchVetDemoBtn']){
  await page.goto('/');
  await page.locator(id).click();
  await expect(page.locator('main.zoovio-main')).toBeVisible();
  await expect(page.locator('#demoExitBtn')).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2)).toBe(true);
  await page.locator('#demoExitBtn').click();
 }
});

test('the health summary visually separates static allergies from actionable vaccination', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Demo Propietario', exact: true }).click();
  const card = page.getByRole('region', { name: 'Ficha sanitaria inteligente' });
  const stationary = card.locator('.zds-health-fact--static');
  const vaccination = card.getByRole('button', { name: /Vacunación/ });
  await expect(stationary).toContainText('Alergias y antecedentes');
  const initialBorder = await stationary.evaluate(el => getComputedStyle(el).borderTopColor);
  await stationary.hover();
  await expect(stationary).toHaveCSS('transform', 'none');
  await expect(stationary).toHaveCSS('border-top-color', initialBorder);
  await vaccination.hover();
  await expect(vaccination).toHaveCSS('transform', 'matrix(1, 0, 0, 1, 0, -1)');
  await expect(stationary).toHaveCSS('transform', 'none');
});
