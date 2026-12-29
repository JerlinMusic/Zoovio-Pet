import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import { filterAuditLogs, buildAdminMarketStats, classifyInventory } from './adminOps.ts';
import {
  filterCatalogProducts,
  getRelatedProducts,
  listCatalogBrands,
  mergeCatalogBrandNames,
} from './catalog.ts';
import {
  annulInvoice,
  buildClinicInvoice,
  buildStoreInvoice,
  filterInvoicesByBogotaMonth,
  INVOICE_LEGAL_NOTICE,
  markInvoicePaid,
  summarizeInvoices,
  toInvoiceDto,
} from './invoices.ts';
import { buildMarketSuggestions } from './predictiveSearch.ts';
import { availableStock, commissionForAmount, quoteCart, settlementForSuborder } from './pricing.ts';
import {
  DEFAULT_MARKET_CATEGORIES,
  MARKET_COLLECTIONS,
  MARKET_PLATFORM_COMMISSION_BPS,
  toPublicProvider,
  type InvoiceDto,
  type InvoiceRecord,
  type MarketAdminStats,
  type MarketAuditLogRecord,
  type MarketBrandRecord,
  type MarketCarrierId,
  type MarketCartQuote,
  type MarketCartRecord,
  type MarketCategoryRecord,
  type MarketInventoryRecord,
  type MarketOrderLineRecord,
  type MarketOrderRecord,
  type MarketPaymentRecord,
  type MarketProductPublic,
  type MarketProductRecord,
  type MarketPromotionRecord,
  type MarketProviderPublic,
  type MarketProviderRecord,
  type MarketReturnRecord,
  type MarketServiceRecord,
  type MarketShipmentRecord,
  type MarketShippingConfigRecord,
} from './types.ts';
import {
  isMarketId,
  isProviderStatus,
  isPublicationStatus,
  sanitizeMarketText,
  validateCategoryInput,
  validateProductInput,
  validateProviderApplication,
  validateServiceInput,
  validateStock,
} from './validation.ts';
import type { MarketSuggestion } from './predictiveSearch.ts';

export const MARKET_PUBLIC_STORES_COLLECTION = 'market_public_stores';
export const MARKET_PUBLIC_PRODUCTS_COLLECTION = 'market_public_products';

export interface ClientOrderBundle {
  order: MarketOrderRecord;
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
}

export interface ClientInvoiceListResult {
  invoices: InvoiceDto[];
  summary: { count: number; issuedCop: number; paidCop: number; annulledCop: number; pendingCop: number };
  legalNotice: string;
}

const DEFAULT_SHIPPING_CONFIG = (providerId: string, nowIso: string): MarketShippingConfigRecord => ({
  id: providerId,
  providerId,
  carriers: ['servientrega', 'envia', 'coordinadora', 'interrapidisimo', 'entrega_local'],
  defaultCarrier: 'servientrega',
  shippingCop: 8900,
  freeShippingMinCop: 150000,
  localDeliveryEnabled: true,
  localDeliveryCop: 5000,
  updatedAtIso: nowIso,
});

const REWARD_CATALOG = [
  { id: 'cup_5', name: 'Bono de $5.000 COP en Zoovio Market', pointsCost: 250 },
  { id: 'cup_12', name: 'Bono de $12.000 COP en Zoovio Market', pointsCost: 500 },
  { id: 'envio_gratis', name: 'Envío estándar gratis en tu próximo pedido', pointsCost: 350 },
];

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
  return `${prefix}_${rand}`;
}

function slugifyMarketName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function makePublicStoreId(): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : Math.random().toString(36).slice(2, 18) + Date.now().toString(36);
  return `store_${rand}`;
}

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

function isPermissionDeniedError(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null ? String((err as { code?: unknown }).code || '') : '';
  const msg = err instanceof Error ? err.message : String(err || '');
  return code === 'permission-denied' || /Missing or insufficient permissions/i.test(msg);
}

function requireUser() {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Debes iniciar sesión con tu cuenta verificada para continuar.');
  }
  return user;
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
    publicStoreId: asString(data.publicStoreId) || undefined,
    ownerUid: asString(data.ownerUid, id),
    commercialName: asString(data.commercialName),
    vendorType: asString(data.vendorType, 'comercio_aliado') as MarketProviderRecord['vendorType'],
    description: asString(data.description),
    city: asString(data.city),
    neighborhood: asString(data.neighborhood),
    specialty: asString(data.specialty),
    categories: asStringArray(data.categories),
    species: asStringArray(data.species) as MarketProviderRecord['species'],
    status: asString(data.status, 'pendiente_revision') as MarketProviderRecord['status'],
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

