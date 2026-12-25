/** Zoovio Market Fase 4 — inteligencia comercial aislada por rol. */

import { MARKET_LOW_STOCK_THRESHOLD, type MarketOrderRecord, type MarketProductRecord } from './types.ts';
import type { MarketStore } from './store.ts';

const PAID_STATUSES = new Set(['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado', 'preparando', 'enviado', 'entregado']);

function isPaidLike(order: MarketOrderRecord): boolean {
  return PAID_STATUSES.has(String(order.status));
}

export interface MarketAdminAnalytics {
  topProducts: Array<{ productId: string; name: string; quantity: number; revenueCop: number }>;
  demandByCategory: Array<{ categoryId: string; quantity: number; revenueCop: number }>;
  lowStock: Array<{ productId: string; name: string; providerId: string; stock: number }>;
  buyerBehavior: { buyers: number; repurchaseBuyers: number; averageTicketCop: number; paidOrders: number };
  providerPerformance: Array<{ providerId: string; commercialName: string; paidSuborders: number; merchandiseCop: number; payoutCop: number }>;
}

export interface MarketProviderAnalytics {
  providerId: string;
  topProducts: Array<{ productId: string; name: string; quantity: number; revenueCop: number }>;
  demandByCategory: Array<{ categoryId: string; quantity: number }>;
  lowStock: Array<{ productId: string; name: string; stock: number }>;
  paidSuborders: number;
  averageTicketCop: number;
  repurchaseBuyers: number;
}

async function productCategoryMap(store: MarketStore): Promise<Map<string, MarketProductRecord>> {
  const products = await store.listProducts();
  return new Map(products.map((product) => [product.id, product]));
}

export async function buildAdminAnalytics(store: MarketStore): Promise<MarketAdminAnalytics> {
  const [orders, products, providers] = await Promise.all([
    store.listParentOrders(),
    store.listProducts(),
    store.listProviders(),
  ]);
  const productsById = new Map(products.map((product) => [product.id, product]));
  const paid = orders.filter(isPaidLike);
  const productStats = new Map<string, { name: string; quantity: number; revenueCop: number }>();
  const categoryStats = new Map<string, { quantity: number; revenueCop: number }>();
  const ordersByBuyer = new Map<string, number>();

  for (const order of paid) {
    ordersByBuyer.set(order.buyerUid, (ordersByBuyer.get(order.buyerUid) || 0) + 1);
    for (const item of order.items) {
      const current = productStats.get(item.productId) || { name: item.name, quantity: 0, revenueCop: 0 };
      current.quantity += item.quantity;
      current.revenueCop += item.lineTotalCop;
      productStats.set(item.productId, current);
      const categoryId = productsById.get(item.productId)?.categoryId || 'otros';
      const category = categoryStats.get(categoryId) || { quantity: 0, revenueCop: 0 };
      category.quantity += item.quantity;
      category.revenueCop += item.lineTotalCop;
      categoryStats.set(categoryId, category);
    }
  }

  const providerPerformance = [];
  for (const provider of providers) {
    const suborders = (await store.listSubordersByProvider(provider.id)).filter(isPaidLike);
    providerPerformance.push({
      providerId: provider.id,
      commercialName: provider.commercialName,
      paidSuborders: suborders.length,
      merchandiseCop: suborders.reduce((sum, item) => sum + item.merchandiseSubtotalCop - item.discountCop, 0),
      payoutCop: suborders.reduce((sum, item) => sum + item.providerPayoutCop, 0),
    });
  }

  return {
    topProducts: [...productStats.entries()]
      .map(([productId, stats]) => ({ productId, ...stats }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8),
    demandByCategory: [...categoryStats.entries()]
      .map(([categoryId, stats]) => ({ categoryId, ...stats }))
      .sort((a, b) => b.quantity - a.quantity),
    lowStock: products
      .filter((product) => product.stock <= MARKET_LOW_STOCK_THRESHOLD)
      .map((product) => ({ productId: product.id, name: product.name, providerId: product.providerId, stock: product.stock })),
    buyerBehavior: {
      buyers: ordersByBuyer.size,
      repurchaseBuyers: [...ordersByBuyer.values()].filter((count) => count > 1).length,
      averageTicketCop: paid.length ? Math.round(paid.reduce((sum, order) => sum + order.totalCop, 0) / paid.length) : 0,
      paidOrders: paid.length,
    },
    providerPerformance: providerPerformance.sort((a, b) => b.merchandiseCop - a.merchandiseCop),
  };
}

export async function buildProviderAnalytics(store: MarketStore, providerId: string): Promise<MarketProviderAnalytics> {
  const [suborders, products] = await Promise.all([
    store.listSubordersByProvider(providerId),
    store.listProducts(),
  ]);
  const ownProducts = products.filter((product) => product.providerId === providerId);
  const productsById = await productCategoryMap(store);
  const paid = suborders.filter(isPaidLike);
  const productStats = new Map<string, { name: string; quantity: number; revenueCop: number }>();
  const categoryStats = new Map<string, number>();
  const buyers = new Map<string, number>();
  for (const suborder of paid) {
    buyers.set(suborder.buyerUid, (buyers.get(suborder.buyerUid) || 0) + 1);
    for (const item of suborder.items) {
      const current = productStats.get(item.productId) || { name: item.name, quantity: 0, revenueCop: 0 };
      current.quantity += item.quantity;
      current.revenueCop += item.lineTotalCop;
      productStats.set(item.productId, current);
      const categoryId = productsById.get(item.productId)?.categoryId || 'otros';
      categoryStats.set(categoryId, (categoryStats.get(categoryId) || 0) + item.quantity);
    }
  }
  return {
    providerId,
    topProducts: [...productStats.entries()]
      .map(([productId, stats]) => ({ productId, ...stats }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8),
    demandByCategory: [...categoryStats.entries()].map(([categoryId, quantity]) => ({ categoryId, quantity })),
    lowStock: ownProducts
      .filter((product) => product.stock <= MARKET_LOW_STOCK_THRESHOLD)
      .map((product) => ({ productId: product.id, name: product.name, stock: product.stock })),
    paidSuborders: paid.length,
    averageTicketCop: paid.length ? Math.round(paid.reduce((sum, item) => sum + item.totalCop, 0) / paid.length) : 0,
    repurchaseBuyers: [...buyers.values()].filter((count) => count > 1).length,
  };
}
