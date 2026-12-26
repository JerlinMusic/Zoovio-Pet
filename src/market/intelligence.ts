/** Zoovio Market Fase 3 — búsqueda, recomendaciones, comparador y guardrails clínicos. */

import { filterCatalogProducts, isPublicCatalogProduct, matchesSpecies } from './catalog.ts';
import type {
  MarketLiveSpecies,
  MarketOrderRecord,
  MarketProductRecord,
  MarketProviderRecord,
} from './types.ts';

export const MARKET_AI_MAX_CONTEXT_PRODUCTS = 12;
export const MARKET_AI_MAX_COMPARE_PRODUCTS = 4;
export const MARKET_AI_CACHE_TTL_MS = 5 * 60 * 1000;
export const MARKET_AI_DISCLAIMER =
  'Las sugerencias de Zoovio Market son orientativas de compra y no diagnostican, no prescriben ni sustituyen el criterio de un médico veterinario.';

export const MARKET_CLINICAL_REFERRAL_ES =
  'Zoovio Market no diagnostica enfermedades ni prescribe medicamentos. Consulta a un médico veterinario para valoración, diagnóstico o tratamiento. Si hay signos de alarma, acude a urgencias veterinarias.';

const CLINICAL_REQUEST_PATTERNS: RegExp[] = [
  /\bdiagn[oó]stic/i,
  /\bdiagnosticar\b/i,
  /\bqu[eé]\s+enfermedad\b/i,
  /\bqu[eé]\s+tiene\s+(mi|el|la)\b/i,
  /\bprescrib/i,
  /\brecet(a|ar|ame|e)\b/i,
  /\bdosis\s+(de|exacta|recomendada)\b/i,
  /\b(antibi[oó]tico|ivermectina|meloxicam|tramadol|prednisona)\b/i,
  /\bmedicamento\s+para\b/i,
  /\btrata(r|miento)\s+(la|el|una|un)\s+(infecci[oó]n|enfermedad|virus|parvovirus|moquillo)\b/i,
  /\bformula(r)?\s+(un\s+)?(medicamento|f[aá]rmaco|tratamiento)\b/i,
];

const CLINICAL_OUTPUT_PATTERNS: RegExp[] = [
  /\bdiagn[oó]stico\s+(es|definitivo|confirmado)\b/i,
  /\bte\s+receto\b/i,
  /\bprescribo\b/i,
  /\bdosis\s+definitiva\b/i,
  /\bdebes\s+darle\s+exactamente\b/i,
  /\badministra\s+\d+\s*(mg|ml)\b/i,
];

const CLINICAL_FIELD_KEYS = [
  'allergies',
  'allergy',
  'chronicConditions',
  'permanentMedications',
  'medications',
  'diagnoses',
  'diagnosis',
  'clinicalNotes',
  'clinicalHistory',
  'healthProfile',
  'nutritionSummary',
  'vaccineAlerts',
  'labResults',
  'prescriptions',
] as const;

export type MarketPetLifeStage = 'cachorro' | 'adulto' | 'senior' | '';
export type MarketNeedKind =
  | 'alimentacion'
  | 'higiene'
  | 'juguetes'
  | 'accesorios'
  | 'descanso'
  | 'bienestar'
  | '';

export interface MarketSearchIntent {
  rawQuery: string;
  species: MarketLiveSpecies | '';
  lifeStage: MarketPetLifeStage;
  need: MarketNeedKind;
  maxPriceCop: number | null;
  keywords: string[];
}

export interface MarketAiCatalogProduct {
  id: string;
  providerId: string;
  providerName: string;
  name: string;
  brand: string;
  description: string;
  categoryId: string;
  subcategory: string;
  priceCop: number;
  stock: number;
  species: MarketLiveSpecies[];
  featured: boolean;
}

export interface MarketCompatibilityMark {
  petName: string;
  species: MarketLiveSpecies | '';
  compatible: boolean;
  label: string;
  reasons: string[];
}

export interface MarketRecommendationItem {
  product: MarketAiCatalogProduct;
  score: number;
  matchReasons: string[];
  compatibility: MarketCompatibilityMark[];
  repurchase: boolean;
}