function mapPublicStore(id: string, data: Record<string, unknown>): MarketProviderPublic {
  return {
    id,
    commercialName: asString(data.commercialName),
    vendorType: asString(data.vendorType, 'comercio_aliado') as MarketProviderPublic['vendorType'],
    description: asString(data.description),
    city: asString(data.city),
    neighborhood: asString(data.neighborhood),
    specialty: asString(data.specialty),
    categories: asStringArray(data.categories),
    species: asStringArray(data.species) as MarketProviderPublic['species'],
    status: asString(data.status, 'aprobado') as MarketProviderPublic['status'],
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
    publicationStatus: asString(data.publicationStatus, 'borrador') as MarketProductRecord['publicationStatus'],
    featured: asBoolean(data.featured),
    reviewedByUid: asString(data.reviewedByUid),
    reviewNotes: asString(data.reviewNotes),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function mapPublicProduct(id: string, data: Record<string, unknown>): MarketProductRecord {
  return {
    id,
    providerId: asString(data.publicStoreId),
    name: asString(data.name),
    description: asString(data.description),
    photoUrls: asStringArray(data.photoUrls),
    categoryId: asString(data.categoryId),
    subcategory: asString(data.subcategory),
    brand: asString(data.brand),
    priceCop: asNumber(data.priceCop),
    stock: asNumber(data.availableStock),
    species: asStringArray(data.species) as MarketProductRecord['species'],
    publicationStatus: asString(data.publicationStatus, 'borrador') as MarketProductRecord['publicationStatus'],
    featured: asBoolean(data.featured),
    reviewedByUid: '',
    reviewNotes: '',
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
    publicationStatus: asString(data.publicationStatus, 'borrador') as MarketServiceRecord['publicationStatus'],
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

function mapOrder(id: string, data: Record<string, unknown>): MarketOrderRecord {
  return {
    id,
    kind: asString(data.kind, 'parent') as MarketOrderRecord['kind'],
    buyerUid: asString(data.buyerUid),
    providerId: asString(data.providerId),
    parentOrderId: asString(data.parentOrderId),
    idempotencyKey: asString(data.idempotencyKey),
    status: asString(data.status, 'pendiente_pago') as MarketOrderRecord['status'],
    items: (Array.isArray(data.items) ? data.items : []) as MarketOrderLineRecord[],
    suborderIds: asStringArray(data.suborderIds),
    couponCode: asString(data.couponCode),
    merchandiseSubtotalCop: asNumber(data.merchandiseSubtotalCop),
    discountCop: asNumber(data.discountCop),
    shippingCop: asNumber(data.shippingCop),
    totalCop: asNumber(data.totalCop),
    commissionBps: asNumber(data.commissionBps, MARKET_PLATFORM_COMMISSION_BPS),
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

function mapInvoice(id: string, data: Record<string, unknown>): InvoiceRecord {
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
    lines: (Array.isArray(data.lines) ? data.lines : []) as InvoiceRecord['lines'],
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

function mapPromotion(id: string, data: Record<string, unknown>): MarketPromotionRecord {
  return {
    id,
    code: asString(data.code),
    type: asString(data.type, 'percent') as MarketPromotionRecord['type'],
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
    status: asString(data.status, 'solicitada') as MarketReturnRecord['status'],
    reviewNotes: asString(data.reviewNotes),
    reviewedByUid: asString(data.reviewedByUid),
    createdAtIso: asString(data.createdAtIso),
    updatedAtIso: asString(data.updatedAtIso),
  };
}

function toPublicProductDto(product: MarketProductRecord): MarketProductPublic {
  const { reviewedByUid: _rev, reviewNotes: _notes, ...rest } = product;
  return {
    ...rest,
    photoUrls: [...product.photoUrls],
    species: [...product.species],
  };
}

async function appendClientAudit(entry: Omit<MarketAuditLogRecord, 'id' | 'createdAtIso'>): Promise<void> {
  try {
    const id = makeId('mktlog');
    const createdAtIso = nowIso();
    await setDoc(doc(db, MARKET_COLLECTIONS.auditLogs, id), {
      ...entry,
      id,
      createdAtIso,
    });
  } catch {
    // Non-blocking audit log write when caller role is not admin.
  }
}

async function syncPublicStoreDoc(provider: MarketProviderRecord): Promise<void> {
  if (!provider.publicStoreId) return;
  const pub = toPublicProvider(provider);
  const payload = {
    id: provider.publicStoreId,
    commercialName: pub.commercialName,
    vendorType: pub.vendorType,
    description: pub.description,
    city: pub.city,
    neighborhood: pub.neighborhood,
    specialty: pub.specialty,
    categories: pub.categories,
    species: pub.species,
    status: pub.status,
    createdAtIso: pub.createdAtIso,
    updatedAtIso: pub.updatedAtIso,
  };
  await setDoc(doc(db, MARKET_PUBLIC_STORES_COLLECTION, provider.publicStoreId), payload, { merge: true });
}

function buildPublicProductPayload(
  product: MarketProductRecord,
  publicStoreId: string,
  reservedStock = 0
): Record<string, unknown> {
  const safeAvailable = Math.min(999999, Math.max(0, availableStock(product.stock, reservedStock)));
  return {
    id: product.id,
    publicStoreId,
    name: product.name,
    description: product.description,
    photoUrls: [...product.photoUrls],
    categoryId: product.categoryId,
    subcategory: product.subcategory,
    brand: product.brand,
    priceCop: Math.round(product.priceCop),
    availableStock: safeAvailable,
    species: [...product.species],
    publicationStatus: product.publicationStatus,
    featured: Boolean(product.featured),
    createdAtIso: product.createdAtIso,
    updatedAtIso: product.updatedAtIso,
  };
}

function defaultCategoriesRecords(): MarketCategoryRecord[] {
  const ts = nowIso();
  return DEFAULT_MARKET_CATEGORIES.map((cat) => ({
    ...cat,
    createdAtIso: ts,
    updatedAtIso: ts,
  }));
}

function computeProviderSalesStats(suborders: MarketOrderRecord[]) {
  const active = suborders.filter((s) => s.status !== 'cancelado');
  const paid = active.filter((s) => ['pagado', 'preparando', 'enviado', 'entregado'].includes(String(s.status)));
  return {
    ordersCount: suborders.length,
    paidCount: paid.length,
    merchandiseCop: active.reduce((sum, s) => sum + s.merchandiseSubtotalCop, 0),
    commissionCop: active.reduce((sum, s) => sum + s.commissionCop, 0),
    payoutCop: active.reduce((sum, s) => sum + s.providerPayoutCop, 0),
    pendingCount: suborders.filter((s) => ['pendiente_pago', 'pagado', 'preparando'].includes(String(s.status))).length,
  };
}

const PAID_LIKE_STATUSES = new Set([
  'pagado',
  'en_preparacion',
  'parcialmente_enviado',
  'completado',
  'preparando',
  'enviado',
  'entregado',
]);

function computeProviderAnalyticsLocal(
  providerId: string,
  suborders: MarketOrderRecord[],
  ownProducts: MarketProductRecord[]
) {
  const productsById = new Map(ownProducts.map((p) => [p.id, p]));
  const paid = suborders.filter((o) => PAID_LIKE_STATUSES.has(String(o.status)));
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
    demandByCategory: [...categoryStats.entries()]
      .map(([categoryId, quantity]) => ({ categoryId, quantity }))
      .sort((a, b) => b.quantity - a.quantity),
    lowStock: ownProducts
      .filter((p) => p.stock <= 5)
      .map((p) => ({ productId: p.id, name: p.name, stock: p.stock })),
    paidSuborders: paid.length,
    averageTicketCop: paid.length
      ? Math.round(paid.reduce((sum, o) => sum + o.merchandiseSubtotalCop - o.discountCop, 0) / paid.length)
      : 0,
    repurchaseBuyers: [...buyers.values()].filter((count) => count > 1).length,
  };
}

function computeAdminAnalyticsLocal(
  orders: MarketOrderRecord[],
  products: MarketProductRecord[],
  providers: MarketProviderRecord[]
) {
  const productsById = new Map(products.map((p) => [p.id, p]));
  const parentPaid = orders.filter((o) => o.kind === 'parent' && PAID_LIKE_STATUSES.has(String(o.status)));
  const productStats = new Map<string, { name: string; quantity: number; revenueCop: number }>();
  const categoryStats = new Map<string, { quantity: number; revenueCop: number }>();
  const ordersByBuyer = new Map<string, number>();

  for (const order of parentPaid) {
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

  const providerPerformance = providers
    .map((provider) => {
      const suborders = orders.filter(
        (o) => o.kind === 'suborder' && o.providerId === provider.id && PAID_LIKE_STATUSES.has(String(o.status))
      );
      return {
        providerId: provider.id,
        commercialName: provider.commercialName,
        paidSuborders: suborders.length,
        merchandiseCop: suborders.reduce((sum, item) => sum + item.merchandiseSubtotalCop - item.discountCop, 0),
        payoutCop: suborders.reduce((sum, item) => sum + item.providerPayoutCop, 0),
      };
    })
    .sort((a, b) => b.merchandiseCop - a.merchandiseCop);

  return {
    topProducts: [...productStats.entries()]
      .map(([productId, stats]) => ({ productId, ...stats }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8),
    demandByCategory: [...categoryStats.entries()]
      .map(([categoryId, stats]) => ({ categoryId, ...stats }))
      .sort((a, b) => b.quantity - a.quantity),
    lowStock: products
      .filter((p) => p.stock <= 5)
      .map((p) => ({ productId: p.id, name: p.name, providerId: p.providerId, stock: p.stock })),
    buyerBehavior: {
      buyers: ordersByBuyer.size,
      repurchaseBuyers: [...ordersByBuyer.values()].filter((count) => count > 1).length,
      averageTicketCop: parentPaid.length
        ? Math.round(parentPaid.reduce((sum, order) => sum + order.totalCop, 0) / parentPaid.length)
        : 0,
      paidOrders: parentPaid.length,
    },
    providerPerformance,
  };
}

function compressPhotoFile(file: File): Promise<string> {
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowed.has(file.type)) {
    return Promise.reject(new Error('Solo se permiten imágenes JPG, PNG o WebP.'));
  }
  if (file.size > 5 * 1024 * 1024) {
    return Promise.reject(new Error('La imagen supera el límite permitido de 5 MB.'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('La imagen no es válida.'));
      img.onload = () => {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('No se pudo procesar la imagen en este navegador.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/webp', 0.78);
        if (dataUrl.length > 260_000) {
          const fallback = canvas.toDataURL('image/jpeg', 0.68);
          if (fallback.length > 260_000) {
            reject(new Error('La imagen es demasiado pesada tras optimizarla. Prueba con una más pequeña.'));
            return;
          }
          resolve(fallback);
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

// =============================================================================
// Catalog & Public Exploration
// =============================================================================

export async function clientFetchMarketCategories(): Promise<MarketCategoryRecord[]> {
  if (!auth.currentUser) return defaultCategoriesRecords();
  try {
    const q = query(
      collection(db, MARKET_COLLECTIONS.categories),
      where('active', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return defaultCategoriesRecords();
    return snap.docs
      .map((d) => mapCategory(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'));
  } catch (err) {
    if (isPermissionDeniedError(err)) return defaultCategoriesRecords();
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.categories);
  }
}

export async function clientFetchMarketProducts(
  params: Record<string, string | number | boolean | undefined> = {}
): Promise<{
  products: MarketProductPublic[];
  providers: MarketProviderPublic[];
  brands: string[];
}> {
  if (!auth.currentUser) return { products: [], providers: [], brands: [] };
  try {
    const prodQ = query(
      collection(db, MARKET_PUBLIC_PRODUCTS_COLLECTION),
      where('publicationStatus', '==', 'publicado'),
      limit(200)
    );
    const storesQ = query(
      collection(db, MARKET_PUBLIC_STORES_COLLECTION),
      where('status', '==', 'aprobado'),
      limit(100)
    );
    const [prodSnap, storesSnap] = await Promise.all([
      getDocs(prodQ),
      getDocs(storesQ).catch(() => null),
    ]);
    const rawProducts = prodSnap.docs.map((d) => mapPublicProduct(d.id, d.data() as Record<string, unknown>));
    const publicStores = storesSnap
      ? storesSnap.docs.map((d) => mapPublicStore(d.id, d.data() as Record<string, unknown>))
      : [];

    // Fallback provider stubs from published products if public stores collection is empty.
    const providersForFilter: MarketProviderRecord[] = publicStores.map((s) => ({
      ...s,
      ownerUid: s.id,
      publicStoreId: s.id,
      nit: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
      reviewedByUid: '',
      reviewNotes: '',
    }));
    const seenStoreIds = new Set(providersForFilter.map((p) => p.id));
    for (const product of rawProducts) {
      if (!seenStoreIds.has(product.providerId)) {
        seenStoreIds.add(product.providerId);
        providersForFilter.push({
          id: product.providerId,
          publicStoreId: product.providerId,
          ownerUid: product.providerId,
          commercialName: 'Tienda aliada Zoovio',
          vendorType: 'comercio_aliado',
          description: '',
          city: '',
          neighborhood: '',
          specialty: '',
          categories: [],
          species: ['perro', 'gato'],
          status: 'aprobado',
          nit: '',
          contactName: '',
          contactEmail: '',
          contactPhone: '',
          address: '',
          reviewedByUid: '',
          reviewNotes: '',
          createdAtIso: product.createdAtIso,
          updatedAtIso: product.updatedAtIso,
        });
      }
    }

    const providersById = new Map(providersForFilter.map((p) => [p.id, p]));
    const filtered = filterCatalogProducts(rawProducts, providersById, {
      q: asString(params.q),
      categoryId: asString(params.categoryId),
      subcategory: asString(params.subcategory),
      species: asString(params.species) as MarketProductRecord['species'][number] | undefined,
      brand: asString(params.brand),
      minPriceCop: typeof params.minPriceCop === 'number' ? params.minPriceCop : undefined,
      maxPriceCop: typeof params.maxPriceCop === 'number' ? params.maxPriceCop : undefined,
      featured: Boolean(params.featured),
    });

    const brands = listCatalogBrands(rawProducts);
    return {
      products: filtered.map(toPublicProductDto),
      providers: providersForFilter.map(toPublicProvider),
      brands,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_PUBLIC_PRODUCTS_COLLECTION);
  }
}

export async function clientFetchMarketProductDetail(productId: string): Promise<{
  product: MarketProductPublic;
  provider: MarketProviderPublic | null;
  related: MarketProductPublic[];
}> {
  if (!isMarketId(productId)) throw new Error('Producto no encontrado.');
  try {
    const snap = await getDoc(doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId));
    if (!snap.exists()) throw new Error('Producto no encontrado.');
    const product = mapPublicProduct(snap.id, snap.data() as Record<string, unknown>);
    if (product.publicationStatus !== 'publicado') throw new Error('Producto no encontrado.');
    const catalog = await clientFetchMarketProducts({});
    const provider = catalog.providers.find((p) => p.id === product.providerId) || null;
    const fakeProducts: MarketProductRecord[] = catalog.products.map((p) => ({
      ...p,
      reviewedByUid: '',
      reviewNotes: '',
    }));
    const fakeProviders: MarketProviderRecord[] = catalog.providers.map((p) => ({
      ...p,
      ownerUid: p.id,
      nit: '',
      contactName: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
      reviewedByUid: '',
      reviewNotes: '',
    }));
    const related = getRelatedProducts(product, fakeProducts, 4).map(toPublicProductDto);
    return { product: toPublicProductDto(product), provider, related };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, MARKET_PUBLIC_PRODUCTS_COLLECTION);
  }
}

export async function clientFetchMarketSuggestions(q: string): Promise<MarketSuggestion[]> {
  if (!q.trim()) return [];
  try {
    const [catalog, categories] = await Promise.all([
      clientFetchMarketProducts({}),
      clientFetchMarketCategories(),
    ]);
    const fakeProducts: MarketProductRecord[] = catalog.products.map((p) => ({
      ...p,
      reviewedByUid: '',
      reviewNotes: '',
    }));
    return buildMarketSuggestions({
      query: q,
      products: fakeProducts,
      categories,
      brands: catalog.brands,
      providers: catalog.providers.map((p) => ({ id: p.id, commercialName: p.commercialName })),
      limit: 8,
    });
  } catch {
    return [];
  }
}

// =============================================================================
// Provider / Store Management
// =============================================================================

export async function clientFetchMyMarketProvider(): Promise<MarketProviderRecord | null> {
  const user = requireUser();
  try {
    const snap = await getDoc(doc(db, MARKET_COLLECTIONS.providers, user.uid));
    if (!snap.exists()) return null;
    return mapProvider(snap.id, snap.data() as Record<string, unknown>);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, MARKET_COLLECTIONS.providers);
  }
}

export async function clientApplyAsMarketProvider(payload: Record<string, unknown>): Promise<MarketProviderRecord> {
  const user = requireUser();
  const validated = validateProviderApplication(payload);
  if ('error' in validated) throw new Error(validated.error);
  const ts = nowIso();
  const existingRef = doc(db, MARKET_COLLECTIONS.providers, user.uid);
  try {
    const existingSnap = await getDoc(existingRef);
    const existingData = existingSnap.exists() ? (existingSnap.data() as Record<string, unknown>) : null;
    const publicStoreId = asString(existingData?.publicStoreId) || makePublicStoreId();
    const record: MarketProviderRecord = {
      id: user.uid,
      publicStoreId,
      ownerUid: user.uid,
      ...validated,
      status: 'pendiente_revision',
      reviewedByUid: '',
      reviewNotes: '',
      createdAtIso: asString(existingData?.createdAtIso) || ts,
      updatedAtIso: ts,
    };
    await setDoc(existingRef, record);
    await appendClientAudit({
      actorUid: user.uid,
      actorRole: 'provider',
      action: 'provider_apply',
      targetType: 'provider',
      targetId: user.uid,
      details: record.commercialName,
    });
    return record;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, MARKET_COLLECTIONS.providers);
  }
}

export async function clientUpdateMyMarketProvider(payload: Record<string, unknown>): Promise<MarketProviderRecord> {
  const user = requireUser();
  const validated = validateProviderApplication(payload);
  if ('error' in validated) throw new Error(validated.error);
  const ref = doc(db, MARKET_COLLECTIONS.providers, user.uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return clientApplyAsMarketProvider(payload);
    const current = mapProvider(snap.id, snap.data() as Record<string, unknown>);
    const ts = nowIso();
    const updated: MarketProviderRecord = {
      ...current,
      ...validated,
      updatedAtIso: ts,
    };
    await updateDoc(ref, {
      commercialName: updated.commercialName,
      vendorType: updated.vendorType,
      description: updated.description,
      city: updated.city,
      neighborhood: updated.neighborhood,
      specialty: updated.specialty,
      categories: updated.categories,
      species: updated.species,
      nit: updated.nit,
      contactName: updated.contactName,
      contactEmail: updated.contactEmail,
      contactPhone: updated.contactPhone,
      address: updated.address,
      updatedAtIso: ts,
    });
    if (updated.status === 'aprobado') {
      await syncPublicStoreDoc(updated).catch(() => {});
    }
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.providers);
  }
}

async function requireApprovedClientProvider(): Promise<MarketProviderRecord> {
  const provider = await clientFetchMyMarketProvider();
  if (!provider) throw new Error('Primero completa el registro de tu tienda.');
  if (provider.status !== 'aprobado') {
    throw new Error('Tu tienda aún no está aprobada para publicar productos o servicios.');
  }
  return provider;
}

export async function clientFetchProviderProducts(): Promise<MarketProductRecord[]> {
  const user = requireUser();
  try {
    const q = query(
      collection(db, MARKET_COLLECTIONS.products),
      where('providerId', '==', user.uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapProduct(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.products);
  }
}

export async function clientCreateProviderProduct(payload: Record<string, unknown>): Promise<MarketProductRecord> {
  const provider = await requireApprovedClientProvider();
  const validated = validateProductInput(payload, [provider.ownerUid]);
  if ('error' in validated) throw new Error(validated.error);
  const { publicationIntent, photoUrls: _ignoredPhotos, featured: _ignoredFeatured, ...productFields } = validated;
  const ts = nowIso();
  const id = makeId('prd');
  const publicationStatus = publicationIntent === 'publicar' ? 'publicado' : 'borrador';
  const product: MarketProductRecord = {
    id,
    providerId: provider.ownerUid,
    ...productFields,
    photoUrls: [],
    publicationStatus,
    featured: false,
    reviewedByUid: '',
    reviewNotes: '',
    createdAtIso: ts,
    updatedAtIso: ts,
  };
  const inventory: MarketInventoryRecord = {
    id,
    providerId: provider.ownerUid,
    productId: id,
    stock: product.stock,
    reservedStock: 0,
    updatedAtIso: ts,
  };
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, MARKET_COLLECTIONS.products, id), product);
    batch.set(doc(db, MARKET_COLLECTIONS.inventory, id), inventory);
    if (provider.publicStoreId) {
      batch.set(
        doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, id),
        buildPublicProductPayload(product, provider.publicStoreId, 0)
      );
    }
    await batch.commit();
    return product;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, MARKET_COLLECTIONS.products);
  }
}

export async function clientUpdateProviderProduct(
  productId: string,
  payload: Record<string, unknown>
): Promise<MarketProductRecord> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const validated = validateProductInput(payload, [provider.ownerUid]);
  if ('error' in validated) throw new Error(validated.error);
  const { publicationIntent: _intent, photoUrls: _photos, featured: _feat, ...productFields } = validated;
  const prodRef = doc(db, MARKET_COLLECTIONS.products, productId);
  const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
  try {
    const updated = await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) throw new Error('Producto no encontrado.');
      const current = mapProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>);
      if (current.providerId !== provider.ownerUid) throw new Error('No tienes permiso para editar este producto.');
      const invSnap = await tx.get(invRef);
      const reserved = invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
      if (productFields.stock < reserved) {
        throw new Error('El stock no puede ser menor que las unidades reservadas en pedidos pendientes.');
      }
      const ts = nowIso();
      const next: MarketProductRecord = {
        ...current,
        ...productFields,
        updatedAtIso: ts,
      };
      tx.update(prodRef, {
        name: next.name,
        description: next.description,
        categoryId: next.categoryId,
        subcategory: next.subcategory,
        brand: next.brand,
        priceCop: next.priceCop,
        stock: next.stock,
        species: next.species,
        updatedAtIso: ts,
      });
      tx.set(
        invRef,
        {
          id: productId,
          providerId: provider.ownerUid,
          productId,
          stock: next.stock,
          reservedStock: reserved,
          updatedAtIso: ts,
        },
        { merge: true }
      );
      if (provider.publicStoreId) {
        tx.set(
          doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
          buildPublicProductPayload(next, provider.publicStoreId, reserved)
        );
      }
      return next;
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && /stock|permiso|encontrado/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.products);
  }
}

export async function clientUpdateProviderStock(productId: string, stock: number): Promise<MarketProductRecord> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const checkedStock = validateStock(stock);
  if (checkedStock === null) throw new Error('El stock debe ser un entero entre 0 y 1.000.000.');
  const prodRef = doc(db, MARKET_COLLECTIONS.products, productId);
  const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
  try {
    const updated = await runTransaction(db, async (tx) => {
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) throw new Error('Producto no encontrado.');
      const current = mapProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>);
      if (current.providerId !== provider.ownerUid) {
        throw new Error('No tienes permiso para actualizar el stock de este producto.');
      }
      const invSnap = await tx.get(invRef);
      const reserved = invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
      if (checkedStock < reserved) {
        throw new Error('El stock no puede ser menor que las unidades reservadas en pedidos pendientes.');
      }
      const ts = nowIso();
      tx.update(prodRef, { stock: checkedStock, updatedAtIso: ts });
      tx.set(
        invRef,
        {
          id: productId,
          providerId: provider.ownerUid,
          productId,
          stock: checkedStock,
          reservedStock: reserved,
          updatedAtIso: ts,
        },
        { merge: true }
      );
      const nextProduct = { ...current, stock: checkedStock, updatedAtIso: ts };
      if (provider.publicStoreId) {
        tx.set(
          doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
          buildPublicProductPayload(nextProduct, provider.publicStoreId, reserved)
        );
      }
      return nextProduct;
    });
    return updated;
  } catch (err) {
    if (err instanceof Error && /stock|permiso|encontrado/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.inventory);
  }
}

