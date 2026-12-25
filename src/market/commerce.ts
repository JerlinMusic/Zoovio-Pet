import { createHash } from 'node:crypto';
import { quoteCart, settlementForSuborder } from './pricing.ts';
import { loadShippingConfigMap } from './logistics.ts';
import { awardRewardsForPaidOrder } from './rewards.ts';
import { notifyBuyer } from './logistics.ts';
import { scanMarketTrust } from './trust.ts';
import {
  initWompiCheckout,
  mapWompiTransactionStatus,
  readWompiConfig,
  verifyWompiEventSignature,
  type WompiEventPayload,
} from './payments.ts';
import { idempotencyDocId, newMarketId, type MarketStore } from './store.ts';
import {
  DEFAULT_MARKET_PROMOTIONS,
  MARKET_MAX_CART_ITEMS,
  MARKET_MAX_ITEM_QTY,
  MARKET_ORDER_TTL_MS,
  MARKET_PLATFORM_COMMISSION_BPS,
  type MarketCartQuote,
  type MarketCartRecord,
  type MarketOrderRecord,
  type MarketPaymentRecord,
  type MarketPromotionRecord,
  type MarketShipmentRecord,
} from './types.ts';
import { isMarketId, parsePositiveInt, sanitizeMarketText } from './validation.ts';

function nowIso(): string {
  return new Date().toISOString();
}

function emptyParent(partial: Partial<MarketOrderRecord> & Pick<MarketOrderRecord, 'id' | 'buyerUid'>): MarketOrderRecord {
  return {
    kind: 'parent',
    providerId: '',
    parentOrderId: '',
    idempotencyKey: '',
    status: 'pendiente_pago',
    items: [],
    suborderIds: [],
    couponCode: '',
    merchandiseSubtotalCop: 0,
    discountCop: 0,
    shippingCop: 0,
    totalCop: 0,
    commissionBps: MARKET_PLATFORM_COMMISSION_BPS,
    commissionCop: 0,
    providerPayoutCop: 0,
    paymentId: '',
    paymentStatus: '',
    shippingAddress: '',
    shippingCity: '',
    shippingPhone: '',
    expiresAtIso: '',
    createdAtIso: nowIso(),
    updatedAtIso: nowIso(),
    ...partial,
  };
}

export async function loadPromotions(store: MarketStore): Promise<MarketPromotionRecord[]> {
  const stored = await store.listPromotions();
  if (stored.length > 0) return stored;
  const stamp = nowIso();
  return DEFAULT_MARKET_PROMOTIONS.map((promotion) => ({ ...promotion, createdAtIso: stamp, updatedAtIso: stamp }));
}

export async function expireStaleOrders(store: MarketStore): Promise<number> {
  const stale = await store.listExpiredPendingOrders(nowIso());
  let released = 0;
  for (const order of stale) {
    await cancelOrExpireOrder(store, order, 'expirado', 'system');
    released += 1;
  }
  return released;
}

export async function getOrCreateCart(store: MarketStore, buyerUid: string): Promise<MarketCartRecord> {
  const existing = await store.getCart(buyerUid);
  if (existing) return existing;
  const cart: MarketCartRecord = { id: buyerUid, buyerUid, items: [], couponCode: '', updatedAtIso: nowIso() };
  await store.upsertCart(cart);
  return cart;
}

export async function quoteBuyerCart(store: MarketStore, buyerUid: string): Promise<MarketCartQuote | { error: string }> {
  await expireStaleOrders(store);
  const cart = await getOrCreateCart(store, buyerUid);
  const [products, providers, promotions, shippingByProvider] = await Promise.all([
    store.listProducts(),
    store.listProviders(),
    loadPromotions(store),
    loadShippingConfigMap(store),
  ]);
  return quoteCart({
    buyerUid,
    items: cart.items,
    couponCode: cart.couponCode,
    productsById: new Map(products.map((product) => [product.id, product])),
    providersById: new Map(providers.map((provider) => [provider.id, provider])),
    promotions,
    shippingByProvider,
  });
}

