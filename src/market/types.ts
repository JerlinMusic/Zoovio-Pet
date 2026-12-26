/** Zoovio Market 1.0 — independent Firestore-backed marketplace domain. */

export const MARKET_COLLECTIONS = {
  categories: 'market_categories',
  products: 'market_products',
  providers: 'market_providers',
  inventory: 'market_inventory',
  auditLogs: 'market_audit_logs',
  carts: 'market_carts',
  orders: 'market_orders',
  payments: 'market_payments',
  shipments: 'market_shipments',
  reviews: 'market_reviews',
  promotions: 'market_promotions',
  services: 'market_services',
  brands: 'market_brands',
  subscriptions: 'market_subscriptions',
  replenishmentReminders: 'market_replenishment_reminders',
  rewards: 'market_rewards',
  rewardLedger: 'market_reward_ledger',
  notifications: 'market_notifications',
  shippingConfigs: 'market_shipping_configs',
  trustAlerts: 'market_trust_alerts',
  returns: 'market_returns',
  invoices: 'invoices',
} as const;

export const MARKET_PROVIDER_STATUSES = [
  'pendiente_revision',
  'aprobado',
  'rechazado',
  'observado',
  'suspendido',
] as const;
export type MarketProviderStatus = (typeof MARKET_PROVIDER_STATUSES)[number];

export const MARKET_PUBLICATION_STATUSES = [
  'borrador',
  'pendiente_revision',
  'publicado',
  'rechazado',
  'archivado',
  'pausado',
] as const;
export type MarketPublicationStatus = (typeof MARKET_PUBLICATION_STATUSES)[number];

export const MARKET_SPECIES = ['perro', 'gato', 'pequenos', 'aves', 'todos'] as const;
export type MarketLiveSpecies = (typeof MARKET_SPECIES)[number];

export const MARKET_VENDOR_TYPES = [
  'comercio_aliado',
  'clinica_veterinaria',
  'proveedor_nutricion',
  'boutique_bienestar',
] as const;
export type MarketLiveVendorType = (typeof MARKET_VENDOR_TYPES)[number];