export async function clientUploadProviderProductPhoto(productId: string, file: File): Promise<MarketProductRecord> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const dataUrl = await compressPhotoFile(file);
  const ref = doc(db, MARKET_COLLECTIONS.products, productId);
  try {
    const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
    const [snap, invSnap] = await Promise.all([getDoc(ref), getDoc(invRef).catch(() => null)]);
    if (!snap.exists()) throw new Error('Producto no encontrado.');
    const current = mapProduct(snap.id, snap.data() as Record<string, unknown>);
    if (current.providerId !== provider.ownerUid) throw new Error('No tienes permiso para editar este producto.');
    const reserved = invSnap && invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
    const nextPhotos = [...current.photoUrls, dataUrl].slice(-3);
    const ts = nowIso();
    const nextProduct = { ...current, photoUrls: nextPhotos, updatedAtIso: ts };
    const batch = writeBatch(db);
    batch.update(ref, { photoUrls: nextPhotos, updatedAtIso: ts });
    if (provider.publicStoreId) {
      batch.set(
        doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
        buildPublicProductPayload(nextProduct, provider.publicStoreId, reserved)
      );
    }
    await batch.commit();
    return nextProduct;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.products);
  }
}

export async function clientSetProviderProductPublication(
  productId: string,
  action: 'borrador' | 'publicar' | 'pausar'
): Promise<MarketProductRecord> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const ref = doc(db, MARKET_COLLECTIONS.products, productId);
  const statusMap = {
    borrador: 'borrador',
    publicar: 'publicado',
    pausar: 'pausado',
  } as const;
  const nextStatus = statusMap[action];
  try {
    const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
    const [snap, invSnap] = await Promise.all([getDoc(ref), getDoc(invRef).catch(() => null)]);
    if (!snap.exists()) throw new Error('Producto no encontrado.');
    const current = mapProduct(snap.id, snap.data() as Record<string, unknown>);
    if (current.providerId !== provider.ownerUid) throw new Error('No tienes permiso para cambiar este producto.');
    const reserved = invSnap && invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
    const ts = nowIso();
    const nextProduct = { ...current, publicationStatus: nextStatus, updatedAtIso: ts };
    const batch = writeBatch(db);
    batch.update(ref, { publicationStatus: nextStatus, updatedAtIso: ts });
    if (provider.publicStoreId) {
      batch.set(
        doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
        buildPublicProductPayload(nextProduct, provider.publicStoreId, reserved)
      );
    }
    await batch.commit();
    return nextProduct;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.products);
  }
}

export async function clientFetchProviderServices(): Promise<MarketServiceRecord[]> {
  const user = requireUser();
  try {
    const q = query(
      collection(db, MARKET_COLLECTIONS.services),
      where('providerId', '==', user.uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapService(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.services);
  }
}

export async function clientCreateProviderService(payload: Record<string, unknown>): Promise<MarketServiceRecord> {
  const provider = await requireApprovedClientProvider();
  const validated = validateServiceInput(payload);
  if ('error' in validated) throw new Error(validated.error);
  const { publicationIntent, ...serviceFields } = validated;
  const ts = nowIso();
  const id = makeId('svc');
  const service: MarketServiceRecord = {
    id,
    providerId: provider.ownerUid,
    ...serviceFields,
    publicationStatus: publicationIntent === 'publicar' ? 'publicado' : 'borrador',
    reviewedByUid: '',
    reviewNotes: '',
    createdAtIso: ts,
    updatedAtIso: ts,
  };
  try {
    await setDoc(doc(db, MARKET_COLLECTIONS.services, id), service);
    return service;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, MARKET_COLLECTIONS.services);
  }
}

export async function clientUpdateProviderService(
  serviceId: string,
  payload: Record<string, unknown>
): Promise<MarketServiceRecord> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(serviceId)) throw new Error('Servicio no válido.');
  const validated = validateServiceInput(payload);
  if ('error' in validated) throw new Error(validated.error);
  const { publicationIntent: _intent, ...serviceFields } = validated;
  const ref = doc(db, MARKET_COLLECTIONS.services, serviceId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Servicio no encontrado.');
    const current = mapService(snap.id, snap.data() as Record<string, unknown>);
    if (current.providerId !== provider.ownerUid) throw new Error('No tienes permiso para editar este servicio.');
    const ts = nowIso();
    const next: MarketServiceRecord = { ...current, ...serviceFields, updatedAtIso: ts };
    await updateDoc(ref, {
      name: next.name,
      description: next.description,
      categoryId: next.categoryId,
      priceCop: next.priceCop,
      durationLabel: next.durationLabel,
      species: next.species,
      updatedAtIso: ts,
    });
    return next;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.services);
  }
}

