import type express from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { buildAdminAnalytics, buildProviderAnalytics } from './analytics.ts';
import {
  confirmReminder,
  createSubscription,
  processDueSubscriptions,
  skipReminder,
  suggestReplenishmentFromHistory,
  updateSubscription,
} from './growth.ts';
import { getOrCreateShippingConfig, notifyShipmentChange, saveProviderShippingConfig, sanitizeTrackingUpdate } from './logistics.ts';
import { answerOwnerMarketSupport } from './petbotOrders.ts';
import { requestOrderReturn } from './returns.ts';
import { publicRewardCatalog, redeemReward, syncBuyerRewardsFromPaidOrders } from './rewards.ts';
import type { MarketStore } from './store.ts';
import { moderateTrustTarget, resolveTrustAlert, scanMarketTrust } from './trust.ts';
import type { MarketOrderRecord, MarketProviderRecord } from './types.ts';
import { isMarketId, sanitizeMarketText } from './validation.ts';

export interface MarketFase4RouteDeps {
  store: MarketStore;
  requireUser: (req: express.Request, res: express.Response) => Promise<DecodedIdToken | null>;
  requireAdmin: (req: express.Request, res: express.Response) => Promise<DecodedIdToken | null>;
  requireApprovedProvider: (
    req: express.Request,
    res: express.Response
  ) => Promise<{ user: DecodedIdToken; provider: MarketProviderRecord } | null>;
}

