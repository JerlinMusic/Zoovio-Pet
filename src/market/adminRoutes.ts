import type express from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { expireStaleOrders, loadPromotions } from './commerce.ts';
import { buildAdminMarketStats, classifyInventory } from './adminOps.ts';
import { newMarketId, type MarketStore } from './store.ts';
import type { MarketAuditLogRecord, MarketProductRecord, MarketReturnRecord } from './types.ts';
import {
  isMarketId,
  isPublicationStatus,
  isReturnStatus,
  parsePositiveInt,
  sanitizeMarketText,
  slugifyMarketName,
  validateBrandInput,
  validateStock,
} from './validation.ts';

interface AuthedMarketRequest extends express.Request {
  marketUser?: DecodedIdToken;
}

export interface MarketAdminRouteDeps {
  store: MarketStore;
  requireAdmin: (req: AuthedMarketRequest, res: express.Response) => Promise<DecodedIdToken | null>;
  requireUser: (req: AuthedMarketRequest, res: express.Response) => Promise<DecodedIdToken | null>;
}

function nowIso(): string {
  return new Date().toISOString();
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

export function registerMarketAdminOpsRoutes(router: express.Router, deps: MarketAdminRouteDeps): void {
  router.patch('/admin/products/:productId', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    if (!isMarketId(productId)) {
      res.status(400).json({ error: 'Invalid product id' });
      return;
    }
    try {
      const existing = await deps.store.getProduct(productId);
      if (!existing) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const name = sanitizeMarketText((req.body || {}).name ?? existing.name, 120);
      const description = sanitizeMarketText((req.body || {}).description ?? existing.description, 2000);
      const brand = sanitizeMarketText((req.body || {}).brand ?? existing.brand, 80);
      const categoryId = sanitizeMarketText((req.body || {}).categoryId ?? existing.categoryId, 128);
      const subcategory = sanitizeMarketText((req.body || {}).subcategory ?? existing.subcategory, 80);
      const reviewNotes = sanitizeMarketText((req.body || {}).reviewNotes ?? existing.reviewNotes, 500);
      const publicationStatus = (req.body || {}).publicationStatus ?? existing.publicationStatus;
      if (name.length < 2 || !isPublicationStatus(publicationStatus)) {
        res.status(400).json({ error: 'La moderación del producto no es válida.' });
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
        name,
        description,
        brand,
        categoryId,
        subcategory,
        publicationStatus,
        featured: publicationStatus === 'publicado' ? (req.body || {}).featured === true || existing.featured : false,
        reviewedByUid: admin.uid,
        reviewNotes,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertProduct(product);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: 'product_moderated',
        targetType: 'market_products',
        targetId: product.id,
        details: `${product.name} · ${product.publicationStatus}`,
      });
      res.json({ product });
    } catch {
      res.status(503).json({ error: 'No se pudo moderar el producto.' });
    }
  });

  router.get('/admin/brands', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      const [managed, products] = await Promise.all([deps.store.listBrands(), deps.store.listProducts()]);
      const derived = [...new Set(products.map((product) => product.brand).filter(Boolean))];
      res.json({ brands: managed, derived });
    } catch {
      res.status(503).json({ error: 'Las marcas no están disponibles.' });
    }
  });

  router.post('/admin/brands', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const parsed = validateBrandInput((req.body || {}) as Record<string, unknown>);
    if ('error' in parsed) {
      res.status(400).json({ error: parsed.error });
      return;
    }
    try {
      const stamp = nowIso();
      const requestedId = sanitizeMarketText((req.body || {}).id, 128);
      const id = requestedId && isMarketId(requestedId) ? requestedId : newMarketId('mktbrd');
      const existing = await deps.store.getBrand(id);
      const brand = {
        id,
        name: parsed.name,
        slug: parsed.slug || slugifyMarketName(parsed.name),
        active: parsed.active,
        createdAtIso: existing?.createdAtIso || stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertBrand(brand);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: existing ? 'brand_updated' : 'brand_created',
        targetType: 'market_brands',
        targetId: brand.id,
        details: `${brand.name} · ${brand.active ? 'activa' : 'inactiva'}`,
      });
      res.status(existing ? 200 : 201).json({ brand });
    } catch {
      res.status(503).json({ error: 'No se pudo guardar la marca.' });
    }
  });

  router.get('/admin/inventory', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      const [inventory, products] = await Promise.all([deps.store.listInventory(), deps.store.listProducts()]);
      res.json({ inventory: classifyInventory(inventory, products) });
    } catch {
      res.status(503).json({ error: 'El inventario no está disponible.' });
    }
  });

  router.patch('/admin/inventory/:productId', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const productId = sanitizeMarketText(req.params.productId, 128);
    const stock = validateStock((req.body || {}).stock);
    if (!isMarketId(productId) || stock == null) {
      res.status(400).json({ error: 'El ajuste de inventario no es válido.' });
      return;
    }
    try {
      const product = await deps.store.getProduct(productId);
      if (!product) {
        res.status(404).json({ error: 'Product not found' });
        return;
      }
      const current = await deps.store.getInventory(productId);
      const reservedStock = current?.reservedStock ?? 0;
      if (stock < reservedStock) {
        res.status(409).json({ error: 'El stock no puede ser menor que las unidades reservadas.' });
        return;
      }
      const stamp = nowIso();
      await deps.store.upsertInventory({
        id: productId,
        providerId: product.providerId,
        productId,
        stock,
        reservedStock,
        updatedAtIso: stamp,
      });
      await deps.store.upsertProduct({ ...product, stock, updatedAtIso: stamp });
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: 'inventory_adjusted',
        targetType: 'market_inventory',
        targetId: productId,
        details: `Stock ${current?.stock ?? product.stock} → ${stock}`,
      });
      res.json({ product: { ...product, stock, updatedAtIso: stamp } });
    } catch {
      res.status(503).json({ error: 'No se pudo ajustar el inventario.' });
    }
  });

  router.get('/admin/orders/:orderId', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const orderId = sanitizeMarketText(req.params.orderId, 128);
    if (!isMarketId(orderId)) {
      res.status(400).json({ error: 'Invalid order id' });
      return;
    }
    try {
      await expireStaleOrders(deps.store);
      const order = await deps.store.getOrder(orderId);
      if (!order || order.kind !== 'parent') {
        res.status(404).json({ error: 'Pedido no encontrado.' });
        return;
      }
      const suborders = (
        await Promise.all(order.suborderIds.map((id) => deps.store.getOrder(id)))
      ).filter((item): item is NonNullable<typeof item> => Boolean(item));
      const shipments = await deps.store.listShipmentsByOrder(order.id);
      res.json({ order, suborders, shipments });
    } catch {
      res.status(503).json({ error: 'El pedido no está disponible.' });
    }
  });

  router.get('/admin/returns', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      res.json({ returns: await deps.store.listReturns() });
    } catch {
      res.status(503).json({ error: 'Las devoluciones no están disponibles.' });
    }
  });

  router.post('/admin/returns/:returnId/decision', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const returnId = sanitizeMarketText(req.params.returnId, 128);
    const status = (req.body || {}).status;
    const reviewNotes = sanitizeMarketText((req.body || {}).reviewNotes, 500);
    if (!isMarketId(returnId) || !isReturnStatus(status) || status === 'solicitada') {
      res.status(400).json({ error: 'La decisión de devolución no es válida.' });
      return;
    }
    try {
      const existing = await deps.store.getReturn(returnId);
      if (!existing) {
        res.status(404).json({ error: 'Devolución no encontrada.' });
        return;
      }
      const record: MarketReturnRecord = {
        ...existing,
        status,
        reviewNotes,
        reviewedByUid: admin.uid,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertReturn(record);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: `return_${status}`,
        targetType: 'market_returns',
        targetId: record.id,
        details: reviewNotes || record.reason,
      });
      res.json({ return: record });
    } catch {
      res.status(503).json({ error: 'No se pudo actualizar la devolución.' });
    }
  });

  router.patch('/admin/promotions/:promotionId', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const promotionId = sanitizeMarketText(req.params.promotionId, 128);
    if (!isMarketId(promotionId)) {
      res.status(400).json({ error: 'Invalid promotion id' });
      return;
    }
    try {
      const existing = await deps.store.getPromotion(promotionId);
      if (!existing) {
        res.status(404).json({ error: 'Promoción no encontrada.' });
        return;
      }
      const next = {
        ...existing,
        active: typeof (req.body || {}).active === 'boolean' ? Boolean((req.body || {}).active) : existing.active,
        startsAtIso: sanitizeMarketText((req.body || {}).startsAtIso, 40) || existing.startsAtIso,
        endsAtIso: sanitizeMarketText((req.body || {}).endsAtIso, 40) || existing.endsAtIso,
        minSubtotalCop: parsePositiveInt((req.body || {}).minSubtotalCop) ?? existing.minSubtotalCop,
        updatedAtIso: nowIso(),
      };
      await deps.store.upsertPromotion(next);
      await writeAudit(deps.store, {
        actorUid: admin.uid,
        actorRole: 'admin',
        action: next.active ? 'promotion_activated' : 'promotion_updated',
        targetType: 'market_promotions',
        targetId: next.id,
        details: `${next.code} · ${next.active ? 'activa' : 'inactiva'}`,
      });
      res.json({ promotion: next });
    } catch {
      res.status(503).json({ error: 'No se pudo actualizar la promoción.' });
    }
  });

  router.get('/admin/stats', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      await expireStaleOrders(deps.store);
      const [products, providers, parentOrders, inventory, returns, promotions] = await Promise.all([
        deps.store.listProducts(),
        deps.store.listProviders(),
        deps.store.listParentOrders(),
        deps.store.listInventory(),
        deps.store.listReturns(),
        loadPromotions(deps.store),
      ]);
      const suborders = [];
      for (const order of parentOrders) {
        for (const suborderId of order.suborderIds) {
          const suborder = await deps.store.getOrder(suborderId);
          if (suborder) suborders.push(suborder);
        }
      }
      res.json({
        stats: buildAdminMarketStats({
          products,
          providers,
          orders: [...parentOrders, ...suborders],
          inventory,
          returns,
          promotions,
        }),
      });
    } catch {
      res.status(503).json({ error: 'Las estadísticas no están disponibles.' });
    }
  });

  router.post('/orders/:orderId/returns', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    const orderId = sanitizeMarketText(req.params.orderId, 128);
    const reason = sanitizeMarketText((req.body || {}).reason, 400);
    if (!isMarketId(orderId) || reason.length < 8) {
      res.status(400).json({ error: 'Describe el motivo de la devolución.' });
      return;
    }
    try {
      const order = await deps.store.getOrder(orderId);
      if (!order || order.kind !== 'parent' || order.buyerUid !== user.uid) {
        res.status(404).json({ error: 'Pedido no encontrado.' });
        return;
      }
      if (!['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado'].includes(String(order.status))) {
        res.status(409).json({ error: 'Solo se pueden devolver pedidos pagados.' });
        return;
      }
      const existing = (await deps.store.listReturnsByBuyer(user.uid)).find(
        (item) => item.orderId === order.id && item.status === 'solicitada'
      );
      if (existing) {
        res.status(409).json({ error: 'Ya existe una devolución abierta para este pedido.' });
        return;
      }
      const stamp = nowIso();
      const record: MarketReturnRecord = {
        id: newMarketId('mktret'),
        orderId: order.id,
        buyerUid: user.uid,
        providerId: '',
        reason,
        status: 'solicitada',
        reviewNotes: '',
        reviewedByUid: '',
        createdAtIso: stamp,
        updatedAtIso: stamp,
      };
      await deps.store.upsertReturn(record);
      await writeAudit(deps.store, {
        actorUid: user.uid,
        actorRole: 'buyer',
        action: 'return_requested',
        targetType: 'market_returns',
        targetId: record.id,
        details: reason,
      });
      res.status(201).json({ return: record });
    } catch {
      res.status(503).json({ error: 'No se pudo registrar la devolución.' });
    }
  });

  router.get('/returns/me', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      res.json({ returns: await deps.store.listReturnsByBuyer(user.uid) });
    } catch {
      res.status(503).json({ error: 'Las devoluciones no están disponibles.' });
    }
  });
}