export async function clientSetProviderServicePublication(
  serviceId: string,
  action: 'borrador' | 'publicar' | 'pausar'
): Promise<MarketServiceRecord> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(serviceId)) throw new Error('Servicio no válido.');
  const ref = doc(db, MARKET_COLLECTIONS.services, serviceId);
  const statusMap = {
    borrador: 'borrador',
    publicar: 'publicado',
    pausar: 'pausado',
  } as const;
  const nextStatus = statusMap[action];
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Servicio no encontrado.');
    const current = mapService(snap.id, snap.data() as Record<string, unknown>);
    if (current.providerId !== provider.ownerUid) throw new Error('No tienes permiso para cambiar este servicio.');
    const ts = nowIso();
    await updateDoc(ref, { publicationStatus: nextStatus, updatedAtIso: ts });
    return { ...current, publicationStatus: nextStatus, updatedAtIso: ts };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.services);
  }
}

// =============================================================================
// Cart, Checkout & Orders (Owner + Store)
// =============================================================================

async function buildQuoteForCart(cart: MarketCartRecord): Promise<{ quote: MarketCartQuote | null; quoteError: string }> {
  if (cart.items.length === 0) {
    return {
      quote: {
        buyerUid: cart.buyerUid,
        couponCode: cart.couponCode,
        couponApplied: false,
        couponMessage: '',
        providers: [],
        merchandiseSubtotalCop: 0,
        discountCop: 0,
        shippingCop: 0,
        totalCop: 0,
        currency: 'COP',
      },
      quoteError: '',
    };
  }
  const productsById = new Map<string, MarketProductRecord>();
  const providersById = new Map<string, MarketProviderRecord>();
  const shippingByProvider = new Map<string, MarketShippingConfigRecord>();

  const uniqueProductIds = [...new Set(cart.items.map((i) => i.productId))];
  const prodSnaps = await Promise.all(
    uniqueProductIds.map((pid) => getDoc(doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, pid)))
  );
  const providerIds = new Set<string>();
  for (const snap of prodSnaps) {
    if (!snap.exists()) continue;
    const p = mapPublicProduct(snap.id, snap.data() as Record<string, unknown>);
    productsById.set(p.id, p);
    providerIds.add(p.providerId);
  }

  const storesSnap = await getDocs(
    query(collection(db, MARKET_PUBLIC_STORES_COLLECTION), where('status', '==', 'aprobado'), limit(100))
  ).catch(() => null);
  const publicStoresByName = new Map<string, MarketProviderPublic>();
  if (storesSnap) {
    for (const d of storesSnap.docs) {
      const pub = mapPublicStore(d.id, d.data() as Record<string, unknown>);
      publicStoresByName.set(pub.id, pub);
    }
  }

  await Promise.all(
    [...providerIds].map(async (pid) => {
      const shipSnap = await getDoc(doc(db, MARKET_COLLECTIONS.shippingConfigs, pid)).catch(() => null);
      if (shipSnap && shipSnap.exists()) {
        shippingByProvider.set(pid, shipSnap.data() as MarketShippingConfigRecord);
      }
      const pub = publicStoresByName.get(pid);
      providersById.set(pid, {
        id: pid,
        publicStoreId: pub?.id || pid,
        ownerUid: pid,
        commercialName: pub?.commercialName || 'Tienda aliada Zoovio',
        vendorType: pub?.vendorType || 'comercio_aliado',
        description: pub?.description || '',
        city: pub?.city || '',
        neighborhood: pub?.neighborhood || '',
        specialty: pub?.specialty || '',
        categories: pub?.categories || [],
        species: pub?.species || ['perro', 'gato'],
        status: 'aprobado',
        nit: '',
        contactName: '',
        contactEmail: '',
        contactPhone: '',
        address: '',
        reviewedByUid: '',
        reviewNotes: '',
        createdAtIso: pub?.createdAtIso || '',
        updatedAtIso: pub?.updatedAtIso || '',
      });
    })
  );

  const promotions: MarketPromotionRecord[] = [];
  if (cart.couponCode) {
    const promoSnap = await getDocs(
      query(collection(db, MARKET_COLLECTIONS.promotions), where('active', '==', true), limit(50))
    ).catch(() => null);
    if (promoSnap) {
      for (const d of promoSnap.docs) promotions.push(mapPromotion(d.id, d.data() as Record<string, unknown>));
    }
  }

  const result = quoteCart({
    buyerUid: cart.buyerUid,
    items: cart.items,
    couponCode: cart.couponCode,
    productsById,
    providersById,
    promotions,
    shippingByProvider,
    nowIso: nowIso(),
  });
  if ('error' in result) return { quote: null, quoteError: result.error };
  return { quote: result, quoteError: '' };
}

async function getOrCreateClientCart(uid: string): Promise<MarketCartRecord> {
  const ref = doc(db, MARKET_COLLECTIONS.carts, uid);
  const snap = await getDoc(ref);
  if (snap.exists()) {
    const data = snap.data() as Record<string, unknown>;
    return {
      id: uid,
      buyerUid: uid,
      items: (Array.isArray(data.items) ? data.items : []) as MarketCartRecord['items'],
      couponCode: asString(data.couponCode),
      updatedAtIso: asString(data.updatedAtIso),
    };
  }
  const empty: MarketCartRecord = {
    id: uid,
    buyerUid: uid,
    items: [],
    couponCode: '',
    updatedAtIso: nowIso(),
  };
  await setDoc(ref, empty);
  return empty;
}

export async function clientFetchMarketCart(): Promise<{
  cart: MarketCartRecord;
  quote: MarketCartQuote | null;
  quoteError: string;
}> {
  const user = requireUser();
  try {
    const cart = await getOrCreateClientCart(user.uid);
    const { quote, quoteError } = await buildQuoteForCart(cart);
    return { cart, quote, quoteError };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, MARKET_COLLECTIONS.carts);
  }
}

export async function clientAddMarketCartItem(
  productId: string,
  quantity = 1
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote | null }> {
  const user = requireUser();
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const qty = Math.max(1, Math.min(99, Math.round(quantity)));
  try {
    const [prodSnap, cart] = await Promise.all([
      getDoc(doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId)),
      getOrCreateClientCart(user.uid),
    ]);
    if (!prodSnap.exists()) throw new Error('El producto no existe.');
    const product = mapPublicProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>);
    if (product.publicationStatus !== 'publicado') throw new Error('Este producto no está publicado.');
    const avail = availableStock(product.stock, 0);
    const existing = cart.items.find((i) => i.productId === productId);
    const nextQty = (existing?.quantity || 0) + qty;
    if (nextQty > avail) {
      throw new Error(`Stock disponible insuficiente (${avail} und).`);
    }
    const items = existing
      ? cart.items.map((i) => (i.productId === productId ? { ...i, quantity: nextQty } : i))
      : [...cart.items, { productId, providerId: product.providerId, quantity: qty }];
    const updated: MarketCartRecord = { ...cart, items, updatedAtIso: nowIso() };
    await setDoc(doc(db, MARKET_COLLECTIONS.carts, user.uid), updated);
    const { quote } = await buildQuoteForCart(updated);
    return { cart: updated, quote };
  } catch (err) {
    if (err instanceof Error && /stock|producto|publicado/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.WRITE, MARKET_COLLECTIONS.carts);
  }
}

export async function clientUpdateMarketCartItem(
  productId: string,
  quantity: number
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote | null }> {
  const user = requireUser();
  try {
    const cart = await getOrCreateClientCart(user.uid);
    const qty = Math.round(quantity);
    const items =
      qty <= 0
        ? cart.items.filter((i) => i.productId !== productId)
        : cart.items.map((i) => (i.productId === productId ? { ...i, quantity: Math.min(99, qty) } : i));
    const updated: MarketCartRecord = { ...cart, items, updatedAtIso: nowIso() };
    await setDoc(doc(db, MARKET_COLLECTIONS.carts, user.uid), updated);
    const { quote } = await buildQuoteForCart(updated);
    return { cart: updated, quote };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.carts);
  }
}

export async function clientApplyMarketCoupon(couponCode: string): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote }> {
  const user = requireUser();
  try {
    const cart = await getOrCreateClientCart(user.uid);
    const updated: MarketCartRecord = {
      ...cart,
      couponCode: sanitizeMarketText(couponCode, 40).toUpperCase(),
      updatedAtIso: nowIso(),
    };
    await setDoc(doc(db, MARKET_COLLECTIONS.carts, user.uid), updated);
    const { quote, quoteError } = await buildQuoteForCart(updated);
    if (!quote) throw new Error(quoteError || 'No se pudo cotizar el cupón.');
    return { cart: updated, quote };
  } catch (err) {
    if (err instanceof Error && /cupón|cotizar/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.carts);
  }
}

