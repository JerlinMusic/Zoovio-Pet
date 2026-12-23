import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordSecurity,
  normalizeE164PhoneNumber,
  validateE164PhoneNumber,
  validateEmailFormat,
} from './authValidation';

test('validateEmailFormat accepts standard addresses and rejects malformed emails', () => {
  assert.deepEqual(validateEmailFormat('tutor@zooviopet.com'), { valid: true, error: null });
  assert.deepEqual(validateEmailFormat('  dr.perez+vet@clinica-sur.co  '), {
    valid: true,
    error: null,
  });

  assert.equal(validateEmailFormat('').valid, false);
  assert.equal(validateEmailFormat('sin-arroba.com').valid, false);
  assert.equal(validateEmailFormat('user@localhost').valid, false);
  assert.equal(validateEmailFormat('user@domain..com').valid, false);
  assert.equal(validateEmailFormat('user name@domain.com').valid, false);
  assert.equal(validateEmailFormat('user@domain.c').valid, false);
  assert.equal(validateEmailFormat(`${'a'.repeat(155)}@test.com`).valid, false);
});

test('evaluatePasswordSecurity enforces length, upper, lower, number, and special char', () => {
  const empty = evaluatePasswordSecurity('');
  assert.equal(empty.valid, false);
  assert.equal(empty.level, 'empty');
  assert.equal(empty.score, 0);

  const weak = evaluatePasswordSecurity('abc');
  assert.equal(weak.valid, false);
  assert.equal(weak.level, 'weak');
  assert.match(weak.firstError || '', /al menos 8 caracteres/);

  const noSpecial = evaluatePasswordSecurity('Zoovio2026');
  assert.equal(noSpecial.valid, false);
  assert.equal(noSpecial.level, 'medium');
  assert.match(noSpecial.firstError || '', /carácter especial/);

  const noUpper = evaluatePasswordSecurity('zoovio2026!');
  assert.equal(noUpper.valid, false);
  assert.match(noUpper.firstError || '', /mayúscula/);

  const noNumber = evaluatePasswordSecurity('ZoovioPet!');
  assert.equal(noNumber.valid, false);
  assert.match(noNumber.firstError || '', /número/);

  const strong = evaluatePasswordSecurity('Zoovio#26');
  assert.equal(strong.valid, true);
  assert.equal(strong.level, 'strong');
  assert.equal(strong.firstError, null);
  assert.equal(strong.score, 5);

  const veryStrong = evaluatePasswordSecurity('ZoovioPet#2026!');
  assert.equal(veryStrong.valid, true);
  assert.equal(veryStrong.level, 'very_strong');
  assert.equal(veryStrong.score, 5);
});

test('normalizeE164PhoneNumber and validateE164PhoneNumber sanitize spacing and enforce E.164 format', () => {
  assert.equal(normalizeE164PhoneNumber(' +57 (300) 123-4567 '), '+573001234567');
  assert.deepEqual(validateE164PhoneNumber('+57 300 123 4567'), {
    valid: true,
    normalized: '+573001234567',
    error: null,
  });

  assert.equal(validateE164PhoneNumber('').valid, false);
  assert.equal(validateE164PhoneNumber('3001234567').valid, false);
  assert.equal(validateE164PhoneNumber('+0012345678').valid, false);
  assert.equal(validateE164PhoneNumber('+57123').valid, false);
});

