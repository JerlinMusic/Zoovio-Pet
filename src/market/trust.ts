/** Zoovio Market Fase 4 — protección comercial y alertas de operaciones sospechosas. */

import { newMarketId, type MarketStore } from './store.ts';
import type { MarketTrustAlertKind, MarketTrustAlertRecord } from './types.ts';

function nowIso(): string {
  return new Date().toISOString();
}

async function openAlert(
  store: MarketStore,
  alert: Omit<MarketTrustAlertRecord, 'id' | 'status' | 'resolvedByUid' | 'resolutionNotes' | 'createdAtIso' | 'updatedAtIso'>
): Promise<MarketTrustAlertRecord | null> {
  const existing = (await store.listTrustAlerts()).find(
    (item) => item.status === 'abierta' && item.kind === alert.kind && item.targetId === alert.targetId
  );
  if (existing) return existing;
  const stamp = nowIso();
  const record: MarketTrustAlertRecord = {
    ...alert,
    id: newMarketId('mktalt'),
    status: 'abierta',
    resolvedByUid: '',
    resolutionNotes: '',
    createdAtIso: stamp,
    updatedAtIso: stamp,
  };
  await store.upsertTrustAlert(record);
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: 'system',
    actorRole: 'system',
    action: `trust_alert_${alert.kind}`,
    targetType: alert.targetType,
    targetId: alert.targetId,
    details: alert.details,
    createdAtIso: stamp,
  });
  return record;
}

export async function scanMarketTrust(store: MarketStore): Promise<MarketTrustAlertRecord[]> {
  const [orders, products, providers, logs] = await Promise.all([
    store.listParentOrders(),
    store.listProducts(),
    store.listProviders(),
    store.listAuditLogs(200),
  ]);
  const created: MarketTrustAlertRecord[] = [];
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;

  const recentByBuyer = new Map<string, number>();
  for (const order of orders) {
    const createdAt = Date.parse(order.createdAtIso);
    if (!Number.isFinite(createdAt) || now - createdAt > windowMs) continue;
    recentByBuyer.set(order.buyerUid, (recentByBuyer.get(order.buyerUid) || 0) + 1);
  }
  for (const [buyerUid, count] of recentByBuyer) {
    if (count < 4) continue;
    const alert = await openAlert(store, {
      kind: 'pico_pedidos',
      severity: count >= 8 ? 'alta' : 'media',
      targetType: 'market_orders',
      targetId: buyerUid,
      providerId: '',
      buyerUid,
      details: `Pico anómalo: ${count} pedidos en 15 minutos.`,
    });
    if (alert) created.push(alert);
  }

  const pricesByCategory = new Map<string, number[]>();
  for (const product of products.filter((item) => item.publicationStatus === 'publicado')) {
    const list = pricesByCategory.get(product.categoryId) || [];
    list.push(product.priceCop);
    pricesByCategory.set(product.categoryId, list);
  }
  for (const product of products) {
    const prices = (pricesByCategory.get(product.categoryId) || []).slice().sort((a, b) => a - b);
    const median = prices.length ? prices[Math.floor(prices.length / 2)] : product.priceCop;
    const irregular = product.priceCop < 500 || (median > 0 && (product.priceCop > median * 8 || product.priceCop * 8 < median));
    if (!irregular) continue;
    const alert = await openAlert(store, {
      kind: 'precio_irregular',
      severity: 'media',
      targetType: 'market_products',
      targetId: product.id,
      providerId: product.providerId,
      buyerUid: '',
      details: `Precio irregular en ${product.name}: ${product.priceCop} COP frente a mediana ${median} COP.`,
    });
    if (alert) created.push(alert);
  }

  const reportsByTarget = new Map<string, number>();
  for (const log of logs) {
    if (!['product_rechazado', 'product_pausado', 'provider_observado', 'provider_rechazado'].includes(log.action)) continue;
    reportsByTarget.set(log.targetId, (reportsByTarget.get(log.targetId) || 0) + 1);
  }
  for (const product of products) {
    const count = reportsByTarget.get(product.id) || 0;
    if (count < 2) continue;
    const alert = await openAlert(store, {
      kind: 'reportes_repetidos',
      severity: 'alta',
      targetType: 'market_products',
      targetId: product.id,
      providerId: product.providerId,
      buyerUid: '',
      details: `El producto ${product.name} acumula ${count} reportes o moderaciones.`,
    });
    if (alert) created.push(alert);
  }
  for (const provider of providers) {
    const count = reportsByTarget.get(provider.id) || 0;
    if (count < 2 && provider.status !== 'observado') continue;
    if (count < 2) continue;
    const alert = await openAlert(store, {
      kind: 'reportes_repetidos',
      severity: 'alta',
      targetType: 'market_providers',
      targetId: provider.id,
      providerId: provider.id,
      buyerUid: '',
      details: `El proveedor ${provider.commercialName} acumula ${count} observaciones o rechazos.`,
    });
    if (alert) created.push(alert);
  }

  const failedAttempts = logs.filter((log) =>
    ['checkout_rejected', 'payment_rejected', 'cart_rejected'].includes(log.action)
  );
  const attemptsByActor = new Map<string, number>();
  for (const log of failedAttempts) {
    attemptsByActor.set(log.actorUid, (attemptsByActor.get(log.actorUid) || 0) + 1);
  }
  for (const [actorUid, count] of attemptsByActor) {
    if (count < 5) continue;
    const alert = await openAlert(store, {
      kind: 'intentos_anormales',
      severity: 'media',
      targetType: 'market_audit_logs',
      targetId: actorUid,
      providerId: '',
      buyerUid: actorUid,
      details: `Intentos anormales detectados: ${count} rechazos recientes.`,
    });
    if (alert) created.push(alert);
  }

  return created;
}

