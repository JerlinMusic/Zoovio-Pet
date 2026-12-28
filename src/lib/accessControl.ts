import type { AccountType, PortalMode, VetApprovalStatus } from '../types/zoovioPet';

export type AccessScreen =
  | 'loading'
  | 'login'
  | 'email_verification'
  | 'owner_workspace'
  | 'vet_workspace'
  | 'vet_status_gate'
  | 'store_workspace';

export interface AccessDecisionInput {
  authReady: boolean;
  hasUser: boolean;
  isEmailVerified: boolean;
  profileResolved: boolean;
  portalMode: PortalMode;
  userAccountType: AccountType | null;
  vetApprovalStatus: VetApprovalStatus;
  hasVetRegistration: boolean;
  hasClinicsOwned: boolean;
  hasActiveClinicMembership?: boolean;
  isClinicActive?: boolean;
  isAdminUser: boolean;
  hasStoreAccess?: boolean;
}

export interface AccessDecision {
  screen: AccessScreen;
  canAccessOwnerWorkspace: boolean;
  canAccessVetWorkspace: boolean;
  canAccessStoreWorkspace: boolean;
  canSwitchPortals: boolean;
  showPetBot: boolean;
}

export function resolveInitialPortalMode(params: {
  selectedLoginProfile: AccountType;
  userAccountType: AccountType | null;
  vetApprovalStatus: VetApprovalStatus;
  hasVetRegistration: boolean;
  hasClinicsOwned: boolean;
  hasActiveClinicMembership?: boolean;
  isClinicActive?: boolean;
  isAdminUser: boolean;
  hasStoreAccess?: boolean;
}): PortalMode {
  const clinicActive = params.isClinicActive !== false;
  const hasApprovedVetAccess =
    params.isAdminUser ||
    (clinicActive &&
      (params.vetApprovalStatus === 'aprobado' ||
        params.hasActiveClinicMembership === true));
  const hasStoreAccess =
    params.isAdminUser ||
    params.userAccountType === 'store' ||
    params.hasStoreAccess === true;

  if (params.userAccountType === 'store' && !hasApprovedVetAccess && !params.isAdminUser) {
    return 'store';
  }

  if (params.selectedLoginProfile === 'store' && hasStoreAccess) {
    return 'store';
  }

  if (hasApprovedVetAccess) {
    if (
      params.selectedLoginProfile === 'vet' ||
      params.userAccountType === 'vet' ||
      params.hasActiveClinicMembership === true
    ) {
      return 'vet';
    }
    return 'owner';
  }

  if (
    params.selectedLoginProfile === 'vet' ||
    params.userAccountType === 'vet' ||
    params.hasVetRegistration
  ) {
    return 'vet';
  }

  return 'owner';
}

export interface SessionUserLike {
  emailVerified?: boolean | null;
  email?: string | null;
  phoneNumber?: string | null;
  providerData?: ReadonlyArray<{ providerId?: string | null } | null> | null;
}

export function isVerifiedSessionUser(user: SessionUserLike | null | undefined): boolean {
  if (!user) return false;
  if (user.emailVerified === true) return true;
  return Boolean(
    user.phoneNumber &&
      Array.isArray(user.providerData) &&
      user.providerData.some((provider) => provider?.providerId === 'phone')
  );
}

export function isBootstrapAdminSessionUser(
  user: SessionUserLike | null | undefined,
  bootstrapAdminEmail: string
): boolean {
  return Boolean(
    user &&
      user.emailVerified === true &&
      (user.email || '').trim().toLowerCase() === bootstrapAdminEmail.trim().toLowerCase()
  );
}

export function resolveProfileResolved(input: {
  hasUser: boolean;
  isEmailVerified: boolean;
  userDocLoaded: boolean;
  hasCloudUserProfile: boolean;
  vetRegDocLoaded: boolean;
  clinicsLoaded: boolean;
  membershipsLoaded: boolean;
  adminChecked: boolean;
  isBootstrapAdmin: boolean;
}): boolean {
  if (!input.hasUser) return false;
  if (!input.isEmailVerified) return true;
  // Bootstrap admin is admitted by verified email (rules isAdminFast); a
  // missing/unreadable users profile or profile-gated listeners must not
  // dead-end sign-in. Firestore rules still enforce real data access.
  if (input.isBootstrapAdmin && input.userDocLoaded) return true;
  if (input.userDocLoaded && !input.hasCloudUserProfile) return true;
  return Boolean(
    input.userDocLoaded &&
      input.vetRegDocLoaded &&
      input.clinicsLoaded &&
      input.membershipsLoaded &&
      input.adminChecked
  );
}

