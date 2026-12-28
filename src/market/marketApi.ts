import type {
  InvoiceDto,
  MarketAdminStats,
  MarketAuditLogRecord,
  MarketBrandRecord,
  MarketCartQuote,
  MarketCartRecord,
  MarketCategoryRecord,
  MarketInventoryRecord,
  MarketOrderRecord,
  MarketPaymentRecord,
  MarketProductPublic,
  MarketProductRecord,
  MarketPromotionRecord,
  MarketProviderPublic,
  MarketProviderRecord,
  MarketReturnRecord,
  MarketServiceRecord,
  MarketShipmentRecord,
} from './types.ts';
import type { MarketSuggestion } from './predictiveSearch.ts';
import {
  clientAddMarketCartItem,
  clientAdjustAdminMarketInventory,
  clientAnnulInvoice,
  clientApplyAsMarketProvider,
  clientApplyMarketCoupon,
  clientCancelBuyerMarketOrder,
  clientCheckoutMarketCart,
  clientConfirmMarketReminder,
  clientCreateAdminMarketPromotion,
  clientCreateMarketSubscription,
  clientCreateProviderProduct,
  clientCreateProviderService,
  clientDecideAdminMarketProduct,
  clientDecideAdminMarketProvider,
  clientDecideAdminMarketReturn,
  clientFetchAdminMarketAnalytics,
  clientFetchAdminMarketAuditLogs,
  clientFetchAdminMarketBrands,
  clientFetchAdminMarketCategories,
  clientFetchAdminMarketInventory,
  clientFetchAdminMarketOrderDetail,
  clientFetchAdminMarketOrders,
  clientFetchAdminMarketPayments,
  clientFetchAdminMarketProducts,
  clientFetchAdminMarketPromotions,
  clientFetchAdminMarketProviders,
  clientFetchAdminMarketReturns,
  clientFetchAdminMarketStats,
  clientFetchAdminTrustAlerts,
  clientFetchBuyerMarketOrders,
  clientFetchClinicInvoices,
  clientFetchMarketCart,
  clientFetchMarketCategories,
  clientFetchMarketNotifications,
  clientFetchMarketProductDetail,
  clientFetchMarketProducts,
  clientFetchMarketRewards,
  clientFetchMarketSubscriptions,
  clientFetchMarketSuggestions,
  clientFetchMyInvoices,
  clientFetchMyMarketProvider,
  clientFetchProviderAnalytics,
  clientFetchProviderInvoices,
  clientFetchProviderMarketOrders,
  clientFetchProviderProducts,
  clientFetchProviderServices,
  clientFetchProviderShippingConfig,
  clientInitMarketPayment,
  clientIssueClinicInvoice,
  clientIssueStoreInvoice,
  clientMarkInvoicePaid,
  clientModerateAdminMarketProduct,
  clientModerateAdminTrustTarget,
  clientPatchMarketSubscription,
  clientRedeemMarketReward,
  clientRefundAdminMarketPayment,
  clientRequestMarketReturn,
  clientResolveAdminTrustAlert,
  clientSaveAdminMarketBrand,
  clientSaveAdminMarketCategory,
  clientSaveProviderShippingConfig,
  clientSeedAdminMarketCategories,
  clientSetProviderProductPublication,
  clientSetProviderServicePublication,
  clientSkipMarketReminder,
  clientSubscribeAdminMarketProviders,
  clientUpdateAdminMarketPromotion,
  clientUpdateMarketCartItem,
  clientUpdateMyMarketProvider,
  clientUpdateProviderProduct,
  clientUpdateProviderService,
  clientUpdateProviderStock,
  clientUpdateProviderSuborder,
  clientUploadProviderProductPhoto,
} from './clientFirestoreStore.ts';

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

// =============================================================================
// Public Catalog (Firebase Client SDK + Firestore Security Rules)
// =============================================================================

export async function fetchMarketCategories(): Promise<MarketCategoryRecord[]> {
  return clientFetchMarketCategories();
}

export async function fetchMarketProducts(params: Record<string, string | number | boolean | undefined> = {}): Promise<{
  products: MarketProductPublic[];
  providers: MarketProviderPublic[];
  brands: string[];
}> {
  return clientFetchMarketProducts(params);
}

export async function fetchMarketProductDetail(productId: string): Promise<{
  product: MarketProductPublic;
  provider: MarketProviderPublic | null;
  related: MarketProductPublic[];
}> {
  return clientFetchMarketProductDetail(productId);
}

export async function fetchMarketSuggestions(query: string): Promise<MarketSuggestion[]> {
  return clientFetchMarketSuggestions(query);
}

// =============================================================================
// Provider / Store
// =============================================================================

