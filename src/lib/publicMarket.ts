import type { MarketProductPublic, MarketProviderPublic } from '../market/types.ts';

export function formatCopPrice(priceCop: number): string {
  if (!Number.isFinite(priceCop) || priceCop < 0) return 'Precio por confirmar';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(priceCop);
}

const normalize = (value: string) =>
  value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function filterPublicProducts(
  products: MarketProductPublic[],
  providers: MarketProviderPublic[],
  query: string,
  categoryId: string,
  limit = 6,
): MarketProductPublic[] {
  const q = normalize(query);
  const providerName = new Map(providers.map((p) => [p.id, p.commercialName]));
  return products
    .filter((p) => p.publicationStatus === 'publicado')
    .filter((p) => !categoryId || p.categoryId === categoryId)
    .filter((p) => {
      if (!q) return true;
      const haystack = normalize(
        [p.name, p.brand, p.subcategory, p.description, providerName.get(p.providerId) || ''].join(' '),
      );
      return q.split(/\s+/).every((word) => haystack.includes(word));
    })
    .slice(0, limit);
}
