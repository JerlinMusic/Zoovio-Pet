import React, { useMemo, useState } from 'react';
import { Scale, Sparkles } from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import {
  buildDeterministicAssistantReply,
  compareOfficialProducts,
  detectClinicalMarketRequest,
  deterministicSmartSearch,
  listPublicAiCatalog,
  MARKET_AI_DISCLAIMER,
  MARKET_CLINICAL_REFERRAL_ES,
  recommendOfficialProducts,
  type MarketAiCatalogProduct,
  type MarketAssistantResult,
  type MarketCompareResult,
  type MarketPetProfileInput,
  type MarketRecommendationItem,
} from '../../market/intelligence.ts';
import { addMarketCartItem, postMarketAi } from '../../market/marketApi.ts';
import type { MarketProductRecord, MarketProviderPublic } from '../../market/types.ts';

interface MarketLiveAiPanelProps {
  products: MarketProductRecord[];
  providers: MarketProviderPublic[];
  pets: MarketPetProfileInput[];
  getIdToken?: () => Promise<string | undefined | null>;
  demoCommerce?: boolean;
  compareIds: string[];
  onToggleCompare: (productId: string) => void;
  onOpenProduct: (productId: string) => void;
  onDemoAdd?: (productId: string) => void;
  onStatusMessage?: (msg: string) => void;
}

