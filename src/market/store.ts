import {
  DEFAULT_MARKET_CATEGORIES,
  type MarketAuditLogRecord,
  type MarketCategoryRecord,
  type MarketInventoryRecord,
  type MarketProductRecord,
  type MarketProviderRecord,
  type MarketServiceRecord,
} from './types.ts';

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
  listServices(): Promise<MarketServiceRecord[]>;
  getService(id: string): Promise<MarketServiceRecord | null>;
  upsertService(service: MarketServiceRecord): Promise<void>;
  appendAuditLog(log: MarketAuditLogRecord): Promise<void>;
  listAuditLogs(limitCount?: number): Promise<MarketAuditLogRecord[]>;
  saveMedia?(path: string, buffer: Buffer, contentType: string): Promise<void>;
  readMedia?(path: string): Promise<{ buffer: Buffer; contentType: string } | null>;
}

function nowIso(): string {
  return new Date().toISOString();
}

export function createMemoryMarketStore(seedDefaults = true): MarketStore {
  const categories = new Map<string, MarketCategoryRecord>();
  const providers = new Map<string, MarketProviderRecord>();
  const products = new Map<string, MarketProductRecord>();
  const inventory = new Map<string, MarketInventoryRecord>();
  const services = new Map<string, MarketServiceRecord>();
  const auditLogs: MarketAuditLogRecord[] = [];
  const media = new Map<string, { buffer: Buffer; contentType: string }>();

  if (seedDefaults) {
    const stamp = nowIso();
    for (const category of DEFAULT_MARKET_CATEGORIES) {
      categories.set(category.id, { ...category, createdAtIso: stamp, updatedAtIso: stamp });
    }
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
    async saveMedia(path, buffer, contentType) {
      media.set(path, { buffer: Buffer.from(buffer), contentType });
    },
    async readMedia(path) {
      const item = media.get(path);
      return item ? { buffer: Buffer.from(item.buffer), contentType: item.contentType } : null;
    },
  };
}

export function newMarketId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.slice(0, 128);
}
