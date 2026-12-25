export type MarketCategory =
  | 'alimentacion'
  | 'accesorios'
  | 'higiene'
  | 'veterinario'
  | 'servicios_clinicos';

export type MarketSpecies = 'perro' | 'gato' | 'pequenos' | 'aves' | 'todos';

export type MarketPetSize = 'pequeno' | 'mediano' | 'grande' | 'todos';

export type MarketPetAge = 'cachorro' | 'adulto' | 'senior' | 'todas';

export type MarketDeliveryMode = 'domicilio' | 'recogida';

export type MarketPaymentMethod =
  | 'contraentrega'
  | 'transferencia_pse'
  | 'billetera_digital'
  | 'pago_en_tienda';

export type MarketOrderStatus =
  | 'pendiente'
  | 'confirmado'
  | 'en_preparacion'
  | 'en_camino'
  | 'entregado';

export type MarketVendorType =
  | 'comercio_aliado'
  | 'clinica_veterinaria'
  | 'proveedor_nutricion'
  | 'boutique_bienestar';

export interface MarketReview {
  id: string;
  productId: string;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  createdAtIso: string;
  verifiedPurchase?: boolean;
}

export type MarketProviderApprovalStatus =
  | 'pendiente_revision'
  | 'aprobado'
  | 'rechazado'
  | 'observado';

export type MarketProductPublicationStatus =
  | 'borrador'
  | 'pendiente_revision'
  | 'publicado'
  | 'pausado'
  | 'rechazado';

export type MarketReturnStatus =
  | 'ninguna'
  | 'solicitada'
  | 'en_revision'
  | 'aprobada'
  | 'rechazada'
  | 'reembolsada';

export interface MarketManagedCategory {
  id: string;
  slug: MarketCategory;
  name: string;
  subcategories: string[];
  active: boolean;
}

export interface MarketManagedBrand {
  id: string;
  name: string;
  specialty: string;
  active: boolean;
}

export interface MarketAuditEntry {
  id: string;
  atIso: string;
  actorName: string;
  actorRole: 'admin' | 'provider' | 'buyer' | 'system';
  action: string;
  entityType: 'product' | 'category' | 'brand' | 'provider' | 'inventory' | 'order' | 'return' | 'promotion';
  entityId: string;
  summary: string;
}

export interface MarketVendor {
  id: string;
  name: string;
  vendorType: MarketVendorType;
  specialty: string;
  description: string;
  city: string;
  neighborhood: string;
  address: string;
  hours: string;
  phone: string;
  deliveryAvailable: boolean;
  deliveryEstimate: string;
  pickupAvailable: boolean;
  categories: MarketCategory[];
  species: MarketSpecies[];
  visualKey: MarketVisualKey;
  commissionRatePercent: number;
  verified: boolean;
  active: boolean;
  approvalStatus?: MarketProviderApprovalStatus;
  reviewNotes?: string;
  reviewedAtIso?: string;
  settlementAccountHint: string;
  isCustom?: boolean;
}

export type MarketVisualKey =
  | 'food'
  | 'apparel'
  | 'toys'
  | 'beds'
  | 'grooming'
  | 'vet_care'
  | 'clinic_service'
  | 'hero';

export interface MarketProduct {
  id: string;
  vendorId: string;
  sku: string;
  name: string;
  brand: string;
  category: MarketCategory;
  subcategory: string;
  species: MarketSpecies[];
  sizes: MarketPetSize[];
  ages: MarketPetAge[];
  priceCop: number;
  compareAtPriceCop?: number;
  unitLabel: string;
  stock: number;
  active: boolean;
  featured?: boolean;
  isNew?: boolean;
  description: string;
  features: string[];
  composition: string[];
  regulatedVetProduct?: boolean;
  requiresPrescription?: boolean;
  regulatoryNote?: string;
  isServiceItem?: boolean;
  durationLabel?: string;
  visualKey: MarketVisualKey;
  ratingAverage: number;
  reviewCount: number;
  publicationStatus?: MarketProductPublicationStatus;
  isCustom?: boolean;
}

export interface MarketCartItem {
  productId: string;
  quantity: number;
}

export interface MarketCoupon {
  code: string;
  label: string;
  description: string;
  discountType: 'percent' | 'fixed' | 'free_shipping';
  value: number;
  minSubtotalCop: number;
  expiresAtIso: string;
  active: boolean;
}

export interface MarketOrderItemSnapshot {
  productId: string;
  vendorId: string;
  vendorName: string;
  sku: string;
  name: string;
  brand: string;
  unitPriceCop: number;
  quantity: number;
  lineTotalCop: number;
  commissionRatePercent: number;
  commissionCop: number;
  vendorNetCop: number;
  regulatedVetProduct?: boolean;
  requiresPrescription?: boolean;
}

export interface MarketOrderStatusEvent {
  status: MarketOrderStatus;
  atIso: string;
  note: string;
}

export interface MarketOrderVendorSplit {
  vendorId: string;
  vendorName: string;
  subtotalCop: number;
  commissionRatePercent: number;
  commissionCop: number;
  netPayoutCop: number;
  status: MarketOrderStatus;
}

export interface MarketOrder {
  id: string;
  orderNumber: string;
  createdAtIso: string;
  customerName: string;
  customerPhone: string;
  petName?: string;
  deliveryMode: MarketDeliveryMode;
  deliveryAddress: string;
  deliveryNotes: string;
  paymentMethod: MarketPaymentMethod;
  couponCode?: string;
  items: MarketOrderItemSnapshot[];
  vendorSplits: MarketOrderVendorSplit[];
  subtotalCop: number;
  discountCop: number;
  shippingFeeCop: number;
  totalCop: number;
  commissionTotalCop: number;
  vendorNetTotalCop: number;
  status: MarketOrderStatus;
  statusHistory: MarketOrderStatusEvent[];
  returnStatus?: MarketReturnStatus;
  returnReason?: string;
  simulatedCheckout: true;
}

export interface MarketServiceBooking {
  id: string;
  productId: string;
  vendorId: string;
  vendorName: string;
  serviceName: string;
  petName: string;
  preferredDate: string;
  preferredSlot: string;
  notes: string;
  status: 'solicitada' | 'confirmada' | 'completada';
  createdAtIso: string;
}

export interface MarketCatalogFilters {
  query: string;
  category: 'todo' | MarketCategory;
  subcategory: string;
  species: MarketSpecies;
  size: MarketPetSize;
  age: MarketPetAge;
  brand: string;
  highlight: 'todos' | 'destacados' | 'novedades' | 'veterinario_regulado';
  sort: 'relevancia' | 'precio_asc' | 'precio_desc' | 'rating_desc';
  onlyFavorites: boolean;
  favoriteIds: string[];
  activePetSpecies?: MarketSpecies;
  activePetSize?: MarketPetSize;
  activePetAge?: MarketPetAge;
}

export interface MarketCartSummary {
  subtotalCop: number;
  discountCop: number;
  shippingFeeCop: number;
  totalCop: number;
  appliedCoupon: MarketCoupon | null;
  couponError: string | null;
  commissionTotalCop: number;
  vendorNetTotalCop: number;
  vendorSplits: MarketOrderVendorSplit[];
}

export interface MarketVendorMetrics {
  vendorId: string;
  activeProductCount: number;
  lowStockCount: number;
  totalUnitsInStock: number;
  orderCount: number;
  grossSalesCop: number;
  platformCommissionCop: number;
  netPayoutCop: number;
  pendingOrdersCount: number;
  deliveredOrdersCount: number;
}

