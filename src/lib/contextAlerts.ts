import type { Appointment, ChatThread, ClinicVetOp } from '../types/zoovioPet';
import type { SmartOwnerNotification } from './zoovioPet';

export interface ContextAlert {
  id: string;
  category: 'mensaje' | 'cita' | 'alerta' | 'pedido';
  title: string;
  body: string;
  target: string;
  petId?: string;
  count?: number;
  priority?: 'alta' | 'media' | 'baja';
  revision?: string;
  timestamp?: number;
  pushIds?: string[];
  pushRead?: boolean;
  pushType?: import('../types/zoovioPet').PushAlertType;
}

export function collectContextAlerts(params: {
  uid: string; role: 'owner' | 'vet'; clinicOwnerId?: string; clinicId?: string;
  threads: ChatThread[]; appointments: Appointment[]; ownerAlerts?: SmartOwnerNotification[];
  today: string; clinicOps?: ClinicVetOp[]; ownerPetIds?: string[];
  buyerOrders?: Array<{ id: string; status: string; shipmentStatus?: string; returnStatus?: string }>;
}): ContextAlert[] {
  const { uid, role, clinicOwnerId, clinicId } = params;
  if (!uid || (role === 'vet' && (!clinicOwnerId || !clinicId))) return [];
  const scoped = (item: {ownerId: string; clinicOwnerId: string; clinicId: string}) =>
    role === 'owner' ? item.ownerId === uid : item.clinicOwnerId === clinicOwnerId && item.clinicId === clinicId;
  const messages = params.threads.filter(scoped).flatMap(thread => {
    const count = role === 'owner' ? thread.unreadOwnerCount || 0 : thread.unreadVetCount || 0;
    if (!count && thread.lastSenderRole === role) return [];
    if (!count && !thread.lastMessage) return [];
    return [{ id: 'message:'+thread.id, category: 'mensaje' as const,
      title: role === 'owner' ? thread.clinicName : thread.petName,
      body: count ? `${count} mensaje(s) sin leer` : 'Último mensaje recibido',
      target: thread.id, petId: thread.petId, count, priority: count ? 'alta' as const : 'baja' as const, timestamp: thread.lastMessageAt?.toMillis?.() || 0 }];
  });
  const appointments = params.appointments.filter(a => scoped(a) && ['solicitada','confirmada','reprogramada'].includes(a.status) && a.requestedDate >= params.today)
    .sort((a,b) => a.requestedDate.localeCompare(b.requestedDate) || a.requestedTime.localeCompare(b.requestedTime))
    .map(a => ({id:'appointment:'+a.id,category:'cita' as const,title:`Cita ${a.status} · ${role === 'owner' ? a.clinicName : a.petName}`,body:`${a.requestedDate} · ${a.requestedTime}`,target:a.id,petId:a.petId,priority:(a.requestedDate===params.today || (role==='vet' && a.status==='solicitada') ? 'alta' : 'media') as 'alta'|'media',revision:[a.status,a.requestedDate,a.requestedTime].join(':')}));
  const other = role === 'owner' ? (params.ownerAlerts || []).filter(a=>a.category !== 'cita' && (!a.petId || params.ownerPetIds?.includes(a.petId))).map(a=>({id:a.id,category:'alerta' as const,title:a.title,body:a.description,target:a.actionSection,petId:a.petId,priority:a.priority,revision:a.priority})) : [];
  const clinical = role === 'vet' ? (params.clinicOps || []).filter(op=>op.clinicOwnerId===clinicOwnerId && op.clinicId===clinicId && op.opType==='triage' && ['en_espera','en_atencion'].includes(op.status))
    .map(op=>({id:'triage:'+op.id,category:'alerta' as const,title:'Triaje · '+op.title,body:'Paciente pendiente de atención',target:'triaje',petId:op.petId,priority:'alta' as const,revision:op.status})) : [];
  const orders = role === 'owner' ? (params.buyerOrders || [])
    .filter(o => ['pendiente_pago','pagado','en_preparacion','parcialmente_enviado','enviado'].includes(o.status) || (o.returnStatus && o.returnStatus !== 'rechazada'))
    .map(o => ({ id: 'order:'+o.id, category: 'pedido' as const,
      title: o.returnStatus ? 'Devolución en revisión' : o.status === 'pendiente_pago' ? 'Pedido pendiente de pago' : 'Tu pedido va en camino',
      body: 'Consulta el seguimiento en Mis pedidos de Zoovio Market.',
      target: 'market-pedidos', priority: (o.status === 'pendiente_pago' ? 'alta' : 'media') as 'alta'|'media',
      revision: [o.status, o.shipmentStatus || '', o.returnStatus || ''].join(':') })) : [];
  return [...messages, ...appointments, ...clinical, ...orders, ...other];
}

export function readContextAlertsEnabled(uid: string): boolean {
  try { return localStorage.getItem('zoovio.alerts.enabled:'+uid) !== 'false'; } catch { return true; }
}
export function writeContextAlertsEnabled(uid: string, enabled: boolean): void {
  try { localStorage.setItem('zoovio.alerts.enabled:'+uid, String(enabled)); } catch { /* optional device preference */ }
}