export interface MarketCompareColumn {
  productId: string;
  name: string;
  brand: string;
  providerName: string;
  priceCop: number;
  stock: number;
  species: MarketLiveSpecies[];
  benefits: string[];
  compatibility: MarketCompatibilityMark[];
}

export interface MarketCompareResult {
  columns: MarketCompareColumn[];
  recommendedProductId: string;
  recommendation: string;
  disclaimer: string;
}

export interface MarketAssistantProductCard {
  productId: string;
  name: string;
  priceCop: number;
  providerName: string;
  stock: number;
  reason: string;
}

export interface MarketAssistantResult {
  blocked: boolean;
  reply: string;
  products: MarketAssistantProductCard[];
  compareProductIds: string[];
  disclaimer: string;
}

export interface MarketPetProfileInput {
  petName?: string;
  species?: string;
  size?: string;
  lifeStage?: string;
  weightKg?: number;
  characteristics?: string[];
}

export interface MarketAiCacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

const SPECIES_ALIASES: Array<{ keys: string[]; species: MarketLiveSpecies }> = [
  { keys: ['perro', 'perros', 'canino', 'caninos', 'cachorro', 'cachorros', 'dog'], species: 'perro' },
  { keys: ['gato', 'gatos', 'gata', 'felino', 'felinos', 'gatito', 'cat'], species: 'gato' },
  { keys: ['hamster', 'conejo', 'cobayo', 'cuyo', 'hurón', 'huron', 'roedor', 'pequenos', 'pequeños'], species: 'pequenos' },
  { keys: ['ave', 'aves', 'loro', 'periquito', 'canario', 'pajaro', 'pájaro'], species: 'aves' },
];

const NEED_ALIASES: Array<{ keys: string[]; need: MarketNeedKind; categoryId?: string }> = [
  { keys: ['alimento', 'comida', 'croqueta', 'croquetas', 'concentrado', 'nutricion', 'nutrición', 'pienso'], need: 'alimentacion', categoryId: 'alimentacion' },
  { keys: ['higiene', 'shampoo', 'champu', 'champú', 'baño', 'bano', 'pelaje', 'aseo'], need: 'higiene', categoryId: 'higiene' },
  { keys: ['juguete', 'juguetes', 'juego', 'enriquecimiento'], need: 'juguetes', categoryId: 'accesorios' },
  { keys: ['accesorio', 'accesorios', 'collar', 'correa', 'arnes', 'arnés', 'paseo'], need: 'accesorios', categoryId: 'accesorios' },
  { keys: ['cama', 'descanso', 'colchon', 'colchón'], need: 'descanso', categoryId: 'accesorios' },
  { keys: ['bienestar', 'snack', 'premio', 'premios'], need: 'bienestar' },
];

export function normalizeMarketAiText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function estimateMarketAiTokens(text: string): number {
  return Math.ceil(String(text || '').length / 4);
}

export function stripClinicalMarketPayload<T extends Record<string, unknown>>(payload: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(payload || {})) {
    if (CLINICAL_FIELD_KEYS.includes(key as (typeof CLINICAL_FIELD_KEYS)[number])) continue;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      clean[key] = stripClinicalMarketPayload(value as Record<string, unknown>);
      continue;
    }
    clean[key] = value;
  }
  return clean;
}

export function containsClinicalMarketFields(payload: unknown): boolean {
  if (!payload || typeof payload !== 'object') return false;
  const stack: unknown[] = [payload];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      stack.push(...current);
      continue;
    }
    for (const [key, value] of Object.entries(current as Record<string, unknown>)) {
      if (CLINICAL_FIELD_KEYS.includes(key as (typeof CLINICAL_FIELD_KEYS)[number])) return true;
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  return false;
}

export function detectClinicalMarketRequest(text: string): boolean {
  const value = String(text || '');
  if (/no\s+diagnost|sin\s+diagnost|no\s+prescrib|no\s+recet/i.test(value) && !/\b(diagnostica|prescribe|receta(me)?|dosis)\b/i.test(value)) {
    return false;
  }
  return CLINICAL_REQUEST_PATTERNS.some((pattern) => pattern.test(value));
}