export interface MarketStateSnapshot {
  vendors: MarketVendor[];
  products: MarketProduct[];
  reviews: MarketReview[];
  cart: MarketCartItem[];
  favorites: string[];
  orders: MarketOrder[];
  serviceBookings: MarketServiceBooking[];
  categories?: MarketManagedCategory[];
  brands?: MarketManagedBrand[];
  promotions?: MarketCoupon[];
  auditLogs?: MarketAuditEntry[];
}

export const FREE_SHIPPING_THRESHOLD_COP = 120000;
export const STANDARD_SHIPPING_FEE_COP = 8900;
export const MAX_COMPARE_ITEMS = 3;

export const MARKET_STORAGE_KEYS = {
  workspace: 'zoovio:market-workspace:v2',
} as const;

export const MARKET_CATEGORY_LABELS: Record<MarketCategory, string> = {
  alimentacion: 'Alimentación y nutrición',
  accesorios: 'Accesorios y bienestar',
  higiene: 'Higiene y cuidado',
  veterinario: 'Productos veterinarios',
  servicios_clinicos: 'Servicios clínicos y cuidado',
};

export const MARKET_CATEGORY_SHORT_LABELS: Record<MarketCategory, string> = {
  alimentacion: 'Nutrición',
  accesorios: 'Accesorios',
  higiene: 'Higiene',
  veterinario: 'Veterinarios',
  servicios_clinicos: 'Servicios',
};

export const MARKET_SPECIES_LABELS: Record<MarketSpecies, string> = {
  todos: 'Todas',
  perro: 'Perros',
  gato: 'Gatos',
  pequenos: 'Pequeños mamíferos',
  aves: 'Aves',
};

export const MARKET_SIZE_LABELS: Record<MarketPetSize, string> = {
  todos: 'Todos los tamaños',
  pequeno: 'Pequeño',
  mediano: 'Mediano',
  grande: 'Grande',
};

export const MARKET_AGE_LABELS: Record<MarketPetAge, string> = {
  todas: 'Todas las edades',
  cachorro: 'Cachorro / joven',
  adulto: 'Adulto',
  senior: 'Senior',
};

export const MARKET_VENDOR_TYPE_LABELS: Record<MarketVendorType, string> = {
  comercio_aliado: 'Comercio aliado',
  clinica_veterinaria: 'Clínica aliada',
  proveedor_nutricion: 'Proveedor nutrición',
  boutique_bienestar: 'Boutique bienestar',
};

export const MARKET_PAYMENT_METHOD_LABELS: Record<MarketPaymentMethod, string> = {
  contraentrega: 'Pago contraentrega',
  transferencia_pse: 'Transferencia / PSE (acordado)',
  billetera_digital: 'Billetera digital (acordado)',
  pago_en_tienda: 'Pago al recoger en tienda',
};

export const MARKET_ORDER_STATUS_ORDER: MarketOrderStatus[] = [
  'pendiente',
  'confirmado',
  'en_preparacion',
  'en_camino',
  'entregado',
];

export const MARKET_ORDER_STATUS_LABELS: Record<MarketOrderStatus, string> = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  en_preparacion: 'En preparación',
  en_camino: 'En camino',
  entregado: 'Entregado',
};

export const MARKET_APPROVAL_STATUS_LABELS: Record<MarketProviderApprovalStatus, string> = {
  pendiente_revision: 'Pendiente revisión',
  aprobado: 'Aprobado',
  observado: 'Observado',
  rechazado: 'Rechazado',
};

export const MARKET_RETURN_STATUS_LABELS: Record<MarketReturnStatus, string> = {
  ninguna: 'Sin novedad',
  solicitada: 'Devolución solicitada',
  en_revision: 'En revisión',
  aprobada: 'Aprobada',
  rechazada: 'Rechazada',
  reembolsada: 'Reembolsada',
};

export function isProviderApproved(vendor?: MarketVendor | null): boolean {
  if (!vendor || !vendor.active) return false;
  if (vendor.approvalStatus) return vendor.approvalStatus === 'aprobado';
  return vendor.verified;
}