export async function addCartItem(
  store: MarketStore,
  buyerUid: string,
  productId: string,
  quantity: number
): Promise<MarketCartRecord | { error: string }> {
  if (!isMarketId(productId) || quantity < 1 || quantity > MARKET_MAX_ITEM_QTY) {
    return { error: 'El producto o la cantidad no son válidos.' };
  }
  const product = await store.getProduct(productId);
  const provider = product ? await store.getProvider(product.providerId) : null;
  if (!product || product.publicationStatus !== 'publicado' || provider?.status !== 'aprobado') {
    return { error: 'El producto no está disponible.' };
  }
  const inventory = await store.getInventory(productId);
  const available = (inventory?.stock ?? product.stock) - (inventory?.reservedStock ?? 0);
  const cart = await getOrCreateCart(store, buyerUid);
  const existing = cart.items.find((item) => item.productId === productId);
  const nextQty = (existing?.quantity || 0) + quantity;
  if (nextQty > MARKET_MAX_ITEM_QTY) return { error: 'La cantidad máxima por producto es 20.' };
  if (nextQty > available) return { error: 'No hay existencias suficientes.' };
  if (!existing && cart.items.length >= MARKET_MAX_CART_ITEMS) return { error: 'El carrito alcanzó el máximo de productos.' };
  const items = existing
    ? cart.items.map((item) => (item.productId === productId ? { ...item, quantity: nextQty } : item))
    : [...cart.items, { productId, providerId: product.providerId, quantity }];
  const next = { ...cart, items, updatedAtIso: nowIso() };
  await store.upsertCart(next);
  return next;
}

export async function updateCartItem(
  store: MarketStore,
  buyerUid: string,
  productId: string,
  quantity: number
): Promise<MarketCartRecord | { error: string }> {
  const cart = await getOrCreateCart(store, buyerUid);
  if (quantity <= 0) {
    const next = { ...cart, items: cart.items.filter((item) => item.productId !== productId), updatedAtIso: nowIso() };
    await store.upsertCart(next);
    return next;
  }
  if (!isMarketId(productId) || quantity > MARKET_MAX_ITEM_QTY) return { error: 'La cantidad no es válida.' };
  const product = await store.getProduct(productId);
  if (!product) return { error: 'El producto no está disponible.' };
  const inventory = await store.getInventory(productId);
  const available = (inventory?.stock ?? product.stock) - (inventory?.reservedStock ?? 0);
  if (quantity > available) return { error: 'No hay existencias suficientes.' };
  const items = cart.items.some((item) => item.productId === productId)
    ? cart.items.map((item) => (item.productId === productId ? { ...item, quantity } : item))
    : [...cart.items, { productId, providerId: product.providerId, quantity }];
  const next = { ...cart, items, updatedAtIso: nowIso() };
  await store.upsertCart(next);
  return next;
}

export async function applyCartCoupon(
  store: MarketStore,
  buyerUid: string,
  couponCode: string
): Promise<MarketCartQuote | { error: string }> {
  const cart = await getOrCreateCart(store, buyerUid);
  await store.upsertCart({ ...cart, couponCode: sanitizeMarketText(couponCode, 40).toUpperCase(), updatedAtIso: nowIso() });
  return quoteBuyerCart(store, buyerUid);
}

export async function checkoutCart(
  store: MarketStore,
  buyerUid: string,
  input: Record<string, unknown>
): Promise<
  | { order: MarketOrderRecord; suborders: MarketOrderRecord[]; shipments: MarketShipmentRecord[]; quote: MarketCartQuote; replayed: boolean }
  | { error: string; status: number }
