import test from 'node:test';
import assert from 'node:assert/strict';
import { buildClinicalFollowUps, nextClinicalFollowUp, isValidCareDate, matchesClinicalFollowUp } from './intelligentContinuity';
import { buildUnifiedCareCalendar } from './zoovioPet';
import type { MedicalRecord, MedicationPlan } from '../types/zoovioPet';

const base: MedicalRecord = {
  id:'rec',petId:'luna',ownerId:'owner',category:'consulta',title:'Control de prueba',date:'2026-12-01',
  clinicOrVet:'Clínica',severityOrDose:'',nextDueDate:'2026-12-10',status:'vigente',notes:'',
  sourceType:'clinic_emr',verificationStatus:'registro_clinico_verificado',
  createdAt:{} as MedicalRecord['createdAt'],updatedAt:{} as MedicalRecord['updatedAt']
};

test('continuity projects only verified clinical controls for allowed pets, once per record',()=>{
  const rows=buildClinicalFollowUps([
    base,{...base}, {...base,id:'foreign',petId:'milo'},
    {...base,id:'owner',sourceType:'owner_entry'}, {...base,id:'draft',verificationStatus:'aportado_propietario'},
    {...base,id:'sample',notes:'__sample__'}, {...base,id:'invalid',nextDueDate:'2026-02-30'},
    {...base,id:'historical',nextDueDate:'2026-11-30'}, {...base,id:'vaccine',category:'vacuna'},
    {...base,id:'adenda',verificationStatus:'corregido_adenda',nextDueDate:'2026-12-20'},
    {...base,id:'complete',status:'completado',nextDueDate:'2026-12-30'}
  ],['luna']);
  assert.equal(rows.length,3);
  assert.equal(nextClinicalFollowUp(rows,'luna','2026-12-02')?.date,'2026-12-10');
  assert.equal(nextClinicalFollowUp(rows,'milo','2026-12-02'),undefined);
  assert.equal(nextClinicalFollowUp(rows,'luna','2027-01-01'),undefined);
  assert.equal(isValidCareDate('2026-02-30'),false);
});

test('calendar uses original record identity without implying a booking, and separates the active pet',()=>{
  const followUps=buildClinicalFollowUps([base,{...base,petId:'milo'}],['luna','milo']);
  const params={petId:'luna',petNamesById:{luna:'Luna',milo:'Milo'},appointments:[],vaccineAlerts:[],medicationPlans:[],ownerEntries:[],todayIso:'2026-12-04',clinicalFollowUps:followUps};
  const one=buildUnifiedCareCalendar(params);
  assert.equal(one.length,1);
  assert.equal(one[0].category,'control_clinico');
  assert.equal(one[0].time,'');
  assert.match(one[0].detail,/no es una cita reservada/);
  const all=buildUnifiedCareCalendar({...params,scopeAllPets:true});
  assert.equal(all.length,2);
  assert.notEqual(all[0].id,all[1].id);
});

test('treatment calendar schedules only existing slots within treatment dates, not confirmed doses',()=>{
  const plan:MedicationPlan={id:'med',ownerId:'owner',petId:'luna',petName:'Luna',medicationName:'Demo',
    dosage:'Demo',timesPerDay:2,dailyTimes:['08:00','20:00'],startDate:'2026-12-04',durationDays:2,
    instructions:'',prescribedBy:'Vet',status:'activo'};
  const items=buildUnifiedCareCalendar({petId:'luna',petNamesById:{luna:'Luna'},appointments:[],vaccineAlerts:[],
    medicationPlans:[plan,{...plan,id:'paused',status:'pausado'}],ownerEntries:[],todayIso:'2026-12-04',
    visibleDates:['2026-12-03','2026-12-04','2026-12-04','2026-12-05','2026-12-06']});
  assert.equal(items.length,4);
  assert.deepEqual([...new Set(items.map(i=>i.date))],['2026-12-04','2026-12-05']);
  assert.ok(items.every(i=>i.statusLabel.includes('Programada')));
  assert.equal(new Set(items.map(i=>i.id)).size,4);
});



test('pilot validation resolves only the same published record and patient, never a title match',()=>{
  const target=buildClinicalFollowUps([base],['luna'])[0];
  assert.equal(matchesClinicalFollowUp(target,'luna',base),true);
  assert.equal(matchesClinicalFollowUp(target,'milo',{...base,petId:'milo'}),false);
  assert.equal(matchesClinicalFollowUp(target,'luna',{...base,id:'another'}),false);
  assert.equal(matchesClinicalFollowUp(target,'luna',{...base,nextDueDate:'2026-12-11'}),false);
  assert.equal(matchesClinicalFollowUp(target,'luna',{...base,verificationStatus:'aportado_propietario'}),false);
  assert.equal(matchesClinicalFollowUp(target,'luna',undefined),false);
});