export async function clientCheckoutMarketCart(
  payload: Record<string, unknown>
): Promise<ClientOrderBundle & { quote: MarketCartQuote; replayed: boolean }> {
  const user = requireUser();
  const shippingAddress = sanitizeMarketText(payload.shippingAddress, 200);
  const shippingCity = sanitizeMarketText(payload.shippingCity, 80);
  const shippingPhone = sanitizeMarketText(payload.shippingPhone, 30);
  const idempotencyKey = sanitizeMarketText(payload.idempotencyKey, 80) || makeId('chk');
  if (!shippingAddress || !shippingCity || !shippingPhone) {
    throw new Error('Completa dirección, ciudad y teléfono de entrega.');
  }

  try {
    const cart = await getOrCreateClientCart(user.uid);
    if (cart.items.length === 0) throw new Error('Tu carrito está vacío.');
    const { quote, quoteError } = await buildQuoteForCart(cart);
    if (!quote || quote.providers.length === 0) {
      throw new Error(quoteError || 'No se pudo cotizar el pedido.');
    }

    const result = await runTransaction(db, async (tx) => {
      // Validate against public available stock projection; private market_inventory
      // reservations are strictly restricted to owning approved providers and admins.
      const pubSnaps = await Promise.all(
        cart.items.map((item) => tx.get(doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, item.productId)))
      );
      for (let i = 0; i < cart.items.length; i += 1) {
        const item = cart.items[i];
        const snap = pubSnaps[i];
        if (!snap.exists()) {
          throw new Error('Uno de los productos del carrito ya no está disponible.');
        }
        const data = snap.data() as Record<string, unknown>;
        if (asString(data.publicationStatus) !== 'publicado') {
          throw new Error('Uno de los productos del carrito no está publicado.');
        }
        const avail = availableStock(asNumber(data.availableStock), 0);
        if (item.quantity > avail) {
          throw new Error(`No hay stock suficiente para completar la compra (${avail} und disponibles).`);
        }
      }

      const ts = nowIso();
      const parentOrderId = makeId('ord');
      const expiresAtIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const suborders: MarketOrderRecord[] = [];
      const shipments: MarketShipmentRecord[] = [];

      for (const provQuote of quote.providers) {
        const subId = makeId('sub');
        const settlement = settlementForSuborder({
          providerId: provQuote.providerId,
          suborderId: subId,
          merchandiseSubtotalCop: provQuote.subtotalCop,
          discountCop: provQuote.discountCop,
          shippingCop: provQuote.shippingCop,
          commissionBps: MARKET_PLATFORM_COMMISSION_BPS,
        });
        const suborder: MarketOrderRecord = {
          id: subId,
          kind: 'suborder',
          buyerUid: user.uid,
          providerId: provQuote.providerId,
          parentOrderId,
          idempotencyKey: '',
          status: 'pendiente_pago',
          items: provQuote.items,
          suborderIds: [],
          couponCode: quote.couponApplied ? quote.couponCode : '',
          merchandiseSubtotalCop: provQuote.subtotalCop,
          discountCop: provQuote.discountCop,
          shippingCop: provQuote.shippingCop,
          totalCop: provQuote.totalCop,
          commissionBps: MARKET_PLATFORM_COMMISSION_BPS,
          commissionCop: settlement.commissionCop,
          providerPayoutCop: settlement.providerPayoutCop,
          paymentId: '',
          paymentStatus: 'pendiente_configuracion',
          shippingAddress,
          shippingCity,
          shippingPhone,
          expiresAtIso,
          createdAtIso: ts,
          updatedAtIso: ts,
        };
        const shipId = makeId('shp');
        const shipment: MarketShipmentRecord = {
          id: shipId,
          orderId: parentOrderId,
          suborderId: subId,
          buyerUid: user.uid,
          providerId: provQuote.providerId,
          status: 'pendiente',
          carrier: '',
          trackingCode: '',
          shippingAddress,
          shippingCity,
          createdAtIso: ts,
          updatedAtIso: ts,
        };
        suborders.push(suborder);
        shipments.push(shipment);
        tx.set(doc(db, MARKET_COLLECTIONS.orders, subId), suborder);
        tx.set(doc(db, MARKET_COLLECTIONS.shipments, shipId), shipment);
      }

      const parentOrder: MarketOrderRecord = {
        id: parentOrderId,
        kind: 'parent',
        buyerUid: user.uid,
        providerId: '',
        parentOrderId: '',
        idempotencyKey,
        status: 'pendiente_pago',
        items: quote.providers.flatMap((p) => p.items),
        suborderIds: suborders.map((s) => s.id),
        couponCode: quote.couponApplied ? quote.couponCode : '',
        merchandiseSubtotalCop: quote.merchandiseSubtotalCop,
        discountCop: quote.discountCop,
        shippingCop: quote.shippingCop,
        totalCop: quote.totalCop,
        commissionBps: MARKET_PLATFORM_COMMISSION_BPS,
        commissionCop: suborders.reduce((sum, s) => sum + s.commissionCop, 0),
        providerPayoutCop: suborders.reduce((sum, s) => sum + s.providerPayoutCop, 0),
        paymentId: '',
        paymentStatus: 'pendiente_configuracion',
        shippingAddress,
        shippingCity,
        shippingPhone,
        expiresAtIso,
        createdAtIso: ts,
        updatedAtIso: ts,
      };

      tx.set(doc(db, MARKET_COLLECTIONS.orders, parentOrderId), parentOrder);
      tx.set(doc(db, MARKET_COLLECTIONS.carts, user.uid), {
        id: user.uid,
        buyerUid: user.uid,
        items: [],
        couponCode: '',
        updatedAtIso: ts,
      });

      return { order: parentOrder, suborders, shipments, quote, replayed: false };
    });

    return result;
  } catch (err) {
    if (err instanceof Error && /stock|carrito|entrega|cotizar/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.WRITE, MARKET_COLLECTIONS.orders);
  }
}

export async function clientInitMarketPayment(orderId: string, amountCop: number): Promise<{
  payment: MarketPaymentRecord;
  checkout: { status: string; mode: string; message: string; checkoutUrl: string; requiredEnv: string[] };
}> {
  const user = requireUser();
  const ts = nowIso();
  const payment: MarketPaymentRecord = {
    id: makeId('pay'),
    orderId,
    buyerUid: user.uid,
    provider: 'wompi',
    status: 'pendiente_configuracion',
    amountCop,
    amountInCents: Math.max(0, Math.round(amountCop * 100)),
    currency: 'COP',
    reference: `ZV-${orderId}`,
    transactionId: '',
    eventId: '',
    checkoutUrl: '',
    integritySignature: '',
    refundStatus: '',
    refundAmountCop: 0,
    settlementStatus: 'pendiente',
    rawStatus: 'PENDING_GATEWAY',
    createdAtIso: ts,
    updatedAtIso: ts,
  };
  return {
    payment,
    checkout: {
      status: 'pendiente_configuracion',
      mode: 'direct',
      message: 'Pedido registrado con éxito. Coordina el pago directamente con la tienda mientras se habilita la pasarela en línea.',
      checkoutUrl: '',
      requiredEnv: [],
    },
  };
}

export async function clientFetchBuyerMarketOrders(): Promise<ClientOrderBundle[]> {
  const user = requireUser();
  try {
    const [parentSnap, shipSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, MARKET_COLLECTIONS.orders),
          where('buyerUid', '==', user.uid),
          where('kind', '==', 'parent'),
          limit(100)
        )
      ),
      getDocs(
        query(collection(db, MARKET_COLLECTIONS.shipments), where('buyerUid', '==', user.uid), limit(200))
      ).catch(() => null),
    ]);

    const parents = parentSnap.docs
      .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));

    const allShipments = shipSnap
      ? shipSnap.docs.map((d) => mapShipment(d.id, d.data() as Record<string, unknown>))
      : [];

    const bundles = await Promise.all(
      parents.map(async (order) => {
        const subSnaps = await Promise.all(
          order.suborderIds.map((sid) => getDoc(doc(db, MARKET_COLLECTIONS.orders, sid)).catch(() => null))
        );
        const suborders = subSnaps
          .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
          .map((s) => mapOrder(s.id, s.data() as Record<string, unknown>));
        const shipments = allShipments.filter((sh) => sh.orderId === order.id);
        return { order, suborders, shipments };
      })
    );
    return bundles;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.orders);
  }
}

export async function clientCancelBuyerMarketOrder(orderId: string): Promise<void> {
  const user = requireUser();
  if (!isMarketId(orderId)) throw new Error('Pedido no válido.');
  try {
    await runTransaction(db, async (tx) => {
      const parentRef = doc(db, MARKET_COLLECTIONS.orders, orderId);
      const parentSnap = await tx.get(parentRef);
      if (!parentSnap.exists()) throw new Error('Pedido no encontrado.');
      const order = mapOrder(parentSnap.id, parentSnap.data() as Record<string, unknown>);
      if (order.buyerUid !== user.uid) throw new Error('No tienes permiso para cancelar este pedido.');
      if (order.status !== 'pendiente_pago') throw new Error('Solo puedes cancelar pedidos pendientes de pago.');
      const ts = nowIso();
      tx.update(parentRef, { status: 'cancelado', updatedAtIso: ts });
      for (const sid of order.suborderIds) {
        tx.update(doc(db, MARKET_COLLECTIONS.orders, sid), { status: 'cancelado', updatedAtIso: ts });
      }
    });
  } catch (err) {
    if (err instanceof Error && /permiso|cancelar|encontrado/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.orders);
  }
}

export async function clientFetchProviderMarketOrders(): Promise<{
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
  stats: { ordersCount: number; paidCount: number; merchandiseCop: number; commissionCop: number; payoutCop: number; pendingCount: number };
}> {
  const user = requireUser();
  try {
    const [subSnap, shipSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, MARKET_COLLECTIONS.orders),
          where('providerId', '==', user.uid),
          where('kind', '==', 'suborder'),
          limit(200)
        )
      ),
      getDocs(
        query(collection(db, MARKET_COLLECTIONS.shipments), where('providerId', '==', user.uid), limit(200))
      ).catch(() => null),
    ]);
    const suborders = subSnap.docs
      .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
    const shipments = shipSnap
      ? shipSnap.docs.map((d) => mapShipment(d.id, d.data() as Record<string, unknown>))
      : [];
    return {
      suborders,
      shipments,
      stats: computeProviderSalesStats(suborders),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.orders);
  }
}

export async function clientUpdateProviderSuborder(
  suborderId: string,
  payload: { status: string; carrier?: string; trackingCode?: string }
): Promise<void> {
  const user = requireUser();
  if (!isMarketId(suborderId)) throw new Error('Subpedido no válido.');
  const allowed = new Set(['preparando', 'enviado', 'entregado']);
  if (!allowed.has(payload.status)) throw new Error('Estado de despacho no válido.');
  const subRef = doc(db, MARKET_COLLECTIONS.orders, suborderId);
  try {
    const snap = await getDoc(subRef);
    if (!snap.exists()) throw new Error('Subpedido no encontrado.');
    const current = mapOrder(snap.id, snap.data() as Record<string, unknown>);
    if (current.providerId !== user.uid) throw new Error('No tienes permiso para actualizar este pedido.');
    const ts = nowIso();
    const batch = writeBatch(db);
    batch.update(subRef, { status: payload.status, updatedAtIso: ts });

    const shipSnap = await getDocs(
      query(
        collection(db, MARKET_COLLECTIONS.shipments),
        where('providerId', '==', user.uid),
        where('suborderId', '==', suborderId),
        limit(5)
      )
    );
    for (const sdoc of shipSnap.docs) {
      batch.update(sdoc.ref, {
        status: payload.status,
        carrier: sanitizeMarketText(payload.carrier || asString((sdoc.data() as Record<string, unknown>).carrier), 60),
        trackingCode: sanitizeMarketText(payload.trackingCode || asString((sdoc.data() as Record<string, unknown>).trackingCode), 80),
        updatedAtIso: ts,
      });
    }
    await batch.commit();
  } catch (err) {
    if (err instanceof Error && /permiso|encontrado|válido/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.orders);
  }
}

// =============================================================================
// Shipping Config & Analytics
// =============================================================================

export async function clientFetchProviderShippingConfig(): Promise<Record<string, unknown>> {
  const user = requireUser();
  try {
    const snap = await getDoc(doc(db, MARKET_COLLECTIONS.shippingConfigs, user.uid));
    if (!snap.exists()) return DEFAULT_SHIPPING_CONFIG(user.uid, nowIso()) as unknown as Record<string, unknown>;
    return snap.data() as Record<string, unknown>;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, MARKET_COLLECTIONS.shippingConfigs);
  }
}

export async function clientSaveProviderShippingConfig(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const user = requireUser();
  const ts = nowIso();
  const carriers = asStringArray(payload.carriers) as MarketCarrierId[];
  const config: MarketShippingConfigRecord = {
    id: user.uid,
    providerId: user.uid,
    carriers: carriers.length ? carriers : ['servientrega'],
    defaultCarrier: (asString(payload.defaultCarrier, 'servientrega') as MarketCarrierId),
    shippingCop: Math.max(0, Math.round(Number(payload.shippingCop) || 0)),
    freeShippingMinCop: Math.max(0, Math.round(Number(payload.freeShippingMinCop) || 0)),
    localDeliveryEnabled: Boolean(payload.localDeliveryEnabled),
    localDeliveryCop: Math.max(0, Math.round(Number(payload.localDeliveryCop) || 0)),
    updatedAtIso: ts,
  };
  try {
    await setDoc(doc(db, MARKET_COLLECTIONS.shippingConfigs, user.uid), config);
    return { config };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, MARKET_COLLECTIONS.shippingConfigs);
  }
}

