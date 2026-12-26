import type express from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { availableStock } from './pricing.ts';
import {
  buildDeterministicAssistantReply,
  buildOfficialStoresAndCatalogPrompt,
  buildPetBotMarketSuggestions,
  compactCatalogForPrompt,
  compareOfficialProducts,
  createMarketAiCache,
  detectClinicalMarketRequest,
  deterministicSmartSearch,
  interpretMarketSearchIntent,
  listPublicAiCatalog,
  MARKET_AI_DISCLAIMER,
  MARKET_AI_MAX_COMPARE_PRODUCTS,
  MARKET_AI_SYSTEM_INSTRUCTION,
  MARKET_CLINICAL_REFERRAL_ES,
  marketAiCacheKey,
  parseGeminiJsonObject,
  prefilterCatalogForAiContext,
  purchasedProductIds,
  recommendOfficialProducts,
  sanitizeMarketAiOutput,
  stripClinicalMarketPayload,
  type MarketAiCatalogProduct,
  type MarketAssistantResult,
  type MarketCompareResult,
  type MarketPetProfileInput,
} from './intelligence.ts';
import type { MarketStore } from './store.ts';
import type { MarketProductRecord, MarketProviderRecord } from './types.ts';
import { isMarketId, sanitizeMarketText } from './validation.ts';

export type MarketAiJsonGenerator = (params: {
  systemInstruction: string;
  userPrompt: string;
}) => Promise<string | null>;

export interface MarketAiRouteDeps {
  store: MarketStore;
  requireUser: (req: express.Request, res: express.Response) => Promise<DecodedIdToken | null>;
  checkRateLimit: (bucketKey: string, maxRequests: number, windowMs: number) => boolean;
  generateJson?: MarketAiJsonGenerator;
}

const searchCache = createMarketAiCache<unknown>();
const compareCache = createMarketAiCache<unknown>();
const assistantCache = createMarketAiCache<unknown>();

function readPets(body: Record<string, unknown>): MarketPetProfileInput[] {
  const rawPets = Array.isArray(body.pets) ? body.pets : body.pet ? [body.pet] : [];
  return rawPets
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .slice(0, 6)
    .map((pet) => ({
      petName: sanitizeMarketText(pet.petName, 40),
      species: sanitizeMarketText(pet.species, 24),
      size: sanitizeMarketText(pet.size, 24),
      lifeStage: sanitizeMarketText(pet.lifeStage, 24),
      weightKg: typeof pet.weightKg === 'number' && Number.isFinite(pet.weightKg) ? pet.weightKg : undefined,
      characteristics: Array.isArray(pet.characteristics)
        ? pet.characteristics.filter((item): item is string => typeof item === 'string').map((item) => item.slice(0, 40)).slice(0, 6)
        : [],
    }));
}

async function loadPublicCatalog(store: MarketStore): Promise<{
  products: MarketProductRecord[];
  providersById: Map<string, MarketProviderRecord>;
  catalog: MarketAiCatalogProduct[];
}> {
  const [products, providers] = await Promise.all([store.listProducts(), store.listProviders()]);
  const providersById = new Map(providers.map((provider) => [provider.id, provider]));
  const withStock = await Promise.all(
    products.map(async (product) => {
      const inventory = await store.getInventory(product.id);
      return {
        ...product,
        stock: availableStock(inventory?.stock ?? product.stock, inventory?.reservedStock ?? 0),
      };
    })
  );
  return {
    products: withStock,
    providersById,
    catalog: listPublicAiCatalog(withStock, providersById),
  };
}

function catalogByIds(catalog: MarketAiCatalogProduct[], ids: string[]): MarketAiCatalogProduct[] {
  const byId = new Map(catalog.map((product) => [product.id, product]));
  return ids.map((id) => byId.get(id)).filter((item): item is MarketAiCatalogProduct => Boolean(item));
}

async function maybeGenerate(
  generateJson: MarketAiJsonGenerator | undefined,
  userPrompt: string
): Promise<Record<string, unknown> | null> {
  if (!generateJson) return null;
  try {
    const raw = await generateJson({
      systemInstruction: MARKET_AI_SYSTEM_INSTRUCTION,
      userPrompt,
    });
    if (!raw) return null;
    return parseGeminiJsonObject(raw);
  } catch {
    return null;
  }
}

