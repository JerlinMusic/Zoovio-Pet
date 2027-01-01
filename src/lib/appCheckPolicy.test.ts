import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAppCheckRequest,
  isAppCheckExemptPath,
  isValidRecaptchaV3SiteKey,
  resolveAppCheckMode,
} from './appCheckPolicy.ts';

test('resolveAppCheckMode defaults safely to off on missing or unknown values', () => {
  assert.equal(resolveAppCheckMode(undefined), 'off');
  assert.equal(resolveAppCheckMode(''), 'off');
  assert.equal(resolveAppCheckMode('invalid'), 'off');
  assert.equal(resolveAppCheckMode('MONITOR'), 'monitor');
  assert.equal(resolveAppCheckMode(' enforce '), 'enforce');
});

test('isAppCheckExemptPath exempts health, readiness, webhooks, and public QR reads', () => {
  assert.equal(isAppCheckExemptPath('/api/health'), true);
  assert.equal(isAppCheckExemptPath('/api/ready'), true);
  assert.equal(isAppCheckExemptPath('/api/market/webhooks/wompi'), true);
  assert.equal(isAppCheckExemptPath('/api/pet/qr-passport/tok_1234567890123456'), true);
  assert.equal(isAppCheckExemptPath('/api/petbot/chat'), false);
  assert.equal(isAppCheckExemptPath('/api/vet/patients'), false);
});

test('monitor mode logs missing or invalid tokens without blocking requests', async () => {
  const missing = await evaluateAppCheckRequest({
    mode: 'monitor',
    pathname: '/api/petbot/chat',
    token: undefined,
    verifyToken: async () => {},
  });
  assert.equal(missing.allowed, true);
  assert.equal(missing.action, 'warn');
  assert.equal(missing.diagnostic?.reason, 'missing');
  assert.equal(missing.diagnostic?.event, 'app_check_warning');

  const invalid = await evaluateAppCheckRequest({
    mode: 'monitor',
    pathname: '/api/files/clinical/1234567890123456789012/download',
    token: 'secret-token-should-not-leak',
    verifyToken: async () => { throw new Error('bad token'); },
  });
  assert.equal(invalid.allowed, true);
  assert.equal(invalid.action, 'warn');
  assert.equal(invalid.diagnostic?.reason, 'invalid');
  assert.equal(invalid.diagnostic?.route, '/api/files/clinical/:id/download');
  assert.equal(JSON.stringify(invalid.diagnostic).includes('secret-token'), false);
});

test('enforce mode rejects missing or invalid tokens and accepts valid tokens', async () => {
  const missing = await evaluateAppCheckRequest({
    mode: 'enforce',
    pathname: '/api/petbot/chat',
    token: '',
    verifyToken: async () => {},
  });
  assert.equal(missing.allowed, false);
  assert.equal(missing.action, 'reject');
  assert.equal(missing.diagnostic?.event, 'app_check_rejected');

  const valid = await evaluateAppCheckRequest({
    mode: 'enforce',
    pathname: '/api/petbot/chat',
    token: 'valid-token',
    verifyToken: async () => {},
  });
  assert.equal(valid.allowed, true);
  assert.equal(valid.action, 'allow');
  assert.equal(valid.diagnostic, undefined);
});

test('isValidRecaptchaV3SiteKey rejects placeholders and accepts standard reCAPTCHA keys', () => {
  assert.equal(isValidRecaptchaV3SiteKey(undefined), false);
  assert.equal(isValidRecaptchaV3SiteKey(''), false);
  assert.equal(isValidRecaptchaV3SiteKey('PetPass'), false);
  assert.equal(isValidRecaptchaV3SiteKey('replace-with-site-key'), false);
  assert.equal(isValidRecaptchaV3SiteKey('6LeIxAcTAAAAAJcZVRqyHh71UMIEGNQ_MXjiZKhI'), true);
});

