import test from 'node:test';
import assert from 'node:assert/strict';
import { contextualCareTasks, orderConsultationReferences, orderDatedCareActions, partitionOwnerNotices, type DatedCareAction } from './contextualIntelligence';
import type { CareTask } from './proactiveCare';

test('clinical references are reordered by stage without adding restricted categories or mutating the source',()=>{
 const groups=[{scope:'consultas' as const},{scope:'tratamientos_medicamentos' as const},{scope:'examenes_laboratorio' as const}];
 assert.deepEqual(orderConsultationReferences(groups,1).map(x=>x.scope),['examenes_laboratorio','consultas','tratamientos_medicamentos']);
 assert.deepEqual(orderConsultationReferences(groups,2).map(x=>x.scope),['tratamientos_medicamentos','consultas','examenes_laboratorio']);
 assert.deepEqual(orderConsultationReferences(groups,99),groups);
 assert.equal(groups[0].scope,'consultas');
});
test('patient scope never falls back to other patients; explicit clinic-wide includes only provided records',()=>{
 const rows:CareTask[]=[{petId:'milo',kind:'active-treatment',count:1},{petId:'luna',kind:'active-treatment',count:1},{petId:'luna',kind:'lab-uninterpreted',count:1}];
 assert.deepEqual(contextualCareTasks(rows,'luna',false).map(r=>r.kind),['lab-uninterpreted','active-treatment']);
 assert.deepEqual(contextualCareTasks(rows,'missing',false),[]);
 assert.equal(contextualCareTasks(rows,'luna',true)[2].petId,'milo');
 assert.deepEqual(contextualCareTasks(rows,'',false),rows);
 assert.equal(rows[0].petId,'milo');
});
test('owner care dates are chronological without conflating a clinical control and a reservation',()=>{
 const entries:DatedCareAction[]=[{kind:'appointment',date:'2026-12-20'},{kind:'follow-up',date:'2026-12-10'},{kind:'follow-up',date:'2026-12-20'},{kind:'appointment',date:'2026-02-30'}];
 assert.deepEqual(orderDatedCareActions(entries).map(x=>x.date),['2026-12-10','2026-12-20','2026-12-20','2026-02-30']);
 assert.equal(orderDatedCareActions(entries)[1].kind,'appointment');
 assert.equal(entries[0].date,'2026-12-20');
});

test('owner priority notices appear once, preserve other pets and overflow, and follow active context',()=>{
 const notices = [
   {id:'l1',priority:'alta' as const,petId:'luna'},
   {id:'m1',priority:'alta' as const,petId:'milo'},
   {id:'account',priority:'alta' as const},
   {id:'l2',priority:'alta' as const,petId:'luna'},
   {id:'l3',priority:'alta' as const,petId:'luna'},
   {id:'ordinary',priority:'media' as const,petId:'luna'},
 ];
 const luna=partitionOwnerNotices(notices,'luna');
 assert.deepEqual(luna.featured.map(n=>n.id),['l1','account','l2']);
 assert.deepEqual(luna.remainingHigh.map(n=>n.id),['m1','l3']);
 assert.deepEqual(luna.remaining.map(n=>n.id),['m1','l3','ordinary']);
 const milo=partitionOwnerNotices(notices,'milo');
 assert.deepEqual(milo.featured.map(n=>n.id),['m1','account']);
 assert.deepEqual(milo.remainingHigh.map(n=>n.id),['l1','l2','l3']);
 assert.deepEqual(partitionOwnerNotices(notices,undefined).remaining,notices);
 assert.deepEqual(notices.map(n=>n.id),['l1','m1','account','l2','l3','ordinary']);
});
