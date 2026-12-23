import test from 'node:test';
import assert from 'node:assert/strict';
import { isUpcomingVisit, patientReviewTasks } from './anticipatoryExperience';
import type { CareTask } from './proactiveCare';
test('review is scoped to the active patient and operational order',()=>{
 const tasks:CareTask[]=[{kind:'active-treatment',petId:'luna',count:2},{kind:'lab-open',petId:'milo',count:1},{kind:'lab-uninterpreted',petId:'luna',count:1},{kind:'past-appointment',petId:'luna',count:0}];
 assert.deepEqual(patientReviewTasks(tasks,'luna').map(t=>t.kind),['lab-uninterpreted','active-treatment']);
 assert.deepEqual(patientReviewTasks(tasks,''),[]);
 assert.equal(tasks[0].kind,'active-treatment');
});
test('visit preparation is limited to today and the next two calendar days',()=>{
 assert.equal(isUpcomingVisit('2026-12-04','2026-12-04'),true);
 assert.equal(isUpcomingVisit('2026-12-06','2026-12-04'),true);
 assert.equal(isUpcomingVisit('2026-12-07','2026-12-04'),false);
 assert.equal(isUpcomingVisit('2026-12-03','2026-12-04'),false);
 assert.equal(isUpcomingVisit('2026-02-30','2026-02-28'),false);
});
