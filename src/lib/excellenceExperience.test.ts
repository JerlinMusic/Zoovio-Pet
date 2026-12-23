import {test} from 'node:test';
import assert from 'node:assert/strict';
import {indexAuthorizedSearch,groupAuthorizedSearch,presentWorkspaceError} from './excellenceExperience';

test('search index preserves authorization input, accents, order and multiword semantics',()=>{
 const items=[{group:'Mascotas',title:'Luna',detail:'Vacunación'},{group:'Mascotas',title:'Milo'},{group:'Citas',title:'Luna',detail:'Control'}];
 const index=indexAuthorizedSearch(items);
 const result=groupAuthorizedSearch(index,'VACUNACION luna');
 assert.equal(result.total,1);assert.equal(result.single,items[0]);
 assert.deepEqual(groupAuthorizedSearch(index,'').groups.map(g=>g.name),['Mascotas','Citas']);
 assert.equal(groupAuthorizedSearch(index,'Desconocido').total,0);
 assert.equal(index.length,items.length);
});
test('search result rendering stays bounded while reporting the real total',()=>{
 const items=Array.from({length:30},(_,i)=>({group:'Historial',title:'Registro '+i}));
 const result=groupAuthorizedSearch(indexAuthorizedSearch(items),'registro');
 assert.equal(result.total,30);assert.equal(result.shown,12);assert.equal(result.groups[0].items[11],items[11]);
 assert.equal(result.single,undefined);
});
test('recovery messages classify permission, quota and network without leaking payloads',()=>{
 assert.match(presentWorkspaceError(new Error('Missing or insufficient permissions secret123')).message,/No tienes permisos/);
 assert.equal(presentWorkspaceError(new Error('Quota exceeded private-id')).isQuotaError,true);
 assert.match(presentWorkspaceError(new Error('Failed to fetch https://private.example')).message,/conexión/);
 const unknown=presentWorkspaceError(new Error('patient-id: confidential'));
 assert.doesNotMatch(unknown.message,/patient-id|confidential/);
 assert.equal(unknown.isQuotaError,false);
});

test('HTTP adapter failures are classified without exposing payload or requesting retry',()=>{
 assert.equal(presentWorkspaceError({status:429,body:'private clinical payload'}).isQuotaError,true);
 assert.equal(presentWorkspaceError(new Error('HTTP 429')).isQuotaError,true);
 assert.match(presentWorkspaceError({status:403,body:'private clinical payload'}).message,/No tienes permisos/);
 assert.match(presentWorkspaceError({status:503}).message,/conexión/);
 assert.doesNotMatch(presentWorkspaceError({status:429,body:'private clinical payload'}).message,/private|payload/);
 assert.equal(presentWorkspaceError({status:400,body:'429'}).isQuotaError,false);
});

test('matches accentless, punctuation-separated and natural Spanish navigation queries',()=>{
 const catalog={group:'Secciones',title:'Catálogo de servicios',keywords:['tarifas','precios']};
 const other={group:'Secciones',title:'Citas',detail:'Reserva un servicio'};
 const index=indexAuthorizedSearch([other,catalog]);
 for(const query of ['CATÁLOGO','catalogo','cata','catalogo-servicios','servicios catálogo','¿Dónde ver el catálogo?','tarifas','catlaogo']) {
   assert.equal(groupAuthorizedSearch(index,query).groups[0]?.items[0],catalog,query);
 }
 assert.equal(groupAuthorizedSearch(index,'catalogo xyz').total,0);
 assert.equal(groupAuthorizedSearch(index,'!!!').total,0);
});

test('minor typo fallback is available only on navigation, after exact matches',()=>{
 const exact={group:'Mascotas',title:'Catalgo'};
 const catalog={group:'Secciones',title:'Catálogo',keywords:['tarifas']};
 assert.deepEqual(groupAuthorizedSearch(indexAuthorizedSearch([catalog,exact]),'catalgo').groups[0].items,[exact]);
 assert.equal(groupAuthorizedSearch(indexAuthorizedSearch([{group:'Mascotas',title:'Tomasa'}]),'Tomsa').total,0);
 assert.equal(groupAuthorizedSearch(indexAuthorizedSearch([catalog]),'catalgo').single,catalog);
});
