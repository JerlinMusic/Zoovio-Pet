export type TiendaProductCategory =
  | 'comida'
  | 'ropa'
  | 'juguetes'
  | 'descanso'
  | 'higiene'
  | 'transporte';

export type TiendaPetSpecies = 'perro' | 'gato' | 'pequenos' | 'aves' | 'todos';

export type TiendaServiceCategory =
  | 'peluqueria'
  | 'guarderia'
  | 'paseos'
  | 'adiestramiento'
  | 'spa';

export interface ZoovioTienda {
  id: string;
  name: string;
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
  categories: Array<TiendaProductCategory | TiendaServiceCategory>;
  species: TiendaPetSpecies[];
  coverImage: string;
  isCustom?: boolean;
}

export interface ZoovioTiendaProduct {
  id: string;
  storeId: string;
  name: string;
  brand: string;
  category: TiendaProductCategory;
  species: TiendaPetSpecies[];
  priceCop: number;
  unitLabel: string;
  description: string;
  inStock: boolean;
  imageUrl: string;
  tag?: string;
}

export interface ZoovioTiendaService {
  id: string;
  storeId: string;
  name: string;
  category: TiendaServiceCategory;
  species: TiendaPetSpecies[];
  priceCop: number;
  durationLabel: string;
  description: string;
  imageUrl: string;
}

export interface TiendaCartItem {
  productId: string;
  quantity: number;
}

export interface TiendaServiceBooking {
  id: string;
  serviceId: string;
  storeId: string;
  storeName: string;
  serviceName: string;
  petName: string;
  preferredDate: string;
  preferredSlot: string;
  notes: string;
  createdAtIso: string;
}

export const TIENDAS_IMAGES = {
  food: '/src/assets/images/tiendas_food_nutrition_1798092047966.jpg',
  apparel: '/src/assets/images/tiendas_pet_apparel_1798092048331.jpg',
  toys: '/src/assets/images/tiendas_toys_enrichment_1798092048541.jpg',
  beds: '/src/assets/images/tiendas_beds_comfort_1798092048659.jpg',
  grooming: '/src/assets/images/tiendas_grooming_spa_1798092049217.jpg',
} as const;

export const TIENDA_PRODUCT_CATEGORY_LABELS: Record<TiendaProductCategory, string> = {
  comida: 'Comida y snacks',
  ropa: 'Ropa y accesorios',
  juguetes: 'Juguetes',
  descanso: 'Camas y hogar',
  higiene: 'Higiene y cuidado',
  transporte: 'Transporte y viaje',
};

export const TIENDA_SERVICE_CATEGORY_LABELS: Record<TiendaServiceCategory, string> = {
  peluqueria: 'Baño y peluquería',
  guarderia: 'Guardería y hotel',
  paseos: 'Paseos guiados',
  adiestramiento: 'Adiestramiento positivo',
  spa: 'Spa y bienestar',
};

export const TIENDA_SPECIES_LABELS: Record<TiendaPetSpecies, string> = {
  todos: 'Todas',
  perro: 'Perros',
  gato: 'Gatos',
  pequenos: 'Pequeños mamíferos',
  aves: 'Aves',
};

