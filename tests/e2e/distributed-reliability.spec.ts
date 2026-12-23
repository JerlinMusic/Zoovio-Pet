import { test, expect } from '@playwright/test';

test('independent tabs preserve pending operations and serialize replay on reconnect', async ({ context, page }) => {
  const second = await context.newPage();
  await Promise.all([page.goto('/'), second.goto('/')]);
  const uid = 'reliability_synthetic_account';
  const modulePath = '/src/lib/offlineSync.ts';
  for (const tab of [page, second]) {
    await tab.evaluate(async (path) => { await import(/* @vite-ignore */ path); }, modulePath);
  }
  await context.setOffline(true);
  const persist = (tab: typeof page, id: string) => tab.evaluate(async ({ path, uid, id }) => {
    const sync = await import(/* @vite-ignore */ path);
    return sync.persistJournalOperation(uid, {
      opId: id, kind: 'revoke_qr_token', tokenId: id, createdAtIso: new Date().toISOString(),
    });
  }, { path: modulePath, uid, id });
  expect(await Promise.all([persist(page, 'tab-a'), persist(second, 'tab-b')])).toEqual([true, true]);
  const pending = () => page.evaluate(async ({ path, uid }) => {
    const sync = await import(/* @vite-ignore */ path);
    return sync.loadSyncOutbox(uid).map((op: { opId: string }) => op.opId).sort();
  }, { path: modulePath, uid });
  expect(await pending()).toEqual(['tab-a', 'tab-b']);

  await context.setOffline(false);
  const replay = (tab: typeof page) => tab.evaluate(async ({ path, uid }) => {
    const sync = await import(/* @vite-ignore */ path);
    return sync.withOutboxFlushLock(uid, async () => {
      const executed: string[] = [];
      const result = await sync.flushOfflineOutbox({
        uid, outbox: sync.loadSyncOutbox(uid), journal: true,
        executeOp: async (op: {opId: string}) => {
          await new Promise(resolve => setTimeout(resolve, 100));
          executed.push(op.opId);
        },
      });
      return { executed, syncedCount: result.syncedCount };
    });
  }, { path: modulePath, uid });
  const results = await Promise.all([replay(page), replay(second)]);
  expect(results.flatMap(result => result.executed).sort()).toEqual(['tab-a', 'tab-b']);
  expect(results.reduce((sum, result) => sum + result.syncedCount, 0)).toBe(2);
  expect(await pending()).toEqual([]);
  await second.close();
});
