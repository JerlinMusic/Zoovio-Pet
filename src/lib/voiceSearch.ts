import { normalizeSearchText } from './predictiveSearch';

export type VoiceHistoryFilterCategory =
  | ''
  | 'Vacuna'
  | 'Examen'
  | 'Fórmula'
  | 'Historia clínica'
  | 'Otro'
  | 'Consulta';

export type VoiceHistoryFacilityFilter = 'all' | 'clinica' | 'consultorio';

export interface ParsedVoiceHistoryCommand {
  action: 'filter' | 'clear' | 'timeline';
  rawTranscript: string;
  displayQuery: string;
  filterQuery: string;
  typeFilter: VoiceHistoryFilterCategory;
  facilityFilter: VoiceHistoryFacilityFilter;
  summaryEs: string;
}

export interface BrowserSpeechRecognitionAlternative {
  transcript: string;
  confidence: number;
}

export interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  length: number;
  [index: number]: BrowserSpeechRecognitionAlternative;
}

export interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: BrowserSpeechRecognitionResult;
  };
}

export interface BrowserSpeechRecognitionErrorEvent {
  error: string;
  message?: string;
}

export interface BrowserSpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: BrowserSpeechRecognitionErrorEvent) => void) | null;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => BrowserSpeechRecognitionInstance;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isBrowserSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function createBrowserSpeechRecognition(lang = 'es-CO'): BrowserSpeechRecognitionInstance | null {
  const Ctor = getSpeechRecognitionConstructor();
  if (!Ctor) return null;
  const recognition = new Ctor();
  recognition.lang = lang;
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;
  return recognition;
}

export function mapSpeechRecognitionError(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Permiso de micrófono denegado. Habilita el micrófono en tu navegador para usar la búsqueda por voz.';
    case 'no-speech':
      return 'No detectamos tu voz. Intenta hablar más cerca del micrófono (ej. "filtrar vacunas").';
    case 'audio-capture':
      return 'No encontramos un micrófono activo en este dispositivo.';
    case 'network':
      return 'El reconocimiento de voz del navegador requiere conexión activa para procesar el audio.';
    case 'aborted':
      return '';
    default:
      return 'No pudimos completar el reconocimiento de voz. Intenta de nuevo o escribe tu búsqueda.';
  }
}

const CLEAR_COMMAND_PHRASES = [
  'limpiar',
  'limpia',
  'limpiar filtros',
  'limpiar filtro',
  'limpiar busqueda',
  'borrar busqueda',
  'borrar filtro',
  'borrar filtros',
  'quitar filtro',
  'quitar filtros',
  'quitar busqueda',
  'reiniciar busqueda',
  'reiniciar filtros',
  'mostrar todo',
  'ver todo',
  'todos los registros',
  'todo el historial',
];

const CATEGORY_ALIASES: Array<{
  patterns: RegExp[];
  category: Exclude<VoiceHistoryFilterCategory, ''>;
}> = [
  {
    patterns: [/\bvacunas?\b/g, /\bvacunacion\b/g],
    category: 'Vacuna',
  },
  {
    patterns: [/\bexamen(?:es)?\b/g, /\blaboratorios?\b/g, /\banalisis\b/g],
    category: 'Examen',
  },
  {
    patterns: [/\bformulas?\b/g, /\brecetas?\b/g, /\bprescripcion(?:es)?\b/g],
    category: 'Fórmula',
  },
  {
    patterns: [/\bconsultas?\b/g, /\bcontroles?\b/g, /\bchequeos?\b/g],
    category: 'Consulta',
  },
  {
    patterns: [/\bhistorias? clinicas?\b/g, /\bresumen(?:es)? de atencion\b/g],
    category: 'Historia clínica',
  },
];

const COMMAND_PREFIX_WORDS = new Set([
  'por',
  'favor',
  'quiero',
  'necesito',
  'buscar',
  'busca',
  'filtrar',
  'filtra',
  'mostrar',
  'muestra',
  'muestrame',
  'ver',
  'abrir',
  'abre',
  'consultar',
  'consulta',
  'encuentra',
  'encontrar',
  'dime',
  'solo',
  'solamente',
  'unicamente',
  'mis',
  'los',
  'las',
  'el',
  'la',
  'un',
  'una',
  'unos',
  'unas',
  'de',
  'del',
  'en',
  'con',
  'sobre',
  'para',
  'registros',
  'registro',
  'documentos',
  'documento',
  'archivos',
  'archivo',
  'historial',
  'medico',
  'clinico',
]);

