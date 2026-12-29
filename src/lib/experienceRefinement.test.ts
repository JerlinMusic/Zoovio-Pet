import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const readWorkspaceFile = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

test('initial loading screen displays exactly "Cargando sesión." with no technical copy', () => {
  const app = readWorkspaceFile('src/App.tsx');
  const start = app.indexOf("if (accessDecision.screen === 'loading')");
  assert.ok(start >= 0, 'loading branch should exist');
  const branch = app.slice(start, start + 900);

  assert.match(branch, /<span>Cargando sesión\.<\/span>/);
  assert.doesNotMatch(branch, /Verificando sesión y permisos de acceso/);
  assert.doesNotMatch(branch, /Firebase|servidor|permisos de acceso/i);
  assert.match(branch, /className="auth-loading-screen"/);
  assert.match(branch, /className="auth-loading-pill"/);
  assert.match(branch, /className="zoovio-brand-logo"/);
  assert.match(branch, /className="petbot-spin"/);
});

test('WorkspaceMotion route includes adminConsoleSection for seamless Admin transitions', () => {
  const app = readWorkspaceFile('src/App.tsx');
  const match = app.match(/<WorkspaceMotion route=\{[\s\S]*?\} \/>/);
  assert.ok(match, 'WorkspaceMotion element should exist');
  assert.match(match[0], /\badminConsoleSection\b/);
  assert.match(match[0], /\bzoovioVetSection\b/);
  assert.match(match[0], /\bzoovioPetSection\b/);
});

test('visual-polish-2026 avoids double animation on data-workspace-content and aligns to canonical tokens', () => {
  const css = readWorkspaceFile('src/visual-polish-2026.css');
  assert.match(css, /:not\(\[hidden\]\):not\(\[data-workspace-content\]\)/);
  assert.match(css, /var\(--zv-motion-workspace/);
  assert.match(css, /var\(--zv-motion-quick/);
  assert.match(css, /var\(--zv-motion-ease/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
});

test('unified motion tokens are shared across all five Zoovio modules with reduced-motion support', () => {
  const refinement = readWorkspaceFile('src/zoovio-visual-refinement.css');
  assert.match(refinement, /--zv-ease:\s*var\(--zv-motion-ease/);
  assert.match(refinement, /--zv-dur-fast:\s*var\(--zv-motion-quick/);
  assert.match(refinement, /--zv-dur-base:\s*var\(--zv-motion-workspace/);

  const premium = readWorkspaceFile('src/premium-ui.css');
  assert.match(premium, /\.zvi-drawer-panel\s*\{[^}]*var\(--zv-motion-quick\)/);
  assert.match(premium, /\.zvi-drawer-chevron\s*\{[^}]*var\(--zv-motion-quick\)/);
  assert.match(premium, /\.petbot-window \.petbot-msg/);
  assert.match(premium, /\.petbot-window \.petbot-msg-loading \.petbot-loading-row/);
  assert.match(premium, /\.zoovio-admin-confirm-box/);
  assert.match(premium, /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.petbot-window \.petbot-msg/);

  const admin = readWorkspaceFile('src/components/admin-console-polish.css');
  assert.match(admin, /\.zoovio-admin-kpi-card[\s\S]*var\(--zv-motion-quick/);

  const marketLive = readWorkspaceFile('src/components/zoovioMarket/zoovio-market-live.css');
  assert.match(marketLive, /\.zml-filter-chip[\s\S]*var\(--zv-motion-quick/);
  assert.match(marketLive, /\.zml-stepper-btn[\s\S]*var\(--zv-motion-quick/);
  assert.match(marketLive, /\.zml-order-card[\s\S]*var\(--zv-motion-quick/);

  const market = readWorkspaceFile('src/components/zoovioTiendas/zoovio-market.css');
  assert.match(market, /\.zm-tab[\s\S]*var\(--zv-motion-quick/);
  assert.match(market, /\.zm-card[\s\S]*var\(--zv-motion-quick/);

  const mobile = readWorkspaceFile('src/mobile-owner.css');
  assert.match(mobile, /\.zoovio-mobile-tabbar button[\s\S]*var\(--zv-motion-quick/);
});
