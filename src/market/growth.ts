/** Zoovio Market Fase 4 — compras recurrentes voluntarias, sin cobro automático. */

import { addCartItem } from './commerce.ts';
import { notifyBuyer } from './logistics.ts';
import { newMarketId, type MarketStore } from './store.ts';
import {
  MARKET_SUBSCRIPTION_FREQUENCIES,
  type MarketReplenishmentReminderRecord,
  type MarketSubscriptionFrequency,
  type MarketSubscriptionRecord,
} from './types.ts';
import { isMarketId, parsePositiveInt, sanitizeMarketText } from './validation.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function addDaysIso(fromIso: string, days: number): string {
  return new Date(new Date(fromIso).getTime() + days * 24 * 60 * 60 * 1000).toISOString();
}

export function isSubscriptionFrequency(value: unknown): value is MarketSubscriptionFrequency {
  return typeof value === 'number' && (MARKET_SUBSCRIPTION_FREQUENCIES as readonly number[]).includes(value);
}

export async function createSubscription(
  store: MarketStore,
  buyerUid: string,
  body: Record<string, unknown>
): Promise<MarketSubscriptionRecord | { error: string }> {
  const productId = sanitizeMarketText(body.productId, 128);
  const quantity = parsePositiveInt(body.quantity ?? 1) ?? 0;
  const frequencyDays = parsePositiveInt(body.frequencyDays ?? 30);
  if (!isMarketId(productId) || quantity < 1 || quantity > 20) return { error: 'El producto o la cantidad no son válidos.' };
  if (!isSubscriptionFrequency(frequencyDays)) return { error: 'La frecuencia debe ser 15, 30, 45, 60 o 90 días.' };
  const product = await store.getProduct(productId);
  const provider = product ? await store.getProvider(product.providerId) : null;
  if (!product || product.publicationStatus !== 'publicado' || provider?.status !== 'aprobado') {
    return { error: 'El producto no está disponible para reposición.' };
  }
  const existing = (await store.listSubscriptionsByBuyer(buyerUid)).find(
    (item) => item.productId === productId && item.status !== 'cancelada'
  );
  if (existing) return { error: 'Ya tienes una suscripción voluntaria para este producto.' };
  const stamp = nowIso();
  const subscription: MarketSubscriptionRecord = {
    id: newMarketId('mktsubsc'),
    buyerUid,
    productId,
    providerId: product.providerId,
    productName: product.name,
    quantity,
    frequencyDays,
    status: 'activa',
    nextRunAtIso: addDaysIso(stamp, frequencyDays),
    lastDraftOrderId: '',
    voluntary: true,
    autoCharge: false,
    createdAtIso: stamp,
    updatedAtIso: stamp,
  };
  await store.upsertSubscription(subscription);
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: buyerUid,
    actorRole: 'buyer',
    action: 'subscription_created',
    targetType: 'market_subscriptions',
    targetId: subscription.id,
    details: `${product.name} cada ${frequencyDays} días. Sin cobro automático.`,
    createdAtIso: stamp,
  });
  return subscription;
}

export async function updateSubscription(
  store: MarketStore,
  buyerUid: string,
  subscriptionId: string,
  body: Record<string, unknown>
): Promise<MarketSubscriptionRecord | { error: string }> {
  const existing = await store.getSubscription(subscriptionId);
  if (!existing || existing.buyerUid !== buyerUid) return { error: 'Suscripción no encontrada.' };
  if (existing.status === 'cancelada') return { error: 'La suscripción ya está cancelada.' };
  const action = sanitizeMarketText(body.action, 24);
  const stamp = nowIso();
  let next = { ...existing, updatedAtIso: stamp };
  if (action === 'pausar') next = { ...next, status: 'pausada' };
  else if (action === 'reanudar') next = { ...next, status: 'activa', nextRunAtIso: addDaysIso(stamp, existing.frequencyDays) };
  else if (action === 'cancelar') next = { ...next, status: 'cancelada' };
  else if (action === 'frecuencia') {
    const frequencyDays = parsePositiveInt(body.frequencyDays);
    if (!isSubscriptionFrequency(frequencyDays)) return { error: 'La frecuencia debe ser 15, 30, 45, 60 o 90 días.' };
    next = { ...next, frequencyDays, nextRunAtIso: addDaysIso(stamp, frequencyDays) };
  } else {
    return { error: 'Acción de suscripción inválida.' };
  }
  await store.upsertSubscription(next);
  await notifyBuyer(store, {
    buyerUid,
    providerId: next.providerId,
    orderId: '',
    kind: 'suscripcion',
    title: `Suscripción ${next.status}`,
    body: `${next.productName}: ${action}. No hay cobro automático.`,
  });
  return next;
}

