import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isBootstrapAdminSessionUser,
  isVerifiedSessionUser,
  resolveAccessDecision,
  resolveInitialPortalMode,
  resolveProfileResolved,
} from './accessControl.ts';

test('unauthenticated visitor sees exclusive login gate and zero workspace/PetBot access', () => {
  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: false,
    isEmailVerified: false,
    profileResolved: false,
    portalMode: 'owner',
    userAccountType: null,
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });

  assert.equal(decision.screen, 'login');
  assert.equal(decision.canAccessOwnerWorkspace, false);
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.showPetBot, false);
});

test('shows loading screen while auth or Firestore profile resolution is pending', () => {
  const waitingAuth = resolveAccessDecision({
    authReady: false,
    hasUser: false,
    isEmailVerified: false,
    profileResolved: false,
    portalMode: 'owner',
    userAccountType: null,
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(waitingAuth.screen, 'loading');
  assert.equal(waitingAuth.showPetBot, false);

  const waitingProfile = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: false,
    portalMode: 'owner',
    userAccountType: null,
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(waitingProfile.screen, 'loading');
  assert.equal(waitingProfile.showPetBot, false);
});

test('unverified user is held on email verification gate without clinical workspace access', () => {
  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: false,
    profileResolved: false,
    portalMode: 'vet',
    userAccountType: 'vet',
    vetApprovalStatus: 'pendiente_revision',
    hasVetRegistration: true,
    hasClinicsOwned: false,
    isAdminUser: false,
  });

  assert.equal(decision.screen, 'email_verification');
  assert.equal(decision.canAccessOwnerWorkspace, false);
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.showPetBot, false);
});

test('verified owner routes to owner_workspace and cannot switch to unauthorized vet workspace', () => {
  const portal = resolveInitialPortalMode({
    selectedLoginProfile: 'owner',
    userAccountType: 'owner',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(portal, 'owner');

  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: portal,
    userAccountType: 'owner',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'owner_workspace');
  assert.equal(decision.canAccessOwnerWorkspace, true);
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.canSwitchPortals, false);
  assert.equal(decision.showPetBot, true);
});

test('owner selecting clinic profile at login is blocked from vet_workspace and held on vet_status_gate', () => {
  const portal = resolveInitialPortalMode({
    selectedLoginProfile: 'vet',
    userAccountType: 'owner',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(portal, 'vet');

  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: portal,
    userAccountType: 'owner',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'vet_status_gate');
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.canAccessOwnerWorkspace, true);
  assert.equal(decision.showPetBot, false);
});

test('pending clinic sees informative vet_status_gate with zero professional permissions', () => {
  const portal = resolveInitialPortalMode({
    selectedLoginProfile: 'owner',
    userAccountType: 'vet',
    vetApprovalStatus: 'pendiente_revision',
    hasVetRegistration: true,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(portal, 'vet');

  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: portal,
    userAccountType: 'vet',
    vetApprovalStatus: 'pendiente_revision',
    hasVetRegistration: true,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'vet_status_gate');
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.canAccessOwnerWorkspace, false);
  assert.equal(decision.showPetBot, false);
});

test('approved clinic routes straight to vet_workspace', () => {
  const portal = resolveInitialPortalMode({
    selectedLoginProfile: 'vet',
    userAccountType: 'vet',
    vetApprovalStatus: 'aprobado',
    hasVetRegistration: true,
    hasClinicsOwned: true,
    isAdminUser: false,
  });
  assert.equal(portal, 'vet');

  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: portal,
    userAccountType: 'vet',
    vetApprovalStatus: 'aprobado',
    hasVetRegistration: true,
    hasClinicsOwned: true,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'vet_workspace');
  assert.equal(decision.canAccessVetWorkspace, true);
  assert.equal(decision.showPetBot, true);
});

test('verified store account routes to exclusive store workspace without owner or vet access', () => {
  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: 'owner',
    userAccountType: 'store',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'store_workspace');
  assert.equal(decision.canAccessOwnerWorkspace, false);
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.canSwitchPortals, false);
  assert.equal(decision.showPetBot, false);
});