export function resolveAccessDecision(input: AccessDecisionInput): AccessDecision {
  if (!input.authReady) {
    return {
      screen: 'loading',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: false,
      canSwitchPortals: false,
      showPetBot: false,
    };
  }

  if (!input.hasUser) {
    return {
      screen: 'login',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: false,
      canSwitchPortals: false,
      showPetBot: false,
    };
  }

  if (!input.isEmailVerified) {
    return {
      screen: 'email_verification',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: false,
      canSwitchPortals: false,
      showPetBot: false,
    };
  }

  if (!input.profileResolved) {
    return {
      screen: 'loading',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: false,
      canSwitchPortals: false,
      showPetBot: false,
    };
  }

  const clinicActive = input.isClinicActive !== false;
  const canAccessVetWorkspace =
    input.isAdminUser ||
    (clinicActive &&
      (input.vetApprovalStatus === 'aprobado' ||
        input.hasActiveClinicMembership === true));
  const canAccessStoreWorkspace =
    input.isAdminUser ||
    input.userAccountType === 'store' ||
    input.hasStoreAccess === true;
  const canAccessOwnerWorkspace =
    input.isAdminUser ||
    (input.userAccountType !== 'vet' && input.userAccountType !== 'store') ||
    canAccessVetWorkspace;
  const canSwitchPortals =
    input.isAdminUser ||
    canAccessVetWorkspace ||
    input.userAccountType === 'vet' ||
    input.hasVetRegistration ||
    (canAccessStoreWorkspace && (canAccessOwnerWorkspace || canAccessVetWorkspace));

  if (input.portalMode === 'store') {
    if (canAccessStoreWorkspace) {
      return {
        screen: 'store_workspace',
        canAccessOwnerWorkspace,
        canAccessVetWorkspace,
        canAccessStoreWorkspace: true,
        canSwitchPortals,
        showPetBot: true,
      };
    }
    // Unauthorized store portal attempt falls back strictly to owner/vet permitted workspace
    if (canAccessVetWorkspace && input.userAccountType === 'vet') {
      return {
        screen: 'vet_workspace',
        canAccessOwnerWorkspace,
        canAccessVetWorkspace: true,
        canAccessStoreWorkspace: false,
        canSwitchPortals,
        showPetBot: true,
      };
    }
    if (canAccessOwnerWorkspace) {
      return {
        screen: 'owner_workspace',
        canAccessOwnerWorkspace: true,
        canAccessVetWorkspace,
        canAccessStoreWorkspace: false,
        canSwitchPortals,
        showPetBot: true,
      };
    }
    return {
      screen: 'vet_status_gate',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: false,
      canSwitchPortals,
      showPetBot: false,
    };
  }

  if (input.userAccountType === 'store' && !input.isAdminUser) {
    return {
      screen: 'store_workspace',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: true,
      canSwitchPortals: false,
      showPetBot: false,
    };
  }

  if (input.portalMode === 'vet') {
    if (canAccessVetWorkspace) {
      return {
        screen: 'vet_workspace',
        canAccessOwnerWorkspace,
        canAccessVetWorkspace: true,
        canAccessStoreWorkspace,
        canSwitchPortals,
        showPetBot: true,
      };
    }

    // Store-only accounts cannot open vet workspace or vet_status_gate; return to store workspace
    if (input.userAccountType === 'store' && canAccessStoreWorkspace && !input.isAdminUser) {
      return {
        screen: 'store_workspace',
        canAccessOwnerWorkspace: false,
        canAccessVetWorkspace: false,
        canAccessStoreWorkspace: true,
        canSwitchPortals: false,
        showPetBot: true,
      };
    }

    return {
      screen: 'vet_status_gate',
      canAccessOwnerWorkspace,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace,
      canSwitchPortals,
      showPetBot: false,
    };
  }

  // Store-only accounts cannot enter owner clinical/pet workspace
  if (input.userAccountType === 'store' && !canAccessOwnerWorkspace && !input.isAdminUser) {
    return {
      screen: 'store_workspace',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace: true,
      canSwitchPortals: false,
      showPetBot: true,
    };
  }

  // If a vet-only unapproved account is somehow in owner portal mode without owner eligibility,
  // still require vet status gate rather than granting unrelated owner workspace.
  if (input.userAccountType === 'vet' && !canAccessVetWorkspace && !input.isAdminUser) {
    return {
      screen: 'vet_status_gate',
      canAccessOwnerWorkspace: false,
      canAccessVetWorkspace: false,
      canAccessStoreWorkspace,
      canSwitchPortals: false,
      showPetBot: false,
    };
  }

  return {
    screen: 'owner_workspace',
    canAccessOwnerWorkspace: true,
    canAccessVetWorkspace,
    canAccessStoreWorkspace,
    canSwitchPortals,
    showPetBot: true,
  };
}
