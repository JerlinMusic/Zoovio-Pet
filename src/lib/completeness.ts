import type { PetPassport, PetSpecies } from '../types/zoovioPet';

export type CompletenessCategoryKey =
  | 'identificacion'
  | 'propietario'
  | 'contactos'
  | 'antecedentes'
  | 'vacunas'
  | 'alergias'
  | 'documentacion';

export type CompletenessActionTarget =
  | 'step1'
  | 'step2'
  | 'step3'
  | 'passport'
  | 'vaccine'
  | 'document';

export interface CompletenessPendingField {
  id: string;
  category: CompletenessCategoryKey;
  label: string;
  actionTarget: CompletenessActionTarget;
  actionLabel: string;
  readOnly?: boolean;
}

export interface CompletenessCategorySummary {
  key: CompletenessCategoryKey;
  label: string;
  completed: number;
  total: number;
  percentage: number;
}

export interface CompletenessReport {
  percentage: number;
  completedCount: number;
  totalCount: number;
  lastUpdatedLabel: string;
  disclaimer: string;
  categories: CompletenessCategorySummary[];
  pendingFields: CompletenessPendingField[];
}

export interface CompletenessInput {
  petName: string;
  species: PetSpecies;
  breed?: string;
  sex?: string;
  birthDate?: string;
  weightKg?: number;
  photoUrl?: string;
  microchip?: string;
  neuteredKnown?: boolean;
  notes?: string;
  passport?: Partial<PetPassport> | null;
  ownerName?: string;
  ownerContact?: string;
  vaccineCount: number;
  documentCount: number;
  canManageClinicalDocs?: boolean;
  lastUpdatedIso?: string;
}

export const DOCUMENTARY_COMPLETENESS_DISCLAIMER =
  'Este porcentaje mide únicamente la completitud documental del expediente. No representa una puntuación de salud ni garantiza el estado clínico del animal.';

function isPresent(value?: string | null): boolean {
  const trimmed = (value || '').trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  return (
    lower !== 'sin fecha' &&
    lower !== 'por completar' &&
    lower !== 'no especificado' &&
    lower !== '__no_weight__'
  );
}

