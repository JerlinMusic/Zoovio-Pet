import type { DocumentReference, Transaction } from 'firebase-admin/firestore';
import { randomUUID } from 'node:crypto';
import { getAdminFirestore, getAdminStorageBucket, hasAdminCredentials } from '../lib/firebaseAdmin.ts';
import {
  MARKET_COLLECTIONS,
  type MarketAuditLogRecord,
  type MarketBrandRecord,
  type MarketCartRecord,
  type MarketCategoryRecord,
  type InvoiceRecord,
  type MarketIdempotencyRecord,
  type MarketInventoryMutation,
  type MarketInventoryRecord,
  type MarketOrderLineRecord,
  type MarketOrderRecord,
  type MarketPaymentRecord,
  type MarketProductRecord,
  type MarketPromotionRecord,
  type MarketProviderRecord,
  type MarketReplenishmentReminderRecord,
  type MarketReturnRecord,
  type MarketRewardAccountRecord,
  type MarketRewardLedgerRecord,
  type MarketServiceRecord,
  type MarketShipmentRecord,
  type MarketShippingConfigRecord,
  type MarketSubscriptionRecord,
  type MarketTrustAlertRecord,
  type MarketNotificationRecord,
  type MarketCarrierId,
} from './types.ts';
import { createMemoryMarketStore, type MarketCheckoutWrite, type MarketStore } from './store.ts';

function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function asBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function isOpaquePublicStoreId(value: string, internalId: string, ownerUid: string): boolean {
  // A legacy value equal to the internal id/owner UID, or too short to be
  // unguessable, must be replaced instead of preserved by the migration.
  return value.length >= 24 && value !== internalId && value !== ownerUid;
}

async function ensurePublicStoreId(
  ref: FirebaseFirestore.DocumentReference,
  currentValue: unknown,
  internalId: string,
  ownerUid: string
): Promise<string> {
  const existing = asString(currentValue);
  if (isOpaquePublicStoreId(existing, internalId, ownerUid)) return existing;
  return getAdminFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const data = (snap.data() || {}) as Record<string, unknown>;
    const current = asString(data.publicStoreId);
    if (isOpaquePublicStoreId(current, internalId, asString(data.ownerUid) || ownerUid)) return current;
    const publicStoreId = `store_${randomUUID().replace(/-/g, '')}`;
    tx.set(ref, { publicStoreId }, { merge: true });
    return publicStoreId;
  });
}

