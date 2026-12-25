/** Zoovio Market Fase 4 — solicitudes de devolución sin reembolso automático. */

import { notifyBuyer } from './logistics.ts';
import { newMarketId, type MarketStore } from './store.ts';
import type { MarketReturnRecord } from './types.ts';
import { isMarketId, sanitizeMarketText } from './validation.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export async function requestOrderReturn(
  store: MarketStore,
  buyerUid: string,
  body: Record<string, unknown>
): Promise<MarketReturnRecord | { error: string }> {
  const orderId = sanitizeMarketText(body.orderId, 128);
  const reason = sanitizeMarketText(body.reason, 240);
  if (!isMarketId(orderId) || reason.length < 5) return { error: 'Indica el pedido y el motivo de la devolución.' };
  const order = await store.getOrder(orderId);
  if (!order || order.kind !== 'parent' || order.buyerUid !== buyerUid) return { error: 'Pedido no encontrado.' };
  if (!['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado'].includes(String(order.status))) {
    return { error: 'Solo se pueden solicitar devoluciones de pedidos pagados o entregados.' };
  }
  const existing = (await store.listReturnsByBuyer(buyerUid)).find((item) => item.orderId === orderId && item.status !== 'rechazada');
  if (existing) return { error: 'Ya existe una solicitud de devolución para este pedido.' };
  const stamp = nowIso();
  const record: MarketReturnRecord = {
    id: newMarketId('mktret'),
    buyerUid,
    orderId,
    suborderId: order.suborderIds[0] || '',
    providerId: '',
    reason,
    status: 'solicitada',
    createdAtIso: stamp,
    updatedAtIso: stamp,
  };
  await store.upsertReturn(record);
  await notifyBuyer(store, {
    buyerUid,
    providerId: '',
    orderId,
    kind: 'devolucion',
    title: 'Devolución solicitada',
    body: 'Tu solicitud quedó en revisión. El reembolso no se ejecuta sin confirmación de la pasarela.',
  });
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: buyerUid,
    actorRole: 'buyer',
    action: 'return_requested',
    targetType: 'market_returns',
    targetId: record.id,
    details: reason,
    createdAtIso: stamp,
  });
  return record;
}
