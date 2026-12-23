import {expect,test} from '@playwright/test';

test('RC3: cancellation does not fabricate an observed result; reset preserves completed observations',async({page})=>{
  await page.goto('/');
  await page.locator('#launchOwnerDemoBtn').click();
  const study=page.getByRole('region',{name:'Evaluación de usabilidad del piloto'});
  await study.getByRole('button',{name:'Evaluar tareas'}).click();
  await study.getByRole('button',{name:'Iniciar medición'}).click();
  await study.getByRole('button',{name:'Cancelar medición'}).click();
  await expect(study).toContainText('Resultados observados (0)');
  await expect(study.getByRole('button',{name:'Exportar CSV anónimo'})).toBeDisabled();
  await study.getByRole('button',{name:'Iniciar medición'}).click();
  await study.getByRole('button',{name:'Completada con ayuda'}).click();
  await page.locator('#demoResetBtn').click();
  await expect(study).toContainText('Resultados observados (1)');
});

test('RC3: synthetic consultation drafts never persist across exit/reentry',async({page})=>{
  await page.goto('/');
  await page.locator('#launchVetDemoBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  const title=page.getByLabel(/Título clínico de la consulta/);
  await title.fill('Prueba ficticia RC3');
  await expect(page.locator('.zv-autosave-indicator')).toContainText('No publicado');
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.includes('zoovio_vet_consult_draft_v1_demo_vet_sintetico')))).toEqual([]);
  await page.locator('#demoExitBtn').click();
  await page.locator('#launchVetDemoBtn').click();
  await page.getByLabel('Cambiar paciente').selectOption('demo_pet_luna');
  await page.getByRole('button',{name:'Modo consulta',exact:true}).click();
  await expect(title).toHaveValue('');
  await expect(page.getByRole('button',{name:'Continuar borrador'})).toHaveCount(0);
});
