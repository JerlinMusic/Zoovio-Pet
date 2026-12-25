import type {
  MarketCategory,
  MarketOrder,
  MarketPetAge,
  MarketPetSize,
  MarketProduct,
  MarketSpecies,
  MarketVendor,
} from './zoovioMarket';
import {
  formatMarketCop,
  mapPetBirthToMarketAge,
  mapPetSpeciesToMarket,
  mapPetWeightToMarketSize,
  MARKET_CATEGORY_LABELS,
} from './zoovioMarket';

export type MarketPreferenceGoal =
  | 'piel_sensible'
  | 'digestion'
  | 'articulaciones_senior'
  | 'bolas_de_pelo'
  | 'enriquecimiento'
  | 'higiene_suave'
  | 'ahorro_snacks';

export const MARKET_PREFERENCE_LABELS: Record<MarketPreferenceGoal, string> = {
  piel_sensible: 'Piel y pelaje sensible',
  digestion: 'Salud digestiva',
  articulaciones_senior: 'Articulaciones / senior',
  bolas_de_pelo: 'Control bolas de pelo',
  enriquecimiento: 'Juego y enriquecimiento',
  higiene_suave: 'Higiene suave',
  ahorro_snacks: 'Premios y entrenamiento',
};

export interface MarketHealthProfileInput {
  petId?: string;
  petName?: string;
  species?: string;
  birth?: string;
  weightKg?: number;
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  permanentMedications?: string[];
  nutritionSummary?: string;
}

export interface MarketHealthCompatibility {
  level: 'compatible' | 'precaucion_alergia' | 'requiere_validacion' | 'neutro';
  reasons: string[];
  warnings: string[];
}

export interface PersonalizedRecommendationItem {
  product: MarketProduct;
  score: number;
  compatibility: MarketHealthCompatibility;
  matchReasons: string[];
}

export interface MarketRepurchaseReminder {
  id: string;
  productId: string;
  productName: string;
  category: MarketCategory;
  vendorName: string;
  intervalDays: number;
  lastPurchasedIso: string;
  nextDueIso: string;
  petName?: string;
  active: boolean;
}

export interface RepurchaseReminderStatus {
  reminder: MarketRepurchaseReminder;
  daysUntilDue: number;
  urgency: 'vencida' | 'proxima' | 'al_dia';
}

export interface PetBotShoppingProductSummary {
  id: string;
  sku: string;
  name: string;
  brand: string;
  vendorName: string;
  category: string;
  subcategory: string;
  species: string[];
  sizes: string[];
  ages: string[];
  priceCop: number;
  unitLabel: string;
  stock: number;
  availability: 'disponible' | 'stock_bajo' | 'agotado' | 'servicio_agenda';
  regulatedVetProduct?: boolean;
  requiresPrescription?: boolean;
  compositionSummary: string;
}

export interface PetBotShoppingVendorSummary {
  id: string;
  name: string;
  type: string;
  city: string;
  neighborhood: string;
  specialty: string;
  deliveryEstimate: string;
  productCount: number;
}

export interface PetBotShoppingContextPayload {
  moduleName: 'Zoovio Market';
  totalStores: number;
  totalCatalogItems: number;
  availableItemsCount: number;
  outOfStockItemsCount: number;
  stores: PetBotShoppingVendorSummary[];
  products: PetBotShoppingProductSummary[];
  preferences: MarketPreferenceGoal[];
  dueRemindersCount: number;
  reminderHighlights: string[];
  favoriteProductNames: string[];
  healthDisclaimer: string;
}

export const MARKET_AI_STORAGE_KEYS = {
  preferences: 'zoovio:market-ai-preferences:v1',
  reminders: 'zoovio:market-ai-reminders:v1',
} as const;