export interface MarketCategoryRecord {
  id: string;
  name: string;
  slug: string;
  parentId: string;
  sortOrder: number;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketProviderPublic {
  id: string;
  commercialName: string;
  vendorType: MarketLiveVendorType;
  description: string;
  city: string;
  neighborhood: string;
  specialty: string;
  categories: string[];
  species: MarketLiveSpecies[];
  status: MarketProviderStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketProviderRecord extends MarketProviderPublic {
  /** Opaque public identifier; never reuse the Firestore document ID or owner UID. */
  publicStoreId?: string;
  ownerUid: string;
  nit: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  reviewedByUid: string;
  reviewNotes: string;
}

export interface MarketProductRecord {
  id: string;
  providerId: string;
  name: string;
  description: string;
  photoUrls: string[];
  categoryId: string;
  subcategory: string;
  brand: string;
  priceCop: number;
  stock: number;
  species: MarketLiveSpecies[];
  publicationStatus: MarketPublicationStatus;
  featured: boolean;
  reviewedByUid?: string;
  reviewNotes?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export type MarketProductPublic = Omit<MarketProductRecord, 'reviewedByUid' | 'reviewNotes'>;

export interface MarketInventoryRecord {
  id: string;
  providerId: string;
  productId: string;
  stock: number;
  reservedStock: number;
  updatedAtIso: string;
}

export interface MarketAuditLogRecord {
  id: string;
  actorUid: string;
  actorRole: 'admin' | 'provider' | 'buyer' | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAtIso: string;
}

export const MARKET_ORDER_STATUSES = [
  'pendiente_pago',
  'pagado',
  'cancelado',
  'expirado',
  'en_preparacion',
  'parcialmente_enviado',
  'completado',
] as const;
export type MarketOrderStatus = (typeof MARKET_ORDER_STATUSES)[number];

export const MARKET_SUBORDER_STATUSES = [
  'pendiente_pago',
  'pagado',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
] as const;
export type MarketSuborderStatus = (typeof MARKET_SUBORDER_STATUSES)[number];

export const MARKET_PAYMENT_STATUSES = [
  'pendiente_configuracion',
  'iniciado',
  'pendiente',
  'aprobado',
  'rechazado',
  'reembolsado',
  'error',
] as const;
export type MarketPaymentStatus = (typeof MARKET_PAYMENT_STATUSES)[number];

export const MARKET_SHIPMENT_STATUSES = [
  'pendiente',
  'preparando',
  'enviado',
  'entregado',
  'cancelado',
] as const;
export type MarketShipmentStatus = (typeof MARKET_SHIPMENT_STATUSES)[number];

export const MARKET_PROMOTION_TYPES = ['percent', 'fixed'] as const;
export type MarketPromotionType = (typeof MARKET_PROMOTION_TYPES)[number];

export const MARKET_ORDER_RECORD_KINDS = ['parent', 'suborder', 'idempotency'] as const;
export type MarketOrderRecordKind = (typeof MARKET_ORDER_RECORD_KINDS)[number];

export interface MarketCartItemRecord {
  productId: string;
  providerId: string;
  quantity: number;
}

export interface MarketCartRecord {
  id: string;
  buyerUid: string;
  items: MarketCartItemRecord[];
  couponCode: string;
  updatedAtIso: string;
}

export interface MarketPromotionRecord {
  id: string;
  code: string;
  type: MarketPromotionType;
  value: number;
  minSubtotalCop: number;
  providerId: string;
  active: boolean;
  startsAtIso: string;
  endsAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketOrderLineRecord {
  productId: string;
  providerId: string;
  name: string;
  brand: string;
  quantity: number;
  unitPriceCop: number;
  lineTotalCop: number;
}

export interface MarketProviderQuote {
  providerId: string;
  commercialName: string;
  items: MarketOrderLineRecord[];
  subtotalCop: number;
  discountCop: number;
  shippingCop: number;
  totalCop: number;
}

export interface MarketCartQuote {
  buyerUid: string;
  couponCode: string;
  couponApplied: boolean;
  couponMessage: string;
  providers: MarketProviderQuote[];
  merchandiseSubtotalCop: number;
  discountCop: number;
  shippingCop: number;
  totalCop: number;
  currency: 'COP';
}

export interface MarketOrderRecord {
  id: string;
  kind: MarketOrderRecordKind;
  buyerUid: string;
  providerId: string;
  parentOrderId: string;
  idempotencyKey: string;
  status: MarketOrderStatus | MarketSuborderStatus | 'idempotency';
  items: MarketOrderLineRecord[];
  suborderIds: string[];
  couponCode: string;
  merchandiseSubtotalCop: number;
  discountCop: number;
  shippingCop: number;
  totalCop: number;
  commissionBps: number;
  commissionCop: number;
  providerPayoutCop: number;
  paymentId: string;
  paymentStatus: MarketPaymentStatus | '';
  shippingAddress: string;
  shippingCity: string;
  shippingPhone: string;
  expiresAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketShipmentRecord {
  id: string;
  orderId: string;
  suborderId: string;
  buyerUid: string;
  providerId: string;
  status: MarketShipmentStatus;
  carrier: string;
  trackingCode: string;
  shippingAddress: string;
  shippingCity: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketPaymentRecord {
  id: string;
  orderId: string;
  buyerUid: string;
  provider: 'wompi';
  status: MarketPaymentStatus;
  amountCop: number;
  amountInCents: number;
  currency: 'COP';
  reference: string;
  transactionId: string;
  eventId: string;
  checkoutUrl: string;
  integritySignature: string;
  refundStatus: '' | 'solicitado' | 'procesado' | 'rechazado';
  refundAmountCop: number;
  settlementStatus: 'pendiente' | 'calculado' | 'retenido';
  rawStatus: string;
  createdAtIso: string;
  updatedAtIso: string;
}

/** Factura digital interna de la plataforma. NO es factura electrónica DIAN. */
export const INVOICE_STATUSES = ['emitida', 'pagada', 'anulada'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];
export const INVOICE_ISSUER_TYPES = ['tienda', 'clinica'] as const;
export type InvoiceIssuerType = (typeof INVOICE_ISSUER_TYPES)[number];
export const INVOICE_SOURCE_TYPES = ['market_suborder', 'clinic_appointment'] as const;
export type InvoiceSourceType = (typeof INVOICE_SOURCE_TYPES)[number];

export interface InvoiceLineRecord {
  description: string;
  quantity: number;
  unitPriceCop: number;
  lineTotalCop: number;
}

export interface InvoiceRecord {
  id: string;
  /** Numeración interna por emisor y año: ZV-2026-000001. Sin validez DIAN. */
  number: string;
  issuerType: InvoiceIssuerType;
  /** UID interno del emisor; nunca se expone al propietario. */
  issuerUid: string;
  issuerName: string;
  issuerTaxId: string;
  /** ID público opaco de tienda cuando aplica; vacío para clínicas. */
  issuerPublicId: string;
  /** UID interno del propietario receptor; nunca se expone al emisor en DTO. */
  buyerUid: string;
  buyerName: string;
  sourceType: InvoiceSourceType;
  sourceId: string;
  petName: string;
  lines: InvoiceLineRecord[];
  subtotalCop: number;
  discountCop: number;
  shippingCop: number;
  taxCop: number;
  totalCop: number;
  currency: 'COP';
  status: InvoiceStatus;
  issuedAtIso: string;
  paidAtIso: string;
  annulledAtIso: string;
  annulReason: string;
  createdAtIso: string;
  updatedAtIso: string;
}

/** Vista segura para propietario y emisor: sin UID internos de la contraparte. */
export interface InvoiceDto extends Omit<InvoiceRecord, 'issuerUid' | 'buyerUid'> {}

export interface MarketSettlementRecord {
  providerId: string;
  suborderId: string;
  merchandiseNetCop: number;
  shippingCop: number;
  commissionCop: number;
  providerPayoutCop: number;
}

export interface MarketIdempotencyRecord {
  id: string;
  kind: 'idempotency';
  buyerUid: string;
  idempotencyKey: string;
  orderId: string;
  createdAtIso: string;
}

export interface MarketInventoryMutation {
  productId: string;
  quantity: number;
}

export const MARKET_SHIPPING_FLAT_COP = 8900;
export const MARKET_FREE_SHIPPING_MIN_COP = 150000;
export const MARKET_ORDER_TTL_MS = 30 * 60 * 1000;
export const MARKET_PLATFORM_COMMISSION_BPS = 1000;
export const MARKET_MAX_CART_ITEMS = 40;
export const MARKET_MAX_ITEM_QTY = 20;

export const DEFAULT_MARKET_PROMOTIONS: ReadonlyArray<Omit<MarketPromotionRecord, 'createdAtIso' | 'updatedAtIso'>> = [
  {
    id: 'promo-zoovio10',
    code: 'ZOOVIO10',
    type: 'percent',
    value: 10,
    minSubtotalCop: 50000,
    providerId: '',
    active: true,
    startsAtIso: '2026-01-01T00:00:00.000Z',
    endsAtIso: '2027-12-31T23:59:59.000Z',
  },
];

export interface MarketCatalogQuery {
  q?: string;
  categoryId?: string;
  subcategory?: string;
  species?: MarketLiveSpecies | '';
  brand?: string;
  minPriceCop?: number;
  maxPriceCop?: number;
  featured?: boolean;
}

export interface MarketProviderApplicationInput {
  commercialName: string;
  vendorType: MarketLiveVendorType;
  description: string;
  city: string;
  neighborhood: string;
  specialty: string;
  nit: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  categories: string[];
  species: MarketLiveSpecies[];
}

export interface MarketServiceRecord {
  id: string;
  providerId: string;
  name: string;
  description: string;
  categoryId: string;
  priceCop: number;
  durationLabel: string;
  species: MarketLiveSpecies[];
  publicationStatus: MarketPublicationStatus;
  reviewedByUid: string;
  reviewNotes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketServiceInput {
  name: string;
  description: string;
  categoryId: string;
  priceCop: number;
  durationLabel: string;
  species: MarketLiveSpecies[];
  publicationIntent?: 'borrador' | 'publicar';
}

export interface MarketProductInput {
  name: string;
  description: string;
  photoUrls?: string[];
  categoryId: string;
  subcategory: string;
  brand: string;
  priceCop: number;
  stock: number;
  species: MarketLiveSpecies[];
  featured?: boolean;
  publicationIntent?: 'borrador' | 'publicar';
}

export const DEFAULT_MARKET_CATEGORIES: ReadonlyArray<Omit<MarketCategoryRecord, 'createdAtIso' | 'updatedAtIso'>> = [
  { id: 'alimentacion', name: 'Alimentación', slug: 'alimentacion', parentId: '', sortOrder: 10, active: true },
  { id: 'alimentacion-seco', name: 'Alimento seco', slug: 'alimento-seco', parentId: 'alimentacion', sortOrder: 11, active: true },
  { id: 'alimentacion-humedo', name: 'Alimento húmedo', slug: 'alimento-humedo', parentId: 'alimentacion', sortOrder: 12, active: true },
  { id: 'accesorios', name: 'Accesorios', slug: 'accesorios', parentId: '', sortOrder: 20, active: true },
  { id: 'accesorios-paseo', name: 'Paseo y viaje', slug: 'paseo-viaje', parentId: 'accesorios', sortOrder: 21, active: true },
  { id: 'accesorios-descanso', name: 'Descanso', slug: 'descanso', parentId: 'accesorios', sortOrder: 22, active: true },
  { id: 'higiene', name: 'Higiene y cuidado', slug: 'higiene', parentId: '', sortOrder: 30, active: true },
  { id: 'higiene-bano', name: 'Baño y pelaje', slug: 'bano-pelaje', parentId: 'higiene', sortOrder: 31, active: true },
  { id: 'veterinario', name: 'Cuidado veterinario', slug: 'veterinario', parentId: '', sortOrder: 40, active: true },
  { id: 'veterinario-prevencion', name: 'Prevención', slug: 'prevencion', parentId: 'veterinario', sortOrder: 41, active: true },
  { id: 'servicios', name: 'Servicios', slug: 'servicios', parentId: '', sortOrder: 50, active: true },
  { id: 'servicios-bienestar', name: 'Bienestar y estética', slug: 'bienestar-estetica', parentId: 'servicios', sortOrder: 51, active: true },
];

export const MARKET_SPECIES_LABELS: Record<MarketLiveSpecies, string> = {
  perro: 'Perro',
  gato: 'Gato',
  pequenos: 'Pequeños mamíferos',
  aves: 'Aves',
  todos: 'Todas las especies',
};

export const MARKET_PROVIDER_STATUS_LABELS: Record<MarketProviderStatus, string> = {
  pendiente_revision: 'Pendiente de revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  observado: 'Observado',
  suspendido: 'Suspendido',
};

export interface MarketBrandRecord {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export const MARKET_RETURN_STATUSES = ['solicitada', 'aprobada', 'rechazada', 'reembolsada'] as const;
export type MarketReturnStatus = (typeof MARKET_RETURN_STATUSES)[number];

export interface MarketReturnRecord {
  id: string;
  orderId: string;
  buyerUid: string;
  providerId: string;
  reason: string;
  status: MarketReturnStatus;
  reviewNotes: string;
  reviewedByUid: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export const MARKET_RETURN_STATUS_LABELS: Record<MarketReturnStatus, string> = {
  solicitada: 'Solicitada',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  reembolsada: 'Reembolsada',
};

export interface MarketAdminStats {
  productsTotal: number;
  productsPublished: number;
  productsPending: number;
  providersTotal: number;
  providersApproved: number;
  providersPending: number;
  ordersTotal: number;
  ordersPaid: number;
  salesCop: number;
  commissionCop: number;
  lowStockCount: number;
  outOfStockCount: number;
  returnsOpen: number;
  promotionsActive: number;
  providerPerformance: Array<{
    providerId: string;
    commercialName: string;
    status: MarketProviderStatus;
    productsPublished: number;
    ordersCount: number;
    salesCop: number;
  }>;
}

export const MARKET_PUBLICATION_STATUS_LABELS: Record<MarketPublicationStatus, string> = {
  borrador: 'Borrador',
  pendiente_revision: 'Pendiente de revisión',
  publicado: 'Publicado',
  rechazado: 'Rechazado',
  archivado: 'Archivado',
  pausado: 'Pausado',
};

export const MARKET_SUBSCRIPTION_STATUSES = ['activa', 'pausada', 'cancelada'] as const;
export type MarketSubscriptionStatus = (typeof MARKET_SUBSCRIPTION_STATUSES)[number];

export const MARKET_SUBSCRIPTION_FREQUENCIES = [15, 30, 45, 60, 90] as const;
export type MarketSubscriptionFrequency = (typeof MARKET_SUBSCRIPTION_FREQUENCIES)[number];

export const MARKET_REMINDER_STATUSES = ['pendiente', 'confirmado', 'omitido', 'expirado'] as const;
export type MarketReminderStatus = (typeof MARKET_REMINDER_STATUSES)[number];

export const MARKET_REWARD_TIERS = ['bronce', 'plata', 'oro', 'platino'] as const;
export type MarketRewardTier = (typeof MARKET_REWARD_TIERS)[number];

export const MARKET_REWARD_LEDGER_KINDS = ['earn', 'redeem', 'adjust', 'expire'] as const;
export type MarketRewardLedgerKind = (typeof MARKET_REWARD_LEDGER_KINDS)[number];

export const MARKET_CARRIERS = [
  'envia',
  'servientrega',
  'coordinadora',
  'interrapidisimo',
  'entrega_local',
] as const;
export type MarketCarrierId = (typeof MARKET_CARRIERS)[number];

export const MARKET_CARRIER_LABELS: Record<MarketCarrierId, string> = {
  envia: 'Envía',
  servientrega: 'Servientrega',
  coordinadora: 'Coordinadora',
  interrapidisimo: 'Inter Rapidísimo',
  entrega_local: 'Entrega local',
};

export const MARKET_TRUST_ALERT_STATUSES = ['abierta', 'resuelta'] as const;
export type MarketTrustAlertStatus = (typeof MARKET_TRUST_ALERT_STATUSES)[number];

export const MARKET_TRUST_ALERT_KINDS = [
  'pico_pedidos',
  'precio_irregular',
  'reportes_repetidos',
  'intentos_anormales',
  'operacion_sospechosa',
] as const;
export type MarketTrustAlertKind = (typeof MARKET_TRUST_ALERT_KINDS)[number];

export const MARKET_NOTIFICATION_KINDS = [
  'pedido',
  'envio',
  'reposicion',
  'recompensa',
  'devolucion',
  'suscripcion',
] as const;
export type MarketNotificationKind = (typeof MARKET_NOTIFICATION_KINDS)[number];

export interface MarketSubscriptionRecord {
  id: string;
  buyerUid: string;
  productId: string;
  providerId: string;
  productName: string;
  quantity: number;
  frequencyDays: MarketSubscriptionFrequency;
  status: MarketSubscriptionStatus;
  nextRunAtIso: string;
  lastDraftOrderId: string;
  voluntary: true;
  autoCharge: false;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketReplenishmentReminderRecord {
  id: string;
  buyerUid: string;
  subscriptionId: string;
  productId: string;
  providerId: string;
  productName: string;
  quantity: number;
  status: MarketReminderStatus;
  dueAtIso: string;
  draftOrderId: string;
  message: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketRewardAccountRecord {
  id: string;
  buyerUid: string;
  points: number;
  lifetimePoints: number;
  tier: MarketRewardTier;
  updatedAtIso: string;
}

export interface MarketRewardLedgerRecord {
  id: string;
  buyerUid: string;
  kind: MarketRewardLedgerKind;
  points: number;
  balanceAfter: number;
  orderId: string;
  rewardId: string;
  details: string;
  createdAtIso: string;
}

export interface MarketNotificationRecord {
  id: string;
  buyerUid: string;
  providerId: string;
  orderId: string;
  kind: MarketNotificationKind;
  title: string;
  body: string;
  read: boolean;
  createdAtIso: string;
}

export interface MarketShippingConfigRecord {
  id: string;
  providerId: string;
  carriers: MarketCarrierId[];
  defaultCarrier: MarketCarrierId;
  shippingCop: number;
  freeShippingMinCop: number;
  localDeliveryEnabled: boolean;
  localDeliveryCop: number;
  updatedAtIso: string;
}

export interface MarketTrustAlertRecord {
  id: string;
  kind: MarketTrustAlertKind;
  status: MarketTrustAlertStatus;
  severity: 'baja' | 'media' | 'alta';
  targetType: string;
  targetId: string;
  providerId: string;
  buyerUid: string;
  details: string;
  resolvedByUid: string;
  resolutionNotes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export const MARKET_REWARD_CATALOG = [
  { id: 'envio_gratis', name: 'Envío gratis en el próximo pedido', pointsCost: 150, type: 'fixed' as const, value: 8900 },
  { id: 'descuento_5k', name: 'Descuento de $5.000 COP', pointsCost: 200, type: 'fixed' as const, value: 5000 },
  { id: 'descuento_10', name: '10% de descuento', pointsCost: 400, type: 'percent' as const, value: 10 },
] as const;

export const MARKET_TIER_THRESHOLDS: Record<MarketRewardTier, number> = {
  bronce: 0,
  plata: 200,
  oro: 600,
  platino: 1500,
};

export const MARKET_LOW_STOCK_THRESHOLD = 4;
export const MARKET_POINTS_PER_1000_COP = 1;

export function toPublicProvider(provider: MarketProviderRecord): MarketProviderPublic {
  if (!provider.publicStoreId) throw new Error('Provider is missing its public store identifier');
  return {
    id: provider.publicStoreId,
    commercialName: provider.commercialName,
    vendorType: provider.vendorType,
    description: provider.description,
    city: provider.city,
    neighborhood: provider.neighborhood,
    specialty: provider.specialty,
    categories: [...provider.categories],
    species: [...provider.species],
    status: provider.status,
    createdAtIso: provider.createdAtIso,
    updatedAtIso: provider.updatedAtIso,
  };
}
