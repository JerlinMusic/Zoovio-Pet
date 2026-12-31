import test from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import fs from 'node:fs';
import path from 'node:path';

const PROJECT_PREFIX = 'zoovio-qr-budget-diag';
const baseRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

function replaceRuleFunction(source: string, name: string, body: string): string {
  const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`function ${escapedName}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}`);
  if (!pattern.test(source)) throw new Error(`Could not locate Firestore Rules function: ${name}`);
  const signature = source.match(pattern)?.[0].split('{', 1)[0].trim();
  if (!signature) throw new Error(`Could not read Firestore Rules function signature: ${name}`);
  return source.replace(pattern, `${signature} {\n      ${body}\n    }`);
}

const variants = [
  { name: 'baseline', rules: baseRules },
  { name: 'skip-qr-token-validator', rules: replaceRuleFunction(baseRules, 'qrCanCreatePublicToken', 'return true;') },
  { name: 'skip-audit-validator', rules: replaceRuleFunction(baseRules, 'isValidAuditLog', 'return true;') },
  {
    name: 'skip-both-validators',
    rules: replaceRuleFunction(
      replaceRuleFunction(baseRules, 'qrCanCreatePublicToken', 'return true;'),
      'isValidAuditLog',
      'return true;',
    ),
  },
];

test('diagnostic: isolate QR token and audit-log rule evaluation contributors', async () => {
  const results: Array<{ variant: string; outcome: string }> = [];
  for (const [index, variant] of variants.entries()) {
    const env = await initializeTestEnvironment({
      projectId: `${PROJECT_PREFIX}-${index}`,
      firestore: { rules: variant.rules },
    });
    try {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'owner1'), { uid: 'owner1', accountType: 'owner' });
        await setDoc(doc(ctx.firestore(), 'pets', 'pet-qr-diag'), { ownerId: 'owner1' });
      });
      const owner = env.authenticatedContext('owner1', { email_verified: true }).firestore();
      const expiry = new Date(Date.now() + 3_600_000);
      const tokenId = 'qr-budget-diagnostic-token-001';
      const batch = writeBatch(owner);
      batch.set(doc(owner, 'qrAccessTokens', tokenId), {
        tokenId, petId: 'pet-qr-diag', ownerId: 'owner1', passportCode: 'ZV-DIAG',
        accessLevel: 'publico_limitado', recipientLabel: 'Acceso rápido de emergencia', revoked: false,
        expiresAtIso: expiry.toISOString(), expiresAt: expiry,
        petName: 'Mascota de prueba', petSpecies: 'Perro', petPhotoUrl: '', physicalTraits: '',
        habitualClinic: '', emergencyContactLine: 'Contacto protegido por configuración de privacidad del propietario',
        allergiesSummary: [],
        publicVisibility: { showAllergies: false, showPhoto: false, showPhysicalTraits: false,
          showEmergencyContact: false, showHabitualClinic: false, showLostBanner: false },
        createdByName: 'Diagnóstico Zoovio', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      batch.set(doc(owner, 'auditLogs', 'qr-budget-diagnostic-audit-001'), {
        ownerId: 'owner1', petId: 'pet-qr-diag', actorUid: 'owner1', actorName: 'Tutor de prueba',
        action: 'crear_enlace_qr', targetLabel: 'QR publico_limitado', details: 'Emisión sintética',
        createdAt: serverTimestamp(),
      });
      try {
        await batch.commit();
        results.push({ variant: variant.name, outcome: 'ALLOWED' });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        results.push({ variant: variant.name, outcome: `DENIED: ${message.slice(0, 260)}` });
      }
    } finally {
      await env.cleanup();
    }
  }
  console.log('[FIRESTORE_QR_BUDGET_DIAGNOSTIC]', JSON.stringify(results));
});