export const DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY: Record<MarketCategory, number> = {
  alimentacion: 30,
  higiene: 45,
  veterinario: 30,
  accesorios: 90,
  servicios_clinicos: 60,
};

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const ALLERGY_SYNONYMS: Array<{ allergenKeys: string[]; ingredientKeys: string[]; label: string }> = [
  { allergenKeys: ['pollo', 'ave', 'chicken'], ingredientKeys: ['pollo', 'pechuga de pollo', 'chicken'], label: 'pollo' },
  { allergenKeys: ['salmon', 'pescado', 'atun', 'fish'], ingredientKeys: ['salmon', 'pescado', 'atun', 'omega'], label: 'pescado / salmón' },
  { allergenKeys: ['pavo', 'turkey'], ingredientKeys: ['pavo', 'turkey'], label: 'pavo' },
  { allergenKeys: ['trigo', 'gluten', 'wheat'], ingredientKeys: ['trigo', 'gluten'], label: 'trigo / gluten' },
  { allergenKeys: ['soya', 'soja', 'soy'], ingredientKeys: ['soya', 'soja'], label: 'soya' },
  { allergenKeys: ['avena', 'oat'], ingredientKeys: ['avena'], label: 'avena' },
  { allergenKeys: ['arroz', 'rice'], ingredientKeys: ['arroz'], label: 'arroz' },
  { allergenKeys: ['manzana', 'apple'], ingredientKeys: ['manzana'], label: 'manzana' },
  { allergenKeys: ['clorhexidina'], ingredientKeys: ['clorhexidina'], label: 'clorhexidina' },
];

export function evaluateHealthCompatibility(
  product: MarketProduct,
  health?: MarketHealthProfileInput | null
): MarketHealthCompatibility {
  const reasons: string[] = [];
  const warnings: string[] = [];

  const haystack = normalizeText(
    [product.name, product.description, product.subcategory, ...product.composition, ...product.features].join(' ')
  );

  // 1. Check recorded allergies against product ingredients/composition.
  const allergies = (health?.allergies || []).map((a) => normalizeText(a)).filter(Boolean);
  for (const allergy of allergies) {
    const mapped = ALLERGY_SYNONYMS.find((entry) =>
      entry.allergenKeys.some((key) => allergy.includes(key))
    );
    if (mapped) {
      if (mapped.ingredientKeys.some((ing) => haystack.includes(ing))) {
        warnings.push(`Posible conflicto con alergia registrada (${mapped.label}). Verifica la etiqueta con tu veterinario.`);
      }
    } else if (allergy.length >= 4 && haystack.includes(allergy)) {
      warnings.push(`Contiene término coincidente con alergia registrada (${allergy}).`);
    }
  }

  // 2. Check chronic conditions / wellness notes for helpful supportive matches.
  const conditionsText = normalizeText(
    [...(health?.chronicConditions || []), ...(health?.permanentMedications || []), health?.nutritionSummary || ''].join(' ')
  );

  if (conditionsText) {
    if (
      (conditionsText.includes('piel') || conditionsText.includes('dermat') || conditionsText.includes('alerg')) &&
      (haystack.includes('piel sensible') || haystack.includes('avena') || haystack.includes('hipoalergen') || haystack.includes('almohadilla'))
    ) {
      reasons.push('Perfil suave compatible con cuidado de piel registrada');
    }
    if (
      (conditionsText.includes('gastr') || conditionsText.includes('digest') || conditionsText.includes('intestinal') || conditionsText.includes('estomag')) &&
      (haystack.includes('digest') || haystack.includes('probiot') || haystack.includes('prebiot') || haystack.includes('simbiot'))
    ) {
      reasons.push('Apoya el equilibrio digestivo registrado');
    }
    if (
      (conditionsText.includes('articul') || conditionsText.includes('displas') || conditionsText.includes('artros') || conditionsText.includes('movil')) &&
      (haystack.includes('ortoped') || haystack.includes('viscoelast') || haystack.includes('articular'))
    ) {
      reasons.push('Soporte ergonómico para cuidado articular');
    }
    if (
      (conditionsText.includes('urin') || conditionsText.includes('renal') || conditionsText.includes('bola')) &&
      (haystack.includes('urinari') || haystack.includes('bolas de pelo'))
    ) {
      reasons.push('Fórmula pensada para bienestar urinario / interior');
    }
  }

  if (warnings.length > 0) {
    return { level: 'precaucion_alergia', reasons, warnings };
  }
  if (product.requiresPrescription) {
    return {
      level: 'requiere_validacion',
      reasons,
      warnings: ['Requiere receta o validación veterinaria previa antes de comprar.'],
    };
  }
  if (reasons.length > 0) {
    return { level: 'compatible', reasons, warnings: [] };
  }
  return { level: 'neutro', reasons: [], warnings: [] };
}

