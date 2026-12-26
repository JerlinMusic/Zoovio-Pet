import { useCallback, useEffect, useState } from 'react';
import type { ContextAlert } from './contextAlerts';
import type { PushAlert } from '../types/zoovioPet';

export type SmartFilter = 'all' | 'unread' | 'mensaje' | 'cita' | 'alerta' | 'pedido';
export type ReadReceipts = Record<string, string>;
const LIMIT = 300;
export function alertRevision(alert: ContextAlert): string { return alert.revision || '1'; }
export function isContextUnread(alert: ContextAlert, receipts: ReadReceipts): boolean {
  return alert.category === 'mensaje' ? Boolean(alert.count) : alert.pushType ? !alert.pushRead : receipts[alert.id] !== alertRevision(alert) || Boolean(alert.pushIds?.length);
}
export function prioritizeAlerts(alerts: ContextAlert[], receipts: ReadReceipts, filter: SmartFilter = 'all'): ContextAlert[] {
  const priority = { alta: 0, media: 1, baja: 2 };
  return [...new Map(alerts.map(a => [a.id, a])).values()]
    .filter(a => filter === 'all' || (filter === 'unread' ? isContextUnread(a, receipts) : a.category === filter))
    .sort((a,b) => Number(isContextUnread(b,receipts))-Number(isContextUnread(a,receipts)) ||
      priority[a.priority || 'media']-priority[b.priority || 'media'] || (b.timestamp || 0)-(a.timestamp || 0));
}
export function mergeReceipts(previous: ReadReceipts, alerts: ContextAlert[]): ReadReceipts {
  const next = {...previous};
  for (const a of alerts) if (a.category !== 'mensaje' && !a.pushType) { delete next[a.id]; next[a.id] = alertRevision(a); }
  return Object.fromEntries(Object.entries(next).slice(-LIMIT));
}
export function groupPushAlerts(alerts: PushAlert[]): PushAlert[] {
  const groups = new Map<string, PushAlert>();
  for (const a of alerts) {
    // Distinct reminders (different scheduled times) remain independent in history.
    const key = a.alertKey || a.id;
    const old = groups.get(key);
    if (!old || (a.createdAt?.toMillis?.() || 0) > (old.createdAt?.toMillis?.() || 0)) groups.set(key,a);
  }
  return [...groups.values()].sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
}
export function combineAlertFeed(context: ContextAlert[], push: PushAlert[]): ContextAlert[] {
  const groups = groupPushAlerts(push);
  const appointments = new Map(context.filter(a=>a.category==='cita').map(a=>[a.target,a]));
  const attached = new Map<string,string[]>();
  const extra: ContextAlert[] = [];
  const unreadByKey = new Map<string,string[]>();
  for (const a of push) if(!a.read) {const k=a.alertKey||a.id; const ids=unreadByKey.get(k)||[]; ids.push(a.id); unreadByKey.set(k,ids);}
  for (const alert of groups) {
    const ids = unreadByKey.get(alert.alertKey||alert.id)||[];
    if (alert.alertType==='cita_proxima' && appointments.has(alert.referenceId)) {
      attached.set(alert.referenceId,[...(attached.get(alert.referenceId)||[]),...ids]);
      continue;
    }
    extra.push({id:'push:'+alert.id,category:alert.alertType==='cita_proxima'?'cita':'alerta',title:alert.title,body:alert.body,target:alert.referenceId,
      petId:alert.petId,priority:'media',timestamp:alert.createdAt?.toMillis?.()||0,pushType:alert.alertType,pushRead:ids.length===0,pushIds:ids});
  }
  return [...context.map(a=>a.category==='cita' && attached.has(a.target)?{...a,pushIds:attached.get(a.target)}:a),...extra];
}
function read(scope: string): ReadReceipts {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(scope) || '{}');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([k,v])=>k.length<=256 && typeof v==='string' && v.length<=256).slice(-LIMIT));
  } catch { return {}; }
}
/** Local receipts store only alert identifiers/version, never clinical text. Cloud push receipts and chat unread counts remain authoritative. */
export function useContextReceipts(scope: string, persist = true) {
  const key = 'zoovio.alert-receipts.v1:'+scope;
  const [state,setState] = useState<{key:string;data:ReadReceipts}>({key:'',data:{}});
  const receipts = state.key === key ? state.data : persist && scope ? read(key) : {};
  useEffect(()=>{
    if (!persist || !scope) return;
    const sync = (event: StorageEvent) => { if (event.key===key || event.key===null) setState({key,data:read(key)}); };
    window.addEventListener('storage',sync);
    return ()=>window.removeEventListener('storage',sync);
  },[key,persist,scope]);
  const mark = useCallback((alerts: ContextAlert[])=>{
    if (!scope) return;
    const data = mergeReceipts(persist ? {...receipts,...read(key)} : receipts, alerts);
    if (persist) try { localStorage.setItem(key,JSON.stringify(data)); } catch { /* memory fallback */ }
    setState({key,data});
  },[key,persist,scope,receipts]);
  return {receipts,mark};
}
