import {test} from 'node:test';
import assert from 'node:assert/strict';
import {combineAlertFeed,isContextUnread,mergeReceipts,prioritizeAlerts,groupPushAlerts} from './smartExperience';
import type {ContextAlert} from './contextAlerts';
import type {PushAlert} from '../types/zoovioPet';
const appointment:ContextAlert={id:'appointment:a',category:'cita',title:'Cita',body:'Hoy',target:'a',priority:'alta',revision:'confirmada:2026-12-05:09:00'};
const message:ContextAlert={id:'message:t',category:'mensaje',title:'Chat',body:'1 mensaje',target:'t',count:1};
const health:ContextAlert={id:'health:x',category:'alerta',title:'Salud',body:'Aviso',target:'prevencion',priority:'baja'};
const push=(id:string,referenceId:string,read:boolean,key='schedule'):PushAlert=>({id,referenceId,read,alertKey:key,alertType:'cita_proxima',uid:'u',title:'Aviso',body:'Cita',petId:'p',petName:'Luna',deliveryChannel:'in_app'} as PushAlert);
test('prioritizes, deduplicates and filters actionable alerts; read state never replaces chat state',()=>{
 assert.deepEqual(prioritizeAlerts([health,appointment,message,appointment],{}).map(a=>a.id),[appointment.id,message.id,health.id]);
 const receipts=mergeReceipts({},[appointment,message]);
 assert.equal(isContextUnread(appointment,receipts),false);
 assert.equal(isContextUnread(message,receipts),true);
 assert.equal(isContextUnread({...appointment,revision:'reprogramada'},receipts),true);
 assert.deepEqual(prioritizeAlerts([appointment,message,health],receipts,'unread').map(a=>a.id),[message.id,health.id]);
 assert.deepEqual(prioritizeAlerts([appointment,message,health],receipts,'alerta'),[health]);
});
test('combines appointment reminders with live appointment and preserves unrelated historical events',()=>{
 const items=[push('p1','a',false),push('p2','a',false),push('p3','b',false,'other')];
 assert.equal(groupPushAlerts(items).length,2);
 const combined=combineAlertFeed([appointment],items);
 assert.equal(combined.length,2);
 assert.deepEqual(combined[0].pushIds,['p1','p2']);
 assert.equal(isContextUnread(combined[0],mergeReceipts({},[appointment])),true);
 assert.equal(combined[1].pushType,'cita_proxima');
 assert.equal(isContextUnread(combined[1],{}),true);
 assert.equal(isContextUnread(combineAlertFeed([appointment],[push('p1','a',true)])[0],mergeReceipts({},[appointment])),false);
});
