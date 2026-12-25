/** Zoovio Market Fase 4 — consultas de pedidos/envíos/devoluciones para PetBot, aisladas por comprador. */

import { detectClinicalMarketRequest, MARKET_CLINICAL_REFERRAL_ES } from './intelligence.ts';
import type { MarketStore } from './store.ts';
import { isMarketId } from './validation.ts';

export type MarketSupportTopic = 'pedidos' | 'envios' | 'devoluciones' | 'productos' | 'proveedores' | '';

const TOPIC_PATTERNS: Array<{ topic: MarketSupportTopic; pattern: RegExp }> = [
  { topic: 'devoluciones', pattern: /\b(devoluci[oó]n|devolver|reembolso|retorno)\b/i },
  { topic: 'envios', pattern: /\b(env[ií]o|envios|gu[ií]a|tracking|transportadora|seguimiento)\b/i },
  { topic: 'pedidos', pattern: /\b(pedido|pedidos|orden|ordenes|compra|compras|estado de mi)\b/i },
  { topic: 'proveedores', pattern: /\b(proveedor|proveedores|tienda|tiendas|comercio)\b/i },
  { topic: 'productos', pattern: /\b(producto|productos|cat[aá]logo|alimento|croquetas)\b/i },
];

export function detectMarketSupportTopic(message: string): MarketSupportTopic {
  const text = String(message || '');
  for (const item of TOPIC_PATTERNS) {
    if (item.pattern.test(text)) return item.topic;
  }
  return '';
}

export function extractMentionedOrderId(message: string): string {
  const match = String(message || '').match(/\b((?:mktord|mkt)_[a-zA-Z0-9_-]{4,80})\b/);
  return match && isMarketId(match[1]) ? match[1] : '';
}

export interface MarketSupportSnapshot {
  buyerUid: string;
  orders: Array<{ id: string; status: string; totalCop: number; paymentStatus: string }>;
  shipments: Array<{ orderId: string; status: string; carrier: string; trackingCode: string }>;
  returns: Array<{ orderId: string; status: string; reason: string }>;
}

export async function buildOwnerMarketSupportSnapshot(store: MarketStore, buyerUid: string): Promise<MarketSupportSnapshot> {
  const [orders, shipments, returns] = await Promise.all([
    store.listParentOrdersByBuyer(buyerUid),
    store.listShipmentsByBuyer(buyerUid),
    store.listReturnsByBuyer(buyerUid),
  ]);
  return {
    buyerUid,
    orders: orders.slice(0, 8).map((order) => ({
      id: order.id,
      status: String(order.status),
      totalCop: order.totalCop,
      paymentStatus: String(order.paymentStatus || ''),
    })),
    shipments: shipments.slice(0, 8).map((shipment) => ({
      orderId: shipment.orderId,
      status: shipment.status,
      carrier: shipment.carrier,
      trackingCode: shipment.trackingCode,
    })),
    returns: returns.slice(0, 8).map((item) => ({
      orderId: item.orderId,
      status: item.status,
      reason: item.reason,
    })),
  };
}

export function serializeOwnerMarketSupport(snapshot: MarketSupportSnapshot): string {
  const orders = snapshot.orders.length
    ? snapshot.orders.map((order) => `${order.id}|${order.status}|pago:${order.paymentStatus || 'n/a'}|${order.totalCop} COP`).join('\n')
    : 'Sin pedidos propios.';
  const shipments = snapshot.shipments.length
    ? snapshot.shipments.map((item) => `${item.orderId}|${item.status}|${item.carrier || 'sin transportadora'}|${item.trackingCode || 'sin guía'}`).join('\n')
    : 'Sin envíos propios.';
  const returns = snapshot.returns.length
    ? snapshot.returns.map((item) => `${item.orderId}|${item.status}|${item.reason}`).join('\n')
    : 'Sin devoluciones propias.';
  return [
    'PEDIDOS DEL PROPIETARIO AUTENTICADO (nunca de otros usuarios):',
    orders,
    'ENVÍOS DEL PROPIETARIO:',
    shipments,
    'DEVOLUCIONES DEL PROPIETARIO:',
    returns,
    'No reveles pedidos, envíos ni datos de otros compradores. No diagnostiques ni prescribas.',
  ].join('\n');
}

export async function answerOwnerMarketSupport(params: {
  store: MarketStore;
  buyerUid: string;
  message: string;
}): Promise<{ handled: boolean; blocked: boolean; reply: string }> {
  if (detectClinicalMarketRequest(params.message)) {
    return { handled: true, blocked: true, reply: MARKET_CLINICAL_REFERRAL_ES };
  }
  const topic = detectMarketSupportTopic(params.message);
  if (!topic) return { handled: false, blocked: false, reply: '' };

  const mentioned = extractMentionedOrderId(params.message);
  if (mentioned) {
    const order = await params.store.getOrder(mentioned);
    if (!order || order.buyerUid !== params.buyerUid) {
      return {
        handled: true,
        blocked: true,
        reply: 'Solo puedo consultar pedidos, envíos y devoluciones de tu propia cuenta. No tengo acceso a compras de otros usuarios.',
      };
    }
  }

  const snapshot = await buildOwnerMarketSupportSnapshot(params.store, params.buyerUid);
  if (topic === 'devoluciones') {
    const lines = snapshot.returns.length
      ? snapshot.returns.map((item) => `Pedido ${item.orderId}: ${item.status}.`).join(' ')
      : 'No tienes devoluciones registradas. Puedes solicitarla desde Mis pedidos si el pedido ya está pagado.';
    return { handled: true, blocked: false, reply: `${lines} El reembolso no se ejecuta sin confirmación de la pasarela.` };
  }
  if (topic === 'envios') {
    const lines = snapshot.shipments.length
      ? snapshot.shipments.map((item) => `Pedido ${item.orderId}: ${item.status}${item.trackingCode ? `, guía ${item.trackingCode}` : ''}${item.carrier ? ` (${item.carrier})` : ''}.`).join(' ')
      : 'Aún no hay envíos asociados a tu cuenta.';
    return { handled: true, blocked: false, reply: lines };
  }
  if (topic === 'pedidos') {
    const lines = snapshot.orders.length
      ? snapshot.orders.map((item) => `Pedido ${item.id}: ${item.status}, total ${item.totalCop} COP.`).join(' ')
      : 'No encontré pedidos en tu historial de Zoovio Market.';
    return { handled: true, blocked: false, reply: lines };
  }
  if (topic === 'proveedores') {
    const providers = (await params.store.listProviders()).filter((provider) => provider.status === 'aprobado').slice(0, 6);
    const lines = providers.length
      ? providers.map((provider) => `${provider.commercialName} (${provider.city})`).join(', ')
      : 'No hay proveedores aprobados visibles ahora.';
    return { handled: true, blocked: false, reply: `Proveedores publicados: ${lines}.` };
  }
  const products = (await params.store.listProducts()).filter((product) => product.publicationStatus === 'publicado').slice(0, 6);
  const lines = products.length
    ? products.map((product) => `${product.name} · ${product.priceCop} COP`).join(', ')
    : 'No hay productos publicados ahora.';
  return {
    handled: true,
    blocked: false,
    reply: `Productos publicados: ${lines}. Las sugerencias de compra no diagnostican ni sustituyen al veterinario.`,
  };
}