export const DEFAULT_ZOOVIO_TIENDAS: ReadonlyArray<ZoovioTienda> = [
  {
    id: 'store-huella-natural',
    name: 'Huella Natural Store',
    specialty: 'Alimentación balanceada, snacks artesanales y suplementos',
    description:
      'Tienda especializada en comida natural, recetas horneadas, premios deshidratados y menús para perros, gatos y pequeñas mascotas. No ofrece atención veterinaria.',
    city: 'Bogotá',
    neighborhood: 'Chapinero',
    address: 'Calle 63 # 7-42',
    hours: 'Lun–Sáb 9:00–19:00 · Dom 10:00–16:00',
    phone: '+573105550118',
    deliveryAvailable: true,
    deliveryEstimate: 'Entrega el mismo día (2–4 h)',
    pickupAvailable: true,
    categories: ['comida', 'higiene', 'descanso'],
    species: ['perro', 'gato', 'pequenos'],
    coverImage: TIENDAS_IMAGES.food,
  },
  {
    id: 'store-atelier-patitas',
    name: 'Atelier Patitas Boutique',
    specialty: 'Ropa de temporada, impermeables, arneses y moda pet',
    description:
      'Boutique dedicada a prendas cómodas, tejidos suaves, impermeables urbanos, collares artesanales y accesorios de paseo para distintas tallas y especies.',
    city: 'Medellín',
    neighborhood: 'El Poblado',
    address: 'Cra. 37 # 8A-55',
    hours: 'Lun–Sáb 10:00–19:30',
    phone: '+573115550142',
    deliveryAvailable: true,
    deliveryEstimate: 'Envío nacional 24–48 h',
    pickupAvailable: true,
    categories: ['ropa', 'transporte', 'juguetes'],
    species: ['perro', 'gato'],
    coverImage: TIENDAS_IMAGES.apparel,
  },
  {
    id: 'store-nido-lúdico',
    name: 'Nido & Juego Mascotas',
    specialty: 'Juguetes interactivos, camas ortopédicas y hogar pet',
    description:
      'Espacio multimarca con rascadores modulares, camas lavables, comederos lentos, transportadoras y enriquecimiento ambiental para perros, gatos, aves y conejos.',
    city: 'Cali',
    neighborhood: 'San Fernando',
    address: 'Calle 5 # 34-18',
    hours: 'Lun–Dom 9:30–18:30',
    phone: '+573125550164',
    deliveryAvailable: true,
    deliveryEstimate: 'Entrega urbana en 24 h',
    pickupAvailable: true,
    categories: ['juguetes', 'descanso', 'transporte', 'comida'],
    species: ['perro', 'gato', 'pequenos', 'aves'],
    coverImage: TIENDAS_IMAGES.beds,
  },
  {
    id: 'store-espuma-paseo',
    name: 'Bruma Spa & Guardería Pet',
    specialty: 'Peluquería, spa cosmético, guardería campestre y paseos',
    description:
      'Centro de estética y cuidado diario no clínico: baño hipoalergénico, corte por raza, guardería de día, paseos grupales supervisados y adiestramiento positivo.',
    city: 'Bogotá',
    neighborhood: 'Usaquén',
    address: 'Cra. 6A # 119B-28',
    hours: 'Lun–Dom 7:30–19:00',
    phone: '+573145550195',
    deliveryAvailable: false,
    deliveryEstimate: 'Recogida puerta a puerta para spa',
    pickupAvailable: true,
    categories: ['higiene', 'peluqueria', 'spa', 'guarderia', 'paseos', 'adiestramiento'],
    species: ['perro', 'gato'],
    coverImage: TIENDAS_IMAGES.grooming,
  },
];