> {
  await expireStaleOrders(store);
  const idempotencyKey = sanitizeMarketText(input.idempotencyKey, 80);
  if (!idempotencyKey || idempotencyKey.length < 8) {
    return { error: 'La clave de idempotencia es obligatoria.', status: 400 };
  }
  const idemId = idempotencyDocId(buyerUid, idempotencyKey);
  const existingIdem = await store.getIdempotency(idemId);
  if (existingIdem) {
    const order = await store.getOrder(existingIdem.orderId);
    if (order) {
      const suborders = (
        await Promise.all(order.suborderIds.map((id) => store.getOrder(id)))
      ).filter((item): item is MarketOrderRecord => Boolean(item));
      const shipments = await store.listShipmentsByOrder(order.id);
      const quote = await quoteFromOrder(store, order, suborders);
      return { order, suborders, shipments, quote, replayed: true };
    }
  }

  const shippingAddress = sanitizeMarketText(input.shippingAddress, 160);
  const shippingCity = sanitizeMarketText(input.shippingCity, 80);
  const shippingPhone = sanitizeMarketText(input.shippingPhone, 24);
  if (shippingAddress.length < 5 || shippingCity.length < 2 || shippingPhone.length < 7) {
    return { error: 'La dirección, ciudad y teléfono de envío son obligatorios.', status: 400 };
  }

  const quoted = await quoteBuyerCart(store, buyerUid);
  if ('error' in quoted) return { error: quoted.error, status: 409 };
  if (quoted.providers.length === 0) return { error: 'El carrito está vacío.', status: 400 };
  const cart = await store.getCart(buyerUid);
  if (cart?.couponCode && !quoted.couponApplied) {
    return { error: quoted.couponMessage || 'El cupón del carrito no es válido.', status: 409 };
  }

  const clientTotal = parsePositiveInt(input.clientTotalCop);
  if (clientTotal != null && clientTotal !== quoted.totalCop) {
    return { error: 'El total enviado por el cliente no coincide con el cálculo del servidor.', status: 409 };
  }

  const stamp = nowIso();
  const orderId = newMarketId('mktord');
  const expiresAtIso = new Date(Date.now() + MARKET_ORDER_TTL_MS).toISOString();
  const suborders: MarketOrderRecord[] = [];
  const shipments: MarketShipmentRecord[] = [];
  const reservations = quoted.providers.flatMap((provider) =>
    provider.items.map((item) => ({ productId: item.productId, quantity: item.quantity }))
  );

  for (const providerQuote of quoted.providers) {
    const suborderId = newMarketId('mktsub');
    const settlement = settlementForSuborder({
      providerId: providerQuote.providerId,
      suborderId,
      merchandiseSubtotalCop: providerQuote.subtotalCop,
      discountCop: providerQuote.discountCop,
      shippingCop: providerQuote.shippingCop,
    });
    suborders.push(
      emptyParent({
        id: suborderId,
        kind: 'suborder',
        buyerUid,
        providerId: providerQuote.providerId,
        parentOrderId: orderId,
        status: 'pendiente_pago',
        items: providerQuote.items,
        merchandiseSubtotalCop: providerQuote.subtotalCop,
        discountCop: providerQuote.discountCop,
        shippingCop: providerQuote.shippingCop,
        totalCop: providerQuote.totalCop,
        commissionCop: settlement.commissionCop,
        providerPayoutCop: settlement.providerPayoutCop,
        shippingAddress,
        shippingCity,
        shippingPhone,
        expiresAtIso,
        createdAtIso: stamp,
        updatedAtIso: stamp,
      })
    );
    shipments.push({
      id: newMarketId('mktshp'),
      orderId,
      suborderId,
      buyerUid,
      providerId: providerQuote.providerId,
      status: 'pendiente',
      carrier: '',
      trackingCode: '',
      shippingAddress,
      shippingCity,
      createdAtIso: stamp,
      updatedAtIso: stamp,
    });
  }

  const commissionCop = suborders.reduce((sum, item) => sum + item.commissionCop, 0);
  const order = emptyParent({
    id: orderId,
    buyerUid,
    idempotencyKey,
    status: 'pendiente_pago',
    items: quoted.providers.flatMap((provider) => provider.items),
    suborderIds: suborders.map((item) => item.id),
    couponCode: quoted.couponApplied ? quoted.couponCode : '',
    merchandiseSubtotalCop: quoted.merchandiseSubtotalCop,
    discountCop: quoted.discountCop,
    shippingCop: quoted.shippingCop,
    totalCop: quoted.totalCop,
    commissionCop,
    providerPayoutCop: suborders.reduce((sum, item) => sum + item.providerPayoutCop, 0),
    shippingAddress,
    shippingCity,
    shippingPhone,
    expiresAtIso,
    createdAtIso: stamp,
    updatedAtIso: stamp,
  });

  const created = await store.createCheckoutAtomically({
    order,
    suborders,
    shipments,
    cart: { id: buyerUid, buyerUid, items: [], couponCode: '', updatedAtIso: stamp },
    idempotency: {
      id: idemId,
      kind: 'idempotency',
      buyerUid,
      idempotencyKey,
      orderId,
      createdAtIso: stamp,
    },
    reservations,
  });

  if (!created.ok) {
    if (created.existingOrderId) {
      const replay = await store.getOrder(created.existingOrderId);
      if (replay) {
        const replaySubs = (
          await Promise.all(replay.suborderIds.map((id) => store.getOrder(id)))
        ).filter((item): item is MarketOrderRecord => Boolean(item));
        return {
          order: replay,
          suborders: replaySubs,
          shipments: await store.listShipmentsByOrder(replay.id),
          quote: await quoteFromOrder(store, replay, replaySubs),
          replayed: true,
        };
      }
    }
    return { error: created.error, status: 409 };
  }

  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: buyerUid,
    actorRole: 'buyer',
    action: 'order_created',
    targetType: 'market_orders',
    targetId: order.id,
    details: `Pedido multivendedor ${order.id} por ${order.totalCop} COP`,
    createdAtIso: stamp,
  });
  await notifyBuyer(store, {
    buyerUid,
    providerId: '',
    orderId: order.id,
    kind: 'pedido',
    title: 'Pedido creado',
    body: `Tu pedido ${order.id} quedó pendiente de pago. El total lo calcula el servidor.`,
  });
  await scanMarketTrust(store);

  return { order, suborders, shipments, quote: quoted, replayed: false };
}

