import type { AccessDecision } from '../lib/accessControl';
import type { ExpedienteViewMode, OwnerWorkspaceTab, ZoovioVetSectionId } from '../lib/workspaceNavigation';
import type { Clinic, MedicationPlan, PortalMode } from '../types/zoovioPet';

export type ZoovioModuleId =
  | 'zoovio_pet'
  | 'zoovio_health'
  | 'zoovio_connect'
  | 'zoovio_tiendas'
  | 'petbot_ia'
  | 'zoovio_vet'
  | 'zoovio_admin';

export interface ZoovioModuleDefinition {
  id: ZoovioModuleId;
  name: string;
  shortLabel: string;
  tagline: string;
  audience: 'owner' | 'shared' | 'vet' | 'admin';
}

export const ZOOVIO_MODULES: ReadonlyArray<ZoovioModuleDefinition> = [
  {
    id: 'zoovio_pet',
    name: 'Zoovio Pet',
    shortLabel: 'Pet',
    tagline: 'Gestión de mascotas, perfil activo e identificación QR',
    audience: 'owner',
  },
  {
    id: 'zoovio_health',
    name: 'Zoovio Health',
    shortLabel: 'Health',
    tagline: 'Expediente sanitario, vacunas, completitud e historial de peso',
    audience: 'shared',
  },
  {
    id: 'zoovio_connect',
    name: 'Zoovio Connect',
    shortLabel: 'Connect',
    tagline: 'Reservas, mapa de clínicas, tratamientos y chat directo',
    audience: 'shared',
  },
  {
    id: 'zoovio_tiendas',
    name: 'Zoovio Market',
    shortLabel: 'Market',
    tagline: 'Comida, ropa, accesorios y servicios no veterinarios para mascotas',
    audience: 'shared',
  },
  {
    id: 'petbot_ia',
    name: 'PetBot IA',
    shortLabel: 'PetBot IA',
    tagline: 'Asistente inteligente transversal, OCR y recordatorios',
    audience: 'shared',
  },
  {
    id: 'zoovio_vet',
    name: 'Zoovio Vet',
    shortLabel: 'Vet',
    tagline: 'Agenda clínica, fichas recibidas y registro sanitario autorizado',
    audience: 'vet',
  },
  {
    id: 'zoovio_admin',
    name: 'Zoovio Admin',
    shortLabel: 'Admin',
    tagline: 'Administración interna y validación de establecimientos',
    audience: 'admin',
  },
] as const;

export function canAccessModule(
  moduleId: ZoovioModuleId,
  accessDecision: AccessDecision,
  isAdminUser: boolean
): boolean {
  switch (moduleId) {
    case 'zoovio_admin':
      return isAdminUser;
    case 'zoovio_vet':
      return accessDecision.canAccessVetWorkspace || accessDecision.canSwitchPortals;
    case 'zoovio_pet':
      return accessDecision.canAccessOwnerWorkspace;
    case 'zoovio_health':
    case 'zoovio_connect':
      return accessDecision.canAccessOwnerWorkspace || accessDecision.canAccessVetWorkspace;
    case 'zoovio_tiendas':
      return (
        accessDecision.canAccessOwnerWorkspace ||
        accessDecision.canAccessVetWorkspace ||
        accessDecision.screen === 'store_workspace'
      );
    case 'petbot_ia':
      return accessDecision.showPetBot;
    default:
      return false;
  }
}

export function getAuthorizedModules(
  accessDecision: AccessDecision,
  isAdminUser: boolean
): ZoovioModuleDefinition[] {
  return ZOOVIO_MODULES.filter((mod) => canAccessModule(mod.id, accessDecision, isAdminUser));
}

export function resolveActiveModuleId(params: {
  adminConsoleOpen: boolean;
  tiendasOpen?: boolean;
  isAdminUser: boolean;
  portalMode: PortalMode;
  ownerTab: OwnerWorkspaceTab;
  expedienteViewMode?: ExpedienteViewMode;
  vetSection?: ZoovioVetSectionId;
  ownerIntentModule?: 'zoovio_pet' | 'zoovio_health' | null;
}): ZoovioModuleId {
  if (params.adminConsoleOpen && params.isAdminUser) {
    return 'zoovio_admin';
  }
  if (params.tiendasOpen) {
    return 'zoovio_tiendas';
  }
  if (params.portalMode === 'vet') {
    if (params.vetSection === 'historia') return 'zoovio_health';
    if (params.vetSection === 'mensajes' || params.vetSection === 'seguimientos') return 'zoovio_connect';
    return 'zoovio_vet';
  }
  if (params.ownerTab === 'reservas' || params.ownerTab === 'tratamientos' || params.ownerTab === 'chat') {
    return 'zoovio_connect';
  }
  if (params.ownerTab === 'pasaporte') {
    return 'zoovio_pet';
  }
  if (params.ownerIntentModule === 'zoovio_health' || (!params.ownerIntentModule && params.expedienteViewMode === 'timeline')) {
    return 'zoovio_health';
  }
  return params.ownerIntentModule || 'zoovio_pet';
}

export interface ClinicResolutionResult {
  clinic: Clinic | null;
  matchedBy: 'clinicOwnerId' | 'prescribedBy' | 'fallback' | 'none';
}

function normalizeLookupText(value: string | undefined | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function resolveClinicForMedicationPlan(
  plan: Pick<MedicationPlan, 'clinicOwnerId' | 'prescribedBy'>,
  clinics: ReadonlyArray<Clinic>
): ClinicResolutionResult {
  if (!clinics || clinics.length === 0) {
    return { clinic: null, matchedBy: 'none' };
  }

  if (plan.clinicOwnerId) {
    const byOwner = clinics.find((c) => c.ownerId && c.ownerId === plan.clinicOwnerId);
    if (byOwner) {
      return { clinic: byOwner, matchedBy: 'clinicOwnerId' };
    }
  }

  const normalizedPrescriber = normalizeLookupText(plan.prescribedBy);
  if (normalizedPrescriber) {
    const byNameOrVet = clinics.find((c) => {
      const clinicName = normalizeLookupText(c.name);
      const vetName = normalizeLookupText(c.vetName);
      return (
        (clinicName && (clinicName.includes(normalizedPrescriber) || normalizedPrescriber.includes(clinicName))) ||
        (vetName && (vetName.includes(normalizedPrescriber) || normalizedPrescriber.includes(vetName)))
      );
    });
    if (byNameOrVet) {
      return { clinic: byNameOrVet, matchedBy: 'prescribedBy' };
    }
  }

  const activeFirst = clinics.find((c) => c.isActive !== false) || clinics[0];
  return {
    clinic: activeFirst || null,
    matchedBy: activeFirst ? 'fallback' : 'none',
  };
}