export async function processDueSubscriptions(store: MarketStore, buyerUid?: string, now = nowIso()): Promise<MarketReplenishmentReminderRecord[]> {
  const subscriptions = buyerUid ? await store.listSubscriptionsByBuyer(buyerUid) : await store.listSubscriptions();
  const created: MarketReplenishmentReminderRecord[] = [];
  for (const subscription of subscriptions) {
    if (subscription.status !== 'activa' || subscription.nextRunAtIso > now) continue;
    const pending = (await store.listRemindersByBuyer(subscription.buyerUid)).find(
      (item) => item.subscriptionId === subscription.id && item.status === 'pendiente'
    );
    if (pending) continue;
    const reminder: MarketReplenishmentReminderRecord = {
      id: newMarketId('mktrem'),
      buyerUid: subscription.buyerUid,
      subscriptionId: subscription.id,
      productId: subscription.productId,
      providerId: subscription.providerId,
      productName: subscription.productName,
      quantity: subscription.quantity,
      status: 'pendiente',
      dueAtIso: subscription.nextRunAtIso,
      draftOrderId: '',
      message: `Reposición sugerida de ${subscription.productName}. Confirma para agregar al carrito. No se cobra automáticamente.`,
      createdAtIso: now,
      updatedAtIso: now,
    };
    await store.upsertReminder(reminder);
    await store.upsertSubscription({
      ...subscription,
      nextRunAtIso: addDaysIso(now, subscription.frequencyDays),
      lastDraftOrderId: reminder.id,
      updatedAtIso: now,
    });
    await notifyBuyer(store, {
      buyerUid: subscription.buyerUid,
      providerId: subscription.providerId,
      orderId: '',
      kind: 'reposicion',
      title: 'Recordatorio de reposición',
      body: reminder.message,
    });
    created.push(reminder);
  }
  return created;
}

export async function confirmReminder(
  store: MarketStore,
  buyerUid: string,
  reminderId: string
): Promise<{ reminder: MarketReplenishmentReminderRecord } | { error: string }> {
  const reminder = await store.getReminder(reminderId);
  if (!reminder || reminder.buyerUid !== buyerUid) return { error: 'Recordatorio no encontrado.' };
  if (reminder.status !== 'pendiente') return { error: 'El recordatorio ya fue atendido.' };
  const added = await addCartItem(store, buyerUid, reminder.productId, reminder.quantity);
  if ('error' in added) return added;
  const next = { ...reminder, status: 'confirmado' as const, updatedAtIso: nowIso() };
  await store.upsertReminder(next);
  return { reminder: next };
}

export async function skipReminder(
  store: MarketStore,
  buyerUid: string,
  reminderId: string
): Promise<MarketReplenishmentReminderRecord | { error: string }> {
  const reminder = await store.getReminder(reminderId);
  if (!reminder || reminder.buyerUid !== buyerUid) return { error: 'Recordatorio no encontrado.' };
  if (reminder.status !== 'pendiente') return { error: 'El recordatorio ya fue atendido.' };
  const next = { ...reminder, status: 'omitido' as const, updatedAtIso: nowIso() };
  await store.upsertReminder(next);
  return next;
}

export async function suggestReplenishmentFromHistory(store: MarketStore, buyerUid: string) {
  const orders = (await store.listParentOrdersByBuyer(buyerUid)).filter((order) =>
    ['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado'].includes(String(order.status))
  );
  const lastByProduct = new Map<string, { productId: string; name: string; lastBoughtAtIso: string; quantity: number }>();
  for (const order of orders) {
    for (const item of order.items) {
      const product = await store.getProduct(item.productId);
      if (!product) continue;
      if (!['alimentacion', 'higiene'].includes(product.categoryId) && !product.categoryId.startsWith('alimentacion') && !product.categoryId.startsWith('higiene')) {
        continue;
      }
      const current = lastByProduct.get(item.productId);
      if (!current || current.lastBoughtAtIso < order.createdAtIso) {
        lastByProduct.set(item.productId, {
          productId: item.productId,
          name: item.name,
          lastBoughtAtIso: order.createdAtIso,
          quantity: item.quantity,
        });
      }
    }
  }
  return [...lastByProduct.values()];
}
