import assert from 'node:assert/strict';
import test from 'node:test';
import { canFallbackAfterGeminiError, generateContentWithFallback } from './geminiGeneration.ts';

test('PetBot returns a provider quota error after one generation attempt', async () => {
  const attempted: string[] = [];
  const quota = Object.assign(new Error('RESOURCE_EXHAUSTED'), { status: 429 });
  await assert.rejects(generateContentWithFallback({
    models: {
      async generateContent(request) {
        attempted.push(request.model);
        throw quota;
      },
    },
  }, {
    contents: [{ role: 'user', parts: [{ text: 'Hola' }] }],
    config: {},
    preferredModel: 'gemini-3.1-flash-lite',
    stopOnQuota: true,
  }), (error) => error === quota);
  assert.deepEqual(attempted, ['gemini-3.1-flash-lite']);
});

test('strict Gemini quota policy denies fallback on 429 for PetBot and audio', () => {
  assert.equal(canFallbackAfterGeminiError(429, true), false);
  for (const status of [404, 503, 504]) {
    assert.equal(canFallbackAfterGeminiError(status, true), true);
  }
  for (const status of [400, 401, 403, 500]) {
    assert.equal(canFallbackAfterGeminiError(status, true), false);
  }
  assert.equal(canFallbackAfterGeminiError(429), true);
});
