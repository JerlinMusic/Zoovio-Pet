import busboy from 'busboy';
import express from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { requireAdmittedFirebaseSession } from '../lib/firebaseSession.ts';
import { filterCatalogProducts, getRelatedProducts, listCatalogBrands } from './catalog.ts';
import { isMarketAdminAccount } from './firestoreStore.ts';
import { newMarketId, type MarketStore } from './store.ts';
import {
  DEFAULT_MARKET_CATEGORIES,
  toPublicProvider,
  type MarketAuditLogRecord,
  type MarketCatalogQuery,
  type MarketProductRecord,
  type MarketProviderRecord,
  type MarketServiceRecord,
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
  requireSession?: (authHeader: string | undefined) => Promise<DecodedIdToken>;
  isAdminAccount?: (uid: string, email: string | undefined, emailVerified: boolean) => Promise<boolean>;
  checkRateLimit?: (bucketKey: string, maxRequests: number, windowMs: number) => boolean;
}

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
      original(path, asyncHandler(async (req, res) => {
        await Promise.resolve(handler(req, res, () => undefined));
      }))) as typeof router.get;
  }
  const requireSession = deps.requireSession ?? requireAdmittedFirebaseSession;
  const isAdminAccount = deps.isAdminAccount ?? isMarketAdminAccount;
  const checkRateLimit = deps.checkRateLimit ?? (() => true);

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
      const filtered = filterCatalogProducts(products, providersById, readQuery(req));
      const publicProviders = [...providersById.values()]
        .filter((provider) => provider.status === 'aprobado')
        .map(toPublicProvider);
      res.json({
        products: filtered,
        providers: publicProviders,
        brands: listCatalogBrands(filtered),
      });
    } catch {
      res.json({ products: [], providers: [], brands: [], degraded: true });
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
      res.json({
        product,
        provider: provider ? toPublicProvider(provider) : null,
        related: getRelatedProducts(product, catalog),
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
      const providerId = sanitizeMarketText(req.params.providerId, 128);
      const productId = sanitizeMarketText(req.params.productId, 128);
      const fileName = sanitizeMarketText(req.params.fileName, 160);
      if (!isMarketId(providerId) || !isMarketId(productId) || !fileName || fileName.includes('..')) {
        res.status(400).json({ error: 'Invalid media path' });
        return;
      }
      const product = await deps.store.getProduct(productId);
      if (!product || product.providerId !== providerId || product.publicationStatus !== 'publicado') {
        res.status(404).json({ error: 'Media not found' });
        return;
      }
      if (!deps.store.readMedia) {
        res.status(404).json({ error: 'Media not found' });
        return;
      }
      const media = await deps.store.readMedia(`marketProducts/${providerId}/${productId}/${fileName}`);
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
    const parsed = validateProductInput((req.body || {}) as Record<string, unknown>);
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
    const parsed = validateProductInput((req.body || {}) as Record<string, unknown>);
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
      const product = { ...existing, stock, updatedAtIso: stamp };
      await deps.store.upsertProduct(product);
      const inventory = await deps.store.getInventory(product.id);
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
      res.json({
        services: services.filter((service) => service.publicationStatus === 'publicado' && approved.has(service.providerId)),
      });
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
      res.json({ logs: await deps.store.listAuditLogs(100) });
    } catch {
      res.status(503).json({ error: 'Audit logs are temporarily unavailable' });
    }
  });

  router.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    res.status(503).json({ error: 'Market service is temporarily unavailable' });
  });

  return router;
}
