import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

async function assertTextInside(page: Page, selector: string) {
  const violations = await page.locator(selector).evaluateAll(cards => {
    const failures: string[] = [];
    for (const card of cards) {
      const bounds = card.getBoundingClientRect();
      if (!bounds.width || !bounds.height) continue;
      const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (!node.textContent?.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(node);
        for (const rect of range.getClientRects()) {
          if (rect.width > 0 && (rect.left < bounds.left - 1 || rect.right > bounds.right + 1)) {
            failures.push(node.textContent.trim());
            break;
          }
        }
      }
    }
    return failures;
  });
  expect(violations, 'Every rendered line must remain inside its own card').toEqual([]);
}

const css = fs.readFileSync('src/index.css', 'utf8').replace('@import "tailwindcss";', '') + '\n' +
  fs.readFileSync('src/premium-ui.css', 'utf8');

test('Pet management: four pets and long profile data stay inside every card', async ({page}) => {
  // Exact card structure and styles, with synthetic data to reproduce four columns even in demo.
  const data = [
    ['Luna', 'Perro · Mestizo · Hembra', 'Estado: Activo · Completitud 47%'],
    ['Koko', 'Otro · Conejo Belier · Macho', 'Estado: Activo · Completitud 65%'],
    ['Milo', 'Gato · Tabby Europeo · Macho', 'Estado: Activo · Completitud 79%'],
    ['Luna de nombre extraordinariamente largo', 'Perro · LabradorMestizoDeNombreExtraordinariamenteLargo · Hembra', 'Estado: Activo · Completitud 73%'],
  ];
  const cards = data.map(([name, desc, meta], i) => '<article class="zp-pet-card'+(i===0?' is-selected':'')+'"><div class="zp-pet-card-top"><span class="zp-pet-card-fallback">L</span><div class="zp-pet-card-info"><strong>'+name+'</strong><span class="muted">'+desc+'</span><span class="zp-meta-line tabular-nums">'+meta+'</span></div></div><div class="controls"><button class="pp-btn">'+(i===0?'Mascota activa':'Seleccionar')+'</button></div></article>').join('');
  await page.setContent('<html><style>'+css+'</style><body><main class="zoovio-main" style="margin:0;padding:12px;max-width:none"><section class="card" style="max-width:1007px;margin:auto"><div class="zp-pets-grid">'+cards+'</div></section></main></body></html>');
  for (const theme of ['light','dark']) {
    await page.locator('html').evaluate((el, value)=>el.classList.toggle('dark', value==='dark'),theme);
    for (const width of [1440,1280,1024,768,390,320]) {
      await page.setViewportSize({width,height:850});
      await expect(page.locator('.zp-pet-card')).toHaveCount(4);
      await assertTextInside(page,'.zp-pet-card');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  }
});

test('Clinical legend fits a narrow panel without hiding its category label', async({page})=>{
  await page.setContent('<style>'+css+'</style><main class="zoovio-main" style="margin:0;padding:0"><section class="card timeline-section" style="width:215px;max-width:100%;box-sizing:border-box"><details class="zws-timeline-legend" open><summary>Código de colores por categoría</summary><div class="timeline-color-legend"><span class="timeline-legend-item"><span class="timeline-legend-swatch timeline-marker--lab"></span>Diagnósticos y procedimientos</span><span class="timeline-legend-item"><span class="timeline-legend-swatch timeline-marker--treatment"></span>Tratamientos y medicamentos</span></div></details></section></main>');
  await assertTextInside(page,'.timeline-section');
  await expect(page.locator('.timeline-legend-item').first()).toContainText('Diagnósticos y procedimientos');
});

test('Health record counts and veterinary names stay inside their rows', async ({ page }) => {
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  await expect(page.locator('#zpDashboardTitle')).toBeVisible();
  const toggle=page.locator('#toggleModuleDrawerBtn');
  if (await toggle.isVisible() && await toggle.getAttribute('aria-expanded') === 'false') await toggle.click();
  const drawer=page.locator('#zoovioModuleDrawer');
  await drawer.getByRole('searchbox').fill('Expediente e historial');
  await drawer.getByRole('button',{name:'Expediente e historial',exact:true}).click();
  const count=page.locator('.zh-list-row .zh-tabular-count').first();
  await expect(count).toBeVisible();
  await count.evaluate(el=>{
    el.textContent='12345 registros';
    const first=el.parentElement?.querySelector('strong');
    if(first)first.textContent='Clínica Veterinaria de Nombre Extraordinariamente Largo SinSeparacionesParaComprobarElAjuste';
  });
  for (const width of [1280, 768, 390, 320]) {
    await page.setViewportSize({width,height:850});
    await page.waitForTimeout(150);
    await assertTextInside(page,'.zh-list-row');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
});

test('Overview and profile list keep long names and records readable',async({page})=>{
  await page.setContent('<style>'+css+'</style><main class="zoovio-main" style="margin:0;padding:8px"><section class="card" style="max-width:500px"><div class="pet-overview-grid"><div class="pet-overview-card"><div class="pet-overview-head"><div class="pet-overview-avatar-fallback">L</div><div><strong>NombreDeMascotaExtremadamenteLargoSinEspacios</strong><p class="pet-overview-meta">Perro · Expediente 100%</p></div></div><div class="controls"><button class="pp-btn">Seleccionar</button></div></div><div class="pet-overview-card"><div class="pet-overview-head"><div class="pet-overview-avatar-fallback">M</div><div><strong>Milo de una familia con nombre muy largo</strong><p class="pet-overview-meta">Gato · Expediente 73%</p></div></div></div></div><div class="zp-list-row"><div class="zp-list-main"><strong>NombreDeVacunaExtremadamenteLargoSinEspacios</strong><span class="zp-meta-line">Documento aportado por propietario y pendiente de verificación clínica</span></div><button class="pp-btn">Ver detalle</button></div></section></main>');
  for(const width of [1280,768,390,320]) {
    await page.setViewportSize({width,height:850});
    await assertTextInside(page,'.pet-overview-card,.zp-list-row');
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  }
});

// Every populated row must use its own container width, including incomplete final rows.
async function assertFilledRows(page: Page, selector: string) {
  const gaps=await page.locator(selector).evaluateAll(grids=>grids.flatMap(grid=>{
    const bounds=grid.getBoundingClientRect();
    if(!bounds.width || !bounds.height) return [];
    const rows: DOMRect[][]=[];
    for(const child of Array.from(grid.children)){
      const box=child.getBoundingClientRect();
      if(!box.width||!box.height)continue;
      const row=rows.find(row=>Math.abs(row[0].top-box.top)<2);
      if(row)row.push(box);else rows.push([box]);
    }
    return rows.flatMap(row=>{
      const left=Math.min(...row.map(box=>box.left));
      const right=Math.max(...row.map(box=>box.right));
      return Math.abs(left-bounds.left)>2 || Math.abs(right-bounds.right)>2
        ? [Math.round(bounds.right-right)] : [];
    });
  }));
  expect(gaps,'Each occupied row spans the full available width').toEqual([]);
}

test('Adaptive pet and clinic cards fill every populated row without overflow',async({page})=>{
  await page.setContent('<style>'+css+'</style><main class="zoovio-main" style="margin:0;padding:12px;max-width:none"><section class="card" style="max-width:none;margin:0"><div class="zp-pets-grid"></div><div class="pet-overview-grid"></div><div class="zv-vet-kpi-grid zsig-bento-clinic"></div><div class="zv-vet-roles-grid"></div></section></main>');
  for(const count of [1,2,3,4,5,7,9]){
    await page.evaluate(n=>{
      const pet=(i:number)=>'<article class="zp-pet-card'+(i===0?' is-selected':'')+'"><div class="zp-pet-card-top"><span class="zp-pet-card-fallback">L</span><div class="zp-pet-card-info"><div class="zp-pet-card-title"><strong>'+(i===0?'Luna':'NombreExtremadamenteLargoSinEspacios')+'</strong>'+(i===0?'<span class="zp-pet-selection-label">Mascota activa</span>':'')+'</div><span class="muted">Perro · Labrador Mestizo · Hembra</span><span class="zp-meta-line">Estado: Activo · Completitud 73%</span></div></div><div class="controls"><button class="pp-btn">'+(i===0?'Editar ficha base':'Seleccionar')+'</button></div></article>';
      const overview='<article class="pet-overview-card"><div class="pet-overview-head"><div class="pet-overview-avatar-fallback">L</div><div><strong>Nombre de mascota</strong><p class="pet-overview-meta">Expediente 73%</p></div></div><div class="controls"><button class="pp-btn">Seleccionar</button></div></article>';
      const kpi='<article class="zv-vet-kpi-card"><span class="zv-vet-kpi-label">Seguimiento clínico</span><strong class="zv-vet-kpi-value">123</strong><small class="muted">Muestra: n=123</small></article>';
      const role='<article class="zv-vet-role-card"><strong>Administrador de establecimiento</strong><span>Permisos operativos autorizados</span></article>';
      document.querySelector('.zp-pets-grid')!.innerHTML=Array.from({length:n},(_,i)=>pet(i)).join('');
      document.querySelector('.pet-overview-grid')!.innerHTML=overview.repeat(n);
      document.querySelector('.zv-vet-kpi-grid')!.innerHTML=kpi.repeat(n);
      document.querySelector('.zv-vet-roles-grid')!.innerHTML=role.repeat(n);
    },count);
    for(const width of [1602,1440,1024,768,390,320]){
      await page.setViewportSize({width,height:850});
      await assertFilledRows(page,'.zp-pets-grid,.pet-overview-grid,.zv-vet-kpi-grid,.zv-vet-roles-grid');
      await assertTextInside(page,'.zp-pet-card,.pet-overview-card,.zv-vet-kpi-card,.zv-vet-role-card');
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  }
});
