import {
  DEFAULT_MARKET_CATEGORIES,
  DEFAULT_MARKET_PROMOTIONS,
  type MarketAuditLogRecord,
  type MarketBrandRecord,
  type MarketCartRecord,
  type MarketCategoryRecord,
  type InvoiceRecord,
  type InvoiceSourceType,
  type MarketIdempotencyRecord,
  type MarketInventoryMutation,
  type MarketInventoryRecord,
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
} from './types.ts';

export interface MarketCheckoutWrite {
  order: MarketOrderRecord;
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
  cart: MarketCartRecord;
  idempotency: MarketIdempotencyRecord;
  reservations: MarketInventoryMutation[];
}

export interface MarketStore {
  listCategories(): Promise<MarketCategoryRecord[]>;
  getCategory(id: string): Promise<MarketCategoryRecord | null>;
  upsertCategory(category: MarketCategoryRecord): Promise<void>;
  listProviders(): Promise<MarketProviderRecord[]>;
  getProvider(id: string): Promise<MarketProviderRecord | null>;
  upsertProvider(provider: MarketProviderRecord): Promise<void>;
  listProducts(): Promise<MarketProductRecord[]>;
  getProduct(id: string): Promise<MarketProductRecord | null>;
  upsertProduct(product: MarketProductRecord): Promise<void>;
  getInventory(productId: string): Promise<MarketInventoryRecord | null>;
  upsertInventory(inventory: MarketInventoryRecord): Promise<void>;
  listInventoryByProvider(providerId: string): Promise<MarketInventoryRecord[]>;
  listInventory(): Promise<MarketInventoryRecord[]>;
  listBrands(): Promise<MarketBrandRecord[]>;
  getBrand(id: string): Promise<MarketBrandRecord | null>;
  upsertBrand(brand: MarketBrandRecord): Promise<void>;
  listReturns(): Promise<MarketReturnRecord[]>;
  getReturn(id: string): Promise<MarketReturnRecord | null>;
  upsertReturn(record: MarketReturnRecord): Promise<void>;
  listReturnsByBuyer(buyerUid: string): Promise<MarketReturnRecord[]>;
  listServices(): Promise<MarketServiceRecord[]>;
  getService(id: string): Promise<MarketServiceRecord | null>;
  upsertService(service: MarketServiceRecord): Promise<void>;
  appendAuditLog(log: MarketAuditLogRecord): Promise<void>;
  listAuditLogs(limitCount?: number): Promise<MarketAuditLogRecord[]>;
  getCart(buyerUid: string): Promise<MarketCartRecord | null>;
  upsertCart(cart: MarketCartRecord): Promise<void>;
  listPromotions(): Promise<MarketPromotionRecord[]>;
  getPromotion(id: string): Promise<MarketPromotionRecord | null>;
  upsertPromotion(promotion: MarketPromotionRecord): Promise<void>;
  getOrder(id: string): Promise<MarketOrderRecord | null>;
  upsertOrder(order: MarketOrderRecord): Promise<void>;
  listParentOrdersByBuyer(buyerUid: string): Promise<MarketOrderRecord[]>;
  listSubordersByProvider(providerId: string): Promise<MarketOrderRecord[]>;
  listParentOrders(): Promise<MarketOrderRecord[]>;
  listExpiredPendingOrders(nowIso: string): Promise<MarketOrderRecord[]>;
  getIdempotency(id: string): Promise<MarketIdempotencyRecord | null>;
  getShipment(id: string): Promise<MarketShipmentRecord | null>;
  upsertShipment(shipment: MarketShipmentRecord): Promise<void>;
  listShipmentsByProvider(providerId: string): Promise<MarketShipmentRecord[]>;
  listShipmentsByBuyer(buyerUid: string): Promise<MarketShipmentRecord[]>;
  listShipmentsByOrder(orderId: string): Promise<MarketShipmentRecord[]>;
  getPayment(id: string): Promise<MarketPaymentRecord | null>;
  upsertPayment(payment: MarketPaymentRecord): Promise<void>;
  listPayments(): Promise<MarketPaymentRecord[]>;
  getPaymentByOrder(orderId: string): Promise<MarketPaymentRecord | null>;
  getPaymentByReference(reference: string): Promise<MarketPaymentRecord | null>;
  getPaymentByTransactionId(transactionId: string): Promise<MarketPaymentRecord | null>;
  hasProcessedPaymentEvent(eventId: string): Promise<boolean>;
  markPaymentEventProcessed(eventId: string, paymentId: string): Promise<void>;
  reserveInventory(mutations: MarketInventoryMutation[]): Promise<{ ok: true } | { ok: false; error: string }>;
  releaseInventory(mutations: MarketInventoryMutation[]): Promise<void>;
  commitInventory(mutations: MarketInventoryMutation[]): Promise<void>;
  createCheckoutAtomically(write: MarketCheckoutWrite): Promise<{ ok: true } | { ok: false; error: string; existingOrderId?: string }>;
  saveMedia?(path: string, buffer: Buffer, contentType: string): Promise<void>;
  readMedia?(path: string): Promise<{ buffer: Buffer; contentType: string } | null>;
  listSubscriptions(): Promise<MarketSubscriptionRecord[]>;
  listSubscriptionsByBuyer(buyerUid: string): Promise<MarketSubscriptionRecord[]>;
  getSubscription(id: string): Promise<MarketSubscriptionRecord | null>;
  upsertSubscription(subscription: MarketSubscriptionRecord): Promise<void>;
  listRemindersByBuyer(buyerUid: string): Promise<MarketReplenishmentReminderRecord[]>;
  getReminder(id: string): Promise<MarketReplenishmentReminderRecord | null>;
  upsertReminder(reminder: MarketReplenishmentReminderRecord): Promise<void>;
  getRewardAccount(buyerUid: string): Promise<MarketRewardAccountRecord | null>;
  upsertRewardAccount(account: MarketRewardAccountRecord): Promise<void>;
  appendRewardLedger(entry: MarketRewardLedgerRecord): Promise<void>;
  listRewardLedgerByBuyer(buyerUid: string): Promise<MarketRewardLedgerRecord[]>;
  listNotificationsByBuyer(buyerUid: string): Promise<MarketNotificationRecord[]>;
  upsertNotification(notification: MarketNotificationRecord): Promise<void>;
  getShippingConfig(providerId: string): Promise<MarketShippingConfigRecord | null>;
  listShippingConfigs(): Promise<MarketShippingConfigRecord[]>;
  upsertShippingConfig(config: MarketShippingConfigRecord): Promise<void>;
  listTrustAlerts(): Promise<MarketTrustAlertRecord[]>;
  getTrustAlert(id: string): Promise<MarketTrustAlertRecord | null>;
  upsertTrustAlert(alert: MarketTrustAlertRecord): Promise<void>;
  getInvoice(id: string): Promise<InvoiceRecord | null>;
  upsertInvoice(invoice: InvoiceRecord): Promise<void>;
  listInvoicesByIssuer(issuerUid: string): Promise<InvoiceRecord[]>;
  listInvoicesByBuyer(buyerUid: string): Promise<InvoiceRecord[]>;
  findInvoiceBySource(issuerUid: string, sourceType: InvoiceSourceType, sourceId: string): Promise<InvoiceRecord | null>;
  countInvoicesByIssuer(issuerUid: string): Promise<number>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function cloneOrder(order: MarketOrderRecord): MarketOrderRecord {
  return { ...order, items: order.items.map((item) => ({ ...item })), suborderIds: [...order.suborderIds] };
}

function cloneInvoice(invoice: InvoiceRecord): InvoiceRecord {
  return { ...invoice, lines: invoice.lines.map((line) => ({ ...line })) };
}

export function createMemoryMarketStore(seedDefaults = true, seedDemoCatalog = false): MarketStore {
  const categories = new Map<string, MarketCategoryRecord>();
  const providers = new Map<string, MarketProviderRecord>();
  const products = new Map<string, MarketProductRecord>();
  const inventory = new Map<string, MarketInventoryRecord>();
  const services = new Map<string, MarketServiceRecord>();
  const auditLogs: MarketAuditLogRecord[] = [];
  const media = new Map<string, { buffer: Buffer; contentType: string }>();
  const carts = new Map<string, MarketCartRecord>();
  const promotions = new Map<string, MarketPromotionRecord>();
  const orders = new Map<string, MarketOrderRecord>();
  const idempotency = new Map<string, MarketIdempotencyRecord>();
  const shipments = new Map<string, MarketShipmentRecord>();
  const payments = new Map<string, MarketPaymentRecord>();
  const processedEvents = new Map<string, string>();
  const brands = new Map<string, MarketBrandRecord>();
  const subscriptions = new Map<string, MarketSubscriptionRecord>();
  const reminders = new Map<string, MarketReplenishmentReminderRecord>();
  const rewards = new Map<string, MarketRewardAccountRecord>();
  const rewardLedger: MarketRewardLedgerRecord[] = [];
  const notifications = new Map<string, MarketNotificationRecord>();
  const shippingConfigs = new Map<string, MarketShippingConfigRecord>();
  const trustAlerts = new Map<string, MarketTrustAlertRecord>();
  const returns = new Map<string, MarketReturnRecord>();
  const invoices = new Map<string, InvoiceRecord>();
  let lock: Promise<void> = Promise.resolve();

  function withLock<T>(fn: () => T | Promise<T>): Promise<T> {
    const run = lock.then(fn, fn);
    lock = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  if (seedDefaults) {
    const stamp = nowIso();
    for (const category of DEFAULT_MARKET_CATEGORIES) {
      categories.set(category.id, { ...category, createdAtIso: stamp, updatedAtIso: stamp });
    }
    for (const promotion of DEFAULT_MARKET_PROMOTIONS) {
      promotions.set(promotion.id, { ...promotion, createdAtIso: stamp, updatedAtIso: stamp });
    }
  }

  if (seedDemoCatalog) {
    const stamp = nowIso();
    const demoProviders: MarketProviderRecord[] = [
      {
        id: 'demoProviderA', publicStoreId: 'store_demo_nutripatas', ownerUid: 'demoProviderA', commercialName: 'NutriPatas SAS', vendorType: 'proveedor_nutricion',
        description: 'Alimentos premium para perros y gatos.', city: 'Bogotá', neighborhood: 'Chapinero', specialty: 'Nutrición',
        categories: ['alimentacion'], species: ['perro', 'gato'], status: 'aprobado', nit: '900123456', contactName: 'Ana Pérez',
        contactEmail: 'ana@nutripatas.test', contactPhone: '3001234567', address: 'Calle 10 # 20-30', reviewedByUid: 'admin-demo',
        reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
      {
        id: 'demoProviderB', publicStoreId: 'store_demo_huella', ownerUid: 'demoProviderB', commercialName: 'Boutique Huella', vendorType: 'boutique_bienestar',
        description: 'Accesorios y descanso para mascotas.', city: 'Medellín', neighborhood: 'Laureles', specialty: 'Accesorios',
        categories: ['accesorios'], species: ['perro', 'gato'], status: 'aprobado', nit: '900654321', contactName: 'Luis Gómez',
        contactEmail: 'luis@huella.test', contactPhone: '3009876543', address: 'Carrera 70 # 45-10', reviewedByUid: 'admin-demo',
        reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
    ];
    const demoProducts: MarketProductRecord[] = [
      {
        id: 'demoProdFood', providerId: 'demoProviderA', name: 'Croquetas adultas',
        description: 'Alimento completo para perros adultos de raza mediana.', photoUrls: [], categoryId: 'alimentacion',
        subcategory: 'Alimento seco', brand: 'NutriPatas', priceCop: 89000, stock: 8, species: ['perro'],
        publicationStatus: 'publicado', featured: true, reviewedByUid: 'admin-demo', reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
      {
        id: 'demoProdBed', providerId: 'demoProviderB', name: 'Cama ortopédica',
        description: 'Cama viscoelástica para perros y gatos de tamaño mediano.', photoUrls: [], categoryId: 'accesorios',
        subcategory: 'Descanso', brand: 'Huella', priceCop: 129000, stock: 5, species: ['perro', 'gato'],
        publicationStatus: 'publicado', featured: true, reviewedByUid: 'admin-demo', reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
      {
        id: 'demoProdPuppy', providerId: 'demoProviderA', name: 'Croquetas cachorro',
        description: 'Alimento para cachorros de raza mediana con presupuesto accesible.', photoUrls: [], categoryId: 'alimentacion',
        subcategory: 'Alimento seco', brand: 'NutriPatas', priceCop: 76000, stock: 10, species: ['perro'],
        publicationStatus: 'publicado', featured: false, reviewedByUid: 'admin-demo', reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
      {
        id: 'demoProdCatFood', providerId: 'demoProviderA', name: 'Alimento gato indoor',
        description: 'Concentrado para gatos adultos de interior.', photoUrls: [], categoryId: 'alimentacion',
        subcategory: 'Alimento seco', brand: 'NutriPatas', priceCop: 72000, stock: 9, species: ['gato'],
        publicationStatus: 'publicado', featured: true, reviewedByUid: 'admin-demo', reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
      {
        id: 'demoProdShampoo', providerId: 'demoProviderB', name: 'Shampoo de avena',
        description: 'Higiene suave para el baño de perros y gatos.', photoUrls: [], categoryId: 'higiene',
        subcategory: 'Baño y pelaje', brand: 'Huella', priceCop: 28000, stock: 14, species: ['perro', 'gato'],
        publicationStatus: 'publicado', featured: false, reviewedByUid: 'admin-demo', reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
      {
        id: 'demoProdToy', providerId: 'demoProviderB', name: 'Pelota interactiva',
        description: 'Juguete de enriquecimiento para perros activos.', photoUrls: [], categoryId: 'accesorios',
        subcategory: 'Juego', brand: 'Huella', priceCop: 19000, stock: 20, species: ['perro'],
        publicationStatus: 'publicado', featured: false, reviewedByUid: 'admin-demo', reviewNotes: '', createdAtIso: stamp, updatedAtIso: stamp,
      },
    ];
    for (const provider of demoProviders) providers.set(provider.id, provider);
    for (const product of demoProducts) {
      products.set(product.id, product);
      inventory.set(product.id, {
        id: product.id, providerId: product.providerId, productId: product.id, stock: product.stock, reservedStock: 0, updatedAtIso: stamp,
      });
    }
  }

  function applyReserve(mutations: MarketInventoryMutation[]): { ok: true } | { ok: false; error: string } {
    for (const mutation of mutations) {
      const current = inventory.get(mutation.productId);
      const product = products.get(mutation.productId);
      const stock = current?.stock ?? product?.stock ?? 0;
      const reserved = current?.reservedStock ?? 0;
      if (mutation.quantity < 1 || stock - reserved < mutation.quantity) {
        return { ok: false, error: 'No hay existencias suficientes para completar la reserva.' };
      }
    }
    const stamp = nowIso();
    for (const mutation of mutations) {
      const current = inventory.get(mutation.productId);
      const product = products.get(mutation.productId);
      const next: MarketInventoryRecord = {
        id: mutation.productId,
        providerId: current?.providerId || product?.providerId || '',
        productId: mutation.productId,
        stock: current?.stock ?? product?.stock ?? 0,
        reservedStock: (current?.reservedStock ?? 0) + mutation.quantity,
        updatedAtIso: stamp,
      };
      inventory.set(mutation.productId, next);
    }
    return { ok: true };
  }

  return {
    async listCategories() {
      return [...categories.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'es'));
    },
    async getCategory(id) {
      return categories.get(id) ?? null;
    },
    async upsertCategory(category) {
      categories.set(category.id, { ...category });
    },
    async listProviders() {
      return [...providers.values()];
    },
    async getProvider(id) {
      return providers.get(id) ?? null;
    },
    async upsertProvider(provider) {
      providers.set(provider.id, { ...provider, categories: [...provider.categories], species: [...provider.species] });
    },
    async listProducts() {
      return [...products.values()];
    },
    async getProduct(id) {
      return products.get(id) ?? null;
    },
    async upsertProduct(product) {
      products.set(product.id, {
        ...product,
        photoUrls: [...product.photoUrls],
        species: [...product.species],
      });
    },
    async getInventory(productId) {
      return inventory.get(productId) ?? null;
    },
    async upsertInventory(record) {
      inventory.set(record.productId, { ...record });
    },
    async listInventoryByProvider(providerId) {
      return [...inventory.values()].filter((item) => item.providerId === providerId);
    },
    async listInventory() {
      return [...inventory.values()].map((item) => ({ ...item }));
    },
    async listBrands() {
      return [...brands.values()].sort((a, b) => a.name.localeCompare(b.name, 'es'));
    },
    async getBrand(id) {
      const item = brands.get(id);
      return item ? { ...item } : null;
    },
    async upsertBrand(brand) {
      brands.set(brand.id, { ...brand });
    },
    async listReturns() {
      return [...returns.values()].map((item) => ({ ...item }));
    },
    async getReturn(id) {
      const item = returns.get(id);
      return item ? { ...item } : null;
    },
    async upsertReturn(record) {
      returns.set(record.id, { ...record });
    },
    async listReturnsByBuyer(buyerUid) {
      return [...returns.values()].filter((item) => item.buyerUid === buyerUid).map((item) => ({ ...item }));
    },
    async listServices() {
      return [...services.values()];
    },
    async getService(id) {
      return services.get(id) ?? null;
    },
    async upsertService(service) {
      services.set(service.id, { ...service, species: [...service.species] });
    },
    async appendAuditLog(log) {
      auditLogs.unshift({ ...log });
    },
    async listAuditLogs(limitCount = 100) {
      return auditLogs.slice(0, limitCount).map((log) => ({ ...log }));
    },
    async getCart(buyerUid) {
      const cart = carts.get(buyerUid);
      return cart ? { ...cart, items: cart.items.map((item) => ({ ...item })) } : null;
    },
    async upsertCart(cart) {
      carts.set(cart.buyerUid, { ...cart, items: cart.items.map((item) => ({ ...item })) });
    },
    async listPromotions() {
      return [...promotions.values()].map((item) => ({ ...item }));
    },
    async getPromotion(id) {
      const item = promotions.get(id);
      return item ? { ...item } : null;
    },
    async upsertPromotion(promotion) {
      promotions.set(promotion.id, { ...promotion });
    },
    async getOrder(id) {
      const order = orders.get(id);
      return order ? cloneOrder(order) : null;
    },
    async upsertOrder(order) {
      orders.set(order.id, cloneOrder(order));
    },
    async listParentOrdersByBuyer(buyerUid) {
      return [...orders.values()].filter((order) => order.kind === 'parent' && order.buyerUid === buyerUid).map(cloneOrder);
    },
    async listSubordersByProvider(providerId) {
      return [...orders.values()].filter((order) => order.kind === 'suborder' && order.providerId === providerId).map(cloneOrder);
    },
    async listParentOrders() {
      return [...orders.values()].filter((order) => order.kind === 'parent').map(cloneOrder);
    },
    async listExpiredPendingOrders(now) {
      return [...orders.values()]
        .filter((order) => order.kind === 'parent' && order.status === 'pendiente_pago' && order.expiresAtIso <= now)
        .map(cloneOrder);
    },
    async getIdempotency(id) {
      const item = idempotency.get(id);
      return item ? { ...item } : null;
    },
    async getShipment(id) {
      const item = shipments.get(id);
      return item ? { ...item } : null;
    },
    async upsertShipment(shipment) {
      shipments.set(shipment.id, { ...shipment });
    },
    async listShipmentsByProvider(providerId) {
      return [...shipments.values()].filter((item) => item.providerId === providerId).map((item) => ({ ...item }));
    },
    async listShipmentsByBuyer(buyerUid) {
      return [...shipments.values()].filter((item) => item.buyerUid === buyerUid).map((item) => ({ ...item }));
    },
    async listShipmentsByOrder(orderId) {
      return [...shipments.values()].filter((item) => item.orderId === orderId).map((item) => ({ ...item }));
    },
    async getPayment(id) {
      const item = payments.get(id);
      return item ? { ...item } : null;
    },
    async upsertPayment(payment) {
      payments.set(payment.id, { ...payment });
    },
    async listPayments() {
      return [...payments.values()].map((item) => ({ ...item }));
    },
    async getPaymentByOrder(orderId) {
      return [...payments.values()].find((item) => item.orderId === orderId) ?? null;
    },
    async getPaymentByReference(reference) {
      return [...payments.values()].find((item) => item.reference === reference) ?? null;
    },
    async getPaymentByTransactionId(transactionId) {
      if (!transactionId) return null;
      return [...payments.values()].find((item) => item.transactionId === transactionId) ?? null;
    },
    async hasProcessedPaymentEvent(eventId) {
      return processedEvents.has(eventId);
    },
    async markPaymentEventProcessed(eventId, paymentId) {
      processedEvents.set(eventId, paymentId);
    },
    async reserveInventory(mutations) {
      return withLock(() => applyReserve(mutations));
    },
    async releaseInventory(mutations) {
      await withLock(() => {
        const stamp = nowIso();
        for (const mutation of mutations) {
          const current = inventory.get(mutation.productId);
          if (!current) continue;
          inventory.set(mutation.productId, {
            ...current,
            reservedStock: Math.max(0, current.reservedStock - mutation.quantity),
            updatedAtIso: stamp,
          });
        }
      });
    },
    async commitInventory(mutations) {
      await withLock(() => {
        const stamp = nowIso();
        for (const mutation of mutations) {
          const current = inventory.get(mutation.productId);
          const product = products.get(mutation.productId);
          if (current) {
            const nextStock = Math.max(0, current.stock - mutation.quantity);
            inventory.set(mutation.productId, {
              ...current,
              stock: nextStock,
              reservedStock: Math.max(0, current.reservedStock - mutation.quantity),
              updatedAtIso: stamp,
            });
            if (product) products.set(product.id, { ...product, stock: nextStock, updatedAtIso: stamp });
          }
        }
      });
    },
    async createCheckoutAtomically(write) {
      return withLock(() => {
        const existing = idempotency.get(write.idempotency.id);
        if (existing) return { ok: false as const, error: 'IDEMPOTENT_REPLAY', existingOrderId: existing.orderId };
        const reserved = applyReserve(write.reservations);
        if (!reserved.ok) return reserved;
        orders.set(write.order.id, cloneOrder(write.order));
        for (const suborder of write.suborders) orders.set(suborder.id, cloneOrder(suborder));
        for (const shipment of write.shipments) shipments.set(shipment.id, { ...shipment });
        carts.set(write.cart.buyerUid, { ...write.cart, items: write.cart.items.map((item) => ({ ...item })) });
        idempotency.set(write.idempotency.id, { ...write.idempotency });
        return { ok: true as const };
      });
    },
    async saveMedia(path, buffer, contentType) {
      media.set(path, { buffer: Buffer.from(buffer), contentType });
    },
    async readMedia(path) {
      const item = media.get(path);
      return item ? { buffer: Buffer.from(item.buffer), contentType: item.contentType } : null;
    },
    async listSubscriptions() {
      return [...subscriptions.values()].map((item) => ({ ...item }));
    },
    async listSubscriptionsByBuyer(buyerUid) {
      return [...subscriptions.values()].filter((item) => item.buyerUid === buyerUid).map((item) => ({ ...item }));
    },
    async getSubscription(id) {
      const item = subscriptions.get(id);
      return item ? { ...item } : null;
    },
    async upsertSubscription(subscription) {
      subscriptions.set(subscription.id, { ...subscription });
    },
    async listRemindersByBuyer(buyerUid) {
      return [...reminders.values()].filter((item) => item.buyerUid === buyerUid).map((item) => ({ ...item }));
    },
    async getReminder(id) {
      const item = reminders.get(id);
      return item ? { ...item } : null;
    },
    async upsertReminder(reminder) {
      reminders.set(reminder.id, { ...reminder });
    },
    async getRewardAccount(buyerUid) {
      const item = rewards.get(buyerUid);
      return item ? { ...item } : null;
    },
    async upsertRewardAccount(account) {
      rewards.set(account.buyerUid, { ...account });
    },
    async appendRewardLedger(entry) {
      rewardLedger.unshift({ ...entry });
    },
    async listRewardLedgerByBuyer(buyerUid) {
      return rewardLedger.filter((item) => item.buyerUid === buyerUid).map((item) => ({ ...item }));
    },
    async listNotificationsByBuyer(buyerUid) {
      return [...notifications.values()]
        .filter((item) => item.buyerUid === buyerUid)
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
        .map((item) => ({ ...item }));
    },
    async upsertNotification(notification) {
      notifications.set(notification.id, { ...notification });
    },
    async getShippingConfig(providerId) {
      const item = shippingConfigs.get(providerId);
      return item ? { ...item, carriers: [...item.carriers] } : null;
    },
    async listShippingConfigs() {
      return [...shippingConfigs.values()].map((item) => ({ ...item, carriers: [...item.carriers] }));
    },
    async upsertShippingConfig(config) {
      shippingConfigs.set(config.providerId, { ...config, carriers: [...config.carriers] });
    },
    async listTrustAlerts() {
      return [...trustAlerts.values()].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)).map((item) => ({ ...item }));
    },
    async getTrustAlert(id) {
      const item = trustAlerts.get(id);
      return item ? { ...item } : null;
    },
    async upsertTrustAlert(alert) {
      trustAlerts.set(alert.id, { ...alert });
    },
    async getInvoice(id) {
      const item = invoices.get(id);
      return item ? cloneInvoice(item) : null;
    },
    async upsertInvoice(invoice) {
      invoices.set(invoice.id, cloneInvoice(invoice));
    },
    async listInvoicesByIssuer(issuerUid) {
      return [...invoices.values()]
        .filter((item) => item.issuerUid === issuerUid)
        .sort((a, b) => b.issuedAtIso.localeCompare(a.issuedAtIso))
        .map(cloneInvoice);
    },
    async listInvoicesByBuyer(buyerUid) {
      return [...invoices.values()]
        .filter((item) => item.buyerUid === buyerUid)
        .sort((a, b) => b.issuedAtIso.localeCompare(a.issuedAtIso))
        .map(cloneInvoice);
    },
    async findInvoiceBySource(issuerUid, sourceType, sourceId) {
      const item = [...invoices.values()].find(
        (entry) => entry.issuerUid === issuerUid && entry.sourceType === sourceType && entry.sourceId === sourceId && entry.status !== 'anulada'
      );
      return item ? cloneInvoice(item) : null;
    },
    async countInvoicesByIssuer(issuerUid) {
      return [...invoices.values()].filter((item) => item.issuerUid === issuerUid).length;
    },
  };
}

export function newMarketId(prefix: string): string {
  // Cryptographic randomness: these ids include the public store identifier,
  // which must be opaque and unguessable. Format stays prefix_timestamp_rand.
  const bytes = new Uint8Array(12);
  globalThis.crypto.getRandomValues(bytes);
  const rand = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 128);
}

export function idempotencyDocId(buyerUid: string, key: string): string {
  const safeKey = key.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
  return `idemp_${buyerUid}_${safeKey}`.slice(0, 128);
}
