import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  CheckCircle2,
  History,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import { updateProviderStock } from '../../market/marketApi.ts';
import {
  MARKET_PUBLICATION_STATUS_LABELS,
  type MarketCategoryRecord,
  type MarketProductRecord,
} from '../../market/types.ts';

type StockFilter = 'all' | 'ok' | 'low' | 'out' | 'published' | 'inactive';
type StockSort = 'stock_asc' | 'stock_desc' | 'name' | 'value_desc';

interface StockMovementEntry {
  id: string;
  productId: string;
  productName: string;
  previousStock: number;
  nextStock: number;
  atIso: string;
}

export interface StoreInventoryPanelProps {
  providerId: string;
  products: MarketProductRecord[];
  categories: MarketCategoryRecord[];
  getIdToken: () => Promise<string | undefined | null>;
  onProductUpdated: (product: MarketProductRecord) => void;
  onRefresh: () => Promise<void>;
  onGoToCatalog: () => void;
  onEditProduct: (product: MarketProductRecord) => void;
  lastSyncedIso: string;
}

function readLowStockThreshold(providerId: string): number {
  if (typeof window === 'undefined' || !providerId) return 5;
  try {
    const raw = window.localStorage.getItem(`zoovio.store.lowStockThreshold.${providerId}`);
    const num = Number(raw);
    if (Number.isFinite(num) && num >= 1 && num <= 100) return Math.round(num);
  } catch {
    // ignore storage errors
  }
  return 5;
}

