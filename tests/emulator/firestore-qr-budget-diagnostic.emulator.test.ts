import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';

const PROJECT_PREFIX = 'zoovio-qr-budget-diag';
const baseRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

function replaceRuleFunction(source: string, name: string, body: string): string {
  const pattern = new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}`);
  const match = source.match(pattern);
  if (!match) throw new Error(`Could not locate Firestore Rules function: ${name}`);
  const signature = match[0].split('{', 1)[0].trim();
  return source.replace(pattern, `${signature} {\n      ${body}\n    }`);
}

const variants = [
  { name: 'baseline', rules: baseRules },
  { name: 'skip-qr-token-validator', rules: replaceRuleFunction(baseRules, 'qrCanCreatePublicToken', 'return true;') },
  { name: 'skip-audit-validator', rules: replaceRuleFunction(baseRules, 'isValidAuditLog', 'return true;') },
  { name: 'skip-both-validators', rules: replaceRuleFunction(replaceRuleFunction(baseRules, 'qrCanCreatePublicToken', 'return true;'), 'isValidAuditLog', 'return true;') },
  // Diagnostic-only variants preserve the outer token rule and bypass one nested validator at a time.
  { name: 'skip-string-list-item-validation', rules: replaceRuleFunction(baseRules, 'isValidStringList', 'return arr is list && arr.size() <= maxItems;') },
  { name: 'skip-qr-visibility-validation', rules: replaceRuleFunction(baseRules, 'isValidQrPublicVisibility', 'return true;') },
  { name: 'skip-id-format-validation', rules: replaceRuleFunction(baseRules, 'isValidId', 'return id is string && id.size() > 0;') },
  { name: 'skip-bounded-string-validation', rules: replaceRuleFunction(baseRules, 'isBoundedString', 'return val is string;') },
];

test('diagnostic: reproduce all three emergency QR batches and subsequent owner operations', async () => {
  const results: Array<{ variant: string; operations: string[] }> = [];
  for (const [index, variant] of variants.entries()) {
    const env = await initializeTestEnvironment({ projectId: `${PROJECT_PREFIX}-${index}`, firestore: { rules: variant.rules } });
    const operations: string[] = [];
    try {
      await env.withSecurityRulesDisabled(async ctx => {
        await setDoc(doc(ctx.firestore(), 'users', 'owner1'), { uid: 'owner1', displayName: 'Existing fixture' });
        await setDoc(doc(ctx.firestore(), 'pets', 'pet-emergency-fixture'), { ownerId: 'owner1' });
      });
      const owner = env.authenticatedContext('owner1', { email_verified: true }).firestore();
      const visitor = env.unauthenticatedContext().firestore();
      const expiry = new Date(Date.now() + 3_600_000);
      for (const count of [0, 5, 20]) {
        const tokenId = 'emergency-fixture-token-' + count;
        const token = doc(owner, 'qrAccessTokens', tokenId);
        const publicToken = doc(visitor, 'qrAccessTokens', tokenId);
        const audit = doc(owner, 'auditLogs', 'emergency-fixture-audit-' + count);
        const allergiesSummary = Array.from({ length: count }, (_, i) => 'Alergia ficticia ' + i);
        const batch = writeBatch(owner);
        batch.set(token, {
          tokenId, petId: 'pet-emergency-fixture', ownerId: 'owner1', passportCode: 'ZV-FICTICIO',
          accessLevel: 'publico_limitado', recipientLabel: 'Acceso rápido de emergencia', revoked: false,
          expiresAtIso: expiry.toISOString(), expiresAt: Timestamp.fromDate(expiry),
          petName: 'Mascota ficticia', petSpecies: 'Perro', petPhotoUrl: '', physicalTraits: '', habitualClinic: '',
          emergencyContactLine: 'Contacto protegido por configuración de privacidad del propietario',
          allergiesSummary,
          publicVisibility: { showAllergies: count > 0, showPhoto: false, showPhysicalTraits: false,
            showEmergencyContact: false, showHabitualClinic: false, showLostBanner: false },
          createdByName: 'Tutor Zoovio Pet', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        batch.set(audit, {
          ownerId: 'owner1', petId: 'pet-emergency-fixture', actorUid: 'owner1', actorName: 'Tutor ficticio',
          action: 'crear_enlace_qr', targetLabel: 'QR publico_limitado', details: 'Emisión sintética',
          createdAt: serverTimestamp(),
        });
        try {
          await batch.commit();
          operations.push(`batch-${count}:ALLOWED`);
        } catch (error) {
          operations.push(`batch-${count}:DENIED:${error instanceof Error ? error.message.slice(0,180) : String(error).slice(0,180)}`);
          break;
        }
        try {
          const ownerData = (await getDoc(token)).data();
          operations.push(`read-owner-${count}:ALLOWED`);
          const invalid = doc(owner, 'qrAccessTokens', tokenId + '-extra');
          await setDoc(invalid, { ...ownerData, tokenId: tokenId + '-extra', medicationsSummary: ['Resumen clínico no permitido'] });
          operations.push(`extra-field-${count}:UNEXPECTEDLY_ALLOWED`);
        } catch (error) {
          operations.push(`post-batch-check-${count}:${error instanceof Error ? error.message.slice(0,180) : String(error).slice(0,180)}`);
        }
        try { await getDoc(publicToken); operations.push(`public-read-${count}:UNEXPECTEDLY_ALLOWED`); }
        catch { operations.push(`public-read-${count}:DENIED_AS_EXPECTED`); }
        try { await getDoc(audit); operations.push(`audit-read-${count}:ALLOWED`); }
        catch (error) { operations.push(`audit-read-${count}:DENIED:${error instanceof Error ? error.message.slice(0,120) : String(error).slice(0,120)}`); }
        try { await updateDoc(token, { revoked: true, updatedAt: serverTimestamp() }); operations.push(`revoke-${count}:ALLOWED`); }
        catch (error) { operations.push(`revoke-${count}:DENIED:${error instanceof Error ? error.message.slice(0,180) : String(error).slice(0,180)}`); }
      }
      results.push({ variant: variant.name, operations });
    } finally { await env.cleanup(); }
  }
  console.log('[FIRESTORE_QR_BUDGET_DIAGNOSTIC]', JSON.stringify(results));
});
