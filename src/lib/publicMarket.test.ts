import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { filterPublicProducts, formatCopPrice } from './publicMarket.ts';
import type { MarketProductPublic, MarketProviderPublic } from '../market/types.ts';

const product = (over: Partial<MarketProductPublic>): MarketProductPublic => ({
  id: 'p1', providerId: 'store_public_a', name: 'Alimento para gato', description: '',
  photoUrls: [], categoryId: 'alimentos', subcategory: '', brand: 'Zoovio',
  priceCop: 45000, stock: 3, species: ['gato'], publicationStatus: 'publicado',
  featured: false, createdAtIso: '', updatedAtIso: '', ...over,
});
const provider: MarketProviderPublic = {
  id: 'store_public_a', commercialName: 'Tienda Mascotas Bogotá', vendorType: 'comercio_aliado',
  description: '', city: 'Bogotá', neighborhood: '', specialty: '', categories: [],
  species: ['todos'], status: 'aprobado', createdAtIso: '', updatedAtIso: '',
};

describe('publicMarket', () => {
  it('formats COP without decimals and guards invalid prices', () => {
    assert.match(formatCopPrice(45000), /45\.000/);
    assert.equal(formatCopPrice(Number.NaN), 'Precio por confirmar');
  });
  it('only exposes published products, accent-insensitive search and category filter', () => {
    const items = [
      product({}),
      product({ id: 'p2', name: 'Juguete', categoryId: 'juguetes' }),
      product({ id: 'p3', name: 'Borrador gato', publicationStatus: 'borrador' }),
    ];
    assert.deepEqual(filterPublicProducts(items, [provider], 'bogota gato', '').map((p) => p.id), ['p1']);
    assert.deepEqual(filterPublicProducts(items, [provider], '', 'juguetes').map((p) => p.id), ['p2']);
  });
});
