import {test} from 'node:test';
import assert from 'node:assert/strict';
import {canReplaceEnrollment,canChangeEnrollment,normalizePilotEmail,canTrackPilotUsage,createPilotMemoryDrafts,validStudyCounter,studyElapsedSeconds,PILOT_STUDY_LIMIT} from './controlledPilotRc3';
test('pilot invitation is unique and fails closed for dangling or active enrollment',()=>{
  assert.equal(canReplaceEnrollment(false,undefined),true);
  for(const status of ['invitado','activo','pausado',undefined,null,'unknown']) assert.equal(canReplaceEnrollment(true,status),false);
  assert.equal(canReplaceEnrollment(true,'revocado'),true);
});
test('stale admin update cannot overwrite a newer cohort, revive revoked access or target another participant',()=>{
  assert.equal(canChangeEnrollment('one','one','activo','activo','pausado'),true);
  assert.equal(canChangeEnrollment('one','two','activo','activo','revocado'),false);
  assert.equal(canChangeEnrollment('one','one','activo','pausado','revocado'),false);
  assert.equal(canChangeEnrollment('one','one','revocado','revocado','activo'),false);
  assert.equal(canChangeEnrollment('one','one','pausado','pausado','activo'),true);
});
test('enrollment email normalization rejects malformed document paths',()=>{
  assert.equal(normalizePilotEmail('  Tutor@Example.Test  '),'tutor@example.test');
  for(const s of ['abc','a/b@example.test','a@b','a @example.test','a@@example.test','x'.repeat(250)+'@ex.test']) assert.equal(normalizePilotEmail(s),null);
});
test('optional usage metrics require same-account explicit consent and online real session',()=>{
  const consent={uid:'owner',allowed:true};
  assert.equal(canTrackPilotUsage(consent,'owner','owner',true,false),true);
  assert.equal(canTrackPilotUsage(null,'owner','owner',true,false),false);
  assert.equal(canTrackPilotUsage({...consent,allowed:false},'owner','owner',true,false),false);
  assert.equal(canTrackPilotUsage(consent,'owner','vet',true,false),false);
  assert.equal(canTrackPilotUsage(consent,'owner','owner',false,false),false);
  assert.equal(canTrackPilotUsage(consent,'owner','owner',true,true),false);
});
test('demo drafts are isolated by patient and detached copies; reset and exit remove them',()=>{
  const memory=createPilotMemoryDrafts();
  const draft={reason:'ficticio'};
  assert.equal(memory.save('luna',draft),true);
  draft.reason='mutado';
  assert.deepEqual(memory.load('luna'),{reason:'ficticio'});
  assert.equal(memory.load('milo'),null);
  memory.save('milo',{reason:'otro'});
  memory.clear('luna');
  assert.equal(memory.load('luna'),null);
  assert.deepEqual(memory.load('milo'),{reason:'otro'});
  memory.reset();assert.equal(memory.load('milo'),null);
  assert.equal(createPilotMemoryDrafts().load('luna'),null);
});
test('study counters are bounded and never include invalid time',()=>{
  assert.equal(PILOT_STUDY_LIMIT,200);
  assert.equal(validStudyCounter(NaN),0);
  assert.equal(validStudyCounter(10000),9999);
  assert.equal(studyElapsedSeconds(1000,4400),3);
  assert.equal(studyElapsedSeconds(1000,0),0);
  assert.equal(studyElapsedSeconds(0,Infinity),0);
});
