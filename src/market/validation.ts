import {
  MARKET_PROVIDER_STATUSES,
  MARKET_PUBLICATION_STATUSES,
  MARKET_SPECIES,
  MARKET_VENDOR_TYPES,
  type MarketLiveSpecies,
  type MarketLiveVendorType,
  type MarketProductInput,
  type MarketProviderApplicationInput,
  type MarketServiceInput,
  type MarketProviderStatus,
  type MarketPublicationStatus,
  type MarketReturnStatus,
  MARKET_RETURN_STATUSES,
} from './types.ts';

const ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+0-9()\-\s]{7,24}$/;
const NIT_RE = /^[0-9.\-]{5,20}$/;

export const MARKET_PRICE_MIN_COP = 100;
export const MARKET_PRICE_MAX_COP = 50_000_000;
export const MARKET_STOCK_MAX = 999_999;
export const MARKET_MAX_PHOTOS = 4;
export const MARKET_PHOTO_MAX_BYTES = 2 * 1024 * 1024;
export const MARKET_ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export function isMarketId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

export function sanitizeMarketText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function parsePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^-?\d+$/.test(value.trim())) return Number(value.trim());
  return null;
}

export function isMarketSpecies(value: unknown): value is MarketLiveSpecies {
  return typeof value === 'string' && (MARKET_SPECIES as readonly string[]).includes(value);
}

export function isMarketVendorType(value: unknown): value is MarketLiveVendorType {
  return typeof value === 'string' && (MARKET_VENDOR_TYPES as readonly string[]).includes(value);
}

export function isProviderStatus(value: unknown): value is MarketProviderStatus {
  return typeof value === 'string' && (MARKET_PROVIDER_STATUSES as readonly string[]).includes(value);
}

export function isPublicationStatus(value: unknown): value is MarketPublicationStatus {
  return typeof value === 'string' && (MARKET_PUBLICATION_STATUSES as readonly string[]).includes(value);
}

export function parseSpeciesList(value: unknown): MarketLiveSpecies[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 5) return null;
  const unique: MarketLiveSpecies[] = [];
  for (const item of value) {
    if (!isMarketSpecies(item)) return null;
    if (!unique.includes(item)) unique.push(item);
  }
  return unique;
}

export function parseIdList(value: unknown, maxItems: number): string[] | null {
  if (!Array.isArray(value) || value.length > maxItems) return null;
  const unique: string[] = [];
  for (const item of value) {
    if (!isMarketId(item)) return null;
    if (!unique.includes(item)) unique.push(item);
  }
  return unique;
}

function isPrivateOrLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host === '::1') return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
  return a === 10 || a === 127 || a === 0
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 169 && b === 254);
}

export function isSafePhotoUrl(value: unknown, ownerIds: readonly string[] = []): boolean {
  if (typeof value !== 'string' || value.length < 8 || value.length > 500) return false;
  if (value.startsWith('/api/market/media/')) {
    // Internal media paths must belong to the requesting provider; pointing
    // at another store's path would leak that store's internal id publicly.
    const match = value.match(/^\/api\/market\/media\/([a-zA-Z0-9_-]+)\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/);
    return Boolean(match) && ownerIds.includes(match![1]);
  }
  try {
    const url = new URL(value);
    return url.protocol === 'https:'
      && !url.username
      && !url.password
      && !isPrivateOrLocalHost(url.hostname);
  } catch {
    return false;
  }
}

export function validatePhotoUrls(value: unknown, ownerIds: readonly string[] = []): string[] | null {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > MARKET_MAX_PHOTOS) return null;
  const urls: string[] = [];
  for (const item of value) {
    if (!isSafePhotoUrl(item, ownerIds)) return null;
    urls.push(item);
  }
  return urls;
}

export function validatePriceCop(value: unknown): number | null {
  const price = parsePositiveInt(value);
  if (price == null || price < MARKET_PRICE_MIN_COP || price > MARKET_PRICE_MAX_COP) return null;
  return price;
}