export const MarketLiveAiPanel: React.FC<MarketLiveAiPanelProps> = ({
  products,
  providers,
  pets,
  getIdToken,
  demoCommerce = false,
  compareIds,
  onToggleCompare,
  onOpenProduct,
  onDemoAdd,
  onStatusMessage,
}) => {
  const catalog = useMemo(
    () =>
      listPublicAiCatalog(
        products,
        new Map(
          providers.map((provider) => [
            provider.id,
            {
              ...provider,
              ownerUid: '',
              nit: '',
              contactName: '',
              contactEmail: '',
              contactPhone: '',
              address: '',
              reviewedByUid: '',
              reviewNotes: '',
            },
          ])
        )
      ),
    [products, providers]
  );

  const [smartQuery, setSmartQuery] = useState('alimento para perro adulto con presupuesto de 90 mil');
  const [searching, setSearching] = useState(false);
  const [searchExplanation, setSearchExplanation] = useState('');
  const [searchResults, setSearchResults] = useState<MarketAiCatalogProduct[]>([]);
  const [recommendations, setRecommendations] = useState<MarketRecommendationItem[]>([]);
  const [compareResult, setCompareResult] = useState<(MarketCompareResult & { usedGemini?: boolean }) | null>(null);
  const [assistantInput, setAssistantInput] = useState('');
  const [assistant, setAssistant] = useState<MarketAssistantResult | null>(null);
  const [busyAssistant, setBusyAssistant] = useState(false);

  const canCallApi = Boolean(getIdToken) && !demoCommerce;

  const addProduct = async (productId: string, name: string) => {
    if (demoCommerce || !getIdToken) {
      onDemoAdd?.(productId);
      onStatusMessage?.(`«${name}» se agregó al carrito de demostración.`);
      return;
    }
    try {
      await addMarketCartItem(getIdToken, productId, 1);
      onStatusMessage?.(`«${name}» se agregó al carrito oficial.`);
    } catch (err) {
      onStatusMessage?.(err instanceof Error ? err.message : 'No se pudo agregar al carrito.');
    }
  };

  const runSearch = async () => {
    setSearching(true);
    try {
      if (detectClinicalMarketRequest(smartQuery)) {
        setSearchResults([]);
        setSearchExplanation(MARKET_CLINICAL_REFERRAL_ES);
        return;
      }
      if (canCallApi) {
        const payload = await postMarketAi<{
          products: MarketAiCatalogProduct[];
          explanation: string;
        }>(getIdToken, 'search', { query: smartQuery, pets });
        setSearchResults(payload.products || []);
        setSearchExplanation(payload.explanation || '');
      } else {
        const local = deterministicSmartSearch(catalog, smartQuery, 8);
        setSearchResults(local.products);
        setSearchExplanation(
          `Búsqueda determinista: ${local.intent.need || 'catálogo'} ${local.intent.species || ''} ${
            local.intent.maxPriceCop ? `hasta ${formatMarketCop(local.intent.maxPriceCop)}` : ''
          }. ${MARKET_AI_DISCLAIMER}`
        );
      }
    } catch (err) {
      const local = deterministicSmartSearch(catalog, smartQuery, 8);
      setSearchResults(local.products);
      setSearchExplanation(err instanceof Error ? `${err.message} Se usó el respaldo local.` : MARKET_AI_DISCLAIMER);
    } finally {
      setSearching(false);
    }
  };

  const runRecommendations = async () => {
    try {
      if (canCallApi) {
        const payload = await postMarketAi<{ recommendations: MarketRecommendationItem[] }>(getIdToken, 'recommendations', { pets });
        setRecommendations(payload.recommendations || []);
      } else {
        setRecommendations(recommendOfficialProducts({ catalog, pets, limit: 6 }));
      }
    } catch {
      setRecommendations(recommendOfficialProducts({ catalog, pets, limit: 6 }));
    }
  };

  const runCompare = async () => {
    if (compareIds.length < 2) {
      onStatusMessage?.('Selecciona al menos dos productos para comparar.');
      return;
    }
    try {
      if (canCallApi) {
        const payload = await postMarketAi<MarketCompareResult>(getIdToken, 'compare', { productIds: compareIds, pets });
        setCompareResult(payload);
      } else {
        const selected = catalog.filter((item) => compareIds.includes(item.id));
        setCompareResult(compareOfficialProducts({ products: selected, pets }));
      }
    } catch {
      const selected = catalog.filter((item) => compareIds.includes(item.id));
      setCompareResult(compareOfficialProducts({ products: selected, pets }));
    }
  };

  const runAssistant = async () => {
    if (!assistantInput.trim()) return;
    setBusyAssistant(true);
    try {
      if (detectClinicalMarketRequest(assistantInput)) {
        setAssistant({
          blocked: true,
          reply: MARKET_CLINICAL_REFERRAL_ES,
          products: [],
          compareProductIds: [],
          disclaimer: MARKET_AI_DISCLAIMER,
        });
        return;
      }
      if (canCallApi) {
        const payload = await postMarketAi<MarketAssistantResult>(getIdToken, 'assistant', {
          message: assistantInput,
          pets,
        });
        setAssistant(payload);
      } else {
        setAssistant(buildDeterministicAssistantReply({ message: assistantInput, catalog, pets }));
      }
    } catch {
      setAssistant(buildDeterministicAssistantReply({ message: assistantInput, catalog, pets }));
    } finally {
      setBusyAssistant(false);
    }
  };

  return (
    <>
      <section className="zml-panel" aria-label="Búsqueda inteligente de Zoovio Market">
        <p className="zml-kicker">Fase 3 · Inteligencia artificial</p>
        <h3>Búsqueda inteligente del catálogo oficial</h3>
        <p className="zml-muted">
          Describe especie, edad, necesidad o presupuesto. El servidor filtra productos publicados y aprobados antes de consultar Gemini.
        </p>
        <div className="zml-toolbar">
          <input
            id="zmlSmartSearch"
            className="zml-input"
            value={smartQuery}
            onChange={(event) => setSmartQuery(event.target.value)}
            placeholder="Ej. shampoo suave para gato por menos de 40 mil"
            aria-label="Búsqueda inteligente"
          />
          <button type="button" className="pp-btn" onClick={() => void runSearch()} disabled={searching}>
            <Sparkles size={15} aria-hidden="true" />
            {searching ? 'Buscando…' : 'Buscar con IA'}
          </button>
        </div>
        {searchExplanation ? <p className="zml-muted">{searchExplanation}</p> : null}
        {searchResults.length > 0 ? (
          <div className="zml-grid">
            {searchResults.map((product) => (
              <article key={`smart-${product.id}`} className="zml-card">
                <div className="zml-card-body">
                  <strong>{product.name}</strong>
                  <span className="zml-muted">{product.brand} · {product.providerName}</span>
                  <span className="zml-price">{formatMarketCop(product.priceCop)}</span>
                  <div className="zml-actions">
                    <button type="button" className="pp-btn alt" onClick={() => onOpenProduct(product.id)}>Ver ficha</button>
                    <button type="button" className="pp-btn" onClick={() => void addProduct(product.id, product.name)} disabled={product.stock <= 0}>
                      Agregar
                    </button>
                    <button type="button" className={`pp-btn alt ${compareIds.includes(product.id) ? '' : ''}`} onClick={() => onToggleCompare(product.id)}>
                      {compareIds.includes(product.id) ? 'Quitar' : 'Comparar'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <section className="zml-panel" aria-label="Recomendaciones personalizadas">
        <h3>Recomendaciones y compatibilidad</h3>
        <p className="zml-muted">
          Se usan especie, tamaño, etapa e historial de compras. No se envían datos clínicos de Zoovio Health.
        </p>
        <button type="button" className="pp-btn alt" onClick={() => void runRecommendations()}>
          Ver recomendaciones
        </button>
        {recommendations.length > 0 ? (
          <div className="zml-grid">
            {recommendations.map((item) => (
              <article key={`reco-${item.product.id}`} className="zml-card">
                <div className="zml-card-body">
                  <strong>{item.product.name}</strong>
                  <span className="zml-price">{formatMarketCop(item.product.priceCop)}</span>
                  {item.compatibility.map((mark) => (
                    <span key={`${item.product.id}-${mark.petName}`} className={`zml-compat ${mark.compatible ? 'is-ok' : 'is-no'}`}>
                      {mark.label}
                    </span>
                  ))}
                  <span className="zml-muted">{item.matchReasons.join(' · ')}</span>
                  <button type="button" className="pp-btn" onClick={() => void addProduct(item.product.id, item.product.name)}>
                    Agregar al carrito
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

      <section className="zml-panel" aria-label="Comparador de productos">
        <h3>Comparador de productos</h3>
        <p className="zml-muted">Compara precio, proveedor, stock, especies y beneficios. Seleccionados: {compareIds.length}</p>
        <div className="zml-chip-row">
          {products.slice(0, 8).map((product) => (
            <button
              key={`cmp-chip-${product.id}`}
              type="button"
              className={`zml-chip ${compareIds.includes(product.id) ? 'is-active' : ''}`}
              onClick={() => onToggleCompare(product.id)}
            >
              {product.name}
            </button>
          ))}
        </div>
        <button type="button" className="pp-btn" onClick={() => void runCompare()}>
          <Scale size={15} aria-hidden="true" />
          Comparar seleccionados
        </button>
        {compareResult ? (
          <div className="zml-compare-wrap">
            <div className="zml-compare-grid">
              {compareResult.columns.map((column) => (
                <article key={column.productId} className={`zml-compare-col ${compareResult.recommendedProductId === column.productId ? 'is-pick' : ''}`}>
                  <strong>{column.name}</strong>
                  <span>{formatMarketCop(column.priceCop)}</span>
                  <span className="zml-muted">{column.providerName}</span>
                  <span>Stock: {column.stock}</span>
                  <span>Especies: {column.species.join(', ')}</span>
                  <ul>
                    {column.benefits.map((benefit) => (
                      <li key={benefit}>{benefit}</li>
                    ))}
                  </ul>
                  {column.compatibility.map((mark) => (
                    <span key={`${column.productId}-${mark.petName}`} className={`zml-compat ${mark.compatible ? 'is-ok' : 'is-no'}`}>
                      {mark.label}
                    </span>
                  ))}
                </article>
              ))}
            </div>
            <p>{compareResult.recommendation}</p>
            <p className="zml-muted">{compareResult.disclaimer}</p>
          </div>
        ) : null}
      </section>

      <section className="zml-panel" aria-label="Asistente de compras">
        <h3>Asistente de compras</h3>
        <p className="zml-muted">Descubre, compara y agrega productos del catálogo oficial al carrito real. No diagnostica ni prescribe.</p>
        <div className="zml-toolbar">
          <input
            className="zml-input"
            value={assistantInput}
            onChange={(event) => setAssistantInput(event.target.value)}
            placeholder="Quiero un juguete para mi perro"
            aria-label="Mensaje para el asistente de compras"
          />
          <button type="button" className="pp-btn" onClick={() => void runAssistant()} disabled={busyAssistant}>
            Preguntar
          </button>
        </div>
        {assistant ? (
          <div className="zml-assistant-reply">
            <p>{assistant.reply}</p>
            <div className="zml-grid">
              {assistant.products.map((product) => (
                <article key={`asst-${product.productId}`} className="zml-card">
                  <div className="zml-card-body">
                    <strong>{product.name}</strong>
                    <span className="zml-muted">{product.providerName}</span>
                    <span className="zml-price">{formatMarketCop(product.priceCop)}</span>
                    <div className="zml-actions">
                      <button type="button" className="pp-btn" onClick={() => void addProduct(product.productId, product.name)}>
                        Agregar al carrito
                      </button>
                      <button type="button" className="pp-btn alt" onClick={() => onToggleCompare(product.productId)}>
                        Comparar
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
            <p className="zml-muted">{assistant.disclaimer}</p>
          </div>
        ) : null}
      </section>
    </>
  );
};
