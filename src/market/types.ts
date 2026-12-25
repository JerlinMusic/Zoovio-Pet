/** Zoovio Market 1.0 — independent Firestore-backed marketplace domain. */

export const MARKET_COLLECTIONS = {
  categories: 'market_categories',
  products: 'market_products',
  providers: 'market_providers',
  inventory: 'market_inventory',
  auditLogs: 'market_audit_logs',
  carts: 'market_carts',
  orders: 'market_orders',
  payments: 'market_payments',
  shipments: 'market_shipments',
  reviews: 'market_reviews',
  promotions: 'market_promotions',
  services: 'market_services',
} as const;

export const MARKET_PROVIDER_STATUSES = [
  'pendiente_revision',
  'aprobado',
  'rechazado',
  'observado',
] as const;
export type MarketProviderStatus = (typeof MARKET_PROVIDER_STATUSES)[number];

export const MARKET_PUBLICATION_STATUSES = [
  'borrador',
  'pendiente_revision',
  'publicado',
  'rechazado',
  'archivado',
  'pausado',
] as const;
export type MarketPublicationStatus = (typeof MARKET_PUBLICATION_STATUSES)[number];

export const MARKET_SPECIES = ['perro', 'gato', 'pequenos', 'aves', 'todos'] as const;
export type MarketLiveSpecies = (typeof MARKET_SPECIES)[number];

export const MARKET_VENDOR_TYPES = [
  'comercio_aliado',
  'clinica_veterinaria',
  'proveedor_nutricion',
  'boutique_bienestar',
] as const;
export type MarketLiveVendorType = (typeof MARKET_VENDOR_TYPES)[number];

export interface MarketCategoryRecord {
  id: string;
  name: string;
  slug: string;
  parentId: string;
  sortOrder: number;
  active: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketProviderPublic {
  id: string;
  ownerUid: string;
  commercialName: string;
  vendorType: MarketLiveVendorType;
  description: string;
  city: string;
  neighborhood: string;
  specialty: string;
  categories: string[];
  species: MarketLiveSpecies[];
  status: MarketProviderStatus;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketProviderRecord extends MarketProviderPublic {
  nit: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  reviewedByUid: string;
  reviewNotes: string;
}

export interface MarketProductRecord {
  id: string;
  providerId: string;
  name: string;
  description: string;
  photoUrls: string[];
  categoryId: string;
  subcategory: string;
  brand: string;
  priceCop: number;
  stock: number;
  species: MarketLiveSpecies[];
  publicationStatus: MarketPublicationStatus;
  featured: boolean;
  reviewedByUid: string;
  reviewNotes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketInventoryRecord {
  id: string;
  providerId: string;
  productId: string;
  stock: number;
  reservedStock: number;
  updatedAtIso: string;
}

export interface MarketAuditLogRecord {
  id: string;
  actorUid: string;
  actorRole: 'admin' | 'provider' | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAtIso: string;
}

export interface MarketCatalogQuery {
  q?: string;
  categoryId?: string;
  subcategory?: string;
  species?: MarketLiveSpecies | '';
  brand?: string;
  minPriceCop?: number;
  maxPriceCop?: number;
  featured?: boolean;
}

export interface MarketProviderApplicationInput {
  commercialName: string;
  vendorType: MarketLiveVendorType;
  description: string;
  city: string;
  neighborhood: string;
  specialty: string;
  nit: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  address: string;
  categories: string[];
  species: MarketLiveSpecies[];
}

export interface MarketServiceRecord {
  id: string;
  providerId: string;
  name: string;
  description: string;
  categoryId: string;
  priceCop: number;
  durationLabel: string;
  species: MarketLiveSpecies[];
  publicationStatus: MarketPublicationStatus;
  reviewedByUid: string;
  reviewNotes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MarketServiceInput {
  name: string;
  description: string;
  categoryId: string;
  priceCop: number;
  durationLabel: string;
  species: MarketLiveSpecies[];
  publicationIntent?: 'borrador' | 'publicar';
}

export interface MarketProductInput {
  name: string;
  description: string;
  photoUrls?: string[];
  categoryId: string;
  subcategory: string;
  brand: string;
  priceCop: number;
  stock: number;
  species: MarketLiveSpecies[];
  featured?: boolean;
  publicationIntent?: 'borrador' | 'publicar';
}

export const DEFAULT_MARKET_CATEGORIES: ReadonlyArray<Omit<MarketCategoryRecord, 'createdAtIso' | 'updatedAtIso'>> = [
  { id: 'alimentacion', name: 'Alimentación', slug: 'alimentacion', parentId: '', sortOrder: 10, active: true },
  { id: 'alimentacion-seco', name: 'Alimento seco', slug: 'alimento-seco', parentId: 'alimentacion', sortOrder: 11, active: true },
  { id: 'alimentacion-humedo', name: 'Alimento húmedo', slug: 'alimento-humedo', parentId: 'alimentacion', sortOrder: 12, active: true },
  { id: 'accesorios', name: 'Accesorios', slug: 'accesorios', parentId: '', sortOrder: 20, active: true },
  { id: 'accesorios-paseo', name: 'Paseo y viaje', slug: 'paseo-viaje', parentId: 'accesorios', sortOrder: 21, active: true },
  { id: 'accesorios-descanso', name: 'Descanso', slug: 'descanso', parentId: 'accesorios', sortOrder: 22, active: true },
  { id: 'higiene', name: 'Higiene y cuidado', slug: 'higiene', parentId: '', sortOrder: 30, active: true },
  { id: 'higiene-bano', name: 'Baño y pelaje', slug: 'bano-pelaje', parentId: 'higiene', sortOrder: 31, active: true },
  { id: 'veterinario', name: 'Cuidado veterinario', slug: 'veterinario', parentId: '', sortOrder: 40, active: true },
  { id: 'veterinario-prevencion', name: 'Prevención', slug: 'prevencion', parentId: 'veterinario', sortOrder: 41, active: true },
  { id: 'servicios', name: 'Servicios', slug: 'servicios', parentId: '', sortOrder: 50, active: true },
  { id: 'servicios-bienestar', name: 'Bienestar y estética', slug: 'bienestar-estetica', parentId: 'servicios', sortOrder: 51, active: true },
];

export const MARKET_SPECIES_LABELS: Record<MarketLiveSpecies, string> = {
  perro: 'Perro',
  gato: 'Gato',
  pequenos: 'Pequeños mamíferos',
  aves: 'Aves',
  todos: 'Todas las especies',
};

export const MARKET_PROVIDER_STATUS_LABELS: Record<MarketProviderStatus, string> = {
  pendiente_revision: 'Pendiente de revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  observado: 'Observado',
};

export const MARKET_PUBLICATION_STATUS_LABELS: Record<MarketPublicationStatus, string> = {
  borrador: 'Borrador',
  pendiente_revision: 'Pendiente de revisión',
  publicado: 'Publicado',
  rechazado: 'Rechazado',
  archivado: 'Archivado',
  pausado: 'Pausado',
};

export function toPublicProvider(provider: MarketProviderRecord): MarketProviderPublic {
  return {
    id: provider.id,
    ownerUid: provider.ownerUid,
    commercialName: provider.commercialName,
    vendorType: provider.vendorType,
    description: provider.description,
    city: provider.city,
    neighborhood: provider.neighborhood,
    specialty: provider.specialty,
    categories: [...provider.categories],
    species: [...provider.species],
    status: provider.status,
    createdAtIso: provider.createdAtIso,
    updatedAtIso: provider.updatedAtIso,
  };
}
