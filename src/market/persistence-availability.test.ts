import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIST_INDEX = path.join(ROOT, 'dist', 'index.html');
const SAFE_MARKET_UNAVAILABLE = {
  error: 'Zoovio Market no está disponible temporalmente.',
  code: 'MARKET_PERSISTENCE_UNAVAILABLE',
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        server.close();
        reject(new Error('No free port'));
        return;
      }
      const port = address.port;
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
    server.on('error', reject);
  });
}

function ensureProductionIndex(): { createdDist: boolean; createdIndex: boolean } {
  const distDir = path.join(ROOT, 'dist');
  const createdDist = !fs.existsSync(distDir);
  if (createdDist) fs.mkdirSync(distDir, { recursive: true });
  const createdIndex = !fs.existsSync(DIST_INDEX);
  if (createdIndex) {
    fs.writeFileSync(DIST_INDEX, '<!doctype html><title>Zoovio Pet</title><p>ok</p>\n');
  }
  return { createdDist, createdIndex };
}

function restoreProductionIndex(state: { createdDist: boolean; createdIndex: boolean }): void {
  if (state.createdIndex && fs.existsSync(DIST_INDEX)) fs.unlinkSync(DIST_INDEX);
  if (state.createdDist) {
    const distDir = path.join(ROOT, 'dist');
    if (fs.existsSync(distDir) && fs.readdirSync(distDir).length === 0) fs.rmdirSync(distDir);
  }
}

function productionEnv(port: number): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.GOOGLE_APPLICATION_CREDENTIALS;
  delete env.FIRESTORE_EMULATOR_HOST;
  delete env.FIREBASE_CONFIG;
  delete env.FIREBASE_AUTH_EMULATOR_HOST;
  delete env.FIREBASE_STORAGE_EMULATOR_HOST;
  env.NODE_ENV = 'production';
  env.PORT = String(port);
  env.DISABLE_HMR = 'true';
  return env;
}

async function waitForHealth(baseUrl: string, child: ChildProcess, timeoutMs = 25_000): Promise<void> {
  const started = Date.now();
  let lastError = 'server did not become ready';
  while (Date.now() - started < timeoutMs) {
    if (child.exitCode != null) {
      throw new Error(`server exited before becoming ready (code ${child.exitCode})`);
    }
    try {
      const response = await fetch(`${baseUrl}/api/health`);
      if (response.status === 200) return;
      lastError = `health status ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'health request failed';
    }
    await sleep(150);
  }
  throw new Error(lastError);
}

function assertSafeMarketUnavailable(status: number, raw: string, body: unknown): void {
  assert.equal(status, 503);
  assert.deepEqual(body, SAFE_MARKET_UNAVAILABLE);
  assert.equal(raw.includes('NO_ADC_FOUND'), false);
  assert.equal(raw.includes('node_modules'), false);
  assert.equal(/stack/i.test(raw), false);
  assert.equal(raw.includes('GOOGLE_APPLICATION_CREDENTIALS'), false);
  assert.equal(/\n\s+at\s+/.test(raw), false);
}

describe('Market persistence isolation in production without Admin credentials', () => {
  it('keeps health and the site up while Market returns a safe 503', async () => {
    const indexState = ensureProductionIndex();
    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
      cwd: ROOT,
      env: productionEnv(port),
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const pid = child.pid;
    let stdout = '';
    let stderr = '';
    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    try {
      await waitForHealth(baseUrl, child);
      assert.equal(child.exitCode, null);
      assert.equal(child.pid, pid);

      const health = await fetch(`${baseUrl}/api/health`);
      const healthBody = await health.json() as { ok?: boolean; status?: string };
      assert.equal(health.status, 200);
      assert.equal(healthBody.ok, true);
      assert.equal(healthBody.status, 'ok');

      const home = await fetch(`${baseUrl}/`);
      assert.equal(home.status, 200);

      const marketCalls: Array<{ path: string; init?: RequestInit }> = [
        { path: '/api/market/categories' },
        { path: '/api/market/products' },
        { path: '/api/market/services' },
        { path: '/api/market/cart' },
        { path: '/api/market/subscriptions' },
        { path: '/api/market/rewards' },
        { path: '/api/market/notifications' },
        { path: '/api/market/returns' },
        { path: '/api/market/admin/trust-alerts' },
        { path: '/api/market/admin/analytics' },
        { path: '/api/market/provider/analytics' },
        {
          path: '/api/market/checkout',
          init: {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ idempotencyKey: 'isolation-check' }),
          },
        },
        {
          path: '/api/market/support/query',
          init: {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ message: 'estado de mis pedidos' }),
          },
        },
      ];

      for (const call of marketCalls) {
        const response = await fetch(`${baseUrl}${call.path}`, call.init);
        const raw = await response.text();
        let body: unknown = {};
        try {
          body = JSON.parse(raw);
        } catch {
          body = raw;
        }
        assertSafeMarketUnavailable(response.status, raw, body);
        assert.equal(child.exitCode, null, `${call.path} must not crash the server`);
        assert.equal(child.pid, pid);
      }

      const healthAfter = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthAfter.status, 200);
      const healthAfterBody = await healthAfter.json() as { ok?: boolean };
      assert.equal(healthAfterBody.ok, true);

      const combinedLogs = `${stdout}\n${stderr}`;
      assert.equal(combinedLogs.includes('"mode":"memory"'), false);
      assert.equal(child.exitCode, null);
      assert.equal(child.killed, false);
    } finally {
      if (child.exitCode == null) {
        child.kill('SIGTERM');
        const exited = await Promise.race([
          new Promise<boolean>((resolve) => child.once('exit', () => resolve(true))),
          sleep(4000).then(() => false),
        ]);
        if (!exited && child.exitCode == null) child.kill('SIGKILL');
      }
      restoreProductionIndex(indexState);
    }
  });
});