export async function fetchMyMarketProvider(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProviderRecord | null> {
  return clientFetchMyMarketProvider();
}

export async function applyAsMarketProvider(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketProviderRecord> {
  return clientApplyAsMarketProvider(payload);
}

export async function updateMyMarketProvider(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketProviderRecord> {
  return clientUpdateMyMarketProvider(payload);
}

export async function fetchProviderProducts(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProductRecord[]> {
  return clientFetchProviderProducts();
}

export async function createProviderProduct(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketProductRecord> {
  return clientCreateProviderProduct(payload);
}

export async function updateProviderProduct(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  payload: Record<string, unknown>
): Promise<MarketProductRecord> {
  return clientUpdateProviderProduct(productId, payload);
}

export async function updateProviderStock(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  stock: number
): Promise<MarketProductRecord> {
  return clientUpdateProviderStock(productId, stock);
}

export async function uploadProviderProductPhoto(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  file: File
): Promise<MarketProductRecord> {
  return clientUploadProviderProductPhoto(productId, file);
}

export async function setProviderProductPublication(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  action: 'borrador' | 'publicar' | 'pausar'
): Promise<MarketProductRecord> {
  return clientSetProviderProductPublication(productId, action);
}

export async function fetchProviderServices(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketServiceRecord[]> {
  return clientFetchProviderServices();
}

export async function createProviderService(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketServiceRecord> {
  return clientCreateProviderService(payload);
}

export async function updateProviderService(
  _getIdToken: MarketApiOptions['getIdToken'],
  serviceId: string,
  payload: Record<string, unknown>
): Promise<MarketServiceRecord> {
  return clientUpdateProviderService(serviceId, payload);
}

export async function setProviderServicePublication(
  _getIdToken: MarketApiOptions['getIdToken'],
  serviceId: string,
  action: 'borrador' | 'publicar' | 'pausar'
): Promise<MarketServiceRecord> {
  return clientSetProviderServicePublication(serviceId, action);
}

export async function fetchProviderMarketOrders(_getIdToken: MarketApiOptions['getIdToken']): Promise<{
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
  stats: { ordersCount: number; paidCount: number; merchandiseCop: number; commissionCop: number; payoutCop: number; pendingCount: number };
}> {
  return clientFetchProviderMarketOrders();
}

export async function updateProviderSuborder(
  _getIdToken: MarketApiOptions['getIdToken'],
  suborderId: string,
  payload: { status: string; carrier?: string; trackingCode?: string }
): Promise<void> {
  return clientUpdateProviderSuborder(suborderId, payload);
}

export async function fetchProviderShippingConfig(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchProviderShippingConfig();
}

export async function saveProviderShippingConfig(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
) {
  return clientSaveProviderShippingConfig(payload);
}

export async function fetchProviderAnalytics(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchProviderAnalytics();
}

// =============================================================================
// Cart, Checkout & Buyer Orders
// =============================================================================

export async function fetchMarketCart(_getIdToken: MarketApiOptions['getIdToken']): Promise<{
  cart: MarketCartRecord;
  quote: MarketCartQuote | null;
  quoteError: string;
}> {
  return clientFetchMarketCart();
}

export async function addMarketCartItem(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  quantity = 1
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote | null }> {
  return clientAddMarketCartItem(productId, quantity);
}

export async function updateMarketCartItem(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  quantity: number
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote | null }> {
  return clientUpdateMarketCartItem(productId, quantity);
}

export async function applyMarketCoupon(
  _getIdToken: MarketApiOptions['getIdToken'],
  couponCode: string
): Promise<{ cart: MarketCartRecord; quote: MarketCartQuote }> {
  return clientApplyMarketCoupon(couponCode);
}

export async function checkoutMarketCart(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<MarketOrderBundle & { quote: MarketCartQuote; replayed: boolean }> {
  return clientCheckoutMarketCart(payload);
}

export async function fetchBuyerMarketOrders(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketOrderBundle[]> {
  return clientFetchBuyerMarketOrders();
}

export async function cancelBuyerMarketOrder(
  _getIdToken: MarketApiOptions['getIdToken'],
  orderId: string
): Promise<void> {
  return clientCancelBuyerMarketOrder(orderId);
}

export async function initMarketPayment(
  _getIdToken: MarketApiOptions['getIdToken'],
  orderId: string,
  amountCop: number
): Promise<{
  payment: MarketPaymentRecord;
  checkout: { status: string; mode: string; message: string; checkoutUrl: string; requiredEnv: string[] };
}> {
  return clientInitMarketPayment(orderId, amountCop);
}

// =============================================================================
// Admin Operations
// =============================================================================

export async function fetchAdminMarketProviders(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProviderRecord[]> {
  return clientFetchAdminMarketProviders();
}

export function subscribeAdminMarketProviders(
  onData: (providers: MarketProviderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  return clientSubscribeAdminMarketProviders(onData, onError);
}

export async function decideAdminMarketProvider(
  _getIdToken: MarketApiOptions['getIdToken'],
  providerId: string,
  status: string,
  reviewNotes: string
): Promise<void> {
  return clientDecideAdminMarketProvider(providerId, status, reviewNotes);
}

export async function fetchAdminMarketProducts(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketProductRecord[]> {
  return clientFetchAdminMarketProducts();
}

export async function decideAdminMarketProduct(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  publicationStatus: string,
  featured: boolean,
  reviewNotes: string
): Promise<void> {
  return clientDecideAdminMarketProduct(productId, publicationStatus, featured, reviewNotes);
}

export async function moderateAdminMarketProduct(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  payload: Record<string, unknown>
): Promise<void> {
  return clientModerateAdminMarketProduct(productId, payload);
}

export async function fetchAdminMarketCategories(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketCategoryRecord[]> {
  return clientFetchAdminMarketCategories();
}

export async function saveAdminMarketCategory(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<void> {
  return clientSaveAdminMarketCategory(payload);
}

export async function seedAdminMarketCategories(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketCategoryRecord[]> {
  return clientSeedAdminMarketCategories();
}

export async function fetchAdminMarketAuditLogs(
  _getIdToken: MarketApiOptions['getIdToken'],
  filters: Record<string, string | undefined> = {}
): Promise<MarketAuditLogRecord[]> {
  return clientFetchAdminMarketAuditLogs(filters);
}

export async function fetchAdminMarketOrders(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketOrderRecord[]> {
  return clientFetchAdminMarketOrders();
}

export async function fetchAdminMarketOrderDetail(
  _getIdToken: MarketApiOptions['getIdToken'],
  orderId: string
): Promise<MarketOrderBundle> {
  return clientFetchAdminMarketOrderDetail(orderId);
}

export async function fetchAdminMarketPayments(_getIdToken: MarketApiOptions['getIdToken']): Promise<{
  payments: MarketPaymentRecord[];
  settlements: Array<Record<string, unknown>>;
  gateway: { provider: string; configured: boolean; requiredEnv: string[] };
}> {
  return clientFetchAdminMarketPayments();
}

export async function fetchAdminMarketAnalytics(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchAdminMarketAnalytics();
}

export async function fetchAdminTrustAlerts(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchAdminTrustAlerts();
}

export async function resolveAdminTrustAlert(
  _getIdToken: MarketApiOptions['getIdToken'],
  alertId: string,
  notes: string
) {
  return clientResolveAdminTrustAlert(alertId, notes);
}

export async function moderateAdminTrustTarget(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: { action: 'pausar_producto' | 'suspender_proveedor'; targetId: string; notes?: string }
) {
  return clientModerateAdminTrustTarget(payload);
}

export async function fetchAdminMarketPromotions(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketPromotionRecord[]> {
  return clientFetchAdminMarketPromotions();
}

export async function createAdminMarketPromotion(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<void> {
  return clientCreateAdminMarketPromotion(payload);
}

export async function updateAdminMarketPromotion(
  _getIdToken: MarketApiOptions['getIdToken'],
  promotionId: string,
  payload: Record<string, unknown>
): Promise<void> {
  return clientUpdateAdminMarketPromotion(promotionId, payload);
}

export async function fetchAdminMarketBrands(_getIdToken: MarketApiOptions['getIdToken']): Promise<{
  brands: MarketBrandRecord[];
  derived: string[];
}> {
  return clientFetchAdminMarketBrands();
}

export async function saveAdminMarketBrand(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
): Promise<void> {
  return clientSaveAdminMarketBrand(payload);
}

export async function fetchAdminMarketInventory(_getIdToken: MarketApiOptions['getIdToken']): Promise<
  Array<MarketInventoryRecord & { productName: string; availability: 'agotado' | 'bajo' | 'disponible' }>
> {
  return clientFetchAdminMarketInventory();
}

export async function adjustAdminMarketInventory(
  _getIdToken: MarketApiOptions['getIdToken'],
  productId: string,
  stock: number
): Promise<void> {
  return clientAdjustAdminMarketInventory(productId, stock);
}

export async function fetchAdminMarketReturns(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketReturnRecord[]> {
  return clientFetchAdminMarketReturns();
}

export async function decideAdminMarketReturn(
  _getIdToken: MarketApiOptions['getIdToken'],
  returnId: string,
  status: string,
  reviewNotes: string
): Promise<void> {
  return clientDecideAdminMarketReturn(returnId, status, reviewNotes);
}

export async function refundAdminMarketPayment(
  _getIdToken: MarketApiOptions['getIdToken'],
  paymentId: string
): Promise<void> {
  return clientRefundAdminMarketPayment(paymentId);
}

export async function fetchAdminMarketStats(_getIdToken: MarketApiOptions['getIdToken']): Promise<MarketAdminStats> {
  return clientFetchAdminMarketStats();
}

// =============================================================================
// Growth: Subscriptions, Reminders, Rewards, Notifications & Returns
// =============================================================================

export async function fetchMarketSubscriptions(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchMarketSubscriptions();
}

export async function createMarketSubscription(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: Record<string, unknown>
) {
  return clientCreateMarketSubscription(payload);
}

export async function patchMarketSubscription(
  _getIdToken: MarketApiOptions['getIdToken'],
  subscriptionId: string,
  payload: Record<string, unknown>
) {
  return clientPatchMarketSubscription(subscriptionId, payload);
}

export async function confirmMarketReminder(_getIdToken: MarketApiOptions['getIdToken'], reminderId: string) {
  return clientConfirmMarketReminder(reminderId);
}

export async function skipMarketReminder(_getIdToken: MarketApiOptions['getIdToken'], reminderId: string) {
  return clientSkipMarketReminder(reminderId);
}

export async function fetchMarketRewards(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchMarketRewards();
}

export async function redeemMarketReward(_getIdToken: MarketApiOptions['getIdToken'], rewardId: string) {
  return clientRedeemMarketReward(rewardId);
}

export async function fetchMarketNotifications(_getIdToken: MarketApiOptions['getIdToken']) {
  return clientFetchMarketNotifications();
}

export async function requestMarketReturn(
  _getIdToken: MarketApiOptions['getIdToken'],
  payload: { orderId: string; reason: string }
) {
  return clientRequestMarketReturn(payload.orderId, payload.reason);
}

export async function requestBuyerMarketReturn(
  _getIdToken: MarketApiOptions['getIdToken'],
  orderId: string,
  reason: string
): Promise<void> {
  return clientRequestMarketReturn(orderId, reason);
}

// =============================================================================
// Invoices (Centralized Digital Receipts)
// =============================================================================

export interface InvoiceListResult {
  invoices: InvoiceDto[];
  summary: { count: number; issuedCop: number; paidCop: number; annulledCop: number; pendingCop: number };
  legalNotice: string;
}

export function fetchMyInvoices(_getIdToken: MarketApiOptions['getIdToken'], month?: string): Promise<InvoiceListResult> {
  return clientFetchMyInvoices(month);
}

export function fetchProviderInvoices(_getIdToken: MarketApiOptions['getIdToken'], month?: string): Promise<InvoiceListResult> {
  return clientFetchProviderInvoices(month);
}

export function fetchClinicInvoices(_getIdToken: MarketApiOptions['getIdToken'], month?: string): Promise<InvoiceListResult> {
  return clientFetchClinicInvoices(month);
}

export async function issueStoreInvoice(
  _getIdToken: MarketApiOptions['getIdToken'],
  suborderId: string,
  buyerName = ''
): Promise<InvoiceDto> {
  return clientIssueStoreInvoice(suborderId, buyerName);
}

export async function issueClinicInvoice(
  _getIdToken: MarketApiOptions['getIdToken'],
  appointmentId: string,
  concepts: { description: string; quantity: number; unitPriceCop: number }[]
): Promise<InvoiceDto> {
  return clientIssueClinicInvoice(appointmentId, concepts);
}

export async function annulInvoice(
  _getIdToken: MarketApiOptions['getIdToken'],
  invoiceId: string,
  reason: string
): Promise<InvoiceDto> {
  return clientAnnulInvoice(invoiceId, reason);
}

export async function markInvoicePaid(
  _getIdToken: MarketApiOptions['getIdToken'],
  invoiceId: string
): Promise<InvoiceDto> {
  return clientMarkInvoicePaid(invoiceId);
}

// =============================================================================
// Market AI Proxy (Optional Server Route)
// =============================================================================

export async function postMarketAi<T>(
  getIdToken: MarketApiOptions['getIdToken'],
  path: string,
  payload: Record<string, unknown>
): Promise<T> {
  try {
    return await parseJson<T>(
      await fetch(`/api/market/ai/${path}`, {
        method: 'POST',
        headers: await authHeaders(getIdToken),
        body: JSON.stringify(payload),
      })
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (/no está disponible temporalmente|Failed to fetch|Error 503/i.test(message)) {
      throw new Error('Las recomendaciones inteligentes requieren un catálogo activo en este momento.');
    }
    throw err;
  }
}
