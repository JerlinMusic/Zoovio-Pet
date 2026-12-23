import assert from 'node:assert/strict';
import test from 'node:test';
import {getAppointmentLeadAlert,parseAppointmentDateTime} from './reminders';
const appt={id:'demo',status:'confirmada' as const,requestedDate:'2026-12-07',requestedTime:'09:30'};
const start=parseAppointmentDateTime(appt.requestedDate,appt.requestedTime)!.getTime();
test('day-before fallback recognizes previously sent reminders while shorter leads remain distinct',()=>{
 const day=getAppointmentLeadAlert(appt,1440,start-1440*60_000);
 assert.equal(day?.legacyKey,'appt_tomorrow_demo_2026-12-07_09:30');
 assert.equal(day?.key,'appt_near_demo_2026-12-07_09:30_1440');
 const hour=getAppointmentLeadAlert(appt,60,start-60*60_000);
 assert.equal(hour?.legacyKey,undefined);assert.notEqual(day?.key,hour?.key);
 assert.notEqual(day?.key,getAppointmentLeadAlert({...appt,requestedTime:'10:00'},1440,start-120*60000)?.key);
});
test('no upcoming alert once canceled, completed, past, or outside the requested lead',()=>{
 assert.equal(getAppointmentLeadAlert({...appt,status:'cancelada'},1440,start-1000),null);
 assert.equal(getAppointmentLeadAlert({...appt,status:'completada'},1440,start-1000),null);
 assert.equal(getAppointmentLeadAlert(appt,1440,start),null);
 assert.equal(getAppointmentLeadAlert(appt,1440,start+1),null);
 assert.equal(getAppointmentLeadAlert(appt,60,start-60*60_000-1),null);
});
