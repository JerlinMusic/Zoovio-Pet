import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  canModifyAdminMember,
  formatBoundedAdminOwnerNote,
  requiresAdminDecisionReason,
  sanitizeAdminPermissions,
  validateAdminDecisionReason,
  validateAdminTeamInviteInput,
} from './adminTeam';

const readWorkspaceFile = (relativePath: string) =>
  fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8');

test('ModuleDrawer places Zoovio Market under Gobierno without Comercio group or duplicates', () => {
  const src = readWorkspaceFile('src/components/shell/ModuleDrawer.tsx');
  const groupsMatch = src.match(/const ADMIN_DRAWER_GROUPS[\s\S]*?\n\];/);
  assert.ok(groupsMatch, 'ADMIN_DRAWER_GROUPS block should exist');
  const groupsBlock = groupsMatch[0];

  assert.doesNotMatch(groupsBlock, /id:\s*'commerce'/);
  assert.doesNotMatch(groupsBlock, /label:\s*'Comercio'/);

  const marketOccurrences = groupsBlock.match(/id:\s*'market'/g) ?? [];
  assert.equal(marketOccurrences.length, 1, 'Zoovio Market must appear exactly once');

  const govMatch = groupsBlock.match(/id:\s*'governance'[\s\S]*?\]\}/);
  assert.ok(govMatch, 'governance group should exist');
  const govBlock = govMatch[0];
  assert.match(govBlock, /id:\s*'clinics'/);
  assert.match(govBlock, /id:\s*'owners'/);
  assert.match(govBlock, /id:\s*'participants'/);
  assert.match(govBlock, /id:\s*'market'/);

  // Preserve manual collapsed toggles instead of resetting all groups on section change.
  assert.doesNotMatch(src, /setCollapsedGroups\(\{\}\)/);
  assert.match(src, /event\.stopPropagation\(\)/);
});

test('AdminConsoleView syncs activeSection in useEffect and matches menu tab order', () => {
  const src = readWorkspaceFile('src/components/AdminConsoleView.tsx');
  const tabsMatch = src.match(/const ADMIN_TABS[\s\S]*?\n\];/);
  assert.ok(tabsMatch, 'ADMIN_TABS block should exist');
  const body = tabsMatch[0].slice(tabsMatch[0].indexOf('= ['));
  const keys = [...body.matchAll(/key:\s*'([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(keys, ['clinics', 'owners', 'participants', 'market', 'metrics', 'legal', 'team']);

  assert.match(src, /\[activeSection,\s*visibleTabs,\s*activeTab,\s*onSelectSection\]/);
  assert.match(src, /<AdminGlobalOverview/);
});

test('adminTeam helpers validate decision reasons, protect primary admin, and bound notes', () => {
  assert.equal(requiresAdminDecisionReason('aprobado'), false);
  assert.equal(requiresAdminDecisionReason('activo'), false);
  assert.equal(requiresAdminDecisionReason('observado'), true);
  assert.equal(requiresAdminDecisionReason('rechazado'), true);
  assert.equal(requiresAdminDecisionReason('suspendido'), true);
  assert.equal(requiresAdminDecisionReason('pausado'), true);
  assert.equal(requiresAdminDecisionReason('revocado'), true);

  assert.equal(validateAdminDecisionReason('aprobado', '').ok, true);
  assert.equal(validateAdminDecisionReason('rechazado', 'no').ok, false);
  assert.equal(validateAdminDecisionReason('suspendido', 'Falta documentación NIT').ok, true);

  assert.equal(
    canModifyAdminMember({
      actorIsSuperAdmin: true,
      targetEmail: 'jerlinmurillomoreno@gmail.com',
      bootstrapEmail: 'jerlinmurillomoreno@gmail.com',
    }),
    false
  );
  assert.equal(
    canModifyAdminMember({
      actorIsSuperAdmin: false,
      targetEmail: 'colaborador@zoovio.co',
      bootstrapEmail: 'jerlinmurillomoreno@gmail.com',
    }),
    false
  );
  assert.equal(
    canModifyAdminMember({
      actorIsSuperAdmin: true,
      targetEmail: 'colaborador@zoovio.co',
      bootstrapEmail: 'jerlinmurillomoreno@gmail.com',
    }),
    true
  );

  // Non-super-admin cannot escalate to team permission.
  const perms = sanitizeAdminPermissions('market', { team: true, market: true });
  assert.equal(perms.team, false);
  assert.equal(perms.market, true);

  // Bootstrap admin invite is blocked.
  const inviteCheck = validateAdminTeamInviteInput({
    email: 'JERLINMURILLOMORENO@GMAIL.COM',
    displayName: 'Admin',
    role: 'super_admin',
    permissions: perms,
    bootstrapEmail: 'jerlinmurillomoreno@gmail.com',
  });
  assert.equal(inviteCheck.ok, false);

  // Bounded owner notes never exceed Firestore's 300-character limit.
  const longPrev = 'x'.repeat(280);
  const formatted = formatBoundedAdminOwnerNote(longPrev, 'Pausado', 'Revisión de acceso', '2026-12-29T10:00:00.000Z');
  assert.ok(formatted.length <= 300);
  assert.match(formatted, /Revisión de acceso/);
});

test('admin governance panels use inline confirmation and contain no browser alerts/confirms', () => {
  const files = [
    'src/components/AdminVetApprovalPanel.tsx',
    'src/components/AdminStoreApprovalPanel.tsx',
    'src/components/AdminOwnerApprovalPanel.tsx',
    'src/components/AdminTeamPanel.tsx',
    'src/components/AdminGlobalOverview.tsx',
  ];
  for (const rel of files) {
    const src = readWorkspaceFile(rel);
    assert.doesNotMatch(src, /window\.alert\(|window\.confirm\(/, `${rel} must not use native dialogs`);
  }

  for (const rel of files.slice(0, 4)) {
    const src = readWorkspaceFile(rel);
    assert.match(src, /role="alertdialog"/, `${rel} should render inline alertdialog confirmation`);
  }

  const ownerSrc = readWorkspaceFile('src/components/AdminOwnerApprovalPanel.tsx');
  assert.match(ownerSrc, /Posible duplicado/);
  assert.match(ownerSrc, /conserva intactos las mascotas, expedientes y documentos clínicos/);
  assert.match(ownerSrc, /Reactivar acceso/);

  const storeSrc = readWorkspaceFile('src/components/AdminStoreApprovalPanel.tsx');
  assert.match(storeSrc, /Reactivar tienda/);
});

test('server admin summary route rejects unverified and suspended admins', () => {
  const src = readWorkspaceFile('server.ts');
  const routeIdx = src.indexOf("app.get('/api/admin/ai-core-summary'");
  assert.ok(routeIdx >= 0, 'admin summary route should exist');
  const slice = src.slice(routeIdx, routeIdx + 1200);
  assert.match(slice, /decoded\.email_verified !== true/);
  assert.match(slice, /adminDoc && adminDoc\.status !== 'suspendido'/);
});
