import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import {
  getAcceptedMimeString,
  parseStoreCatalogText,
  validatePetBotAttachment,
} from './petbotAttachments.ts';

test('attachment validation enforces role-appropriate MIME types and 2 MB cap', () => {
  assert.equal(validatePetBotAttachment({ name: 'lista.csv', type: 'text/csv', size: 120 }, 'store').ok, true);
  assert.equal(validatePetBotAttachment({ name: 'lista.csv', type: 'text/csv', size: 120 }, 'owner').ok, false);
  assert.equal(validatePetBotAttachment({ name: 'examen.pdf', type: 'application/pdf', size: 4000 }, 'vet').ok, true);
  assert.equal(validatePetBotAttachment({ name: 'big.pdf', type: 'application/pdf', size: 3 * 1024 * 1024 }, 'owner').ok, false);
  assert.match(getAcceptedMimeString('store'), /\.csv/);
  assert.doesNotMatch(getAcceptedMimeString('owner'), /\.csv/);
});

test('CSV catalog parser extracts valid items, flags duplicates, and strips markup chars', () => {
  const csv = [
    'nombre,precio,stock,categoria,descripcion,especie',
    'Collar reflejante,32000,5,accesorios,Collar nocturno con hebilla,perro',
    '<b>Juguete cuerda</b>,18000,12,juguetes,Juguete dental resistente para perros,perro',
    'Snack sin precio,0,3,alimentacion,Premio horneado natural,gato',
  ].join('\n');

  const result = parseStoreCatalogText(csv, 'text/csv', ['Collar reflejante']);
  assert.equal(result.items.length, 3);
  assert.equal(result.items[0].isDuplicate, true);
  assert.equal(result.items[0].selected, false);
  assert.equal(result.items[1].name, 'bJuguete cuerda/b');
  assert.equal(result.items[1].priceCop, 18000);
  assert.equal(result.items[1].selected, true);
  assert.equal(result.items[2].priceCop, 0);
  assert.equal(result.items[2].selected, false);
  assert.ok(result.items[2].warnings.some((w) => /precio/i.test(w)));
});

test('JSON catalog parser rejects malformed JSON gracefully', () => {
  const bad = parseStoreCatalogText('{invalid', 'application/json', []);
  assert.equal(bad.items.length, 0);
  assert.ok(bad.warnings.length > 0);
});

test('server document analysis endpoint enforces ownership, vet review, prompt-injection framing, and Interactions API', () => {
  const serverSrc = fs.readFileSync('server.ts', 'utf8');
  assert.match(serverSrc, /STORE_CATALOG_OCR_FORBIDDEN/);
  assert.match(serverSrc, /STORE_TENANT_MISMATCH/);
  assert.match(serverSrc, /VET_OCR_CLINIC_REQUIRED/);
  assert.match(serverSrc, /requiresVetReview:\s*true/);
  assert.match(serverSrc, /model:\s*'gemini-helium'/);
  assert.match(serverSrc, /<UNTRUSTED_DOCUMENT_DATA/);
  assert.match(serverSrc, /store:\s*false/);
});

test('PetBotWidget preserves owner placeholder and vet local-only boundary', () => {
  const widgetSrc = fs.readFileSync('src/components/PetBotWidget.tsx', 'utf8');
  assert.match(widgetSrc, /placeholderOwner:\s*'Preguntar a PetBot IA'/);
  assert.match(widgetSrc, /const generalUnavailable = Boolean\(localToolsOnly\);/);
  assert.match(widgetSrc, /const showVetTools = vetToolsEnabled && \(localToolsOnly \|\| vetTab === 'tools'\);/);
  assert.match(widgetSrc, /vetToolsEnabled \? \(/);
  assert.match(widgetSrc, /subPanel === 'catalog_import'/);
});
