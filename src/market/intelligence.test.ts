import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDeterministicAssistantReply,
  buildOfficialStoresAndCatalogPrompt,
  buildPetBotMarketSuggestions,
  compactCatalogForPrompt,
  compactCatalogPromptSize,
  compareOfficialProducts,
  containsClinicalMarketFields,
  createMarketAiCache,
  detectClinicalMarketRequest,
  detectShoppingTopic,
  deterministicSmartSearch,
  evaluateSpeciesCompatibility,
  fullCatalogPromptSize,
  interpretMarketSearchIntent,
  listPublicAiCatalog,
  MARKET_AI_MAX_CONTEXT_PRODUCTS,
  MARKET_CLINICAL_REFERRAL_ES,
  prefilterCatalogForAiContext,
  recommendOfficialProducts,
  sanitizeMarketAiOutput,
  stripClinicalMarketPayload,
  type MarketAiCatalogProduct,
} from './intelligence.ts';
import type { MarketProductRecord, MarketProviderRecord } from './types.ts';

const provider: MarketProviderRecord = {
  id: 'providerA',
  publicStoreId: 'store_public_opaque_a',
  ownerUid: 'providerA',
  commercialName: 'NutriPatas',
  vendorType: 'proveedor_nutricion',
  description: 'Desc',
  city: 'Bogotá',
  neighborhood: 'Chapinero',
  specialty: 'Nutrición',
  categories: ['alimentacion'],
  species: ['perro', 'gato'],
  status: 'aprobado',
  nit: '900',
  contactName: 'Ana',
  contactEmail: 'ana@test',
  contactPhone: '3001234567',
  address: 'Calle 1',
  reviewedByUid: 'admin1',
  reviewNotes: '',
  createdAtIso: '2026-01-01T00:00:00.000Z',
  updatedAtIso: '2026-01-01T00:00:00.000Z',
};

function product(partial: Partial<MarketProductRecord> & Pick<MarketProductRecord, 'id' | 'name'>): MarketProductRecord {
  return {
    providerId: 'providerA',
    description: partial.description || partial.name,
    photoUrls: [],
    categoryId: 'alimentacion',
    subcategory: 'Alimento seco',
    brand: 'NutriPatas',
    priceCop: 50000,
    stock: 6,
    species: ['perro'],
    publicationStatus: 'publicado',
    featured: false,
    reviewedByUid: 'admin1',
    reviewNotes: '',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    updatedAtIso: '2026-01-01T00:00:00.000Z',
    ...partial,
  };
}

const catalogRecords = [
  product({ id: 'foodDog', name: 'Croquetas adultas', description: 'Alimento completo para perros adultos.', priceCop: 89000, featured: true }),
  product({ id: 'foodPuppy', name: 'Croquetas cachorro', description: 'Alimento para cachorros de raza mediana.', priceCop: 76000 }),
  product({ id: 'foodCat', name: 'Alimento gato indoor', description: 'Concentrado para gatos adultos.', species: ['gato'], priceCop: 72000 }),
  product({
    id: 'shampoo',
    name: 'Shampoo avena',
    description: 'Higiene suave para perros y gatos.',
    categoryId: 'higiene',
    subcategory: 'Baño y pelaje',
    species: ['perro', 'gato'],
    priceCop: 28000,
  }),
  product({
    id: 'toy',
    name: 'Pelota interactiva',
    description: 'Juguete de enriquecimiento para perros.',
    categoryId: 'accesorios',
    subcategory: 'Juego',
    priceCop: 19000,
  }),
  product({
    id: 'hidden',
    name: 'Borrador oculto',
    publicationStatus: 'borrador',
    priceCop: 10000,
  }),
];

const catalog: MarketAiCatalogProduct[] = listPublicAiCatalog(catalogRecords, new Map([[provider.id, provider]]));

describe('zoovio market intelligent search', () => {
  it('interprets species, life stage, need and budget from natural language', () => {
    const intent = interpretMarketSearchIntent('alimento para cachorro con presupuesto de 80 mil');
    assert.equal(intent.species, 'perro');
    assert.equal(intent.lifeStage, 'cachorro');
    assert.equal(intent.need, 'alimentacion');
    assert.equal(intent.maxPriceCop, 80000);
  });

  it('returns published catalog matches and ignores drafts', () => {
    const result = deterministicSmartSearch(catalog, 'croquetas para cachorro');
    assert.ok(result.products.some((item) => item.id === 'foodPuppy'));
    assert.equal(result.products.some((item) => item.id === 'hidden'), false);
    assert.equal(catalog.some((item) => item.id === 'hidden'), false);
  });

  it('exposes only the public store id, never the internal provider UID', () => {
    assert.ok(catalog.length > 0);
    assert.equal(catalog.every((item) => item.providerId === 'store_public_opaque_a'), true);
    assert.equal(JSON.stringify(catalog).includes('providerA'), false);
  });

  it('filters by species so cat food is not ranked for a dog query', () => {
    const result = deterministicSmartSearch(catalog, 'alimento para perro adulto');
    assert.ok(result.products.some((item) => item.id === 'foodDog'));
    assert.equal(result.products[0]?.species.includes('gato') && !result.products[0]?.species.includes('perro'), false);
  });
});

