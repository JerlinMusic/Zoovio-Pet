import type {
  InvoiceDto,
  InvoiceLineRecord,
  InvoiceRecord,
  MarketOrderRecord,
  MarketProviderRecord,
} from './types.ts';

/**
 * Dominio de facturas digitales internas de Zoovio.
 * Es un comprobante centralizado de la plataforma: NO es factura electrónica
 * DIAN (sin CUFE ni proveedor tecnológico autorizado; fase posterior).
 */

export const INVOICE_LEGAL_NOTICE =
  'Comprobante digital interno de Zoovio Pet. No reemplaza la factura electrónica DIAN del emisor.';

const BOGOTA_TZ = 'America/Bogota';

export function bogotaYear(iso: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: BOGOTA_TZ, year: 'numeric' }).format(
    new Date(iso)
  );
  return Number(parts);
}

export function formatInvoiceNumber(year: number, sequence: number): string {
  return `ZV-${year}-${String(sequence).padStart(6, '0')}`;
}

export function formatInvoiceDateBogota(iso: string): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: BOGOTA_TZ,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

export interface InvoiceConceptInput {
  description: string;
  quantity: number;
  unitPriceCop: number;
}

export function validateInvoiceConcepts(
  input: unknown
): { lines: InvoiceLineRecord[]; subtotalCop: number } | { error: string } {
  if (!Array.isArray(input) || input.length === 0 || input.length > 50) {
    return { error: 'Agrega entre 1 y 50 conceptos para la factura.' };
  }
  const lines: InvoiceLineRecord[] = [];
  let subtotalCop = 0;
  for (const raw of input) {
    const item = (raw || {}) as Record<string, unknown>;
    const description = String(item.description || '').trim().slice(0, 160);
    const quantity = Number(item.quantity);
    const unitPriceCop = Number(item.unitPriceCop);
    if (!description) return { error: 'Cada concepto necesita una descripción.' };
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      return { error: 'La cantidad de cada concepto debe ser un entero entre 1 y 1000.' };
    }
    if (!Number.isInteger(unitPriceCop) || unitPriceCop < 0 || unitPriceCop > 1_000_000_000) {
      return { error: 'El valor unitario debe ser un entero en COP mayor o igual a cero.' };
    }
    const lineTotalCop = quantity * unitPriceCop;
    subtotalCop += lineTotalCop;
    lines.push({ description, quantity, unitPriceCop, lineTotalCop });
  }
  if (subtotalCop <= 0) return { error: 'El total de la factura debe ser mayor a cero.' };
  return { lines, subtotalCop };
}

const INVOICABLE_SUBORDER_STATUSES = ['pagado', 'preparando', 'enviado', 'entregado'];

export function buildStoreInvoice(params: {
  id: string;
  sequence: number;
  provider: MarketProviderRecord;
  suborder: MarketOrderRecord;
  buyerName: string;
  nowIso: string;
}): InvoiceRecord | { error: string } {
  const { provider, suborder } = params;
  if (suborder.kind !== 'suborder' || suborder.providerId !== provider.id) {
    return { error: 'Subpedido no encontrado para esta tienda.' };
  }
  if (!INVOICABLE_SUBORDER_STATUSES.includes(String(suborder.status))) {
    return { error: 'Solo se factura un subpedido pagado.' };
  }
  const lines: InvoiceLineRecord[] = suborder.items.map((item) => ({
    description: item.brand ? `${item.name} (${item.brand})` : item.name,
    quantity: item.quantity,
    unitPriceCop: item.unitPriceCop,
    lineTotalCop: item.lineTotalCop,
  }));
  return {
    id: params.id,
    number: formatInvoiceNumber(bogotaYear(params.nowIso), params.sequence),
    issuerType: 'tienda',
    issuerUid: provider.ownerUid,
    issuerName: provider.commercialName,
    issuerTaxId: provider.nit || '',
    issuerPublicId: provider.publicStoreId || '',
    buyerUid: suborder.buyerUid,
    buyerName: params.buyerName,
    sourceType: 'market_suborder',
    sourceId: suborder.id,
    petName: '',
    lines,
    subtotalCop: suborder.merchandiseSubtotalCop,
    discountCop: suborder.discountCop,
    shippingCop: suborder.shippingCop,
    taxCop: 0,
    totalCop: suborder.totalCop,
    currency: 'COP',
    status: 'pagada',
    issuedAtIso: params.nowIso,
    paidAtIso: params.nowIso,
    annulledAtIso: '',
    annulReason: '',
    createdAtIso: params.nowIso,
    updatedAtIso: params.nowIso,
  };
}

