import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';

const PROJECT_PREFIX = 'zoovio-rules-budget-diag';
const baseRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

function replaceRuleFunction(source: string, name: string, body: string): string {
  const pattern = new RegExp(`function ${name}\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}`);
  if (!pattern.test(source)) throw new Error(`Could not locate Firestore Rules function: ${name}`);
  const signature = source.match(pattern)?.[0].split('{', 1)[0].trim();
  if (!signature) throw new Error(`Could not read Firestore Rules function signature: ${name}`);
  return source.replace(pattern, `${signature} {\n      ${body}\n    }`);
}

const variants = [
  { name: 'baseline', rules: baseRules },
  { name: 'skip-listing-validator', rules: replaceRuleFunction(baseRules, 'isValidAdoptionListing', 'return true;') },
  { name: 'skip-publisher-check', rules: replaceRuleFunction(baseRules, 'isAdoptionPublisher', 'return true;') },
  {
    name: 'skip-both-checks',
    rules: replaceRuleFunction(
      replaceRuleFunction(baseRules, 'isValidAdoptionListing', 'return true;'),
      'isAdoptionPublisher',
      'return true;',
    ),
  },
];

test('diagnostic: isolate adoption listing expression-budget contributors without changing production rules', async () => {
  const results: Array<{ variant: string; outcome: string }> = [];
  for (const [index, variant] of variants.entries()) {
    const env = await initializeTestEnvironment({
      projectId: `${PROJECT_PREFIX}-${index}`,
      firestore: { rules: variant.rules },
    });
    try {
      await env.withSecurityRulesDisabled(async (ctx) => {
        await setDoc(doc(ctx.firestore(), 'users', 'owner1'), {
          uid: 'owner1',
          accountType: 'owner',
        });
      });
      const owner = env.authenticatedContext('owner1', { email_verified: true }).firestore();
      const listing = {
        publisherType: 'owner',
        publisherUid: 'owner1',
        clinicId: '',
        clinicOwnerUid: '',
        publisherName: 'Tutor de prueba',
        petName: 'Luna',
        species: 'Perro',
        breed: 'Criolla',
        ageText: '2 años',
        sex: 'Hembra',
        size: 'Mediano',
        city: 'Bogotá',
        department: 'Cundinamarca',
        description: 'Mascota de prueba que busca un hogar responsable.',
        healthSummary: 'Información sanitaria de prueba.',
        photoUrls: [],
        status: 'disponible',
        createdAtIso: '2026-12-30T10:00:00.000Z',
        updatedAtIso: '2026-12-30T10:00:00.000Z',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(owner, 'adoptionListings', 'adoption_budget_diag_001'), listing);
        results.push({ variant: variant.name, outcome: 'ALLOWED' });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        results.push({ variant: variant.name, outcome: `DENIED: ${message.slice(0, 220)}` });
      }
    } finally {
      await env.cleanup();
    }
  }
  console.log('[FIRESTORE_RULES_BUDGET_DIAGNOSTIC]', JSON.stringify(results));
});
