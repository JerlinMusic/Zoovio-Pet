import type {
  MarketAuditLogRecord,
  MarketCartQuote,
  MarketCartRecord,
  MarketCategoryRecord,
  MarketOrderRecord,
  MarketPaymentRecord,
  MarketProductRecord,
  MarketPromotionRecord,
  MarketProviderPublic,
  MarketProviderRecord,
  MarketServiceRecord,
  MarketShipmentRecord,
} from './types.ts';

export interface MarketOrderBundle {
  order: MarketOrderRecord;
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
}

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

export async function fetchMarketCart(getIdToken: MarketApiOptions['getIdToken']): Promise<{
  cart: MarketCartRecord;
  quote: MarketCartQuote | null;
  quoteError: string;
}> {
  return parseJson(await fetch('/api/market/cart', { headers: await authHeaders(getIdToken, false) }));
}

export async function addMarketCartItem(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  quantity = 1
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote | null }> {
  return parseJson(
    await fetch('/api/market/cart/items', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ productId, quantity }),
    })
  );
}

export async function updateMarketCartItem(
  getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  quantity: number
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote | null }> {
  return parseJson(
    await fetch(`/api/market/cart/items/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ quantity }),
    })
  );
}

export async function applyMarketCoupon(
  getIdToken: MarketApiOptions['getIdToken'],
  couponCode: string
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote }> {
  return parseJson(
    await fetch('/api/market/cart/coupon', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ couponCode }),
    })
  );
}

export async function checkoutMarketCart(
  getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketOrderBundle & { quote: MarketCartQuote; replayed: boolean }> {
  return parseJson(
    await fetch('/api/market/checkout', {
      method: 'POST',
      headers: {
        ...(await authHeaders(getIdToken)),
        'Idempotency-Key': String(payload.idempotencyKey || ''),
      },
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchBuyerMarketOrders(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketOrderBundle[]> {
  const data = await parseJson<{ orders: MarketOrderBundle[] }>(
    await fetch('/api/market/orders', { headers: await authHeaders(getIdToken, false) })
  );
  return data.orders || [];
}

export async function cancelBuyerMarketOrder(
  getIdToken: MarketApiOptions['getIdToken'],
  orderId: string
): Promise<void> {
  await parseJson(
    await fetch(`/api/market/orders/${encodeURIComponent(orderId)}/cancel`, {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({}),
    })
  );
}

export async function initMarketPayment(
  getIdToken: MarketApiOptions['getIdToken'],
  orderId: string,
  amountCop: number
): Promise<{
  payment: MarketPaymentRecord;
  checkout: { status: string; mode: string; message: string; checkoutUrl: string; requiredEnv: string[] };
}> {
  return parseJson(
    await fetch('/api/market/payments/init', {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify({ orderId, amountCop }),
    })
  );
}

export async function fetchProviderMarketOrders(getIdToken: MarketApiOptions['getIdToken']): Promise<{
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
  stats: { ordersCount: number; paidCount: number; merchandiseCop: number; commissionCop: number; payoutCop: number; pendingCount: number };
}> {
  return parseJson(await fetch('/api/market/provider/orders', { headers: await authHeaders(getIdToken, false) }));
}

export async function updateProviderSuborder(
  getIdToken: MarketApiOptions['getIdToken'],
  suborderId: string,
  payload: { status: string; carrier?: string; trackingCode?: string }
): Promise<void> {
  await parseJson(
    await fetch(`/api/market/provider/orders/${encodeURIComponent(suborderId)}`, {
      method: 'PATCH',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchAdminMarketOrders(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketOrderRecord[]> {
  const data = await parseJson<{ orders: MarketOrderRecord[] }>(
    await fetch('/api/market/admin/orders', { headers: await authHeaders(getIdToken, false) })
  );
  return data.orders || [];
}

export async function fetchAdminMarketPayments(getIdToken: MarketApiOptions['getIdToken']): Promise<{
  payments: MarketPaymentRecord[];
  settlements: Array<Record<string, unknown>>;
  gateway: { provider: string; configured: boolean; requiredEnv: string[] };
}> {
  return parseJson(await fetch('/api/market/admin/payments', { headers: await authHeaders(getIdToken, false) }));
}

export async function postMarketAi<T>(
  getIdToken: MarketApiOptions['getIdToken'],
  path: string,
  payload: Record<string, unknown>
): Promise<T> {
  return parseJson<T>(
    await fetch(`/api/market/ai/${path}`, {
      method: 'POST',
      headers: await authHeaders(getIdToken),
      body: JSON.stringify(payload),
    })
  );
}

export async function fetchAdminMarketPromotions(getIdToken: MarketApiOptions['getIdToken']): Promise<MarketPromotionRecord[]> {
  const data = await parseJson<{ promotions: MarketPromotionRecord[] }>(
    await fetch('/api/market/admin/promotions', { headers: await authHeaders(getIdToken, false) })
  );
  return data.promotions || [];
}
