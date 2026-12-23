import type {
  ClinicalFileMetadata,
  ClinicVetOp,
  HealthAccessGrant,
  Pet,
  PetSpecies,
  ProvisionalLinkVerificationOptions,
  ProvisionalPatientRecord,
  VetRoleId,
} from '../types/zoovioPet';

export const ALLOWED_PROVISIONAL_LINK_ROLES: ReadonlySet<VetRoleId> = new Set([
  'admin_establecimiento',
  'director_medico',
  'medico_veterinario',
  'especialista',
]);

export interface ProvisionalLinkValidationInput {
  operatorRole: VetRoleId;
  provisional: ProvisionalPatientRecord;
  targetPet: Pick<Pet, 'id' | 'name' | 'species' | 'ownerId' | 'microchip'> & {
    zoovioId?: string;
  };
  isOwnedByClinicAccount?: boolean;
  activeGrant?: HealthAccessGrant | null;
  verification: ProvisionalLinkVerificationOptions;
  isCloudMode: boolean;
}

export interface ProvisionalLinkValidationResult {
  allowed: boolean;
  code?:
    | 'ROLE_FORBIDDEN'
    | 'ALREADY_LINKED'
    | 'IDENTITY_CONFIRMATION_REQUIRED'
    | 'CONFIRMATION_NOTE_TOO_SHORT'
    | 'SPECIES_MISMATCH_BLOCKED'
    | 'MICROCHIP_MISMATCH_BLOCKED'
    | 'CLINICAL_WRITE_GRANT_REQUIRED';
  message: string;
}

export function validateProvisionalLinkCandidate(
  input: ProvisionalLinkValidationInput
): ProvisionalLinkValidationResult {
  if (!ALLOWED_PROVISIONAL_LINK_ROLES.has(input.operatorRole)) {
    return {
      allowed: false,
      code: 'ROLE_FORBIDDEN',
      message: `El rol "${input.operatorRole}" no tiene permiso clínico para vincular pacientes provisionales a ZV-PET.`,
    };
  }

  if (input.provisional.status === 'vinculado_con_consentimiento' && input.provisional.linkedPetId) {
    return {
      allowed: false,
      code: 'ALREADY_LINKED',
      message: `Esta ficha provisional ya fue vinculada al expediente ${input.provisional.linkedPetId}.`,
    };
  }

  if (!input.verification?.identityConfirmed) {
    return {
      allowed: false,
      code: 'IDENTITY_CONFIRMATION_REQUIRED',
      message:
        'Debes confirmar explícitamente la verificación de identidad entre la ficha provisional y el expediente ZV-PET.',
    };
  }

  const note = (input.verification.confirmationNote || '').trim();
  if (note.length < 8) {
    return {
      allowed: false,
      code: 'CONFIRMATION_NOTE_TOO_SHORT',
      message:
        'Ingresa una nota de verificación mínima de 8 caracteres (ej. verificación presencial de tutor/microchip).',
    };
  }

  const provSpecies: PetSpecies = input.provisional.species;
  const targetSpecies: PetSpecies = input.targetPet.species;
  if (provSpecies !== targetSpecies && !input.verification.allowSpeciesOverride) {
    return {
      allowed: false,
      code: 'SPECIES_MISMATCH_BLOCKED',
      message: `Bloqueado: la especie provisional (${provSpecies}) no coincide con la del expediente destino (${targetSpecies}). No se permite fusión automática por nombre.`,
    };
  }

  const provChip = (input.provisional.microchip || '').trim().toLowerCase();
  const targetChip = (input.targetPet.microchip || '').trim().toLowerCase();
  if (provChip && targetChip && provChip !== targetChip) {
    return {
      allowed: false,
      code: 'MICROCHIP_MISMATCH_BLOCKED',
      message: `Bloqueado: conflicto de microchip (${input.provisional.microchip} vs ${input.targetPet.microchip}).`,
    };
  }

  if (input.isCloudMode && !input.isOwnedByClinicAccount) {
    const grant = input.activeGrant;
    const isGrantValid =
      grant &&
      grant.status === 'active' &&
      grant.scope === 'clinical_write' &&
      (!grant.expiresAtIso || new Date(grant.expiresAtIso).getTime() > Date.now());
    if (!isGrantValid) {
      return {
        allowed: false,
        code: 'CLINICAL_WRITE_GRANT_REQUIRED',
        message:
          'Se requiere autorización clinical_write vigente del tutor en Zoovio Health para vincular el expediente.',
      };
    }
  }

  return {
    allowed: true,
    message: 'Validación de vínculo clínico aprobada.',
  };
}

export interface RelinkedVetOpUpdate {
  opId: string;
  patch: {
    petId: string;
    ownerId: string;
    payloadJson: string;
    updatedAtIso: string;
  };
}

export function planProvisionalChildOpRelinks(params: {
  provisionalId: string;
  targetPetId: string;
  targetOwnerId: string;
  clinicId: string;
  clinicOps: ClinicVetOp[];
  nowIso: string;
}): RelinkedVetOpUpdate[] {
  const updates: RelinkedVetOpUpdate[] = [];
  for (const op of params.clinicOps) {
    if (op.id === params.provisionalId) continue;
    if (op.clinicId !== params.clinicId) continue;
    if (op.petId !== params.provisionalId) continue;

    let parsedPayload: Record<string, unknown> = {};
    try {
      const candidate = JSON.parse(op.payloadJson || '{}');
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        parsedPayload = candidate as Record<string, unknown>;
      }
    } catch {
      parsedPayload = {};
    }

    const enrichedPayload = {
      ...parsedPayload,
      petId: params.targetPetId,
      originProvisionalId:
        typeof parsedPayload.originProvisionalId === 'string' && parsedPayload.originProvisionalId
          ? parsedPayload.originProvisionalId
          : params.provisionalId,
      linkedToTargetAtIso: params.nowIso,
    };

    updates.push({
      opId: op.id,
      patch: {
        petId: params.targetPetId,
        ownerId: params.targetOwnerId,
        payloadJson: JSON.stringify(enrichedPayload).slice(0, 15950),
        updatedAtIso: params.nowIso,
      },
    });
  }
  return updates;
}

export function planProvisionalClinicalFileRelinks(params: {
  provisionalId: string;
  targetPetId: string;
  targetOwnerId: string;
  clinicId: string;
  files: ClinicalFileMetadata[];
  nowIso: string;
}): Array<{ fileId: string; petId: string; ownerId: string; originProvisionalId: string; updatedAtIso: string }> {
  return params.files
    .filter(
      (f) =>
        f.clinicId === params.clinicId &&
        f.petId === params.provisionalId &&
        f.lifecycleStatus === 'active'
    )
    .map((f) => ({
      fileId: f.fileId,
      petId: params.targetPetId,
      ownerId: params.targetOwnerId,
      originProvisionalId: f.originProvisionalId || params.provisionalId,
      updatedAtIso: params.nowIso,
    }));
}