async function quoteFromOrder(
  store: MarketStore,
  order: MarketOrderRecord,
  suborders: MarketOrderRecord[]
): Promise<MarketCartQuote> {
  const providers = await store.listProviders();
  const byId = new Map(providers.map((provider) => [provider.id, provider]));
  return {
    buyerUid: order.buyerUid,
    couponCode: order.couponCode,
    couponApplied: Boolean(order.couponCode),
    couponMessage: order.couponCode ? `Cupón ${order.couponCode} aplicado.` : '',
    providers: suborders.map((suborder) => ({
      providerId: suborder.providerId,
      commercialName: byId.get(suborder.providerId)?.commercialName || 'Proveedor',
      items: suborder.items,
      subtotalCop: suborder.merchandiseSubtotalCop,
      discountCop: suborder.discountCop,
      shippingCop: suborder.shippingCop,
      totalCop: suborder.totalCop,
    })),
    merchandiseSubtotalCop: order.merchandiseSubtotalCop,
    discountCop: order.discountCop,
    shippingCop: order.shippingCop,
    totalCop: order.totalCop,
    currency: 'COP',
  };
}

export async function cancelOrExpireOrder(
  store: MarketStore,
  order: MarketOrderRecord,
  status: 'cancelado' | 'expirado',
  actorUid: string
): Promise<MarketOrderRecord | { error: string }> {
  if (order.kind !== 'parent') return { error: 'Solo se puede cancelar el pedido principal.' };
  if (order.status !== 'pendiente_pago') return { error: 'Solo se pueden cancelar pedidos pendientes de pago.' };
  const stamp = nowIso();
  const mutations = order.items.map((item) => ({ productId: item.productId, quantity: item.quantity }));
  await store.releaseInventory(mutations);
  const next = { ...order, status, paymentStatus: order.paymentStatus, updatedAtIso: stamp };
  await store.upsertOrder(next);
  for (const suborderId of order.suborderIds) {
    const suborder = await store.getOrder(suborderId);
    if (suborder) await store.upsertOrder({ ...suborder, status: 'cancelado', updatedAtIso: stamp });
  }
  const shipments = await store.listShipmentsByOrder(order.id);
  for (const shipment of shipments) {
    await store.upsertShipment({ ...shipment, status: 'cancelado', updatedAtIso: stamp });
  }
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid,
    actorRole: actorUid === 'system' ? 'system' : 'buyer',
    action: status === 'expirado' ? 'order_expired' : 'order_cancelled',
    targetType: 'market_orders',
    targetId: order.id,
    details: `Inventario liberado para ${order.id}`,
    createdAtIso: stamp,
  });
  return next;
}

