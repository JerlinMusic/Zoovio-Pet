import assert from 'node:assert/strict';
import test from 'node:test';
import type { QrAccessToken } from '../types/zoovioPet';
import {
  findActiveTokenForPassportCode,
  formatRecentQrDisplayCode,
  MAX_RECENT_QR_SCANS,
  normalizePassportCode,
  parseQrTagPayload,
  recordRecentScannedQr,
  type RecentScannedQrEntry,
} from './qrTagScanner';

const SAMPLE_TOKEN_ID = 'qr_AbCdEfGhIjKlMnOpQrStUvWx1234';

test('parses full Zoovio Pet verification URLs with passport query param', () => {
  const res = parseQrTagPayload(
    `https://zooviopet.app/?passport=${SAMPLE_TOKEN_ID}&source=tag`
  );
  assert.equal(res.kind, 'token');
  if (res.kind === 'token') {
    assert.equal(res.tokenId, SAMPLE_TOKEN_ID);
    assert.equal(res.sourceFormat, 'verification_url');
  }
});

test('parses hash-based and root-relative passport verification URLs', () => {
  const hashRes = parseQrTagPayload(
    `https://zooviopet.app/#passport=${encodeURIComponent(SAMPLE_TOKEN_ID)}`
  );
  assert.equal(hashRes.kind, 'token');
  if (hashRes.kind === 'token') {
    assert.equal(hashRes.tokenId, SAMPLE_TOKEN_ID);
  }

  const relRes = parseQrTagPayload(`/?passport=${SAMPLE_TOKEN_ID}`);
  assert.equal(relRes.kind, 'token');
  if (relRes.kind === 'token') {
    assert.equal(relRes.tokenId, SAMPLE_TOKEN_ID);
  }
});

test('parses direct qr_ access tokens matching minimum Firestore ID length', () => {
  const res = parseQrTagPayload(`  ${SAMPLE_TOKEN_ID}  `);
  assert.equal(res.kind, 'token');
  if (res.kind === 'token') {
    assert.equal(res.tokenId, SAMPLE_TOKEN_ID);
    assert.equal(res.sourceFormat, 'direct_token');
  }
});

test('rejects truncated qr_ tokens below minimum 16-character length', () => {
  const res = parseQrTagPayload('qr_short123');
  assert.equal(res.kind, 'invalid');
  if (res.kind === 'invalid') {
    assert.match(res.message, /incompleto/i);
  }
});

test('normalizes and parses PP-CO passport codes across casing and spacing', () => {
  assert.equal(normalizePassportCode('  pp co ab12 9876 '), 'PP-CO-AB12-9876');
  const res = parseQrTagPayload('pp-co-luna-2026');
  assert.equal(res.kind, 'passport_code');
  if (res.kind === 'passport_code') {
    assert.equal(res.passportCode, 'PP-CO-LUNA-2026');
  }

  const urlCodeRes = parseQrTagPayload('https://zooviopet.app/?passport=PP-CO-MAX1-4455');
  assert.equal(urlCodeRes.kind, 'passport_code');
  if (urlCodeRes.kind === 'passport_code') {
    assert.equal(urlCodeRes.passportCode, 'PP-CO-MAX1-4455');
  }
});

test('rejects unrelated URLs or blank inputs with actionable messages', () => {
  const emptyRes = parseQrTagPayload('   ');
  assert.equal(emptyRes.kind, 'empty');

  const externalUrlRes = parseQrTagPayload('https://example.com/producto/12345');
  assert.equal(externalUrlRes.kind, 'invalid');
});

test('findActiveTokenForPassportCode ignores revoked and expired tokens and prefers publico_limitado', () => {
  const nowMs = Date.UTC(2026, 10, 25, 12, 0, 0);
  const baseToken: QrAccessToken = {
    id: SAMPLE_TOKEN_ID,
    tokenId: SAMPLE_TOKEN_ID,
    petId: 'pet-1',
    ownerId: 'owner-1',
    passportCode: 'PP-CO-PET1-2026',
    accessLevel: 'cuidador',
    recipientLabel: 'Cuidador',
    revoked: false,
    expiresAtIso: new Date(nowMs + 3_600_000).toISOString(),
    petName: 'Luna',
    petSpecies: 'Perro',
    petBreed: '',
    petSex: '',
    petBirthDate: '',
    petWeightLabel: '',
    petPhotoUrl: '',
    physicalTraits: '',
    microchip: '',
    habitualClinic: '',
    emergencyContactLine: '3001234567',
    allergiesSummary: [],
    chronicSummary: [],
    medicationsSummary: [],
    vaccinesSummary: [],
    recentClinicalSummary: [],
    createdByName: 'Tutor',
    createdAtIso: '2026-11-25T10:00:00.000Z',
  };

  const tokens: QrAccessToken[] = [
    {
      ...baseToken,
      tokenId: 'qr_revoked_0000000000001',
      accessLevel: 'publico_limitado',
      revoked: true,
    },
    {
      ...baseToken,
      tokenId: 'qr_expired_0000000000002',
      accessLevel: 'publico_limitado',
      expiresAtIso: new Date(nowMs - 10_000).toISOString(),
    },
    {
      ...baseToken,
      tokenId: 'qr_cuidador_000000000003',
      accessLevel: 'cuidador',
      createdAtIso: '2026-11-25T11:30:00.000Z',
    },
    {
      ...baseToken,
      tokenId: 'qr_public_00000000000004',
      accessLevel: 'publico_limitado',
      createdAtIso: '2026-11-25T11:00:00.000Z',
    },
  ];

  const found = findActiveTokenForPassportCode(tokens, 'pp-co-pet1-2026', nowMs);
  assert.ok(found);
  assert.equal(found?.tokenId, 'qr_public_00000000000004');
});

test('recordRecentScannedQr keeps at most 5 entries and moves duplicates to the top', () => {
  let history: RecentScannedQrEntry[] = [];
  const codes = [
    'PP-CO-AAA1-0001',
    'PP-CO-BBB2-0002',
    'PP-CO-CCC3-0003',
    'PP-CO-DDD4-0004',
    'PP-CO-EEE5-0005',
    'PP-CO-FFF6-0006',
  ];

  codes.forEach((code, idx) => {
    history = recordRecentScannedQr(
      history,
      { lookupValue: code, kind: 'passport_code', origin: 'camera' },
      `2026-11-25T10:0${idx}:00.000Z`
    );
  });

  assert.equal(history.length, MAX_RECENT_QR_SCANS);
  assert.equal(history[0].lookupValue, 'PP-CO-FFF6-0006');
  assert.equal(history[4].lookupValue, 'PP-CO-BBB2-0002');

  // Re-scanning an existing code in lowercase deduplicates and promotes it to index 0
  history = recordRecentScannedQr(
    history,
    { lookupValue: 'pp-co-ccc3-0003', kind: 'passport_code', origin: 'manual' },
    '2026-11-25T11:00:00.000Z'
  );
  assert.equal(history.length, 5);
  assert.equal(history[0].lookupValue, 'PP-CO-CCC3-0003');
  assert.equal(history[0].origin, 'manual');
});

test('formatRecentQrDisplayCode preserves PP-CO codes and abbreviates long tokens', () => {
  assert.equal(
    formatRecentQrDisplayCode('pp-co-luna-2026', 'passport_code'),
    'PP-CO-LUNA-2026'
  );
  assert.equal(
    formatRecentQrDisplayCode('qr_AbCdEfGhIjKlMnOpQrStUvWx1234', 'token'),
    'qr_AbCdEfGhI…Wx1234'
  );
});

