import React, { useMemo, useState } from 'react';
import { BellPlus, CheckCircle2, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  formatMarketCop,
  MARKET_CATEGORY_SHORT_LABELS,
  type MarketOrder,
  type MarketProduct,
  type MarketVendor,
} from '../../lib/zoovioMarket';
import {
  DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY,
  evaluateRepurchaseReminders,
  suggestRemindersFromOrders,
  type MarketRepurchaseReminder,
} from '../../lib/zoovioMarketAi';

export interface MarketRepurchasePanelProps {
  products: ReadonlyArray<MarketProduct>;
  vendorsById: ReadonlyMap<string, MarketVendor>;
  orders: ReadonlyArray<MarketOrder>;
  reminders: ReadonlyArray<MarketRepurchaseReminder>;
  activePetName?: string;
  onAddReminder: (productId: string, intervalDays: number) => void;
  onMarkRestocked: (reminderId: string) => void;
  onUpdateInterval: (reminderId: string, intervalDays: number) => void;
  onRemoveReminder: (reminderId: string) => void;
  onAddProductToCart: (product: MarketProduct) => void;
}

const INTERVAL_OPTIONS = [15, 21, 30, 45, 60, 90];

export const MarketRepurchasePanel: React.FC<MarketRepurchasePanelProps> = ({
  products,
  vendorsById,
  orders,
  reminders,
  activePetName,
  onAddReminder,
  onMarkRestocked,
  onUpdateInterval,
  onRemoveReminder,
  onAddProductToCart,
}) => {
  const productsById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  const recurringCandidates = useMemo(
    () =>
      products.filter(
        (p) => p.active && !p.isServiceItem
      ),
    [products]
  );

  const [selectedProdId, setSelectedProdId] = useState<string>(recurringCandidates[0]?.id || '');
  const [selectedInterval, setSelectedInterval] = useState<number>(30);

  const statuses = useMemo(() => evaluateRepurchaseReminders(reminders), [reminders]);
  const suggestions = useMemo(
    () => suggestRemindersFromOrders(orders, productsById, reminders, activePetName),
    [orders, productsById, reminders, activePetName]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const target = selectedProdId || recurringCandidates[0]?.id;
    if (!target) return;
    onAddReminder(target, selectedInterval);
  };

  return (
    <div className="space-y-5">
      <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-4">
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">
            Compras inteligentes recurrentes
          </h3>
          <p className="text-xs text-[var(--text-muted)] m-0">
            Programa recordatorios de reposición de alimento, higiene o suplementos para no quedarte sin lo esencial.
          </p>
        </div>

        <form onSubmit={handleCreate} className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_160px_auto] gap-2.5 items-end">
          <label className="text-xs font-semibold text-[var(--text-primary)]">
            Producto a reponer
            <select
              value={selectedProdId}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedProdId(nextId);
                const prod = productsById.get(nextId);
                if (prod) {
                  setSelectedInterval(DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY[prod.category]);
                }
              }}
              className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
            >
              {recurringCandidates.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({MARKET_CATEGORY_SHORT_LABELS[p.category]} · {formatMarketCop(p.priceCop)})
                </option>
              ))}
            </select>
          </label>

          <label className="text-xs font-semibold text-[var(--text-primary)]">
            Frecuencia
            <select
              value={selectedInterval}
              onChange={(e) => setSelectedInterval(Number(e.target.value))}
              className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] zm-tabular"
            >
              {INTERVAL_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  Cada {days} días
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className="pp-btn min-h-[42px] whitespace-nowrap">
            <BellPlus size={15} aria-hidden="true" />
            Programar recordatorio
          </button>
        </form>
      </section>

      {suggestions.length > 0 ? (
        <section className="rounded-[20px] bg-[var(--bg-hero)] border border-[var(--accent-text)]/25 p-5 space-y-3">
          <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
            Sugerencias según tus pedidos recientes
          </h4>
          <div className="divide-y divide-[var(--border-row)]">
            {suggestions.map((sug) => (
              <div key={sug.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>
                  <strong className="text-[var(--text-primary)]">{sug.productName}</strong>
                  <p className="text-xs text-[var(--text-muted)] m-0">
                    {sug.vendorName} · sugerido cada {sug.intervalDays} días
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAddReminder(sug.productId, sug.intervalDays)}
                  className="pp-btn alt min-h-[36px] text-xs whitespace-nowrap"
                >
                  <Plus size={14} aria-hidden="true" />
                  Activar
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-3">
        <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
          Tus recordatorios activos ({statuses.length})
        </h4>
        {statuses.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] m-0 py-4">
            Aún no tienes recordatorios programados. Agrega tu alimento, arena, champú o suplemento habitual arriba o desde la ficha de cada producto.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-row)]">
            {statuses.map(({ reminder, daysUntilDue, urgency }) => {
              const prod = productsById.get(reminder.productId);
              const vendor = prod ? vendorsById.get(prod.vendorId) : undefined;
              const statusLabel =
                urgency === 'vencida'
                  ? `Reposición vencida hace ${Math.abs(daysUntilDue)} día(s)`
                  : urgency === 'proxima'
                  ? `Próxima en ${daysUntilDue} día(s)`
                  : `En ${daysUntilDue} días`;

              return (
                <div key={reminder.id} className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <strong className="text-sm text-[var(--text-primary)] block">
                      {reminder.productName}
                    </strong>
                    <p className="text-xs text-[var(--text-muted)] m-0 zm-tabular">
                      {vendor?.name || reminder.vendorName}
                      {reminder.petName ? ` · ${reminder.petName}` : ''}
                      {' · '}
                      <span
                        className={
                          urgency === 'vencida'
                            ? 'font-semibold text-red-700 dark:text-red-300'
                            : urgency === 'proxima'
                            ? 'font-semibold text-[var(--accent-text)]'
                            : ''
                        }
                      >
                        {statusLabel}
                      </span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label={`Frecuencia de ${reminder.productName}`}
                      value={reminder.intervalDays}
                      onChange={(e) => onUpdateInterval(reminder.id, Number(e.target.value))}
                      className="zm-select min-h-[36px]"
                    >
                      {INTERVAL_OPTIONS.map((days) => (
                        <option key={days} value={days}>
                          Cada {days} d
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onMarkRestocked(reminder.id)}
                      className="pp-btn alt min-h-[36px] text-xs whitespace-nowrap"
                    >
                      <RotateCcw size={13} aria-hidden="true" />
                      Ya repuse
                    </button>
                    {prod ? (
                      <button
                        type="button"
                        disabled={prod.stock <= 0}
                        onClick={() => onAddProductToCart(prod)}
                        className="pp-btn min-h-[36px] text-xs whitespace-nowrap disabled:opacity-45"
                      >
                        <CheckCircle2 size={13} aria-hidden="true" />
                        {prod.stock <= 0 ? 'Agotado' : 'Agregar'}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onRemoveReminder(reminder.id)}
                      aria-label={`Eliminar recordatorio de ${reminder.productName}`}
                      className="w-9 h-9 rounded-lg text-[var(--text-muted)] hover:text-red-600 bg-transparent border-0 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