function matchesPreferenceGoal(product: MarketProduct, goal: MarketPreferenceGoal): boolean {
  const text = normalizeText(
    [product.name, product.description, product.subcategory, ...product.features, ...product.composition].join(' ')
  );
  switch (goal) {
    case 'piel_sensible':
      return text.includes('piel sensible') || text.includes('avena') || text.includes('hipoalergen') || text.includes('omega');
    case 'digestion':
      return text.includes('digest') || text.includes('probiot') || text.includes('prebiot') || text.includes('fibra');
    case 'articulaciones_senior':
      return product.ages.includes('senior') || text.includes('ortoped') || text.includes('articular');
    case 'bolas_de_pelo':
      return text.includes('bolas de pelo') || text.includes('indoor');
    case 'enriquecimiento':
      return text.includes('juguete') || text.includes('enriquec') || text.includes('interact');
    case 'higiene_suave':
      return product.category === 'higiene' || text.includes('parabenos') || text.includes('suave');
    case 'ahorro_snacks':
      return text.includes('snack') || text.includes('premio') || text.includes('entrenamiento');
    default:
      return false;
  }
}

export function getPersonalizedMarketRecommendations(params: {
  products: ReadonlyArray<MarketProduct>;
  health?: MarketHealthProfileInput | null;
  preferences?: ReadonlyArray<MarketPreferenceGoal>;
  favoriteIds?: ReadonlyArray<string>;
  limit?: number;
}): PersonalizedRecommendationItem[] {
  const { products, health, preferences = [], favoriteIds = [], limit = 4 } = params;
  const petSpecies: MarketSpecies | undefined = mapPetSpeciesToMarket(health?.species);
  const petSize: MarketPetSize | undefined = mapPetWeightToMarketSize(health?.weightKg);
  const petAge: MarketPetAge | undefined = mapPetBirthToMarketAge(health?.birth);

  const scored: PersonalizedRecommendationItem[] = [];

  for (const product of products) {
    if (!product.active) continue;
    if (!product.isServiceItem && product.stock <= 0) continue;

    const compatibility = evaluateHealthCompatibility(product, health);
    // Do not actively recommend products that conflict with recorded allergies.
    if (compatibility.level === 'precaucion_alergia') continue;

    let score = 0;
    const matchReasons: string[] = [];

    if (petSpecies) {
      if (product.species.includes(petSpecies)) {
        score += 10;
        matchReasons.push(`Ideal para ${petSpecies === 'pequenos' ? 'pequeños mamíferos' : `${petSpecies}s`}`);
      } else if (product.species.includes('todos')) {
        score += 4;
      } else {
        // Skip clearly incompatible species products
        continue;
      }
    }

    if (petSize && (product.sizes.includes(petSize) || product.sizes.includes('todos'))) {
      score += 4;
    }

    if (petAge) {
      if (product.ages.includes(petAge)) {
        score += 5;
        if (petAge === 'senior') matchReasons.push('Apto para etapa senior');
        if (petAge === 'cachorro') matchReasons.push('Apto para etapa joven / cachorro');
      } else if (product.ages.includes('todas')) {
        score += 2;
      }
    }

    if (compatibility.level === 'compatible') {
      score += 9;
      matchReasons.push(...compatibility.reasons);
    }

    for (const pref of preferences) {
      if (matchesPreferenceGoal(product, pref)) {
        score += 6;
        matchReasons.push(MARKET_PREFERENCE_LABELS[pref]);
      }
    }

    if (favoriteIds.includes(product.id)) {
      score += 3;
      matchReasons.push('En tus guardados');
    }

    if (product.featured) score += 2;
    if (product.isNew) score += 1;
    if (product.requiresPrescription) score -= 4; // prioritize OTC & wellness unless specifically matched
    score += product.ratingAverage * 0.6;

    scored.push({
      product,
      score,
      compatibility,
      matchReasons: Array.from(new Set(matchReasons)).slice(0, 3),
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.product.ratingAverage - a.product.ratingAverage)
    .slice(0, limit);
}

export function buildDefaultNextDueIso(fromIso: string, intervalDays: number): string {
  const base = new Date(fromIso);
  const safeMs = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  const safeDays = Math.max(7, Math.min(180, Math.round(intervalDays || 30)));
  return new Date(safeMs + safeDays * 86_400_000).toISOString();
}

export function evaluateRepurchaseReminders(
  reminders: ReadonlyArray<MarketRepurchaseReminder>,
  now: Date = new Date()
): RepurchaseReminderStatus[] {
  const nowMs = now.getTime();
  return reminders
    .filter((r) => r.active)
    .map((reminder) => {
      const dueMs = new Date(reminder.nextDueIso).getTime();
      const daysUntilDue = Number.isNaN(dueMs)
        ? 0
        : Math.ceil((dueMs - nowMs) / 86_400_000);
      const urgency: RepurchaseReminderStatus['urgency'] =
        daysUntilDue <= 0 ? 'vencida' : daysUntilDue <= 7 ? 'proxima' : 'al_dia';
      return { reminder, daysUntilDue, urgency };
    })
    .sort((a, b) => a.daysUntilDue - b.daysUntilDue);
}

export function suggestRemindersFromOrders(
  orders: ReadonlyArray<MarketOrder>,
  productsById: ReadonlyMap<string, MarketProduct>,
  existingReminders: ReadonlyArray<MarketRepurchaseReminder>,
  petName?: string
): MarketRepurchaseReminder[] {
  const existingProductIds = new Set(existingReminders.map((r) => r.productId));
  const suggestions: MarketRepurchaseReminder[] = [];
  const seen = new Set<string>();

  for (const order of orders) {
    for (const item of order.items) {
      if (existingProductIds.has(item.productId) || seen.has(item.productId)) continue;
      const product = productsById.get(item.productId);
      if (!product || product.isServiceItem) continue;
      if (!['alimentacion', 'higiene', 'veterinario'].includes(product.category)) continue;

      seen.add(item.productId);
      const intervalDays = DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY[product.category];
      suggestions.push({
        id: `rem-sug-${product.id}`,
        productId: product.id,
        productName: product.name,
        category: product.category,
        vendorName: item.vendorName,
        intervalDays,
        lastPurchasedIso: order.createdAtIso,
        nextDueIso: buildDefaultNextDueIso(order.createdAtIso, intervalDays),
        petName,
        active: true,
      });
    }
  }

  return suggestions;
}

export function buildShoppingAiContextPayload(params: {
  vendors: ReadonlyArray<MarketVendor>;
  products: ReadonlyArray<MarketProduct>;
  preferences: ReadonlyArray<MarketPreferenceGoal>;
  reminders: ReadonlyArray<MarketRepurchaseReminder>;
  favorites: ReadonlyArray<string>;
}): PetBotShoppingContextPayload {
  const { vendors, products, preferences, reminders, favorites } = params;
  const vendorNameById = new Map(vendors.map((v) => [v.id, v.name]));

  const stores: PetBotShoppingVendorSummary[] = vendors
    .filter((v) => v.active)
    .map((v) => ({
      id: v.id,
      name: v.name,
      type: v.vendorType,
      city: v.city,
      neighborhood: v.neighborhood,
      specialty: v.specialty,
      deliveryEstimate: v.deliveryEstimate,
      productCount: products.filter((p) => p.vendorId === v.id && p.active).length,
    }));

  const summarizedProducts: PetBotShoppingProductSummary[] = products
    .filter((p) => p.active)
    .slice(0, 60)
    .map((p) => {
      const availability: PetBotShoppingProductSummary['availability'] = p.isServiceItem
        ? 'servicio_agenda'
        : p.stock <= 0
        ? 'agotado'
        : p.stock <= 5
        ? 'stock_bajo'
        : 'disponible';

      return {
        id: p.id,
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        vendorName: vendorNameById.get(p.vendorId) || 'Comercio aliado',
        category: MARKET_CATEGORY_LABELS[p.category],
        subcategory: p.subcategory,
        species: p.species,
        sizes: p.sizes,
        ages: p.ages,
        priceCop: p.priceCop,
        unitLabel: p.unitLabel,
        stock: p.stock,
        availability,
        regulatedVetProduct: p.regulatedVetProduct,
        requiresPrescription: p.requiresPrescription,
        compositionSummary: p.composition.slice(0, 2).join('; '),
      };
    });

  const reminderStatuses = evaluateRepurchaseReminders(reminders);
  const dueReminders = reminderStatuses.filter((r) => r.urgency === 'vencida' || r.urgency === 'proxima');
  const favoriteProductNames = products
    .filter((p) => favorites.includes(p.id))
    .slice(0, 8)
    .map((p) => p.name);

  return {
    moduleName: 'Zoovio Market',
    totalStores: stores.length,
    totalCatalogItems: summarizedProducts.length,
    availableItemsCount: summarizedProducts.filter((p) => p.availability !== 'agotado').length,
    outOfStockItemsCount: summarizedProducts.filter((p) => p.availability === 'agotado').length,
    stores,
    products: summarizedProducts,
    preferences: [...preferences],
    dueRemindersCount: dueReminders.length,
    reminderHighlights: dueReminders.slice(0, 6).map(
      (s) =>
        `${s.reminder.productName} (${
          s.urgency === 'vencida'
            ? `reposición vencida hace ${Math.abs(s.daysUntilDue)} día(s)`
            : `próxima en ${s.daysUntilDue} día(s)`
        })`
    ),
    favoriteProductNames,
    healthDisclaimer:
      'Las recomendaciones de compra son orientativas según los datos registrados en Zoovio Health y no sustituyen el criterio ni la fórmula de un médico veterinario.',
  };
}

export function serializeShoppingContextForPrompt(ctx?: PetBotShoppingContextPayload | null): string {
  if (!ctx) return 'Catálogo de Zoovio Market no cargado en esta sesión.';
  const lines: string[] = [
    `MÓDULO ACTIVO: ${ctx.moduleName} (${ctx.totalStores} tiendas/aliados · ${ctx.totalCatalogItems} publicaciones · ${ctx.availableItemsCount} disponibles · ${ctx.outOfStockItemsCount} agotadas).`,
  ];

  if (ctx.preferences.length > 0) {
    lines.push(
      `Preferencias declaradas del tutor: ${ctx.preferences.map((p) => MARKET_PREFERENCE_LABELS[p]).join(', ')}.`
    );
  }
  if (ctx.favoriteProductNames.length > 0) {
    lines.push(`Guardados por el usuario: ${ctx.favoriteProductNames.join(', ')}.`);
  }
  if (ctx.reminderHighlights.length > 0) {
    lines.push(`Recordatorios de reposición próximos/vencidos: ${ctx.reminderHighlights.join('; ')}.`);
  }

  lines.push('\nTIENDAS Y COMERCIOS ALIADOS DISPONIBLES:');
  for (const s of ctx.stores) {
    lines.push(
      `- ${s.name} (${s.city}, ${s.neighborhood}) | Especialidad: ${s.specialty} | Entrega: ${s.deliveryEstimate} | Publicaciones: ${s.productCount}`
    );
  }

  lines.push('\nCATÁLOGO ACTUAL (usa EXACTAMENTE estos datos para disponibilidad, stock, precio y composición):');
  for (const p of ctx.products) {
    const availText =
      p.availability === 'agotado'
        ? 'AGOTADO (0 unidades)'
        : p.availability === 'servicio_agenda'
        ? 'Servicio con agenda'
        : p.availability === 'stock_bajo'
        ? `STOCK BAJO (${p.stock} u.)`
        : `Disponible (${p.stock} u.)`;
    const regText = p.requiresPrescription
      ? ' [REGULADO: REQUIERE RECETA/VALIDACIÓN VETERINARIA]'
      : p.regulatedVetProduct
      ? ' [Veterinario venta libre OTC]'
      : '';
    lines.push(
      `- ${p.name} (${p.brand}) | ${p.vendorName} | ${p.category} · ${p.subcategory} | ${formatMarketCop(p.priceCop)} (${p.unitLabel}) | ${availText} | Especies: ${p.species.join(',')} | Tamaños: ${p.sizes.join(',')} | Edad: ${p.ages.join(',')}${regText} | Comp: ${p.compositionSummary}`
    );
  }

  lines.push(`\nAVISO: ${ctx.healthDisclaimer}`);
  return lines.join('\n');
}

export function readMarketPreferences(): MarketPreferenceGoal[] {
  try {
    const raw = window.localStorage.getItem(MARKET_AI_STORAGE_KEYS.preferences);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeMarketPreferences(prefs: MarketPreferenceGoal[]): void {
  try {
    window.localStorage.setItem(MARKET_AI_STORAGE_KEYS.preferences, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function readMarketReminders(): MarketRepurchaseReminder[] {
  try {
    const raw = window.localStorage.getItem(MARKET_AI_STORAGE_KEYS.reminders);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeMarketReminders(reminders: MarketRepurchaseReminder[]): void {
  try {
    window.localStorage.setItem(MARKET_AI_STORAGE_KEYS.reminders, JSON.stringify(reminders));
  } catch {
    // Ignore storage quota errors
  }
}
