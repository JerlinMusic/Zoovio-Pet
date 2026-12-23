import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canDisplaySharedGrant,nextGrantExpiryDelay,validGrantInput,safeLookupId,grantReadableTypes,shouldWarmWorkspace,boundedSample,percentile95} from './signatureExperience';
const now = Date.parse('2026-12-05T12:00:00Z');
const grant = {status:'active',granteeClinicOwnerUid:'clinicA',expiresAtIso:new Date(now+1000).toISOString()};
test('grants fail closed on expiration, revocation and clinic changes',()=>{
  assert.equal(canDisplaySharedGrant(grant,'clinicA',now),true);
  assert.equal(canDisplaySharedGrant(grant,'clinicB',now),false);
  assert.equal(canDisplaySharedGrant(grant,'clinicA',now+1000),false);
  assert.equal(canDisplaySharedGrant({...grant,status:'revoked'},'clinicA',now),false);
  assert.equal(canDisplaySharedGrant({...grant,expiresAtIso:''},'clinicA',now),false);
  assert.equal(canDisplaySharedGrant({...grant,expiresAt:{toMillis:()=>now-1}},'clinicA',now),false);
});
test('expiry timer selects nearest window and respects browser timeout capacity',()=>{
  assert.equal(nextGrantExpiryDelay([grant],now),1000);
  assert.equal(nextGrantExpiryDelay([grant],now+1000),null);
  assert.equal(nextGrantExpiryDelay([{...grant,expiresAtIso:new Date(now+90*86400000).toISOString()}],now),2147000000);
});
test('sensitive grant input rejects invalid duration, scope and categories',()=>{
  const input={scope:'read',allowedCategories:['consultas'],durationDays:30,purpose:'Consulta'};
  assert.equal(validGrantInput(input),true);
  for(const patch of [{durationDays:Infinity},{durationDays:0},{durationDays:366},{scope:'write_everything'},{allowedCategories:['unknown']},{allowedCategories:['consultas','consultas']},{purpose:' '}]) assert.equal(validGrantInput({...input,...patch}),false);
});
test('public IDs reject paths, whitespace, and oversized input',()=>{
  assert.equal(safeLookupId('signature_valid_token',16),true);
  for(const id of ['a/b','../signature_token',' signature_valid_token','x'.repeat(129),'short']) assert.equal(safeLookupId(id,16),false);
});
test('allowed types do not leak unrelated clinical records or files',()=>{
  assert.deepEqual(grantReadableTypes(['consultas']),{recordTypes:['consulta','control'],documentTypes:['resumen_atencion']});
  assert.deepEqual(grantReadableTypes(['unknown']),{recordTypes:[],documentTypes:[]});
  assert.equal(grantReadableTypes(['vacunas']).documentTypes.includes('formula'),false);
});
test('offline and constrained devices avoid preloading',()=>{
  const healthy={online:true,hidden:false,cores:8,deviceMemory:8};
  assert.equal(shouldWarmWorkspace(healthy),true);
  for(const patch of [{online:false},{hidden:true},{saveData:true},{effectiveType:'2g'},{cores:2},{deviceMemory:2}]) assert.equal(shouldWarmWorkspace({...healthy,...patch}),false);
});
test('diagnostics are bounded and contain only finite timings',()=>{
  let samples:number[]=[];
  for(let n=1;n<=100;n++) samples=boundedSample(samples,n);
  assert.equal(samples.length,60);
  assert.equal(percentile95(samples),97);
  assert.deepEqual(boundedSample(samples,NaN),samples);
});
