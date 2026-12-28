import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getRoleDefaultPermissions,
  hasAdminPermission,
  normalizeAdminEmail,
  resolveEffectiveAdminSession,
  sanitizeAdminPermissions,
  validateAdminTeamInviteInput,
} from './adminTeam.ts';

test('bootstrap admin always receives super_admin with full permissions', () => {
  const session = resolveEffectiveAdminSession({ isBootstrapAdmin: true, adminDocData: null });
  assert.equal(session.role, 'super_admin');
  assert.equal(session.isSuperAdmin, true);
  assert.equal(hasAdminPermission(session.permissions, 'team'), true);
  assert.equal(hasAdminPermission(session.permissions, 'approvals'), true);
  assert.equal(hasAdminPermission(session.permissions, 'market'), true);
});

test('non-super-admin roles never receive team management privilege', () => {
  const perms = sanitizeAdminPermissions('market', {
    approvals: true,
    market: true,
    team: true,
  });
  assert.equal(perms.market, true);
  assert.equal(perms.approvals, true);
  assert.equal(perms.team, false);

  const session = resolveEffectiveAdminSession({
    isBootstrapAdmin: false,
    adminDocData: {
      role: 'approvals',
      permissions: { approvals: true, team: true, market: false, participants: false, metrics: true, legal: false },
    },
  });
  assert.equal(session.isSuperAdmin, false);
  assert.equal(session.permissions.team, false);
  assert.equal(session.permissions.approvals, true);
});

test('validateAdminTeamInviteInput rejects invalid email, empty permissions, and bootstrap email', () => {
  const badEmail = validateAdminTeamInviteInput({
    email: 'invalid',
    displayName: 'Maria',
    role: 'approvals',
    permissions: getRoleDefaultPermissions('approvals'),
  });
  assert.equal(badEmail.ok, false);

  const bootstrap = validateAdminTeamInviteInput({
    email: 'JERLINMURILLOMORENO@GMAIL.COM',
    displayName: 'Jerlin',
    role: 'support',
    permissions: getRoleDefaultPermissions('support'),
    bootstrapEmail: 'jerlinmurillomoreno@gmail.com',
  });
  assert.equal(bootstrap.ok, false);

  const emptyPerms = validateAdminTeamInviteInput({
    email: 'colab@zoovio.co',
    displayName: 'Carlos',
    role: 'support',
    permissions: {
      approvals: false,
      participants: false,
      metrics: false,
      legal: false,
      market: false,
      team: false,
    },
  });
  assert.equal(emptyPerms.ok, false);

  const valid = validateAdminTeamInviteInput({
    email: '  Maria@Zoovio.CO ',
    displayName: 'María López',
    role: 'market',
    permissions: {
      ...getRoleDefaultPermissions('market'),
      team: true,
    },
    notes: 'Encargada de tiendas',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.email, normalizeAdminEmail('Maria@Zoovio.CO'));
    assert.equal(valid.data.permissions.team, false);
    assert.equal(valid.data.permissions.market, true);
  }
});