export function createMarketAuditEntry(
  input: Omit<MarketAuditEntry, 'id' | 'atIso'>
): MarketAuditEntry {
  return {
    ...input,
    id: `maud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    atIso: new Date().toISOString(),
  };
}

export const DEFAULT_MARKET_CATEGORIES: ReadonlyArray<MarketManagedCategory> = [
  { id: 'cat-alimentacion', slug: 'alimentacion', name: 'Alimentación y nutrición', subcategories: ['Alimento seco', 'Snacks y premios', 'Pequeños mamíferos'], active: true },
  { id: 'cat-accesorios', slug: 'accesorios', name: 'Accesorios y bienestar', subcategories: ['Ropa y paseo', 'Juguetes y enriquecimiento', 'Descanso y hogar'], active: true },
  { id: 'cat-higiene', slug: 'higiene', name: 'Higiene y cuidado', subcategories: ['Baño y pelaje', 'Cuidado dermatológico'], active: true },
  { id: 'cat-veterinario', slug: 'veterinario', name: 'Productos veterinarios', subcategories: ['Suplementos regulados', 'Uso bajo receta'], active: true },
  { id: 'cat-servicios', slug: 'servicios_clinicos', name: 'Servicios clínicos y cuidado', subcategories: ['Atención clínica', 'Estética y bienestar', 'Guardería y paseos'], active: true },
];

export const DEFAULT_MARKET_BRANDS: ReadonlyArray<MarketManagedBrand> = [
  { id: 'br-origen-vivo', name: 'Origen Vivo', specialty: 'Nutrición balanceada natural', active: true },
  { id: 'br-huella-artesanal', name: 'Huella Artesanal', specialty: 'Snacks saludables horneados', active: true },
  { id: 'br-pradera-viva', name: 'Pradera Viva', specialty: 'Pequeños mamíferos y heno', active: true },
  { id: 'br-atelier-patitas', name: 'Atelier Patitas', specialty: 'Accesorios técnicos y paseo', active: true },
  { id: 'br-nido-juego', name: 'Nido & Juego', specialty: 'Enriquecimiento y descanso', active: true },
  { id: 'br-descanso-pet', name: 'Descanso Pet', specialty: 'Camas ortopédicas lavables', active: true },
  { id: 'br-bruma-pet', name: 'Bruma Pet', specialty: 'Cosmética pet hipoalergénica', active: true },
  { id: 'br-biovet', name: 'BioVet Balance', specialty: 'Suplementos veterinarios OTC', active: true },
  { id: 'br-dermavet', name: 'DermaVet Clinical', specialty: 'Dermatología bajo receta', active: true },
];

export const MARKET_COUPONS: ReadonlyArray<MarketCoupon> = [
  {
    code: 'ZOOVIO10',
    label: '10% en tu pedido',
    description: 'Descuento comercial en compras desde $80.000 COP.',
    discountType: 'percent',
    value: 10,
    minSubtotalCop: 80000,
    expiresAtIso: '2027-12-31T23:59:59.000Z',
    active: true,
  },
  {
    code: 'BIENESTAR15',
    label: '$15.000 de ahorro',
    description: 'Descuento fijo en bienestar integral desde $110.000 COP.',
    discountType: 'fixed',
    value: 15000,
    minSubtotalCop: 110000,
    expiresAtIso: '2027-12-31T23:59:59.000Z',
    active: true,
  },
  {
    code: 'ENVIOGRATIS',
    label: 'Envío sin costo',
    description: 'Envío local gratuito en pedidos desde $60.000 COP.',
    discountType: 'free_shipping',
    value: 0,
    minSubtotalCop: 60000,
    expiresAtIso: '2027-12-31T23:59:59.000Z',
    active: true,
  },
];

export const DEFAULT_MARKET_VENDORS: ReadonlyArray<MarketVendor> = [
  {
    id: 'vendor-huella-natural',
    name: 'Huella Natural Store',
    vendorType: 'proveedor_nutricion',
    specialty: 'Alimentación balanceada, dietas naturales y snacks funcionales',
    description:
      'Proveedor especializado en nutrición diaria, proteínas de origen trazable, recetas horneadas y heno fresco para perros, gatos y pequeños mamíferos.',
    city: 'Bogotá',
    neighborhood: 'Chapinero',
    address: 'Calle 63 # 7-42',
    hours: 'Lun–Sáb 9:00–19:00 · Dom 10:00–16:00',
    phone: '+573105550118',
    deliveryAvailable: true,
    deliveryEstimate: 'Entrega el mismo día (2–4 h)',
    pickupAvailable: true,
    categories: ['alimentacion', 'higiene'],
    species: ['perro', 'gato', 'pequenos'],
    visualKey: 'food',
    commissionRatePercent: 8,
    verified: true,
    active: true,
    settlementAccountHint: 'Cuenta bancaria terminada en ••4821',
  },
  {
    id: 'vendor-atelier-patitas',
    name: 'Atelier Patitas Boutique',
    vendorType: 'boutique_bienestar',
    specialty: 'Ropa técnica, arneses ergonómicos, viaje y descanso',
    description:
      'Comercio aliado enfocado en prendas cómodas, impermeables transpirables, bolsos de cabina y camas lavables diseñadas para cada etapa de vida.',
    city: 'Medellín',
    neighborhood: 'El Poblado',
    address: 'Cra. 37 # 8A-55',
    hours: 'Lun–Sáb 10:00–19:30',
    phone: '+573115550142',
    deliveryAvailable: true,
    deliveryEstimate: 'Envío nacional 24–48 h',
    pickupAvailable: true,
    categories: ['accesorios'],
    species: ['perro', 'gato', 'pequenos'],
    visualKey: 'apparel',
    commissionRatePercent: 10,
    verified: true,
    active: true,
    settlementAccountHint: 'Cuenta bancaria terminada en ••1930',
  },
  {
    id: 'vendor-nido-juego',
    name: 'Nido & Juego Mascotas',
    vendorType: 'comercio_aliado',
    specialty: 'Enriquecimiento ambiental, juguetes interactivos y hogar pet',
    description:
      'Catálogo multimarca con comederos lentos, rascadores modulares, juguetes seguros y camas ortopédicas para perros, gatos, aves y conejos.',
    city: 'Cali',
    neighborhood: 'San Fernando',
    address: 'Calle 5 # 34-18',
    hours: 'Lun–Dom 9:30–18:30',
    phone: '+573125550164',
    deliveryAvailable: true,
    deliveryEstimate: 'Entrega urbana en 24 h',
    pickupAvailable: true,
    categories: ['accesorios'],
    species: ['perro', 'gato', 'pequenos', 'aves'],
    visualKey: 'beds',
    commissionRatePercent: 9,
    verified: true,
    active: true,
    settlementAccountHint: 'Cuenta bancaria terminada en ••7742',
  },
  {
    id: 'vendor-bruma-spa',
    name: 'Bruma Spa & Cuidado',
    vendorType: 'boutique_bienestar',
    specialty: 'Higiene dermatológica suave, peluquería, guardería y paseos',
    description:
      'Espacio dedicado al bienestar diario, cosmética pet libre de parabenos, baño hipoalergénico, guardería supervisada y paseos guiados.',
    city: 'Bogotá',
    neighborhood: 'Usaquén',
    address: 'Cra. 6A # 119B-28',
    hours: 'Lun–Dom 7:30–19:00',
    phone: '+573145550195',
    deliveryAvailable: true,
    deliveryEstimate: 'Entrega urbana 24 h · Turnos con agenda',
    pickupAvailable: true,
    categories: ['higiene', 'servicios_clinicos'],
    species: ['perro', 'gato', 'pequenos'],
    visualKey: 'grooming',
    commissionRatePercent: 10,
    verified: true,
    active: true,
    settlementAccountHint: 'Cuenta bancaria terminada en ••3056',
  },
  {
    id: 'vendor-vet-aliada',
    name: 'Farmacia & Clínica Aliada Verde',
    vendorType: 'clinica_veterinaria',
    specialty: 'Productos veterinarios regulados, prevención y consultas',
    description:
      'Proveedor veterinario aliado sujeto a normativa vigente. Separa artículos de venta libre (OTC) de productos que requieren validación o fórmula profesional.',
    city: 'Bogotá',
    neighborhood: 'Salitre',
    address: 'Av. Esperanza # 68B-40',
    hours: 'Lun–Sáb 8:00–20:00 · Urgencias según agenda',
    phone: '+573155550204',
    deliveryAvailable: true,
    deliveryEstimate: 'Despacho controlado 24 h (con validación)',
    pickupAvailable: true,
    categories: ['veterinario', 'servicios_clinicos', 'higiene'],
    species: ['perro', 'gato', 'pequenos'],
    visualKey: 'vet_care',
    commissionRatePercent: 6,
    verified: true,
    active: true,
    settlementAccountHint: 'Cuenta bancaria terminada en ••8815',
  },
];

export const DEFAULT_MARKET_PRODUCTS: ReadonlyArray<MarketProduct> = [
  {
    id: 'mkt-salmon-integral',
    vendorId: 'vendor-huella-natural',
    sku: 'HN-NUT-001',
    name: 'Concentrado natural de salmón y arroz integral',
    brand: 'Origen Vivo',
    category: 'alimentacion',
    subcategory: 'Alimento seco',
    species: ['perro'],
    sizes: ['mediano', 'grande'],
    ages: ['adulto', 'senior'],
    priceCop: 89900,
    compareAtPriceCop: 102000,
    unitLabel: 'Bolsa 3 kg',
    stock: 24,
    active: true,
    featured: true,
    description:
      'Fórmula sin colorantes ni conservantes artificiales, pensada para piel sensible, digestión equilibrada y pelaje brillante en perros adultos.',
    features: [
      'Proteína única de salmón de alta digestibilidad',
      'Con omega 3 y 6 de origen natural',
      'Sin soya, trigo ni saborizantes artificiales',
      'Croqueta de textura media que ayuda a la higiene dental',
    ],
    composition: [
      'Salmón fresco deshuesado (30%)',
      'Arroz integral y avena (28%)',
      'Proteína cruda: 26% · Grasa cruda: 14%',
      'Fibra: 3.5% · Ceniza: 7% · Humedad: 9%',
    ],
    visualKey: 'food',
    ratingAverage: 4.8,
    reviewCount: 2,
  },
  {
    id: 'mkt-gato-indoor',
    vendorId: 'vendor-huella-natural',
    sku: 'HN-NUT-002',
    name: 'Alimento balanceado pavo y calabaza para gatos indoor',
    brand: 'Origen Vivo',
    category: 'alimentacion',
    subcategory: 'Alimento seco',
    species: ['gato'],
    sizes: ['pequeno', 'mediano'],
    ages: ['adulto', 'senior'],
    priceCop: 76500,
    unitLabel: 'Bolsa 2 kg',
    stock: 19,
    active: true,
    isNew: true,
    description:
      'Receta baja en calorías con fibra natural que apoya el control de bolas de pelo y la salud urinaria en gatos de interior.',
    features: [
      'Control de bolas de pelo con fibra soluble',
      'Apoyo urinario con balance mineral controlado',
      'Enriquecido con taurina y prebióticos MOS',
    ],
    composition: [
      'Pavo deshidratado (34%)',
      'Calabaza, guisantes y arroz integral',
      'Proteína cruda: 32% · Grasa cruda: 11%',
      'Taurina: 0.22% · Magnesio: 0.08%',
    ],
    visualKey: 'food',
    ratingAverage: 4.7,
    reviewCount: 1,
  },
  {
    id: 'mkt-snacks-pollo',
    vendorId: 'vendor-huella-natural',
    sku: 'HN-SNK-003',
    name: 'Snacks deshidratados de pollo y manzana',
    brand: 'Huella Artesanal',
    category: 'alimentacion',
    subcategory: 'Snacks y premios',
    species: ['perro', 'gato'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['cachorro', 'adulto', 'senior'],
    priceCop: 28500,
    unitLabel: 'Empaque 180 g',
    stock: 42,
    active: true,
    description:
      'Premios horneados a baja temperatura, bajos en grasa y fáciles de partir para sesiones de refuerzo positivo.',
    features: [
      'Solo 2 ingredientes principales de grado humano',
      'Textura suave apta para cachorros y seniors',
      'Cierre hermético reutilizable',
    ],
    composition: [
      'Pechuga de pollo magra (85%)',
      'Manzana deshidratada (15%)',
      'Sin sal añadida ni conservantes químicos',
    ],
    visualKey: 'food',
    ratingAverage: 4.9,
    reviewCount: 1,
  },
  {
    id: 'mkt-heno-flores',
    vendorId: 'vendor-huella-natural',
    sku: 'HN-PEQ-004',
    name: 'Mix de heno tierno con flores de manzanilla',
    brand: 'Pradera Viva',
    category: 'alimentacion',
    subcategory: 'Pequeños mamíferos',
    species: ['pequenos'],
    sizes: ['pequeno'],
    ages: ['todas'],
    priceCop: 34000,
    unitLabel: 'Bolsa 1 kg',
    stock: 16,
    active: true,
    description:
      'Alimento fibroso de cosecha fresca ideal para conejos, cobayos y chinchillas, apoyando el desgaste dental y la digestión.',
    features: [
      'Cosecha libre de polvo fino',
      'Aroma natural a manzanilla que estimula el consumo',
      'Empaque respirable de papel kraft',
    ],
    composition: [
      'Heno de festuca y fleo (94%)',
      'Pétalos secos de manzanilla y caléndula (6%)',
      'Fibra bruta: 31%',
    ],
    visualKey: 'food',
    ratingAverage: 4.6,
    reviewCount: 1,
  },
  {
    id: 'mkt-impermeable-salvia',
    vendorId: 'vendor-atelier-patitas',
    sku: 'AP-ACC-005',
    name: 'Impermeable urbano transpirable salvia',
    brand: 'Atelier Patitas',
    category: 'accesorios',
    subcategory: 'Ropa y paseo',
    species: ['perro'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['cachorro', 'adulto', 'senior'],
    priceCop: 74900,
    unitLabel: 'Tallas XS a XL',
    stock: 14,
    active: true,
    featured: true,
    isNew: true,
    description:
      'Tela repelente al agua con costuras selladas, capucha desmontable y abertura dorsal para arnés sin restringir el movimiento.',
    features: [
      'Tejido impermeable 3000 mm y forro de malla',
      'Bandas reflectivas discretas para paseos nocturnos',
      'Ajuste rápido con broches en pecho y abdomen',
    ],
    composition: [
      'Exterior: poliéster reciclado repelente al agua',
      'Forro interior: malla de algodón transpirable',
      'Lavable en ciclo suave a 30 °C',
    ],
    visualKey: 'apparel',
    ratingAverage: 4.8,
    reviewCount: 1,
  },
  {
    id: 'mkt-kit-juguetes',
    vendorId: 'vendor-nido-juego',
    sku: 'NJ-JUG-006',
    name: 'Kit de cuerda, pelota interactiva y hueso de lino',
    brand: 'Nido & Juego',
    category: 'accesorios',
    subcategory: 'Juguetes y enriquecimiento',
    species: ['perro'],
    sizes: ['pequeno', 'mediano'],
    ages: ['cachorro', 'adulto'],
    priceCop: 62000,
    compareAtPriceCop: 74000,
    unitLabel: 'Set de 3 piezas',
    stock: 18,
    active: true,
    description:
      'Set de enriquecimiento sensorial pensado para juego supervisado, mordida moderada y reducción del aburrimiento en casa.',
    features: [
      'Algodón trenzado sin tintes agresivos',
      'Pelota texturizada con cavidad para premios',
      'Costuras reforzadas en doble puntada',
    ],
    composition: [
      'Cuerda: 100% algodón natural',
      'Pelota: caucho termoplástico libre de BPA',
      'Hueso: lino orgánico con relleno de fibra reciclada',
    ],
    visualKey: 'toys',
    ratingAverage: 4.5,
    reviewCount: 1,
  },
  {
    id: 'mkt-cama-ortopedica',
    vendorId: 'vendor-nido-juego',
    sku: 'NJ-HOG-007',
    name: 'Cama nido ortopédica con funda lavable',
    brand: 'Descanso Pet',
    category: 'accesorios',
    subcategory: 'Descanso y hogar',
    species: ['perro', 'gato'],
    sizes: ['mediano', 'grande'],
    ages: ['adulto', 'senior'],
    priceCop: 169000,
    unitLabel: 'Talla M (70 cm)',
    stock: 9,
    active: true,
    featured: true,
    description:
      'Base de espuma viscoelástica con borde elevado ergonómico que alivia la presión articular en mascotas adultas y senior.',
    features: [
      'Funda removible con cierre oculto lavable a máquina',
      'Base antideslizante impermeable',
      'Soporte cervical en los 4 lados',
    ],
    composition: [
      'Base: espuma de alta densidad + capa viscoelástica',
      'Tapizado: lino tapicero hipoalergénico',
    ],
    visualKey: 'beds',
    ratingAverage: 4.9,
    reviewCount: 2,
  },
  {
    id: 'mkt-cana-plumas',
    vendorId: 'vendor-nido-juego',
    sku: 'NJ-JUG-008',
    name: 'Caña de madera natural con plumas para gato',
    brand: 'Nido & Juego',
    category: 'accesorios',
    subcategory: 'Juguetes y enriquecimiento',
    species: ['gato', 'aves'],
    sizes: ['pequeno'],
    ages: ['cachorro', 'adulto'],
    priceCop: 24900,
    unitLabel: 'Unidad 45 cm',
    stock: 31,
    active: true,
    description:
      'Varita liviana en madera de haya con cordón elástico suave y plumas naturales sin colorantes sintéticos.',
    features: [
      'Estimula el ejercicio diario en interiores',
      'Repuesto de plumas intercambiable',
    ],
    composition: [
      'Mango: madera pulida de haya',
      'Cuerda: algodón encerado',
      'Accesorio: plumas naturales esterilizadas',
    ],
    visualKey: 'toys',
    ratingAverage: 4.6,
    reviewCount: 1,
  },
  {
    id: 'mkt-shampoo-avena',
    vendorId: 'vendor-bruma-spa',
    sku: 'BS-HIG-009',
    name: 'Dúo champú de avena y acondicionador botánico',
    brand: 'Bruma Pet',
    category: 'higiene',
    subcategory: 'Baño y pelaje',
    species: ['perro', 'gato'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['todas'],
    priceCop: 54000,
    unitLabel: '2 frascos · 300 ml',
    stock: 22,
    active: true,
    description:
      'Limpieza cosmética suave con pH balanceado para uso frecuente en casa, ideal para pieles delicadas y desenredo sin tirones.',
    features: [
      'Fórmula sin parabenos, sulfatos fuertes ni colorantes',
      'Extracto calmante de avena coloidal y caléndula',
      'Enjuague rápido con aroma herbal ligero',
    ],
    composition: [
      'Aqua, extracto de Avena sativa, tensioactivos de coco',
      'Pantenol (provitamina B5) y glicerina vegetal',
      'pH ajustado a 6.8 para manto animal',
    ],
    visualKey: 'grooming',
    ratingAverage: 4.8,
    reviewCount: 1,
  },
  {
    id: 'mkt-balsamo-almohadillas',
    vendorId: 'vendor-bruma-spa',
    sku: 'BS-HIG-010',
    name: 'Bálsamo reparador natural para nariz y almohadillas',
    brand: 'Bruma Pet',
    category: 'higiene',
    subcategory: 'Cuidado dermatológico',
    species: ['perro', 'gato'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['adulto', 'senior'],
    priceCop: 36500,
    unitLabel: 'Tarro 60 g',
    stock: 28,
    active: true,
    isNew: true,
    description:
      'Textura no grasa de absorción rápida que protege las patas del asfalto caliente, el frío o la resequedad.',
    features: [
      'Seguro si la mascota se lame en pequeñas cantidades',
      'Envase metálico reciclable',
    ],
    composition: [
      'Manteca de karité orgánica y cera de candelilla',
      'Aceite de coco fraccionado y vitamina E',
    ],
    visualKey: 'vet_care',
    ratingAverage: 4.7,
    reviewCount: 1,
  },
  {
    id: 'mkt-vet-probiotico',
    vendorId: 'vendor-vet-aliada',
    sku: 'CV-VET-011',
    name: 'Suplemento simbiótico digestivo (venta libre)',
    brand: 'BioVet Balance',
    category: 'veterinario',
    subcategory: 'Suplementos regulados',
    species: ['perro', 'gato'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['cachorro', 'adulto', 'senior'],
    priceCop: 68000,
    unitLabel: 'Frasco 30 cápsulas',
    stock: 15,
    active: true,
    featured: true,
    regulatedVetProduct: true,
    requiresPrescription: false,
    regulatoryNote:
      'Producto veterinario de venta libre (registro sanitario vigente). Úsalo como apoyo nutricional bajo orientación de tu veterinario.',
    description:
      'Complejo de probióticos y prebióticos para respaldar el equilibrio de la flora intestinal durante cambios de alimento o estrés leve.',
    features: [
      'Fórmula de respaldo digestivo en cápsulas fáciles de abrir',
      'No sustituye diagnóstico ni tratamiento médico veterinario',
      'Almacenamiento controlado por farmacia aliada',
    ],
    composition: [
      'Enterococcus faecium y Lactobacillus acidophilus',
      'Fructooligosacáridos (FOS) y mananoligosacáridos (MOS)',
      'Zinc quelado y vitamina B12',
    ],
    visualKey: 'vet_care',
    ratingAverage: 4.8,
    reviewCount: 1,
  },
  {
    id: 'mkt-vet-dermo-receta',
    vendorId: 'vendor-vet-aliada',
    sku: 'CV-VET-012',
    name: 'Solución dermatológica medicada (requiere validación)',
    brand: 'DermaVet Clinical',
    category: 'veterinario',
    subcategory: 'Uso bajo receta',
    species: ['perro', 'gato'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['adulto', 'senior'],
    priceCop: 92500,
    unitLabel: 'Frasco 250 ml',
    stock: 7,
    active: true,
    regulatedVetProduct: true,
    requiresPrescription: true,
    regulatoryNote:
      'Producto veterinario regulado que requiere receta o validación previa de un médico veterinario antes del despacho.',
    description:
      'Limpiador antiséptico tópico coadyuvante para protocolos dermatológicos indicados por el profesional tratante.',
    features: [
      'Entrega condicionada a verificación de fórmula veterinaria',
      'Conservación y trazabilidad de lote documentada',
      'Consulta con tu clínica antes de iniciar su uso',
    ],
    composition: [
      'Digluconato de clorhexidina (2%)',
      'Base limpiadora calmante con ceramidas',
      'Uso exclusivamente externo bajo supervisión profesional',
    ],
    visualKey: 'vet_care',
    ratingAverage: 4.9,
    reviewCount: 1,
  },
  {
    id: 'mkt-srv-consulta-preventiva',
    vendorId: 'vendor-vet-aliada',
    sku: 'CV-SRV-013',
    name: 'Consulta preventiva de bienestar y nutrición',
    brand: 'Clínica Aliada Verde',
    category: 'servicios_clinicos',
    subcategory: 'Atención clínica',
    species: ['perro', 'gato', 'pequenos'],
    sizes: ['todos'],
    ages: ['todas'],
    priceCop: 75000,
    unitLabel: 'Sesión 40 min',
    durationLabel: '40 min',
    isServiceItem: true,
    stock: 50,
    active: true,
    featured: true,
    description:
      'Valoración integral con médico veterinario aliado: revisión física, plan preventivo, guía nutricional según edad y resolución de dudas.',
    features: [
      'Resumen clínico orientativo posterior a la cita',
      'Ajuste de ración y recomendaciones por especie',
      'Agenda sujeta a confirmación directa de la clínica',
    ],
    composition: [
      'Anamnesis y examen físico general',
      'Revisión de peso y condición corporal',
      'Plan de bienestar personalizado',
    ],
    visualKey: 'clinic_service',
    ratingAverage: 4.9,
    reviewCount: 1,
  },
  {
    id: 'mkt-srv-spa-bano',
    vendorId: 'vendor-bruma-spa',
    sku: 'BS-SRV-014',
    name: 'Baño cosmético, cepillado y spa de almohadillas',
    brand: 'Bruma Spa',
    category: 'servicios_clinicos',
    subcategory: 'Estética y bienestar',
    species: ['perro', 'gato'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['todas'],
    priceCop: 65000,
    unitLabel: 'Sesión 90 min',
    durationLabel: '90 min',
    isServiceItem: true,
    stock: 30,
    active: true,
    description:
      'Servicio de higiene estética con secado silencioso, deslanado delicado, perfilado de patitas y bálsamo hidratante.',
    features: [
      'Productos hipoalergénicos sin sulfatos fuertes',
      'Espacio tranquilo con pausas para mascotas nerviosas',
    ],
    composition: [
      'Baño con champú de avena coloidal',
      'Cepillado, limpieza superficial de oídos y corte de puntas',
    ],
    visualKey: 'grooming',
    ratingAverage: 4.8,
    reviewCount: 1,
  },
  {
    id: 'mkt-srv-guarderia',
    vendorId: 'vendor-bruma-spa',
    sku: 'BS-SRV-015',
    name: 'Guardería de día con socialización supervisada',
    brand: 'Bruma Spa',
    category: 'servicios_clinicos',
    subcategory: 'Guardería y paseos',
    species: ['perro'],
    sizes: ['pequeno', 'mediano', 'grande'],
    ages: ['cachorro', 'adulto'],
    priceCop: 48000,
    unitLabel: 'Jornada 8 h',
    durationLabel: '8 h',
    isServiceItem: true,
    stock: 20,
    active: true,
    description:
      'Jornada en grupos separados por tamaño y energía, con enriquecimiento olfativo, descansos guiados y reporte fotográfico.',
    features: [
      'Evaluación previa de convivencia',
      'Áreas sombreadas y agua fresca continua',
    ],
    composition: [
      '2 bloques de juego guiado',
      'Descanso en colchonetas individuales lavables',
    ],
    visualKey: 'toys',
    ratingAverage: 4.7,
    reviewCount: 1,
  },
];

export const DEFAULT_MARKET_REVIEWS: ReadonlyArray<MarketReview> = [
  {
    id: 'rev-1',
    productId: 'mkt-salmon-integral',
    authorName: 'Camila R.',
    rating: 5,
    title: 'Mejoró mucho el brillo del pelaje',
    comment: 'A mi labrador le cayó súper bien desde la primera semana y la bolsa sella muy bien.',
    createdAtIso: '2026-11-18T14:20:00.000Z',
    verifiedPurchase: true,
  },
  {
    id: 'rev-2',
    productId: 'mkt-salmon-integral',
    authorName: 'Andrés M.',
    rating: 5,
    title: 'Excelente tolerancia digestiva',
    comment: 'Antes tenía estómago delicado y con esta receta de salmón se reguló sin problema.',
    createdAtIso: '2026-11-29T10:05:00.000Z',
    verifiedPurchase: true,
  },
  {
    id: 'rev-3',
    productId: 'mkt-cama-ortopedica',
    authorName: 'Laura G.',
    rating: 5,
    title: 'Se lava fácil y no se deforma',
    comment: 'Mi perro senior duerme muchísimo más cómodo. La funda en lino se ve muy sobria en casa.',
    createdAtIso: '2026-12-03T18:10:00.000Z',
    verifiedPurchase: true,
  },
  {
    id: 'rev-4',
    productId: 'mkt-cama-ortopedica',
    authorName: 'Mateo P.',
    rating: 5,
    title: 'Excelente soporte para articulaciones',
    comment: 'Llegó bien empacada y el tamaño M resultó perfecto para nuestro beagle.',
    createdAtIso: '2026-12-10T09:30:00.000Z',
    verifiedPurchase: true,
  },
  {
    id: 'rev-5',
    productId: 'mkt-gato-indoor',
    authorName: 'Sofía V.',
    rating: 5,
    title: 'A mi gata le encantó',
    comment: 'El tamaño de la croqueta es pequeño y disminuyeron bastante las bolas de pelo.',
    createdAtIso: '2026-12-12T16:40:00.000Z',
    verifiedPurchase: true,
  },
  {
    id: 'rev-6',
    productId: 'mkt-vet-probiotico',
    authorName: 'Diego H.',
    rating: 5,
    title: 'Muy práctico para mezclar',
    comment: 'Nos lo recomendó nuestra clínica para el cambio de concentrado. Llegó sellado y con buen vencimiento.',
    createdAtIso: '2026-12-15T11:15:00.000Z',
    verifiedPurchase: true,
  },
  {
    id: 'rev-7',
    productId: 'mkt-impermeable-salvia',
    authorName: 'Valentina C.',
    rating: 5,
    title: 'Liviano y realmente repele el agua',
    comment: 'No incomoda para caminar y la abertura para el arnés hace mucha diferencia.',
    createdAtIso: '2026-12-18T08:55:00.000Z',
    verifiedPurchase: true,
  },
];

export function formatMarketCop(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function buildSafeWhatsAppUrl(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text.slice(0, 300))}`;
}

export function buildSafeTelUrl(phone: string): string | null {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.replace(/\D/g, '').length < 7) return null;
  return `tel:${cleaned}`;
}

