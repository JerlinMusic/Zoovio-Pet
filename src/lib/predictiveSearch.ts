export type PredictiveHistoryKind = 'registro' | 'documento';

export interface PredictiveHistoryItem {
  key: string;
  id: string;
  source: 'local' | 'document' | 'record';
  petId: string;
  petName: string;
  kind: PredictiveHistoryKind;
  kindLabel: string;
  title: string;
  typeLabel: string;
  categoryLabel: string;
  date: string;
  clinic: string;
  notes: string;
  followUp: string;
  weightKg?: number;
  doseOrSeverity?: string;
  statusLabel: string;
  hasFile: boolean;
  fileName?: string;
  fileDataUrl?: string;
  sample?: boolean;
}

export interface PredictiveHighlightRange {
  start: number;
  end: number;
}

export interface PredictiveSearchMatch {
  item: PredictiveHistoryItem;
  score: number;
  matchedField: 'título' | 'clínica' | 'fecha' | 'categoría' | 'archivo' | 'notas';
  titleHighlights: PredictiveHighlightRange[];
  clinicHighlights: PredictiveHighlightRange[];
  snippetText: string;
  snippetHighlights: PredictiveHighlightRange[];
}

export interface PredictiveSearchResult {
  query: string;
  tokens: string[];
  totalMatches: number;
  matches: PredictiveSearchMatch[];
  recentItems: PredictiveHistoryItem[];
}

export function normalizeSearchText(value: string): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('es')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeWithIndexMap(original: string): {
  normalized: string;
  origStartByNorm: number[];
  origEndByNorm: number[];
} {
  let normalized = '';
  const origStartByNorm: number[] = [];
  const origEndByNorm: number[] = [];
  let pendingSpace = false;

  for (let i = 0; i < original.length; ) {
    const codePoint = original.codePointAt(i)!;
    const charLen = codePoint > 0xffff ? 2 : 1;
    const rawChar = original.slice(i, i + charLen);
    const stripped = rawChar
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLocaleLowerCase('es');

    if (/^\s+$/.test(stripped)) {
      if (normalized.length > 0) pendingSpace = true;
    } else if (stripped.length > 0) {
      if (pendingSpace) {
        normalized += ' ';
        origStartByNorm.push(i);
        origEndByNorm.push(i);
        pendingSpace = false;
      }
      for (let j = 0; j < stripped.length; j++) {
        normalized += stripped[j];
        origStartByNorm.push(i);
        origEndByNorm.push(i + charLen);
      }
    }
    i += charLen;
  }

  return { normalized, origStartByNorm, origEndByNorm };
}