export function registerMarketFase4Routes(router: express.Router, deps: MarketFase4RouteDeps): void {
  router.get('/subscriptions', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      await processDueSubscriptions(deps.store, user.uid);
      const [subscriptions, reminders, history] = await Promise.all([
        deps.store.listSubscriptionsByBuyer(user.uid),
        deps.store.listRemindersByBuyer(user.uid),
        suggestReplenishmentFromHistory(deps.store, user.uid),
      ]);
      res.json({ subscriptions, reminders, history, autoCharge: false });
    } catch {
      res.status(503).json({ error: 'Las compras recurrentes no están disponibles.' });
    }
  });

  router.post('/subscriptions', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const result = await createSubscription(deps.store, user.uid, (req.body || {}) as Record<string, unknown>);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.status(201).json({ subscription: result, autoCharge: false });
    } catch {
      res.status(503).json({ error: 'No se pudo crear la suscripción.' });
    }
  });

  router.patch('/subscriptions/:subscriptionId', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    const subscriptionId = sanitizeMarketText(req.params.subscriptionId, 128);
    if (!isMarketId(subscriptionId)) {
      res.status(400).json({ error: 'Suscripción inválida.' });
      return;
    }
    try {
      const result = await updateSubscription(deps.store, user.uid, subscriptionId, (req.body || {}) as Record<string, unknown>);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json({ subscription: result });
    } catch {
      res.status(503).json({ error: 'No se pudo actualizar la suscripción.' });
    }
  });

  router.post('/reminders/:reminderId/confirm', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const result = await confirmReminder(deps.store, user.uid, sanitizeMarketText(req.params.reminderId, 128));
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json(result);
    } catch {
      res.status(503).json({ error: 'No se pudo confirmar el recordatorio.' });
    }
  });

  router.post('/reminders/:reminderId/skip', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const result = await skipReminder(deps.store, user.uid, sanitizeMarketText(req.params.reminderId, 128));
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json({ reminder: result });
    } catch {
      res.status(503).json({ error: 'No se pudo omitir el recordatorio.' });
    }
  });

  router.get('/rewards', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const account = await syncBuyerRewardsFromPaidOrders(deps.store, user.uid);
      const ledger = await deps.store.listRewardLedgerByBuyer(user.uid);
      res.json({ account, ledger, catalog: publicRewardCatalog() });
    } catch {
      res.status(503).json({ error: 'Zoovio Rewards no está disponible.' });
    }
  });

  router.post('/rewards/redeem', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const result = await redeemReward(deps.store, user.uid, (req.body || {}).rewardId);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.json(result);
    } catch {
      res.status(503).json({ error: 'No se pudo canjear la recompensa.' });
    }
  });

  router.get('/notifications', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      res.json({ notifications: await deps.store.listNotificationsByBuyer(user.uid) });
    } catch {
      res.status(503).json({ error: 'Las notificaciones no están disponibles.' });
    }
  });

  router.post('/returns', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const result = await requestOrderReturn(deps.store, user.uid, (req.body || {}) as Record<string, unknown>);
      if ('error' in result) {
        res.status(409).json({ error: result.error });
        return;
      }
      res.status(201).json({ returnRequest: result });
    } catch {
      res.status(503).json({ error: 'No se pudo registrar la devolución.' });
    }
  });

  router.get('/returns', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      res.json({ returns: await deps.store.listReturnsByBuyer(user.uid) });
    } catch {
      res.status(503).json({ error: 'Las devoluciones no están disponibles.' });
    }
  });

  router.post('/support/query', async (req, res) => {
    const user = await deps.requireUser(req, res);
    if (!user) return;
    try {
      const result = await answerOwnerMarketSupport({
        store: deps.store,
        buyerUid: user.uid,
        message: sanitizeMarketText((req.body || {}).message, 500),
      });
      res.json(result);
    } catch {
      res.status(503).json({ error: 'La consulta de pedidos no está disponible.' });
    }
  });

  router.get('/provider/shipping', async (req, res) => {
    const scoped = await deps.requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      res.json({ config: await getOrCreateShippingConfig(deps.store, scoped.provider.id) });
    } catch {
      res.status(503).json({ error: 'La configuración de envíos no está disponible.' });
    }
  });

  router.patch('/provider/shipping', async (req, res) => {
    const scoped = await deps.requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      const result = await saveProviderShippingConfig(deps.store, scoped.provider.id, (req.body || {}) as Record<string, unknown>);
      if ('error' in result) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ config: result });
    } catch {
      res.status(503).json({ error: 'No se pudo guardar la logística.' });
    }
  });

  router.get('/provider/analytics', async (req, res) => {
    const scoped = await deps.requireApprovedProvider(req, res);
    if (!scoped) return;
    try {
      res.json({ analytics: await buildProviderAnalytics(deps.store, scoped.provider.id) });
    } catch {
      res.status(503).json({ error: 'Las métricas de la tienda no están disponibles.' });
    }
  });

  router.get('/admin/analytics', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      await scanMarketTrust(deps.store);
      res.json({ analytics: await buildAdminAnalytics(deps.store) });
    } catch {
      res.status(503).json({ error: 'La analítica comercial no está disponible.' });
    }
  });

  router.get('/admin/trust-alerts', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      await scanMarketTrust(deps.store);
      res.json({ alerts: await deps.store.listTrustAlerts() });
    } catch {
      res.status(503).json({ error: 'Las alertas de protección comercial no están disponibles.' });
    }
  });

  router.post('/admin/trust-alerts/:alertId/resolve', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    try {
      const result = await resolveTrustAlert(
        deps.store,
        sanitizeMarketText(req.params.alertId, 128),
        admin.uid,
        sanitizeMarketText((req.body || {}).notes, 240)
      );
      if ('error' in result) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json({ alert: result });
    } catch {
      res.status(503).json({ error: 'No se pudo resolver la alerta.' });
    }
  });

  router.post('/admin/trust/moderate', async (req, res) => {
    const admin = await deps.requireAdmin(req, res);
    if (!admin) return;
    const action = sanitizeMarketText((req.body || {}).action, 40);
    const targetId = sanitizeMarketText((req.body || {}).targetId, 128);
    if ((action !== 'pausar_producto' && action !== 'suspender_proveedor') || !isMarketId(targetId)) {
      res.status(400).json({ error: 'Acción de moderación inválida.' });
      return;
    }
    try {
      const result = await moderateTrustTarget(
        deps.store,
        admin.uid,
        action,
        targetId,
        sanitizeMarketText((req.body || {}).notes, 240)
      );
      if ('error' in result) {
        res.status(404).json({ error: result.error });
        return;
      }
      res.json(result);
    } catch {
      res.status(503).json({ error: 'No se pudo aplicar la moderación.' });
    }
  });
}

export async function applyProviderShipmentTracking(
  store: MarketStore,
  suborder: MarketOrderRecord,
  body: Record<string, unknown>
): Promise<void> {
  const shipments = await store.listShipmentsByProvider(suborder.providerId);
  const shipment = shipments.find((item) => item.suborderId === suborder.id);
  if (!shipment) return;
  const tracking = sanitizeTrackingUpdate(body);
  const previous = shipment.status;
  const next = {
    ...shipment,
    carrier: tracking.carrier || shipment.carrier,
    trackingCode: tracking.trackingCode || shipment.trackingCode,
    updatedAtIso: new Date().toISOString(),
  };
  await store.upsertShipment(next);
  await notifyShipmentChange(store, next, previous);
}