export async function recordSuspiciousAttempt(
  store: MarketStore,
  actorUid: string,
  action: string,
  details: string
): Promise<void> {
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid,
    actorRole: 'buyer',
    action,
    targetType: 'market_orders',
    targetId: actorUid,
    details,
    createdAtIso: nowIso(),
  });
}

export async function resolveTrustAlert(
  store: MarketStore,
  alertId: string,
  adminUid: string,
  notes: string
): Promise<MarketTrustAlertRecord | { error: string }> {
  const alert = await store.getTrustAlert(alertId);
  if (!alert) return { error: 'Alerta no encontrada.' };
  const next: MarketTrustAlertRecord = {
    ...alert,
    status: 'resuelta',
    resolvedByUid: adminUid,
    resolutionNotes: notes,
    updatedAtIso: nowIso(),
  };
  await store.upsertTrustAlert(next);
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: adminUid,
    actorRole: 'admin',
    action: 'trust_alert_resolved',
    targetType: 'market_trust_alerts',
    targetId: alert.id,
    details: notes || alert.details,
    createdAtIso: next.updatedAtIso,
  });
  return next;
}

export async function moderateTrustTarget(
  store: MarketStore,
  adminUid: string,
  action: 'pausar_producto' | 'suspender_proveedor',
  targetId: string,
  notes: string
): Promise<{ ok: true } | { error: string }> {
  const stamp = nowIso();
  if (action === 'pausar_producto') {
    const product = await store.getProduct(targetId);
    if (!product) return { error: 'Producto no encontrado.' };
    await store.upsertProduct({
      ...product,
      publicationStatus: 'pausado',
      featured: false,
      reviewedByUid: adminUid,
      reviewNotes: notes || 'Pausado por protección comercial',
      updatedAtIso: stamp,
    });
  } else {
    const provider = await store.getProvider(targetId);
    if (!provider) return { error: 'Proveedor no encontrado.' };
    await store.upsertProvider({
      ...provider,
      status: 'observado',
      reviewedByUid: adminUid,
      reviewNotes: notes || 'Suspendido por protección comercial',
      updatedAtIso: stamp,
    });
  }
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: adminUid,
    actorRole: 'admin',
    action,
    targetType: action === 'pausar_producto' ? 'market_products' : 'market_providers',
    targetId,
    details: notes || action,
    createdAtIso: stamp,
  });
  await scanMarketTrust(store);
  return { ok: true };
}

export type { MarketTrustAlertKind };