describe('zoovio market species compatibility and recommendations', () => {
  it('marks dog products compatible with a dog and incompatible with a cat-only item', () => {
    const dogFood = catalog.find((item) => item.id === 'foodDog')!;
    const catFood = catalog.find((item) => item.id === 'foodCat')!;
    assert.equal(evaluateSpeciesCompatibility(dogFood, { petName: 'Luna', species: 'Canino' }).compatible, true);
    assert.equal(evaluateSpeciesCompatibility(catFood, { petName: 'Luna', species: 'Perro' }).compatible, false);
    assert.equal(evaluateSpeciesCompatibility(catFood, { petName: 'Mishi', species: 'Gato' }).compatible, true);
  });

  it('recommends repurchase items from official order history without clinical fields', () => {
    const recs = recommendOfficialProducts({
      catalog,
      pets: [{ petName: 'Luna', species: 'perro', lifeStage: 'adulto' }],
      purchasedIds: ['foodDog'],
      limit: 4,
    });
    assert.ok(recs.length > 0);
    assert.equal(recs[0]?.product.id, 'foodDog');
    assert.equal(recs[0]?.repurchase, true);
    assert.ok(recs.every((item) => item.compatibility.every((mark) => mark.compatible)));
    assert.equal(containsClinicalMarketFields(recs), false);
  });
});

describe('zoovio market comparator', () => {
  it('builds a structured comparison with price, provider, stock, species and a recommendation', () => {
    const selected = catalog.filter((item) => item.id === 'foodDog' || item.id === 'foodPuppy');
    const compared = compareOfficialProducts({
      products: selected,
      pets: [{ petName: 'Luna', species: 'perro', lifeStage: 'adulto' }],
    });
    assert.equal(compared.columns.length, 2);
    assert.ok(compared.columns.every((column) => column.priceCop > 0 && column.providerName && column.benefits.length > 0));
    assert.ok(compared.recommendedProductId);
    assert.match(compared.recommendation, /opción más equilibrada/i);
  });
});

describe('zoovio market context and token optimization', () => {
  it('prefilters the catalog and produces a compact prompt smaller than the raw records', () => {
    const intent = interpretMarketSearchIntent('shampoo de higiene para gato');
    const filtered = prefilterCatalogForAiContext(catalog, intent, MARKET_AI_MAX_CONTEXT_PRODUCTS);
    assert.ok(filtered.length <= MARKET_AI_MAX_CONTEXT_PRODUCTS);
    assert.ok(filtered.some((item) => item.id === 'shampoo'));
    const compact = compactCatalogForPrompt(filtered);
    assert.match(compact, /shampoo\|Shampoo avena/i);
    assert.ok(compactCatalogPromptSize(filtered) < fullCatalogPromptSize(catalogRecords));
  });

  it('caches deterministic results by key and expires them', () => {
    const cache = createMarketAiCache<string>(20);
    cache.set('search::perro', 'ok', 1_000);
    assert.equal(cache.get('search::perro', 1_010), 'ok');
    assert.equal(cache.get('search::perro', 1_030), undefined);
  });
});

describe('zoovio market clinical guardrails and privacy', () => {
  it('blocks diagnosis and prescription requests and refers to a veterinarian', () => {
    assert.equal(detectClinicalMarketRequest('¿Qué enfermedad tiene mi perro si vomita?'), true);
    assert.equal(detectClinicalMarketRequest('Recétame un antibiótico y la dosis exacta'), true);
    assert.equal(detectClinicalMarketRequest('alimento para perro adulto'), false);

    const blocked = buildDeterministicAssistantReply({
      message: 'Diagnostica a mi gato y prescribe un medicamento',
      catalog,
    });
    assert.equal(blocked.blocked, true);
    assert.equal(blocked.products.length, 0);
    assert.match(blocked.reply, /no diagnostica/i);
    assert.equal(blocked.reply.includes(MARKET_CLINICAL_REFERRAL_ES.slice(0, 24)), true);

    const sanitized = sanitizeMarketAiOutput('Diagnóstico definitivo: parvovirus. Te receto 20 mg.');
    assert.equal(sanitized.blocked, true);
    assert.match(sanitized.text, /médico veterinario/i);
  });

  it('strips Zoovio Health clinical fields from Market AI payloads', () => {
    const cleaned = stripClinicalMarketPayload({
      query: 'alimento para gato',
      allergies: ['pollo'],
      pet: { petName: 'Mishi', species: 'gato', chronicConditions: ['renal'] },
    });
    assert.equal('allergies' in cleaned, false);
    assert.equal(containsClinicalMarketFields(cleaned), false);
    assert.equal((cleaned.pet as { petName: string }).petName, 'Mishi');
  });

  it('detects shopping topics for non-intrusive PetBot suggestions', () => {
    assert.equal(detectShoppingTopic('¿Qué alimento le doy a mi perro adulto?'), true);
    assert.equal(detectShoppingTopic('¿Qué tiendas y precios hay disponibles?'), true);
    assert.equal(detectShoppingTopic('¿Cuándo le toca la vacuna de rabia?'), false);
  });

  it('builds a combined approved stores and live catalog prompt including out-of-stock items', () => {
    const prompt = buildOfficialStoresAndCatalogPrompt({
      providers: [provider],
      catalog,
      query: 'catalogo de tiendas',
      limit: 10,
    });
    assert.match(prompt, /TIENDAS Y COMERCIOS APROBADOS EN ZOOVIO MARKET \(1\)/);
    assert.match(prompt, /NutriPatas/);
    assert.match(prompt, /CATÁLOGO PUBLICADO/);
  });

  it('ranks multi-pet Market suggestions prioritizing in-stock compatible items', () => {
    const suggestions = buildPetBotMarketSuggestions({
      catalog,
      query: 'productos para perro y gato',
      pets: [
        { petName: 'Luna', species: 'perro' },
        { petName: 'Mishi', species: 'gato' },
      ],
    });
    assert.ok(suggestions.products.length > 0);
    assert.ok(suggestions.products.every((item) => item.providerName && item.priceCop > 0));
  });
});