export function registerMarketAiRoutes(router: express.Router, deps: MarketAiRouteDeps): void {
  router.post('/ai/search', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    if (!deps.checkRateLimit(`market-ai-search:${user.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Has enviado muchas búsquedas seguidas. Espera un momento.' });
      return;
    }
    const body = stripClinicalMarketPayload((req.body || {}) as Record<string, unknown>);
    const query = sanitizeMarketText(body.query ?? body.q, 240);
    if (!query) {
      res.status(400).json({ error: 'Escribe qué estás buscando en Zoovio Market.' });
      return;
    }
    if (detectClinicalMarketRequest(query)) {
      res.json({
        blocked: true,
        usedGemini: false,
        fallback: true,
        intent: interpretMarketSearchIntent(query),
        products: [],
        explanation: MARKET_CLINICAL_REFERRAL_ES,
        disclaimer: MARKET_AI_DISCLAIMER,
      });
      return;
    }
    try {
      const { catalog } = await loadPublicCatalog(deps.store);
      const cacheKey = marketAiCacheKey(['search', query, catalog.map((item) => `${item.id}:${item.stock}:${item.priceCop}`).join('|')]);
      const cached = searchCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }
      const deterministic = deterministicSmartSearch(catalog, query, 8);
      const context = prefilterCatalogForAiContext(catalog, deterministic.intent);
      const gemini = await maybeGenerate(
        deps.generateJson,
        `Consulta: ${query}\nIntención: ${JSON.stringify(deterministic.intent)}\nCatálogo compacto:\n${compactCatalogForPrompt(context)}\nDevuelve JSON {"productIds": string[], "explanation": string}`
      );
      const geminiIds = Array.isArray(gemini?.productIds)
        ? gemini!.productIds.filter((id): id is string => typeof id === 'string' && isMarketId(id))
        : [];
      const geminiProducts = catalogByIds(catalog, geminiIds).slice(0, 8);
      const products = geminiProducts.length > 0 ? geminiProducts : deterministic.products;
      const explanationRaw =
        typeof gemini?.explanation === 'string' && gemini.explanation.trim()
          ? gemini.explanation
          : `Interpreté tu búsqueda como ${deterministic.intent.need || 'catálogo'} ${deterministic.intent.species || ''}`.trim();
      const safe = sanitizeMarketAiOutput(explanationRaw);
      const payload = {
        blocked: safe.blocked,
        usedGemini: Boolean(gemini) && geminiProducts.length > 0 && !safe.blocked,
        fallback: !gemini || geminiProducts.length === 0 || safe.blocked,
        intent: deterministic.intent,
        products: safe.blocked ? [] : products,
        explanation: safe.text,
        contextProductCount: context.length,
        disclaimer: MARKET_AI_DISCLAIMER,
      };
      searchCache.set(cacheKey, payload);
      res.json(payload);
    } catch {
      res.status(503).json({ error: 'La búsqueda inteligente no está disponible.' });
    }
  });

  router.post('/ai/recommendations', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    if (!deps.checkRateLimit(`market-ai-reco:${user.uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Has solicitado muchas recomendaciones seguidas. Espera un momento.' });
      return;
    }
    const body = stripClinicalMarketPayload((req.body || {}) as Record<string, unknown>);
    try {
      const [{ catalog }, orders] = await Promise.all([
        loadPublicCatalog(deps.store),
        deps.store.listParentOrdersByBuyer(user.uid),
      ]);
      const pets = readPets(body);
      const recommendations = recommendOfficialProducts({
        catalog,
        pets,
        purchasedIds: purchasedProductIds(orders),
        limit: 6,
      });
      const context = recommendations.map((item) => item.product);
      const gemini = await maybeGenerate(
        deps.generateJson,
        `Mascotas (solo especie, tamaño y etapa): ${JSON.stringify(pets)}\nHistorial de recompra (ids): ${purchasedProductIds(orders).join(',')}\nCatálogo:\n${compactCatalogForPrompt(prefilterCatalogForAiContext(catalog, interpretMarketSearchIntent(pets.map((pet) => pet.species).join(' '))))}\nDevuelve JSON {"productIds": string[], "summary": string}`
      );
      const geminiIds = Array.isArray(gemini?.productIds)
        ? gemini!.productIds.filter((id): id is string => typeof id === 'string')
        : [];
      const geminiProducts = catalogByIds(catalog, geminiIds);
      const summary = sanitizeMarketAiOutput(
        typeof gemini?.summary === 'string'
          ? gemini.summary
          : 'Recomendaciones según especie, etapa y tu historial de compras en Zoovio Market.'
      );
      res.json({
        blocked: summary.blocked,
        usedGemini: Boolean(gemini) && geminiProducts.length > 0 && !summary.blocked,
        fallback: !gemini || geminiProducts.length === 0,
        recommendations: summary.blocked
          ? []
          : geminiProducts.length > 0
            ? recommendOfficialProducts({ catalog: geminiProducts, pets, purchasedIds: purchasedProductIds(orders), limit: 6 })
            : recommendations,
        summary: summary.text,
        contextProductCount: context.length,
        disclaimer: MARKET_AI_DISCLAIMER,
      });
    } catch {
      res.status(503).json({ error: 'Las recomendaciones no están disponibles.' });
    }
  });

  router.post('/ai/compare', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    if (!deps.checkRateLimit(`market-ai-compare:${user.uid}`, 12, 60_000)) {
      res.status(429).json({ error: 'Has comparado demasiadas veces seguidas. Espera un momento.' });
      return;
    }
    const body = stripClinicalMarketPayload((req.body || {}) as Record<string, unknown>);
    const productIds = Array.isArray(body.productIds)
      ? body.productIds.filter((id): id is string => typeof id === 'string' && isMarketId(id)).slice(0, MARKET_AI_MAX_COMPARE_PRODUCTS)
      : [];
    if (productIds.length < 2) {
      res.status(400).json({ error: 'Selecciona al menos dos productos publicados para comparar.' });
      return;
    }
    try {
      const { catalog } = await loadPublicCatalog(deps.store);
      const selected = catalogByIds(catalog, productIds);
      if (selected.length < 2) {
        res.status(404).json({ error: 'Solo se pueden comparar productos publicados y aprobados.' });
        return;
      }
      const pets = readPets(body);
      const cacheKey = marketAiCacheKey(['compare', selected.map((item) => item.id).join(','), JSON.stringify(pets)]);
      const cached = compareCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }
      const deterministic = compareOfficialProducts({ products: selected, pets });
      const gemini = await maybeGenerate(
        deps.generateJson,
        `Compara estos productos y recomienda uno sin diagnosticar:\n${compactCatalogForPrompt(selected)}\nMascotas: ${JSON.stringify(pets)}\nDevuelve JSON {"recommendedProductId": string, "recommendation": string}`
      );
      const recommendedProductId =
        typeof gemini?.recommendedProductId === 'string' && selected.some((item) => item.id === gemini.recommendedProductId)
          ? gemini.recommendedProductId
          : deterministic.recommendedProductId;
      const safe = sanitizeMarketAiOutput(
        typeof gemini?.recommendation === 'string' ? gemini.recommendation : deterministic.recommendation
      );
      const payload: MarketCompareResult & { usedGemini: boolean; fallback: boolean; blocked: boolean } = {
        ...deterministic,
        recommendedProductId: safe.blocked ? deterministic.recommendedProductId : recommendedProductId,
        recommendation: safe.text,
        usedGemini: Boolean(gemini) && !safe.blocked,
        fallback: !gemini || safe.blocked,
        blocked: safe.blocked,
      };
      compareCache.set(cacheKey, payload);
      res.json(payload);
    } catch {
      res.status(503).json({ error: 'El comparador no está disponible.' });
    }
  });

  router.post('/ai/assistant', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    if (!deps.checkRateLimit(`market-ai-assistant:${user.uid}`, 15, 60_000)) {
      res.status(429).json({ error: 'Has enviado muchos mensajes seguidos. Espera un momento.' });
      return;
    }
    const body = stripClinicalMarketPayload((req.body || {}) as Record<string, unknown>);
    const message = sanitizeMarketText(body.message, 500);
    if (!message) {
      res.status(400).json({ error: 'Escribe un mensaje para el asistente de compras.' });
      return;
    }
    if (detectClinicalMarketRequest(message)) {
      const blocked: MarketAssistantResult & { usedGemini: boolean; fallback: boolean } = {
        blocked: true,
        reply: MARKET_CLINICAL_REFERRAL_ES,
        products: [],
        compareProductIds: [],
        disclaimer: MARKET_AI_DISCLAIMER,
        usedGemini: false,
        fallback: true,
      };
      res.json(blocked);
      return;
    }
    try {
      const { catalog } = await loadPublicCatalog(deps.store);
      const pets = readPets(body);
      const cacheKey = marketAiCacheKey(['assistant', user.uid, message, catalog.length]);
      const cached = assistantCache.get(cacheKey);
      if (cached) {
        res.json(cached);
        return;
      }
      const deterministic = buildDeterministicAssistantReply({ message, catalog, pets });
      const intent = interpretMarketSearchIntent(message);
      const context = prefilterCatalogForAiContext(catalog, intent);
      const gemini = await maybeGenerate(
        deps.generateJson,
        `Mensaje del tutor: ${message}\nMascotas: ${JSON.stringify(pets)}\nCatálogo compacto:\n${compactCatalogForPrompt(context)}\nDevuelve JSON {"reply": string, "productIds": string[], "compareProductIds": string[]}`
      );
      const geminiIds = Array.isArray(gemini?.productIds)
        ? gemini!.productIds.filter((id): id is string => typeof id === 'string')
        : [];
      const geminiProducts = catalogByIds(catalog, geminiIds).slice(0, 4);
      const reply = sanitizeMarketAiOutput(typeof gemini?.reply === 'string' ? gemini.reply : deterministic.reply);
      const payload = {
        blocked: reply.blocked,
        reply: reply.text,
        products: reply.blocked
          ? []
          : (geminiProducts.length > 0
              ? geminiProducts
              : deterministic.products
                  .map((card) => catalog.find((item) => item.id === card.productId))
                  .filter((item): item is MarketAiCatalogProduct => Boolean(item))
            ).map((product) => ({
              productId: product.id,
              name: product.name,
              priceCop: product.priceCop,
              providerName: product.providerName,
              stock: product.stock,
              reason: 'Opción publicada del catálogo oficial',
            })),
        compareProductIds: reply.blocked
          ? []
          : Array.isArray(gemini?.compareProductIds)
            ? gemini!.compareProductIds.filter((id): id is string => typeof id === 'string').slice(0, 4)
            : deterministic.compareProductIds,
        disclaimer: MARKET_AI_DISCLAIMER,
        usedGemini: Boolean(gemini) && !reply.blocked,
        fallback: !gemini || reply.blocked,
      };
      if (!payload.products.length && !reply.blocked) {
        payload.products = deterministic.products;
      }
      assistantCache.set(cacheKey, payload);
      res.json(payload);
    } catch {
      res.status(503).json({ error: 'El asistente de compras no está disponible.' });
    }
  });

  router.post('/ai/petbot-suggestions', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    if (!deps.checkRateLimit(`market-ai-petbot:${user.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Too many requests' });
      return;
    }
    const body = stripClinicalMarketPayload((req.body || {}) as Record<string, unknown>);
    const query = sanitizeMarketText(body.query, 240);
    if (!query || detectClinicalMarketRequest(query)) {
      res.json({
        intro: detectClinicalMarketRequest(query) ? MARKET_CLINICAL_REFERRAL_ES : '',
        products: [],
        disclaimer: MARKET_AI_DISCLAIMER,
      });
      return;
    }
    try {
      const { catalog } = await loadPublicCatalog(deps.store);
      const suggestions = buildPetBotMarketSuggestions({
        catalog,
        query,
        pets: readPets(body),
      });
      res.json({ ...suggestions, disclaimer: MARKET_AI_DISCLAIMER, usedGemini: false, fallback: true });
    } catch {
      res.status(503).json({ error: 'Las sugerencias de Market no están disponibles.' });
    }
  });
}

export async function buildOfficialShoppingPromptContext(store: MarketStore, query = ''): Promise<string> {
  const { catalog } = await loadPublicCatalog(store);
  const intent = interpretMarketSearchIntent(query);
  const context = prefilterCatalogForAiContext(catalog, intent);
  return compactCatalogForPrompt(context);
}

export async function buildOfficialStoresAndCatalogPromptContext(store: MarketStore, query = ''): Promise<string> {
  const { providersById, catalog } = await loadPublicCatalog(store);
  return buildOfficialStoresAndCatalogPrompt({
    providers: [...providersById.values()],
    catalog,
    query,
    limit: 20,
  });
}
