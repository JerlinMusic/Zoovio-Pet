import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Receipt, Search } from 'lucide-react';
import {
  annulInvoice,
  fetchClinicInvoices,
  fetchMyInvoices,
  fetchProviderInvoices,
  issueClinicInvoice,
  issueStoreInvoice,
  markInvoicePaid,
  type InvoiceListResult,
} from '../../market/marketApi';
import type { InvoiceDto, MarketOrderRecord } from '../../market/types';
import type { Appointment } from '../../types/zoovioPet';

export type InvoicesPanelVariant = 'owner' | 'store' | 'clinic';

interface InvoicesPanelProps {
  variant: InvoicesPanelVariant;
  getIdToken?: () => Promise<string | undefined | null>;
  /** Subpedidos de la tienda para emitir desde pedidos pagados. */
  suborders?: MarketOrderRecord[];
  /** Citas de la clínica para emitir comprobantes de servicios. */
  appointments?: Appointment[];
}

const STATUS_LABEL: Record<InvoiceDto['status'], string> = {
  emitida: 'Emitida',
  pagada: 'Pagada',
  anulada: 'Anulada',
};

function cop(amount: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function bogotaDate(iso: string): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(iso));
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch));
}

/** Vista imprimible/descargable del comprobante interno (no DIAN). */
export function downloadInvoiceHtml(invoice: InvoiceDto): void {
  const rows = invoice.lines
    .map((line) => `<tr><td>${escapeHtml(line.description)}</td><td>${line.quantity}</td><td>${cop(line.unitPriceCop)}</td><td>${cop(line.lineTotalCop)}</td></tr>`)
    .join('');
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(invoice.number)} · Zoovio Pet</title>
<style>body{font-family:system-ui,sans-serif;margin:40px;color:#123}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:8px;text-align:left}.total{font-size:1.2em;font-weight:700}</style></head>
<body><h1>Zoovio Pet · Comprobante ${escapeHtml(invoice.number)}</h1>
<p><strong>Emisor:</strong> ${escapeHtml(invoice.issuerName)}${invoice.issuerTaxId ? ` · NIT ${escapeHtml(invoice.issuerTaxId)}` : ''}<br>
<strong>Propietario:</strong> ${escapeHtml(invoice.buyerName || '—')}${invoice.petName ? ` · Mascota: ${escapeHtml(invoice.petName)}` : ''}<br>
<strong>Fecha (Bogotá):</strong> ${escapeHtml(bogotaDate(invoice.issuedAtIso))} · <strong>Estado:</strong> ${STATUS_LABEL[invoice.status]}</p>
<table><thead><tr><th>Concepto</th><th>Cant.</th><th>Valor unitario</th><th>Total</th></tr></thead><tbody>${rows}</tbody></table>
<p>Subtotal: ${cop(invoice.subtotalCop)}${invoice.discountCop ? `<br>Descuento: −${cop(invoice.discountCop)}` : ''}${invoice.shippingCop ? `<br>Envío: ${cop(invoice.shippingCop)}` : ''}</p>
<p class="total">Total: ${cop(invoice.totalCop)}</p>
<p><em>Comprobante digital interno de Zoovio Pet. No reemplaza la factura electrónica DIAN del emisor.</em></p>
</body></html>`;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${invoice.number}.html`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const InvoicesPanel: React.FC<InvoicesPanelProps> = ({ variant, getIdToken, suborders = [], appointments = [] }) => {
  const [result, setResult] = useState<InvoiceListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [month, setMonth] = useState('');
  const [busyId, setBusyId] = useState('');
  const [clinicForm, setClinicForm] = useState({ appointmentId: '', description: '', quantity: '1', unitPriceCop: '' });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const fetcher = variant === 'owner' ? fetchMyInvoices : variant === 'store' ? fetchProviderInvoices : fetchClinicInvoices;
      setResult(await fetcher(getIdToken, month || undefined));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron cargar las facturas.');
    } finally {
      setLoading(false);
    }
  }, [variant, getIdToken, month]);

  useEffect(() => { void load(); }, [load]);

  const invoices = useMemo(() => {
    const all = result?.invoices || [];
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter((invoice) =>
      [invoice.number, invoice.issuerName, invoice.buyerName, invoice.petName, STATUS_LABEL[invoice.status]]
        .join(' ').toLowerCase().includes(q)
    );
  }, [result, query]);

  const invoicedSourceIds = useMemo(
    () => new Set((result?.invoices || []).filter((i) => i.status !== 'anulada').map((i) => i.sourceId)),
    [result]
  );
  const billableSuborders = suborders.filter(
    (order) => ['pagado', 'preparando', 'enviado', 'entregado'].includes(String(order.status)) && !invoicedSourceIds.has(order.id)
  );
  const billableAppointments = appointments.filter(
    (appt) => appt.status !== 'cancelada' && !invoicedSourceIds.has(appt.id)
  );

  const run = async (id: string, action: () => Promise<unknown>, success: string) => {
    setBusyId(id);
    setError('');
    setNotice('');
    try {
      await action();
      setNotice(success);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar la acción.');
    } finally {
      setBusyId('');
    }
  };

  const title = variant === 'owner' ? 'Mis facturas' : 'Facturas digitales';
  const summary = result?.summary;

  return (
    <section className="card zinv-card" aria-label={title}>
      <div className="zinv-header">
        <div className="zinv-heading-row">
          <span className="zinv-icon-badge" aria-hidden="true">
            <Receipt size={18} />
          </span>
          <h2 className="zinv-title">{title}</h2>
        </div>
        <p className="muted zinv-description">
          {variant === 'owner'
            ? 'Comprobantes de tus compras y servicios, guardados en Zoovio para tu control.'
            : 'Emite comprobantes a los propietarios y lleva el control de estados y totales.'}{' '}
          Es un comprobante interno de la plataforma; no reemplaza la factura electrónica DIAN del emisor.
        </p>
      </div>

      {summary ? (
        <div className="zinv-summary-grid" aria-label="Totales del periodo">
          <div className="zinv-summary-tile">
            <span className="zinv-summary-label">Total emitido:</span>
            <strong className="zinv-summary-value tabular-nums">{cop(summary.issuedCop)}</strong>
          </div>
          <div className="zinv-summary-tile is-paid">
            <span className="zinv-summary-label">Pagado:</span>
            <strong className="zinv-summary-value tabular-nums">{cop(summary.paidCop)}</strong>
          </div>
          <div className="zinv-summary-tile is-pending">
            <span className="zinv-summary-label">Pendiente:</span>
            <strong className="zinv-summary-value tabular-nums">{cop(summary.pendingCop)}</strong>
          </div>
          <div className="zinv-summary-tile">
            <span className="zinv-summary-label">Anulado:</span>
            <strong className="zinv-summary-value tabular-nums">{cop(summary.annulledCop)}</strong>
          </div>
        </div>
      ) : null}

      <div className="zinv-filter-bar">
        <label className="zinv-field zinv-field-search">
          <span className="zinv-field-label">Buscar</span>
          <span className="zinv-search-wrap">
            <Search size={16} className="zinv-search-icon" aria-hidden="true" />
            <input
              type="search"
              className="pp-input zinv-search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Número, emisor, mascota…"
            />
          </span>
        </label>
        <label className="zinv-field zinv-field-month">
          <span className="zinv-field-label">Mes</span>
          <input
            type="month"
            className="pp-input zinv-month-input"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
        {month ? (
          <button type="button" className="pp-btn alt zinv-clear-month" onClick={() => setMonth('')}>
            Ver todo
          </button>
        ) : null}
      </div>

      {error ? <p role="alert" className="quick-summary-status">{error}</p> : null}
      {notice ? <p role="status" className="quick-summary-status">{notice}</p> : null}
      {loading ? <p className="muted">Cargando facturas…</p> : null}

      {variant === 'store' && billableSuborders.length > 0 ? (
        <div>
          <h3>Pedidos pagados sin factura</h3>
          <ul>
            {billableSuborders.map((order) => (
              <li key={order.id}>
                Pedido {order.id.slice(0, 12)}… · {order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')} ·{' '}
                <strong className="tabular-nums">{cop(order.totalCop)}</strong>{' '}
                <button
                  type="button" className="pp-btn" disabled={busyId === order.id}
                  onClick={() => void run(order.id, () => issueStoreInvoice(getIdToken, order.id), 'Factura emitida y guardada para el propietario.')}
                >
                  Emitir factura
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {variant === 'clinic' ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void run('clinic-issue', async () => {
              await issueClinicInvoice(getIdToken, clinicForm.appointmentId, [{
                description: clinicForm.description,
                quantity: Number(clinicForm.quantity) || 1,
                unitPriceCop: Number(clinicForm.unitPriceCop) || 0,
              }]);
              setClinicForm({ appointmentId: '', description: '', quantity: '1', unitPriceCop: '' });
            }, 'Factura emitida y guardada para el propietario.');
          }}
        >
          <h3>Emitir factura de un servicio</h3>
          <div className="controls">
            <label>
              Cita
              <select required value={clinicForm.appointmentId} onChange={(e) => setClinicForm({ ...clinicForm, appointmentId: e.target.value })}>
                <option value="">Selecciona la cita…</option>
                {billableAppointments.map((appt) => (
                  <option key={appt.id} value={appt.id}>
                    {appt.petName} · {appt.ownerName} · {appt.requestedDate} · {appt.reason}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Concepto
              <input required value={clinicForm.description} onChange={(e) => setClinicForm({ ...clinicForm, description: e.target.value })} placeholder="Consulta general" />
            </label>
            <label>
              Cantidad
              <input required type="number" min="1" max="1000" value={clinicForm.quantity} onChange={(e) => setClinicForm({ ...clinicForm, quantity: e.target.value })} />
            </label>
            <label>
              Valor COP
              <input required type="number" min="0" step="1" value={clinicForm.unitPriceCop} onChange={(e) => setClinicForm({ ...clinicForm, unitPriceCop: e.target.value })} placeholder="60000" />
            </label>
            <button type="submit" className="pp-btn" disabled={busyId === 'clinic-issue'}>Emitir factura</button>
          </div>
          {billableAppointments.length === 0 ? <p className="muted">No hay citas sin factura en este momento.</p> : null}
        </form>
      ) : null}

      {!loading && invoices.length === 0 ? (
        <div className="zinv-empty-state">
          <p className="muted">
            {variant === 'owner'
              ? 'Todavía no tienes facturas guardadas. Cuando una tienda o clínica te emita una, aparecerá aquí.'
              : 'Todavía no has emitido facturas en este periodo.'}
          </p>
        </div>
      ) : (
        <ul className="zinv-list">
          {invoices.map((invoice) => (
            <li key={invoice.id} className="zinv-row">
              <div className="zinv-row-main">
                <strong>{invoice.number}</strong> · {variant === 'owner' ? invoice.issuerName : invoice.buyerName || 'Propietario'}
                {invoice.petName ? ` · ${invoice.petName}` : ''} · {bogotaDate(invoice.issuedAtIso)} ·{' '}
                {STATUS_LABEL[invoice.status]} · <strong className="tabular-nums">{cop(invoice.totalCop)}</strong>
                {invoice.status === 'anulada' && invoice.annulReason ? ` · Motivo: ${invoice.annulReason}` : ''}
                <div className="muted">{invoice.lines.map((line) => `${line.quantity}× ${line.description}`).join(' · ')}</div>
              </div>
              <div className="controls">
                <button type="button" className="pp-btn alt" onClick={() => downloadInvoiceHtml(invoice)}>
                  <Download size={14} aria-hidden="true" /> Descargar
                </button>
                {variant !== 'owner' && invoice.status === 'emitida' ? (
                  <button
                    type="button" className="pp-btn alt" disabled={busyId === invoice.id}
                    onClick={() => void run(invoice.id, () => markInvoicePaid(getIdToken, invoice.id), 'Factura marcada como pagada.')}
                  >
                    Marcar pagada
                  </button>
                ) : null}
                {variant !== 'owner' && invoice.status !== 'anulada' ? (
                  <button
                    type="button" className="pp-btn alt" disabled={busyId === invoice.id}
                    onClick={() => {
                      const reason = window.prompt('Motivo de anulación (queda registrado, la factura no se borra):') || '';
                      if (!reason.trim()) return;
                      void run(invoice.id, () => annulInvoice(getIdToken, invoice.id, reason), 'Factura anulada con motivo registrado.');
                    }}
                  >
                    Anular
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};
