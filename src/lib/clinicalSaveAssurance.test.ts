import {test} from 'node:test';
import assert from 'node:assert/strict';
import { clinicalDraftScopeBlock, createClinicalSaveGate, sameClinicalDraftScope } from './clinicalSaveAssurance';
const scope = {uid:'tutor_clinico',clinicId:'c1',branchId:'b1'};
test('same authorized session resumes only after reconnection',()=>{
  assert.match(clinicalDraftScopeBlock(scope,scope,false),/Sin conexión/);
  assert.equal(clinicalDraftScopeBlock(scope,scope,true),'');
});
test('changed account, clinic or branch cannot reuse a draft',()=>{
  for (const current of [{...scope,uid:'u2'},{...scope,clinicId:'c2'},{...scope,branchId:'b2'}]){
    assert.equal(sameClinicalDraftScope(scope,current),false);
    assert.match(clinicalDraftScopeBlock(scope,current,true),/Cambió el contexto/);
  }
  assert.equal(sameClinicalDraftScope({...scope,uid:''}, {...scope,uid:''}),false);
  assert.equal(sameClinicalDraftScope({...scope,clinicId:''}, {...scope,clinicId:''}),false);
});
test('synchronous gate blocks duplicate submission and allows explicit retry after completion',()=>{
  const gate=createClinicalSaveGate();
  assert.equal(gate.acquire(),true);
  assert.equal(gate.busy(),true);
  assert.equal(gate.acquire(),false);
  gate.release();
  assert.equal(gate.busy(),false);
  assert.equal(gate.acquire(),true);
});