export async function clientFetchProviderAnalytics(): Promise<Record<string, unknown>> {
  const user = requireUser();
  try {
    const [ordersData, products] = await Promise.all([
      clientFetchProviderMarketOrders(),
      clientFetchProviderProducts(),
    ]);
    return computeProviderAnalyticsLocal(user.uid, ordersData.suborders, products) as unknown as Record<string, unknown>;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.orders);
  }
}

// =============================================================================
// Invoices (Centralized Digital Receipts — Store, Clinic & Owner)
// =============================================================================

async function listInvoicesWithQuery(
  field: 'buyerUid' | 'issuerUid',
  uid: string,
  month?: string
): Promise<ClientInvoiceListResult> {
  try {
    const snap = await getDocs(
      query(collection(db, MARKET_COLLECTIONS.invoices), where(field, '==', uid), limit(200))
    );
    const all = snap.docs
      .map((d) => mapInvoice(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.issuedAtIso || '').localeCompare(a.issuedAtIso || ''));
    const filtered = month ? filterInvoicesByBogotaMonth(all, month) : all;
    return {
      invoices: filtered.map(toInvoiceDto),
      summary: summarizeInvoices(filtered),
      legalNotice: INVOICE_LEGAL_NOTICE,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.invoices);
  }
}

export async function clientFetchMyInvoices(month?: string): Promise<ClientInvoiceListResult> {
  const user = requireUser();
  return listInvoicesWithQuery('buyerUid', user.uid, month);
}

export async function clientFetchProviderInvoices(month?: string): Promise<ClientInvoiceListResult> {
  const user = requireUser();
  return listInvoicesWithQuery('issuerUid', user.uid, month);
}

export async function clientFetchClinicInvoices(month?: string): Promise<ClientInvoiceListResult> {
  const user = requireUser();
  return listInvoicesWithQuery('issuerUid', user.uid, month);
}

export async function clientIssueStoreInvoice(suborderId: string, buyerName = ''): Promise<InvoiceDto> {
  const provider = await requireApprovedClientProvider();
  if (!isMarketId(suborderId)) throw new Error('Subpedido no válido.');
  try {
    const existingSnap = await getDocs(
      query(
        collection(db, MARKET_COLLECTIONS.invoices),
        where('issuerUid', '==', provider.ownerUid),
        where('sourceType', '==', 'market_suborder'),
        where('sourceId', '==', suborderId),
        limit(1)
      )
    );
    if (!existingSnap.empty) {
      return toInvoiceDto(mapInvoice(existingSnap.docs[0].id, existingSnap.docs[0].data() as Record<string, unknown>));
    }
    const subSnap = await getDoc(doc(db, MARKET_COLLECTIONS.orders, suborderId));
    if (!subSnap.exists()) throw new Error('Subpedido no encontrado.');
    const suborder = mapOrder(subSnap.id, subSnap.data() as Record<string, unknown>);
    const issuedSnap = await getDocs(
      query(collection(db, MARKET_COLLECTIONS.invoices), where('issuerUid', '==', provider.ownerUid), limit(200))
    );
    const id = makeId('inv');
    const built = buildStoreInvoice({
      id,
      sequence: issuedSnap.size + 1,
      provider,
      suborder,
      buyerName: sanitizeMarketText(buyerName, 120),
      nowIso: nowIso(),
    });
    if ('error' in built) throw new Error(built.error);
    await setDoc(doc(db, MARKET_COLLECTIONS.invoices, id), built);
    return toInvoiceDto(built);
  } catch (err) {
    if (err instanceof Error && /factura|subpedido|pagado/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.CREATE, MARKET_COLLECTIONS.invoices);
  }
}

export async function clientIssueClinicInvoice(
  appointmentId: string,
  concepts: { description: string; quantity: number; unitPriceCop: number }[]
): Promise<InvoiceDto> {
  const user = requireUser();
  if (!isMarketId(appointmentId)) throw new Error('Cita no válida.');
  try {
    const [regSnap, apptSnap, existingSnap, countSnap] = await Promise.all([
      getDoc(doc(db, 'vetRegistrations', user.uid)),
      getDoc(doc(db, 'appointments', appointmentId)),
      getDocs(
        query(
          collection(db, MARKET_COLLECTIONS.invoices),
          where('issuerUid', '==', user.uid),
          where('sourceType', '==', 'clinic_appointment'),
          where('sourceId', '==', appointmentId),
          limit(1)
        )
      ),
      getDocs(query(collection(db, MARKET_COLLECTIONS.invoices), where('issuerUid', '==', user.uid), limit(200))),
    ]);
    if (!regSnap.exists() || asString((regSnap.data() as Record<string, unknown>).approvalStatus) !== 'aprobado') {
      throw new Error('Tu clínica debe estar aprobada para emitir facturas.');
    }
    if (!existingSnap.empty) {
      return toInvoiceDto(mapInvoice(existingSnap.docs[0].id, existingSnap.docs[0].data() as Record<string, unknown>));
    }
    if (!apptSnap.exists()) throw new Error('Cita no encontrada.');
    const appt = apptSnap.data() as Record<string, unknown>;
    if (asString(appt.clinicOwnerId) !== user.uid) throw new Error('Esta cita no pertenece a tu clínica.');
    const reg = regSnap.data() as Record<string, unknown>;
    const id = makeId('inv');
    const built = buildClinicInvoice({
      id,
      sequence: countSnap.size + 1,
      clinicUid: user.uid,
      clinicName: asString(reg.clinicName) || asString(reg.commercialName) || asString(reg.fullName) || 'Clínica veterinaria',
      clinicTaxId: asString(reg.nit) || asString(reg.taxId),
      buyerUid: asString(appt.ownerId),
      buyerName: asString(appt.ownerName),
      appointmentId,
      petName: asString(appt.petName),
      concepts,
      nowIso: nowIso(),
    });
    if ('error' in built) throw new Error(built.error);
    await setDoc(doc(db, MARKET_COLLECTIONS.invoices, id), built);
    return toInvoiceDto(built);
  } catch (err) {
    if (err instanceof Error && /clínica|cita|concepto|factura/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.CREATE, MARKET_COLLECTIONS.invoices);
  }
}

export async function clientAnnulInvoice(invoiceId: string, reason: string): Promise<InvoiceDto> {
  const user = requireUser();
  if (!isMarketId(invoiceId)) throw new Error('Factura no válida.');
  try {
    const ref = doc(db, MARKET_COLLECTIONS.invoices, invoiceId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Factura no encontrada.');
    const current = mapInvoice(snap.id, snap.data() as Record<string, unknown>);
    if (current.issuerUid !== user.uid) throw new Error('Solo el emisor puede anular esta factura.');
    const next = annulInvoice(current, sanitizeMarketText(reason, 200), nowIso());
    if ('error' in next) throw new Error(next.error);
    await updateDoc(ref, {
      status: next.status,
      annulledAtIso: next.annulledAtIso,
      annulReason: next.annulReason,
      updatedAtIso: next.updatedAtIso,
    });
    return toInvoiceDto(next);
  } catch (err) {
    if (err instanceof Error && /factura|emisor|anular|motivo/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.invoices);
  }
}

export async function clientMarkInvoicePaid(invoiceId: string): Promise<InvoiceDto> {
  const user = requireUser();
  if (!isMarketId(invoiceId)) throw new Error('Factura no válida.');
  try {
    const ref = doc(db, MARKET_COLLECTIONS.invoices, invoiceId);
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Factura no encontrada.');
    const current = mapInvoice(snap.id, snap.data() as Record<string, unknown>);
    if (current.issuerUid !== user.uid) throw new Error('Solo el emisor puede marcar esta factura como pagada.');
    const next = markInvoicePaid(current, nowIso());
    if ('error' in next) throw new Error(next.error);
    await updateDoc(ref, {
      status: next.status,
      paidAtIso: next.paidAtIso,
      updatedAtIso: next.updatedAtIso,
    });
    return toInvoiceDto(next);
  } catch (err) {
    if (err instanceof Error && /factura|emisor|pagada|anulada/i.test(err.message)) throw err;
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.invoices);
  }
}

// =============================================================================
// Growth: Subscriptions, Reminders, Rewards, Notifications & Returns
// =============================================================================

export async function clientFetchMarketSubscriptions() {
  const user = requireUser();
  try {
    const [subSnap, remSnap] = await Promise.all([
      getDocs(query(collection(db, MARKET_COLLECTIONS.subscriptions), where('buyerUid', '==', user.uid), limit(50))).catch(() => null),
      getDocs(query(collection(db, MARKET_COLLECTIONS.replenishmentReminders), where('buyerUid', '==', user.uid), limit(50))).catch(() => null),
    ]);
    return {
      subscriptions: subSnap ? subSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [],
      reminders: remSnap ? remSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [],
      history: [] as Array<Record<string, unknown>>,
      autoCharge: false,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.subscriptions);
  }
}

export async function clientCreateMarketSubscription(payload: Record<string, unknown>) {
  const user = requireUser();
  const id = makeId('subsc');
  const ts = nowIso();
  const allowedFreq = [15, 30, 45, 60, 90];
  const rawFreq = Math.round(Number(payload.frequencyDays) || 30);
  const frequencyDays = allowedFreq.includes(rawFreq) ? rawFreq : 30;
  const docData = {
    id,
    buyerUid: user.uid,
    productId: sanitizeMarketText(payload.productId, 128),
    providerId: sanitizeMarketText(payload.providerId, 128),
    productName: sanitizeMarketText(payload.productName, 160),
    quantity: Math.max(1, Math.min(20, Math.round(Number(payload.quantity) || 1))),
    frequencyDays,
    status: 'activa',
    nextRunAtIso: new Date(Date.now() + frequencyDays * 86400_000).toISOString(),
    lastDraftOrderId: '',
    voluntary: true,
    autoCharge: false,
    createdAtIso: ts,
    updatedAtIso: ts,
  };
  await setDoc(doc(db, MARKET_COLLECTIONS.subscriptions, id), docData);
  return { subscription: docData };
}

export async function clientPatchMarketSubscription(subscriptionId: string, payload: Record<string, unknown>) {
  const user = requireUser();
  if (!isMarketId(subscriptionId)) throw new Error('Suscripción no válida.');
  const ref = doc(db, MARKET_COLLECTIONS.subscriptions, subscriptionId);
  const snap = await getDoc(ref);
  if (!snap.exists() || asString((snap.data() as Record<string, unknown>).buyerUid) !== user.uid) {
    throw new Error('Suscripción no encontrada.');
  }
  const ts = nowIso();
  const status = asString(payload.status, 'activa');
  await updateDoc(ref, { status, updatedAtIso: ts });
  return { ok: true };
}

export async function clientConfirmMarketReminder(reminderId: string) {
  const user = requireUser();
  if (!isMarketId(reminderId)) throw new Error('Recordatorio no válido.');
  const ref = doc(db, MARKET_COLLECTIONS.replenishmentReminders, reminderId);
  const snap = await getDoc(ref);
  if (!snap.exists() || asString((snap.data() as Record<string, unknown>).buyerUid) !== user.uid) {
    throw new Error('Recordatorio no encontrado.');
  }
  await updateDoc(ref, { status: 'confirmado', updatedAtIso: nowIso() });
  return { ok: true };
}

