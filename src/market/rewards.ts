/** Zoovio Market Fase 4 — Zoovio Rewards. El servidor calcula y valida puntos y canjes. */

import { newMarketId, type MarketStore } from './store.ts';
import {
  MARKET_POINTS_PER_1000_COP,
  MARKET_REWARD_CATALOG,
  MARKET_TIER_THRESHOLDS,
  type MarketOrderRecord,
  type MarketPromotionRecord,
  type MarketRewardAccountRecord,
  type MarketRewardLedgerRecord,
  type MarketRewardTier,
} from './types.ts';
import { notifyBuyer } from './logistics.ts';
import { sanitizeMarketText } from './validation.ts';

function nowIso(): string {
  return new Date().toISOString();
}

export function tierForLifetimePoints(lifetimePoints: number): MarketRewardTier {
  if (lifetimePoints >= MARKET_TIER_THRESHOLDS.platino) return 'platino';
  if (lifetimePoints >= MARKET_TIER_THRESHOLDS.oro) return 'oro';
  if (lifetimePoints >= MARKET_TIER_THRESHOLDS.plata) return 'plata';
  return 'bronce';
}

export function pointsForPaidAmount(amountCop: number, tier: MarketRewardTier): number {
  if (amountCop <= 0) return 0;
  const base = Math.floor(amountCop / 1000) * MARKET_POINTS_PER_1000_COP;
  const multiplier = tier === 'platino' ? 1.5 : tier === 'oro' ? 1.25 : tier === 'plata' ? 1.1 : 1;
  return Math.max(0, Math.floor(base * multiplier));
}

export function emptyRewardAccount(buyerUid: string, stamp = nowIso()): MarketRewardAccountRecord {
  return {
    id: buyerUid,
    buyerUid,
    points: 0,
    lifetimePoints: 0,
    tier: 'bronce',
    updatedAtIso: stamp,
  };
}

export async function getOrCreateRewardAccount(store: MarketStore, buyerUid: string): Promise<MarketRewardAccountRecord> {
  const existing = await store.getRewardAccount(buyerUid);
  if (existing) return existing;
  const created = emptyRewardAccount(buyerUid);
  await store.upsertRewardAccount(created);
  return created;
}

async function appendLedger(
  store: MarketStore,
  entry: Omit<MarketRewardLedgerRecord, 'id' | 'createdAtIso'>
): Promise<MarketRewardLedgerRecord> {
  const record: MarketRewardLedgerRecord = {
    ...entry,
    id: newMarketId('mktrew'),
    createdAtIso: nowIso(),
  };
  await store.appendRewardLedger(record);
  return record;
}

export async function awardRewardsForPaidOrder(
  store: MarketStore,
  order: MarketOrderRecord
): Promise<MarketRewardAccountRecord | null> {
  if (order.kind !== 'parent') return null;
  if (!['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado'].includes(String(order.status))) return null;
  const ledger = await store.listRewardLedgerByBuyer(order.buyerUid);
  if (ledger.some((item) => item.kind === 'earn' && item.orderId === order.id)) {
    return getOrCreateRewardAccount(store, order.buyerUid);
  }
  const account = await getOrCreateRewardAccount(store, order.buyerUid);
  const earned = pointsForPaidAmount(order.merchandiseSubtotalCop - order.discountCop, account.tier);
  if (earned <= 0) return account;
  const nextLifetime = account.lifetimePoints + earned;
  const next: MarketRewardAccountRecord = {
    ...account,
    points: account.points + earned,
    lifetimePoints: nextLifetime,
    tier: tierForLifetimePoints(nextLifetime),
    updatedAtIso: nowIso(),
  };
  await store.upsertRewardAccount(next);
  await appendLedger(store, {
    buyerUid: order.buyerUid,
    kind: 'earn',
    points: earned,
    balanceAfter: next.points,
    orderId: order.id,
    rewardId: '',
    details: `Puntos por pedido ${order.id}`,
  });
  await notifyBuyer(store, {
    buyerUid: order.buyerUid,
    providerId: '',
    orderId: order.id,
    kind: 'recompensa',
    title: 'Sumaste puntos Zoovio Rewards',
    body: `Ganaste ${earned} puntos. Nivel actual: ${next.tier}.`,
  });
  return next;
}

export async function syncBuyerRewardsFromPaidOrders(store: MarketStore, buyerUid: string): Promise<MarketRewardAccountRecord> {
  const orders = await store.listParentOrdersByBuyer(buyerUid);
  for (const order of orders) {
    await awardRewardsForPaidOrder(store, order);
  }
  return getOrCreateRewardAccount(store, buyerUid);
}

export async function redeemReward(
  store: MarketStore,
  buyerUid: string,
  rewardIdRaw: unknown
): Promise<{ account: MarketRewardAccountRecord; promotion: MarketPromotionRecord } | { error: string }> {
  const rewardId = sanitizeMarketText(rewardIdRaw, 40);
  const catalogItem = MARKET_REWARD_CATALOG.find((item) => item.id === rewardId);
  if (!catalogItem) return { error: 'La recompensa no existe.' };
  const account = await syncBuyerRewardsFromPaidOrders(store, buyerUid);
  if (account.points < catalogItem.pointsCost) {
    return { error: 'No tienes puntos suficientes para este canje.' };
  }
  const stamp = nowIso();
  const next: MarketRewardAccountRecord = {
    ...account,
    points: account.points - catalogItem.pointsCost,
    updatedAtIso: stamp,
  };
  const code = `RW${buyerUid.slice(0, 4).toUpperCase()}${Date.now().toString(36).toUpperCase()}`.slice(0, 16);
  const promotion: MarketPromotionRecord = {
    id: newMarketId('mktprm'),
    code,
    type: catalogItem.type,
    value: catalogItem.value,
    minSubtotalCop: 0,
    providerId: '',
    active: true,
    startsAtIso: stamp,
    endsAtIso: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    createdAtIso: stamp,
    updatedAtIso: stamp,
  };
  await store.upsertRewardAccount(next);
  await store.upsertPromotion(promotion);
  await appendLedger(store, {
    buyerUid,
    kind: 'redeem',
    points: -catalogItem.pointsCost,
    balanceAfter: next.points,
    orderId: '',
    rewardId: catalogItem.id,
    details: `Canje ${catalogItem.name}. Cupón ${code}. El cliente no puede alterar el saldo.`,
  });
  await notifyBuyer(store, {
    buyerUid,
    providerId: '',
    orderId: '',
    kind: 'recompensa',
    title: 'Canje de recompensa confirmado',
    body: `Canjeaste ${catalogItem.name}. Usa el cupón ${code} en el carrito.`,
  });
  return { account: next, promotion };
}

export function publicRewardCatalog() {
  return MARKET_REWARD_CATALOG.map((item) => ({ ...item }));
}
