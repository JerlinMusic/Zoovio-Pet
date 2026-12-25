import React from 'react';
import { Plus, Star, Trash2, X } from 'lucide-react';
import {
  formatMarketCop,
  MARKET_AGE_LABELS,
  MARKET_SIZE_LABELS,
  MARKET_SPECIES_LABELS,
  type MarketProduct,
  type MarketVendor,
} from '../../lib/zoovioMarket';
import { SafeMarketImage } from './marketMedia';

export interface MarketCompareModalProps {
  products: ReadonlyArray<MarketProduct>;
  vendorsById: ReadonlyMap<string, MarketVendor>;
  onClose: () => void;
  onRemove: (productId: string) => void;
  onAddToCart: (product: MarketProduct) => void;
  onOpenDetail: (productId: string) => void;
}

export const MarketCompareModal: React.FC<MarketCompareModalProps> = ({
  products,
  vendorsById,
  onClose,
  onRemove,
  onAddToCart,
  onOpenDetail,
}) => {
  return (
    <div
      className="fixed inset-0 z-[1425] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Comparador de productos de Zoovio Market"
      onClick={onClose}
    >
      <div
        className="pp-modal-panel w-full max-w-4xl max-h-[88dvh] overflow-y-auto rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 md:p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-[var(--text-primary)] m-0">
              Comparador de productos
            </h3>
            <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
              Compara precio, composición, compatibilidad y disponibilidad lado a lado.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar comparador"
            className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="zm-compare-grid">
          {products.map((prod) => {
            const vendor = vendorsById.get(prod.vendorId);
            return (
              <article key={prod.id} className="zm-compare-col">
                <div className="aspect-[4/3] rounded-xl overflow-hidden bg-[var(--bg-card)]">
                  <SafeMarketImage visualKey={prod.visualKey} alt={prod.name} />
                </div>

                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenDetail(prod.id);
                    }}
                    className="text-left text-sm font-bold text-[var(--text-primary)] hover:text-[var(--accent-text)] bg-transparent border-0 p-0 cursor-pointer"
                  >
                    {prod.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(prod.id)}
                    aria-label={`Quitar ${prod.name} del comparador`}
                    className="text-[var(--text-muted)] hover:text-red-600 bg-transparent border-0 p-1 cursor-pointer shrink-0"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>

                <dl className="m-0 space-y-2 text-xs pt-2 border-t border-[var(--border-row)]">
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Precio</dt>
                    <dd className="m-0 font-bold text-[var(--text-primary)] zm-tabular">
                      {formatMarketCop(prod.priceCop)}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Presentación</dt>
                    <dd className="m-0 text-right text-[var(--text-primary)]">{prod.unitLabel}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Marca</dt>
                    <dd className="m-0 text-right text-[var(--text-primary)]">{prod.brand}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Valoración</dt>
                    <dd className="m-0 inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] zm-tabular">
                      <Star size={12} fill="currentColor" className="text-amber-500" aria-hidden="true" />
                      {prod.ratingAverage}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-[var(--text-muted)]">Comercio</dt>
                    <dd className="m-0 text-right text-[var(--text-primary)]">{vendor?.name || 'Aliado'}</dd>
                  </div>
                  <div className="pt-1.5 border-t border-[var(--border-row)]">
                    <dt className="text-[var(--text-muted)] mb-0.5">Especies · Tamaño · Edad</dt>
                    <dd className="m-0 text-[var(--text-primary)] leading-relaxed">
                      {prod.species.map((s) => MARKET_SPECIES_LABELS[s]).join(', ')} ·{' '}
                      {prod.sizes.map((s) => MARKET_SIZE_LABELS[s]).join(', ')} ·{' '}
                      {prod.ages.map((a) => MARKET_AGE_LABELS[a]).join(', ')}
                    </dd>
                  </div>
                  <div className="pt-1.5 border-t border-[var(--border-row)]">
                    <dt className="text-[var(--text-muted)] mb-0.5">Regulación</dt>
                    <dd className="m-0 text-[var(--text-primary)]">
                      {prod.regulatedVetProduct
                        ? prod.requiresPrescription
                          ? 'Requiere validación veterinaria'
                          : 'Veterinario de venta libre (OTC)'
                        : 'Producto comercial estándar'}
                    </dd>
                  </div>
                  <div className="pt-1.5 border-t border-[var(--border-row)]">
                    <dt className="text-[var(--text-muted)] mb-0.5">Composición destacada</dt>
                    <dd className="m-0 text-[var(--text-muted)] leading-relaxed">
                      {prod.composition[0] || 'Ver ficha completa'}
                    </dd>
                  </div>
                </dl>

                {!prod.isServiceItem ? (
                  <button
                    type="button"
                    disabled={prod.stock <= 0}
                    onClick={() => onAddToCart(prod)}
                    className="pp-btn mt-auto min-h-[38px] text-xs justify-center"
                  >
                    <Plus size={14} aria-hidden="true" />
                    Agregar al carrito
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
