import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createCriticalWriteGate,isCurrentAccount,isCurrentAuthEventAccount,shouldProtectPendingWrites} from './prePilotAssurance';
import {resolveAccessDecision,type AccessDecisionInput} from './accessControl';
import {getAuthorizedModules,ZOOVIO_MODULES} from '../modules/registry';
import {validateClinicalWritePermission} from './clinicalPermissions';

test('simultaneous critical saves are blocked even before React re-renders',()=>{
 const gate=createCriticalWriteGate();
 const release=gate.tryAcquire('document');
 assert.ok(release);
 assert.equal(gate.tryAcquire('document'),undefined);
 assert.equal(gate.tryAcquire('visit'),undefined);
 assert.equal(shouldProtectPendingWrites(gate,false),true);
 release();
 const second=gate.tryAcquire('weight');
 assert.ok(second);
 release(); // stale cleanup cannot unlock the new operation
 assert.equal(gate.hasPending(),true);
 second();
 assert.equal(shouldProtectPendingWrites(gate,false),false);
 assert.equal(shouldProtectPendingWrites(gate,true),true);
});
test('failed critical writes release the gate and allow a deliberate new attempt',async()=>{
 const gate=createCriticalWriteGate();
 async function fail(){const release=gate.tryAcquire('pet');assert.ok(release);try{throw Error('failed')}finally{release()}}
 await assert.rejects(fail,/failed/);
 assert.equal(gate.hasPending(),false);
 assert.ok(gate.tryAcquire('pet'));
});
test('late account work is rejected after logout or account switch',()=>{
 assert.equal(isCurrentAccount('A','A'),true);
 for(const uid of ['B','',null,undefined])assert.equal(isCurrentAccount('A',uid),false);
 assert.equal(isCurrentAccount(undefined,undefined),false);
});
const base:AccessDecisionInput={authReady:true,hasUser:true,isEmailVerified:true,profileResolved:true,portalMode:'owner',userAccountType:'owner',vetApprovalStatus:'none',hasVetRegistration:false,hasClinicsOwned:false,isAdminUser:false};
test('seven-module role matrix denies unverified, unresolved, unapproved and non-admin access',()=>{
 assert.equal(ZOOVIO_MODULES.length,7);
 for(const changes of [{hasUser:false},{isEmailVerified:false},{profileResolved:false}]){
  const decision=resolveAccessDecision({...base,...changes});
  assert.equal(decision.canAccessOwnerWorkspace,false);
  assert.equal(decision.canAccessVetWorkspace,false);
  assert.equal(decision.showPetBot,false);
  assert.equal(getAuthorizedModules(decision,false).some(m=>m.id==='zoovio_admin'),false);
 }
 const owner=resolveAccessDecision(base);
 assert.equal(getAuthorizedModules(owner,false).some(m=>m.id==='zoovio_admin'||m.id==='zoovio_vet'),false);
 const vet=resolveAccessDecision({...base,portalMode:'vet',userAccountType:'vet',vetApprovalStatus:'aprobado'});
 assert.equal(vet.canAccessVetWorkspace,true);
 assert.equal(getAuthorizedModules(vet,false).some(m=>m.id==='zoovio_admin'),false);
 const suspended=resolveAccessDecision({...base,portalMode:'vet',userAccountType:'vet',vetApprovalStatus:'aprobado',isClinicActive:false});
 assert.equal(suspended.canAccessVetWorkspace,false);
 const admin=resolveAccessDecision({...base,isAdminUser:true});
 assert.equal(getAuthorizedModules(admin,true).some(m=>m.id==='zoovio_admin'),true);
});
test('clinical form gates deny owners and unapproved veterinarians across all scopes',()=>{
 for(const scope of ['clinical','weight','documents'] as const){
  assert.equal(validateClinicalWritePermission({signedIn:true,portalMode:'owner',isVetApproved:true,scope}).allowed,false);
  assert.equal(validateClinicalWritePermission({signedIn:true,portalMode:'vet',isVetApproved:false,scope}).allowed,false);
  assert.equal(validateClinicalWritePermission({signedIn:true,portalMode:'vet',isVetApproved:true,scope}).allowed,true);
 }
});

test('Auth event UID tolerates a transient null currentUser but rejects logout and account switches',()=>{
 assert.equal(isCurrentAuthEventAccount('A','A','A'),true);
 assert.equal(isCurrentAuthEventAccount('A','A',null),true);
 assert.equal(isCurrentAuthEventAccount('A','A',undefined),true);
 assert.equal(isCurrentAuthEventAccount('A','B','A'),false);
 assert.equal(isCurrentAuthEventAccount('A','A','B'),false);
 assert.equal(isCurrentAuthEventAccount('A',null,null),false);
 assert.equal(isCurrentAuthEventAccount('A','',null),false);
 assert.equal(isCurrentAuthEventAccount(null,'A',null),false);
});
