import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildProactiveCareTasks} from './proactiveCare';
const base={clinicId:'c1',branchId:'b1',petId:'luna'};
const appt={...base,id:'a1',status:'confirmada',requestedDate:'2026-12-02'};
const lab={...base,id:'l1',status:'completado',clinicalInterpretation:'',results:[{}]};
const med={...base,id:'m1',status:'activo'};
const make=(patch:Partial<Parameters<typeof buildProactiveCareTasks>[0]>={})=>buildProactiveCareTasks({
 clinicId:'c1',branchId:'b1',today:'2026-12-03',appointments:[appt],labs:[lab],treatments:[med],canRead:()=>true,...patch
});
test('only factual open care states and deduplicated records produce tasks',()=>{
 assert.deepEqual(make({appointments:[appt,appt,{...appt,id:'a2',status:'completada'},{...appt,id:'a3',requestedDate:'2026-12-03'}],labs:[lab,{...lab,id:'l2',status:'en_proceso'}, {...lab,id:'l3',clinicalInterpretation:'Registrada'}]}),[
 {kind:'past-appointment',petId:'luna',count:1},{kind:'lab-uninterpreted',petId:'luna',count:1},{kind:'lab-open',petId:'luna',count:1},{kind:'active-treatment',petId:'luna',count:1}
 ]);
});
test('does not cross clinic, branch, unresolved records or permissions',()=>{
 assert.deepEqual(make({appointments:[{...appt,clinicId:'c2'},{...appt,branchId:'b2'},{...appt,branchId:undefined}],labs:[{...lab,petId:'milo'}],treatments:[{...med,status:'pausado'}],canRead:(pet)=>pet==='luna'}),[]);
 assert.deepEqual(make({clinicId:''}),[]);
 assert.deepEqual(make({canRead:()=>false}),[]);
});
test('groups per patient, does not combine clinical contexts',()=>{
 assert.deepEqual(make({appointments:[],labs:[],treatments:[med,{...med,id:'m2'},{...med,id:'m3',petId:'milo'}]}),[
 {kind:'active-treatment',petId:'luna',count:2},{kind:'active-treatment',petId:'milo',count:1}
 ]);
});
