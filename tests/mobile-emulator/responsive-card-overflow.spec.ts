import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

test('Authenticated owner: four real management cards fit desktop, tablet and mobile', async ({ context, page }) => {
  test.setTimeout(90_000);
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
      process.env.FIREBASE_STORAGE_EMULATOR_HOST !== '127.0.0.1:9199') {
    throw new Error('Run only with the isolated Firebase emulators.');
  }
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const suffix=randomUUID().slice(0,8);
  const email='overflow-'+suffix+'@example.test', password='ZoovioOverflow!2026';
  const admin=initializeApp({projectId:'demo-zoovio-mobile'},'overflow-'+suffix);
  const db=getFirestore(admin,'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d');
  try {
    const owner=await getAuth(admin).createUser({email,password,emailVerified:true,displayName:'Tutor sintético'});
    await db.collection('users').doc(owner.uid).set({uid:owner.uid,accountType:'owner',displayName:'Tutor sintético'});
    await db.collection('pilotParticipants').doc('overflow-'+suffix).set({email,participantType:'owner',status:'activo',uid:owner.uid});
    await db.collection('pilotEnrollment').doc(email).set({participantId:'overflow-'+suffix});
    const pets=[
      ['Luna','Perro','Mestizo','Hembra'],
      ['Koko','Otro','Conejo Belier','Macho'],
      ['Milo','Gato','Tabby Europeo','Macho'],
      ['Luna de nombre extraordinariamente largo','Perro','LabradorMestizoDeNombreExtraordinariamenteLargo','Hembra'],
    ];
    for(let i=0;i<pets.length;i++){
      const [name,species,breed,sex]=pets[i];
      await db.collection('pets').doc('overflow-'+suffix+'-'+i).set({
        ownerId:owner.uid,name,species,breed,sex,birthDate:'2023-01-01',weightKg:12,microchip:'',neutered:false,photoUrl:'',emergencyContact:'',notes:'',createdAt:Timestamp.now(),updatedAt:Timestamp.now()
      });
    }
    await page.goto('/acceso');
    await page.locator('#gateEmailInput').fill(email);
    await page.locator('#gatePasswordInput').fill(password);
    await page.locator('#gateSubmitLoginBtn').click();
    await expect(page.locator('#zpDashboardTitle')).toBeVisible({timeout:30000});
    const newPet = page.getByRole('button', { name: 'Nueva mascota', exact: true });
    await expect(newPet).toHaveCount(1);
    await expect(newPet).toHaveAttribute('id','addPet');
    await expect(page.locator('#activePetProfileSection').locator('#addPet')).toBeVisible();
    await expect(page.locator('#activePetProfileSection').getByRole('button', { name: 'QR de emergencia', exact: true })).toBeVisible();
    const quickLinks = page.getByRole('region', { name: 'Accesos rápidos', exact: true });
    const customize = quickLinks.getByRole('button', { name: 'Personalizar accesos rápidos' });
    await expect(customize).toBeVisible();
    await expect(page.locator('.zp-dashboard-overview + section')).toHaveAccessibleName('Accesos rápidos');
    await expect(page.getByRole('group', { name: 'Acciones de salud' }).getByRole('button')).toHaveCount(1);
    await expect(quickLinks.locator('.zp-quick-tile')).toHaveCount(6);
    await customize.click();
    const editor = page.getByRole('region', { name: 'Organiza tu espacio' });
    await expect(editor.getByText('Seis al empezar', { exact: false })).toBeVisible();
    await editor.getByRole('checkbox', { name: 'Identificación QR', exact: true }).check();
    await expect(quickLinks.getByRole('button', { name: /^Identificación QR/ })).toHaveCount(0);
    await editor.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await expect(quickLinks.getByRole('button', { name: /^Identificación QR/ })).toBeVisible();
    await page.reload();
    await expect(quickLinks.getByRole('button', { name: /^Identificación QR/ })).toBeVisible();
    for (const title of ['zpMultiPetSummaryTitle', 'zpPriorityFeedTitle']) {
      const card = page.locator(`.card[aria-labelledby="${title}"]`);
      await expect(card).toBeVisible();
      const gap = await card.evaluate(el => {
        const header = el.querySelector(':scope > .bar')!;
        const action = header.querySelector('.pp-btn')!;
        return header.nextElementSibling!.getBoundingClientRect().top - action.getBoundingClientRect().bottom;
      });
      expect(gap, title).toBeGreaterThanOrEqual(9.5);
    }
    const drawer=page.locator('#zoovioModuleDrawer'), toggle=page.locator('#toggleModuleDrawerBtn');
    if(await toggle.isVisible()&&await toggle.getAttribute('aria-expanded')==='false') await toggle.click();
    await drawer.getByRole('searchbox').fill('Mascotas, ID y cuidadores');
    await drawer.getByRole('button',{name:'Mascotas, ID y cuidadores',exact:true}).click();
    await expect(page.locator('#zpPetsTitle')).toContainText('(4)');
    for(const width of [1602,1440,1280,1024,768,390,320]){
      await page.setViewportSize({width,height:850});
      await expect(page.locator('.zp-pet-card')).toHaveCount(4);
      const result=await page.locator('.zp-pet-card').evaluateAll(cards=>cards.flatMap(card=>{
        const bounds=card.getBoundingClientRect(), walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT), bad:string[]=[];
        while(walker.nextNode()){
          const node=walker.currentNode;if(!node.textContent?.trim())continue;
          const range=document.createRange();range.selectNodeContents(node);
          for(const rect of range.getClientRects()) if(rect.width>0&&(rect.left<bounds.left-1||rect.right>bounds.right+1)){bad.push(node.textContent.trim());break;}
        }
        return bad;
      }));
      await expect.poll(async()=>page.locator('.zp-pet-card').evaluateAll(cards=>cards.flatMap(card=>{const bounds=card.getBoundingClientRect(),walker=document.createTreeWalker(card,NodeFilter.SHOW_TEXT),bad:string[]=[];while(walker.nextNode()){const node=walker.currentNode;if(!node.textContent?.trim())continue;const range=document.createRange();range.selectNodeContents(node);for(const rect of range.getClientRects())if(rect.width>0&&(rect.left<bounds.left-1||rect.right>bounds.right+1)){bad.push(node.textContent.trim());break;}}return bad;})),{message:'Text lines must stay inside every card at '+width+'px'}).toEqual([]);
      await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
      await expect.poll(async()=>{const rowGaps=await page.locator('.zp-pets-grid').evaluate(grid=>{
        const bounds=grid.getBoundingClientRect(), rows: DOMRect[][]=[];
        for(const child of Array.from(grid.children)){
          const box=child.getBoundingClientRect();
          const row=rows.find(row=>Math.abs(row[0].top-box.top)<2);
          if(row)row.push(box);else rows.push([box]);
        }
        return rows.map(row=>Math.abs(bounds.right-Math.max(...row.map(box=>box.right))));
      });
      return rowGaps.every(gap=>gap<=2);},{message:'Every occupied row uses the available width'}).toBe(true);
    }
    await page.setViewportSize({width:1602,height:850});
    const inactive=page.locator('.zp-pet-card:not(.is-selected)').first();
    const petName=await inactive.locator('strong').innerText();
    await inactive.getByRole('button',{name:'Seleccionar',exact:true}).click();
    const selected=page.locator('.zp-pet-card.is-selected');
    await expect(selected.locator('strong')).toHaveText(petName);
    await expect(selected.getByText('Mascota activa',{exact:true})).toBeVisible();
    await selected.getByRole('button',{name:'Editar ficha base'}).click();
    await expect(page.getByRole('dialog').filter({visible:true}).first()).toBeVisible();
  } finally {await deleteApp(admin);}
});