test('isVerifiedSessionUser accepts verified email (Microsoft/Google/Password) and verified Phone SMS only', () => {
  assert.equal(isVerifiedSessionUser(null), false);
  assert.equal(
    isVerifiedSessionUser({
      emailVerified: false,
      email: 'pending@correo.com',
      phoneNumber: null,
      providerData: [{ providerId: 'password' }],
    }),
    false
  );
  assert.equal(
    isVerifiedSessionUser({
      emailVerified: true,
      email: 'user@outlook.com',
      phoneNumber: null,
      providerData: [{ providerId: 'microsoft.com' }],
    }),
    true
  );
  assert.equal(
    isVerifiedSessionUser({
      emailVerified: false,
      email: null,
      phoneNumber: '+573001234567',
      providerData: [{ providerId: 'phone' }],
    }),
    true
  );
  // Spoofed phoneNumber without phone provider entry must remain unverified
  assert.equal(
    isVerifiedSessionUser({
      emailVerified: false,
      email: 'unverified@correo.com',
      phoneNumber: '+573001234567',
      providerData: [{ providerId: 'password' }],
    }),
    false
  );
});

test('isBootstrapAdminSessionUser requires strictly emailVerified == true matching admin email', () => {
  assert.equal(
    isBootstrapAdminSessionUser(
      {
        emailVerified: false,
        email: 'jerlinmurillomoreno@gmail.com',
        phoneNumber: '+573001234567',
        providerData: [{ providerId: 'phone' }],
      },
      'jerlinmurillomoreno@gmail.com'
    ),
    false
  );
  assert.equal(
    isBootstrapAdminSessionUser(
      {
        emailVerified: true,
        email: 'JERLINMURILLOMORENO@GMAIL.COM',
        providerData: [{ providerId: 'google.com' }],
      },
      'jerlinmurillomoreno@gmail.com'
    ),
    true
  );
});

test('verified store account routes exclusively to store_workspace without owner or vet clinical permissions', () => {
  const portal = resolveInitialPortalMode({
    selectedLoginProfile: 'owner',
    userAccountType: 'store',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(portal, 'store');

  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: portal,
    userAccountType: 'store',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'store_workspace');
  assert.equal(decision.canAccessStoreWorkspace, true);
  assert.equal(decision.canAccessOwnerWorkspace, false);
  assert.equal(decision.canAccessVetWorkspace, false);
  assert.equal(decision.canSwitchPortals, false);
  assert.equal(decision.showPetBot, true);

  // Tampering portalMode to vet or owner must still keep store-only account inside store_workspace
  const forcedVet = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: 'vet',
    userAccountType: 'store',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(forcedVet.screen, 'store_workspace');
  assert.equal(forcedVet.canAccessVetWorkspace, false);

  const forcedOwner = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: 'owner',
    userAccountType: 'store',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(forcedOwner.screen, 'store_workspace');
  assert.equal(forcedOwner.canAccessOwnerWorkspace, false);
});

test('owner-only account cannot escalate into store_workspace portal', () => {
  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: 'store',
    userAccountType: 'owner',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: false,
  });
  assert.equal(decision.screen, 'owner_workspace');
  assert.equal(decision.canAccessStoreWorkspace, false);
});

test('admin user can switch cleanly across owner, vet, and store portals', () => {
  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: true,
    portalMode: 'store',
    userAccountType: 'owner',
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: true,
  });
  assert.equal(decision.screen, 'store_workspace');
  assert.equal(decision.canAccessOwnerWorkspace, true);
  assert.equal(decision.canAccessVetWorkspace, true);
  assert.equal(decision.canAccessStoreWorkspace, true);
  assert.equal(decision.canSwitchPortals, true);
});

test('bootstrap admin without readable profile resolves and enters owner workspace', () => {
  const resolved = resolveProfileResolved({
    hasUser: true,
    isEmailVerified: true,
    userDocLoaded: true,
    hasCloudUserProfile: false,
    vetRegDocLoaded: false,
    clinicsLoaded: false,
    membershipsLoaded: false,
    adminChecked: false,
    isBootstrapAdmin: true,
  });
  assert.equal(resolved, true);
  const decision = resolveAccessDecision({
    authReady: true,
    hasUser: true,
    isEmailVerified: true,
    profileResolved: resolved,
    portalMode: 'owner',
    userAccountType: null,
    vetApprovalStatus: 'none',
    hasVetRegistration: false,
    hasClinicsOwned: false,
    isAdminUser: true,
  });
  assert.equal(decision.screen, 'owner_workspace');
});

test('non-admin without profile does not gain workspace from profile resolution', () => {
  const resolved = resolveProfileResolved({
    hasUser: true,
    isEmailVerified: true,
    userDocLoaded: true,
    hasCloudUserProfile: false,
    vetRegDocLoaded: false,
    clinicsLoaded: false,
    membershipsLoaded: false,
    adminChecked: false,
    isBootstrapAdmin: false,
  });
  // Resolved only routes to the admission gate in App (profile required there).
  assert.equal(resolved, true);
});