function stripCommandPrefixes(tokens: string[]): string[] {
  let idx = 0;
  while (idx < tokens.length && COMMAND_PREFIX_WORDS.has(tokens[idx])) {
    // Preserve "consulta(s)" if it is the last meaningful keyword (e.g., "ver consultas" vs "consulta alergia")
    if (
      (tokens[idx] === 'consulta' || tokens[idx] === 'consultas') &&
      idx === tokens.length - 1
    ) {
      break;
    }
    if (tokens[idx] === 'consulta' && idx > 0) {
      break;
    }
    idx += 1;
  }
  return tokens.slice(idx);
}

export function parseVoiceHistoryCommand(rawTranscript: string): ParsedVoiceHistoryCommand {
  const cleanedRaw = (rawTranscript || '').replace(/[.,;!?¿¡]+/g, ' ').replace(/\s+/g, ' ').trim();
  const normalized = normalizeSearchText(cleanedRaw);

  if (!normalized) {
    return {
      action: 'filter',
      rawTranscript,
      displayQuery: '',
      filterQuery: '',
      typeFilter: '',
      facilityFilter: 'all',
      summaryEs: 'No se detectó texto en el comando de voz.',
    };
  }

  if (CLEAR_COMMAND_PHRASES.some((phrase) => normalized === phrase || normalized.startsWith(`${phrase} `))) {
    return {
      action: 'clear',
      rawTranscript,
      displayQuery: '',
      filterQuery: '',
      typeFilter: '',
      facilityFilter: 'all',
      summaryEs: 'Filtros del historial limpiados por comando de voz.',
    };
  }

  let working = normalized;
  let action: 'filter' | 'timeline' = 'filter';

  const timelineMatch = working.match(
    /\b(?:linea de tiempo|historial de salud|cronologia)\b(.*)$/
  );
  if (timelineMatch) {
    action = 'timeline';
    working = working
      .replace(/\b(?:en la |en |la )?(?:linea de tiempo|historial de salud|cronologia)\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  let facilityFilter: VoiceHistoryFacilityFilter = 'all';
  if (/\b(?:solo |en )?clinicas?\b/.test(working) && !/\bhistoria clinica\b/.test(working)) {
    facilityFilter = 'clinica';
    working = working.replace(/\b(?:solo |en )?clinicas?\b/g, ' ').replace(/\s+/g, ' ').trim();
  } else if (/\b(?:solo |en )?consultorios?\b/.test(working)) {
    facilityFilter = 'consultorio';
    working = working.replace(/\b(?:solo |en )?consultorios?\b/g, ' ').replace(/\s+/g, ' ').trim();
  }

  const tokens = working ? stripCommandPrefixes(working.split(' ').filter(Boolean)) : [];
  let phrase = tokens.join(' ').trim();

  let detectedCategory: VoiceHistoryFilterCategory = '';
  for (const alias of CATEGORY_ALIASES) {
    for (const pattern of alias.patterns) {
      if (pattern.test(phrase)) {
        detectedCategory = alias.category;
        phrase = phrase.replace(pattern, ' ').replace(/\s+/g, ' ').trim();
        break;
      }
    }
    if (detectedCategory) break;
  }

  const leftoverTokens = stripCommandPrefixes(phrase.split(' ').filter(Boolean));
  const filterQuery = leftoverTokens.join(' ').trim();

  let displayQuery = '';
  if (detectedCategory && filterQuery) {
    displayQuery = `${detectedCategory} ${filterQuery}`;
  } else if (detectedCategory) {
    displayQuery = detectedCategory;
  } else {
    displayQuery = filterQuery;
  }

  const summaryParts: string[] = [];
  if (detectedCategory) summaryParts.push(`Tipo: ${detectedCategory}`);
  if (facilityFilter !== 'all') {
    summaryParts.push(facilityFilter === 'clinica' ? 'Establecimiento: Clínica' : 'Establecimiento: Consultorio');
  }
  if (filterQuery) summaryParts.push(`Texto: "${filterQuery}"`);

  const summaryEs =
    action === 'timeline'
      ? `Abriendo historial de salud${displayQuery ? ` con "${displayQuery}"` : ''}.`
      : summaryParts.length > 0
      ? `Historial filtrado (${summaryParts.join(' · ')}).`
      : 'No se reconoció un criterio específico de búsqueda.';

  return {
    action,
    rawTranscript,
    displayQuery,
    filterQuery,
    typeFilter: detectedCategory,
    facilityFilter,
    summaryEs,
  };
}
