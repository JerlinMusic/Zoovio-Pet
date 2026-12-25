import fs from 'node:fs';
import { getAdminFirestore, getAdminStorageBucket } from '../lib/firebaseAdmin.ts';
import { MARKET_COLLECTIONS, type MarketAuditLogRecord, type MarketCategoryRecord, type MarketInventoryRecord, type MarketProductRecord, type MarketProviderRecord, type MarketServiceRecord } from './types.ts';
import { createMemoryMarketStore, type MarketStore } from './store.ts';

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
      return snap.docs.map((doc) => mapProvider(doc.id, doc.data() as Record<string, unknown>));
    },
    async getProvider(id) {
      const snap = await db().collection(MARKET_COLLECTIONS.providers).doc(id).get();
      return snap.exists ? mapProvider(snap.id, (snap.data() || {}) as Record<string, unknown>) : null;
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

export function canUseAdminFirestore(): boolean {
  if (process.env.FIRESTORE_EMULATOR_HOST) return true;
  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (credentialsPath && fs.existsSync(credentialsPath)) return true;
  return process.env.NODE_ENV === 'production';
}

export function createRuntimeMarketStore(): MarketStore {
  if (canUseAdminFirestore()) return createFirestoreMarketStore();
  console.warn(JSON.stringify({
    scope: 'market/store',
    mode: 'memory',
    reason: 'Admin Firestore credentials are not configured in this environment',
  }));
  return createMemoryMarketStore(true);
}

export async function isMarketAdminAccount(uid: string, email: string | undefined, emailVerified: boolean): Promise<boolean> {
  if (emailVerified && (email || '').trim().toLowerCase() === 'jerlinmurillomoreno@gmail.com') {
    return true;
  }
  if (!canUseAdminFirestore()) return false;
  const snap = await getAdminFirestore().collection('admins').doc(uid).get();
  return snap.exists;
}
