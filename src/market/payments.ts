import { createHash, timingSafeEqual } from 'node:crypto';

export const WOMPI_REQUIRED_ENV = [
  'WOMPI_PUBLIC_KEY',
  'WOMPI_PRIVATE_KEY',
  'WOMPI_EVENTS_SECRET',
  'WOMPI_INTEGRITY_SECRET',
] as const;

export interface MarketPaymentGatewayConfig {
  provider: 'wompi';
  configured: boolean;
  publicKey: string;
  privateKey: string;
  eventsSecret: string;
  integritySecret: string;
  environment: 'sandbox' | 'production';
  checkoutBaseUrl: string;
}

export interface MarketPaymentInitResult {
  status: 'pasarela_no_configurada' | 'iniciado';
  mode: 'pendiente_configuracion_comercial' | 'checkout_externo';
  requiredEnv: string[];
  publicKey: string;
  reference: string;
  amountInCents: number;
  currency: 'COP';
  integritySignature: string;
  checkoutUrl: string;
  message: string;
}

export interface WompiEventPayload {
  event?: string;
  timestamp?: number;
  signature?: {
    properties?: string[];
    checksum?: string;
  };
  data?: {
    transaction?: {
      id?: string;
      status?: string;
      amount_in_cents?: number;
      reference?: string;
      currency?: string;
    };
  };
  sent_at?: string;
}

function readEnv(name: string): string {
  return (process.env[name] || '').trim();
}

export function readWompiConfig(): MarketPaymentGatewayConfig {
  const publicKey = readEnv('WOMPI_PUBLIC_KEY');
  const privateKey = readEnv('WOMPI_PRIVATE_KEY');
  const eventsSecret = readEnv('WOMPI_EVENTS_SECRET');
  const integritySecret = readEnv('WOMPI_INTEGRITY_SECRET');
  const environment = readEnv('WOMPI_ENV') === 'production' ? 'production' : 'sandbox';
  const configured = Boolean(publicKey && privateKey && eventsSecret && integritySecret);
  return {
    provider: 'wompi',
    configured,
    publicKey,
    privateKey,
    eventsSecret,
    integritySecret,
    environment,
    checkoutBaseUrl:
      environment === 'production' ? 'https://checkout.wompi.co/p/' : 'https://checkout.wompi.co/p/',
  };
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function safeEqualHex(left: string, right: string): boolean {
  const a = Buffer.from(left.toLowerCase(), 'utf8');
  const b = Buffer.from(right.toLowerCase(), 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function buildWompiIntegritySignature(params: {
  reference: string;
  amountInCents: number;
  currency: string;
  integritySecret: string;
}): string {
  return sha256Hex(`${params.reference}${params.amountInCents}${params.currency}${params.integritySecret}`);
}

function readPath(payload: unknown, path: string): string {
  const parts = path.split('.');
  let current: unknown = payload;
  for (const part of parts) {
    if (!current || typeof current !== 'object') return '';
    current = (current as Record<string, unknown>)[part];
  }
  if (current == null) return '';
  return String(current);
}

export function buildWompiEventChecksum(payload: WompiEventPayload, eventsSecret: string): string {
  const properties = payload.signature?.properties || [];
  const concatenated = properties.map((property) => readPath(payload.data, property)).join('');
  return sha256Hex(`${concatenated}${payload.timestamp ?? ''}${eventsSecret}`);
}

export function verifyWompiEventSignature(payload: WompiEventPayload, eventsSecret: string): boolean {
  if (!eventsSecret) return false;
  const checksum = payload.signature?.checksum || '';
  if (!checksum || !Array.isArray(payload.signature?.properties) || payload.signature.properties.length === 0) {
    return false;
  }
  if (typeof payload.timestamp !== 'number') return false;
  return safeEqualHex(buildWompiEventChecksum(payload, eventsSecret), checksum);
}

export function initWompiCheckout(params: {
  reference: string;
  amountCop: number;
  redirectUrl?: string;
}): MarketPaymentInitResult {
  const config = readWompiConfig();
  const amountInCents = params.amountCop * 100;
  if (!config.configured) {
    return {
      status: 'pasarela_no_configurada',
      mode: 'pendiente_configuracion_comercial',
      requiredEnv: [...WOMPI_REQUIRED_ENV],
      publicKey: '',
      reference: params.reference,
      amountInCents,
      currency: 'COP',
      integritySignature: '',
      checkoutUrl: '',
      message:
        'La pasarela Wompi Colombia no está configurada. El pedido permanece pendiente de pago y no se marca como cobrado.',
    };
  }
  const integritySignature = buildWompiIntegritySignature({
    reference: params.reference,
    amountInCents,
    currency: 'COP',
    integritySecret: config.integritySecret,
  });
  const search = new URLSearchParams({
    'public-key': config.publicKey,
    currency: 'COP',
    'amount-in-cents': String(amountInCents),
    reference: params.reference,
    'signature:integrity': integritySignature,
  });
  if (params.redirectUrl) search.set('redirect-url', params.redirectUrl);
  return {
    status: 'iniciado',
    mode: 'checkout_externo',
    requiredEnv: [],
    publicKey: config.publicKey,
    reference: params.reference,
    amountInCents,
    currency: 'COP',
    integritySignature,
    checkoutUrl: `${config.checkoutBaseUrl}?${search.toString()}`,
    message: 'Transacción iniciada. El pedido solo se marcará pagado cuando el webhook firmado confirme el cobro.',
  };
}

export function mapWompiTransactionStatus(status: string): 'aprobado' | 'rechazado' | 'pendiente' | 'error' {
  const normalized = status.trim().toUpperCase();
  if (normalized === 'APPROVED') return 'aprobado';
  if (normalized === 'DECLINED' || normalized === 'VOIDED' || normalized === 'ERROR') return 'rechazado';
  if (normalized === 'PENDING') return 'pendiente';
  return 'error';
}