export function mapPetSpeciesToMarket(rawSpecies?: string): MarketSpecies | undefined {
  if (!rawSpecies) return undefined;
  const s = rawSpecies.trim().toLowerCase();
  if (!s) return undefined;
  if (s.includes('perr') || s.includes('canin') || s.includes('dog')) return 'perro';
  if (s.includes('gat') || s.includes('felin') || s.includes('cat')) return 'gato';
  if (s.includes('ave') || s.includes('pajar') || s.includes('lor') || s.includes('bird')) return 'aves';
  if (s.includes('conej') || s.includes('cobay') || s.includes('hamst') || s.includes('chinch')) return 'pequenos';
  return undefined;
}

export function mapPetWeightToMarketSize(weightKg?: number): MarketPetSize | undefined {
  if (typeof weightKg !== 'number' || !Number.isFinite(weightKg) || weightKg <= 0) return undefined;
  if (weightKg <= 10) return 'pequeno';
  if (weightKg <= 24) return 'mediano';
  return 'grande';
}

export function mapPetBirthToMarketAge(birthText?: string): MarketPetAge | undefined {
  if (!birthText) return undefined;
  const yearMatch = birthText.match(/(19|20)\d{2}/);
  if (!yearMatch) return undefined;
  const year = Number(yearMatch[0]);
  const currentYear = new Date().getFullYear();
  const ageYears = currentYear - year;
  if (ageYears < 0 || ageYears > 35) return undefined;
  if (ageYears <= 1) return 'cachorro';
  if (ageYears >= 8) return 'senior';
  return 'adulto';
}

