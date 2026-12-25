import { MARKET_SPECIES_LABELS, type MarketCategoryRecord, type MarketLiveSpecies, type MarketProductRecord } from './types.ts';

export type MarketSuggestionKind = 'producto' | 'categoria' | 'marca' | 'especie' | 'proveedor';

export interface MarketSuggestion {
  id: string;
  kind: MarketSuggestionKind;
  label: string;
  hint: string;
  query: string;
  categoryId?: string;
  brand?: string;
  species?: MarketLiveSpecies;
  productId?: string;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function scoreMatch(haystack: string, needle: string): number {
  const source = normalize(haystack);
  if (!needle || !source) return 0;
  if (source === needle) return 100;
  if (source.startsWith(needle)) return 80;
  if (source.includes(needle)) return 50;
  return 0;
}

export function buildMarketSuggestions(input: {
  query: string;
  products: readonly MarketProductRecord[];
  categories: readonly MarketCategoryRecord[];
  brands: readonly string[];
  providers?: ReadonlyArray<{ id: string; commercialName: string }>;
  limit?: number;
}): MarketSuggestion[] {
  const needle = normalize(input.query);
  if (needle.length < 1) return [];
  const limit = input.limit ?? 8;
  const suggestions: Array<MarketSuggestion & { score: number }> = [];

  for (const product of input.products) {
    const score = Math.max(
      scoreMatch(product.name, needle),
      scoreMatch(product.brand, needle) - 10,
      scoreMatch(product.subcategory, needle) - 15
    );
    if (score <= 0) continue;
    suggestions.push({
      id: `producto:${product.id}`,
      kind: 'producto',
      label: product.name,
      hint: `${product.brand} · producto`,
      query: product.name,
      productId: product.id,
      score: score + 8,
    });
  }

  for (const category of input.categories.filter((item) => item.active)) {
    const score = scoreMatch(category.name, needle);
    if (score <= 0) continue;
    suggestions.push({
      id: `categoria:${category.id}`,
      kind: 'categoria',
      label: category.name,
      hint: category.parentId ? 'Subcategoría' : 'Categoría',
      query: category.name,
      categoryId: category.parentId || category.id,
      score: score + 4,
    });
  }

  for (const brand of input.brands) {
    const score = scoreMatch(brand, needle);
    if (score <= 0) continue;
    suggestions.push({
      id: `marca:${brand}`,
      kind: 'marca',
      label: brand,
      hint: 'Marca',
      query: brand,
      brand,
      score: score + 2,
    });
  }

  for (const [species, label] of Object.entries(MARKET_SPECIES_LABELS) as Array<[MarketLiveSpecies, string]>) {
    const score = Math.max(scoreMatch(label, needle), scoreMatch(species, needle));
    if (score <= 0) continue;
    suggestions.push({
      id: `especie:${species}`,
      kind: 'especie',
      label,
      hint: 'Especie',
      query: label,
      species,
      score,
    });
  }

  for (const provider of input.providers || []) {
    const score = scoreMatch(provider.commercialName, needle);
    if (score <= 0) continue;
    suggestions.push({
      id: `proveedor:${provider.id}`,
      kind: 'proveedor',
      label: provider.commercialName,
      hint: 'Proveedor verificado',
      query: provider.commercialName,
      score: score - 2,
    });
  }

  const unique = new Map<string, MarketSuggestion & { score: number }>();
  for (const item of suggestions.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label, 'es'))) {
    if (!unique.has(item.id)) unique.set(item.id, item);
  }
  return [...unique.values()].slice(0, limit).map(({ score: _score, ...item }) => item);
}