export const DEFAULT_TIENDA_PRODUCTS: ReadonlyArray<ZoovioTiendaProduct> = [
  {
    id: 'prod-kibble-salmon',
    storeId: 'store-huella-natural',
    name: 'Concentrado natural de salmón y arroz integral',
    brand: 'Origen Vivo',
    category: 'comida',
    species: ['perro'],
    priceCop: 89900,
    unitLabel: 'Bolsa 3 kg',
    description: 'Fórmula sin colorantes ni conservantes artificiales, pensada para piel sensible y pelaje brillante.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.food,
    tag: 'Más vendido',
  },
  {
    id: 'prod-snacks-pollo',
    storeId: 'store-huella-natural',
    name: 'Snacks deshidratados de pollo y manzana',
    brand: 'Huella Artesanal',
    category: 'comida',
    species: ['perro', 'gato'],
    priceCop: 28500,
    unitLabel: 'Empaque 180 g',
    description: 'Premios bajos en grasa ideales para entrenamiento diario y rutinas de enriquecimiento.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.food,
  },
  {
    id: 'prod-heno-flores',
    storeId: 'store-huella-natural',
    name: 'Mix de heno tierno con flores de manzanilla',
    brand: 'Pradera Viva',
    category: 'comida',
    species: ['pequenos'],
    priceCop: 34000,
    unitLabel: 'Bolsa 1 kg',
    description: 'Alimento fibroso de cosecha fresca para conejos, cobayos y chinchillas.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.food,
  },
  {
    id: 'prod-impermeable-salvia',
    storeId: 'store-atelier-patitas',
    name: 'Impermeable urbano transpirable',
    brand: 'Atelier Patitas',
    category: 'ropa',
    species: ['perro'],
    priceCop: 74900,
    unitLabel: 'Tallas XS a XL',
    description: 'Tela repelente al agua con broches seguros, capucha desmontable y ajuste en pecho.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.apparel,
    tag: 'Nueva colección',
  },
  {
    id: 'prod-sueter-lavanda',
    storeId: 'store-atelier-patitas',
    name: 'Suéter tejido en punto lavanda suave',
    brand: 'Atelier Patitas',
    category: 'ropa',
    species: ['perro', 'gato'],
    priceCop: 58000,
    unitLabel: 'Tallas XXS a L',
    description: 'Tejido liviano que abriga sin limitar el movimiento durante paseos fríos o descanso en casa.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.apparel,
  },
  {
    id: 'prod-collar-cuero',
    storeId: 'store-atelier-patitas',
    name: 'Collar trenzado ergonómico con argolla reforzada',
    brand: 'Ruta Noble',
    category: 'ropa',
    species: ['perro', 'gato'],
    priceCop: 46500,
    unitLabel: 'Tallas S a L',
    description: 'Hecho a mano con herrajes en latón cepillado y borde interior acolchado.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.apparel,
  },
  {
    id: 'prod-kit-juguetes',
    storeId: 'store-nido-lúdico',
    name: 'Kit de cuerda, pelota interactiva y hueso de lino',
    brand: 'Nido & Juego',
    category: 'juguetes',
    species: ['perro'],
    priceCop: 62000,
    unitLabel: 'Set de 3 piezas',
    description: 'Alternativas duraderas para juego supervisado, mordida moderada y búsqueda olfativa.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.toys,
    tag: 'Ahorro en set',
  },
  {
    id: 'prod-cana-plumas',
    storeId: 'store-nido-lúdico',
    name: 'Caña de madera natural con plumas para gato',
    brand: 'Nido & Juego',
    category: 'juguetes',
    species: ['gato', 'aves'],
    priceCop: 24900,
    unitLabel: 'Unidad 45 cm',
    description: 'Mango ergonómico de haya y cuerda de algodón para estimular el instinto de juego.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.toys,
  },
  {
    id: 'prod-cama-ortopedica',
    storeId: 'store-nido-lúdico',
    name: 'Cama nido ortopédica con funda lavable',
    brand: 'Descanso Pet',
    category: 'descanso',
    species: ['perro', 'gato'],
    priceCop: 169000,
    unitLabel: 'Talla M (70 cm)',
    description: 'Borde elevado en lino gris cálido, relleno mullido transpirable y base antideslizante.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.beds,
    tag: 'Recomendado',
  },
  {
    id: 'prod-bolso-transporte',
    storeId: 'store-atelier-patitas',
    name: 'Bolso de transporte acolchado para cabina',
    brand: 'Ruta Noble',
    category: 'transporte',
    species: ['perro', 'gato', 'pequenos'],
    priceCop: 138000,
    unitLabel: 'Hasta 8 kg',
    description: 'Malla ventilada en tres lados, base firme lavable y correa interior de sujeción.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.beds,
  },
  {
    id: 'prod-shampoo-avena',
    storeId: 'store-espuma-paseo',
    name: 'Dúo champú de avena y acondicionador botánico',
    brand: 'Bruma Pet',
    category: 'higiene',
    species: ['perro', 'gato'],
    priceCop: 54000,
    unitLabel: '2 frascos · 300 ml',
    description: 'Limpieza suave de pH balanceado para uso cosmético en casa, libre de parabenos.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.grooming,
  },
  {
    id: 'prod-cepillo-madera',
    storeId: 'store-espuma-paseo',
    name: 'Cepillo de cerdas suaves y toalla absorbente',
    brand: 'Bruma Pet',
    category: 'higiene',
    species: ['perro', 'gato', 'pequenos'],
    priceCop: 39500,
    unitLabel: 'Kit 2 piezas',
    description: 'Ideal para desenredar sin tirones y secar rápido después del baño.',
    inStock: true,
    imageUrl: TIENDAS_IMAGES.grooming,
  },
];