export async function clientSkipMarketReminder(reminderId: string) {
  const user = requireUser();
  if (!isMarketId(reminderId)) throw new Error('Recordatorio no válido.');
  const ref = doc(db, MARKET_COLLECTIONS.replenishmentReminders, reminderId);
  const snap = await getDoc(ref);
  if (!snap.exists() || asString((snap.data() as Record<string, unknown>).buyerUid) !== user.uid) {
    throw new Error('Recordatorio no encontrado.');
  }
  await updateDoc(ref, { status: 'omitido', updatedAtIso: nowIso() });
  return { ok: true };
}

export async function clientFetchMarketRewards() {
  const user = requireUser();
  const [accSnap, ledgerSnap] = await Promise.all([
    getDoc(doc(db, MARKET_COLLECTIONS.rewards, user.uid)).catch(() => null),
    getDocs(query(collection(db, MARKET_COLLECTIONS.rewardLedger), where('buyerUid', '==', user.uid), limit(50))).catch(() => null),
  ]);
  const accData = accSnap && accSnap.exists() ? (accSnap.data() as Record<string, unknown>) : {};
  return {
    account: {
      points: asNumber(accData.points),
      lifetimePoints: asNumber(accData.lifetimePoints),
      tier: asString(accData.tier, 'bronce'),
    },
    ledger: ledgerSnap ? ledgerSnap.docs.map((d) => ({ id: d.id, ...d.data() })) : [],
    catalog: REWARD_CATALOG,
  };
}

export async function clientRedeemMarketReward(rewardId: string) {
  const item = REWARD_CATALOG.find((r) => r.id === rewardId);
  if (!item) throw new Error('Beneficio no encontrado.');
  const user = requireUser();
  const accRef = doc(db, MARKET_COLLECTIONS.rewards, user.uid);
  const snap = await getDoc(accRef);
  const pts = snap.exists() ? asNumber((snap.data() as Record<string, unknown>).points) : 0;
  if (pts < item.pointsCost) throw new Error('Aún no tienes puntos suficientes para este beneficio.');
  throw new Error('El canje automático requiere confirmación administrativa.');
}

export async function clientFetchMarketNotifications() {
  const user = requireUser();
  const snap = await getDocs(
    query(collection(db, MARKET_COLLECTIONS.notifications), where('buyerUid', '==', user.uid), limit(50))
  ).catch(() => null);
  return snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
}

export async function clientRequestMarketReturn(orderId: string, reason: string): Promise<void> {
  const user = requireUser();
  if (!isMarketId(orderId)) throw new Error('Pedido no válido.');
  const cleanReason = sanitizeMarketText(reason, 400);
  if (!cleanReason) throw new Error('Describe el motivo de la devolución.');
  const orderSnap = await getDoc(doc(db, MARKET_COLLECTIONS.orders, orderId));
  if (!orderSnap.exists() || asString((orderSnap.data() as Record<string, unknown>).buyerUid) !== user.uid) {
    throw new Error('Pedido no encontrado.');
  }
  const order = mapOrder(orderSnap.id, orderSnap.data() as Record<string, unknown>);
  const providerId = order.providerId || order.items[0]?.providerId || '';
  const ts = nowIso();
  const id = makeId('ret');
  const record: MarketReturnRecord = {
    id,
    orderId,
    buyerUid: user.uid,
    providerId,
    reason: cleanReason,
    status: 'solicitada',
    reviewNotes: '',
    reviewedByUid: '',
    createdAtIso: ts,
    updatedAtIso: ts,
  };
  await setDoc(doc(db, MARKET_COLLECTIONS.returns, id), record);
}

// =============================================================================
// Admin Market Operations
// =============================================================================

export async function clientFetchAdminMarketProviders(): Promise<MarketProviderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.providers), limit(200)));
    return snap.docs.map((d) => mapProvider(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.providers);
  }
}

export function clientSubscribeAdminMarketProviders(
  onData: (providers: MarketProviderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const q = query(collection(db, MARKET_COLLECTIONS.providers), limit(200));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => mapProvider(d.id, d.data() as Record<string, unknown>));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function clientDecideAdminMarketProvider(
  providerId: string,
  status: string,
  reviewNotes: string
): Promise<void> {
  const user = requireUser();
  if (!isMarketId(providerId) || !isProviderStatus(status)) throw new Error('Datos de decisión inválidos.');
  const ref = doc(db, MARKET_COLLECTIONS.providers, providerId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Tienda no encontrada.');
    const current = mapProvider(snap.id, snap.data() as Record<string, unknown>);
    const publicStoreId = current.publicStoreId || makePublicStoreId();
    const ts = nowIso();
    const updated: MarketProviderRecord = {
      ...current,
      publicStoreId,
      status,
      reviewedByUid: user.uid,
      reviewNotes: sanitizeMarketText(reviewNotes, 400),
      updatedAtIso: ts,
    };
    await updateDoc(ref, {
      publicStoreId,
      status,
      reviewedByUid: user.uid,
      reviewNotes: updated.reviewNotes,
      updatedAtIso: ts,
    });
    await syncPublicStoreDoc(updated);
    await appendClientAudit({
      actorUid: user.uid,
      actorRole: 'admin',
      action: `provider_${status}`,
      targetType: 'provider',
      targetId: providerId,
      details: updated.reviewNotes || updated.commercialName,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.providers);
  }
}

export async function clientFetchAdminMarketProducts(): Promise<MarketProductRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.products), limit(300)));
    return snap.docs.map((d) => mapProduct(d.id, d.data() as Record<string, unknown>));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.products);
  }
}

export async function clientDecideAdminMarketProduct(
  productId: string,
  publicationStatus: string,
  featured: boolean,
  reviewNotes: string
): Promise<void> {
  const user = requireUser();
  if (!isMarketId(productId) || !isPublicationStatus(publicationStatus)) throw new Error('Decisión no válida.');
  try {
    const prodRef = doc(db, MARKET_COLLECTIONS.products, productId);
    const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
    const [prodSnap, invSnap] = await Promise.all([getDoc(prodRef), getDoc(invRef).catch(() => null)]);
    const ts = nowIso();
    const notes = sanitizeMarketText(reviewNotes, 400);
    const batch = writeBatch(db);
    batch.update(prodRef, {
      publicationStatus,
      featured: Boolean(featured),
      reviewedByUid: user.uid,
      reviewNotes: notes,
      updatedAtIso: ts,
    });
    if (prodSnap.exists()) {
      const current = mapProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>);
      const provSnap = await getDoc(doc(db, MARKET_COLLECTIONS.providers, current.providerId)).catch(() => null);
      const publicStoreId = provSnap && provSnap.exists() ? asString((provSnap.data() as Record<string, unknown>).publicStoreId) : '';
      if (publicStoreId) {
        const reserved = invSnap && invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
        batch.set(
          doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
          buildPublicProductPayload(
            { ...current, publicationStatus, featured: Boolean(featured), reviewedByUid: user.uid, reviewNotes: notes, updatedAtIso: ts },
            publicStoreId,
            reserved
          )
        );
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, MARKET_COLLECTIONS.products);
  }
}

export async function clientModerateAdminMarketProduct(
  productId: string,
  payload: Record<string, unknown>
): Promise<void> {
  const user = requireUser();
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const ts = nowIso();
  const patch: Record<string, unknown> = { reviewedByUid: user.uid, updatedAtIso: ts };
  if (typeof payload.publicationStatus === 'string' && isPublicationStatus(payload.publicationStatus)) {
    patch.publicationStatus = payload.publicationStatus;
  }
  if (typeof payload.featured === 'boolean') patch.featured = payload.featured;
  if (typeof payload.reviewNotes === 'string') patch.reviewNotes = sanitizeMarketText(payload.reviewNotes, 400);
  if (typeof payload.categoryId === 'string') patch.categoryId = sanitizeMarketText(payload.categoryId, 80);
  const prodRef = doc(db, MARKET_COLLECTIONS.products, productId);
  const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
  const [prodSnap, invSnap] = await Promise.all([getDoc(prodRef), getDoc(invRef).catch(() => null)]);
  const batch = writeBatch(db);
  batch.update(prodRef, patch);
  if (prodSnap.exists()) {
    const current = mapProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>);
    const provSnap = await getDoc(doc(db, MARKET_COLLECTIONS.providers, current.providerId)).catch(() => null);
    const publicStoreId = provSnap && provSnap.exists() ? asString((provSnap.data() as Record<string, unknown>).publicStoreId) : '';
    if (publicStoreId) {
      const reserved = invSnap && invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
      const merged: MarketProductRecord = {
        ...current,
        publicationStatus: (patch.publicationStatus as MarketProductRecord['publicationStatus']) || current.publicationStatus,
        featured: typeof patch.featured === 'boolean' ? patch.featured : current.featured,
        categoryId: typeof patch.categoryId === 'string' ? patch.categoryId : current.categoryId,
        updatedAtIso: ts,
      };
      batch.set(
        doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
        buildPublicProductPayload(merged, publicStoreId, reserved)
      );
    }
  }
  await batch.commit();
}

export async function clientFetchAdminMarketCategories(): Promise<MarketCategoryRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.categories), limit(100)));
    if (snap.empty) return defaultCategoriesRecords();
    return snap.docs
      .map((d) => mapCategory(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => a.sortOrder - b.sortOrder);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.categories);
  }
}

export async function clientSaveAdminMarketCategory(payload: Record<string, unknown>): Promise<void> {
  const validated = validateCategoryInput(payload);
  if ('error' in validated) throw new Error(validated.error);
  const ts = nowIso();
  const id = isMarketId(asString(payload.id)) ? asString(payload.id) : validated.slug || makeId('cat');
  await setDoc(
    doc(db, MARKET_COLLECTIONS.categories, id),
    { id, ...validated, createdAtIso: ts, updatedAtIso: ts },
    { merge: true }
  );
}

export async function clientSeedAdminMarketCategories(): Promise<MarketCategoryRecord[]> {
  const ts = nowIso();
  const batch = writeBatch(db);
  const records: MarketCategoryRecord[] = [];
  for (const cat of DEFAULT_MARKET_CATEGORIES) {
    const rec: MarketCategoryRecord = { ...cat, createdAtIso: ts, updatedAtIso: ts };
    records.push(rec);
    batch.set(doc(db, MARKET_COLLECTIONS.categories, cat.id), rec, { merge: true });
  }
  await batch.commit();
  return records;
}

export async function clientFetchAdminMarketAuditLogs(
  filters: Record<string, string | undefined> = {}
): Promise<MarketAuditLogRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.auditLogs), limit(200)));
    const logs = snap.docs
      .map((d) => d.data() as MarketAuditLogRecord)
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
    return filterAuditLogs(logs, filters);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.auditLogs);
  }
}

export async function clientFetchAdminMarketOrders(): Promise<MarketOrderRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.orders), limit(300)));
    return snap.docs
      .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
      .filter((o) => o.kind === 'parent')
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, MARKET_COLLECTIONS.orders);
  }
}