export function validateStock(value: unknown): number | null {
  const stock = parsePositiveInt(value);
  if (stock == null || stock < 0 || stock > MARKET_STOCK_MAX) return null;
  return stock;
}

export function validateCategoryInput(input: Record<string, unknown>): {
  name: string;
  slug: string;
  parentId: string;
  sortOrder: number;
  active: boolean;
} | { error: string } {
  const name = sanitizeMarketText(input.name, 80);
  const slug = sanitizeMarketText(input.slug, 80).toLowerCase();
  const parentId = sanitizeMarketText(input.parentId, 128);
  const sortOrder = parsePositiveInt(input.sortOrder ?? 0);
  if (name.length < 2) return { error: 'El nombre de la categoría es obligatorio.' };
  if (!SLUG_RE.test(slug)) return { error: 'El slug de la categoría no es válido.' };
  if (parentId && !isMarketId(parentId)) return { error: 'La categoría padre no es válida.' };
  if (sortOrder == null || sortOrder < 0 || sortOrder > 10_000) return { error: 'El orden de la categoría no es válido.' };
  return {
    name,
    slug,
    parentId,
    sortOrder,
    active: input.active !== false,
  };
}

export function validateProviderApplication(
  input: Record<string, unknown>
): MarketProviderApplicationInput | { error: string } {
  const commercialName = sanitizeMarketText(input.commercialName, 120);
  const vendorType = input.vendorType;
  const description = sanitizeMarketText(input.description, 800);
  const city = sanitizeMarketText(input.city, 80);
  const neighborhood = sanitizeMarketText(input.neighborhood, 80);
  const specialty = sanitizeMarketText(input.specialty, 160);
  const nit = sanitizeMarketText(input.nit, 20);
  const contactName = sanitizeMarketText(input.contactName, 80);
  const contactEmail = sanitizeMarketText(input.contactEmail, 120).toLowerCase();
  const contactPhone = sanitizeMarketText(input.contactPhone, 24);
  const address = sanitizeMarketText(input.address, 160);
  const categories = parseIdList(input.categories ?? [], 12);
  const species = parseSpeciesList(input.species);

  if (commercialName.length < 3) return { error: 'El nombre comercial es obligatorio.' };
  if (!isMarketVendorType(vendorType)) return { error: 'El tipo de comercio no es válido.' };
  if (description.length < 12) return { error: 'Describe el comercio con al menos 12 caracteres.' };
  if (city.length < 2) return { error: 'La ciudad es obligatoria.' };
  if (!NIT_RE.test(nit)) return { error: 'El NIT no es válido.' };
  if (contactName.length < 3) return { error: 'El nombre de contacto es obligatorio.' };
  if (!EMAIL_RE.test(contactEmail)) return { error: 'El correo de contacto no es válido.' };
  if (!PHONE_RE.test(contactPhone)) return { error: 'El teléfono de contacto no es válido.' };
  if (address.length < 5) return { error: 'La dirección comercial es obligatoria.' };
  if (!categories) return { error: 'Las categorías del proveedor no son válidas.' };
  if (!species) return { error: 'Selecciona al menos una especie compatible.' };

  return {
    commercialName,
    vendorType,
    description,
    city,
    neighborhood,
    specialty,
    nit,
    contactName,
    contactEmail,
    contactPhone,
    address,
    categories,
    species,
  };
}

