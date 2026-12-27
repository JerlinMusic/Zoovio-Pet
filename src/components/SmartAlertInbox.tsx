import React, { memo, useMemo, useState } from 'react';
import { Bell, CalendarClock, Check, ChevronRight, MessageCircle, ShieldCheck } from 'lucide-react';
import type { ContextAlert } from '../lib/contextAlerts';
import { isContextUnread, prioritizeAlerts, type ReadReceipts, type SmartFilter } from '../lib/smartExperience';

const filters: {id:SmartFilter;label:string}[] = [
 {id:'all',label:'Todas'}, {id:'unread',label:'Sin leer'}, {id:'mensaje',label:'Mensajes'}, {id:'cita',label:'Citas'}, {id:'alerta',label:'Salud y alertas'}, {id:'pedido',label:'Pedidos'}
];
export const SmartAlertInbox = memo(function SmartAlertInbox({alerts,receipts,onMark,onOpen,profile,enabled,onEnabledChange}:{
 alerts:ContextAlert[];receipts:ReadReceipts;onMark:(alerts:ContextAlert[])=>void;onOpen?:(alert:ContextAlert)=>void;
 profile:'owner'|'vet';enabled:boolean;onEnabledChange?:(enabled:boolean)=>void;
}){
 const [filter,setFilter]=useState<SmartFilter>('all');
 const ordered=useMemo(()=>prioritizeAlerts(alerts,receipts,filter),[alerts,receipts,filter]);
 const unread=useMemo(()=>alerts.filter(a=>isContextUnread(a,receipts)),[alerts,receipts]);
 const markable=unread.filter(a=>a.category!=='mensaje');
 const unreadLabel=unread.length===0?'Sin avisos pendientes de leer':`${unread.length} ${unread.length===1?'aviso sin leer':'avisos sin leer'}`;
 return <section className="zse-inbox" aria-label="Notificaciones del perfil">
  <div className="bar zse-inbox-header"><div><h3>Notificaciones de {profile==='vet'?'la clínica':'tus mascotas'}</h3><p className="muted">{profile==='vet'?'Mensajes, citas y novedades de atención clínica.':'Mensajes, citas, pedidos y recordatorios de salud.'}</p></div>
   <label className="zse-toggle"><input type="checkbox" checked={enabled} onChange={e=>onEnabledChange?.(e.target.checked)}/> Notificaciones activas</label></div>
  {!enabled&&<p className="zse-notice" role="status">Avisos pausados. Puedes consultar la actividad cuando quieras.</p>}
  <p className="zse-inbox-count" role="status">{unreadLabel}</p>
  <div className="zse-filter" role="group" aria-label="Filtrar notificaciones">{filters.map(f=><button key={f.id} type="button" aria-pressed={filter===f.id} onClick={()=>setFilter(f.id)}>{f.label}{f.id==='unread'&&unread.length>0?' '+unread.length:''}</button>)}</div>
  {markable.length>0&&<button className="pp-btn alt zse-mark" type="button" onClick={()=>onMark(markable)}><Check size={14}/> Marcar avisos como leídos</button>}
  {ordered.length===0?<div className="zse-empty" role="status"><ShieldCheck size={28} aria-hidden="true"/><strong>{filter==='all'?'Todo al día':'No hay avisos en esta categoría'}</strong><p>{filter==='all'?'Aquí aparecerán los mensajes, citas y novedades de tu perfil.':'Puedes consultar las demás categorías.'}</p>{filter!=='all'&&<button className="pp-btn alt" onClick={()=>setFilter('all')}>Ver todas</button>}</div>:
   <div className="zse-feed">{ordered.map(a=>{const fresh=isContextUnread(a,receipts);const Icon=a.category==='mensaje'?MessageCircle:a.category==='cita'?CalendarClock:Bell;return <article key={a.id} className="zse-feed-row" data-unread={fresh} data-category={a.category} data-priority={a.priority}>
    <span className="zse-feed-icon"><Icon size={18} aria-hidden="true"/></span>
    <div className="zse-feed-copy">
     <div className="zse-feed-meta">
      <small>{a.category==='mensaje'?'Mensaje recibido':a.category==='cita'?'Cita próxima':a.category==='pedido'?'Pedido':profile==='vet'?'Aviso clínico':'Alerta de salud'}</small>
      {a.priority==='alta'&&<span className="zse-status zse-status-priority">Prioritaria</span>}
      {fresh&&<span className="zse-status zse-status-new">Sin leer</span>}
     </div>
     <strong>{a.title}</strong><p>{a.body}</p>
    </div>
    <div className="zse-feed-actions">
     {fresh&&a.category!=='mensaje'&&<button type="button" className="pp-btn alt" aria-label={'Marcar como leído: '+a.title} title="Marcar como leído" onClick={()=>onMark([a])}><Check size={16} aria-hidden="true"/></button>}
     <button type="button" className="pp-btn alt zse-open" aria-label={'Abrir '+a.title} onClick={()=>{onMark([a]);onOpen?.(a);}}>Abrir <ChevronRight size={16} aria-hidden="true"/></button>
    </div>
   </article>})}</div>}
  <p className="muted zse-receipt-note">La lectura de avisos se recuerda en este navegador. Los mensajes conservan el estado de lectura del chat.</p>
 </section>;
});
