import type { PetSpecies } from '../types/zoovioPet';

export type VaccineProtocolId =
  | 'rabia'
  | 'polivalente_canina'
  | 'parvo_moquillo'
  | 'tos_perreras'
  | 'leptospirosis'
  | 'triple_felina'
  | 'leucemia_felina'
  | 'giardia'
  | 'personalizada';

export type VaccineDoseRegimen = 'estandar' | 'primovacunacion';

export interface VaccineProtocol {
  id: VaccineProtocolId;
  name: string;
  presetTitle: string;
  species: PetSpecies | 'Ambos';
  standardMonths: number;
  standardLabel: string;
  standardRationale: string;
  primaryDays?: number;
  primaryLabel?: string;
  primaryRationale?: string;
  keywords: string[];
}

export interface NextVaccineDoseSuggestion {
  protocol: VaccineProtocol;
  regimen: VaccineDoseRegimen;
  suggestedDate: string;
  intervalLabel: string;
  rationale: string;
  hasPrimaryOption: boolean;
  primaryDate?: string;
  primaryLabel?: string;
  standardDate: string;
  standardLabel: string;
}

export const VACCINE_PROTOCOLS: VaccineProtocol[] = [
  {
    id: 'rabia',
    name: 'Antirrábica (Rabia)',
    presetTitle: 'Vacuna antirrábica',
    species: 'Ambos',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale:
      'Refuerzo anual estándar recomendado para mantener inmunidad antirrábica vigente.',
    keywords: ['rabia', 'antirrabica', 'antirrábica'],
  },
  {
    id: 'polivalente_canina',
    name: 'Polivalente Canina (Séxtuple / Quíntuple / DHPPI)',
    presetTitle: 'Vacuna polivalente canina (Séxtuple)',
    species: 'Perro',
    standardMonths: 12,
    standardLabel: '12 meses (refuerzo anual)',
    standardRationale:
      'Refuerzo anual estándar en perros adultos tras completar la serie primaria.',
    primaryDays: 21,
    primaryLabel: '21 días (serie cachorro)',
    primaryRationale:
      'Intervalo clínico estándar de 21 días entre dosis de primovacunación en cachorros.',
    keywords: ['sextuple', 'séxtuple', 'quintuple', 'quíntuple', 'polivalente', 'dhppi', 'octuple', 'óctuple'],
  },
  {
    id: 'parvo_moquillo',
    name: 'Parvovirus / Moquillo (Distemper)',
    presetTitle: 'Vacuna Parvovirus y Moquillo',
    species: 'Perro',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale:
      'Refuerzo anual recomendado tras completar el esquema inicial.',
    primaryDays: 21,
    primaryLabel: '21 días (serie inicial)',
    primaryRationale:
      'Segunda/tercera dosis de refuerzo cada 21 días durante el esquema inicial.',
    keywords: ['parvo', 'parvovirus', 'moquillo', 'distemper'],
  },
  {
    id: 'tos_perreras',
    name: 'Tos de las perreras (Bordetella)',
    presetTitle: 'Vacuna Tos de las perreras (Bordetella)',
    species: 'Perro',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale:
      'Refuerzo anual estándar (considerar cada 6 meses en perros que frecuentan guarderías).',
    primaryDays: 180,
    primaryLabel: '6 meses (alta exposición / guardería)',
    primaryRationale:
      'Refuerzo semestral recomendado para perros con estancia frecuente en guarderías u hoteles.',
    keywords: ['bordetella', 'tos de las perreras', 'perreras', 'kc'],
  },
  {
    id: 'leptospirosis',
    name: 'Leptospirosis canina',
    presetTitle: 'Vacuna contra Leptospirosis',
    species: 'Perro',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale:
      'Refuerzo anual obligatorio en zonas húmedas o con riesgo ambiental.',
    primaryDays: 28,
    primaryLabel: '28 días (refuerzo inicial)',
    primaryRationale:
      'Refuerzo clínico a las 4 semanas tras la primera aplicación de Leptospirosis.',
    keywords: ['leptospira', 'leptospirosis'],
  },
  {
    id: 'triple_felina',
    name: 'Triple Felina (FVRCP)',
    presetTitle: 'Vacuna Triple Felina (FVRCP)',
    species: 'Gato',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale:
      'Refuerzo anual estándar contra panleucopenia, rinotraqueitis y calicivirus felino.',
    primaryDays: 21,
    primaryLabel: '21 días (serie gatito)',
    primaryRationale:
      'Intervalo estándar de 21 días entre dosis iniciales en gatitos o primera inmunización.',
    keywords: ['triple felina', 'fvrcp', 'panleucopenia', 'calicivirus', 'rinotraqueitis'],
  },
  {
    id: 'leucemia_felina',
    name: 'Leucemia Felina (FeLV)',
    presetTitle: 'Vacuna Leucemia Felina (FeLV)',
    species: 'Gato',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale:
      'Refuerzo anual recomendado en gatos con acceso al exterior o convivencia con otros gatos.',
    primaryDays: 21,
    primaryLabel: '21 días (refuerzo inicial)',
    primaryRationale:
      'Segunda dosis a los 21 días en gatos que inician protocolo contra FeLV por primera vez.',
    keywords: ['leucemia', 'felv'],
  },
  {
    id: 'giardia',
    name: 'Giardia',
    presetTitle: 'Vacuna contra Giardia',
    species: 'Ambos',
    standardMonths: 12,
    standardLabel: '12 meses (anual)',
    standardRationale: 'Refuerzo anual clínico en mascotas con exposición ambiental.',
    primaryDays: 21,
    primaryLabel: '21 días (refuerzo inicial)',
    primaryRationale: 'Segunda dosis inicial recomendada a las 3 semanas de la primera aplicación.',
    keywords: ['giardia'],
  },
  {
    id: 'personalizada',
    name: 'Otra vacuna / Personalizada',
    presetTitle: '',
    species: 'Ambos',
    standardMonths: 12,
    standardLabel: '12 meses (referencia anual)',
    standardRationale:
      'Referencia anual general; ajusta manualmente según indicación del médico veterinario.',
    keywords: [],
  },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

export function addMonthsToIsoDate(isoDate: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((isoDate || '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);

  const targetMonthTotal = year * 12 + monthIndex + months;
  const targetYear = Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;
  const maxDayInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, maxDayInTargetMonth);

  return `${targetYear}-${pad2(targetMonth + 1)}-${pad2(clampedDay)}`;
}

export function getVaccineProtocolsForSpecies(species?: PetSpecies): VaccineProtocol[] {
  if (!species || species === 'Otro' || species === 'Conejo') return VACCINE_PROTOCOLS;
  const priorityWeight = (p: VaccineProtocol) => {
    if (p.id === 'personalizada') return 3;
    if (p.species === species) return 0;
    if (p.species === 'Ambos') return 1;
    return 2;
  };
  return [...VACCINE_PROTOCOLS].sort((a, b) => priorityWeight(a) - priorityWeight(b));
}

export function getVaccineProtocolById(id: VaccineProtocolId): VaccineProtocol {
  return VACCINE_PROTOCOLS.find((p) => p.id === id) || VACCINE_PROTOCOLS[VACCINE_PROTOCOLS.length - 1];
}

export function inferVaccineProtocolId(title: string, species?: PetSpecies): VaccineProtocolId {
  const normalized = (title || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

  if (!normalized) {
    if (species === 'Gato') return 'triple_felina';
    if (species === 'Perro') return 'rabia';
    return 'rabia';
  }

  for (const protocol of VACCINE_PROTOCOLS) {
    if (protocol.id === 'personalizada') continue;
    for (const kw of protocol.keywords) {
      const normKw = kw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (normalized.includes(normKw)) {
        return protocol.id;
      }
    }
  }

  return 'personalizada';
}

export function suggestNextVaccineDose(params: {
  protocolId: VaccineProtocolId;
  applicationDate: string;
  regimen?: VaccineDoseRegimen;
}): NextVaccineDoseSuggestion {
  const protocol = getVaccineProtocolById(params.protocolId);
  const baseDate = /^\d{4}-\d{2}-\d{2}$/.test((params.applicationDate || '').trim())
    ? params.applicationDate.trim()
    : new Date().toISOString().slice(0, 10);

  const standardDate = addMonthsToIsoDate(baseDate, protocol.standardMonths);
  const hasPrimaryOption = typeof protocol.primaryDays === 'number' && protocol.primaryDays > 0;
  const primaryDate =
    hasPrimaryOption && protocol.primaryDays
      ? addDaysToIsoDate(baseDate, protocol.primaryDays)
      : undefined;

  const activeRegimen: VaccineDoseRegimen =
    params.regimen === 'primovacunacion' && hasPrimaryOption ? 'primovacunacion' : 'estandar';

  const suggestedDate = activeRegimen === 'primovacunacion' && primaryDate ? primaryDate : standardDate;
  const intervalLabel =
    activeRegimen === 'primovacunacion' && protocol.primaryLabel
      ? protocol.primaryLabel
      : protocol.standardLabel;
  const rationale =
    activeRegimen === 'primovacunacion' && protocol.primaryRationale
      ? protocol.primaryRationale
      : protocol.standardRationale;

  return {
    protocol,
    regimen: activeRegimen,
    suggestedDate,
    intervalLabel,
    rationale,
    hasPrimaryOption,
    primaryDate,
    primaryLabel: protocol.primaryLabel,
    standardDate,
    standardLabel: protocol.standardLabel,
  };
}
