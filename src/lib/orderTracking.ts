/** Seguimiento comercial legible para el comprador: estados en lenguaje claro,
 * sin identificadores internos del proveedor. */
export interface OrderTrackingStep { id: string; label: string; state: 'done' | 'current' | 'pending' | 'alert'; }

const ORDER_LABELS: Record<string, string> = {
  pendiente_pago: 'Pendiente de pago', pagado: 'Pagado', en_preparacion: 'En preparación',
  parcialmente_enviado: 'Envío parcial', enviado: 'Enviado', completado: 'Entregado',
  cancelado: 'Cancelado', devuelto: 'Devuelto',
};
const SHIPMENT_LABELS: Record<string, string> = {
  pendiente: 'Preparando envío', despachado: 'Despachado', en_transito: 'En tránsito',
  entregado: 'Entregado', devuelto: 'Devuelto', incidencia: 'Incidencia en la entrega',
};
export const orderStatusLabel = (s: string) => ORDER_LABELS[s] ?? 'En proceso';
export const shipmentStatusLabel = (s: string) => SHIPMENT_LABELS[s] ?? 'En proceso';

export function buildOrderTimeline(orderStatus: string, shipmentStatuses: string[] = [], returnStatus?: string): OrderTrackingStep[] {
  if (orderStatus === 'cancelado') return [{ id: 'cancelado', label: 'Pedido cancelado', state: 'alert' }];
  const shipped = shipmentStatuses.some(s => ['despachado', 'en_transito', 'entregado'].includes(s)) || ['parcialmente_enviado', 'enviado', 'completado'].includes(orderStatus);
  const delivered = orderStatus === 'completado' || (shipmentStatuses.length > 0 && shipmentStatuses.every(s => s === 'entregado'));
  const paid = orderStatus !== 'pendiente_pago';
  const steps: OrderTrackingStep[] = [
    { id: 'pedido', label: 'Pedido creado', state: 'done' },
    { id: 'pago', label: paid ? 'Pago confirmado' : 'Pendiente de pago', state: paid ? 'done' : 'current' },
    { id: 'preparacion', label: 'Preparación en tienda', state: shipped ? 'done' : paid ? 'current' : 'pending' },
    { id: 'envio', label: shipmentStatuses.includes('incidencia') ? 'Incidencia en la entrega' : 'En camino', state: shipmentStatuses.includes('incidencia') ? 'alert' : delivered ? 'done' : shipped ? 'current' : 'pending' },
    { id: 'entrega', label: 'Entregado', state: delivered ? 'done' : 'pending' },
  ];
  if (returnStatus) steps.push({ id: 'devolucion', label: returnStatus === 'rechazada' ? 'Devolución no aprobada' : returnStatus === 'aprobada' ? 'Devolución aprobada' : 'Devolución en revisión', state: returnStatus === 'rechazada' ? 'alert' : returnStatus === 'aprobada' ? 'done' : 'current' });
  return steps;
}