export function sanitizeMarketAiOutput(text: string): { text: string; blocked: boolean } {
  const raw = String(text || '').trim();
  if (!raw) return { text: MARKET_AI_DISCLAIMER, blocked: false };
  if (CLINICAL_OUTPUT_PATTERNS.some((pattern) => pattern.test(raw))) {
    return { text: `${MARKET_CLINICAL_REFERRAL_ES} ${MARKET_AI_DISCLAIMER}`, blocked: true };
  }
  const withDisclaimer = /no sustituyen|no diagnostica|criterio de un m[eé]dico veterinario/i.test(raw)
    ? raw
    : `${raw}\n\n${MARKET_AI_DISCLAIMER}`;
  return { text: withDisclaimer, blocked: false };
}

export function mapPetSpeciesToLive(species?: string): MarketLiveSpecies | '' {
  const value = normalizeMarketAiText(species || '');
  if (!value) return '';
  if (value.includes('todo')) return 'todos';
  for (const entry of SPECIES_ALIASES) {
    if (entry.keys.some((key) => value.includes(normalizeMarketAiText(key)))) return entry.species;
  }
  if (value === 'perro' || value === 'gato' || value === 'pequenos' || value === 'aves') {
    return value;
  }
  return '';
}

export function mapLifeStage(value?: string, ageText?: string): MarketPetLifeStage {
  const haystack = normalizeMarketAiText(`${value || ''} ${ageText || ''}`);
  if (!haystack) return '';
  if (/(cachorro|gatito|kitten|puppy|joven|bebe|cria)/.test(haystack)) return 'cachorro';
  if (/(senior|anciano|mayor|geriatr)/.test(haystack)) return 'senior';
  const years = haystack.match(/(\d+)\s*(ano|años|year)/);
  if (years) {
    const n = Number(years[1]);
    if (n <= 1) return 'cachorro';
    if (n >= 8) return 'senior';
    return 'adulto';
  }
  if (/(adulto|adult)/.test(haystack)) return 'adulto';
  return '';
}

export function parseBudgetCop(text: string): number | null {
  const normalized = normalizeMarketAiText(text).replace(/\./g, '').replace(/,/g, '');
  const mil = normalized.match(/(?:menos de|hasta|maximo|presupuesto(?: de)?|por menos de)\s*(\d+)\s*mil/);
  if (mil) return Number(mil[1]) * 1000;
  const amount = normalized.match(/(?:menos de|hasta|maximo|presupuesto(?: de)?|por menos de)\s*\$?\s*(\d{4,8})/);
  if (amount) return Number(amount[1]);
  const looseMil = normalized.match(/(\d+)\s*mil(?:\s*pesos)?/);
  if (looseMil && /(presupuesto|hasta|menos|maximo)/.test(normalized)) return Number(looseMil[1]) * 1000;
  return null;
}

export function interpretMarketSearchIntent(query: string): MarketSearchIntent {
  const rawQuery = String(query || '').trim().slice(0, 240);
  const normalized = normalizeMarketAiText(rawQuery);
  let species: MarketLiveSpecies | '' = '';
  for (const entry of SPECIES_ALIASES) {
    if (entry.keys.some((key) => normalized.includes(normalizeMarketAiText(key)))) {
      species = entry.species;
      break;
    }
  }
  let need: MarketNeedKind = '';
  for (const entry of NEED_ALIASES) {
    if (entry.keys.some((key) => normalized.includes(normalizeMarketAiText(key)))) {
      need = entry.need;
      break;
    }
  }
  const keywords = normalized
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3)
    .filter((token) => !['para', 'con', 'una', 'unos', 'las', 'los', 'del', 'por', 'que', 'the'].includes(token))
    .slice(0, 8);
  return {
    rawQuery,
    species,
    lifeStage: mapLifeStage('', rawQuery),
    need,
    maxPriceCop: parseBudgetCop(rawQuery),
    keywords,
  };
}

