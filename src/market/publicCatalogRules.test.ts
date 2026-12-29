import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const rules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
const clientStore = fs.readFileSync(path.resolve(process.cwd(), 'src/market/clientFirestoreStore.ts'), 'utf8');
const ownerAuthSpec = fs.readFileSync(path.resolve(process.cwd(), 'tests/mobile-emulator/owner-auth.spec.ts'), 'utf8');

function extractRuleBlock(source: string, header: string): string {
  const start = source.indexOf(header);
  assert.notEqual(start, -1, `No se encontró el bloque de reglas ${header}`);
  const end = source.indexOf('\n    }', start);
  assert.notEqual(end, -1, `No se cerró el bloque de reglas ${header}`);
  return source.slice(start, end + 6);
}

test('market_public_products rule enforces sanitized projection without moderation or raw owner fields', () => {
  const block = extractRuleBlock(rules, 'match /market_public_products/{productId} {');
  assert.match(block, /allow read:\s*if isAdmin\(\) \|\| \(isVerifiedUser\(\) && existing\(\)\.publicationStatus == 'publicado'\);/);
  assert.match(block, /mOnly\(\['id','publicStoreId','name','description','photoUrls','categoryId','subcategory','brand','priceCop','availableStock','species','publicationStatus','featured','createdAtIso','updatedAtIso'\]\)/);
  assert.doesNotMatch(block, /reviewedByUid|reviewNotes|'providerId'|'ownerUid'/);
  assert.match(block, /isOwnPubStore\(incoming\(\)\.publicStoreId\)/);
  assert.match(block, /getAfter\(\/databases\/\$\(database\)\/documents\/market_products\/\$\(productId\)\)\.data\.providerId == request\.auth\.uid/);
  assert.match(block, /allow delete:\s*if false;/);
});

test('market_inventory rule removes unrestricted verified-user reservedStock mutation', () => {
  const block = extractRuleBlock(rules, 'match /market_inventory/{inventoryId} {');
  assert.match(block, /allow read:\s*if isAdminOrProvider\(\);/);
  assert.doesNotMatch(block, /isVerifiedUser\(\) && incoming\(\)\.stock == existing\(\)\.stock/);
  assert.match(block, /isVerifiedUser\(\) && existing\(\)\.providerId == request\.auth\.uid && isApprovedMktProv\(request\.auth\.uid\) && diffOnly\(\['stock','reservedStock','updatedAtIso'\]\)/);
});

test('clientFirestoreStore buyer catalog, detail, cart, quote, checkout and cancel use market_public_products without raw inventory writes', () => {
  assert.match(clientStore, /export const MARKET_PUBLIC_PRODUCTS_COLLECTION = 'market_public_products';/);

  const catalogStart = clientStore.indexOf('export async function clientFetchMarketProducts');
  const catalogEnd = clientStore.indexOf('export async function clientFetchMarketSuggestions');
  const catalogSlice = clientStore.slice(catalogStart, catalogEnd);
  assert.match(catalogSlice, /MARKET_PUBLIC_PRODUCTS_COLLECTION/);
  assert.doesNotMatch(catalogSlice, /MARKET_COLLECTIONS\.products/);

  const checkoutStart = clientStore.indexOf('export async function clientCheckoutMarketCart');
  const checkoutEnd = clientStore.indexOf('export async function clientInitMarketPayment');
  const checkoutSlice = clientStore.slice(checkoutStart, checkoutEnd);
  assert.match(checkoutSlice, /MARKET_PUBLIC_PRODUCTS_COLLECTION/);
  assert.doesNotMatch(checkoutSlice, /MARKET_COLLECTIONS\.inventory/);

  const cancelStart = clientStore.indexOf('export async function clientCancelBuyerMarketOrder');
  const cancelEnd = clientStore.indexOf('export async function clientFetchProviderMarketOrders');
  const cancelSlice = clientStore.slice(cancelStart, cancelEnd);
  assert.doesNotMatch(cancelSlice, /MARKET_COLLECTIONS\.inventory/);
});

test('mobile owner auth emulator test waits for session restoration before clicking email verification refresh', () => {
  assert.match(ownerAuthSpec, /await expect\(pilotAdmission\.or\(refreshVerification\)\.first\(\)\)\.toBeVisible\(\{ timeout: 20_000 \}\);/);
});