export function validateProductInput(
  input: Record<string, unknown>,
  ownerIds: readonly string[] = []
): MarketProductInput | { error: string } {
  const name = sanitizeMarketText(input.name, 140);
  const description = sanitizeMarketText(input.description, 2000);
  const categoryId = sanitizeMarketText(input.categoryId, 128);
  const subcategory = sanitizeMarketText(input.subcategory, 80);
  const brand = sanitizeMarketText(input.brand, 80);
  const priceCop = validatePriceCop(input.priceCop);
  const stock = validateStock(input.stock);
  const species = parseSpeciesList(input.species);
  const photoUrls = validatePhotoUrls(input.photoUrls, ownerIds);

  if (name.length < 3) return { error: 'El nombre del producto es obligatorio.' };
  if (description.length < 12) return { error: 'La descripción del producto es demasiado corta.' };
  if (!isMarketId(categoryId)) return { error: 'La categoría del producto no es válida.' };
  if (brand.length < 1) return { error: 'La marca es obligatoria.' };
  if (priceCop == null) return { error: 'El precio debe ser un entero en COP dentro del rango permitido.' };
  if (stock == null) return { error: 'Las existencias deben ser un entero entre 0 y 999999.' };
  if (!species) return { error: 'Selecciona las especies compatibles.' };
  if (!photoUrls) return { error: 'Las fotografías del producto no son válidas.' };

  return {
    name,
    description,
    photoUrls,
    categoryId,
    subcategory,
    brand,
    priceCop,
    stock,
    species,
    featured: input.featured === true,
    publicationIntent: input.publicationIntent === 'borrador' ? 'borrador' : 'publicar',
  };
}

export function validateServiceInput(input: Record<string, unknown>): MarketServiceInput | { error: string } {
  const name = sanitizeMarketText(input.name, 140);
  const description = sanitizeMarketText(input.description, 2000);
  const categoryId = sanitizeMarketText(input.categoryId, 128);
  const durationLabel = sanitizeMarketText(input.durationLabel, 80);
  const priceCop = validatePriceCop(input.priceCop);
  const species = parseSpeciesList(input.species);
  if (name.length < 3) return { error: 'El nombre del servicio es obligatorio.' };
  if (description.length < 12) return { error: 'La descripción del servicio es demasiado corta.' };
  if (!isMarketId(categoryId)) return { error: 'La categoría del servicio no es válida.' };
  if (priceCop == null) return { error: 'El precio del servicio debe ser un entero en COP dentro del rango permitido.' };
  if (!species) return { error: 'Selecciona las especies compatibles.' };
  return {
    name,
    description,
    categoryId,
    priceCop,
    durationLabel,
    species,
    publicationIntent: input.publicationIntent === 'borrador' ? 'borrador' : 'publicar',
  };
}

export function detectImageMime(buffer: Buffer): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'image/png';
  }
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function validateUploadedPhoto(params: {
  buffer: Buffer;
  declaredMime: string;
  fileName: string;
}): { mime: 'image/jpeg' | 'image/png' | 'image/webp'; extension: string } | { error: string } {
  const fileName = sanitizeMarketText(params.fileName, 160);
  if (!fileName || fileName.includes('..') || /[\\/]/.test(fileName)) {
    return { error: 'El nombre del archivo no es válido.' };
  }
  if (params.buffer.length <= 0 || params.buffer.length > MARKET_PHOTO_MAX_BYTES) {
    return { error: 'La fotografía debe pesar entre 1 byte y 2 MB.' };
  }
  const detected = detectImageMime(params.buffer);
  if (!detected) return { error: 'Solo se admiten imágenes JPEG, PNG o WebP.' };
  if (params.declaredMime && params.declaredMime !== detected && params.declaredMime !== 'application/octet-stream') {
    return { error: 'El tipo de archivo no coincide con el contenido.' };
  }
  const extension = detected === 'image/jpeg' ? 'jpg' : detected === 'image/png' ? 'png' : 'webp';
  return { mime: detected, extension };
}

export function validateBrandInput(input: Record<string, unknown>): {
  name: string;
  slug: string;
  active: boolean;
} | { error: string } {
  const name = sanitizeMarketText(input.name, 80);
  const slug = sanitizeMarketText(input.slug, 80).toLowerCase() || slugifyMarketName(name);
  if (name.length < 2) return { error: 'El nombre de la marca es obligatorio.' };
  if (!SLUG_RE.test(slug)) return { error: 'El slug de la marca no es válido.' };
  return { name, slug, active: input.active !== false };
}

export function isReturnStatus(value: unknown): value is MarketReturnStatus {
  return typeof value === 'string' && (MARKET_RETURN_STATUSES as readonly string[]).includes(value);
}

export function slugifyMarketName(name: string): string {
  return sanitizeMarketText(name, 80)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
