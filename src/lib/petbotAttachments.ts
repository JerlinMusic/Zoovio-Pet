import type { PetBotRoleMode } from './petbot';

export const PETBOT_MAX_ATTACHMENT_BYTES = 2 * 1024 * 1024;
export const PETBOT_MAX_CATALOG_ROWS = 50;

export const CLINICAL_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

export const STORE_CATALOG_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/csv',
  'text/tab-separated-values',
  'text/plain',
  'text/markdown',
  'application/json',
]);

export interface PetBotCatalogImportItem {
  id: string;
  name: string;
  description: string;
  categoryId: string;
  brand: string;
  priceCop: number;
  stock: number;
  species: Array<'perro' | 'gato' | 'aves' | 'pequenos' | 'todos'>;
  selected: boolean;
  warnings: string[];
  isDuplicate: boolean;
}

export interface PetBotAttachmentPreview {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  purpose: 'clinical' | 'catalog';
  canAnalyzeRemotely: boolean;
  isStructuredLocalCatalog: boolean;
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getAcceptedMimeString(roleMode: PetBotRoleMode): string {
  if (roleMode === 'store') {
    return 'image/jpeg,image/png,image/webp,application/pdf,text/csv,text/tab-separated-values,text/plain,text/markdown,application/json,.csv,.tsv,.txt,.md,.json';
  }
  return 'image/jpeg,image/png,image/webp,application/pdf';
}

export function inferMimeTypeFromFile(file: { name: string; type?: string }): string {
  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType) return rawType;
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.csv')) return 'text/csv';
  if (lowerName.endsWith('.tsv')) return 'text/tab-separated-values';
  if (lowerName.endsWith('.md')) return 'text/markdown';
  if (lowerName.endsWith('.txt')) return 'text/plain';
  if (lowerName.endsWith('.json')) return 'application/json';
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lowerName.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  return '';
}

export function validatePetBotAttachment(
  file: { name: string; type?: string; size: number },
  roleMode: PetBotRoleMode
): { ok: true; preview: PetBotAttachmentPreview } | { ok: false; error: string } {
  const mimeType = inferMimeTypeFromFile(file);
  if (!mimeType) {
    return { ok: false, error: 'No pudimos identificar el formato del archivo. Usa JPG, PNG, WEBP o PDF.' };
  }

  // Honest handling of binary Office formats (DOCX/XLSX) since no OOXML parser dependency is installed yet
  if (
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ) {
    return {
      ok: false,
      error:
        roleMode === 'store'
          ? 'La lectura directa de DOCX/XLSX requiere librerías aún no habilitadas. Exporta la hoja como CSV, TSV, JSON o PDF para procesarla ahora.'
          : 'La lectura directa de DOCX/XLSX aún no está habilitada. Exporta el documento a PDF o imagen (JPG, PNG, WEBP) para analizarlo con OCR.',
    };
  }

  const allowed = roleMode === 'store' ? STORE_CATALOG_ALLOWED_MIMES : CLINICAL_ALLOWED_MIMES;
  if (!allowed.has(mimeType)) {
    return {
      ok: false,
      error:
        roleMode === 'store'
          ? 'Formato no admitido. Para catálogo puedes subir CSV, TSV, TXT, MD, JSON, PDF o imagen (JPG, PNG, WEBP).'
          : 'Formato no admitido. Usa una imagen (JPG, PNG, WEBP) o un documento PDF.',
    };
  }

  if (file.size <= 0) {
    return { ok: false, error: 'El archivo está vacío.' };
  }

  if (file.size > PETBOT_MAX_ATTACHMENT_BYTES) {
    return { ok: false, error: 'El archivo supera el límite máximo permitido de 2 MB.' };
  }

  const isStructuredLocalCatalog =
    roleMode === 'store' &&
    (mimeType === 'text/csv' ||
      mimeType === 'text/tab-separated-values' ||
      mimeType === 'text/plain' ||
      mimeType === 'text/markdown' ||
      mimeType === 'application/json');

  return {
    ok: true,
    preview: {
      fileName: file.name.slice(0, 150),
      mimeType,
      sizeBytes: file.size,
      purpose: roleMode === 'store' ? 'catalog' : 'clinical',
      canAnalyzeRemotely: !isStructuredLocalCatalog,
      isStructuredLocalCatalog,
    },
  };
}

function splitDelimitedLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

function sanitizeCell(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  return String(raw)
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function resolveCategoryId(
  rawCategory: string,
  availableCategories: Array<{ id: string; name: string }>
): string {
  const norm = normalize(rawCategory);
  if (norm) {
    const match = availableCategories.find(
      (c) => normalize(c.id) === norm || normalize(c.name) === norm || normalize(c.name).includes(norm)
    );
    if (match) return match.id;
    if (/alimento|comida|snack|concentrado/.test(norm)) return 'alimentacion';
    if (/higiene|aseo|shampoo|arena/.test(norm)) return 'higiene';
    if (/juguete|pelota|mordedor/.test(norm)) return 'juguetes';
    if (/bienestar|vitamina|suplemento/.test(norm)) return 'bienestar';
    if (/accesor|collar|correa|cama|ropa/.test(norm)) return 'accesorios';
  }
  return availableCategories[0]?.id || 'alimentacion';
}

function resolveSpeciesList(raw: string): Array<'perro' | 'gato' | 'aves' | 'pequenos' | 'todos'> {
  const norm = normalize(raw);
  const found: Array<'perro' | 'gato' | 'aves' | 'pequenos' | 'todos'> = [];
  if (/perro|canin/.test(norm)) found.push('perro');
  if (/gato|felin/.test(norm)) found.push('gato');
  if (/\bave|pajaro/.test(norm)) found.push('aves');
  if (/pequen|roedor|conejo|hamster/.test(norm)) found.push('pequenos');
  if (/todos|todas/.test(norm)) found.push('todos');
  return found.length > 0 ? found : ['perro'];
}

function buildItem(
  raw: {
    name: string;
    description?: string;
    category?: string;
    brand?: string;
    price?: string | number;
    stock?: string | number;
    species?: string;
  },
  index: number,
  existingNameSet: Set<string>,
  seenInBatch: Set<string>,
  availableCategories: Array<{ id: string; name: string }>
): PetBotCatalogImportItem | null {
  const name = sanitizeCell(raw.name, 120);
  if (!name || name.length < 2) return null;

  const description = sanitizeCell(raw.description || '', 600);
  const brand = sanitizeCell(raw.brand || '', 80);
  const rawPrice = String(raw.price ?? '').replace(/[^0-9.,]/g, '').replace(/[.,](?=\d{3}\b)/g, '');
  const numericPrice = Math.round(Number(rawPrice.replace(',', '.')) || 0);
  const rawStock = String(raw.stock ?? '').replace(/[^0-9]/g, '');
  const numericStock = rawStock === '' ? 0 : Math.max(0, Math.min(99999, Number(rawStock)));

  const key = normalize(name);
  const isDuplicate = existingNameSet.has(key) || seenInBatch.has(key);
  seenInBatch.add(key);

  const warnings: string[] = [];
  if (isDuplicate) warnings.push('Posible duplicado en tu catálogo');
  if (numericPrice <= 0) warnings.push('Falta precio válido');
  if (!description || description.length < 10) warnings.push('Descripción corta o vacía');
  if (rawStock === '') warnings.push('Sin stock especificado (quedará en 0)');

  return {
    id: `cat_imp_${index}_${key.slice(0, 12).replace(/[^a-z0-9]/g, '')}`,
    name,
    description: description || `${name} disponible en Zoovio Market.`,
    categoryId: resolveCategoryId(raw.category || '', availableCategories),
    brand,
    priceCop: numericPrice > 0 ? numericPrice : 0,
    stock: numericStock,
    species: resolveSpeciesList(raw.species || ''),
    selected: !isDuplicate && numericPrice > 0,
    warnings,
    isDuplicate,
  };
}

export function parseStoreCatalogText(
  content: string,
  mimeType: string,
  existingProductNames: string[],
  availableCategories: Array<{ id: string; name: string }> = [
    { id: 'alimentacion', name: 'Alimentación' },
    { id: 'higiene', name: 'Higiene y cuidado' },
    { id: 'accesorios', name: 'Accesorios' },
    { id: 'juguetes', name: 'Juguetes' },
    { id: 'bienestar', name: 'Bienestar' },
  ]
): { items: PetBotCatalogImportItem[]; warnings: string[] } {
  const existingSet = new Set(existingProductNames.map((n) => normalize(n)).filter(Boolean));
  const seenInBatch = new Set<string>();
  const globalWarnings: string[] = [];
  const items: PetBotCatalogImportItem[] = [];

  if (mimeType === 'application/json') {
    try {
      const parsed = JSON.parse(content) as unknown;
      const rows = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { products?: unknown[] }).products)
        ? (parsed as { products: unknown[] }).products
        : [];
      for (let i = 0; i < Math.min(rows.length, PETBOT_MAX_CATALOG_ROWS); i += 1) {
        const row = rows[i] as Record<string, unknown>;
        if (!row || typeof row !== 'object') continue;
        const item = buildItem(
          {
            name: String(row.name || row.nombre || ''),
            description: String(row.description || row.descripcion || ''),
            category: String(row.category || row.categoria || row.categoryId || ''),
            brand: String(row.brand || row.marca || ''),
            price: (row.priceCop ?? row.price ?? row.precio ?? '') as string | number,
            stock: (row.stock ?? row.cantidad ?? row.unidades ?? '') as string | number,
            species: String(row.species || row.especie || ''),
          },
          i,
          existingSet,
          seenInBatch,
          availableCategories
        );
        if (item) items.push(item);
      }
      if (rows.length > PETBOT_MAX_CATALOG_ROWS) {
        globalWarnings.push(`Se limitó la vista previa a los primeros ${PETBOT_MAX_CATALOG_ROWS} productos.`);
      }
    } catch {
      globalWarnings.push('El archivo JSON no es válido. Revisa comillas y llaves.');
    }
    return { items, warnings: globalWarnings };
  }

  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { items: [], warnings: ['El archivo está vacío.'] };
  }

  const firstLine = lines[0];
  const delimiter = firstLine.includes(';') ? ';' : firstLine.includes('\t') ? '\t' : ',';
  const firstCells = splitDelimitedLine(firstLine, delimiter).map(normalize);
  const looksLikeHeader = firstCells.some((c) =>
    ['nombre', 'name', 'producto', 'precio', 'price', 'pricecop', 'stock', 'cantidad', 'categoria'].includes(c)
  );

  const startIdx = looksLikeHeader ? 1 : 0;
  const colIndex = (aliases: string[], fallbackIdx: number) => {
    if (!looksLikeHeader) return fallbackIdx;
    const found = firstCells.findIndex((c) => aliases.some((a) => c.includes(a)));
    return found >= 0 ? found : -1;
  };

  const nameIdx = colIndex(['nombre', 'name', 'producto', 'title'], 0);
  const priceIdx = colIndex(['precio', 'price', 'valor', 'cop'], 1);
  const stockIdx = colIndex(['stock', 'cantidad', 'unidades', 'und', 'inventario'], 2);
  const catIdx = colIndex(['categoria', 'category'], 3);
  const descIdx = colIndex(['descripcion', 'description', 'detalle'], 4);
  const brandIdx = colIndex(['marca', 'brand'], 5);
  const speciesIdx = colIndex(['especie', 'species'], 6);

  const maxLines = Math.min(lines.length, startIdx + PETBOT_MAX_CATALOG_ROWS);
  for (let i = startIdx; i < maxLines; i += 1) {
    const cells = splitDelimitedLine(lines[i], delimiter);
    const getCell = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx] : '');
    const item = buildItem(
      {
        name: getCell(nameIdx),
        price: getCell(priceIdx),
        stock: getCell(stockIdx),
        category: getCell(catIdx),
        description: getCell(descIdx),
        brand: getCell(brandIdx),
        species: getCell(speciesIdx),
      },
      i,
      existingSet,
      seenInBatch,
      availableCategories
    );
    if (item) items.push(item);
  }

  if (lines.length > maxLines) {
    globalWarnings.push(`Se limitó la vista previa a las primeras ${PETBOT_MAX_CATALOG_ROWS} filas.`);
  }
  return { items, warnings: globalWarnings };
}
