import type {
  MarketCatalogQuery,
  MarketLiveSpecies,
  MarketProductRecord,
  MarketProviderRecord,
} from './types.ts';

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function isPublicCatalogProduct(
  product: MarketProductRecord,
  provider: MarketProviderRecord | undefined
): boolean {
  return (
    product.publicationStatus === 'publicado' &&
    provider?.status === 'aprobado' &&
    product.providerId === provider.id
  );
}

export function matchesSpecies(productSpecies: readonly MarketLiveSpecies[], requested?: string): boolean {
  if (!requested || requested === 'todos') return true;
  return productSpecies.includes('todos') || productSpecies.includes(requested as MarketLiveSpecies);
}

export function filterCatalogProducts(
  products: readonly MarketProductRecord[],
  providersById: ReadonlyMap<string, MarketProviderRecord>,
  query: MarketCatalogQuery
): MarketProductRecord[] {
  const q = normalize(query.q || '');
  const brand = normalize(query.brand || '');
  const subcategory = normalize(query.subcategory || '');

  return products.filter((product) => {
    const provider = providersById.get(product.providerId);
    if (!isPublicCatalogProduct(product, provider)) return false;
    if (query.categoryId && product.categoryId !== query.categoryId) return false;
    if (subcategory && normalize(product.subcategory) !== subcategory) return false;
    if (brand && normalize(product.brand) !== brand) return false;
    if (!matchesSpecies(product.species, query.species)) return false;
    if (typeof query.minPriceCop === 'number' && product.priceCop < query.minPriceCop) return false;
    if (typeof query.maxPriceCop === 'number' && product.priceCop > query.maxPriceCop) return false;
    if (query.featured === true && product.featured !== true) return false;
    if (!q) return true;
    const haystack = normalize(
      [product.name, product.brand, product.description, product.subcategory, provider?.commercialName || ''].join(' ')
    );
    return haystack.includes(q);
  });
}

export function getRelatedProducts(
  product: MarketProductRecord,
  catalog: readonly MarketProductRecord[],
  limit = 4
): MarketProductRecord[] {
  return catalog
    .filter((candidate) => candidate.id !== product.id)
    .filter((candidate) => candidate.publicationStatus === 'publicado')
    .sort((a, b) => {
      const aScore =
        (a.categoryId === product.categoryId ? 4 : 0) +
        (a.brand === product.brand ? 2 : 0) +
        (a.species.some((species) => product.species.includes(species) || species === 'todos') ? 1 : 0);
      const bScore =
        (b.categoryId === product.categoryId ? 4 : 0) +
        (b.brand === product.brand ? 2 : 0) +
        (b.species.some((species) => product.species.includes(species) || species === 'todos') ? 1 : 0);
      return bScore - aScore || a.priceCop - b.priceCop;
    })
    .slice(0, limit);
}

export function listCatalogBrands(products: readonly MarketProductRecord[]): string[] {
  return [...new Set(products.map((product) => product.brand).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b, 'es')
  );
}

export function isBrandPubliclyVisible(
  brandName: string,
  brands: ReadonlyArray<{ name: string; active: boolean }>
): boolean {
  const match = brands.find((brand) => normalize(brand.name) === normalize(brandName));
  return match ? match.active : true;
}

export function mergeCatalogBrandNames(
  productBrands: readonly string[],
  managedBrands: ReadonlyArray<{ name: string; active: boolean }>
): string[] {
  const names = new Set<string>();
  for (const brand of managedBrands) {
    if (brand.active && brand.name) names.add(brand.name);
  }
  for (const name of productBrands) {
    if (name && isBrandPubliclyVisible(name, managedBrands)) names.add(name);
  }
  return [...names].sort((a, b) => a.localeCompare(b, 'es'));
}

export function formatMarketCop(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(value);
}
