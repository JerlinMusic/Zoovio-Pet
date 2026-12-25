import type {
  MarketAuditLogRecord,
  MarketCategoryRecord,
  MarketProductRecord,
  MarketProviderPublic,
  MarketProviderRecord,
  MarketServiceRecord,
} from './types.ts';

export interface MarketApiOptions {
  getIdToken?: () => Promise<string | undefined | null>;
}

async function authHeaders(getIdToken?: MarketApiOptions['getIdToken'], json = true): Promise<HeadersInit> {
  const headers: Record<string, string> = {};
  if (json) headers['Content-Type'] = 'application/json';
  const token = getIdToken ? await getIdToken() : undefined;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function parseJson<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error || `Error ${response.status}`);
  }
  return data;
}

export async function fetchMarketCategories(): Promise<MarketCategoryRecord[]> {
  const data = await parseJson<{ categories: MarketCategoryRecord[] }>(await fetch('/api/market/categories'));
  return data.categories || [];
}

export async function fetchMarketProducts(params: Record<string, string | number | boolean | undefined> = {}): Promise<{
  products: MarketProductRecord[];
  providers: MarketProviderPublic[];
  brands: string[];
}> {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === '' || value === false) continue;
    search.set(key, String(value));
  }
  const suffix = search.toString() ? `?${search.toString()}` : '';
  return parseJson(await fetch(`/api/market/products${suffix}`));
}

export async function fetchMarketProductDetail(productId: string): Promise<{
  product: MarketProductRecord;
  provider: MarketProviderPublic | null;
  related: MarketProductRecord[];
}> {
  return parseJson(await fetch(`/api/market/products/${encodeURIComponent(productId)}`));
}

export async function fetchMyMarketProvider(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProviderRecord | null> {
  const data = await parseJson<{ provider: MarketProviderRecord | null }>(
    await fetch('/api/market/providers/me', { headers: await authHeaders(getIdToken, false) })
  );
  return data.provider;
}

export async function applyAsMarketProvider(
  getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketProviderRecord> {
  const data = await parseJson<{ provider: MarketProviderRecord }>(
    await fetch('/api/market/providers/apply', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
  return data.provider;
}

export async function updateMyMarketProvider(
  getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketProviderRecord> {
  const data = await parseJson<{ provider: MarketProviderRecord }>(
    await fetch('/api/market/providers/me', {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
  return data.provider;
}

export async function fetchProviderProducts(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProductRecord[]> {
  const data = await parseJson<{ products: MarketProductRecord[] }>(
    await fetch('/api/market/provider/products', { headers: await authHeaders(getIdToken, false) })
  );
  return data.products || [];
}

export async function createProviderProduct(
  getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketProductRecord> {
  const data = await parseJson<{ product: MarketProductRecord }>(
    await fetch('/api/market/provider/products', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
  return data.product;
}

export async function updateProviderProduct(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  payload: Record<string, unknown>
): Promise<MarketProductRecord> {
  const data = await parseJson<{ product: MarketProductRecord }>(
    await fetch(`/api/market/provider/products/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
  return data.product;
}

export async function updateProviderStock(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  stock: number
): Promise<MarketProductRecord> {
  const data = await parseJson<{ product: MarketProductRecord }>(
    await fetch(`/api/market/provider/products/${encodeURIComponent(productId)}/stock`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ stock }),
    })
  );
  return data.product;
}

export async function uploadProviderProductPhoto(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  file: File
): Promise<MarketProductRecord> {
  const form = new FormData();
  form.append('photo', file);
  const data = await parseJson<{ product: MarketProductRecord }>(
    await fetch(`/api/market/provider/products/${encodeURIComponent(productId)}/photos`, {
      method: 'POST',
      headers: await authHeaders(getIdToken, false),
      body: form,
    })
  );
  return data.product;
}

export async function setProviderProductPublication(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  action: 'borrador' | 'publicar' | 'pausar'
): Promise<MarketProductRecord> {
  const data = await parseJson<{ product: MarketProductRecord }>(
    await fetch(`/api/market/provider/products/${encodeURIComponent(productId)}/publication`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ action }),
    })
  );
  return data.product;
}

export async function fetchProviderServices(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketServiceRecord[]> {
  const data = await parseJson<{ services: MarketServiceRecord[] }>(
    await fetch('/api/market/provider/services', { headers: await authHeaders(getIdToken, false) })
  );
  return data.services || [];
}

export async function createProviderService(
  getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketServiceRecord> {
  const data = await parseJson<{ service: MarketServiceRecord }>(
    await fetch('/api/market/provider/services', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
  return data.service;
}

export async function updateProviderService(
  getIdToken: MarketApiOptions['getIdToken'],
  serviceId: string,
  payload: Record<string, unknown>
): Promise<MarketServiceRecord> {
  const data = await parseJson<{ service: MarketServiceRecord }>(
    await fetch(`/api/market/provider/services/${encodeURIComponent(serviceId)}`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
  return data.service;
}

export async function setProviderServicePublication(
  getIdToken: MarketApiOptions['getIdToken'],
  serviceId: string,
  action: 'borrador' | 'publicar' | 'pausar'
): Promise<MarketServiceRecord> {
  const data = await parseJson<{ service: MarketServiceRecord }>(
    await fetch(`/api/market/provider/services/${encodeURIComponent(serviceId)}/publication`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ action }),
    })
  );
  return data.service;
}

export async function fetchAdminMarketProviders(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProviderRecord[]> {
  const data = await parseJson<{ providers: MarketProviderRecord[] }>(
    await fetch('/api/market/admin/providers', { headers: await authHeaders(getIdToken, false) })
  );
  return data.providers || [];
}

export async function decideAdminMarketProvider(
  getIdToken: MarketApiOptions['getIdToken'],
  providerId: string,
  status: string,
  reviewNotes: string
): Promise<void> {
  await parseJson(
    await fetch(`/api/market/admin/providers/${encodeURIComponent(providerId)}/decision`, {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ status, reviewNotes }),
    })
  );
}

export async function fetchAdminMarketProducts(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProductRecord[]> {
  const data = await parseJson<{ products: MarketProductRecord[] }>(
    await fetch('/api/market/admin/products', { headers: await authHeaders(getIdToken, false) })
  );
  return data.products || [];
}

export async function decideAdminMarketProduct(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  publicationStatus: string,
  featured: boolean,
  reviewNotes: string
): Promise<void> {
  await parseJson(
    await fetch(`/api/market/admin/products/${encodeURIComponent(productId)}/decision`, {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ publicationStatus, featured, reviewNotes }),
    })
  );
}

export async function fetchAdminMarketCategories(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketCategoryRecord[]> {
  const data = await parseJson<{ categories: MarketCategoryRecord[] }>(
    await fetch('/api/market/admin/categories', { headers: await authHeaders(getIdToken, false) })
  );
  return data.categories || [];
}

export async function saveAdminMarketCategory(
  getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<void> {
  await parseJson(
    await fetch('/api/market/admin/categories', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
}

export async function seedAdminMarketCategories(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketCategoryRecord[]> {
  const data = await parseJson<{ categories: MarketCategoryRecord[] }>(
    await fetch('/api/market/admin/categories/seed', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({}),
    })
  );
  return data.categories || [];
}

export async function fetchAdminMarketAuditLogs(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketAuditLogRecord[]> {
  const data = await parseJson<{ logs: MarketAuditLogRecord[] }>(
    await fetch('/api/market/admin/audit-logs', { headers: await authHeaders(getIdToken, false) })
  );
  return data.logs || [];
}
