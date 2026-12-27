import busboy from 'busboy';
import express from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { requireAdmittedFirebaseSession } from '../lib/firebaseSession.ts';
import { filterCatalogProducts, getRelatedProducts, isBrandPubliclyVisible, listCatalogBrands, mergeCatalogBrandNames } from './catalog.ts';
import { registerMarketAdminOpsRoutes } from './adminRoutes.ts';
import { filterAuditLogs } from './adminOps.ts';
import { buildMarketSuggestions } from './predictiveSearch.ts';
import {
  addCartItem,
  applyCartCoupon,
  cancelOrExpireOrder,
  checkoutCart,
  expireStaleOrders,
  getOrCreateCart,
  initOrderPayment,
  loadPromotions,
  processPaymentWebhook,
  providerSalesStats,
  quoteBuyerCart,
  requestPaymentRefund,
  updateCartItem,
} from './commerce.ts';
import { registerMarketAiRoutes, type MarketAiJsonGenerator } from './aiRoutes.ts';
import { publicStoreIdsByProviderId, toBuyerCart, toBuyerOrder, toBuyerOrderBundle, toBuyerQuote } from './buyerDto.ts';
import { registerMarketFase4Routes } from './fase4Routes.ts';
import { notifyShipmentChange } from './logistics.ts';
import { isMarketAdminAccount, MARKET_PERSISTENCE_UNAVAILABLE, resolveClinicInvoiceContext, type ClinicInvoiceContext } from './firestoreStore.ts';
import { annulInvoice, buildClinicInvoice, buildStoreInvoice, filterInvoicesByBogotaMonth, INVOICE_LEGAL_NOTICE, markInvoicePaid, summarizeInvoices, toInvoiceDto } from './invoices.ts';
import { availableStock } from './pricing.ts';
import { readWompiConfig, type WompiEventPayload } from './payments.ts';
import { newMarketId, type MarketStore } from './store.ts';
import {
  DEFAULT_MARKET_CATEGORIES,
  toPublicProvider,
  type MarketAuditLogRecord,
  type MarketCatalogQuery,
  type MarketOrderRecord,
  type MarketProductRecord,
  type MarketProductPublic,
  type MarketPromotionRecord,
  type MarketProviderRecord,
  type MarketServiceRecord,
  type MarketShipmentRecord,
} from './types.ts';
import {
  isMarketId,
  isProviderStatus,
  isPublicationStatus,
  parsePositiveInt,
  sanitizeMarketText,
  validateCategoryInput,
  validateProductInput,
  validateProviderApplication,
  validateServiceInput,
  validateStock,
  validateUploadedPhoto,
} from './validation.ts';

export interface MarketApiRouterDeps {
  store: MarketStore;
  persistenceAvailable?: boolean;
  requireSession?: (authHeader: string | undefined) => Promise<DecodedIdToken>;
  isAdminAccount?: (uid: string, email: string | undefined, emailVerified: boolean) => Promise<boolean>;
  checkRateLimit?: (bucketKey: string, maxRequests: number, windowMs: number) => boolean;
  generateMarketAiJson?: MarketAiJsonGenerator;
  resolveClinicInvoiceContext?: (uid: string, appointmentId: string) => Promise<ClinicInvoiceContext | null>;
}

const MARKET_UNAVAILABLE_BODY = {
  error: 'Zoovio Market no está disponible temporalmente.',
  code: MARKET_PERSISTENCE_UNAVAILABLE,
};

interface AuthedMarketRequest extends express.Request {
  marketUser?: DecodedIdToken;
}

function nowIso(): string {
  return new Date().toISOString();
}

function readQuery(req: express.Request): MarketCatalogQuery {
  const minPriceCop = parsePositiveInt(req.query.minPriceCop);
  const maxPriceCop = parsePositiveInt(req.query.maxPriceCop);
  return {
    q: sanitizeMarketText(req.query.q, 80),
    categoryId: sanitizeMarketText(req.query.categoryId, 128),
    subcategory: sanitizeMarketText(req.query.subcategory, 80),
    species: sanitizeMarketText(req.query.species, 24) as MarketCatalogQuery['species'],
    brand: sanitizeMarketText(req.query.brand, 80),
    minPriceCop: minPriceCop ?? undefined,
    maxPriceCop: maxPriceCop ?? undefined,
    featured: req.query.featured === '1' || req.query.featured === 'true',
  };
}

async function writeAudit(
  store: MarketStore,
  entry: Omit<MarketAuditLogRecord, 'id' | 'createdAtIso'>
): Promise<void> {
  await store.appendAuditLog({
    ...entry,
    id: newMarketId('mktlog'),
    createdAtIso: nowIso(),
  });
}

function parseMultipartPhoto(req: express.Request): Promise<{ buffer: Buffer; mime: string; fileName: string }> {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '');
    if (!contentType.toLowerCase().includes('multipart/form-data')) {
      reject(new Error('INVALID_MULTIPART'));
      return;
    }
    const bb = busboy({
      headers: req.headers,
      limits: { files: 1, fileSize: 2 * 1024 * 1024 + 1 },
    });
    let settled = false;
    const fail = (error: Error) => {
      if (!settled) {
        settled = true;
        reject(error);
      }
    };
    bb.on('file', (_name, stream, info) => {
      const chunks: Buffer[] = [];
      let size = 0;
      stream.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) {
          stream.resume();
          fail(new Error('FILE_TOO_LARGE'));
          return;
        }
        chunks.push(chunk);
      });
      stream.on('limit', () => fail(new Error('FILE_TOO_LARGE')));
      stream.on('end', () => {
        if (settled) return;
        settled = true;
        resolve({
          buffer: Buffer.concat(chunks),
          mime: info.mimeType || '',
          fileName: info.filename || 'photo',
        });
      });
    });
    bb.on('error', (err) => fail(err instanceof Error ? err : new Error('UPLOAD_FAILED')));
    bb.on('finish', () => {
      if (!settled) fail(new Error('FILE_REQUIRED'));
    });
    req.pipe(bb);
  });
}

function asyncHandler(
  handler: (req: express.Request, res: express.Response) => Promise<void>
): express.RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

