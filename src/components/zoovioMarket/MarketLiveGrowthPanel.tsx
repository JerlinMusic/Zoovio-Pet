import React, { useEffect, useState } from 'react';
import {
  confirmMarketReminder,
  createMarketSubscription,
  fetchMarketRewards,
  fetchMarketSubscriptions,
  patchMarketSubscription,
  redeemMarketReward,
  skipMarketReminder,
} from '../../market/marketApi.ts';
import type { MarketProductRecord } from '../../market/types.ts';

interface MarketLiveGrowthPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
  demoCommerce?: boolean;
  products?: MarketProductRecord[];
  onStatusMessage?: (msg: string) => void;
}

const DEMO_SUBSCRIPTIONS = [
  { id: 'demo-sub-1', productName: 'Croquetas adultas', frequencyDays: 30, status: 'activa', quantity: 1 },
];
const DEMO_REWARDS = { points: 180, lifetimePoints: 240, tier: 'plata' };
const DEMO_CATALOG = [
  { id: 'envio_gratis', name: 'Envío gratis en el próximo pedido', pointsCost: 150 },
  { id: 'descuento_5k', name: 'Descuento de $5.000 COP', pointsCost: 200 },
];

export const MarketLiveGrowthPanel: React.FC<MarketLiveGrowthPanelProps> = ({
  getIdToken,
  demoCommerce = false,
  products = [],
  onStatusMessage,
}) => {
  const [subscriptions, setSubscriptions] = useState<Array<Record<string, unknown>>>(demoCommerce ? DEMO_SUBSCRIPTIONS : []);
  const [reminders, setReminders] = useState<Array<Record<string, unknown>>>(
    demoCommerce
      ? [{ id: 'demo-rem-1', productName: 'Croquetas adultas', status: 'pendiente', message: 'Reposición sugerida. Confirma para agregar al carrito. Sin cobro automático.' }]
      : []
  );
  const [account, setAccount] = useState(demoCommerce ? DEMO_REWARDS : { points: 0, lifetimePoints: 0, tier: 'bronce' });
  const [catalog, setCatalog] = useState(demoCommerce ? DEMO_CATALOG : []);
  const [productId, setProductId] = useState(products[0]?.id || '');
  const [frequencyDays, setFrequencyDays] = useState('30');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = async () => {
    if (demoCommerce || !getIdToken) return;
    const [growth, rewards] = await Promise.all([fetchMarketSubscriptions(getIdToken), fetchMarketRewards(getIdToken)]);
    setSubscriptions(growth.subscriptions);
    setReminders(growth.reminders);
    setAccount(rewards.account);
    setCatalog(rewards.catalog);
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar Rewards y reposición.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoCommerce]);

  useEffect(() => {
    if (!productId && products[0]?.id) setProductId(products[0].id);
  }, [productId, products]);

  return (
    <section className="zml-panel zml-growth" aria-label="Compras recurrentes y Zoovio Rewards">
      <h3>Compras recurrentes y Zoovio Rewards</h3>
      <p className="zml-muted">
        Las suscripciones son voluntarias. Zoovio genera recordatorios y deja el pedido pendiente de tu confirmación. No hay cobro automático.
      </p>
      {error ? <p className="zml-status" role="alert">{error}</p> : null}
      {notice ? <p className="zml-muted" role="status">{notice}</p> : null}

      <div className="zml-growth-grid">
        <article className="zml-provider-block">
          <strong>Zoovio Rewards</strong>
          <p>Nivel {account.tier} · {account.points} puntos disponibles · {account.lifetimePoints} acumulados</p>
          <div className="zml-actions">
            {catalog.map((item) => (
              <button
                key={item.id}
                type="button"
                className="pp-btn alt"
                onClick={async () => {
                  if (demoCommerce) {
                    setNotice(`Canje demo de ${item.name}. El saldo real se valida en el servidor.`);
                    return;
                  }
                  try {
                    await redeemMarketReward(getIdToken, item.id);
                    setNotice(`Canjeaste ${item.name}.`);
                    onStatusMessage?.(`Canjeaste ${item.name}.`);
                    await reload();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'No se pudo canjear.');
                  }
                }}
              >
                Canjear {item.name} ({item.pointsCost} pts)
              </button>
            ))}
          </div>
        </article>

        <article className="zml-provider-block">
          <strong>Suscripción voluntaria</strong>
          <div className="zml-toolbar">
            <select className="zml-select" aria-label="Producto para reposición" value={productId} onChange={(event) => setProductId(event.target.value)}>
              {(products.length ? products : [{ id: 'demoProdFood', name: 'Croquetas adultas' }]).map((product) => (
                <option key={product.id} value={product.id}>{product.name}</option>
              ))}
            </select>
            <select className="zml-select" aria-label="Frecuencia" value={frequencyDays} onChange={(event) => setFrequencyDays(event.target.value)}>
              {[15, 30, 45, 60, 90].map((days) => (
                <option key={days} value={days}>Cada {days} días</option>
              ))}
            </select>
            <button
              type="button"
              className="pp-btn"
              onClick={async () => {
                if (demoCommerce) {
                  setSubscriptions((current) => [...current, { id: `demo-sub-${current.length + 1}`, productName: 'Producto demo', frequencyDays: Number(frequencyDays), status: 'activa', quantity: 1 }]);
                  setNotice('Suscripción demo creada. Sin cobro automático.');
                  return;
                }
                try {
                  await createMarketSubscription(getIdToken, { productId, quantity: 1, frequencyDays: Number(frequencyDays) });
                  setNotice('Suscripción voluntaria creada. No hay cobro automático.');
                  await reload();
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'No se pudo crear la suscripción.');
                }
              }}
            >
              Crear suscripción
            </button>
          </div>
          {subscriptions.length === 0 ? <p className="zml-muted">Aún no tienes suscripciones.</p> : subscriptions.map((subscription) => (
            <div key={String(subscription.id)} className="zml-actions">
              <span>{String(subscription.productName)} · cada {String(subscription.frequencyDays)} días · {String(subscription.status)}</span>
              {(['pausar', 'reanudar', 'cancelar'] as const).map((action) => (
                <button
                  key={action}
                  type="button"
                  className="pp-btn alt"
                  onClick={async () => {
                    if (demoCommerce) {
                      setSubscriptions((current) => current.map((item) => item.id === subscription.id ? { ...item, status: action === 'pausar' ? 'pausada' : action === 'reanudar' ? 'activa' : 'cancelada' } : item));
                      return;
                    }
                    try {
                      await patchMarketSubscription(getIdToken, String(subscription.id), { action });
                      await reload();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No se pudo actualizar la suscripción.');
                    }
                  }}
                >
                  {action}
                </button>
              ))}
              <button
                type="button"
                className="pp-btn alt"
                onClick={async () => {
                  if (demoCommerce) {
                    setSubscriptions((current) => current.map((item) => item.id === subscription.id ? { ...item, frequencyDays: 45 } : item));
                    return;
                  }
                  try {
                    await patchMarketSubscription(getIdToken, String(subscription.id), { action: 'frecuencia', frequencyDays: 45 });
                    await reload();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'No se pudo cambiar la frecuencia.');
                  }
                }}
              >
                Cambiar a 45 días
              </button>
            </div>
          ))}
        </article>
      </div>

      <article className="zml-provider-block">
        <strong>Recordatorios de reposición</strong>
        {reminders.length === 0 ? <p className="zml-muted">No hay recordatorios pendientes.</p> : reminders.map((reminder) => (
          <div key={String(reminder.id)} className="zml-actions">
            <span>{String(reminder.message || reminder.productName)} · {String(reminder.status)}</span>
            {reminder.status === 'pendiente' ? (
              <>
                <button
                  type="button"
                  className="pp-btn"
                  onClick={async () => {
                    if (demoCommerce) {
                      setReminders((current) => current.map((item) => item.id === reminder.id ? { ...item, status: 'confirmado' } : item));
                      setNotice('Recordatorio demo confirmado. El producto se agregaría al carrito real.');
                      return;
                    }
                    try {
                      await confirmMarketReminder(getIdToken, String(reminder.id));
                      setNotice('Producto agregado al carrito. Confirma el checkout para comprar.');
                      await reload();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No se pudo confirmar.');
                    }
                  }}
                >
                  Confirmar y agregar al carrito
                </button>
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={async () => {
                    if (demoCommerce) {
                      setReminders((current) => current.map((item) => item.id === reminder.id ? { ...item, status: 'omitido' } : item));
                      return;
                    }
                    try {
                      await skipMarketReminder(getIdToken, String(reminder.id));
                      await reload();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No se pudo omitir.');
                    }
                  }}
                >
                  Omitir
                </button>
              </>
            ) : null}
          </div>
        ))}
      </article>
    </section>
  );
};
