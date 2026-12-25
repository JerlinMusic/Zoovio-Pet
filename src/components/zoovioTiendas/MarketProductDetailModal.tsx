import React, { useState } from 'react';
import {
  BellPlus,
  CalendarClock,
  Check,
  Heart,
  Plus,
  Scale,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react';
import {
  computeProductRating,
  formatMarketCop,
  getRelatedProducts,
  MARKET_AGE_LABELS,
  MARKET_CATEGORY_LABELS,
  MARKET_SIZE_LABELS,
  MARKET_SPECIES_LABELS,
  type MarketProduct,
  type MarketReview,
  type MarketVendor,
} from '../../lib/zoovioMarket';
import {
  DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY,
  evaluateHealthCompatibility,
  type MarketHealthProfileInput,
} from '../../lib/zoovioMarketAi';
import { SafeMarketImage } from './marketMedia';

export interface MarketProductDetailModalProps {
  product: MarketProduct;
  vendor?: MarketVendor;
  allProducts: ReadonlyArray<MarketProduct>;
  reviews: ReadonlyArray<MarketReview>;
  inCartQty: number;
  isFavorite: boolean;
  isCompared: boolean;
  canCompareMore: boolean;
  userDisplayName?: string;
  healthProfile?: MarketHealthProfileInput | null;
  hasReminder?: boolean;
  onScheduleRepurchase?: (productId: string, intervalDays: number) => void;
  onClose: () => void;
  onSelectProduct: (productId: string) => void;
  onAddToCart: (product: MarketProduct) => void;
  onBookService: (product: MarketProduct) => void;
  onToggleFavorite: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
  onOpenVendor: (vendorId: string) => void;
  onSubmitReview: (productId: string, authorName: string, rating: number, title: string, comment: string) => void;
}

export const MarketProductDetailModal: React.FC<MarketProductDetailModalProps> = ({
  product,
  vendor,
  allProducts,
  reviews,
  inCartQty,
  isFavorite,
  isCompared,
  canCompareMore,
  userDisplayName,
  healthProfile,
  hasReminder = false,
  onScheduleRepurchase,
  onClose,
  onSelectProduct,
  onAddToCart,
  onBookService,
  onToggleFavorite,
  onToggleCompare,
  onOpenVendor,
  onSubmitReview,
}) => {
  const [authorName, setAuthorName] = useState(userDisplayName || '');
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const productReviews = reviews
    .filter((r) => r.productId === product.id)
    .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));

  const ratingSummary = computeProductRating(
    product.id,
    reviews,
    product.ratingAverage,
    product.reviewCount
  );

  const related = getRelatedProducts(product, allProducts, 3);
  const remainingStock = Math.max(0, product.stock - inCartQty);
  const outOfStock = !product.isServiceItem && remainingStock <= 0;
  const healthCompatibility = evaluateHealthCompatibility(product, healthProfile);

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanComment = reviewComment.trim();
    if (!cleanComment) return;
    onSubmitReview(
      product.id,
      authorName.trim() || 'Tutor Zoovio',
      rating,
      reviewTitle.trim() || 'Valoración de bienestar',
      cleanComment
    );
    setReviewTitle('');
    setReviewComment('');
    setRating(5);
    setReviewSubmitted(true);
  };

  return (
    <div
      className="fixed inset-0 z-[1420] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Ficha de ${product.name}`}
      onClick={onClose}
    >
      <div
        className="pp-modal-panel w-full max-w-4xl max-h-[90dvh] overflow-y-auto rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 md:p-6 space-y-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="zm-meta-line">
              {MARKET_CATEGORY_LABELS[product.category]} · {product.subcategory} · SKU {product.sku}
            </p>
            <h3 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] m-0 leading-snug">
              {product.name}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ficha de producto"
            className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Contiguous gallery + purchase module */}
        <div className="zm-pdp-layout">
          <div className="space-y-4">
            <div className="zm-pdp-media">
              <SafeMarketImage
                visualKey={product.visualKey}
                alt={product.name}
                loading="eager"
              />
            </div>
            <p className="text-sm leading-relaxed text-[var(--text-muted)] m-0">
              {product.description}
            </p>

            {healthCompatibility.level === 'precaucion_alergia' ? (
              <div
                role="alert"
                className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50/75 dark:bg-red-950/35 p-3.5 flex items-start gap-2.5 text-xs leading-relaxed text-red-900 dark:text-red-100"
              >
                <ShieldAlert size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="block mb-0.5">Alerta de compatibilidad con Zoovio Health</strong>
                  <span>{healthCompatibility.warnings.join(' ')}</span>
                </div>
              </div>
            ) : healthCompatibility.level === 'compatible' ? (
              <div
                role="note"
                className="rounded-xl border border-[var(--accent-text)]/30 bg-[var(--bg-hero)] p-3.5 text-xs leading-relaxed text-[var(--text-primary)]"
              >
                <strong className="block mb-0.5">Compatible con Zoovio Health</strong>
                <span>{healthCompatibility.reasons.join(' · ')}. Orientación informativa: no sustituye el criterio veterinario.</span>
              </div>
            ) : null}

            {product.regulatedVetProduct ? (
              <div
                role="note"
                className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs leading-relaxed ${
                  product.requiresPrescription
                    ? 'border-orange-300 dark:border-orange-800 bg-orange-50/70 dark:bg-orange-950/30 text-orange-900 dark:text-orange-100'
                    : 'border-[var(--accent-text)]/30 bg-[var(--bg-hero)] text-[var(--text-primary)]'
                }`}
              >
                <ShieldAlert size={16} className="shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <strong className="block mb-0.5">
                    {product.requiresPrescription
                      ? 'Producto veterinario regulado · Requiere receta o validación'
                      : 'Producto veterinario de venta libre (OTC)'}
                  </strong>
                  <span>{product.regulatoryNote}</span>
                </div>
              </div>
            ) : null}
          </div>

          <div className="zm-pdp-purchase">
            <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
              <span>{product.brand}</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)] zm-tabular">
                <Star size={14} fill="currentColor" className="text-amber-500" aria-hidden="true" />
                {ratingSummary.average} ({ratingSummary.count})
              </span>
            </div>

            <div>
              <div className="flex items-baseline gap-2">
                <strong className="text-2xl font-extrabold text-[var(--text-primary)] zm-tabular">
                  {formatMarketCop(product.priceCop)}
                </strong>
                {product.compareAtPriceCop && product.compareAtPriceCop > product.priceCop ? (
                  <span className="text-sm text-[var(--text-muted)] line-through zm-tabular">
                    {formatMarketCop(product.compareAtPriceCop)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-[var(--text-muted)] m-0 mt-1 zm-tabular">
                {product.unitLabel}
                {' · '}
                {product.isServiceItem
                  ? `Disponible con agenda (${product.durationLabel || 'según cita'})`
                  : outOfStock
                  ? 'Sin stock adicional disponible'
                  : `${remainingStock} disponibles`}
              </p>
            </div>

            {vendor ? (
              <div className="text-xs text-[var(--text-muted)] pt-2 border-t border-[var(--border-row)]">
                Vendido por{' '}
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenVendor(vendor.id);
                  }}
                  className="font-semibold text-[var(--accent-text)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                >
                  {vendor.name}
                </button>
                {' · '}
                {vendor.city} · {vendor.deliveryEstimate}
              </div>
            ) : null}

            <div className="flex flex-col gap-2 pt-2">
              {product.isServiceItem ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onBookService(product);
                  }}
                  className="pp-btn min-h-[44px] w-full justify-center"
                >
                  <CalendarClock size={16} aria-hidden="true" />
                  Solicitar turno
                </button>
              ) : (
                <button
                  type="button"
                  disabled={outOfStock}
                  onClick={() => onAddToCart(product)}
                  className="pp-btn min-h-[44px] w-full justify-center disabled:opacity-50"
                >
                  {inCartQty > 0 ? (
                    <>
                      <Check size={16} aria-hidden="true" />
                      Agregar otro ({inCartQty} en carrito)
                    </>
                  ) : (
                    <>
                      <Plus size={16} aria-hidden="true" />
                      {outOfStock ? 'Agotado' : 'Agregar al carrito'}
                    </>
                  )}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(product.id)}
                  className="pp-btn alt min-h-[40px] justify-center text-xs"
                >
                  <Heart
                    size={14}
                    fill={isFavorite ? 'currentColor' : 'none'}
                    aria-hidden="true"
                  />
                  {isFavorite ? 'Guardado' : 'Guardar'}
                </button>
                <button
                  type="button"
                  disabled={!isCompared && !canCompareMore}
                  onClick={() => onToggleCompare(product.id)}
                  className="pp-btn alt min-h-[40px] justify-center text-xs disabled:opacity-50"
                >
                  <Scale size={14} aria-hidden="true" />
                  {isCompared ? 'En comparador' : 'Comparar'}
                </button>
              </div>
              {!product.isServiceItem && onScheduleRepurchase ? (
                <button
                  type="button"
                  onClick={() =>
                    onScheduleRepurchase(
                      product.id,
                      DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY[product.category]
                    )
                  }
                  className="pp-btn alt min-h-[38px] w-full justify-center text-xs"
                >
                  <BellPlus size={14} aria-hidden="true" />
                  {hasReminder
                    ? 'Recordatorio de reposición activo'
                    : `Recordar reposición cada ${DEFAULT_REPURCHASE_INTERVAL_BY_CATEGORY[product.category]} días`}
                </button>
              ) : null}
            </div>

            <dl className="zm-spec-list">
              <div className="zm-spec-item">
                <dt>Especies</dt>
                <dd>{product.species.map((s) => MARKET_SPECIES_LABELS[s]).join(', ')}</dd>
              </div>
              <div className="zm-spec-item">
                <dt>Tamaños</dt>
                <dd>{product.sizes.map((s) => MARKET_SIZE_LABELS[s]).join(', ')}</dd>
              </div>
              <div className="zm-spec-item">
                <dt>Etapa de vida</dt>
                <dd>{product.ages.map((a) => MARKET_AGE_LABELS[a]).join(', ')}</dd>
              </div>
              <div className="zm-spec-item">
                <dt>Presentación</dt>
                <dd>{product.unitLabel}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Features & Composition */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2 border-t border-[var(--border-row)]">
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">Características clave</h4>
            <ul className="m-0 pl-4 space-y-1.5 text-sm text-[var(--text-muted)]">
              {product.features.map((feat) => (
                <li key={feat}>{feat}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-2">
            <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
              {product.isServiceItem ? 'Qué incluye' : 'Composición e ingredientes'}
            </h4>
            <ul className="m-0 pl-4 space-y-1.5 text-sm text-[var(--text-muted)]">
              {product.composition.map((comp) => (
                <li key={comp}>{comp}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Reviews & Submission */}
        <div className="space-y-4 pt-4 border-t border-[var(--border-row)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-base font-bold text-[var(--text-primary)] m-0">
              Valoraciones y comentarios ({ratingSummary.count})
            </h4>
            <span className="text-sm font-semibold text-[var(--text-primary)] zm-tabular">
              Promedio {ratingSummary.average} / 5
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              {productReviews.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] m-0">
                  Aún no hay comentarios. Comparte tu experiencia con otros tutores.
                </p>
              ) : (
                productReviews.map((rev) => (
                  <article
                    key={rev.id}
                    className="rounded-xl border border-[var(--border-row)] bg-[var(--bg-subtle)] p-3.5 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <strong className="text-[var(--text-primary)]">{rev.authorName}</strong>
                      <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold zm-tabular">
                        <Star size={12} fill="currentColor" aria-hidden="true" />
                        {rev.rating}.0
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[var(--text-primary)] m-0">{rev.title}</p>
                    <p className="text-xs leading-relaxed text-[var(--text-muted)] m-0">{rev.comment}</p>
                  </article>
                ))
              )}
            </div>

            <form
              onSubmit={handleReviewSubmit}
              className="rounded-xl border border-[var(--border-card)] p-4 space-y-3"
            >
              <h5 className="text-sm font-bold text-[var(--text-primary)] m-0">Escribir una reseña</h5>
              {reviewSubmitted ? (
                <p role="status" className="text-xs font-medium text-[var(--accent-text)] m-0">
                  Gracias, tu comentario se guardó en este dispositivo.
                </p>
              ) : null}
              <div className="grid grid-cols-2 gap-2.5">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Tu nombre
                  <input
                    type="text"
                    maxLength={50}
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    placeholder="Ej. María L."
                    className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)]"
                  />
                </label>
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Calificación
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)]"
                  >
                    <option value={5}>5 estrellas</option>
                    <option value={4}>4 estrellas</option>
                    <option value={3}>3 estrellas</option>
                    <option value={2}>2 estrellas</option>
                    <option value={1}>1 estrella</option>
                  </select>
                </label>
              </div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Resumen breve
                <input
                  type="text"
                  maxLength={80}
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder="Ej. Muy buena calidad"
                  className="mt-1 w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)]"
                />
              </label>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Comentario *
                <textarea
                  rows={2}
                  required
                  maxLength={320}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Cuenta cómo le fue a tu mascota con este producto o servicio."
                  className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[var(--border-input)] bg-[var(--bg-subtle)] text-xs text-[var(--text-primary)]"
                />
              </label>
              <button type="submit" className="pp-btn alt min-h-[38px] text-xs">
                Publicar valoración
              </button>
            </form>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 ? (
          <div className="space-y-3 pt-4 border-t border-[var(--border-row)]">
            <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
              Recomendaciones relacionadas
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {related.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectProduct(item.id)}
                  className="text-left rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] overflow-hidden cursor-pointer hover:border-[var(--accent-text)] transition-colors p-0"
                >
                  <div className="aspect-[16/10] bg-[var(--bg-card)]">
                    <SafeMarketImage visualKey={item.visualKey} alt={item.name} />
                  </div>
                  <div className="p-3 space-y-0.5">
                    <span className="block text-[0.7rem] text-[var(--text-muted)] uppercase">
                      {item.brand}
                    </span>
                    <strong className="block text-xs font-bold text-[var(--text-primary)] line-clamp-2">
                      {item.name}
                    </strong>
                    <span className="block text-xs font-semibold text-[var(--accent-text)] zm-tabular pt-0.5">
                      {formatMarketCop(item.priceCop)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