export async function initOrderPayment(
  store: MarketStore,
  buyerUid: string,
  orderId: string,
  clientAmountCop: unknown
): Promise<{ payment: MarketPaymentRecord; checkout: ReturnType<typeof initWompiCheckout> } | { error: string; status: number }> {
  await expireStaleOrders(store);
  const order = await store.getOrder(orderId);
  if (!order || order.kind !== 'parent' || order.buyerUid !== buyerUid) {
    return { error: 'Pedido no encontrado.', status: 404 };
  }
  if (order.status !== 'pendiente_pago') {
    return { error: 'El pedido no está pendiente de pago.', status: 409 };
  }
  const clientAmount = parsePositiveInt(clientAmountCop);
  if (clientAmount != null && clientAmount !== order.totalCop) {
    return { error: 'El monto enviado por el cliente no coincide con el pedido.', status: 409 };
  }
  const existing = await store.getPaymentByOrder(order.id);
  if (existing && (existing.status === 'aprobado' || existing.status === 'iniciado' || existing.status === 'pendiente_configuracion')) {
    return {
      payment: existing,
      checkout: initWompiCheckout({ reference: existing.reference, amountCop: existing.amountCop }),
    };
  }
  const stamp = nowIso();
  const paymentId = newMarketId('mktpay');
  const reference = `ZV-${order.id}`.slice(0, 64);
  const checkout = initWompiCheckout({ reference, amountCop: order.totalCop });
  const payment: MarketPaymentRecord = {
    id: paymentId,
    orderId: order.id,
    buyerUid,
    provider: 'wompi',
    status: checkout.status === 'pasarela_no_configurada' ? 'pendiente_configuracion' : 'iniciado',
    amountCop: order.totalCop,
    amountInCents: order.totalCop * 100,
    currency: 'COP',
    reference,
    transactionId: '',
    eventId: '',
    checkoutUrl: checkout.checkoutUrl,
    integritySignature: checkout.integritySignature,
    refundStatus: '',
    refundAmountCop: 0,
    settlementStatus: 'pendiente',
    rawStatus: checkout.status,
    createdAtIso: stamp,
    updatedAtIso: stamp,
  };
  await store.upsertPayment(payment);
  await store.upsertOrder({ ...order, paymentId, paymentStatus: payment.status, updatedAtIso: stamp });
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: buyerUid,
    actorRole: 'buyer',
    action: checkout.status === 'pasarela_no_configurada' ? 'payment_gateway_unconfigured' : 'payment_initiated',
    targetType: 'market_payments',
    targetId: payment.id,
    details: checkout.message,
    createdAtIso: stamp,
  });
  return { payment, checkout };
}

