import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildMarketSuggestions } from './predictiveSearch.ts';
import { DEFAULT_MARKET_CATEGORIES, type MarketProductRecord } from './types.ts';
import { filterAuditLogs, buildAdminMarketStats, classifyInventory } from './adminOps.ts';

const product = (overrides: Partial<MarketProductRecord> = {}): MarketProductRecord => ({
  id: 'prod1',
  providerId: 'prov1',
  name: 'Croquetas adultas',
  description: 'Alimento seco',
  photoUrls: [],
  categoryId: 'alimentacion',
  subcategory: 'Alimento seco',
  brand: 'NutriPatas',
  priceCop: 89000,
  stock: 4,
  species: ['perro'],
  publicationStatus: 'publicado',
  featured: true,
  reviewedByUid: '',
  reviewNotes: '',
  createdAtIso: '',
  updatedAtIso: '',
  ...overrides,
});

describe('Zoovio Market predictive search', () => {
  it('suggests products, brands, categories and species without calling Gemini', () => {
    const suggestions = buildMarketSuggestions({
      query: 'croq',
      products: [product()],
      categories: DEFAULT_MARKET_CATEGORIES.map((category) => ({ ...category, createdAtIso: '', updatedAtIso: '' })),
      brands: ['NutriPatas'],
    });
    assert.equal(suggestions[0]?.kind, 'producto');
    assert.equal(suggestions[0]?.label, 'Croquetas adultas');

    const brandHits = buildMarketSuggestions({
      query: 'nutri',
      products: [product()],
      categories: [],
      brands: ['NutriPatas'],
    });
    assert.ok(brandHits.some((item) => item.kind === 'marca' && item.brand === 'NutriPatas'));

    const speciesHits = buildMarketSuggestions({
      query: 'gato',
      products: [product({ species: ['gato'], name: 'Arena sanitaria' })],
      categories: [],
      brands: [],
    });
    assert.ok(speciesHits.some((item) => item.kind === 'especie' && item.species === 'gato'));
  });

  it('returns no suggestions for an empty query', () => {
    assert.deepEqual(
      buildMarketSuggestions({ query: '  ', products: [product()], categories: [], brands: [] }),
      []
    );
  });
});

describe('Zoovio Market admin operations helpers', () => {
  it('filters audit logs and classifies inventory from store records', () => {
    const logs = filterAuditLogs(
      [
        {
          id: '1',
          actorUid: 'admin1',
          actorRole: 'admin',
          action: 'brand_created',
          targetType: 'market_brands',
          targetId: 'b1',
          details: 'NutriPatas',
          createdAtIso: '2026-01-01T00:00:00.000Z',
        },
        {
          id: '2',
          actorUid: 'prov1',
          actorRole: 'provider',
          action: 'product_created',
          targetType: 'market_products',
          targetId: 'p1',
          details: 'Croquetas',
          createdAtIso: '2026-01-01T00:00:00.000Z',
        },
      ],
      { actorRole: 'admin', q: 'nutri' }
    );
    assert.equal(logs.length, 1);
    assert.equal(logs[0]?.action, 'brand_created');

    const classified = classifyInventory(
      [{ id: 'prod1', providerId: 'prov1', productId: 'prod1', stock: 3, reservedStock: 0, updatedAtIso: '' }],
      [product()]
    );
    assert.equal(classified[0]?.availability, 'bajo');
  });

  it('builds commercial stats only from provided store data', () => {
    const stats = buildAdminMarketStats({
      products: [product()],
      providers: [{
        id: 'prov1',
        ownerUid: 'prov1',
        commercialName: 'NutriPatas SAS',
        vendorType: 'proveedor_nutricion',
        description: '',
        city: 'Bogotá',
        neighborhood: '',
        specialty: '',
        categories: [],
        species: ['perro'],
        status: 'aprobado',
        nit: '',
        contactName: '',
        contactEmail: '',
        contactPhone: '',
        address: '',
        reviewedByUid: '',
        reviewNotes: '',
        createdAtIso: '',
        updatedAtIso: '',
      }],
      orders: [],
      inventory: [{ id: 'prod1', providerId: 'prov1', productId: 'prod1', stock: 0, reservedStock: 0, updatedAtIso: '' }],
      returns: [],
      promotions: [],
    });
    assert.equal(stats.productsPublished, 1);
    assert.equal(stats.outOfStockCount, 1);
    assert.equal(stats.salesCop, 0);
    assert.equal(stats.providerPerformance[0]?.commercialName, 'NutriPatas SAS');
  });
});