export function isProductCompatibleWithPet(
  product: MarketProduct,
  petSpecies?: MarketSpecies,
  petSize?: MarketPetSize,
  petAge?: MarketPetAge
): boolean {
  if (!petSpecies) return false;
  const speciesMatch = product.species.includes('todos') || product.species.includes(petSpecies);
  if (!speciesMatch) return false;
  const sizeMatch = !petSize || product.sizes.includes('todos') || product.sizes.includes(petSize);
  const ageMatch = !petAge || product.ages.includes('todas') || product.ages.includes(petAge);
  return sizeMatch && ageMatch;
}

export function getAvailableSubcategories(
  products: ReadonlyArray<MarketProduct>,
  category: 'todo' | MarketCategory
): string[] {
  const set = new Set<string>();
  for (const p of products) {
    if (!p.active) continue;
    if (category !== 'todo' && p.category !== category) continue;
    set.add(p.subcategory);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
}

export function getAvailableBrands(products: ReadonlyArray<MarketProduct>): string[] {
  const set = new Set<string>();
  for (const p of products) {
    if (!p.active) continue;
    set.add(p.brand);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
}

export function filterAndSortMarketProducts(
  products: ReadonlyArray<MarketProduct>,
  vendorsById: ReadonlyMap<string, MarketVendor>,
  filters: MarketCatalogFilters
): MarketProduct[] {
  const q = filters.query.trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (!p.active) return false;
    if (filters.category !== 'todo' && p.category !== filters.category) return false;
    if (filters.subcategory && filters.subcategory !== 'todas' && p.subcategory !== filters.subcategory) return false;
    if (filters.species !== 'todos' && !p.species.includes('todos') && !p.species.includes(filters.species)) {
      return false;
    }
    if (filters.size !== 'todos' && !p.sizes.includes('todos') && !p.sizes.includes(filters.size)) return false;
    if (filters.age !== 'todas' && !p.ages.includes('todas') && !p.ages.includes(filters.age)) return false;
    if (filters.brand && filters.brand !== 'todas' && p.brand !== filters.brand) return false;
    if (filters.highlight === 'destacados' && !p.featured) return false;
    if (filters.highlight === 'novedades' && !p.isNew) return false;
    if (filters.highlight === 'veterinario_regulado' && !p.regulatedVetProduct) return false;
    if (filters.onlyFavorites && !filters.favoriteIds.includes(p.id)) return false;

    if (!q) return true;
    const vendor = vendorsById.get(p.vendorId);
    const haystack = [
      p.name,
      p.brand,
      p.sku,
      p.subcategory,
      MARKET_CATEGORY_LABELS[p.category],
      p.description,
      ...p.features,
      ...p.composition,
      vendor?.name,
      vendor?.city,
      p.requiresPrescription ? 'receta formula regulado' : '',
      p.regulatedVetProduct ? 'veterinario otc venta libre' : '',
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    if (filters.sort === 'precio_asc') return a.priceCop - b.priceCop;
    if (filters.sort === 'precio_desc') return b.priceCop - a.priceCop;
    if (filters.sort === 'rating_desc') return b.ratingAverage - a.ratingAverage || b.reviewCount - a.reviewCount;

    const score = (p: MarketProduct) => {
      let s = 0;
      if (isProductCompatibleWithPet(p, filters.activePetSpecies, filters.activePetSize, filters.activePetAge)) s += 6;
      if (p.featured) s += 3;
      if (p.isNew) s += 2;
      s += p.ratingAverage * 0.5;
      return s;
    };
    return score(b) - score(a);
  });
}

export function getRelatedProducts(
  target: MarketProduct,
  allProducts: ReadonlyArray<MarketProduct>,
  limit = 3
): MarketProduct[] {
  return allProducts
    .filter((p) => p.active && p.id !== target.id && !p.isServiceItem)
    .map((p) => {
      let score = 0;
      if (p.category === target.category) score += 5;
      if (p.subcategory === target.subcategory) score += 2;
      if (p.species.some((sp) => target.species.includes(sp))) score += 4;
      if (p.sizes.some((sz) => target.sizes.includes(sz))) score += 1;
      if (p.ages.some((ag) => target.ages.includes(ag))) score += 1;
      if (p.vendorId === target.vendorId) score += 1;
      return { product: p, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.product.ratingAverage - a.product.ratingAverage)
    .slice(0, limit)
    .map((item) => item.product);
}

export function validateMarketCoupon(
  rawCode: string,
  subtotalCop: number,
  coupons: ReadonlyArray<MarketCoupon> = MARKET_COUPONS,
  nowIso: string = new Date().toISOString()
): { coupon: MarketCoupon | null; error: string | null } {
  const code = rawCode.trim().toUpperCase();
  if (!code) return { coupon: null, error: null };
  const coupon = coupons.find((c) => c.code.toUpperCase() === code && c.active);
  if (!coupon) {
    return { coupon: null, error: 'Código de cupón no válido.' };
  }
  if (coupon.expiresAtIso < nowIso) {
    return { coupon: null, error: 'Este cupón ya venció.' };
  }
  if (subtotalCop < coupon.minSubtotalCop) {
    return {
      coupon: null,
      error: `Disponible desde ${formatMarketCop(coupon.minSubtotalCop)} en productos.`,
    };
  }
  return { coupon, error: null };
}

export function computeMarketCartSummary(
  cart: ReadonlyArray<MarketCartItem>,
  productsById: ReadonlyMap<string, MarketProduct>,
  vendorsById: ReadonlyMap<string, MarketVendor>,
  deliveryMode: MarketDeliveryMode,
  rawCouponCode: string,
  nowIso: string = new Date().toISOString(),
  coupons: ReadonlyArray<MarketCoupon> = MARKET_COUPONS
): MarketCartSummary {
  const splitMap = new Map<string, MarketOrderVendorSplit>();
  let subtotalCop = 0;

  for (const item of cart) {
    if (item.quantity <= 0) continue;
    const product = productsById.get(item.productId);
    if (!product || !product.active) continue;
    const vendor = vendorsById.get(product.vendorId);
    const commissionRate = vendor?.commissionRatePercent ?? 8;
    const lineTotal = product.priceCop * item.quantity;
    const commission = Math.round((lineTotal * commissionRate) / 100);
    subtotalCop += lineTotal;

    const existing = splitMap.get(product.vendorId);
    if (existing) {
      existing.subtotalCop += lineTotal;
      existing.commissionCop += commission;
      existing.netPayoutCop += lineTotal - commission;
    } else {
      splitMap.set(product.vendorId, {
        vendorId: product.vendorId,
        vendorName: vendor?.name || 'Comercio aliado',
        subtotalCop: lineTotal,
        commissionRatePercent: commissionRate,
        commissionCop: commission,
        netPayoutCop: lineTotal - commission,
        status: 'pendiente',
      });
    }
  }

  const { coupon, error } = validateMarketCoupon(rawCouponCode, subtotalCop, coupons, nowIso);
  let discountCop = 0;
  let shippingFeeCop =
    deliveryMode === 'domicilio' && subtotalCop > 0 && subtotalCop < FREE_SHIPPING_THRESHOLD_COP
      ? STANDARD_SHIPPING_FEE_COP
      : 0;

  if (coupon) {
    if (coupon.discountType === 'percent') {
      discountCop = Math.min(subtotalCop, Math.round((subtotalCop * coupon.value) / 100));
    } else if (coupon.discountType === 'fixed') {
      discountCop = Math.min(subtotalCop, coupon.value);
    } else if (coupon.discountType === 'free_shipping') {
      shippingFeeCop = 0;
    }
  }

  const vendorSplits = Array.from(splitMap.values());
  const commissionTotalCop = vendorSplits.reduce((sum, s) => sum + s.commissionCop, 0);
  const vendorNetTotalCop = vendorSplits.reduce((sum, s) => sum + s.netPayoutCop, 0);
  const totalCop = Math.max(0, subtotalCop - discountCop + shippingFeeCop);

  return {
    subtotalCop,
    discountCop,
    shippingFeeCop,
    totalCop,
    appliedCoupon: coupon,
    couponError: error,
    commissionTotalCop,
    vendorNetTotalCop,
    vendorSplits,
  };
}

export function getNextOrderStatus(current: MarketOrderStatus): MarketOrderStatus | null {
  const idx = MARKET_ORDER_STATUS_ORDER.indexOf(current);
  if (idx < 0 || idx >= MARKET_ORDER_STATUS_ORDER.length - 1) return null;
  return MARKET_ORDER_STATUS_ORDER[idx + 1];
}

export function advanceVendorOrderStatus(
  order: MarketOrder,
  vendorId: string,
  nowIso: string = new Date().toISOString()
): MarketOrder {
  const targetSplit = order.vendorSplits.find((s) => s.vendorId === vendorId);
  if (!targetSplit) return order;
  const nextStatus = getNextOrderStatus(targetSplit.status);
  if (!nextStatus) return order;

  const updatedSplits = order.vendorSplits.map((s) =>
    s.vendorId === vendorId ? { ...s, status: nextStatus } : s
  );

  // Overall order status reflects the least advanced vendor split so nothing is prematurely marked delivered.
  const minIdx = updatedSplits.reduce((min, s) => {
    const idx = MARKET_ORDER_STATUS_ORDER.indexOf(s.status);
    return Math.min(min, idx < 0 ? 0 : idx);
  }, MARKET_ORDER_STATUS_ORDER.length - 1);
  const overallStatus = MARKET_ORDER_STATUS_ORDER[minIdx] || order.status;

  const statusChanged = overallStatus !== order.status;
  return {
    ...order,
    vendorSplits: updatedSplits,
    status: overallStatus,
    statusHistory: statusChanged
      ? [
          ...order.statusHistory,
          {
            status: overallStatus,
            atIso: nowIso,
            note: `Actualizado por ${targetSplit.vendorName}: ${MARKET_ORDER_STATUS_LABELS[nextStatus]}.`,
          },
        ]
      : order.statusHistory,
  };
}

export function computeVendorMetrics(
  vendorId: string,
  products: ReadonlyArray<MarketProduct>,
  orders: ReadonlyArray<MarketOrder>
): MarketVendorMetrics {
  const vendorProducts = products.filter((p) => p.vendorId === vendorId);
  const activeProductCount = vendorProducts.filter((p) => p.active).length;
  const lowStockCount = vendorProducts.filter((p) => p.active && !p.isServiceItem && p.stock <= 5).length;
  const totalUnitsInStock = vendorProducts
    .filter((p) => !p.isServiceItem)
    .reduce((sum, p) => sum + Math.max(0, p.stock), 0);

  let orderCount = 0;
  let grossSalesCop = 0;
  let platformCommissionCop = 0;
  let netPayoutCop = 0;
  let pendingOrdersCount = 0;
  let deliveredOrdersCount = 0;

  for (const order of orders) {
    const split = order.vendorSplits.find((s) => s.vendorId === vendorId);
    if (!split) continue;
    orderCount += 1;
    grossSalesCop += split.subtotalCop;
    platformCommissionCop += split.commissionCop;
    netPayoutCop += split.netPayoutCop;
    if (split.status === 'entregado') {
      deliveredOrdersCount += 1;
    } else {
      pendingOrdersCount += 1;
    }
  }

  return {
    vendorId,
    activeProductCount,
    lowStockCount,
    totalUnitsInStock,
    orderCount,
    grossSalesCop,
    platformCommissionCop,
    netPayoutCop,
    pendingOrdersCount,
    deliveredOrdersCount,
  };
}

export function computeProductRating(
  productId: string,
  reviews: ReadonlyArray<MarketReview>,
  fallbackAverage: number,
  fallbackCount: number
): { average: number; count: number } {
  const productReviews = reviews.filter((r) => r.productId === productId);
  if (productReviews.length === 0) {
    return { average: fallbackAverage, count: fallbackCount };
  }
  const sum = productReviews.reduce((acc, r) => acc + Math.max(1, Math.min(5, r.rating)), 0);
  return {
    average: Number((sum / productReviews.length).toFixed(1)),
    count: productReviews.length,
  };
}

export function createInitialMarketState(): MarketStateSnapshot {
  return {
    vendors: DEFAULT_MARKET_VENDORS.map((v) => ({
      ...v,
      approvalStatus: v.approvalStatus || (v.verified ? 'aprobado' : 'pendiente_revision'),
    })),
    products: DEFAULT_MARKET_PRODUCTS.map((p) => ({
      ...p,
      publicationStatus: p.publicationStatus || (p.active ? 'publicado' : 'pausado'),
    })),
    reviews: DEFAULT_MARKET_REVIEWS.map((r) => ({ ...r })),
    cart: [],
    favorites: [],
    orders: [],
    serviceBookings: [],
    categories: DEFAULT_MARKET_CATEGORIES.map((c) => ({ ...c, subcategories: [...c.subcategories] })),
    brands: DEFAULT_MARKET_BRANDS.map((b) => ({ ...b })),
    promotions: MARKET_COUPONS.map((c) => ({ ...c })),
    auditLogs: [],
  };
}

export function readMarketState(storageKey: string = MARKET_STORAGE_KEYS.workspace): MarketStateSnapshot {
  const fallback = createInitialMarketState();
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<MarketStateSnapshot>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const vendors = Array.isArray(parsed.vendors) && parsed.vendors.length > 0 ? parsed.vendors : fallback.vendors;
    const products = Array.isArray(parsed.products) && parsed.products.length > 0 ? parsed.products : fallback.products;
    const reviews = Array.isArray(parsed.reviews) ? parsed.reviews : fallback.reviews;
    const cart = Array.isArray(parsed.cart) ? parsed.cart : [];
    const favorites = Array.isArray(parsed.favorites) ? parsed.favorites : [];
    const orders = Array.isArray(parsed.orders) ? parsed.orders : [];
    const serviceBookings = Array.isArray(parsed.serviceBookings) ? parsed.serviceBookings : [];
    const categories = Array.isArray(parsed.categories) && parsed.categories.length > 0 ? parsed.categories : fallback.categories;
    const brands = Array.isArray(parsed.brands) && parsed.brands.length > 0 ? parsed.brands : fallback.brands;
    const promotions = Array.isArray(parsed.promotions) && parsed.promotions.length > 0 ? parsed.promotions : fallback.promotions;
    const auditLogs = Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [];

    // Ensure newly added default vendors/products remain present alongside saved edits.
    const existingVendorIds = new Set(vendors.map((v) => v.id));
    const mergedVendors = [
      ...vendors.map((v) => ({
        ...v,
        approvalStatus: v.approvalStatus || (v.verified ? 'aprobado' : 'pendiente_revision'),
      })),
      ...fallback.vendors.filter((v) => !existingVendorIds.has(v.id)),
    ];

    const existingProductIds = new Set(products.map((p) => p.id));
    const mergedProducts = [
      ...products.map((p) => ({
        ...p,
        publicationStatus: p.publicationStatus || (p.active ? 'publicado' : 'pausado'),
      })),
      ...fallback.products.filter((p) => !existingProductIds.has(p.id)),
    ];

    return {
      vendors: mergedVendors,
      products: mergedProducts,
      reviews,
      cart,
      favorites,
      orders,
      serviceBookings,
      categories,
      brands,
      promotions,
      auditLogs,
    };
  } catch {
    return fallback;
  }
}

export function writeMarketState(
  state: MarketStateSnapshot,
  storageKey: string = MARKET_STORAGE_KEYS.workspace,
  source: 'workspace' | 'admin' = 'workspace'
): void {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('zoovio:market-updated', { detail: { source } }));
  } catch {
    // Gracefully ignore storage quota issues in restricted browsers.
  }
}

export function buildOrderNumber(existingCount: number, now: Date = new Date()): string {
  const year = String(now.getFullYear()).slice(-2);
  const seq = String(1041 + existingCount).padStart(4, '0');
  return `ZM-${year}-${seq}`;
}