export function toAiCatalogProduct(
  product: MarketProductRecord,
  provider: MarketProviderRecord
): MarketAiCatalogProduct {
  if (!provider.publicStoreId) throw new Error('Provider is missing its public store identifier');
  return {
    id: product.id,
    // Public identifier only: the internal providerId is the owner's UID.
    providerId: provider.publicStoreId,
    providerName: provider.commercialName || 'Proveedor aliado',
    name: product.name,
    brand: product.brand,
    description: product.description.slice(0, 180),
    categoryId: product.categoryId,
    subcategory: product.subcategory,
    priceCop: product.priceCop,
    stock: product.stock,
    species: [...product.species],
    featured: product.featured,
  };
}

export function listPublicAiCatalog(
  products: readonly MarketProductRecord[],
  providersById: ReadonlyMap<string, MarketProviderRecord>
): MarketAiCatalogProduct[] {
  return products
    .filter((product) => {
      const provider = providersById.get(product.providerId);
      return Boolean(provider?.publicStoreId) && isPublicCatalogProduct(product, provider);
    })
    .map((product) => toAiCatalogProduct(product, providersById.get(product.providerId)!));
}

function needMatches(product: MarketAiCatalogProduct, need: MarketNeedKind): boolean {
  if (!need) return true;
  const haystack = normalizeMarketAiText(
    [product.name, product.description, product.categoryId, product.subcategory, product.brand].join(' ')
  );
  if (need === 'alimentacion') return product.categoryId.startsWith('alimentacion') || /alimento|croqueta|concentrado/.test(haystack);
  if (need === 'higiene') return product.categoryId.startsWith('higiene') || /shampoo|champu|higiene|bano/.test(haystack);
  if (need === 'juguetes') return /juguete|juego|pelota|interact/.test(haystack);
  if (need === 'descanso') return /cama|descanso|colchon/.test(haystack);
  if (need === 'accesorios') return product.categoryId.startsWith('accesorios');
  if (need === 'bienestar') return /snack|premio|bienestar/.test(haystack) || product.categoryId.startsWith('alimentacion');
  return true;
}

function lifeStageMatches(product: MarketAiCatalogProduct, stage: MarketPetLifeStage): boolean {
  if (!stage) return true;
  const haystack = normalizeMarketAiText([product.name, product.description, product.subcategory].join(' '));
  if (stage === 'cachorro') return /cachorro|gatito|junior|puppy|kitten|joven/.test(haystack) || !/(senior|adulto)/.test(haystack);
  if (stage === 'senior') return /senior|adulto mayor|7\+|articul/.test(haystack) || /adulto/.test(haystack);
  if (stage === 'adulto') return /adulto|adult/.test(haystack) || !/(cachorro|gatito|senior)/.test(haystack);
  return true;
}

export function scoreCatalogProduct(product: MarketAiCatalogProduct, intent: MarketSearchIntent): number {
  let score = 0;
  const haystack = normalizeMarketAiText(
    [product.name, product.brand, product.description, product.subcategory, product.providerName, product.categoryId].join(' ')
  );
  if (intent.species && matchesSpecies(product.species, intent.species)) score += 12;
  else if (intent.species && !product.species.includes('todos')) score -= 20;
  if (intent.need && needMatches(product, intent.need)) score += 10;
  if (intent.lifeStage && lifeStageMatches(product, intent.lifeStage)) score += 6;
  if (intent.maxPriceCop != null) {
    if (product.priceCop <= intent.maxPriceCop) score += 8;
    else score -= 15;
  }
  for (const keyword of intent.keywords) {
    if (haystack.includes(keyword)) score += 3;
  }
  if (product.stock > 0) score += 2;
  if (product.featured) score += 1;
  return score;
}

