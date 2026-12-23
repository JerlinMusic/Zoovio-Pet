import type { PortalMode } from '../types/zoovioPet';

export type ClinicalFormScope = 'clinical' | 'weight' | 'documents';

export interface ClinicalPermissionCheckInput {
  signedIn: boolean;
  portalMode: PortalMode;
  isVetApproved: boolean;
  scope: ClinicalFormScope;
}

export type ClinicalPermissionReasonCode =
  | 'allowed'
  | 'not_signed_in'
  | 'owner_portal'
  | 'vet_unapproved';

export interface ClinicalPermissionResult {
  allowed: boolean;
  code: ClinicalPermissionReasonCode;
  title: string;
  message: string;
}

export function validateClinicalWritePermission(
  input: ClinicalPermissionCheckInput
): ClinicalPermissionResult {
  const isWeight = input.scope === 'weight';
  const isDocuments = input.scope === 'documents';

  if (!input.signedIn) {
    return {
      allowed: false,
      code: 'not_signed_in',
      title: isWeight
        ? 'Permisos veterinarios requeridos para peso'
        : isDocuments
        ? 'Permisos veterinarios requeridos para expedientes'
        : 'Permisos veterinarios requeridos',
      message: isWeight
        ? 'Entrada bloqueada: inicia sesión con una clínica veterinaria autorizada para registrar o modificar el peso.'
        : isDocuments
        ? 'Solo visualización: inicia sesión con una clínica veterinaria autorizada para registrar, adjuntar o modificar expedientes, vacunas y exámenes.'
        : 'Entrada bloqueada: inicia sesión con una clínica veterinaria autorizada para registrar o editar eventos clínicos.',
    };
  }

  if (input.portalMode !== 'vet') {
    return {
      allowed: false,
      code: 'owner_portal',
      title: isWeight
        ? 'Registro de peso exclusivo de clínicas veterinarias'
        : isDocuments
        ? 'Expedientes, vacunas y exámenes exclusivos de clínicas veterinarias'
        : 'Registro clínico exclusivo de clínicas veterinarias',
      message: isWeight
        ? 'Entrada bloqueada en modo propietario: solo las clínicas veterinarias autorizadas pueden registrar o actualizar el peso.'
        : isDocuments
        ? 'Solo visualización en modo propietario: únicamente las clínicas veterinarias autorizadas pueden modificar o adjuntar expedientes, vacunas y exámenes. Puedes consultarlos y descargarlos.'
        : 'Entrada bloqueada en modo propietario: solo las clínicas veterinarias autorizadas pueden registrar o modificar eventos clínicos.',
    };
  }

  if (!input.isVetApproved) {
    return {
      allowed: false,
      code: 'vet_unapproved',
      title: 'Aprobación veterinaria pendiente',
      message: isWeight
        ? 'Entrada bloqueada: tu establecimiento aún requiere aprobación veterinaria activa para modificar el peso.'
        : isDocuments
        ? 'Entrada bloqueada: tu establecimiento aún requiere aprobación veterinaria activa para administrar expedientes, vacunas o exámenes.'
        : 'Entrada bloqueada: tu establecimiento aún requiere aprobación veterinaria activa para registrar o editar eventos clínicos.',
    };
  }

  return {
    allowed: true,
    code: 'allowed',
    title: 'Permiso veterinario verificado',
    message: isWeight
      ? 'Cuenta veterinaria autorizada para registrar y actualizar el peso.'
      : isDocuments
      ? 'Cuenta veterinaria autorizada para registrar, adjuntar y editar expedientes, vacunas y exámenes.'
      : 'Cuenta veterinaria autorizada para registrar y editar eventos clínicos.',
  };
}
