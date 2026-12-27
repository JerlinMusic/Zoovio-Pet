import type {
  MarketCartQuote,
  MarketCartRecord,
  MarketOrderLineRecord,
  MarketOrderRecord,
  MarketProviderRecord,
  MarketShipmentRecord,
} from './types.ts';

// Buyer-facing projections for cart/quote/orders. Internal records carry the
// provider's Firebase UID as providerId plus buyerUid, idempotency keys and
// platform commission/payout; none of that may leave the backend. Providers
// are referenced only by their opaque publicStoreId (empty when unknown, so
// the projection fails closed instead of leaking the internal id).

export type PublicStoreIdByProviderId = ReadonlyMap<string, string>;

export function publicStoreIdsByProviderId(
  providers: readonly MarketProviderRecord[]
): PublicStoreIdByProviderId {
  return new Map(
    providers
      .filter((provider) => Boolean(provider.publicStoreId))
      .map((provider) => [provider.id, provider.publicStoreId as string])
  );
}

function publicProviderId(providerId: string, publicIds: PublicStoreIdByProviderId): string {
  if (!providerId) return '';
  return publicIds.get(providerId) || '';
}

function toBuyerLine(line: MarketOrderLineRecord, publicIds: PublicStoreIdByProviderId) {
  return { ...line, providerId: publicProviderId(line.providerId, publicIds) };
}

export function toBuyerCart(cart: MarketCartRecord, publicIds: PublicStoreIdByProviderId) {
  return {
    // cart.id is the buyer UID internally; it is not part of the projection.
    items: cart.items.map((item) => ({
      productId: item.productId,
      providerId: publicProviderId(item.providerId, publicIds),
      quantity: item.quantity,
    })),
    couponCode: cart.couponCode,
    updatedAtIso: cart.updatedAtIso,
  };
}

export function toBuyerQuote(quote: MarketCartQuote, publicIds: PublicStoreIdByProviderId) {
  return {
    couponCode: quote.couponCode,
    couponApplied: quote.couponApplied,
    couponMessage: quote.couponMessage,
    providers: quote.providers.map((provider) => ({
      providerId: publicProviderId(provider.providerId, publicIds),
      commercialName: provider.commercialName,
      items: provider.items.map((line) => toBuyerLine(line, publicIds)),
      subtotalCop: provider.subtotalCop,
      discountCop: provider.discountCop,
      shippingCop: provider.shippingCop,
      totalCop: provider.totalCop,
    })),
    merchandiseSubtotalCop: quote.merchandiseSubtotalCop,
    discountCop: quote.discountCop,
    shippingCop: quote.shippingCop,
    totalCop: quote.totalCop,
    currency: quote.currency,
  };
}

export function toBuyerOrder(order: MarketOrderRecord, publicIds: PublicStoreIdByProviderId) {
  return {
    id: order.id,
    kind: order.kind,
    providerId: publicProviderId(order.providerId, publicIds),
    parentOrderId: order.parentOrderId,
    status: order.status,
    items: order.items.map((line) => toBuyerLine(line, publicIds)),
    suborderIds: [...order.suborderIds],
    couponCode: order.couponCode,
    merchandiseSubtotalCop: order.merchandiseSubtotalCop,
    discountCop: order.discountCop,
    shippingCop: order.shippingCop,
    totalCop: order.totalCop,
    paymentStatus: order.paymentStatus,
    shippingAddress: order.shippingAddress,
    shippingCity: order.shippingCity,
    shippingPhone: order.shippingPhone,
    expiresAtIso: order.expiresAtIso,
    createdAtIso: order.createdAtIso,
    updatedAtIso: order.updatedAtIso,
  };
}

export function toBuyerShipment(shipment: MarketShipmentRecord, publicIds: PublicStoreIdByProviderId) {
  return {
    id: shipment.id,
    orderId: shipment.orderId,
    suborderId: shipment.suborderId,
    providerId: publicProviderId(shipment.providerId, publicIds),
    status: shipment.status,
    carrier: shipment.carrier,
    trackingCode: shipment.trackingCode,
    shippingCity: shipment.shippingCity,
    createdAtIso: shipment.createdAtIso,
    updatedAtIso: shipment.updatedAtIso,
  };
}

export function toBuyerOrderBundle(
  bundle: { order: MarketOrderRecord; suborders: MarketOrderRecord[]; shipments: MarketShipmentRecord[] },
  publicIds: PublicStoreIdByProviderId
) {
  return {
    order: toBuyerOrder(bundle.order, publicIds),
    suborders: bundle.suborders.map((suborder) => toBuyerOrder(suborder, publicIds)),
    shipments: bundle.shipments.map((shipment) => toBuyerShipment(shipment, publicIds)),
  };
}
