/**
 * Version metadata for the primary PetBot chat system instruction.
 *
 * Bump this value whenever buildPetBotSystemInstruction or its safety-critical
 * composition changes. The selected provider model is reported separately.
 */
export const PETBOT_CHAT_PROMPT_VERSION = '2027.01.01.1';

export function buildPetBotGovernanceMetadata(model: string): {
  model: string;
  promptVersion: string;
} {
  return {
    model,
    promptVersion: PETBOT_CHAT_PROMPT_VERSION,
  };
}