export const DEFAULT_TIENDA_SERVICES: ReadonlyArray<ZoovioTiendaService> = [
  {
    id: 'srv-bano-corte',
    storeId: 'store-espuma-paseo',
    name: 'Baño cosmético, cepillado y corte según raza',
    category: 'peluqueria',
    species: ['perro', 'gato'],
    priceCop: 65000,
    durationLabel: '90 min',
    description: 'Incluye baño con champú suave, secado silencioso, deslanado, perfilado de patitas y perfume hipoalergénico.',
    imageUrl: TIENDAS_IMAGES.grooming,
  },
  {
    id: 'srv-spa-relax',
    storeId: 'store-espuma-paseo',
    name: 'Spa relajante e hidratación de almohadillas',
    category: 'spa',
    species: ['perro', 'gato'],
    priceCop: 52000,
    durationLabel: '60 min',
    description: 'Masaje de bienestar, mascarilla nutritiva para pelaje y bálsamo natural para nariz y patas.',
    imageUrl: TIENDAS_IMAGES.grooming,
  },
  {
    id: 'srv-guarderia-dia',
    storeId: 'store-espuma-paseo',
    name: 'Guardería de día con socialización supervisada',
    category: 'guarderia',
    species: ['perro'],
    priceCop: 48000,
    durationLabel: 'Jornada 8 h',
    description: 'Espacios separados por tamaño y energía, juegos guiados, siesta supervisada y reporte con fotos.',
    imageUrl: TIENDAS_IMAGES.toys,
  },
  {
    id: 'srv-paseo-guiado',
    storeId: 'store-espuma-paseo',
    name: 'Paseo educativo individual o en grupo reducido',
    category: 'paseos',
    species: ['perro'],
    priceCop: 29000,
    durationLabel: '60 min',
    description: 'Recorrido tranquilo con pausas olfativas, hidratación y seguimiento de horario para tu tranquilidad.',
    imageUrl: TIENDAS_IMAGES.apparel,
  },
  {
    id: 'srv-adiestramiento',
    storeId: 'store-espuma-paseo',
    name: 'Sesión de adiestramiento en refuerzo positivo',
    category: 'adiestramiento',
    species: ['perro', 'gato'],
    priceCop: 78000,
    durationLabel: '60 min',
    description: 'Rutinas de obediencia básica, paseo sin tirones y convivencia armónica en casa.',
    imageUrl: TIENDAS_IMAGES.food,
  },
];

export const TIENDAS_STORAGE_KEYS = {
  cart: 'zoovio:tiendas-cart:v1',
  favorites: 'zoovio:tiendas-favorites:v1',
  customStores: 'zoovio:tiendas-custom:v1',
  customProducts: 'zoovio:tiendas-custom-products:v1',
  serviceBookings: 'zoovio:tiendas-bookings:v1',
} as const;

export function formatCop(amount: number): string {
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

export function readTiendasJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeTiendasJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}