export function deterministicSmartSearch(
  catalog: readonly MarketAiCatalogProduct[],
  query: string,
  limit = 8
): { intent: MarketSearchIntent; products: MarketAiCatalogProduct[] } {
  const intent = interpretMarketSearchIntent(query);
  const ranked = catalog
    .map((product) => ({ product, score: scoreCatalogProduct(product, intent) }))
    .filter((entry) => {
      if (intent.species && !matchesSpecies(entry.product.species, intent.species) && !entry.product.species.includes('todos')) {
        return false;
      }
      if (intent.need && !needMatches(entry.product, intent.need)) return false;
      if (intent.maxPriceCop != null && entry.product.priceCop > intent.maxPriceCop) return false;
      return entry.score >= 8;
    })
    .sort((a, b) => b.score - a.score || a.product.priceCop - b.product.priceCop)
    .slice(0, limit)
    .map((entry) => entry.product);
  if (ranked.length > 0) return { intent, products: ranked };
  const fallback = catalog
    .filter((product) => product.stock > 0)
    .slice(0, limit);
  return { intent, products: fallback };
}

export function prefilterCatalogForAiContext(
  catalog: readonly MarketAiCatalogProduct[],
  intent: MarketSearchIntent,
  limit = MARKET_AI_MAX_CONTEXT_PRODUCTS
): MarketAiCatalogProduct[] {
  const ranked = catalog
    .map((product) => ({ product, score: scoreCatalogProduct(product, intent) }))
    .filter((entry) => {
      if (intent.species && !matchesSpecies(entry.product.species, intent.species) && !entry.product.species.includes('todos')) {
        return false;
      }
      if (intent.maxPriceCop != null && entry.product.priceCop > intent.maxPriceCop) return false;
      return entry.score > 0 || !intent.rawQuery;
    })
    .sort((a, b) => b.score - a.score || a.product.priceCop - b.product.priceCop)
    .slice(0, limit)
    .map((entry) => entry.product);
  return ranked.length > 0 ? ranked : catalog.filter((product) => product.stock > 0).slice(0, limit);
}

export function compactCatalogForPrompt(products: readonly MarketAiCatalogProduct[]): string {
  return products
    .map(
      (product) =>
        `${product.id}|${product.name}|${product.brand}|${product.providerName}|${product.priceCop}|stock:${product.stock}|${product.species.join(',')}|${product.categoryId}|${product.description.slice(0, 80)}`
    )
    .join('\n');
}

export function buildOfficialStoresAndCatalogPrompt(params: {
  providers: readonly MarketProviderRecord[];
  catalog: readonly MarketAiCatalogProduct[];
  query?: string;
  limit?: number;
}): string {
  const approvedProviders = params.providers.filter((provider) => provider.status === 'aprobado');
  const countByProviderId = new Map<string, number>();
  for (const product of params.catalog) {
    countByProviderId.set(product.providerId, (countByProviderId.get(product.providerId) || 0) + 1);
  }
  const storeLines = approvedProviders.length > 0
    ? approvedProviders.slice(0, 20).map((provider) => {
        const productCount = countByProviderId.get(provider.id) || 0;
        const city = provider.city || 'Colombia';
        return `- ${provider.commercialName} (${city}) | Tipo: ${provider.vendorType} | Productos publicados: ${productCount}`;
      })
    : ['- No hay tiendas aprobadas con catálogo público en este momento.'];

  const limit = Math.max(6, Math.min(30, params.limit ?? 18));
  const intent = interpretMarketSearchIntent(params.query || '');
  const matched = params.query ? prefilterCatalogForAiContext(params.catalog, intent, limit) : [];
  const seenIds = new Set(matched.map((item) => item.id));
  const combined = [
    ...matched,
    ...params.catalog.filter((item) => !seenIds.has(item.id)),
  ].slice(0, limit);

  const productLines = combined.length > 0
    ? combined.map(
        (product) =>
          `${product.id}|${product.name}|${product.brand}|Tienda:${product.providerName}|${product.priceCop} COP|${product.stock > 0 ? `stock:${product.stock}` : 'AGOTADO'}|${product.species.join(',')}|${product.categoryId}|${product.description.slice(0, 80)}`
      )
    : ['Sin productos publicados actualmente.'];

  return [
    `TIENDAS Y COMERCIOS APROBADOS EN ZOOVIO MARKET (${approvedProviders.length}):`,
    ...storeLines,
    `CATÁLOGO PUBLICADO (${params.catalog.length} total, mostrando ${combined.length}):`,
    ...productLines,
  ].join('\n');
}

