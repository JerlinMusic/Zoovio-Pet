import type { Content, GoogleGenAI } from '@google/genai';

type GeminiChatModel = 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';

export function canFallbackAfterGeminiError(status: number, stopOnQuota = false): boolean {
  return status === 404 || status === 503 || status === 504 || (status === 429 && !stopOnQuota);
}

async function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function generateContentWithFallback(
  ai: { models: Pick<GoogleGenAI['models'], 'generateContent'> },
  params: {
    preferredModel?: GeminiChatModel;
    stopOnQuota?: boolean;
    contents: Content[];
    config: Parameters<GoogleGenAI['models']['generateContent']>[0]['config'];
  }
) {
  const primary: GeminiChatModel = params.preferredModel ?? 'gemini-4-hydrogen';
  const secondary: GeminiChatModel =
    primary === 'gemini-4-hydrogen' ? 'gemini-3.1-flash-lite' : 'gemini-4-hydrogen';
  const attemptOrder: GeminiChatModel[] = [primary, secondary, primary];

  let lastError: unknown;
  for (let i = 0; i < attemptOrder.length; i += 1) {
    const modelName = attemptOrder[i];
    try {
      const response = await ai.models.generateContent({
        model: modelName,
        contents: params.contents,
        config: params.config,
      });
      if (!response.text?.trim() && i < attemptOrder.length - 1) {
        await sleepMs(200);
        continue;
      }
      return { response, usedModel: modelName };
    } catch (err) {
      lastError = err;
      const status =
        typeof (err as { status?: unknown })?.status === 'number'
          ? (err as { status: number }).status
          : 500;
      if (!canFallbackAfterGeminiError(status, params.stopOnQuota)) {
        throw err;
      }
      if (i < attemptOrder.length - 1) {
        await sleepMs(status === 429 ? 400 : 250);
      }
    }
  }
  throw lastError;
}