export function findHighlightRanges(
  original: string,
  tokens: string[]
): PredictiveHighlightRange[] {
  if (!original || tokens.length === 0) return [];
  const { normalized, origStartByNorm, origEndByNorm } = normalizeWithIndexMap(original);
  if (!normalized) return [];

  const rawRanges: PredictiveHighlightRange[] = [];

  for (const token of tokens) {
    if (!token) continue;
    let from = 0;
    while (from < normalized.length) {
      const idx = normalized.indexOf(token, from);
      if (idx === -1) break;
      const endNormIdx = idx + token.length - 1;
      const start = origStartByNorm[idx];
      const end = origEndByNorm[endNormIdx];
      if (typeof start === 'number' && typeof end === 'number' && end > start) {
        rawRanges.push({ start, end });
      }
      from = idx + token.length;
    }
  }

  if (rawRanges.length === 0) return [];
  rawRanges.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: PredictiveHighlightRange[] = [rawRanges[0]];
  for (let i = 1; i < rawRanges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = rawRanges[i];
    if (curr.start <= prev.end) {
      prev.end = Math.max(prev.end, curr.end);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

function scoreFieldMatch(
  normField: string,
  token: string,
  weights: { prefix: number; wordStart: number; contains: number }
): number {
  if (!normField || !token) return 0;
  const idx = normField.indexOf(token);
  if (idx === -1) return 0;
  if (idx === 0) return weights.prefix;
  if (normField[idx - 1] === ' ') return weights.wordStart;
  return weights.contains;
}

export function searchActivePetHistory(
  items: PredictiveHistoryItem[],
  rawQuery: string,
  limit = 8
): PredictiveSearchResult {
  const normalizedQuery = normalizeSearchText(rawQuery);
  const recentItems = items.slice(0, 5);

  if (!normalizedQuery) {
    return {
      query: rawQuery,
      tokens: [],
      totalMatches: items.length,
      matches: [],
      recentItems,
    };
  }

  const tokens = Array.from(new Set(normalizedQuery.split(' ').filter(Boolean)));
  const scored: Array<Pick<PredictiveSearchMatch, 'item'|'score'|'matchedField'>> = [];

  for (const item of items) {
    const normTitle = normalizeSearchText(item.title);
    const normCategory = normalizeSearchText(
      `${item.categoryLabel} ${item.typeLabel} ${item.kindLabel}`
    );
    const normClinic = normalizeSearchText(item.clinic);
    const normDate = normalizeSearchText(`${item.date} ${item.followUp}`);
    const normFile = normalizeSearchText(item.fileName || '');
    const normNotes = normalizeSearchText(
      `${item.notes} ${item.doseOrSeverity || ''} ${
        typeof item.weightKg === 'number' ? `${item.weightKg} kg` : ''
      } ${item.statusLabel}`
    );

    const combined = `${normTitle} ${normCategory} ${normClinic} ${normDate} ${normFile} ${normNotes}`;
    const allTokensMatch = tokens.every((token) => combined.includes(token));
    if (!allTokensMatch) continue;

    let score = 0;
    let bestField: PredictiveSearchMatch['matchedField'] = 'título';
    let bestFieldScore = -1;

    if (normTitle.startsWith(normalizedQuery)) {
      score += 140;
    } else if (normTitle.includes(normalizedQuery)) {
      score += 65;
    }

    for (const token of tokens) {
      const titleScore = scoreFieldMatch(normTitle, token, {
        prefix: 110,
        wordStart: 80,
        contains: 50,
      });
      const catScore = scoreFieldMatch(normCategory, token, {
        prefix: 60,
        wordStart: 48,
        contains: 32,
      });
      const clinicScore = scoreFieldMatch(normClinic, token, {
        prefix: 55,
        wordStart: 42,
        contains: 28,
      });
      const fileScore = scoreFieldMatch(normFile, token, {
        prefix: 48,
        wordStart: 36,
        contains: 24,
      });
      const dateScore = scoreFieldMatch(normDate, token, {
        prefix: 42,
        wordStart: 35,
        contains: 22,
      });
      const notesScore = scoreFieldMatch(normNotes, token, {
        prefix: 24,
        wordStart: 18,
        contains: 12,
      });

      const tokenBest = Math.max(
        titleScore,
        catScore,
        clinicScore,
        fileScore,
        dateScore,
        notesScore
      );
      score += tokenBest;

      const fieldCandidates: Array<[PredictiveSearchMatch['matchedField'], number]> = [
        ['título', titleScore],
        ['categoría', catScore],
        ['clínica', clinicScore],
        ['archivo', fileScore],
        ['fecha', dateScore],
        ['notas', notesScore],
      ];
      for (const [field, fieldScore] of fieldCandidates) {
        if (fieldScore > bestFieldScore) {
          bestFieldScore = fieldScore;
          bestField = field;
        }
      }
    }

    if (!item.sample) score += 6;

    scored.push({item, score, matchedField:bestField});
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (b.item.date || '').localeCompare(a.item.date || '');
  });

  return {
    query: rawQuery,
    tokens,
    totalMatches: scored.length,
    matches: scored.slice(0, Math.max(1, limit)).map(({item,score,matchedField}) => {
    const titleHighlights = findHighlightRanges(item.title, tokens);
    const clinicHighlights = findHighlightRanges(item.clinic, tokens);

    let snippetText = '';
    const noteMatch = item.notes && findHighlightRanges(item.notes, tokens).length > 0;
    const fileMatch = item.fileName && findHighlightRanges(item.fileName, tokens).length > 0;
    if (fileMatch && item.fileName) {
      snippetText = `Archivo: ${item.fileName}`;
    } else if (noteMatch && item.notes) {
      snippetText = item.notes.length > 110 ? `${item.notes.slice(0, 107)}…` : item.notes;
    } else if (item.notes) {
      snippetText = item.notes.length > 96 ? `${item.notes.slice(0, 93)}…` : item.notes;
    }

    const snippetHighlights = snippetText ? findHighlightRanges(snippetText, tokens) : [];
      return {item, score, matchedField, titleHighlights, clinicHighlights, snippetText, snippetHighlights};
    }),
    recentItems,
  };
}
