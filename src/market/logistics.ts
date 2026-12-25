/** Zoovio Market Fase 4 — logística por proveedor, guías y notificaciones de envío. */

import { newMarketId, type MarketStore } from './store.ts';
import {
  MARKET_CARRIERS,
  MARKET_CARRIER_LABELS,
  MARKET_FREE_SHIPPING_MIN_COP,
  MARKET_SHIPPING_FLAT_COP,
  type MarketCarrierId,
  type MarketNotificationRecord,
  type MarketShipmentRecord,
  type MarketShippingConfigRecord,
} from './types.ts';
import { parsePositiveInt, sanitizeMarketText } from './validation.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export function isMarketCarrier(value: unknown): value is MarketCarrierId {
  return typeof value === 'string' && (MARKET_CARRIERS as readonly string[]).includes(value);
}

export function defaultShippingConfig(providerId: string, stamp = nowIso()): MarketShippingConfigRecord {
  return {
    id: providerId,
    providerId,
    carriers: ['servientrega', 'envia', 'coordinadora', 'interrapidisimo', 'entrega_local'],
    defaultCarrier: 'servientrega',
    shippingCop: MARKET_SHIPPING_FLAT_COP,
    freeShippingMinCop: MARKET_FREE_SHIPPING_MIN_COP,
    localDeliveryEnabled: true,
    localDeliveryCop: 5000,
    updatedAtIso: stamp,
  };
}

export function validateShippingConfigInput(body: Record<string, unknown>): MarketShippingConfigRecord | { error: string } {
  const carriersRaw = Array.isArray(body.carriers) ? body.carriers : [];
  const carriers = carriersRaw.filter(isMarketCarrier);
  if (carriers.length === 0) return { error: 'Selecciona al menos una transportadora.' };
  const defaultCarrier = isMarketCarrier(body.defaultCarrier) ? body.defaultCarrier : carriers[0];
  if (!carriers.includes(defaultCarrier)) return { error: 'La transportadora predeterminada debe estar habilitada.' };
  const shippingCop = parsePositiveInt(body.shippingCop ?? MARKET_SHIPPING_FLAT_COP);
  const freeShippingMinCop = parsePositiveInt(body.freeShippingMinCop ?? MARKET_FREE_SHIPPING_MIN_COP);
  const localDeliveryCop = parsePositiveInt(body.localDeliveryCop ?? 5000);
  if (shippingCop == null || shippingCop > 200_000) return { error: 'El costo de envío no es válido.' };
  if (freeShippingMinCop == null || freeShippingMinCop > 5_000_000) return { error: 'El mínimo de envío gratis no es válido.' };
  if (localDeliveryCop == null || localDeliveryCop > 200_000) return { error: 'El costo de entrega local no es válido.' };
  return {
    id: '',
    providerId: '',
    carriers,
    defaultCarrier,
    shippingCop,
    freeShippingMinCop,
    localDeliveryEnabled: body.localDeliveryEnabled !== false,
    localDeliveryCop,
    updatedAtIso: nowIso(),
  };
}

export async function getOrCreateShippingConfig(store: MarketStore, providerId: string): Promise<MarketShippingConfigRecord> {
  const existing = await store.getShippingConfig(providerId);
  if (existing) return existing;
  const created = defaultShippingConfig(providerId);
  await store.upsertShippingConfig(created);
  return created;
}

export async function loadShippingConfigMap(store: MarketStore): Promise<Map<string, MarketShippingConfigRecord>> {
  const configs = await store.listShippingConfigs();
  return new Map(configs.map((config) => [config.providerId, config]));
}

export async function saveProviderShippingConfig(
  store: MarketStore,
  providerId: string,
  body: Record<string, unknown>
): Promise<MarketShippingConfigRecord | { error: string }> {
  const parsed = validateShippingConfigInput(body);
  if ('error' in parsed) return parsed;
  const config: MarketShippingConfigRecord = {
    ...parsed,
    id: providerId,
    providerId,
    updatedAtIso: nowIso(),
  };
  await store.upsertShippingConfig(config);
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: providerId,
    actorRole: 'provider',
    action: 'shipping_config_updated',
    targetType: 'market_shipping_configs',
    targetId: providerId,
    details: `${MARKET_CARRIER_LABELS[config.defaultCarrier]} · ${config.shippingCop} COP`,
    createdAtIso: config.updatedAtIso,
  });
  return config;
}

export async function notifyBuyer(
  store: MarketStore,
  entry: Omit<MarketNotificationRecord, 'id' | 'read' | 'createdAtIso'>
): Promise<MarketNotificationRecord> {
  const notification: MarketNotificationRecord = {
    ...entry,
    id: newMarketId('mktntf'),
    read: false,
    createdAtIso: nowIso(),
  };
  await store.upsertNotification(notification);
  return notification;
}

export async function notifyShipmentChange(
  store: MarketStore,
  shipment: MarketShipmentRecord,
  previousStatus: string
): Promise<void> {
  if (shipment.status === previousStatus && !shipment.trackingCode) return;
  const carrierLabel = isMarketCarrier(shipment.carrier)
    ? MARKET_CARRIER_LABELS[shipment.carrier]
    : shipment.carrier || 'transportadora';
  await notifyBuyer(store, {
    buyerUid: shipment.buyerUid,
    providerId: shipment.providerId,
    orderId: shipment.orderId,
    kind: 'envio',
    title: `Actualización de envío: ${shipment.status}`,
    body: shipment.trackingCode
      ? `Tu envío va con ${carrierLabel}. Guía ${shipment.trackingCode}.`
      : `El proveedor actualizó el envío a ${shipment.status}.`,
  });
}

export function sanitizeTrackingUpdate(body: Record<string, unknown>): { carrier: string; trackingCode: string } {
  const carrierRaw = sanitizeMarketText(body.carrier, 80);
  const carrier = isMarketCarrier(carrierRaw) ? carrierRaw : carrierRaw;
  return {
    carrier,
    trackingCode: sanitizeMarketText(body.trackingCode, 80),
  };
}
