import {
  MARKET_FREE_SHIPPING_MIN_COP,
  MARKET_PLATFORM_COMMISSION_BPS,
  MARKET_SHIPPING_FLAT_COP,
  type MarketCartItemRecord,
  type MarketCartQuote,
  type MarketOrderLineRecord,
  type MarketProductRecord,
  type MarketPromotionRecord,
  type MarketProviderQuote,
  type MarketProviderRecord,
  type MarketSettlementRecord,
  type MarketShippingConfigRecord,
} from './types.ts';

export function availableStock(stock: number, reservedStock: number): number {
  return Math.max(0, stock - reservedStock);
}

export function shippingForProvider(
  subtotalCop: number,
  config?: Pick<MarketShippingConfigRecord, 'shippingCop' | 'freeShippingMinCop' | 'localDeliveryEnabled' | 'localDeliveryCop' | 'defaultCarrier'> | null
): number {
  if (subtotalCop <= 0) return 0;
  const freeMin = config?.freeShippingMinCop ?? MARKET_FREE_SHIPPING_MIN_COP;
  if (subtotalCop >= freeMin) return 0;
  if (config?.defaultCarrier === 'entrega_local' && config.localDeliveryEnabled) {
    return Math.max(0, config.localDeliveryCop);
  }
  return Math.max(0, config?.shippingCop ?? MARKET_SHIPPING_FLAT_COP);
}

export function commissionForAmount(amountCop: number, bps = MARKET_PLATFORM_COMMISSION_BPS): number {
  if (amountCop <= 0) return 0;
  return Math.round((amountCop * bps) / 10_000);
}

export function settlementForSuborder(params: {
  providerId: string;
  suborderId: string;
  merchandiseSubtotalCop: number;
  discountCop: number;
  shippingCop: number;
  commissionBps?: number;
}): MarketSettlementRecord {
  const merchandiseNetCop = Math.max(0, params.merchandiseSubtotalCop - params.discountCop);
  const commissionCop = commissionForAmount(merchandiseNetCop, params.commissionBps);
  return {
    providerId: params.providerId,
    suborderId: params.suborderId,
    merchandiseNetCop,
    shippingCop: params.shippingCop,
    commissionCop,
    providerPayoutCop: merchandiseNetCop + params.shippingCop - commissionCop,
  };
}

function isPromotionActive(promotion: MarketPromotionRecord, nowIso: string): boolean {
  if (!promotion.active) return false;
  if (promotion.startsAtIso && promotion.startsAtIso > nowIso) return false;
  if (promotion.endsAtIso && promotion.endsAtIso < nowIso) return false;
  return true;
}

export function quoteCart(params: {
  buyerUid: string;
  items: MarketCartItemRecord[];
  couponCode: string;
  productsById: Map<string, MarketProductRecord>;
  providersById: Map<string, MarketProviderRecord>;
  promotions: MarketPromotionRecord[];
  shippingByProvider?: Map<string, MarketShippingConfigRecord>;
  nowIso?: string;
}): MarketCartQuote | { error: string } {
  const nowIso = params.nowIso || new Date().toISOString();
  const grouped = new Map<string, MarketOrderLineRecord[]>();

  for (const item of params.items) {
    const product = params.productsById.get(item.productId);
    const provider = product ? params.providersById.get(product.providerId) : undefined;
    if (!product || product.publicationStatus !== 'publicado' || provider?.status !== 'aprobado') {
      return { error: 'Uno de los productos del carrito ya no está disponible.' };
    }
    if (item.quantity < 1) return { error: 'La cantidad de un producto no es válida.' };
    const line: MarketOrderLineRecord = {
      productId: product.id,
      providerId: product.providerId,
      name: product.name,
      brand: product.brand,
      quantity: item.quantity,
      unitPriceCop: product.priceCop,
      lineTotalCop: product.priceCop * item.quantity,
    };
    const list = grouped.get(product.providerId) || [];
    list.push(line);
    grouped.set(product.providerId, list);
  }

  const providers: MarketProviderQuote[] = [];
  for (const [providerId, items] of grouped) {
    const subtotalCop = items.reduce((sum, line) => sum + line.lineTotalCop, 0);
    providers.push({
      providerId,
      commercialName: params.providersById.get(providerId)?.commercialName || 'Proveedor',
      items,
      subtotalCop,
      discountCop: 0,
      shippingCop: shippingForProvider(subtotalCop, params.shippingByProvider?.get(providerId)),
      totalCop: 0,
    });
  }

  const merchandiseSubtotalCop = providers.reduce((sum, provider) => sum + provider.subtotalCop, 0);
  let discountCop = 0;
  let couponApplied = false;
  let couponMessage = '';
  const couponCode = params.couponCode.trim().toUpperCase();

  if (couponCode) {
    const promotion = params.promotions.find((item) => item.code.toUpperCase() === couponCode);
    if (!promotion || !isPromotionActive(promotion, nowIso)) {
      couponMessage = 'El cupón no está vigente.';
    } else if (merchandiseSubtotalCop < promotion.minSubtotalCop) {
      couponMessage = `El cupón requiere un subtotal mínimo de ${promotion.minSubtotalCop} COP.`;
    } else {
      const eligible = promotion.providerId
        ? providers.filter((provider) => provider.providerId === promotion.providerId)
        : providers;
      const eligibleSubtotal = eligible.reduce((sum, provider) => sum + provider.subtotalCop, 0);
      if (eligibleSubtotal <= 0) {
        couponMessage = 'El cupón no aplica a los productos del carrito.';
      } else {
        const rawDiscount =
          promotion.type === 'percent'
            ? Math.round((eligibleSubtotal * promotion.value) / 100)
            : Math.min(promotion.value, eligibleSubtotal);
        discountCop = Math.max(0, rawDiscount);
        let remaining = discountCop;
        eligible.forEach((provider, index) => {
          const share =
            index === eligible.length - 1
              ? remaining
              : Math.round((discountCop * provider.subtotalCop) / eligibleSubtotal);
          provider.discountCop = Math.min(provider.subtotalCop, Math.max(0, share));
          remaining -= provider.discountCop;
        });
        couponApplied = true;
        couponMessage = `Cupón ${promotion.code} aplicado.`;
      }
    }
  }

  for (const provider of providers) {
    const net = Math.max(0, provider.subtotalCop - provider.discountCop);
    provider.shippingCop = shippingForProvider(net, params.shippingByProvider?.get(provider.providerId));
    provider.totalCop = net + provider.shippingCop;
  }

  const shippingCop = providers.reduce((sum, provider) => sum + provider.shippingCop, 0);
  return {
    buyerUid: params.buyerUid,
    couponCode,
    couponApplied,
    couponMessage,
    providers,
    merchandiseSubtotalCop,
    discountCop,
    shippingCop,
    totalCop: Math.max(0, merchandiseSubtotalCop - discountCop) + shippingCop,
    currency: 'COP',
  };
}
