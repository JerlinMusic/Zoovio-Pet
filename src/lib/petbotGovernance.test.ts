import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPetBotGovernanceMetadata,
  PETBOT_CHAT_PROMPT_VERSION,
} from './petbotGovernance.ts';

test('PetBot chat exposes a stable, explicitly versioned system prompt', () => {
  assert.match(PETBOT_CHAT_PROMPT_VERSION, /^\d{4}\.\d{2}\.\d{2}\.\d+$/);
  assert.deepEqual(buildPetBotGovernanceMetadata('gemini-3.1-flash-lite'), {
    model: 'gemini-3.1-flash-lite',
    promptVersion: PETBOT_CHAT_PROMPT_VERSION,
  });
});

test('PetBot governance metadata preserves the actual fallback model selected at runtime', () => {
  const metadata = buildPetBotGovernanceMetadata('gemini-helium');
  assert.equal(metadata.model, 'gemini-helium');
  assert.equal(metadata.promptVersion, PETBOT_CHAT_PROMPT_VERSION);
});