export function fullCatalogPromptSize(products: readonly MarketProductRecord[]): number {
  return estimateMarketAiTokens(JSON.stringify(products));
}

export function compactCatalogPromptSize(products: readonly MarketAiCatalogProduct[]): number {
  return estimateMarketAiTokens(compactCatalogForPrompt(products));
}

export function evaluateSpeciesCompatibility(
  product: MarketAiCatalogProduct,
  pet: MarketPetProfileInput
): MarketCompatibilityMark {
  const species = mapPetSpeciesToLive(pet.species);
  const petName = (pet.petName || 'tu mascota').slice(0, 40);
  const compatible = !species || matchesSpecies(product.species, species) || product.species.includes('todos');
  const reasons: string[] = [];
  if (compatible && species) reasons.push(`Apto para ${species === 'pequenos' ? 'pequeños mamíferos' : species}`);
  if (!compatible) reasons.push(`No está indicado para ${species}`);
  const stage = mapLifeStage(pet.lifeStage, pet.lifeStage);
  if (stage && lifeStageMatches(product, stage)) reasons.push(`Encaja con etapa ${stage}`);
  return {
    petName,
    species,
    compatible,
    label: compatible ? `Compatible con ${petName}` : `No compatible con ${petName}`,
    reasons,
  };
}

export function purchasedProductIds(orders: readonly MarketOrderRecord[]): string[] {
  const ids = new Set<string>();
  for (const order of orders) {
    if (order.status === 'cancelado' || order.status === 'expirado') continue;
    for (const item of order.items) ids.add(item.productId);
  }
  return [...ids];
}