function formatTimeLabel(iso: string): string {
  if (!iso) return 'Sin sincronizar';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const StoreInventoryPanel: React.FC<StoreInventoryPanelProps> = ({
  providerId,
  products,
  categories,
  getIdToken,
  onProductUpdated,
  onRefresh,
  onGoToCatalog,
  onEditProduct,
  lastSyncedIso,
}) => {
  const [threshold, setThreshold] = useState<number>(() => readLowStockThreshold(providerId));
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<StockFilter>('all');
  const [sortBy, setSortBy] = useState<StockSort>('stock_asc');
  const [draftStocks, setDraftStocks] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [movements, setMovements] = useState<StockMovementEntry[]>([]);

  useEffect(() => {
    setThreshold(readLowStockThreshold(providerId));
  }, [providerId]);

  useEffect(() => {
    if (!providerId || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(`zoovio.store.lowStockThreshold.${providerId}`, String(threshold));
    } catch {
      // ignore storage errors
    }
  }, [providerId, threshold]);

  useEffect(() => {
    if (!autoSync) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (savingId) return;
      void onRefresh();
    }, 20000);
    return () => window.clearInterval(timer);
  }, [autoSync, onRefresh, savingId]);

  const categoryNames = useMemo(() => {
    const map = new Map<string, string>();
    for (const cat of categories) map.set(cat.id, cat.name);
    return map;
  }, [categories]);

  const summary = useMemo(() => {
    let totalUnits = 0;
    let totalValueCop = 0;
    let lowCount = 0;
    let outCount = 0;
    let healthyCount = 0;

    for (const p of products) {
      const stock = Math.max(0, Number(p.stock) || 0);
      totalUnits += stock;
      totalValueCop += stock * (Number(p.priceCop) || 0);
      if (stock === 0) outCount += 1;
      else if (stock <= threshold) lowCount += 1;
      else healthyCount += 1;
    }

    return {
      references: products.length,
      totalUnits,
      totalValueCop,
      lowCount,
      outCount,
      healthyCount,
    };
  }, [products, threshold]);

  const visibleProducts = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('es');
    const filtered = products.filter((product) => {
      if (filter === 'out' && product.stock > 0) return false;
      if (filter === 'low' && (product.stock <= 0 || product.stock > threshold)) return false;
      if (filter === 'ok' && product.stock <= threshold) return false;
      if (filter === 'published' && product.publicationStatus !== 'publicado') return false;
      if (filter === 'inactive' && product.publicationStatus === 'publicado') return false;
      if (!q) return true;
      const catName = categoryNames.get(product.categoryId) || product.categoryId;
      return [product.name, product.brand, catName, product.subcategory]
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(q);
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'stock_asc':
          return a.stock - b.stock || a.name.localeCompare(b.name, 'es');
        case 'stock_desc':
          return b.stock - a.stock || a.name.localeCompare(b.name, 'es');
        case 'value_desc':
          return b.stock * b.priceCop - a.stock * a.priceCop;
        case 'name':
        default:
          return a.name.localeCompare(b.name, 'es');
      }
    });
  }, [products, filter, query, sortBy, threshold, categoryNames]);

  const handleManualSync = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      await onRefresh();
      setFeedback({ tone: 'ok', text: 'Inventario sincronizado con el servidor.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo sincronizar el inventario.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const applyStockChange = async (product: MarketProductRecord, rawNext: number) => {
    const nextStock = Math.max(0, Math.round(rawNext));
    if (!Number.isFinite(nextStock) || nextStock > 1000000) {
      setFeedback({ tone: 'error', text: 'Ingresa una cantidad válida de existencias (0 a 1.000.000).' });
      return;
    }
    if (nextStock === product.stock) {
      setDraftStocks((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      return;
    }
    setSavingId(product.id);
    setFeedback(null);
    try {
      const updated = await updateProviderStock(getIdToken, product.id, nextStock);
      onProductUpdated(updated);
      setDraftStocks((prev) => {
        const next = { ...prev };
        delete next[product.id];
        return next;
      });
      setMovements((prev) => [
        {
          id: `${product.id}-${Date.now()}`,
          productId: product.id,
          productName: product.name,
          previousStock: product.stock,
          nextStock: updated.stock,
          atIso: new Date().toISOString(),
        },
        ...prev,
      ].slice(0, 12));
      setFeedback({
        tone: 'ok',
        text: `Stock de «${product.name}» actualizado: ${product.stock} → ${updated.stock} und.`,
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el stock.',
      });
    } finally {
      setSavingId(null);
    }
  };

  const stockBadgeInfo = (stock: number) => {
    if (stock <= 0) return { label: 'Agotado', cls: 'is-out' };
    if (stock <= threshold) return { label: 'Stock bajo', cls: 'is-low' };
    return { label: 'Disponible', cls: 'is-ok' };
  };

  return (
    <div className="zml-section-stack">
      <section className="zml-store-kpi-grid" aria-label="Indicadores de inventario en tiempo real">
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Referencias</span>
          <strong className="zml-kpi-value">{summary.references}</strong>
          <span className="zml-kpi-sub">{summary.healthyCount} con nivel óptimo</span>
        </article>
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Unidades en stock</span>
          <strong className="zml-kpi-value">{summary.totalUnits.toLocaleString('es-CO')}</strong>
          <span className="zml-kpi-sub">Disponibles en catálogo</span>
        </article>
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Alertas de reposición</span>
          <strong className="zml-kpi-value">{summary.lowCount + summary.outCount}</strong>
          <span className="zml-kpi-sub">
            {summary.outCount} agotados · {summary.lowCount} bajo stock (≤ {threshold})
          </span>
        </article>
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Valor del inventario</span>
          <strong className="zml-kpi-value">{formatMarketCop(summary.totalValueCop)}</strong>
          <span className="zml-kpi-sub">Precio de venta × existencias</span>
        </article>
      </section>

      {summary.outCount > 0 || summary.lowCount > 0 ? (
        <div className="zml-feedback is-warn" role="status">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>
            {summary.outCount > 0 ? (
              <>
                <strong>{summary.outCount}</strong> {summary.outCount === 1 ? 'producto agotado' : 'productos agotados'}
                {summary.lowCount > 0 ? ' y ' : '.'}
              </>
            ) : null}
            {summary.lowCount > 0 ? (
              <>
                <strong>{summary.lowCount}</strong> {summary.lowCount === 1 ? 'producto' : 'productos'} por debajo de {threshold} unidades.
              </>
            ) : null}
          </span>
          <button
            type="button"
            className="zml-inline-link"
            onClick={() => setFilter(summary.outCount > 0 ? 'out' : 'low')}
          >
            Ver prioritarios
          </button>
        </div>
      ) : null}

      {feedback ? (
        <div className={`zml-feedback ${feedback.tone === 'error' ? 'is-error' : 'is-ok'}`} role={feedback.tone === 'error' ? 'alert' : 'status'}>
          {feedback.tone === 'error' ? <AlertTriangle size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <section className="zml-panel">
        <div className="zml-section-head">
          <div>
            <h2>Control de stock en tiempo real</h2>
            <p className="zml-muted">
              Ajusta existencias al instante. El servidor valida que el stock no sea menor a las unidades reservadas en pedidos pendientes.
            </p>
          </div>
          <div className="zml-live-controls">
            <span className={`zml-live-badge${autoSync ? ' is-on' : ''}`}>
              <span className="zml-live-dot" aria-hidden="true" />
              {autoSync ? 'En vivo' : 'Manual'} · {formatTimeLabel(lastSyncedIso)}
            </span>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => setAutoSync((prev) => !prev)}
              aria-pressed={autoSync}
            >
              {autoSync ? 'Pausar auto' : 'Activar auto'}
            </button>
            <button
              type="button"
              className="pp-btn alt"
              disabled={syncing}
              onClick={() => void handleManualSync()}
            >
              <RefreshCw size={15} aria-hidden="true" className={syncing ? 'petbot-spin' : undefined} />
              {syncing ? 'Actualizando…' : 'Sincronizar'}
            </button>
          </div>
        </div>

        <div className="zml-toolbar zml-inv-toolbar">
          <div className="zml-search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="zml-input"
              aria-label="Buscar producto en inventario"
              placeholder="Buscar por nombre, marca o categoría…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <label className="zml-inv-inline-label">
            <ArrowUpDown size={14} aria-hidden="true" />
            <select
              className="zml-select"
              aria-label="Ordenar inventario"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as StockSort)}
            >
              <option value="stock_asc">Menor stock primero</option>
              <option value="stock_desc">Mayor stock primero</option>
              <option value="value_desc">Mayor valor total</option>
              <option value="name">Nombre A–Z</option>
            </select>
          </label>

          <label className="zml-inv-inline-label">
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Alerta ≤</span>
            <input
              type="number"
              min={1}
              max={100}
              className="zml-input zml-threshold-input"
              aria-label="Umbral de alerta de bajo stock"
              value={threshold}
              onChange={(e) => {
                const v = Math.max(1, Math.min(100, Number(e.target.value) || 1));
                setThreshold(v);
              }}
            />
          </label>
        </div>

        <div className="zml-chip-row" role="group" aria-label="Filtrar por estado de stock">
          {([
            ['all', `Todos (${products.length})`],
            ['out', `Agotados (${summary.outCount})`],
            ['low', `Stock bajo (${summary.lowCount})`],
            ['ok', `Disponibles (${summary.healthyCount})`],
            ['published', 'Publicados'],
            ['inactive', 'Pausados / Borrador'],
          ] as Array<[StockFilter, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className={`zml-filter-chip${filter === id ? ' is-active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {products.length === 0 ? (
          <div className="zml-empty">
            <Package size={22} aria-hidden="true" />
            <p>Aún no tienes productos registrados para controlar inventario.</p>
            <button type="button" className="pp-btn" onClick={onGoToCatalog}>
              Ir a Productos
            </button>
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="zml-empty">
            <p>Ningún producto coincide con los filtros actuales.</p>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Limpiar filtros
            </button>
          </div>
        ) : (
          <div className="zml-table-wrap">
            <table className="zml-table zml-inv-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Estado</th>
                  <th>Stock actual</th>
                  <th>Ajuste rápido</th>
                  <th>Valorizado</th>
                  <th>Ficha</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => {
                  const badge = stockBadgeInfo(product.stock);
                  const draftValue = draftStocks[product.id] ?? String(product.stock);
                  const parsedDraft = Number(draftValue);
                  const isDirty = Number.isFinite(parsedDraft) && parsedDraft !== product.stock;
                  const isSaving = savingId === product.id;

                  return (
                    <tr key={product.id} className={product.stock === 0 ? 'is-row-out' : product.stock <= threshold ? 'is-row-low' : undefined}>
                      <td>
                        <strong>{product.name}</strong>
                        <br />
                        <span className="zml-muted">
                          {[product.brand, categoryNames.get(product.categoryId) || product.categoryId, formatMarketCop(product.priceCop)]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </td>
                      <td>
                        <div className="zml-status-stack">
                          <span className={`zml-stock-pill ${badge.cls}`}>{badge.label}</span>
                          <span className={`zml-status-pill is-${product.publicationStatus}`}>
                            {MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}
                          </span>
                        </div>
                      </td>
                      <td className="zml-num">
                        <strong className={`zml-stock-qty ${badge.cls}`}>{product.stock}</strong>{' '}
                        <span className="zml-muted">und</span>
                      </td>
                      <td>
                        <div className="zml-stock-control-group">
                          <div className="zml-stepper" role="group" aria-label={`Ajustar stock de ${product.name}`}>
                            <button
                              type="button"
                              className="zml-stepper-btn"
                              aria-label={`Restar 1 unidad a ${product.name}`}
                              disabled={isSaving || product.stock <= 0}
                              onClick={() => void applyStockChange(product, product.stock - 1)}
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <input
                              type="number"
                              min={0}
                              max={1000000}
                              inputMode="numeric"
                              className="zml-input zml-stock-inline"
                              aria-label={`Unidades en stock de ${product.name}`}
                              value={draftValue}
                              disabled={isSaving}
                              onChange={(e) =>
                                setDraftStocks((prev) => ({
                                  ...prev,
                                  [product.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void applyStockChange(product, Number(draftValue));
                                }
                              }}
                            />
                            <button
                              type="button"
                              className="zml-stepper-btn"
                              aria-label={`Sumar 1 unidad a ${product.name}`}
                              disabled={isSaving}
                              onClick={() => void applyStockChange(product, product.stock + 1)}
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                          </div>

                          <div className="zml-quick-restock">
                            {isDirty ? (
                              <button
                                type="button"
                                className="pp-btn zml-btn-xs"
                                disabled={isSaving}
                                onClick={() => void applyStockChange(product, Number(draftValue))}
                              >
                                {isSaving ? 'Guardando…' : 'Aplicar'}
                              </button>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  className="pp-btn alt zml-btn-xs"
                                  disabled={isSaving}
                                  onClick={() => void applyStockChange(product, product.stock + 5)}
                                >
                                  +5
                                </button>
                                <button
                                  type="button"
                                  className="pp-btn alt zml-btn-xs"
                                  disabled={isSaving}
                                  onClick={() => void applyStockChange(product, product.stock + 10)}
                                >
                                  +10
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="zml-num">
                        {formatMarketCop(Math.max(0, product.stock) * product.priceCop)}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="pp-btn alt zml-btn-xs"
                          onClick={() => onEditProduct(product)}
                        >
                          Editar
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {movements.length > 0 ? (
        <section className="zml-panel" aria-label="Movimientos recientes de stock">
          <div className="zml-section-head">
            <div>
              <h2>
                <History size={17} aria-hidden="true" className="inline-icon" /> Ajustes recientes en esta sesión ({movements.length})
              </h2>
              <p className="zml-muted">Registro cronológico de los cambios de existencias aplicados ahora.</p>
            </div>
            <button type="button" className="pp-btn alt zml-btn-xs" onClick={() => setMovements([])}>
              Limpiar
            </button>
          </div>
          <ul className="zml-movement-list">
            {movements.map((entry) => {
              const delta = entry.nextStock - entry.previousStock;
              return (
                <li key={entry.id} className="zml-movement-item">
                  <strong>{entry.productName}</strong>
                  <span className="zml-muted zml-num">
                    {entry.previousStock} → {entry.nextStock} und
                  </span>
                  <span className={`zml-stock-pill ${delta >= 0 ? 'is-ok' : 'is-low'}`}>
                    {delta >= 0 ? `+${delta}` : delta}
                  </span>
                  <span className="zml-muted zml-num">{formatTimeLabel(entry.atIso)}</span>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
};
