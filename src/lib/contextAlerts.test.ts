import {test} from 'node:test';
import assert from 'node:assert/strict';
import {collectContextAlerts} from './contextAlerts';
import {createIsolatedPilotDemoState} from './pilotDemoData';
test('context alerts isolate owner and clinic, group received messages and include upcoming appointments',()=>{
 const demo=createIsolatedPilotDemoState();
 const t=demo.chatThreads[0]; const a=demo.appointments[0];
 const threads=[{...t,lastSenderRole:'vet' as const,unreadOwnerCount:2,unreadVetCount:0},{...t,id:'foreign',ownerId:'other',clinicOwnerId:'other',unreadOwnerCount:99,unreadVetCount:99}];
 const appointments=[{...a,requestedDate:'2099-01-01',status:'confirmada' as const},{...a,id:'foreign',ownerId:'other',clinicOwnerId:'other',requestedDate:'2099-01-01'}];
 const owner=collectContextAlerts({uid:demo.demoOwnerUid,role:'owner',threads,appointments,today:'2026-12-05'});
 assert.equal(owner.find(x=>x.category==='mensaje')?.count,2);
 assert.equal(owner.filter(x=>x.category==='cita').length,1);
 assert.ok(owner.every(x=>!x.id.includes('foreign')));
 const vet=collectContextAlerts({uid:demo.demoVetOwnerUid,role:'vet',clinicOwnerId:demo.demoVetOwnerUid,clinicId:demo.demoClinic.id,threads,appointments,today:'2026-12-05'});
 assert.equal(vet.filter(x=>x.category==='mensaje').length,0);
 assert.equal(vet.filter(x=>x.category==='cita').length,1);
 assert.ok(vet.every(x=>!x.id.includes('foreign')));
});