export function createMarketApiRouter(deps: MarketApiRouterDeps): express.Router {
  const router = express.Router();
  for (const method of ['get', 'post', 'patch'] as const) {
    const original = router[method].bind(router);
    router[method] = ((path: string, handler: express.RequestHandler) =>
      original(path, (req, res, next) => {
        void Promise.resolve(handler(req, res, next)).catch(next);
      })) as typeof router.get;
  }
  if (deps.persistenceAvailable === false) {
    router.use((_req, res) => {
      res.status(503).json(MARKET_UNAVAILABLE_BODY);
    });
    return router;
  }
  const requireSession = deps.requireSession ?? requireAdmittedFirebaseSession;
  const isAdminAccount = deps.isAdminAccount ?? isMarketAdminAccount;
  const checkRateLimit = deps.checkRateLimit ?? (() => true);
  const clinicInvoiceContext = deps.resolveClinicInvoiceContext ?? resolveClinicInvoiceContext;

  async function requireUser(req: AuthedMarketRequest, res: express.Response): Promise<DecodedIdToken | null> {
    try {
      const user = await requireSession(req.headers.authorization);
      req.marketUser = user;
      return user;
    } catch (error) {
      const code = error instanceof Error ? error.message : 'INVALID_SESSION';
      if (code === 'ADMISSION_REQUIRED') {
        res.status(403).json({ error: 'Forbidden: Pilot admission required' });
        return null;
      }
      if (code === 'UNVERIFIED_ACCOUNT') {
        res.status(403).json({ error: 'Forbidden: Verified email or phone required' });
        return null;
      }
      res.status(401).json({ error: 'Unauthorized: Invalid token' });
      return null;
    }
  }

  async function requireAdmin(req: AuthedMarketRequest, res: express.Response): Promise<DecodedIdToken | null> {
    const user = await requireUser(req, res);
    if (!user) return null;
    const allowed = await isAdminAccount(user.uid, user.email, user.email_verified === true);
    if (!allowed) {
      res.status(403).json({ error: 'Forbidden: Admin privileges required' });
      return null;
    }
    return user;
  }

  async function requireApprovedProvider(
    req: AuthedMarketRequest,
    res: express.Response
  ): Promise<{ user: DecodedIdToken; provider: MarketProviderRecord } | null> {
    const user = await requireUser(req, res);
    if (!user) return null;
    const provider = await deps.store.getProvider(user.uid);
    if (!provider || provider.ownerUid !== user.uid) {
      res.status(403).json({ error: 'Forbidden: Provider registration required' });
      return null;
    }
    if (provider.status !== 'aprobado') {
      res.status(403).json({ error: 'Forbidden: Only approved providers can publish or sell products' });
      return null;
    }
    return { user, provider };
  }

  async function loadCatalogContext() {
    const [products, providers] = await Promise.all([deps.store.listProducts(), deps.store.listProviders()]);
    const providersById = new Map(providers.map((provider) => [provider.id, provider]));
    return { products, providers, providersById };
  }

  function toPublicProduct(product: MarketProductPublic, provider: MarketProviderRecord): MarketProductPublic {
    if (!provider.publicStoreId) throw new Error('Provider is missing its public store identifier');
    const internalPrefix = `/api/market/media/${provider.id}/`;
    const publicPrefix = `/api/market/media/${provider.publicStoreId}/`;
    return {
      id: product.id, providerId: provider.publicStoreId, name: product.name, description: product.description,
      // Drop legacy media paths that do not belong to this provider instead
      // of republishing another store's internal id.
      photoUrls: product.photoUrls
        .filter((url) => !url.startsWith('/api/market/media/') || url.startsWith(internalPrefix) || url.startsWith(publicPrefix))
        .map((url) => url.replaceAll(internalPrefix, publicPrefix)),
      categoryId: product.categoryId, subcategory: product.subcategory, brand: product.brand,
      priceCop: product.priceCop, stock: product.stock, species: [...product.species],
      publicationStatus: product.publicationStatus, featured: product.featured,
      createdAtIso: product.createdAtIso, updatedAtIso: product.updatedAtIso,
    };
  }

  router.get('/categories', asyncHandler(async (_req, res) => {
    try {
      const stored = (await deps.store.listCategories()).filter((category) => category.active);
      const categories = stored.length > 0
        ? stored
        : DEFAULT_MARKET_CATEGORIES.filter((category) => category.active).map((category) => ({
            ...category,
            createdAtIso: '',
            updatedAtIso: '',
          }));
      res.json({ categories });
    } catch {
      res.json({
        categories: DEFAULT_MARKET_CATEGORIES.filter((category) => category.active).map((category) => ({
          ...category,
          createdAtIso: '',
          updatedAtIso: '',
        })),
        degraded: true,
      });
    }
  }));

  router.get('/products', asyncHandler(async (req, res) => {
    try {
      const { products, providersById } = await loadCatalogContext();
      const withAvailability = await Promise.all(
        products.map(async (product) => {
          const inventory = await deps.store.getInventory(product.id);
          const stock = availableStock(inventory?.stock ?? product.stock, inventory?.reservedStock ?? 0);
          return { ...product, stock };
        })
      );
      const managedBrands = await deps.store.listBrands();
      const visible = withAvailability.filter((product) => isBrandPubliclyVisible(product.brand, managedBrands));
      const filtered = filterCatalogProducts(visible, providersById, readQuery(req));
      const publicProviders = [...providersById.values()]
        .filter((provider) => provider.status === 'aprobado')
        .map(toPublicProvider);
      const publicProducts = filtered.map((product) => {
        const provider = providersById.get(product.providerId);
        if (!provider) throw new Error('Catalog product provider not found');
        return toPublicProduct(product, provider);
      });
      res.json({
        products: publicProducts,
        providers: publicProviders,
        brands: mergeCatalogBrandNames(listCatalogBrands(filtered), managedBrands),
      });
    } catch {
      res.json({ products: [], providers: [], brands: [], degraded: true });
    }
  }));

  router.get('/suggest', asyncHandler(async (req, res) => {
    try {
      const q = sanitizeMarketText(req.query.q, 80);
      const { products, providersById } = await loadCatalogContext();
      const [categories, managedBrands] = await Promise.all([deps.store.listCategories(), deps.store.listBrands()]);
      const publicProducts = filterCatalogProducts(
        products.filter((product) => isBrandPubliclyVisible(product.brand, managedBrands)),
        providersById,
        {}
      );
      const brands = mergeCatalogBrandNames(listCatalogBrands(publicProducts), managedBrands);
      const suggestions = buildMarketSuggestions({
        query: q,
        products: publicProducts,
        categories: categories.filter((category) => category.active),
        brands,
        providers: [...providersById.values()]
          .filter((provider) => provider.status === 'aprobado')
          .map((provider) => ({ id: provider.publicStoreId || '', commercialName: provider.commercialName })),
      });
      res.json({ suggestions, source: 'catalog' });
    } catch {
      res.json({ suggestions: [], source: 'catalog', degraded: true });
    }
  }));

  router.get('/brands', asyncHandler(async (_req, res) => {
    try {
      const [products, managedBrands] = await Promise.all([deps.store.listProducts(), deps.store.listBrands()]);
      res.json({
        brands: managedBrands.filter((brand) => brand.active),
        names: mergeCatalogBrandNames(listCatalogBrands(products), managedBrands),
      });
    } catch {
      res.json({ brands: [], names: [], degraded: true });
    }
  }));

  router.get('/products/:productId', async (req, res) => {
    try {
      const productId = sanitizeMarketText(req.params.productId, 128);
      if (!isMarketId(productId)) {
        res.status(400).json({ error: 'Invalid product id' });
        return;
      }
      const product = await deps.store.getProduct(productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const provider = await deps.store.getProvider(product.providerId);
      const isOwner = false;
      if (product.publicationStatus !== 'publicado' || provider?.status !== 'aprobado') {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const { products, providersById } = await loadCatalogContext();
      const catalog = filterCatalogProducts(products, providersById, {});
      if (!provider) throw new Error('Product provider not found');
      res.json({
        product: toPublicProduct(product, provider),
        provider: toPublicProvider(provider),
        related: getRelatedProducts(product, catalog).map((item) => {
          const relatedProvider = providersById.get(item.providerId);
          if (!relatedProvider) throw new Error('Related product provider not found');
          return toPublicProduct(item, relatedProvider);
        }),
        viewerIsOwner: isOwner,
      });
    } catch {
      res.status(503).json({ error: 'Market catalog is temporarily unavailable' });
    }
  });

  router.get('/providers/public', async (_req, res) => {
    try {
      const providers = (await deps.store.listProviders())
        .filter((provider) => provider.status === 'aprobado')
        .map(toPublicProvider);
      res.json({ providers });
    } catch {
      res.status(503).json({ error: 'Market catalog is temporarily unavailable' });
    }
  });

  router.get('/media/:providerId/:productId/:fileName', async (req, res) => {
    try {
      const publicStoreId = sanitizeMarketText(req.params.providerId, 128);
      const productId = sanitizeMarketText(req.params.productId, 128);
      const fileName = sanitizeMarketText(req.params.fileName, 160);
      if (!isMarketId(publicStoreId) || !isMarketId(productId) || !fileName || fileName.includes('..')) {
        res.status(400).json({ error: 'Invalid media path' });
        return;
      }
      const provider = (await deps.store.listProviders()).find((item) => item.publicStoreId === publicStoreId && item.status === 'aprobado');
      if (!provider) { res.status(404).json({ error: 'Media not found' }); return; }
      const product = await deps.store.getProduct(productId);
      if (!product || product.providerId !== provider.id || product.publicationStatus !== 'publicado') {
        res.status(404).json({ error: 'Media not found' });
        return;
      }
      if (!deps.store.readMedia) {
        res.status(404).json({ error: 'Media not found' });
        return;
      }
      const media = await deps.store.readMedia(`marketProducts/${provider.id}/${productId}/${fileName}`);
      if (!media) {
        res.status(404).json({ error: 'Media not found' });
        return;
      }
      res.setHeader('Content-Type', media.contentType);
      res.setHeader('Cache-Control', 'public, max-age=300');
      res.send(media.buffer);
    } catch {
      res.status(503).json({ error: 'Market media is temporarily unavailable' });
    }
  });

  router.get('/providers/me', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!checkRateLimit(`market-me:${user.uid}`, 60, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    try {
      const provider = await deps.store.getProvider(user.uid);
      res.json({ provider });
    } catch {
      res.status(503).json({ error: 'Market provider profile is temporarily unavailable' });
    }
  });

  router.post('/providers/apply', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!checkRateLimit(`market-apply:${user.uid}`, 8, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    const parsed = validateProviderApplication((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const existing = await deps.store.getProvider(user.uid);
      if (existing && existing.status === 'aprobado') {
        res.status(409).json({ error: 'Approved providers cannot resubmit the application' });
        return;
      }
      if (existing && existing.status === 'pendiente_revision') {
        res.status(409).json({ error: 'An application is already pending review' });
        return;
      }
      const stamp = nowIso();
      const provider: MarketProviderRecord = {
        id: user.uid,
        publicStoreId: existing?.publicStoreId || newMarketId('store'),
        ownerUid: user.uid,
        ...parsed,
        status: 'pendiente_revision',
        reviewedByUid: existing?.reviewedByUid || '',
        reviewNotes: existing?.reviewNotes || '',
        createdAtIso: existing?.createdAtIso || stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertProvider(provider);
      await writeAudit(deps.store, {
        actorUid: user.uid,
        actorRole: 'provider',
        action: existing ? 'provider_resubmitted' : 'provider_applied',
        targetType: 'market_providers',
        targetId: provider.id,
        details: provider.commercialName,
      });
      res.status(existing ? 200 : 201).json({ provider });
    } catch {
      res.status(503).json({ error: 'Market provider application is temporarily unavailable' });
    }
  });

  router.patch('/providers/me', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const parsed = validateProviderApplication((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const existing = await deps.store.getProvider(user.uid);
      if (!existing || existing.ownerUid !== user.uid) {
        res.status(404).json({ error: 'Provider profile not found' });
        return;
      }
      if (existing.status === 'rechazado') {
        res.status(403).json({ error: 'Rejected applications must be resubmitted through the application flow' });
        return;
      }
      const nextStatus = existing.status === 'observado' ? 'pendiente_revision' : existing.status;
      const provider: MarketProviderRecord = {
        ...existing,
        ...parsed,
        id: existing.id,
        ownerUid: existing.ownerUid,
        status: nextStatus,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertProvider(provider);
      await writeAudit(deps.store, {
        actorUid: user.uid,
        actorRole: 'provider',
        action: 'provider_profile_updated',
        targetType: 'market_providers',
        targetId: provider.id,
        details: provider.commercialName,
      });
      res.json({ provider });
    } catch {
      res.status(503).json({ error: 'Market provider profile is temporarily unavailable' });
    }
  });

  router.get('/provider/products', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      const products = (await deps.store.listProducts()).filter((product) => product.providerId === scoped.provider.id);
      const inventory = await deps.store.listInventoryByProvider(scoped.provider.id);
      res.json({ products, inventory });
    } catch {
      res.status(503).json({ error: 'Provider catalog is temporarily unavailable' });
    }
  });

  router.post('/provider/products', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const parsed = validateProductInput((req.body || {}) as Record<string, unknown>, [scoped.provider.id, scoped.provider.publicStoreId || '']);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const category = await deps.store.getCategory(parsed.categoryId);
      const fallbackCategory = DEFAULT_MARKET_CATEGORIES.find((item) => item.id === parsed.categoryId && item.active);
      if ((!category || !category.active) && !fallbackCategory) {
        res.status(400).json({ error: 'La categoría seleccionada no está disponible.' });
        return;
      }
      const stamp = nowIso();
      const product: MarketProductRecord = {
        id: newMarketId('mktprd'),
        providerId: scoped.provider.id,
        name: parsed.name,
        description: parsed.description,
        photoUrls: parsed.photoUrls || [],
        categoryId: parsed.categoryId,
        subcategory: parsed.subcategory,
        brand: parsed.brand,
        priceCop: parsed.priceCop,
        stock: parsed.stock,
        species: parsed.species,
        publicationStatus: parsed.publicationIntent === 'borrador' ? 'borrador' : 'pendiente_revision',
        featured: false,
        reviewedByUid: '',
        reviewNotes: '',
        createdAtIso: stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertProduct(product);
      await deps.store.upsertInventory({
        id: product.id,
        providerId: product.providerId,
        productId: product.id,
        stock: product.stock,
        reservedStock: 0,
        updatedAtIso: stamp,
      });
      await writeAudit(deps.store, {
        actorUid: scoped.user.uid,
        actorRole: 'provider',
        action: 'product_created',
        targetType: 'market_products',
        targetId: product.id,
        details: product.name,
      });
      res.status(201).json({ product });
    } catch {
      res.status(503).json({ error: 'Provider product could not be created' });
    }
  });

  router.patch('/provider/products/:productId', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    if (!isMarketId(productId)) {
      res.status(400).json({ error: 'Invalid product id' });
      return;
    }
    const parsed = validateProductInput((req.body || {}) as Record<string, unknown>, [scoped.provider.id, scoped.provider.publicStoreId || '']);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const existing = await deps.store.getProduct(productId);
      if (!existing || existing.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const product: MarketProductRecord = {
        ...existing,
        name: parsed.name,
        description: parsed.description,
        photoUrls: parsed.photoUrls || existing.photoUrls,
        categoryId: parsed.categoryId,
        subcategory: parsed.subcategory,
        brand: parsed.brand,
        priceCop: parsed.priceCop,
        stock: parsed.stock,
        species: parsed.species,
        publicationStatus: existing.publicationStatus === 'publicado' ? 'pendiente_revision' : existing.publicationStatus,
        featured: existing.featured,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertProduct(product);
      const inventory = await deps.store.getInventory(product.id);
      await deps.store.upsertInventory({
        id: product.id,
        providerId: product.providerId,
        productId: product.id,
        stock: product.stock,
        reservedStock: inventory?.reservedStock || 0,
        updatedAtIso: product.updatedAtIso,
      });
      await writeAudit(deps.store, {
        actorUid: scoped.user.uid,
        actorRole: 'provider',
        action: 'product_updated',
        targetType: 'market_products',
        targetId: product.id,
        details: product.name,
      });
      res.json({ product });
    } catch {
      res.status(503).json({ error: 'Provider product could not be updated' });
    }
  });

  router.patch('/provider/products/:productId/stock', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    const stock = validateStock((req.body || {}).stock);
    if (!isMarketId(productId) || stock == null) {
      res.status(400).json({ error: 'Invalid stock update' });
      return;
    }
    try {
      const existing = await deps.store.getProduct(productId);
      if (!existing || existing.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const stamp = nowIso();
      const inventory = await deps.store.getInventory(existing.id);
      if (stock < (inventory?.reservedStock || 0)) {
        res.status(409).json({ error: 'El stock no puede ser menor que las unidades reservadas en pedidos pendientes.' });
        return;
      }
      const product = { ...existing, stock, updatedAtIso: stamp };
      await deps.store.upsertProduct(product);
      await deps.store.upsertInventory({
        id: product.id,
        providerId: product.providerId,
        productId: product.id,
        stock,
        reservedStock: inventory?.reservedStock || 0,
        updatedAtIso: stamp,
      });
      res.json({ product });
    } catch {
      res.status(503).json({ error: 'Inventory could not be updated' });
    }
  });

  router.post('/provider/products/:productId/photos', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    if (!isMarketId(productId)) {
      res.status(400).json({ error: 'Invalid product id' });
      return;
    }
    try {
      const existing = await deps.store.getProduct(productId);
      if (!existing || existing.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      if (existing.photoUrls.length >= 4) {
        res.status(400).json({ error: 'Cada producto admite máximo 4 fotografías.' });
        return;
      }
      const upload = await parseMultipartPhoto(req);
      const validated = validateUploadedPhoto({
        buffer: upload.buffer,
        declaredMime: upload.mime,
        fileName: upload.fileName,
      });
      if ('error' in validated) {
        res.status(400).json({ error: validated.error });
        return;
      }
      if (!deps.store.saveMedia) {
        res.status(503).json({ error: 'Media storage is unavailable' });
        return;
      }
      const fileName = `${newMarketId('img')}.${validated.extension}`;
      const storagePath = `marketProducts/${scoped.provider.id}/${productId}/${fileName}`;
      await deps.store.saveMedia(storagePath, upload.buffer, validated.mime);
      const photoUrl = `/api/market/media/${scoped.provider.id}/${productId}/${fileName}`;
      const product = {
        ...existing,
        photoUrls: [...existing.photoUrls, photoUrl],
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertProduct(product);
      res.status(201).json({ product, photoUrl });
    } catch (error) {
      const code = error instanceof Error ? error.message : '';
      if (code === 'FILE_TOO_LARGE') {
        res.status(413).json({ error: 'La fotografía supera el máximo de 2 MB.' });
        return;
      }
      if (code === 'FILE_REQUIRED' || code === 'INVALID_MULTIPART') {
        res.status(400).json({ error: 'Adjunta una fotografía JPEG, PNG o WebP.' });
        return;
      }
      res.status(503).json({ error: 'Photo upload is temporarily unavailable' });
    }
  });

  router.patch('/provider/products/:productId/publication', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    const action = sanitizeMarketText((req.body || {}).action, 24);
    if (!isMarketId(productId) || !['borrador', 'publicar', 'pausar'].includes(action)) {
      res.status(400).json({ error: 'Invalid publication action' });
      return;
    }
    try {
      const existing = await deps.store.getProduct(productId);
      if (!existing || existing.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const publicationStatus =
        action === 'borrador' ? 'borrador' as const : action === 'pausar' ? 'pausado' as const : 'pendiente_revision' as const;
      const product = { ...existing, publicationStatus, featured: false, updatedAtIso: nowIso() };
      await deps.store.upsertProduct(product);
      await writeAudit(deps.store, {
        actorUid: scoped.user.uid,
        actorRole: 'provider',
        action: `product_${publicationStatus}`,
        targetType: 'market_products',
        targetId: product.id,
        details: product.name,
      });
      res.json({ product });
    } catch {
      res.status(503).json({ error: 'Product publication could not be updated' });
    }
  });

  router.get('/services', async (_req, res) => {
    try {
      const [services, providers] = await Promise.all([deps.store.listServices(), deps.store.listProviders()]);
      const approved = new Set(providers.filter((provider) => provider.status === 'aprobado').map((provider) => provider.id));
      const providersById = new Map(providers.map((provider) => [provider.id, provider]));
      const publicServices = services.filter((service) => service.publicationStatus === 'publicado' && approved.has(service.providerId)).map((service) => {
        const provider = providersById.get(service.providerId);
        if (!provider?.publicStoreId) throw new Error('Service provider is missing public identifier');
        return { id: service.id, providerId: provider.publicStoreId, name: service.name, description: service.description, categoryId: service.categoryId, priceCop: service.priceCop, durationLabel: service.durationLabel, species: [...service.species], publicationStatus: service.publicationStatus, createdAtIso: service.createdAtIso, updatedAtIso: service.updatedAtIso };
      });
      res.json({ services: publicServices });
    } catch {
      res.json({ services: [], degraded: true });
    }
  });

  router.get('/provider/services', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      const services = (await deps.store.listServices()).filter((service) => service.providerId === scoped.provider.id);
      res.json({ services });
    } catch {
      res.status(503).json({ error: 'Provider services are temporarily unavailable' });
    }
  });

  router.post('/provider/services', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const parsed = validateServiceInput((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const stamp = nowIso();
      const service: MarketServiceRecord = {
        id: newMarketId('mktsvc'),
        providerId: scoped.provider.id,
        name: parsed.name,
        description: parsed.description,
        categoryId: parsed.categoryId,
        priceCop: parsed.priceCop,
        durationLabel: parsed.durationLabel,
        species: parsed.species,
        publicationStatus: parsed.publicationIntent === 'borrador' ? 'borrador' : 'pendiente_revision',
        reviewedByUid: '',
        reviewNotes: '',
        createdAtIso: stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertService(service);
      await writeAudit(deps.store, {
        actorUid: scoped.user.uid,
        actorRole: 'provider',
        action: 'service_created',
        targetType: 'market_services',
        targetId: service.id,
        details: service.name,
      });
      res.status(201).json({ service });
    } catch {
      res.status(503).json({ error: 'Service could not be created' });
    }
  });

  router.patch('/provider/services/:serviceId', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const serviceId = sanitizeMarketText(req.params.serviceId, 128);
    const parsed = validateServiceInput((req.body || {}) as Record<string, unknown>);
    if (!isMarketId(serviceId) || 'error' in parsed) {
      res.status(400).json({ error: 'error' in parsed ? parsed.error : 'Invalid service id' });
      return;
    }
    try {
      const existing = await deps.store.getService(serviceId);
      if (!existing || existing.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Service not found' });
        return;
      }
      const service: MarketServiceRecord = {
        ...existing,
        name: parsed.name,
        description: parsed.description,
        categoryId: parsed.categoryId,
        priceCop: parsed.priceCop,
        durationLabel: parsed.durationLabel,
        species: parsed.species,
        publicationStatus: parsed.publicationIntent === 'borrador' ? 'borrador' : 'pendiente_revision',
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertService(service);
      res.json({ service });
    } catch {
      res.status(503).json({ error: 'Service could not be updated' });
    }
  });

  router.patch('/provider/services/:serviceId/publication', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const serviceId = sanitizeMarketText(req.params.serviceId, 128);
    const action = sanitizeMarketText((req.body || {}).action, 24);
    if (!isMarketId(serviceId) || !['borrador', 'publicar', 'pausar'].includes(action)) {
      res.status(400).json({ error: 'Invalid publication action' });
      return;
    }
    try {
      const existing = await deps.store.getService(serviceId);
      if (!existing || existing.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Service not found' });
        return;
      }
      const publicationStatus =
        action === 'borrador' ? 'borrador' as const : action === 'pausar' ? 'pausado' as const : 'pendiente_revision' as const;
      const service = { ...existing, publicationStatus, updatedAtIso: nowIso() };
      await deps.store.upsertService(service);
      res.json({ service });
    } catch {
      res.status(503).json({ error: 'Service publication could not be updated' });
    }
  });

  router.get('/admin/services', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      res.json({ services: await deps.store.listServices() });
    } catch {
      res.status(503).json({ error: 'Admin service list is temporarily unavailable' });
    }
  });

  router.post('/admin/services/:serviceId/decision', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const serviceId = sanitizeMarketText(req.params.serviceId, 128);
    const publicationStatus = (req.body || {}).publicationStatus;
    const reviewNotes = sanitizeMarketText((req.body || {}).reviewNotes, 500);
    if (!isMarketId(serviceId) || !isPublicationStatus(publicationStatus)) {
      res.status(400).json({ error: 'Invalid service decision' });
      return;
    }
    try {
      const existing = await deps.store.getService(serviceId);
      if (!existing) {
        res.status(404).json({ error: 'Service not found' });
        return;
      }
      if (publicationStatus === 'publicado') {
        const provider = await deps.store.getProvider(existing.providerId);
        if (!provider || provider.status !== 'aprobado') {
          res.status(409).json({ error: 'Only services from approved stores can be published' });
          return;
        }
      }
      const service: MarketServiceRecord = {
        ...existing,
        publicationStatus,
        reviewedByUid: admin.uid,
        reviewNotes,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertService(service);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: `service_${publicationStatus}`,
        targetType: 'market_services',
        targetId: service.id,
        details: reviewNotes || service.name,
      });
      res.json({ service });
    } catch {
      res.status(503).json({ error: 'Service decision could not be saved' });
    }
  });

  router.get('/admin/providers', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      res.json({ providers: await deps.store.listProviders() });
    } catch {
      res.status(503).json({ error: 'Admin provider list is temporarily unavailable' });
    }
  });

  router.post('/admin/providers/:providerId/decision', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const providerId = sanitizeMarketText(req.params.providerId, 128);
    const status = (req.body || {}).status;
    const reviewNotes = sanitizeMarketText((req.body || {}).reviewNotes, 500);
    if (!isMarketId(providerId) || !isProviderStatus(status) || status === 'pendiente_revision') {
      res.status(400).json({ error: 'Invalid provider decision' });
      return;
    }
    try {
      const existing = await deps.store.getProvider(providerId);
      if (!existing) {
        res.status(404).json({ error: 'Provider not found' });
        return;
      }
      const provider: MarketProviderRecord = {
        ...existing,
        status,
        reviewedByUid: admin.uid,
        reviewNotes,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertProvider(provider);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: `provider_${status}`,
        targetType: 'market_providers',
        targetId: provider.id,
        details: reviewNotes || provider.commercialName,
      });
      res.json({ provider });
    } catch {
      res.status(503).json({ error: 'Provider decision could not be saved' });
    }
  });

  router.get('/admin/products', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      res.json({ products: await deps.store.listProducts() });
    } catch {
      res.status(503).json({ error: 'Admin product list is temporarily unavailable' });
    }
  });

  router.post('/admin/products/:productId/decision', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    const publicationStatus = (req.body || {}).publicationStatus;
    const reviewNotes = sanitizeMarketText((req.body || {}).reviewNotes, 500);
    const featured = (req.body || {}).featured === true;
    if (!isMarketId(productId) || !isPublicationStatus(publicationStatus)) {
      res.status(400).json({ error: 'Invalid product decision' });
      return;
    }
    try {
      const existing = await deps.store.getProduct(productId);
      if (!existing) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      if (publicationStatus === 'publicado') {
        const provider = await deps.store.getProvider(existing.providerId);
        if (!provider || provider.status !== 'aprobado') {
          res.status(409).json({ error: 'Only products from approved providers can be published' });
          return;
        }
      }
      const product: MarketProductRecord = {
        ...existing,
        publicationStatus,
        featured: publicationStatus === 'publicado' ? featured : false,
        reviewedByUid: admin.uid,
        reviewNotes,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertProduct(product);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: `product_${publicationStatus}`,
        targetType: 'market_products',
        targetId: product.id,
        details: reviewNotes || product.name,
      });
      res.json({ product });
    } catch {
      res.status(503).json({ error: 'Product decision could not be saved' });
    }
  });

  router.get('/admin/categories', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      res.json({ categories: await deps.store.listCategories() });
    } catch {
      res.status(503).json({ error: 'Admin category list is temporarily unavailable' });
    }
  });

  router.post('/admin/categories', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const parsed = validateCategoryInput((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      if (parsed.parentId) {
        const parent = await deps.store.getCategory(parsed.parentId);
        if (!parent) {
          res.status(400).json({ error: 'La categoría padre no existe.' });
          return;
        }
      }
      const stamp = nowIso();
      const requestedId = sanitizeMarketText((req.body || {}).id, 128);
      const id = requestedId && isMarketId(requestedId) ? requestedId : newMarketId('mktcat');
      const existing = await deps.store.getCategory(id);
      const category = {
        id,
        ...parsed,
        createdAtIso: existing?.createdAtIso || stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertCategory(category);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: existing ? 'category_updated' : 'category_created',
        targetType: 'market_categories',
        targetId: category.id,
        details: category.name,
      });
      res.status(existing ? 200 : 201).json({ category });
    } catch {
      res.status(503).json({ error: 'Category could not be saved' });
    }
  });

  router.post('/admin/categories/seed', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      const existing = await deps.store.listCategories();
      if (existing.length > 0) {
        res.json({ categories: existing, seeded: false });
        return;
      }
      const stamp = nowIso();
      for (const category of DEFAULT_MARKET_CATEGORIES) {
        await deps.store.upsertCategory({ ...category, createdAtIso: stamp, updatedAtIso: stamp });
      }
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: 'categories_seeded',
        targetType: 'market_categories',
        targetId: 'defaults',
        details: 'Categorías iniciales de Zoovio Market',
      });
      res.status(201).json({ categories: await deps.store.listCategories(), seeded: true });
    } catch {
      res.status(503).json({ error: 'Default categories could not be created' });
    }
  });

  router.get('/admin/audit-logs', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      const logs = await deps.store.listAuditLogs(200);
      res.json({
        logs: filterAuditLogs(logs, {
          action: sanitizeMarketText(req.query.action, 80),
          targetType: sanitizeMarketText(req.query.targetType, 80),
          actorRole: sanitizeMarketText(req.query.actorRole, 24),
          q: sanitizeMarketText(req.query.q, 80),
        }),
      });
    } catch {
      res.status(503).json({ error: 'Audit logs are temporarily unavailable' });
    }
  });

  async function loadPublicStoreIds() {
    return publicStoreIdsByProviderId(await deps.store.listProviders());
  }

  async function loadParentBundle(order: MarketOrderRecord) {
    const suborders = (
      await Promise.all(order.suborderIds.map((id) => deps.store.getOrder(id)))
    ).filter((item): item is MarketOrderRecord => Boolean(item));
    const shipments = await deps.store.listShipmentsByOrder(order.id);
    return { order, suborders, shipments };
  }

  router.get('/cart', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    try {
      const cart = await getOrCreateCart(deps.store, user.uid);
      const quote = await quoteBuyerCart(deps.store, user.uid);
      const publicIds = await loadPublicStoreIds();
      res.json({ cart: toBuyerCart(cart, publicIds), quote: 'error' in quote ? null : toBuyerQuote(quote, publicIds), quoteError: 'error' in quote ? quote.error : '' });
    } catch {
      res.status(503).json({ error: 'El carrito no está disponible.' });
    }
  });

  router.post('/cart/items', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const productId = sanitizeMarketText((req.body || {}).productId, 128);
    const quantity = parsePositiveInt((req.body || {}).quantity ?? 1) ?? 0;
    try {
      const result = await addCartItem(deps.store, user.uid, productId, quantity);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      const quote = await quoteBuyerCart(deps.store, user.uid);
      const publicIds = await loadPublicStoreIds();
      res.status(201).json({ cart: toBuyerCart(result, publicIds), quote: 'error' in quote ? null : toBuyerQuote(quote, publicIds) });
    } catch {
      res.status(503).json({ error: 'No se pudo actualizar el carrito.' });
    }
  });

  router.patch('/cart/items/:productId', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    const quantity = parsePositiveInt((req.body || {}).quantity) ?? -1;
    try {
      const result = await updateCartItem(deps.store, user.uid, productId, quantity);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      const quote = await quoteBuyerCart(deps.store, user.uid);
      const publicIds = await loadPublicStoreIds();
      res.json({ cart: toBuyerCart(result, publicIds), quote: 'error' in quote ? null : toBuyerQuote(quote, publicIds) });
    } catch {
      res.status(503).json({ error: 'No se pudo actualizar el carrito.' });
    }
  });

  router.post('/cart/coupon', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    try {
      const quote = await applyCartCoupon(deps.store, user.uid, sanitizeMarketText((req.body || {}).couponCode, 40));
      if ('error' in quote) {
        res.status(409).json({ error: quote.error });
        return;
      }
      const publicIds = await loadPublicStoreIds();
      res.json({ quote: toBuyerQuote(quote, publicIds), cart: toBuyerCart(await getOrCreateCart(deps.store, user.uid), publicIds) });
    } catch {
      res.status(503).json({ error: 'No se pudo aplicar el cupón.' });
    }
  });

  router.post('/checkout', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    if (!checkRateLimit(`market-checkout:${user.uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    try {
      const headerKey = sanitizeMarketText(req.headers['idempotency-key'], 80);
      const body = { ...((req.body || {}) as Record<string, unknown>) };
      if (!body.idempotencyKey && headerKey) body.idempotencyKey = headerKey;
      const result = await checkoutCart(deps.store, user.uid, body);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      const publicIds = await loadPublicStoreIds();
      res.status(result.replayed ? 200 : 201).json({
        ...toBuyerOrderBundle(result, publicIds),
        quote: toBuyerQuote(result.quote, publicIds),
        replayed: result.replayed,
      });
    } catch {
      res.status(503).json({ error: 'No se pudo crear el pedido.' });
    }
  });

  router.get('/orders', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    try {
      await expireStaleOrders(deps.store);
      const orders = await deps.store.listParentOrdersByBuyer(user.uid);
      const bundles = await Promise.all(orders.map((order) => loadParentBundle(order)));
      const publicIds = await loadPublicStoreIds();
      res.json({ orders: bundles.map((bundle) => toBuyerOrderBundle(bundle, publicIds)) });
    } catch {
      res.status(503).json({ error: 'El historial de pedidos no está disponible.' });
    }
  });

  router.get('/orders/:orderId', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const orderId = sanitizeMarketText(req.params.orderId, 128);
    try {
      await expireStaleOrders(deps.store);
      const order = await deps.store.getOrder(orderId);
      if (!order || order.kind !== 'parent' || order.buyerUid !== user.uid) {
        res.status(404).json({ error: 'Pedido no encontrado' });
        return;
      }
      res.json(toBuyerOrderBundle(await loadParentBundle(order), await loadPublicStoreIds()));
    } catch {
      res.status(503).json({ error: 'El pedido no está disponible.' });
    }
  });

  router.post('/orders/:orderId/cancel', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const orderId = sanitizeMarketText(req.params.orderId, 128);
    try {
      const order = await deps.store.getOrder(orderId);
      if (!order || order.kind !== 'parent' || order.buyerUid !== user.uid) {
        res.status(404).json({ error: 'Pedido no encontrado' });
        return;
      }
      const result = await cancelOrExpireOrder(deps.store, order, 'cancelado', user.uid);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json({ order: toBuyerOrder(result, await loadPublicStoreIds()) });
    } catch {
      res.status(503).json({ error: 'No se pudo cancelar el pedido.' });
    }
  });

  router.post('/payments/init', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const orderId = sanitizeMarketText((req.body || {}).orderId, 128);
    if (!isMarketId(orderId)) {
      res.status(400).json({ error: 'Pedido inválido.' });
      return;
    }
    try {
      const result = await initOrderPayment(deps.store, user.uid, orderId, (req.body || {}).amountCop);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.status(200).json({
        payment: {
          id: result.payment.id,
          orderId: result.payment.orderId,
          status: result.payment.status,
          amountCop: result.payment.amountCop,
          currency: result.payment.currency,
          reference: result.payment.reference,
          checkoutUrl: result.payment.checkoutUrl,
          createdAtIso: result.payment.createdAtIso,
          updatedAtIso: result.payment.updatedAtIso,
        },
        checkout: result.checkout,
        gateway: {
          provider: 'wompi',
          configured: readWompiConfig().configured,
        },
      });
    } catch {
      res.status(503).json({ error: 'No se pudo iniciar el pago.' });
    }
  });

  router.post('/payments/webhook', async (req, res) => {
    try {
      const result = await processPaymentWebhook(deps.store, (req.body || {}) as WompiEventPayload);
      if ('error' in result) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({ received: true, duplicate: result.duplicate === true });
    } catch {
      res.status(503).json({ error: 'Webhook de pagos no disponible.' });
    }
  });

  router.get('/provider/orders', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      await expireStaleOrders(deps.store);
      const suborders = await deps.store.listSubordersByProvider(scoped.provider.id);
      const shipments = await deps.store.listShipmentsByProvider(scoped.provider.id);
      res.json({
        suborders: suborders.map(({ buyerUid: _buyerUid, idempotencyKey: _idempotencyKey, ...suborder }) => suborder),
        shipments: shipments.map(({ buyerUid: _buyerUid, ...shipment }) => shipment),
        stats: providerSalesStats(suborders),
      });
    } catch {
      res.status(503).json({ error: 'Los pedidos de la tienda no están disponibles.' });
    }
  });

  router.patch('/provider/orders/:suborderId', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const suborderId = sanitizeMarketText(req.params.suborderId, 128);
    const status = sanitizeMarketText((req.body || {}).status, 24);
    const carrier = sanitizeMarketText((req.body || {}).carrier, 80);
    const trackingCode = sanitizeMarketText((req.body || {}).trackingCode, 80);
    if (!isMarketId(suborderId) || !['preparando', 'enviado', 'entregado'].includes(status)) {
      res.status(400).json({ error: 'Estado de subpedido inválido.' });
      return;
    }
    try {
      const suborder = await deps.store.getOrder(suborderId);
      if (!suborder || suborder.kind !== 'suborder' || suborder.providerId !== scoped.provider.id) {
        res.status(404).json({ error: 'Subpedido no encontrado' });
        return;
      }
      if (!['pagado', 'preparando', 'enviado'].includes(String(suborder.status))) {
        res.status(409).json({ error: 'Solo se gestionan subpedidos pagados.' });
        return;
      }
      const stamp = nowIso();
      const next = { ...suborder, status: status as MarketOrderRecord['status'], updatedAtIso: stamp };
      await deps.store.upsertOrder(next);
      const shipments = await deps.store.listShipmentsByProvider(scoped.provider.id);
      const shipment = shipments.find((item) => item.suborderId === suborderId);
      if (shipment) {
        const shipmentStatus = (status === 'preparando' ? 'preparando' : status === 'enviado' ? 'enviado' : 'entregado') as MarketShipmentRecord['status'];
        const nextShipment = {
          ...shipment,
          status: shipmentStatus,
          carrier: carrier || shipment.carrier,
          trackingCode: trackingCode || shipment.trackingCode,
          updatedAtIso: stamp,
        };
        await deps.store.upsertShipment(nextShipment);
        await notifyShipmentChange(deps.store, nextShipment, shipment.status);
      }
      const parent = await deps.store.getOrder(suborder.parentOrderId);
      if (parent) {
        const siblings = (
          await Promise.all(parent.suborderIds.map((id) => deps.store.getOrder(id)))
        ).filter((item): item is MarketOrderRecord => Boolean(item));
        const allDelivered = siblings.every((item) => item.status === 'entregado' || item.id === suborderId && status === 'entregado');
        const anyShipped = siblings.some((item) => item.status === 'enviado' || item.status === 'entregado' || (item.id === suborderId && (status === 'enviado' || status === 'entregado')));
        await deps.store.upsertOrder({
          ...parent,
          status: allDelivered ? 'completado' : anyShipped ? 'parcialmente_enviado' : 'en_preparacion',
          updatedAtIso: stamp,
        });
      }
      await writeAudit(deps.store, {
        actorUid: scoped.user.uid,
        actorRole: 'provider',
        action: `suborder_${status}`,
        targetType: 'market_orders',
        targetId: suborderId,
        details: trackingCode || status,
      });
      res.json({ suborder: next });
    } catch {
      res.status(503).json({ error: 'No se pudo actualizar el subpedido.' });
    }
  });


  // --- Facturas digitales internas (comprobante de plataforma, no DIAN) ---
  router.post('/provider/invoices', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    const suborderId = sanitizeMarketText((req.body || {}).suborderId, 128);
    if (!isMarketId(suborderId)) {
      res.status(400).json({ error: 'Subpedido inválido.' });
      return;
    }
    try {
      const existing = await deps.store.findInvoiceBySource(scoped.provider.ownerUid, 'market_suborder', suborderId);
      if (existing) {
        res.json({ invoice: toInvoiceDto(existing), replayed: true, legalNotice: INVOICE_LEGAL_NOTICE });
        return;
      }
      const suborder = await deps.store.getOrder(suborderId);
      if (!suborder) {
        res.status(404).json({ error: 'Subpedido no encontrado' });
        return;
      }
      const sequence = (await deps.store.countInvoicesByIssuer(scoped.provider.ownerUid)) + 1;
      const built = buildStoreInvoice({
        id: newMarketId('inv'),
        sequence,
        provider: scoped.provider,
        suborder,
        buyerName: sanitizeMarketText((req.body || {}).buyerName, 120),
        nowIso: nowIso(),
      });
      if ('error' in built) {
        res.status(409).json({ error: built.error });
        return;
      }
      await deps.store.upsertInvoice(built);
      await writeAudit(deps.store, {
        actorUid: scoped.user.uid, actorRole: 'provider', action: 'invoice_issued',
        targetType: 'invoices', targetId: built.id, details: built.number,
      });
      res.status(201).json({ invoice: toInvoiceDto(built), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'No se pudo emitir la factura.' });
    }
  });

  router.get('/provider/invoices', async (req, res) => {
    const scoped = await requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      const month = sanitizeMarketText(req.query.month, 7);
      const all = await deps.store.listInvoicesByIssuer(scoped.provider.ownerUid);
      const invoices = filterInvoicesByBogotaMonth(all, month);
      res.json({ invoices: invoices.map(toInvoiceDto), summary: summarizeInvoices(invoices), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'Las facturas de la tienda no están disponibles.' });
    }
  });

  router.post('/clinic/invoices', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const appointmentId = sanitizeMarketText((req.body || {}).appointmentId, 128);
    if (!isMarketId(appointmentId)) {
      res.status(400).json({ error: 'Cita inválida.' });
      return;
    }
    try {
      const context = await clinicInvoiceContext(user.uid, appointmentId);
      if (!context) {
        res.status(403).json({ error: 'Solo una clínica aprobada puede emitir facturas.' });
        return;
      }
      if (!context.appointment || !context.appointment.ownerId) {
        res.status(404).json({ error: 'Cita no encontrada para esta clínica.' });
        return;
      }
      if (context.appointment.status === 'cancelada') {
        res.status(409).json({ error: 'No se factura una cita cancelada.' });
        return;
      }
      const existing = await deps.store.findInvoiceBySource(user.uid, 'clinic_appointment', appointmentId);
      if (existing) {
        res.json({ invoice: toInvoiceDto(existing), replayed: true, legalNotice: INVOICE_LEGAL_NOTICE });
        return;
      }
      const sequence = (await deps.store.countInvoicesByIssuer(user.uid)) + 1;
      const built = buildClinicInvoice({
        id: newMarketId('inv'),
        sequence,
        clinicUid: user.uid,
        clinicName: context.appointment.clinicName || context.clinicName,
        clinicTaxId: context.clinicTaxId,
        buyerUid: context.appointment.ownerId,
        buyerName: context.appointment.ownerName,
        appointmentId,
        petName: context.appointment.petName,
        concepts: (req.body || {}).concepts,
        nowIso: nowIso(),
      });
      if ('error' in built) {
        res.status(400).json({ error: built.error });
        return;
      }
      await deps.store.upsertInvoice(built);
      await writeAudit(deps.store, {
        actorUid: user.uid, actorRole: 'provider', action: 'invoice_issued',
        targetType: 'invoices', targetId: built.id, details: built.number,
      });
      res.status(201).json({ invoice: toInvoiceDto(built), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'No se pudo emitir la factura.' });
    }
  });

  router.get('/clinic/invoices', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    try {
      const context = await clinicInvoiceContext(user.uid, '');
      if (!context) {
        res.status(403).json({ error: 'Solo una clínica aprobada puede ver sus facturas.' });
        return;
      }
      const month = sanitizeMarketText(req.query.month, 7);
      const all = (await deps.store.listInvoicesByIssuer(user.uid)).filter((item) => item.issuerType === 'clinica');
      const invoices = filterInvoicesByBogotaMonth(all, month);
      res.json({ invoices: invoices.map(toInvoiceDto), summary: summarizeInvoices(invoices), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'Las facturas de la clínica no están disponibles.' });
    }
  });

  router.get('/invoices', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    try {
      const month = sanitizeMarketText(req.query.month, 7);
      const all = await deps.store.listInvoicesByBuyer(user.uid);
      const invoices = filterInvoicesByBogotaMonth(all, month);
      res.json({ invoices: invoices.map(toInvoiceDto), summary: summarizeInvoices(invoices), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'Tus facturas no están disponibles.' });
    }
  });

  router.get('/invoices/:invoiceId', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const invoiceId = sanitizeMarketText(req.params.invoiceId, 128);
    try {
      const invoice = await deps.store.getInvoice(invoiceId);
      if (!invoice || (invoice.buyerUid !== user.uid && invoice.issuerUid !== user.uid)) {
        res.status(404).json({ error: 'Factura no encontrada' });
        return;
      }
      res.json({ invoice: toInvoiceDto(invoice), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'La factura no está disponible.' });
    }
  });

  router.post('/invoices/:invoiceId/annul', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const invoiceId = sanitizeMarketText(req.params.invoiceId, 128);
    try {
      const invoice = await deps.store.getInvoice(invoiceId);
      if (!invoice || invoice.issuerUid !== user.uid) {
        res.status(404).json({ error: 'Factura no encontrada' });
        return;
      }
      const annulled = annulInvoice(invoice, sanitizeMarketText((req.body || {}).reason, 300), nowIso());
      if ('error' in annulled) {
        res.status(409).json({ error: annulled.error });
        return;
      }
      await deps.store.upsertInvoice(annulled);
      await writeAudit(deps.store, {
        actorUid: user.uid, actorRole: 'provider', action: 'invoice_annulled',
        targetType: 'invoices', targetId: invoice.id, details: annulled.annulReason,
      });
      res.json({ invoice: toInvoiceDto(annulled), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'No se pudo anular la factura.' });
    }
  });

  router.post('/invoices/:invoiceId/mark-paid', async (req, res) => {
    const user = await requireUser(req, res);
    if (!user) return;
    const invoiceId = sanitizeMarketText(req.params.invoiceId, 128);
    try {
      const invoice = await deps.store.getInvoice(invoiceId);
      if (!invoice || invoice.issuerUid !== user.uid) {
        res.status(404).json({ error: 'Factura no encontrada' });
        return;
      }
      const paid = markInvoicePaid(invoice, nowIso());
      if ('error' in paid) {
        res.status(409).json({ error: paid.error });
        return;
      }
      await deps.store.upsertInvoice(paid);
      await writeAudit(deps.store, {
        actorUid: user.uid, actorRole: 'provider', action: 'invoice_paid',
        targetType: 'invoices', targetId: invoice.id, details: invoice.number,
      });
      res.json({ invoice: toInvoiceDto(paid), legalNotice: INVOICE_LEGAL_NOTICE });
    } catch {
      res.status(503).json({ error: 'No se pudo marcar la factura como pagada.' });
    }
  });

  router.get('/admin/orders', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      await expireStaleOrders(deps.store);
      res.json({ orders: await deps.store.listParentOrders() });
    } catch {
      res.status(503).json({ error: 'Los pedidos no están disponibles.' });
    }
  });

  router.get('/admin/payments', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      const payments = await deps.store.listPayments();
      const orders = await deps.store.listParentOrders();
      const settlements = [];
      for (const order of orders.filter((item) => item.status === 'pagado' || item.status === 'completado' || item.status === 'parcialmente_enviado' || item.status === 'en_preparacion')) {
        for (const suborderId of order.suborderIds) {
          const suborder = await deps.store.getOrder(suborderId);
          if (!suborder) continue;
          settlements.push({
            orderId: order.id,
            suborderId: suborder.id,
            providerId: suborder.providerId,
            commissionCop: suborder.commissionCop,
            providerPayoutCop: suborder.providerPayoutCop,
            paymentStatus: order.paymentStatus,
          });
        }
      }
      res.json({
        payments,
        settlements,
        gateway: { provider: 'wompi', configured: readWompiConfig().configured, requiredEnv: ['WOMPI_PUBLIC_KEY', 'WOMPI_PRIVATE_KEY', 'WOMPI_EVENTS_SECRET', 'WOMPI_INTEGRITY_SECRET'] },
      });
    } catch {
      res.status(503).json({ error: 'Los pagos no están disponibles.' });
    }
  });

  router.post('/admin/payments/:paymentId/refund', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const paymentId = sanitizeMarketText(req.params.paymentId, 128);
    try {
      const result = await requestPaymentRefund(deps.store, paymentId, admin.uid);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json({ payment: result });
    } catch {
      res.status(503).json({ error: 'No se pudo registrar el reembolso.' });
    }
  });

  router.get('/admin/promotions', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    try {
      res.json({ promotions: await loadPromotions(deps.store) });
    } catch {
      res.status(503).json({ error: 'Las promociones no están disponibles.' });
    }
  });

  router.post('/admin/promotions', async (req, res) => {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const code = sanitizeMarketText((req.body || {}).code, 40).toUpperCase();
    const type = (req.body || {}).type === 'fixed' ? 'fixed' : 'percent';
    const value = parsePositiveInt((req.body || {}).value);
    const minSubtotalCop = parsePositiveInt((req.body || {}).minSubtotalCop ?? 0) ?? 0;
    const providerId = sanitizeMarketText((req.body || {}).providerId, 128);
    if (!code || value == null || value <= 0 || (type === 'percent' && value > 80)) {
      res.status(400).json({ error: 'La promoción no es válida.' });
      return;
    }
    try {
      const stamp = nowIso();
      const promotion: MarketPromotionRecord = {
        id: newMarketId('mktprm'),
        code,
        type,
        value,
        minSubtotalCop,
        providerId: providerId && isMarketId(providerId) ? providerId : '',
        active: (req.body || {}).active !== false,
        startsAtIso: sanitizeMarketText((req.body || {}).startsAtIso, 40) || stamp,
        endsAtIso: sanitizeMarketText((req.body || {}).endsAtIso, 40) || '2027-12-31T23:59:59.000Z',
        createdAtIso: stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertPromotion(promotion);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: 'promotion_created',
        targetType: 'market_promotions',
        targetId: promotion.id,
        details: promotion.code,
      });
      res.status(201).json({ promotion });
    } catch {
      res.status(503).json({ error: 'No se pudo guardar la promoción.' });
    }
  });

  registerMarketAdminOpsRoutes(router, {
    store: deps.store,
    requireAdmin,
    requireUser,
  });

  registerMarketFase4Routes(router, {
    store: deps.store,
    requireUser,
    requireAdmin,
    requireApprovedProvider,
  });

  registerMarketAiRoutes(router, {
    store: deps.store,
    requireUser,
    checkRateLimit,
    generateJson: deps.generateMarketAiJson,
  });

  router.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const code =
      err && typeof err === 'object' && 'code' in err
        ? String((err as { code?: unknown }).code || '')
        : err instanceof Error
          ? err.message
          : '';
    if (code === MARKET_PERSISTENCE_UNAVAILABLE) {
      res.status(503).json(MARKET_UNAVAILABLE_BODY);
      return;
    }
    res.status(503).json({ error: 'Market service is temporarily unavailable' });
  });

  return router;
}