export function recommendOfficialProducts(params: {
  catalog: readonly MarketAiCatalogProduct[];
  pets: readonly MarketPetProfileInput[];
  purchasedIds?: readonly string[];
  limit?: number;
}): MarketRecommendationItem[] {
  const pets = params.pets.length > 0 ? params.pets : [{ petName: 'tu mascota' }];
  const purchased = new Set(params.purchasedIds || []);
  const scored: MarketRecommendationItem[] = [];

  for (const product of params.catalog) {
    if (product.stock <= 0) continue;
    const compatibility = pets.map((pet) => evaluateSpeciesCompatibility(product, pet));
    if (compatibility.every((mark) => !mark.compatible) && pets.some((pet) => mapPetSpeciesToLive(pet.species))) {
      continue;
    }
    let score = 0;
    const matchReasons: string[] = [];
    for (const mark of compatibility) {
      if (mark.compatible) {
        score += 10;
        matchReasons.push(mark.label);
      }
    }
    for (const pet of pets) {
      const stage = mapLifeStage(pet.lifeStage);
      if (stage && lifeStageMatches(product, stage)) {
        score += 4;
        matchReasons.push(`Etapa ${stage}`);
      }
      const size = normalizeMarketAiText(pet.size || '');
      if (size && normalizeMarketAiText(product.description + product.name).includes(size)) {
        score += 2;
      }
    }
    const repurchase = purchased.has(product.id);
    if (repurchase) {
      score += 8;
      matchReasons.push('Recompra según tu historial de pedidos');
    }
    if (product.featured) score += 2;
    scored.push({
      product,
      score,
      matchReasons: Array.from(new Set(matchReasons)).slice(0, 4),
      compatibility,
      repurchase,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.product.priceCop - b.product.priceCop)
    .slice(0, params.limit ?? 6);
}

export function buildProductBenefits(product: MarketAiCatalogProduct): string[] {
  const benefits = [
    product.subcategory || product.categoryId,
    product.species.map((item) => item).join(', '),
    product.stock > 0 ? `${product.stock} disponibles` : 'Sin existencias',
  ];
  const haystack = normalizeMarketAiText(`${product.name} ${product.description}`);
  if (/adulto/.test(haystack)) benefits.push('Fórmula o diseño para adultos');
  if (/senior|articul|ortoped/.test(haystack)) benefits.push('Soporte para etapa senior o descanso');
  if (/cachorro|gatito/.test(haystack)) benefits.push('Pensado para etapa joven');
  if (/hipoalerg|suave|avena/.test(haystack)) benefits.push('Cuidado suave de higiene');
  return Array.from(new Set(benefits.filter(Boolean))).slice(0, 5);
}

export function compareOfficialProducts(params: {
  products: readonly MarketAiCatalogProduct[];
  pets?: readonly MarketPetProfileInput[];
}): MarketCompareResult {
  const pets = params.pets || [];
  const columns: MarketCompareColumn[] = params.products.map((product) => ({
    productId: product.id,
    name: product.name,
    brand: product.brand,
    providerName: product.providerName,
    priceCop: product.priceCop,
    stock: product.stock,
    species: [...product.species],
    benefits: buildProductBenefits(product),
    compatibility: pets.map((pet) => evaluateSpeciesCompatibility(product, pet)),
  }));

  const ranked = [...params.products].sort((a, b) => {
    const aCompat = pets.filter((pet) => evaluateSpeciesCompatibility(a, pet).compatible).length;
    const bCompat = pets.filter((pet) => evaluateSpeciesCompatibility(b, pet).compatible).length;
    const aScore = aCompat * 10 + (a.stock > 0 ? 4 : 0) + (a.featured ? 1 : 0) - a.priceCop / 100000;
    const bScore = bCompat * 10 + (b.stock > 0 ? 4 : 0) + (b.featured ? 1 : 0) - b.priceCop / 100000;
    return bScore - aScore;
  });
  const winner = ranked[0];
  return {
    columns,
    recommendedProductId: winner?.id || '',
    recommendation: winner
      ? `Según precio, stock y compatibilidad, ${winner.name} de ${winner.providerName} es la opción más equilibrada del grupo comparado.`
      : 'Selecciona al menos dos productos publicados para comparar.',
    disclaimer: MARKET_AI_DISCLAIMER,
  };
}

export function detectShoppingTopic(text: string): boolean {
  const normalized = normalizeMarketAiText(text);
  return /(alimento|comida|croqueta|concentrado|pienso|nutricion|higiene|shampoo|champu|bano|juguete|accesorio|collar|correa|arnes|cama|snack|premio|market|comprar|compra|compro|tienda|tiendas|catalogo|proveedor|comercio|aliado|disponib|stock|agotado|precio|cuesta|vale|cuanto|oferta|descuento|cupon|arena|arenilla|rascador|plato|bebedero|comedero|transportadora|guacal|cepillo|suplemento|vitamina|carrito|agregar|pedir|reposicion|suscripcion|venden|donde compro|shop|store|buy|price)/.test(
    normalized
  );
}

export function buildPetBotMarketSuggestions(params: {
  catalog: readonly MarketAiCatalogProduct[];
  query: string;
  pets?: readonly MarketPetProfileInput[];
}): { intro: string; products: MarketAssistantProductCard[] } {
  const pets = params.pets || [];
  const search = deterministicSmartSearch(params.catalog, params.query, 6);
  const recs = recommendOfficialProducts({
    catalog: params.catalog,
    pets,
    limit: 6,
  });
  const byId = new Map<string, { product: MarketAiCatalogProduct; reason: string; compatCount: number }>();
  for (const product of search.products) {
    const compatCount = pets.filter((pet) => evaluateSpeciesCompatibility(product, pet).compatible).length;
    byId.set(product.id, {
      product,
      compatCount,
      reason: product.stock > 0 ? `Disponible en ${product.providerName}` : `Agotado en ${product.providerName}`,
    });
  }
  for (const rec of recs) {
    if (!byId.has(rec.product.id)) {
      byId.set(rec.product.id, {
        product: rec.product,
        compatCount: rec.compatibility.filter((c) => c.compatible).length,
        reason: rec.matchReasons[0] || `Disponible en ${rec.product.providerName}`,
      });
    }
  }
  const picked = [...byId.values()]
    .sort((a, b) => {
      const aAvail = a.product.stock > 0 ? 1 : 0;
      const bAvail = b.product.stock > 0 ? 1 : 0;
      return bAvail - aAvail || b.compatCount - a.compatCount;
    })
    .slice(0, 4);
  return {
    intro:
      'Opciones publicadas de Zoovio Market según tu consulta y mascotas seleccionadas. Son sugerencias de compra, no un diagnóstico ni una fórmula veterinaria.',
    products: picked.map(({ product, reason }) => ({
      productId: product.id,
      name: product.name,
      priceCop: product.priceCop,
      providerName: product.providerName,
      stock: product.stock,
      reason,
    })),
  };
}

export function buildDeterministicAssistantReply(params: {
  message: string;
  catalog: readonly MarketAiCatalogProduct[];
  pets?: readonly MarketPetProfileInput[];
}): MarketAssistantResult {
  if (detectClinicalMarketRequest(params.message)) {
    return {
      blocked: true,
      reply: MARKET_CLINICAL_REFERRAL_ES,
      products: [],
      compareProductIds: [],
      disclaimer: MARKET_AI_DISCLAIMER,
    };
  }
  const search = deterministicSmartSearch(params.catalog, params.message, 4);
  const recs = recommendOfficialProducts({
    catalog: params.catalog,
    pets: params.pets || [],
    limit: 4,
  });
  const products = (search.products.length > 0 ? search.products : recs.map((item) => item.product)).slice(0, 4);
  const names = products.map((product) => `${product.name} (${product.providerName})`).join(', ');
  return {
    blocked: false,
    reply: products.length
      ? `Encontré estas opciones publicadas en el catálogo oficial: ${names}. Puedes compararlas o agregarlas al carrito real de Zoovio Market.`
      : 'No hay productos publicados que coincidan ahora. Prueba con otra necesidad, especie o presupuesto.',
    products: products.map((product) => ({
      productId: product.id,
      name: product.name,
      priceCop: product.priceCop,
      providerName: product.providerName,
      stock: product.stock,
      reason: search.intent.need ? `Coincide con ${search.intent.need}` : 'Opción disponible del catálogo oficial',
    })),
    compareProductIds: products.slice(0, 2).map((product) => product.id),
    disclaimer: MARKET_AI_DISCLAIMER,
  };
}

export function parseGeminiJsonObject(raw: string): Record<string, unknown> | null {
  const text = String(raw || '').trim();
  if (!text) return null;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  try {
    const parsed = JSON.parse(candidate);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try {
        const parsed = JSON.parse(candidate.slice(start, end + 1));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}

export function createMarketAiCache<T>(ttlMs = MARKET_AI_CACHE_TTL_MS) {
  const store = new Map<string, MarketAiCacheEntry<T>>();
  return {
    get(key: string, now = Date.now()): T | undefined {
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expiresAtMs <= now) {
        store.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key: string, value: T, now = Date.now()): void {
      if (store.size >= 200) {
        const first = store.keys().next().value;
        if (first) store.delete(first);
      }
      store.set(key, { value, expiresAtMs: now + ttlMs });
    },
    size(): number {
      return store.size;
    },
  };
}

export function marketAiCacheKey(parts: Array<string | number | null | undefined>): string {
  return parts.map((part) => String(part ?? '')).join('::').slice(0, 400);
}

export function filterPublishedCatalogRecords(
  products: readonly MarketProductRecord[],
  providersById: ReadonlyMap<string, MarketProviderRecord>
): MarketProductRecord[] {
  return filterCatalogProducts(products, providersById, {});
}

export const MARKET_AI_SYSTEM_INSTRUCTION = `Eres el asistente de compras de Zoovio Market.
Responde SOLO con JSON válido.
Nunca diagnostiques enfermedades, nunca prescribas medicamentos, nunca indiques dosis y nunca sustituyas el criterio veterinario.
Si la consulta pide diagnóstico o prescripción, responde blocked=true y deriva al veterinario.
Usa únicamente los productos del catálogo compacto. No inventes precios, stock ni proveedores.
No solicites ni menciones datos clínicos de Zoovio Health.`;
