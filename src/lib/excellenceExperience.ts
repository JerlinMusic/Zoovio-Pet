import { normalizeSearchText } from './zoovioDesign';

export interface SearchableItem {
  group: string;
  title: string;
  detail?: string;
  keywords?: readonly string[];
}

const searchText = (value: string) => normalizeSearchText(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const FILLER_WORDS = new Set(['a', 'al', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'para', 'por', 'un', 'una', 'y', 'buscar', 'busco', 'quiero', 'ver', 'donde', 'esta']);

export function indexAuthorizedSearch<T extends SearchableItem>(items: readonly T[]) {
  return items.map(item => {
    const title = searchText(item.title);
    const keywords = searchText(item.keywords?.join(' ') ?? '');
    const text = searchText([item.detail ?? '', item.group].join(' '));
    return { item, title, keywords, text, sectionWords: item.keywords ? title.split(' ').concat(keywords.split(' ')) : [] };
  });
}

/** Accept at most one edit (including a transposition) on a complete word. */
function isMinorTypo(word: string, candidate: string): boolean {
  if (word.length < 5 || Math.abs(word.length - candidate.length) > 1 || candidate[0] !== word[0]) return false;
  if (word.length === candidate.length) {
    let first = -1, second = -1;
    for (let i = 0; i < word.length; i++) {
      if (word[i] === candidate[i]) continue;
      if (first === -1) first = i;
      else if (second === -1) second = i;
      else return false;
    }
    return first !== -1 && (second === -1 || (second === first + 1 && word[first] === candidate[second] && word[second] === candidate[first]));
  }
  const [shorter, longer] = word.length < candidate.length ? [word, candidate] : [candidate, word];
  let index = 0;
  while (index < shorter.length && shorter[index] === longer[index]) index++;
  return shorter.slice(index) === longer.slice(index + 1);
}

/** Search only the provided workspace's authorized items. Fuzzy fallback is navigation-only. */
export function groupAuthorizedSearch<T extends SearchableItem>(
  index: ReturnType<typeof indexAuthorizedSearch<T>>, query: string, perGroup = 12,
) {
  const normalized = searchText(query);
  const terms = normalized.split(' ').filter(Boolean);
  const contentTerms = terms.filter(word => !FILLER_WORDS.has(word));
  const words = [...new Set(contentTerms.length ? contentTerms : terms)];
  const matches: { item: T; score: number }[] = [];
  for (const { item, title, keywords, text } of index) {
    if (!normalized && query.trim()) break;
    let score = 0;
    let valid = true;
    for (const word of words) {
      if ((' ' + title + ' ').includes(' ' + word + ' ')) score += 12;
      else if (title.includes(word)) score += 8;
      else if (keywords.includes(word)) score += 5;
      else if (text.includes(word)) score += 2;
      else { valid = false; break; }
    }
    if (valid) matches.push({ item, score: score + (normalized && title.startsWith(normalized) ? 20 : 0) });
  }
  if (!matches.length && words.length) {
    for (const { item, title, keywords, text, sectionWords } of index) {
      if (!sectionWords.length) continue;
      const missing = words.filter(word => !title.includes(word) && !keywords.includes(word) && !text.includes(word));
      if (missing.length === 1 && sectionWords.some(candidate => isMinorTypo(missing[0], candidate))) {
        matches.push({ item, score: 0 });
      }
    }
  }
  const groups = new Map<string, typeof matches>();
  for (const match of matches) {
    const key = match.item.group;
    const group = groups.get(key);
    if (group) group.push(match);
    else groups.set(key, [match]);
  }
  let shown = 0;
  const displayGroups = [...groups].map(([name, entries]) => {
    const items = entries.sort((a, b) => b.score - a.score).slice(0, Math.max(0, perGroup)).map(({ item }) => item);
    shown += items.length;
    return { name, items };
  });
  return { total: matches.length, shown, single: matches.length === 1 ? matches[0].item : undefined, groups: displayGroups };
}

export interface WorkspaceErrorPresentation { message:string; isQuotaError:boolean }
/** No raw payload, clinical content, identifiers or provider details in the user-facing fallback. */
export function presentWorkspaceError(error:unknown):WorkspaceErrorPresentation {
  const raw=error instanceof Error?error.message:'';
  const code=error && typeof error==='object' && 'code' in error && typeof error.code==='string'?error.code:'';
  // SDKs and HTTP adapters can reject with a structured status instead of an Error.
  // Only read status/code, never stringify a response or body containing private data.
  const status=error && typeof error==='object' && 'status' in error?error.status:undefined;
  const combined=code+' '+raw;
  if(status===429 || /quota exceeded|resource-exhausted|quota-exceeded|too many requests|\bHTTP\s+429\b/i.test(combined)) return {
    message:'Se alcanzó el límite gratuito del servicio. Intenta nuevamente cuando se restablezca la cuota.',isQuotaError:true};
  if(status===401 || status===403 || /missing or insufficient permissions|permission-denied|unauthorized/i.test(combined)) return {
    message:'No tienes permisos para realizar esta acción o acceder a este registro.',isQuotaError:false};
  if(status===503 || status===504 || /network|failed to fetch|unavailable|offline|timeout/i.test(combined)) return {
    message:'No pudimos conectar con el servicio. Comprueba tu conexión y verifica el estado de cualquier operación antes de repetirla.',isQuotaError:false};
  return {message:'Ocurrió un problema inesperado al cargar este espacio. Si estabas trabajando, verifica el estado de tu registro antes de repetir una operación.',isQuotaError:false};
}