export function buildClinicInvoice(params: {
  id: string;
  sequence: number;
  clinicUid: string;
  clinicName: string;
  clinicTaxId: string;
  buyerUid: string;
  buyerName: string;
  appointmentId: string;
  petName: string;
  concepts: unknown;
  nowIso: string;
}): InvoiceRecord | { error: string } {
  const validated = validateInvoiceConcepts(params.concepts);
  if ('error' in validated) return validated;
  return {
    id: params.id,
    number: formatInvoiceNumber(bogotaYear(params.nowIso), params.sequence),
    issuerType: 'clinica',
    issuerUid: params.clinicUid,
    issuerName: params.clinicName,
    issuerTaxId: params.clinicTaxId,
    issuerPublicId: '',
    buyerUid: params.buyerUid,
    buyerName: params.buyerName,
    sourceType: 'clinic_appointment',
    sourceId: params.appointmentId,
    petName: params.petName,
    lines: validated.lines,
    subtotalCop: validated.subtotalCop,
    discountCop: 0,
    shippingCop: 0,
    taxCop: 0,
    totalCop: validated.subtotalCop,
    currency: 'COP',
    status: 'emitida',
    issuedAtIso: params.nowIso,
    paidAtIso: '',
    annulledAtIso: '',
    annulReason: '',
    createdAtIso: params.nowIso,
    updatedAtIso: params.nowIso,
  };
}

export function annulInvoice(
  invoice: InvoiceRecord,
  reason: string,
  nowIso: string
): InvoiceRecord | { error: string } {
  const cleanReason = String(reason || '').trim().slice(0, 300);
  if (!cleanReason) return { error: 'La anulación requiere un motivo.' };
  if (invoice.status === 'anulada') return { error: 'La factura ya está anulada.' };
  return {
    ...invoice,
    status: 'anulada',
    annulledAtIso: nowIso,
    annulReason: cleanReason,
    updatedAtIso: nowIso,
  };
}

export function markInvoicePaid(
  invoice: InvoiceRecord,
  nowIso: string
): InvoiceRecord | { error: string } {
  if (invoice.status === 'anulada') return { error: 'No se puede pagar una factura anulada.' };
  if (invoice.status === 'pagada') return { error: 'La factura ya está pagada.' };
  return { ...invoice, status: 'pagada', paidAtIso: nowIso, updatedAtIso: nowIso };
}

export function toInvoiceDto(invoice: InvoiceRecord): InvoiceDto {
  const { issuerUid: _issuerUid, buyerUid: _buyerUid, ...dto } = invoice;
  return dto;
}

export interface InvoiceSummary {
  count: number;
  issuedCop: number;
  paidCop: number;
  annulledCop: number;
  pendingCop: number;
}

/** Totales de control; las anuladas no suman a emitido/pagado/pendiente. */
export function summarizeInvoices(invoices: InvoiceRecord[]): InvoiceSummary {
  const summary: InvoiceSummary = {
    count: invoices.length,
    issuedCop: 0,
    paidCop: 0,
    annulledCop: 0,
    pendingCop: 0,
  };
  for (const invoice of invoices) {
    if (invoice.status === 'anulada') summary.annulledCop += invoice.totalCop;
    else if (invoice.status === 'pagada') {
      summary.issuedCop += invoice.totalCop;
      summary.paidCop += invoice.totalCop;
    } else {
      summary.issuedCop += invoice.totalCop;
      summary.pendingCop += invoice.totalCop;
    }
  }
  return summary;
}

/** Filtro por periodo en hora de Bogotá: 'YYYY-MM' o vacío para todo. */
export function filterInvoicesByBogotaMonth<T extends { issuedAtIso: string }>(
  invoices: T[],
  month: string
): T[] {
  if (!/^\d{4}-\d{2}$/.test(month)) return invoices;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: BOGOTA_TZ,
    year: 'numeric',
    month: '2-digit',
  });
  return invoices.filter((invoice) => {
    const parts = formatter.formatToParts(new Date(invoice.issuedAtIso));
    const year = parts.find((p) => p.type === 'year')?.value;
    const mon = parts.find((p) => p.type === 'month')?.value;
    return `${year}-${mon}` === month;
  });
}
