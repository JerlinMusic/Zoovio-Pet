import type {
  MarketAdminStats,
  MarketAuditLogRecord,
  MarketInventoryRecord,
  MarketOrderRecord,
  MarketProductRecord,
  MarketPromotionRecord,
  MarketProviderRecord,
  MarketReturnRecord,
} from './types.ts';

export const MARKET_LOW_STOCK_THRESHOLD = 5;

export function filterAuditLogs(
  logs: readonly MarketAuditLogRecord[],
  filters: { action?: string; targetType?: string; actorRole?: string; q?: string }
): MarketAuditLogRecord[] {
  const action = (filters.action || '').trim().toLowerCase();
  const targetType = (filters.targetType || '').trim().toLowerCase();
  const actorRole = (filters.actorRole || '').trim().toLowerCase();
  const q = (filters.q || '').trim().toLowerCase();
  return logs.filter((log) => {
    if (action && !log.action.toLowerCase().includes(action)) return false;
    if (targetType && log.targetType.toLowerCase() !== targetType) return false;
    if (actorRole && log.actorRole !== actorRole) return false;
    if (!q) return true;
    const haystack = [log.action, log.targetType, log.targetId, log.details, log.actorUid].join(' ').toLowerCase();
    return haystack.includes(q);
  });
}

export function classifyInventory(
  inventory: readonly MarketInventoryRecord[],
  products: readonly MarketProductRecord[]
): Array<MarketInventoryRecord & { productName: string; availability: 'agotado' | 'bajo' | 'disponible' }> {
  const names = new Map(products.map((product) => [product.id, product.name]));
  return inventory.map((item) => {
    const available = Math.max(0, item.stock - item.reservedStock);
    const availability = available <= 0 ? 'agotado' : available <= MARKET_LOW_STOCK_THRESHOLD ? 'bajo' : 'disponible';
    return { ...item, productName: names.get(item.productId) || item.productId, availability };
  });
}

export function buildAdminMarketStats(input: {
  products: readonly MarketProductRecord[];
  providers: readonly MarketProviderRecord[];
  orders: readonly MarketOrderRecord[];
  inventory: readonly MarketInventoryRecord[];
  returns: readonly MarketReturnRecord[];
  promotions: readonly MarketPromotionRecord[];
}): MarketAdminStats {
  const classified = classifyInventory(input.inventory, input.products);
  const paidOrders = input.orders.filter((order) =>
    ['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado'].includes(String(order.status))
  );
  const providerPerformance = input.providers.map((provider) => {
    const providerOrders = input.orders.filter(
      (order) => order.kind === 'suborder' && order.providerId === provider.id
    );
    const paid = providerOrders.filter((order) =>
      ['pagado', 'preparando', 'enviado', 'entregado'].includes(String(order.status))
    );
    return {
      providerId: provider.id,
      commercialName: provider.commercialName,
      status: provider.status,
      productsPublished: input.products.filter(
        (product) => product.providerId === provider.id && product.publicationStatus === 'publicado'
      ).length,
      ordersCount: providerOrders.length,
      salesCop: paid.reduce((sum, order) => sum + order.merchandiseSubtotalCop - order.discountCop, 0),
    };
  });

  return {
    productsTotal: input.products.length,
    productsPublished: input.products.filter((product) => product.publicationStatus === 'publicado').length,
    productsPending: input.products.filter((product) => product.publicationStatus === 'pendiente_revision').length,
    providersTotal: input.providers.length,
    providersApproved: input.providers.filter((provider) => provider.status === 'aprobado').length,
    providersPending: input.providers.filter((provider) => provider.status === 'pendiente_revision').length,
    ordersTotal: input.orders.filter((order) => order.kind === 'parent').length,
    ordersPaid: paidOrders.filter((order) => order.kind === 'parent').length,
    salesCop: paidOrders
      .filter((order) => order.kind === 'parent')
      .reduce((sum, order) => sum + order.totalCop, 0),
    commissionCop: paidOrders
      .filter((order) => order.kind === 'parent')
      .reduce((sum, order) => sum + order.commissionCop, 0),
    lowStockCount: classified.filter((item) => item.availability === 'bajo').length,
    outOfStockCount: classified.filter((item) => item.availability === 'agotado').length,
    returnsOpen: input.returns.filter((item) => item.status === 'solicitada').length,
    promotionsActive: input.promotions.filter((item) => item.active).length,
    providerPerformance,
  };
}