export async function processPaymentWebhook(
  store: MarketStore,
  payload: WompiEventPayload
): Promise<{ ok: true; duplicate?: boolean } | { error: string; status: number }> {
  const config = readWompiConfig();
  if (!config.configured) {
    return { error: 'Pasarela no configurada. El webhook no puede confirmar cobros.', status: 503 };
  }
  if (!verifyWompiEventSignature(payload, config.eventsSecret)) {
    return { error: 'Firma de webhook inválida.', status: 401 };
  }
  const transaction = payload.data?.transaction;
  const transactionId = sanitizeMarketText(transaction?.id, 80);
  const reference = sanitizeMarketText(transaction?.reference, 80);
  const eventId = createHash('sha256')
    .update(`${payload.event || ''}|${transactionId}|${payload.timestamp || ''}|${transaction?.status || ''}`)
    .digest('hex')
    .slice(0, 40);
  if (!transactionId || !reference) return { error: 'Evento de pago incompleto.', status: 400 };
  if (await store.hasProcessedPaymentEvent(eventId)) return { ok: true, duplicate: true };
  const existingByTx = await store.getPaymentByTransactionId(transactionId);
  if (existingByTx && existingByTx.status === 'aprobado') {
    await store.markPaymentEventProcessed(eventId, existingByTx.id);
    return { ok: true, duplicate: true };
  }
  const payment = (await store.getPaymentByReference(reference)) || existingByTx;
  if (!payment) return { error: 'Pago no encontrado.', status: 404 };
  const order = await store.getOrder(payment.orderId);
  if (!order || order.kind !== 'parent') return { error: 'Pedido no encontrado.', status: 404 };
  if (typeof transaction?.amount_in_cents === 'number' && transaction.amount_in_cents !== payment.amountInCents) {
    return { error: 'El monto confirmado no coincide con el pedido.', status: 409 };
  }
  const mapped = mapWompiTransactionStatus(String(transaction?.status || ''));
  const stamp = nowIso();
  if (mapped === 'aprobado') {
    if (order.status === 'pendiente_pago') {
      await store.commitInventory(order.items.map((item) => ({ productId: item.productId, quantity: item.quantity })));
      await store.upsertOrder({
        ...order,
        status: 'pagado',
        paymentStatus: 'aprobado',
        paymentId: payment.id,
        updatedAtIso: stamp,
      });
      for (const suborderId of order.suborderIds) {
        const suborder = await store.getOrder(suborderId);
        if (suborder) {
          await store.upsertOrder({ ...suborder, status: 'pagado', paymentStatus: 'aprobado', paymentId: payment.id, updatedAtIso: stamp });
        }
      }
      const paidOrder = await store.getOrder(order.id);
      if (paidOrder) await awardRewardsForPaidOrder(store, paidOrder);
      await notifyBuyer(store, {
        buyerUid: order.buyerUid,
        providerId: '',
        orderId: order.id,
        kind: 'pedido',
        title: 'Pago confirmado',
        body: `El pedido ${order.id} quedó pagado. Los puntos Rewards se calcularon en el servidor.`,
      });
    }
    await store.upsertPayment({
      ...payment,
      status: 'aprobado',
      transactionId,
      eventId,
      settlementStatus: 'calculado',
      rawStatus: String(transaction?.status || ''),
      updatedAtIso: stamp,
    });
  } else {
    await store.upsertPayment({
      ...payment,
      status: mapped === 'pendiente' ? 'pendiente' : 'rechazado',
      transactionId,
      eventId,
      rawStatus: String(transaction?.status || ''),
      updatedAtIso: stamp,
    });
  }
  await store.markPaymentEventProcessed(eventId, payment.id);
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid: 'wompi',
    actorRole: 'system',
    action: `payment_${mapped}`,
    targetType: 'market_payments',
    targetId: payment.id,
    details: `Webhook ${transactionId} ${mapped}`,
    createdAtIso: stamp,
  });
  return { ok: true };
}

export async function requestPaymentRefund(
  store: MarketStore,
  paymentId: string,
  actorUid: string
): Promise<MarketPaymentRecord | { error: string }> {
  const payment = await store.getPayment(paymentId);
  if (!payment) return { error: 'Pago no encontrado.' };
  if (payment.status !== 'aprobado') return { error: 'Solo se pueden reembolsar pagos aprobados.' };
  const next: MarketPaymentRecord = {
    ...payment,
    refundStatus: 'solicitado',
    refundAmountCop: payment.amountCop,
    settlementStatus: 'retenido',
    updatedAtIso: nowIso(),
  };
  await store.upsertPayment(next);
  await store.appendAuditLog({
    id: newMarketId('mktlog'),
    actorUid,
    actorRole: 'admin',
    action: 'payment_refund_requested',
    targetType: 'market_payments',
    targetId: payment.id,
    details: 'Reembolso solicitado. No se ejecuta un cobro inverso sin confirmación de la pasarela.',
    createdAtIso: next.updatedAtIso,
  });
  return next;
}

export function providerSalesStats(suborders: MarketOrderRecord[]) {
  const paid = suborders.filter((item) => item.status === 'pagado' || item.status === 'preparando' || item.status === 'enviado' || item.status === 'entregado');
  return {
    ordersCount: suborders.length,
    paidCount: paid.length,
    merchandiseCop: paid.reduce((sum, item) => sum + item.merchandiseSubtotalCop - item.discountCop, 0),
    commissionCop: paid.reduce((sum, item) => sum + item.commissionCop, 0),
    payoutCop: paid.reduce((sum, item) => sum + item.providerPayoutCop, 0),
    pendingCount: suborders.filter((item) => item.status === 'pendiente_pago').length,
  };
}