function mapCategory(id: string, data: Record<string, unknown>): MarketCategoryRecord {
  return {
    id,
    name: asString(data.name),
    slug: asString(data.slug),
    parentId: asString(data.parentId),
    sortOrder: asNumber(data.sortOrder),
    active: asBoolean(data.active, true),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapProvider(id: string, data: Record<string, unknown>): MarketProviderRecord {
  return {
    id,
    publicStoreId: asString(data.publicStoreId),
    ownerUid: asString(data.ownerUid, id),
    commercialName: asString(data.commercialName),
    vendorType: (asString(data.vendorType, 'comercio_aliado') as MarketProviderRecord['vendorType']),
    description: asString(data.description),
    city: asString(data.city),
    neighborhood: asString(data.neighborhood),
    specialty: asString(data.specialty),
    categories: asStringArray(data.categories),
    species: asStringArray(data.species) as MarketProviderRecord['species'],
    status: (asString(data.status, 'pendiente_revision') as MarketProviderRecord['status']),
    nit: asString(data.nit),
    contactName: asString(data.contactName),
    contactEmail: asString(data.contactEmail),
    contactPhone: asString(data.contactPhone),
    address: asString(data.address),
    reviewedByUid: asString(data.reviewedByUid),
    reviewNotes: asString(data.reviewNotes),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapProduct(id: string, data: Record<string, unknown>): MarketProductRecord {
  return {
    id,
    providerId: asString(data.providerId),
    name: asString(data.name),
    description: asString(data.description),
    photoUrls: asStringArray(data.photoUrls),
    categoryId: asString(data.categoryId),
    subcategory: asString(data.subcategory),
    brand: asString(data.brand),
    priceCop: asNumber(data.priceCop),
    stock: asNumber(data.stock),
    species: asStringArray(data.species) as MarketProductRecord['species'],
    publicationStatus: (asString(data.publicationStatus, 'borrador') as MarketProductRecord['publicationStatus']),
    featured: asBoolean(data.featured),
    reviewedByUid: asString(data.reviewedByUid),
    reviewNotes: asString(data.reviewNotes),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapService(id: string, data: Record<string, unknown>): MarketServiceRecord {
  return {
    id,
    providerId: asString(data.providerId),
    name: asString(data.name),
    description: asString(data.description),
    categoryId: asString(data.categoryId),
    priceCop: asNumber(data.priceCop),
    durationLabel: asString(data.durationLabel),
    species: asStringArray(data.species) as MarketServiceRecord['species'],
    publicationStatus: (asString(data.publicationStatus, 'borrador') as MarketServiceRecord['publicationStatus']),
    reviewedByUid: asString(data.reviewedByUid),
    reviewNotes: asString(data.reviewNotes),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapInventory(id: string, data: Record<string, unknown>): MarketInventoryRecord {
  return {
    id,
    providerId: asString(data.providerId),
    productId: asString(data.productId, id),
    stock: asNumber(data.stock),
    reservedStock: asNumber(data.reservedStock),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapBrand(id: string, data: Record<string, unknown>): MarketBrandRecord {
  return {
    id,
    name: asString(data.name),
    slug: asString(data.slug),
    active: asBoolean(data.active, true),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapReturn(id: string, data: Record<string, unknown>): MarketReturnRecord {
  return {
    id,
    orderId: asString(data.orderId),
    buyerUid: asString(data.buyerUid),
    providerId: asString(data.providerId),
    reason: asString(data.reason),
    status: (asString(data.status, 'solicitada') as MarketReturnRecord['status']),
    reviewNotes: asString(data.reviewNotes),
    reviewedByUid: asString(data.reviewedByUid),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapAudit(id: string, data: Record<string, unknown>): MarketAuditLogRecord {
  return {
    id,
    actorUid: asString(data.actorUid),
    actorRole: (asString(data.actorRole, 'system') as MarketAuditLogRecord['actorRole']),
    action: asString(data.action),
    targetType: asString(data.targetType),
    targetId: asString(data.targetId),
    details: asString(data.details),
    createdAtIso: asString(data.createdAtIso),
  };
}

function mapCart(id: string, data: Record<string, unknown>): MarketCartRecord {
  const items = Array.isArray(data.items)
    ? data.items
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .map((item) => ({
          productId: asString(item.productId),
          providerId: asString(item.providerId),
          quantity: asNumber(item.quantity),
        }))
    : [];
  return {
    id,
    buyerUid: asString(data.buyerUid, id),
    items,
    couponCode: asString(data.couponCode),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapPromotion(id: string, data: Record<string, unknown>): MarketPromotionRecord {
  return {
    id,
    code: asString(data.code),
    type: asString(data.type, 'percent') === 'fixed' ? 'fixed' : 'percent',
    value: asNumber(data.value),
    minSubtotalCop: asNumber(data.minSubtotalCop),
    providerId: asString(data.providerId),
    active: asBoolean(data.active, true),
    startsAtIso: asString(data.startsAtIso),
    endsAtIso: asString(data.endsAtIso),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapLines(value: unknown): MarketOrderLineRecord[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item) => ({
      productId: asString(item.productId),
      providerId: asString(item.providerId),
      name: asString(item.name),
      brand: asString(item.brand),
      quantity: asNumber(item.quantity),
      unitPriceCop: asNumber(item.unitPriceCop),
      lineTotalCop: asNumber(item.lineTotalCop),
    }));
}

function mapOrder(id: string, data: Record<string, unknown>): MarketOrderRecord {
  return {
    id,
    kind: (asString(data.kind, 'parent') as MarketOrderRecord['kind']),
    buyerUid: asString(data.buyerUid),
    providerId: asString(data.providerId),
    parentOrderId: asString(data.parentOrderId),
    idempotencyKey: asString(data.idempotencyKey),
    status: asString(data.status, 'pendiente_pago') as MarketOrderRecord['status'],
    items: mapLines(data.items),
    suborderIds: asStringArray(data.suborderIds),
    couponCode: asString(data.couponCode),
    merchandiseSubtotalCop: asNumber(data.merchandiseSubtotalCop),
    discountCop: asNumber(data.discountCop),
    shippingCop: asNumber(data.shippingCop),
    totalCop: asNumber(data.totalCop),
    commissionBps: asNumber(data.commissionBps),
    commissionCop: asNumber(data.commissionCop),
    providerPayoutCop: asNumber(data.providerPayoutCop),
    paymentId: asString(data.paymentId),
    paymentStatus: asString(data.paymentStatus) as MarketOrderRecord['paymentStatus'],
    shippingAddress: asString(data.shippingAddress),
    shippingCity: asString(data.shippingCity),
    shippingPhone: asString(data.shippingPhone),
    expiresAtIso: asString(data.expiresAtIso),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapShipment(id: string, data: Record<string, unknown>): MarketShipmentRecord {
  return {
    id,
    orderId: asString(data.orderId),
    suborderId: asString(data.suborderId),
    buyerUid: asString(data.buyerUid),
    providerId: asString(data.providerId),
    status: asString(data.status, 'pendiente') as MarketShipmentRecord['status'],
    carrier: asString(data.carrier),
    trackingCode: asString(data.trackingCode),
    shippingAddress: asString(data.shippingAddress),
    shippingCity: asString(data.shippingCity),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapPayment(id: string, data: Record<string, unknown>): MarketPaymentRecord {
  return {
    id,
    orderId: asString(data.orderId),
    buyerUid: asString(data.buyerUid),
    provider: 'wompi',
    status: asString(data.status, 'pendiente') as MarketPaymentRecord['status'],
    amountCop: asNumber(data.amountCop),
    amountInCents: asNumber(data.amountInCents),
    currency: 'COP',
    reference: asString(data.reference),
    transactionId: asString(data.transactionId),
    eventId: asString(data.eventId),
    checkoutUrl: asString(data.checkoutUrl),
    integritySignature: asString(data.integritySignature),
    refundStatus: asString(data.refundStatus) as MarketPaymentRecord['refundStatus'],
    refundAmountCop: asNumber(data.refundAmountCop),
    settlementStatus: (asString(data.settlementStatus, 'pendiente') as MarketPaymentRecord['settlementStatus']),
    rawStatus: asString(data.rawStatus),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapSubscription(id: string, data: Record<string, unknown>): MarketSubscriptionRecord {
  return {
    id,
    buyerUid: asString(data.buyerUid),
    productId: asString(data.productId),
    providerId: asString(data.providerId),
    productName: asString(data.productName),
    quantity: asNumber(data.quantity, 1),
    frequencyDays: (asNumber(data.frequencyDays, 30) as MarketSubscriptionRecord['frequencyDays']),
    status: (asString(data.status, 'activa') as MarketSubscriptionRecord['status']),
    nextRunAtIso: asString(data.nextRunAtIso),
    lastDraftOrderId: asString(data.lastDraftOrderId),
    voluntary: true,
    autoCharge: false,
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapReminder(id: string, data: Record<string, unknown>): MarketReplenishmentReminderRecord {
  return {
    id,
    buyerUid: asString(data.buyerUid),
    subscriptionId: asString(data.subscriptionId),
    productId: asString(data.productId),
    providerId: asString(data.providerId),
    productName: asString(data.productName),
    quantity: asNumber(data.quantity, 1),
    status: (asString(data.status, 'pendiente') as MarketReplenishmentReminderRecord['status']),
    dueAtIso: asString(data.dueAtIso),
    draftOrderId: asString(data.draftOrderId),
    message: asString(data.message),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapRewardAccount(id: string, data: Record<string, unknown>): MarketRewardAccountRecord {
  return {
    id,
    buyerUid: asString(data.buyerUid, id),
    points: asNumber(data.points),
    lifetimePoints: asNumber(data.lifetimePoints),
    tier: (asString(data.tier, 'bronce') as MarketRewardAccountRecord['tier']),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapRewardLedger(id: string, data: Record<string, unknown>): MarketRewardLedgerRecord {
  return {
    id,
    buyerUid: asString(data.buyerUid),
    kind: (asString(data.kind, 'earn') as MarketRewardLedgerRecord['kind']),
    points: asNumber(data.points),
    balanceAfter: asNumber(data.balanceAfter),
    orderId: asString(data.orderId),
    rewardId: asString(data.rewardId),
    details: asString(data.details),
    createdAtIso: asString(data.createdAtIso),
  };
}

function mapNotification(id: string, data: Record<string, unknown>): MarketNotificationRecord {
  return {
    id,
    buyerUid: asString(data.buyerUid),
    providerId: asString(data.providerId),
    orderId: asString(data.orderId),
    kind: (asString(data.kind, 'pedido') as MarketNotificationRecord['kind']),
    title: asString(data.title),
    body: asString(data.body),
    read: asBoolean(data.read),
    createdAtIso: asString(data.createdAtIso),
  };
}

function mapShippingConfig(id: string, data: Record<string, unknown>): MarketShippingConfigRecord {
  return {
    id,
    providerId: asString(data.providerId, id),
    carriers: asStringArray(data.carriers) as MarketCarrierId[],
    defaultCarrier: (asString(data.defaultCarrier, 'servientrega') as MarketCarrierId),
    shippingCop: asNumber(data.shippingCop, 8900),
    freeShippingMinCop: asNumber(data.freeShippingMinCop, 150000),
    localDeliveryEnabled: asBoolean(data.localDeliveryEnabled, true),
    localDeliveryCop: asNumber(data.localDeliveryCop, 5000),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapInvoice(id: string, data: Record<string, unknown>): InvoiceRecord {
  const lines = Array.isArray(data.lines)
    ? data.lines.map((raw) => {
        const line = (raw || {}) as Record<string, unknown>;
        return {
          description: asString(line.description),
          quantity: asNumber(line.quantity),
          unitPriceCop: asNumber(line.unitPriceCop),
          lineTotalCop: asNumber(line.lineTotalCop),
        };
      })
    : [];
  return {
    id,
    number: asString(data.number),
    issuerType: asString(data.issuerType, 'tienda') as InvoiceRecord['issuerType'],
    issuerUid: asString(data.issuerUid),
    issuerName: asString(data.issuerName),
    issuerTaxId: asString(data.issuerTaxId),
    issuerPublicId: asString(data.issuerPublicId),
    buyerUid: asString(data.buyerUid),
    buyerName: asString(data.buyerName),
    sourceType: asString(data.sourceType, 'market_suborder') as InvoiceRecord['sourceType'],
    sourceId: asString(data.sourceId),
    petName: asString(data.petName),
    lines,
    subtotalCop: asNumber(data.subtotalCop),
    discountCop: asNumber(data.discountCop),
    shippingCop: asNumber(data.shippingCop),
    taxCop: asNumber(data.taxCop),
    totalCop: asNumber(data.totalCop),
    currency: 'COP',
    status: asString(data.status, 'emitida') as InvoiceRecord['status'],
    issuedAtIso: asString(data.issuedAtIso),
    paidAtIso: asString(data.paidAtIso),
    annulledAtIso: asString(data.annulledAtIso),
    annulReason: asString(data.annulReason),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapTrustAlert(id: string, data: Record<string, unknown>): MarketTrustAlertRecord {
  return {
    id,
    kind: (asString(data.kind, 'operacion_sospechosa') as MarketTrustAlertRecord['kind']),
    status: (asString(data.status, 'abierta') as MarketTrustAlertRecord['status']),
    severity: (asString(data.severity, 'media') as MarketTrustAlertRecord['severity']),
    targetType: asString(data.targetType),
    targetId: asString(data.targetId),
    providerId: asString(data.providerId),
    buyerUid: asString(data.buyerUid),
    details: asString(data.details),
    resolvedByUid: asString(data.resolvedByUid),
    resolutionNotes: asString(data.resolutionNotes),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapIdempotency(id: string, data: Record<string, unknown>): MarketIdempotencyRecord {
  return {
    id,
    kind: 'idempotency',
    buyerUid: asString(data.buyerUid),
    idempotencyKey: asString(data.idempotencyKey),
    orderId: asString(data.orderId),
    createdAtIso: asString(data.createdAtIso),
  };
}

async function reserveInTransaction(
  tx: Transaction,
  mutations: MarketInventoryMutation[]
): Promise<void> {
  const db = getAdminFirestore();
  const loaded: Array<{ mutation: MarketInventoryMutation; ref: DocumentReference; current: MarketInventoryRecord | null; productStock: number; providerId: string }> = [];
  for (const mutation of mutations) {
    const ref = db.collection(MARKET_COLLECTIONS.inventory).doc(mutation.productId);
    const snap = await tx.get(ref);
    const productSnap = await tx.get(db.collection(MARKET_COLLECTIONS.products).doc(mutation.productId));
    const product = productSnap.exists ? mapProduct(productSnap.id, (productSnap.data() || {}) as Record<string, unknown>) : null;
    loaded.push({
      mutation,
      ref,
      current: snap.exists ? mapInventory(snap.id, (snap.data() || {}) as Record<string, unknown>) : null,
      productStock: product?.stock ?? 0,
      providerId: product?.providerId || '',
    });
  }
  const stamp = new Date().toISOString();
  for (const item of loaded) {
    const stock = item.current?.stock ?? item.productStock;
    const reserved = item.current?.reservedStock ?? 0;
    if (item.mutation.quantity < 1 || stock - reserved < item.mutation.quantity) {
      throw new Error('No hay existencias suficientes para completar la reserva.');
    }
    tx.set(item.ref, {
      id: item.mutation.productId,
      providerId: item.current?.providerId || item.providerId,
      productId: item.mutation.productId,
      stock,
      reservedStock: reserved + item.mutation.quantity,
      updatedAtIso: stamp,
    });
  }
}

export function createFirestoreMarketStore(): MarketStore {
  const db = () => getAdminFirestore();

  return {
    async listCategories() {
      const snap = await db().collection(MARKET_COLLECTIONS.categories).limit(200).get();
      return snap.docs
        .map((doc) => mapCategory(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'));
    },
    async getCategory(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.categories).doc(id).get();
      return snap.exists ? mapCategory(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertCategory(category) {
      await db().collection(MARKET_COLLECTIONS.categories).doc(category.id).set(category);
    },
    async listProviders() {
      const snap = await db().collection(MARKET_COLLECTIONS.providers).limit(300).get();
      return Promise.all(snap.docs.map(async (doc) => {
        const data = (doc.data() || {}) as Record<string, unknown>;
        const publicStoreId = await ensurePublicStoreId(doc.ref, data.publicStoreId, doc.id, asString(data.ownerUid));
        return mapProvider(doc.id, { ...data, publicStoreId });
      }));
    },
    async getProvider(id) {
      const ref = db().collection(MARKET_COLLECTIONS.providers).doc(id);
      const snap = await ref.get();
      if (!snap.exists) return null;
      const data = (snap.data() || {}) as Record<string, unknown>;
      const publicStoreId = await ensurePublicStoreId(ref, data.publicStoreId, snap.id, asString(data.ownerUid));
      return mapProvider(snap.id, { ...data, publicStoreId });
    },
    async upsertProvider(provider) {
      await db().collection(MARKET_COLLECTIONS.providers).doc(provider.id).set(provider);
    },
    async listProducts() {
      const snap = await db().collection(MARKET_COLLECTIONS.products).limit(500).get();
      return snap.docs.map((doc) => mapProduct(doc.id, doc.data() as Record<string, unknown>));
    },
    async getProduct(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.products).doc(id).get();
      return snap.exists ? mapProduct(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertProduct(product) {
      await db().collection(MARKET_COLLECTIONS.products).doc(product.id).set(product);
    },
    async getInventory(productId) {
      const snap = await db().collection(MARKET_COLLECTIONS.inventory).doc(productId).get();
      return snap.exists ? mapInventory(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertInventory(inventory) {
      await db().collection(MARKET_COLLECTIONS.inventory).doc(inventory.productId).set(inventory);
    },
    async listInventoryByProvider(providerId) {
      const snap = await db()
        .collection(MARKET_COLLECTIONS.inventory)
        .where('providerId', '==', providerId)
        .limit(300)
        .get();
      return snap.docs.map((doc) => mapInventory(doc.id, doc.data() as Record<string, unknown>));
    },
    async listInventory() {
      const snap = await db().collection(MARKET_COLLECTIONS.inventory).limit(500).get();
      return snap.docs.map((doc) => mapInventory(doc.id, doc.data() as Record<string, unknown>));
    },
    async listBrands() {
      const snap = await db().collection(MARKET_COLLECTIONS.brands).limit(300).get();
      return snap.docs
        .map((doc) => mapBrand(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    },
    async getBrand(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.brands).doc(id).get();
      return snap.exists ? mapBrand(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertBrand(brand) {
      await db().collection(MARKET_COLLECTIONS.brands).doc(brand.id).set(brand);
    },
    async listReturns() {
      const snap = await db().collection(MARKET_COLLECTIONS.returns).limit(300).get();
      return snap.docs.map((doc) => mapReturn(doc.id, doc.data() as Record<string, unknown>));
    },
    async getReturn(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.returns).doc(id).get();
      return snap.exists ? mapReturn(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertReturn(record) {
      await db().collection(MARKET_COLLECTIONS.returns).doc(record.id).set(record);
    },
    async listReturnsByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.returns).where('buyerUid', '==', buyerUid).limit(100).get();
      return snap.docs.map((doc) => mapReturn(doc.id, doc.data() as Record<string, unknown>));
    },
    async listServices() {
      const snap = await db().collection(MARKET_COLLECTIONS.services).limit(500).get();
      return snap.docs.map((doc) => mapService(doc.id, doc.data() as Record<string, unknown>));
    },
    async getService(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.services).doc(id).get();
      return snap.exists ? mapService(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertService(service) {
      await db().collection(MARKET_COLLECTIONS.services).doc(service.id).set(service);
    },
    async appendAuditLog(log) {
      await db().collection(MARKET_COLLECTIONS.auditLogs).doc(log.id).set(log);
    },
    async listAuditLogs(limitCount = 100) {
      const snap = await db().collection(MARKET_COLLECTIONS.auditLogs).limit(Math.min(limitCount, 200)).get();
      return snap.docs
        .map((doc) => mapAudit(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async getCart(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.carts).doc(buyerUid).get();
      return snap.exists ? mapCart(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertCart(cart) {
      await db().collection(MARKET_COLLECTIONS.carts).doc(cart.buyerUid).set(cart);
    },
    async listPromotions() {
      const snap = await db().collection(MARKET_COLLECTIONS.promotions).limit(100).get();
      return snap.docs.map((doc) => mapPromotion(doc.id, doc.data() as Record<string, unknown>));
    },
    async getPromotion(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.promotions).doc(id).get();
      return snap.exists ? mapPromotion(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertPromotion(promotion) {
      await db().collection(MARKET_COLLECTIONS.promotions).doc(promotion.id).set(promotion);
    },
    async getOrder(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.orders).doc(id).get();
      if (!snap.exists) return null;
      const data = (snap.data() || {}) as Record<string, unknown>;
      if (asString(data.kind) === 'idempotency') return null;
      return mapOrder(snap.id, data);
    },
    async upsertOrder(order) {
      await db().collection(MARKET_COLLECTIONS.orders).doc(order.id).set(order);
    },
    async listParentOrdersByBuyer(buyerUid) {
      const snap = await db()
        .collection(MARKET_COLLECTIONS.orders)
        .where('kind', '==', 'parent')
        .where('buyerUid', '==', buyerUid)
        .limit(100)
        .get();
      return snap.docs
        .map((doc) => mapOrder(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async listSubordersByProvider(providerId) {
      const snap = await db()
        .collection(MARKET_COLLECTIONS.orders)
        .where('kind', '==', 'suborder')
        .where('providerId', '==', providerId)
        .limit(200)
        .get();
      return snap.docs
        .map((doc) => mapOrder(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async listParentOrders() {
      const snap = await db().collection(MARKET_COLLECTIONS.orders).where('kind', '==', 'parent').limit(300).get();
      return snap.docs
        .map((doc) => mapOrder(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async listExpiredPendingOrders(nowIso) {
      const snap = await db()
        .collection(MARKET_COLLECTIONS.orders)
        .where('kind', '==', 'parent')
        .where('status', '==', 'pendiente_pago')
        .limit(200)
        .get();
      return snap.docs
        .map((doc) => mapOrder(doc.id, doc.data() as Record<string, unknown>))
        .filter((order) => order.expiresAtIso && order.expiresAtIso <= nowIso);
    },
    async getIdempotency(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.orders).doc(id).get();
      if (!snap.exists) return null;
      const data = (snap.data() || {}) as Record<string, unknown>;
      if (asString(data.kind) !== 'idempotency') return null;
      return mapIdempotency(snap.id, data);
    },
    async getShipment(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.shipments).doc(id).get();
      return snap.exists ? mapShipment(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertShipment(shipment) {
      await db().collection(MARKET_COLLECTIONS.shipments).doc(shipment.id).set(shipment);
    },
    async listShipmentsByProvider(providerId) {
      const snap = await db().collection(MARKET_COLLECTIONS.shipments).where('providerId', '==', providerId).limit(200).get();
      return snap.docs.map((doc) => mapShipment(doc.id, doc.data() as Record<string, unknown>));
    },
    async listShipmentsByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.shipments).where('buyerUid', '==', buyerUid).limit(200).get();
      return snap.docs.map((doc) => mapShipment(doc.id, doc.data() as Record<string, unknown>));
    },
    async listShipmentsByOrder(orderId) {
      const snap = await db().collection(MARKET_COLLECTIONS.shipments).where('orderId', '==', orderId).limit(50).get();
      return snap.docs.map((doc) => mapShipment(doc.id, doc.data() as Record<string, unknown>));
    },
    async getPayment(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.payments).doc(id).get();
      return snap.exists ? mapPayment(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertPayment(payment) {
      await db().collection(MARKET_COLLECTIONS.payments).doc(payment.id).set(payment);
    },
    async listPayments() {
      const snap = await db().collection(MARKET_COLLECTIONS.payments).limit(300).get();
      return snap.docs
        .filter((doc) => asString((doc.data() as Record<string, unknown>).kind) !== 'event')
        .map((doc) => mapPayment(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async getPaymentByOrder(orderId) {
      const snap = await db().collection(MARKET_COLLECTIONS.payments).where('orderId', '==', orderId).limit(1).get();
      const doc = snap.docs[0];
      return doc ? mapPayment(doc.id, doc.data() as Record<string, unknown>) : null;
    },
    async getPaymentByReference(reference) {
      const snap = await db().collection(MARKET_COLLECTIONS.payments).where('reference', '==', reference).limit(1).get();
      const doc = snap.docs[0];
      return doc ? mapPayment(doc.id, doc.data() as Record<string, unknown>) : null;
    },
    async getPaymentByTransactionId(transactionId) {
      if (!transactionId) return null;
      const snap = await db().collection(MARKET_COLLECTIONS.payments).where('transactionId', '==', transactionId).limit(1).get();
      const doc = snap.docs[0];
      return doc ? mapPayment(doc.id, doc.data() as Record<string, unknown>) : null;
    },
    async hasProcessedPaymentEvent(eventId) {
      const snap = await db().collection(MARKET_COLLECTIONS.payments).doc(`evt_${eventId}`.slice(0, 128)).get();
      return snap.exists;
    },
    async markPaymentEventProcessed(eventId, paymentId) {
      await db().collection(MARKET_COLLECTIONS.payments).doc(`evt_${eventId}`.slice(0, 128)).set({
        kind: 'event',
        eventId,
        paymentId,
        createdAtIso: new Date().toISOString(),
      });
    },
    async reserveInventory(mutations) {
      try {
        await db().runTransaction(async (tx) => {
          await reserveInTransaction(tx, mutations);
        });
        return { ok: true };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : 'No hay existencias suficientes para completar la reserva.' };
      }
    },
    async releaseInventory(mutations) {
      await db().runTransaction(async (tx) => {
        const stamp = new Date().toISOString();
        for (const mutation of mutations) {
          const ref = db().collection(MARKET_COLLECTIONS.inventory).doc(mutation.productId);
          const snap = await tx.get(ref);
          if (!snap.exists) continue;
          const current = mapInventory(snap.id, (snap.data() || {}) as Record<string, unknown>);
          tx.set(ref, {
            ...current,
            reservedStock: Math.max(0, current.reservedStock - mutation.quantity),
            updatedAtIso: stamp,
          });
        }
      });
    },
    async commitInventory(mutations) {
      await db().runTransaction(async (tx) => {
        const stamp = new Date().toISOString();
        for (const mutation of mutations) {
          const inventoryRef = db().collection(MARKET_COLLECTIONS.inventory).doc(mutation.productId);
          const productRef = db().collection(MARKET_COLLECTIONS.products).doc(mutation.productId);
          const inventorySnap = await tx.get(inventoryRef);
          const productSnap = await tx.get(productRef);
          if (!inventorySnap.exists) continue;
          const current = mapInventory(inventorySnap.id, (inventorySnap.data() || {}) as Record<string, unknown>);
          const nextStock = Math.max(0, current.stock - mutation.quantity);
          tx.set(inventoryRef, {
            ...current,
            stock: nextStock,
            reservedStock: Math.max(0, current.reservedStock - mutation.quantity),
            updatedAtIso: stamp,
          });
          if (productSnap.exists) {
            tx.set(productRef, { ...(productSnap.data() || {}), stock: nextStock, updatedAtIso: stamp }, { merge: true });
          }
        }
      });
    },
    async createCheckoutAtomically(write: MarketCheckoutWrite) {
      try {
        await db().runTransaction(async (tx) => {
          const idemRef = db().collection(MARKET_COLLECTIONS.orders).doc(write.idempotency.id);
          const idemSnap = await tx.get(idemRef);
          if (idemSnap.exists) {
            const existing = mapIdempotency(idemSnap.id, (idemSnap.data() || {}) as Record<string, unknown>);
            const error = new Error('IDEMPOTENT_REPLAY') as Error & { existingOrderId?: string };
            error.existingOrderId = existing.orderId;
            throw error;
          }
          await reserveInTransaction(tx, write.reservations);
          tx.set(db().collection(MARKET_COLLECTIONS.orders).doc(write.order.id), write.order);
          for (const suborder of write.suborders) {
            tx.set(db().collection(MARKET_COLLECTIONS.orders).doc(suborder.id), suborder);
          }
          for (const shipment of write.shipments) {
            tx.set(db().collection(MARKET_COLLECTIONS.shipments).doc(shipment.id), shipment);
          }
          tx.set(db().collection(MARKET_COLLECTIONS.carts).doc(write.cart.buyerUid), write.cart);
          tx.set(idemRef, write.idempotency);
        });
        return { ok: true };
      } catch (error) {
        const existingOrderId =
          error && typeof error === 'object' && 'existingOrderId' in error
            ? String((error as { existingOrderId?: string }).existingOrderId || '')
            : undefined;
        return {
          ok: false,
          error: error instanceof Error ? error.message : 'No se pudo crear el pedido.',
          existingOrderId,
        };
      }
    },
    async listSubscriptions() {
      const snap = await db().collection(MARKET_COLLECTIONS.subscriptions).limit(300).get();
      return snap.docs.map((doc) => mapSubscription(doc.id, doc.data() as Record<string, unknown>));
    },
    async listSubscriptionsByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.subscriptions).where('buyerUid', '==', buyerUid).limit(100).get();
      return snap.docs.map((doc) => mapSubscription(doc.id, doc.data() as Record<string, unknown>));
    },
    async getSubscription(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.subscriptions).doc(id).get();
      return snap.exists ? mapSubscription(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertSubscription(subscription) {
      await db().collection(MARKET_COLLECTIONS.subscriptions).doc(subscription.id).set(subscription);
    },
    async listRemindersByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.replenishmentReminders).where('buyerUid', '==', buyerUid).limit(100).get();
      return snap.docs.map((doc) => mapReminder(doc.id, doc.data() as Record<string, unknown>));
    },
    async getReminder(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.replenishmentReminders).doc(id).get();
      return snap.exists ? mapReminder(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertReminder(reminder) {
      await db().collection(MARKET_COLLECTIONS.replenishmentReminders).doc(reminder.id).set(reminder);
    },
    async getRewardAccount(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.rewards).doc(buyerUid).get();
      return snap.exists ? mapRewardAccount(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertRewardAccount(account) {
      await db().collection(MARKET_COLLECTIONS.rewards).doc(account.buyerUid).set(account);
    },
    async appendRewardLedger(entry) {
      await db().collection(MARKET_COLLECTIONS.rewardLedger).doc(entry.id).set(entry);
    },
    async listRewardLedgerByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.rewardLedger).where('buyerUid', '==', buyerUid).limit(200).get();
      return snap.docs
        .map((doc) => mapRewardLedger(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async listNotificationsByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.notifications).where('buyerUid', '==', buyerUid).limit(100).get();
      return snap.docs
        .map((doc) => mapNotification(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async upsertNotification(notification) {
      await db().collection(MARKET_COLLECTIONS.notifications).doc(notification.id).set(notification);
    },
    async getShippingConfig(providerId) {
      const snap = await db().collection(MARKET_COLLECTIONS.shippingConfigs).doc(providerId).get();
      return snap.exists ? mapShippingConfig(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async listShippingConfigs() {
      const snap = await db().collection(MARKET_COLLECTIONS.shippingConfigs).limit(300).get();
      return snap.docs.map((doc) => mapShippingConfig(doc.id, doc.data() as Record<string, unknown>));
    },
    async upsertShippingConfig(config) {
      await db().collection(MARKET_COLLECTIONS.shippingConfigs).doc(config.providerId).set(config);
    },
    async listTrustAlerts() {
      const snap = await db().collection(MARKET_COLLECTIONS.trustAlerts).limit(200).get();
      return snap.docs
        .map((doc) => mapTrustAlert(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
    },
    async getTrustAlert(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.trustAlerts).doc(id).get();
      return snap.exists ? mapTrustAlert(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertTrustAlert(alert) {
      await db().collection(MARKET_COLLECTIONS.trustAlerts).doc(alert.id).set(alert);
    },
    async getInvoice(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.invoices).doc(id).get();
      return snap.exists ? mapInvoice(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
    },
    async upsertInvoice(invoice) {
      await db().collection(MARKET_COLLECTIONS.invoices).doc(invoice.id).set(invoice);
    },
    async listInvoicesByIssuer(issuerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.invoices).where('issuerUid', '==', issuerUid).limit(500).get();
      return snap.docs.map((doc) => mapInvoice(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.issuedAtIso.localeCompare(a.issuedAtIso));
    },
    async listInvoicesByBuyer(buyerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.invoices).where('buyerUid', '==', buyerUid).limit(500).get();
      return snap.docs.map((doc) => mapInvoice(doc.id, doc.data() as Record<string, unknown>))
        .sort((a, b) => b.issuedAtIso.localeCompare(a.issuedAtIso));
    },
    async findInvoiceBySource(issuerUid, sourceType, sourceId) {
      const snap = await db().collection(MARKET_COLLECTIONS.invoices)
        .where('issuerUid', '==', issuerUid).where('sourceId', '==', sourceId).limit(20).get();
      const found = snap.docs.map((doc) => mapInvoice(doc.id, doc.data() as Record<string, unknown>))
        .find((item) => item.sourceType === sourceType && item.status !== 'anulada');
      return found || null;
    },
    async countInvoicesByIssuer(issuerUid) {
      const snap = await db().collection(MARKET_COLLECTIONS.invoices).where('issuerUid', '==', issuerUid).limit(1000).get();
      return snap.size;
    },
    async saveMedia(path, buffer, contentType) {
      await getAdminStorageBucket().file(path).save(buffer, {
        resumable: false,
        contentType,
        metadata: { contentType, cacheControl: 'public, max-age=3600' },
      });
    },
    async readMedia(path) {
      const file = getAdminStorageBucket().file(path);
      const [exists] = await file.exists();
      if (!exists) return null;
      const [buffer] = await file.download();
      const [metadata] = await file.getMetadata();
      return { buffer, contentType: String(metadata.contentType || 'application/octet-stream') };
    },
  };
}

export const MARKET_PERSISTENCE_UNAVAILABLE = 'MARKET_PERSISTENCE_UNAVAILABLE';

export function canUseAdminFirestore(): boolean {
  return hasAdminCredentials();
}

export function isMarketPersistenceAvailable(): boolean {
  if (canUseAdminFirestore()) return true;
  return process.env.NODE_ENV !== 'production';
}

export function createUnavailableMarketStore(): MarketStore {
  const unavailable = async (): Promise<never> => {
    throw Object.assign(new Error(MARKET_PERSISTENCE_UNAVAILABLE), {
      code: MARKET_PERSISTENCE_UNAVAILABLE,
    });
  };
  return new Proxy({} as MarketStore, {
    get(_target, property) {
      if (property === 'then') return undefined;
      return unavailable;
    },
  });
}

export function createRuntimeMarketStore(): MarketStore {
  if (canUseAdminFirestore()) return createFirestoreMarketStore();
  if (process.env.NODE_ENV === 'production') {
    console.warn(JSON.stringify({
      scope: 'market/store',
      mode: 'unavailable',
      reason: 'Admin Firestore credentials are not configured in production',
    }));
    return createUnavailableMarketStore();
  }
  console.warn(JSON.stringify({
    scope: 'market/store',
    mode: 'memory',
    reason: 'Admin Firestore credentials are not configured in this environment',
  }));
  return createMemoryMarketStore(true, true);
}

export async function isMarketAdminAccount(uid: string, email: string | undefined, emailVerified: boolean): Promise<boolean> {
  if (emailVerified && (email || '').trim().toLowerCase() === 'jerlinmurillomoreno@gmail.com') {
    return true;
  }
  if (!canUseAdminFirestore()) return false;
  const snap = await getAdminFirestore().collection('admins').doc(uid).get();
  return snap.exists;
}

export interface ClinicInvoiceContext {
  clinicName: string;
  clinicTaxId: string;
  appointment: {
    id: string;
    ownerId: string;
    ownerName: string;
    petName: string;
    clinicName: string;
    clinicOwnerId: string;
    status: string;
  } | null;
}

/**
 * Verifica en backend que quien emite como clínica es veterinario aprobado
 * y dueño de la cita. Devuelve null si no está aprobado; la cita puede ser
 * null si no existe o no le pertenece.
 */
export async function resolveClinicInvoiceContext(
  uid: string,
  appointmentId: string
): Promise<ClinicInvoiceContext | null> {
  if (!canUseAdminFirestore()) return null;
  const db = getAdminFirestore();
  const registration = await db.collection('vetRegistrations').doc(uid).get();
  if (!registration.exists) return null;
  const reg = (registration.data() || {}) as Record<string, unknown>;
  if (asString(reg.approvalStatus) !== 'aprobado') return null;
  const clinicName = asString(reg.clinicName) || asString(reg.commercialName) || asString(reg.fullName) || 'Clínica veterinaria';
  const clinicTaxId = asString(reg.nit) || asString(reg.taxId);
  let appointment: ClinicInvoiceContext['appointment'] = null;
  if (appointmentId) {
    const snap = await db.collection('appointments').doc(appointmentId).get();
    if (snap.exists) {
      const data = (snap.data() || {}) as Record<string, unknown>;
      if (asString(data.clinicOwnerId) === uid) {
        appointment = {
          id: snap.id,
          ownerId: asString(data.ownerId),
          ownerName: asString(data.ownerName),
          petName: asString(data.petName),
          clinicName: asString(data.clinicName) || clinicName,
          clinicOwnerId: uid,
          status: asString(data.status),
        };
      }
    }
  }
  return { clinicName, clinicTaxId, appointment };
}