export function evaluateCompleteness(input: CompletenessInput): CompletenessReport {
  const passport = input.passport || {};
  const canManageDocs = Boolean(input.canManageClinicalDocs);

  const checks: Array<{
    key: CompletenessCategoryKey;
    label: string;
    items: Array<{
      id: string;
      label: string;
      done: boolean;
      actionTarget: CompletenessActionTarget;
      actionLabel: string;
      readOnly?: boolean;
    }>;
  }> = [
    {
      key: 'identificacion',
      label: 'Identificación',
      items: [
        {
          id: 'id_name_species',
          label: 'Nombre y especie',
          done: isPresent(input.petName) && isPresent(input.species),
          actionTarget: 'step1',
          actionLabel: 'Editar perfil',
        },
        {
          id: 'id_breed',
          label: 'Raza o tipo',
          done: isPresent(input.breed),
          actionTarget: 'step2',
          actionLabel: 'Completar raza',
        },
        {
          id: 'id_sex',
          label: 'Sexo',
          done: isPresent(input.sex),
          actionTarget: 'step2',
          actionLabel: 'Completar sexo',
        },
        {
          id: 'id_birth',
          label: 'Fecha de nacimiento aproximada',
          done: isPresent(input.birthDate),
          actionTarget: 'step2',
          actionLabel: 'Agregar edad',
        },
        {
          id: 'id_photo',
          label: 'Fotografía reciente',
          done: isPresent(input.photoUrl),
          actionTarget: 'step1',
          actionLabel: 'Subir foto',
        },
        {
          id: 'id_microchip',
          label: 'Número de microchip (o registro)',
          done: isPresent(input.microchip),
          actionTarget: 'step2',
          actionLabel: 'Registrar microchip',
        },
      ],
    },
    {
      key: 'propietario',
      label: 'Datos del propietario',
      items: [
        {
          id: 'owner_name',
          label: 'Nombre del tutor responsable',
          done: isPresent(passport.ownerDisplayName) || isPresent(input.ownerName),
          actionTarget: 'passport',
          actionLabel: 'Actualizar tutor',
        },
        {
          id: 'owner_contact',
          label: 'Contacto autorizado del propietario',
          done: isPresent(passport.authorizedContactNote) || isPresent(input.ownerContact),
          actionTarget: 'passport',
          actionLabel: 'Agregar contacto',
        },
      ],
    },
    {
      key: 'contactos',
      label: 'Contactos de emergencia y clínica',
      items: [
        {
          id: 'emergency_contact',
          label: 'Contacto de emergencia',
          done:
            isPresent(passport.emergencyContactName) ||
            isPresent(passport.emergencyContactPhone),
          actionTarget: 'step3',
          actionLabel: 'Agregar emergencia',
        },
        {
          id: 'habitual_clinic',
          label: 'Veterinaria habitual',
          done: isPresent(passport.habitualClinicName),
          actionTarget: 'step2',
          actionLabel: 'Definir veterinaria',
        },
      ],
    },
    {
      key: 'antecedentes',
      label: 'Antecedentes y biometría',
      items: [
        {
          id: 'weight_kg',
          label: 'Peso actual registrado',
          done: typeof input.weightKg === 'number' && input.weightKg > 0,
          actionTarget: 'step2',
          actionLabel: 'Solo clínica veterinaria',
          readOnly: true,
        },
        {
          id: 'history_notes',
          label: 'Antecedentes, esterilización o condiciones crónicas',
          done:
            Boolean(input.neuteredKnown) ||
            (passport.chronicConditions && passport.chronicConditions.length > 0) ||
            (passport.permanentMedications && passport.permanentMedications.length > 0) ||
            isPresent(input.notes) ||
            isPresent(passport.physicalTraits),
          actionTarget: 'step3',
          actionLabel: 'Completar antecedentes',
        },
      ],
    },
    {
      key: 'vacunas',
      label: 'Vacunas',
      items: [
        {
          id: 'vaccine_record',
          label: 'Al menos una vacuna o refuerzo registrado',
          done: input.vaccineCount > 0,
          actionTarget: 'vaccine',
          actionLabel: canManageDocs ? 'Registrar vacuna' : 'Solo clínica veterinaria',
          ...(canManageDocs ? {} : { readOnly: true }),
        },
      ],
    },
    {
      key: 'alergias',
      label: 'Alergias',
      items: [
        {
          id: 'allergies_status',
          label: 'Alergias declaradas (o marcadas como sin alergias conocidas)',
          done:
            Boolean(passport.noKnownAllergies) ||
            Boolean(passport.allergies && passport.allergies.length > 0),
          actionTarget: 'step3',
          actionLabel: 'Indicar alergias',
        },
      ],
    },
    {
      key: 'documentacion',
      label: 'Documentación',
      items: [
        {
          id: 'doc_attached',
          label: 'Al menos un documento clínico adjunto',
          done: input.documentCount > 0,
          actionTarget: 'document',
          actionLabel: canManageDocs ? 'Subir documento' : 'Solo clínica veterinaria',
          ...(canManageDocs ? {} : { readOnly: true }),
        },
      ],
    },
  ];

  let completedCount = 0;
  let totalCount = 0;
  const pendingFields: CompletenessPendingField[] = [];
  const categories: CompletenessCategorySummary[] = [];

  for (const cat of checks) {
    let catCompleted = 0;
    for (const item of cat.items) {
      totalCount += 1;
      if (item.done) {
        completedCount += 1;
        catCompleted += 1;
      } else {
        pendingFields.push({
          id: item.id,
          category: cat.key,
          label: item.label,
          actionTarget: item.actionTarget,
          actionLabel: item.actionLabel,
          ...(item.readOnly ? { readOnly: true } : {}),
        });
      }
    }
    categories.push({
      key: cat.key,
      label: cat.label,
      completed: catCompleted,
      total: cat.items.length,
      percentage: cat.items.length > 0 ? Math.round((catCompleted / cat.items.length) * 100) : 100,
    });
  }

  const percentage = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  let lastUpdatedLabel = 'Hoy';
  if (input.lastUpdatedIso) {
    const parsed = new Date(input.lastUpdatedIso);
    if (!Number.isNaN(parsed.getTime())) {
      lastUpdatedLabel = new Intl.DateTimeFormat('es-CO', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(parsed);
    }
  }

  return {
    percentage,
    completedCount,
    totalCount,
    lastUpdatedLabel,
    disclaimer: DOCUMENTARY_COMPLETENESS_DISCLAIMER,
    categories,
    pendingFields,
  };
}