export async function clientFetchAdminMarketOrderDetail(orderId: string): Promise<ClientOrderBundle> {
  if (!isMarketId(orderId)) throw new Error('Pedido no válido.');
  const parentSnap = await getDoc(doc(db, MARKET_COLLECTIONS.orders, orderId));
  if (!parentSnap.exists()) throw new Error('Pedido no encontrado.');
  const order = mapOrder(parentSnap.id, parentSnap.data() as Record<string, unknown>);
  const [subSnaps, shipSnap] = await Promise.all([
    Promise.all(order.suborderIds.map((sid) => getDoc(doc(db, MARKET_COLLECTIONS.orders, sid)))),
    getDocs(query(collection(db, MARKET_COLLECTIONS.shipments), where('orderId', '==', orderId), limit(50))),
  ]);
  return {
    order,
    suborders: subSnaps.filter((s) => s.exists()).map((s) => mapOrder(s.id, s.data() as Record<string, unknown>)),
    shipments: shipSnap.docs.map((d) => mapShipment(d.id, d.data() as Record<string, unknown>)),
  };
}

export async function clientFetchAdminMarketPayments(): Promise<{
  payments: MarketPaymentRecord[];
  settlements: Array<Record<string, unknown>>;
  gateway: { provider: string; configured: boolean; requiredEnv: string[] };
}> {
  const [paySnap, ordSnap] = await Promise.all([
    getDocs(query(collection(db, MARKET_COLLECTIONS.payments), limit(200))).catch(() => null),
    getDocs(query(collection(db, MARKET_COLLECTIONS.orders), limit(200))).catch(() => null),
  ]);
  const payments = paySnap ? paySnap.docs.map((d) => d.data() as MarketPaymentRecord) : [];
  const suborders = ordSnap
    ? ordSnap.docs
        .map((d) => mapOrder(d.id, d.data() as Record<string, unknown>))
        .filter((o) => o.kind === 'suborder')
    : [];
  const settlements = suborders.map((s) => ({
    suborderId: s.id,
    providerId: s.providerId,
    merchandiseNetCop: Math.max(0, s.merchandiseSubtotalCop - s.discountCop),
    shippingCop: s.shippingCop,
    commissionCop: commissionForAmount(Math.max(0, s.merchandiseSubtotalCop - s.discountCop), s.commissionBps),
    providerPayoutCop: s.providerPayoutCop,
  }));
  return {
    payments,
    settlements,
    gateway: { provider: 'wompi', configured: false, requiredEnv: [] },
  };
}

export async function clientFetchAdminMarketBrands(): Promise<{
  brands: MarketBrandRecord[];
  derived: string[];
}> {
  const [brandSnap, products] = await Promise.all([
    getDocs(query(collection(db, MARKET_COLLECTIONS.brands), limit(200))).catch(() => null),
    clientFetchAdminMarketProducts(),
  ]);
  const brands = brandSnap ? brandSnap.docs.map((d) => mapBrand(d.id, d.data() as Record<string, unknown>)) : [];
  const derived = mergeCatalogBrandNames(products.map((p) => p.brand), brands);
  return { brands, derived };
}

export async function clientSaveAdminMarketBrand(payload: Record<string, unknown>): Promise<void> {
  const name = sanitizeMarketText(payload.name, 80);
  if (!name) throw new Error('Ingresa el nombre de la marca.');
  const slug = slugifyMarketName(asString(payload.slug) || name);
  const id = isMarketId(asString(payload.id)) ? asString(payload.id) : slug || makeId('brd');
  const ts = nowIso();
  await setDoc(
    doc(db, MARKET_COLLECTIONS.brands, id),
    { id, name, slug, active: payload.active !== false, createdAtIso: ts, updatedAtIso: ts },
    { merge: true }
  );
}

export async function clientFetchAdminMarketInventory(): Promise<
  Array<MarketInventoryRecord & { productName: string; availability: 'agotado' | 'bajo' | 'disponible' }>
> {
  const [invSnap, products] = await Promise.all([
    getDocs(query(collection(db, MARKET_COLLECTIONS.inventory), limit(300))),
    clientFetchAdminMarketProducts(),
  ]);
  const inventory = invSnap.docs.map((d) => mapInventory(d.id, d.data() as Record<string, unknown>));
  return classifyInventory(inventory, products);
}

export async function clientAdjustAdminMarketInventory(productId: string, stock: number): Promise<void> {
  if (!isMarketId(productId)) throw new Error('Producto no válido.');
  const checkedStock = validateStock(stock);
  if (checkedStock === null) throw new Error('Cantidad inválida.');
  const prodRef = doc(db, MARKET_COLLECTIONS.products, productId);
  const invRef = doc(db, MARKET_COLLECTIONS.inventory, productId);
  const [prodSnap, invSnap] = await Promise.all([getDoc(prodRef), getDoc(invRef).catch(() => null)]);
  const ts = nowIso();
  const batch = writeBatch(db);
  batch.update(prodRef, { stock: checkedStock, updatedAtIso: ts });
  batch.set(invRef, { stock: checkedStock, updatedAtIso: ts }, { merge: true });
  if (prodSnap.exists()) {
    const current = mapProduct(prodSnap.id, prodSnap.data() as Record<string, unknown>);
    const provSnap = await getDoc(doc(db, MARKET_COLLECTIONS.providers, current.providerId)).catch(() => null);
    const publicStoreId = provSnap && provSnap.exists() ? asString((provSnap.data() as Record<string, unknown>).publicStoreId) : '';
    if (publicStoreId) {
      const reserved = invSnap && invSnap.exists() ? asNumber((invSnap.data() as Record<string, unknown>).reservedStock) : 0;
      batch.set(
        doc(db, MARKET_PUBLIC_PRODUCTS_COLLECTION, productId),
        buildPublicProductPayload({ ...current, stock: checkedStock, updatedAtIso: ts }, publicStoreId, reserved)
      );
    }
  }
  await batch.commit();
}

export async function clientFetchAdminMarketReturns(): Promise<MarketReturnRecord[]> {
  const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.returns), limit(200)));
  return snap.docs.map((d) => mapReturn(d.id, d.data() as Record<string, unknown>));
}

export async function clientDecideAdminMarketReturn(
  returnId: string,
  status: string,
  reviewNotes: string
): Promise<void> {
  const user = requireUser();
  if (!isMarketId(returnId)) throw new Error('Devolución no válida.');
  await updateDoc(doc(db, MARKET_COLLECTIONS.returns, returnId), {
    status,
    reviewNotes: sanitizeMarketText(reviewNotes, 400),
    reviewedByUid: user.uid,
    updatedAtIso: nowIso(),
  });
}

export async function clientFetchAdminMarketPromotions(): Promise<MarketPromotionRecord[]> {
  const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.promotions), limit(100)));
  return snap.docs.map((d) => mapPromotion(d.id, d.data() as Record<string, unknown>));
}

export async function clientCreateAdminMarketPromotion(payload: Record<string, unknown>): Promise<void> {
  const code = sanitizeMarketText(payload.code, 40).toUpperCase();
  if (!code) throw new Error('Ingresa el código del cupón.');
  const id = makeId('prm');
  const ts = nowIso();
  const rec: MarketPromotionRecord = {
    id,
    code,
    type: payload.type === 'fixed' ? 'fixed' : 'percent',
    value: Math.max(1, Number(payload.value) || 0),
    minSubtotalCop: Math.max(0, Number(payload.minSubtotalCop) || 0),
    providerId: sanitizeMarketText(payload.providerId, 128),
    active: payload.active !== false,
    startsAtIso: sanitizeMarketText(payload.startsAtIso, 40),
    endsAtIso: sanitizeMarketText(payload.endsAtIso, 40),
    createdAtIso: ts,
    updatedAtIso: ts,
  };
  await setDoc(doc(db, MARKET_COLLECTIONS.promotions, id), rec);
}

export async function clientUpdateAdminMarketPromotion(
  promotionId: string,
  payload: Record<string, unknown>
): Promise<void> {
  if (!isMarketId(promotionId)) throw new Error('Promoción no válida.');
  const patch: Record<string, unknown> = { updatedAtIso: nowIso() };
  if (typeof payload.active === 'boolean') patch.active = payload.active;
  if (typeof payload.value === 'number') patch.value = Math.max(0, payload.value);
  if (typeof payload.minSubtotalCop === 'number') patch.minSubtotalCop = Math.max(0, payload.minSubtotalCop);
  await updateDoc(doc(db, MARKET_COLLECTIONS.promotions, promotionId), patch);
}

export async function clientRefundAdminMarketPayment(paymentId: string): Promise<void> {
  if (!isMarketId(paymentId)) throw new Error('Pago no válido.');
  await updateDoc(doc(db, MARKET_COLLECTIONS.payments, paymentId), {
    refundStatus: 'procesado',
    updatedAtIso: nowIso(),
  });
}

export async function clientFetchAdminMarketStats(): Promise<MarketAdminStats> {
  const [providers, products, ordersSnap, invSnap, returns, promotions] = await Promise.all([
    clientFetchAdminMarketProviders(),
    clientFetchAdminMarketProducts(),
    getDocs(query(collection(db, MARKET_COLLECTIONS.orders), limit(300))).catch(() => null),
    getDocs(query(collection(db, MARKET_COLLECTIONS.inventory), limit(300))).catch(() => null),
    clientFetchAdminMarketReturns().catch(() => []),
    clientFetchAdminMarketPromotions().catch(() => []),
  ]);
  const orders = ordersSnap ? ordersSnap.docs.map((d) => mapOrder(d.id, d.data() as Record<string, unknown>)) : [];
  const inventory = invSnap ? invSnap.docs.map((d) => mapInventory(d.id, d.data() as Record<string, unknown>)) : [];
  return buildAdminMarketStats({
    products,
    providers,
    orders,
    inventory,
    returns,
    promotions,
  });
}

export async function clientFetchAdminMarketAnalytics(): Promise<Record<string, unknown>> {
  const [ordersSnap, products, providers] = await Promise.all([
    getDocs(query(collection(db, MARKET_COLLECTIONS.orders), limit(300))).catch(() => null),
    clientFetchAdminMarketProducts(),
    clientFetchAdminMarketProviders(),
  ]);
  const orders = ordersSnap ? ordersSnap.docs.map((d) => mapOrder(d.id, d.data() as Record<string, unknown>)) : [];
  return computeAdminAnalyticsLocal(orders, products, providers) as unknown as Record<string, unknown>;
}

export async function clientFetchAdminTrustAlerts(): Promise<Array<Record<string, unknown>>> {
  const snap = await getDocs(query(collection(db, MARKET_COLLECTIONS.trustAlerts), limit(100))).catch(() => null);
  return snap ? snap.docs.map((d) => ({ id: d.id, ...d.data() })) : [];
}

export async function clientResolveAdminTrustAlert(alertId: string, notes: string) {
  const user = requireUser();
  if (!isMarketId(alertId)) throw new Error('Alerta no válida.');
  await updateDoc(doc(db, MARKET_COLLECTIONS.trustAlerts, alertId), {
    status: 'resuelta',
    resolutionNotes: sanitizeMarketText(notes, 400),
    resolvedByUid: user.uid,
    updatedAtIso: nowIso(),
  });
  return { ok: true };
}

export async function clientModerateAdminTrustTarget(payload: {
  action: 'pausar_producto' | 'suspender_proveedor';
  targetId: string;
  notes?: string;
}) {
  if (payload.action === 'pausar_producto') {
    await clientModerateAdminMarketProduct(payload.targetId, {
      publicationStatus: 'pausado',
      reviewNotes: payload.notes || 'Pausado por moderación.',
    });
  } else {
    await clientDecideAdminMarketProvider(
      payload.targetId,
      'suspendido',
      payload.notes || 'Suspendido por moderación.'
    );
  }
  return { ok: true };
}
