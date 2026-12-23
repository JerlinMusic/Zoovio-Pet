import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appointmentClinicalRecordId,assertAppointmentClosure} from './seamlessContinuity';
const a={id:'appt_1',petId:'p1',ownerId:'u1',clinicId:'c1',clinicOwnerId:'v1',requestedDate:'2026-12-03',requestedTime:'10:00',branchId:'s1',status:'confirmada'};
const ctx={clinicId:'c1',clinicOwnerId:'v1',branchId:'s1',allowedBranchIds:['s1']};
test('stable record ID and valid current appointment',()=>{assert.equal(appointmentClinicalRecordId(a.id),'rec_appt_appt_1');assert.equal(appointmentClinicalRecordId(a.id),appointmentClinicalRecordId(a.id));assert.doesNotThrow(()=>assertAppointmentClosure(a,a,ctx));});
test('rejects closed, missing, stale or cross-context appointment',()=>{
 for(const actual of [undefined,{...a,status:'completada'},{...a,status:'cancelada'},{...a,requestedTime:'11:00'},{...a,branchId:'s2'},{...a,petId:'p2'},{...a,ownerId:'u2'},{...a,clinicId:'c2'}]) assert.throws(()=>assertAppointmentClosure(a,actual,ctx));
 assert.throws(()=>assertAppointmentClosure(a,a,{...ctx,allowedBranchIds:['s2']}));
});
test('invalid ID cannot be used as a document path',()=>{for(const id of ['', 'a/b','a'.repeat(128)])assert.throws(()=>appointmentClinicalRecordId(id));});
