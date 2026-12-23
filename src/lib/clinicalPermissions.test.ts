import assert from 'node:assert/strict';
import test from 'node:test';
import { validateClinicalWritePermission } from './clinicalPermissions';

test('blocks clinical registration when user is not signed in', () => {
  const res = validateClinicalWritePermission({
    signedIn: false,
    portalMode: 'vet',
    isVetApproved: true,
    scope: 'clinical',
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'not_signed_in');
  assert.match(res.message, /Entrada bloqueada/i);
});

test('blocks clinical registration and editing for pet owners', () => {
  const res = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'owner',
    isVetApproved: true,
    scope: 'clinical',
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'owner_portal');
  assert.match(res.title, /exclusivo de clínicas veterinarias/i);
});

test('blocks weight updates for pet owners', () => {
  const res = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'owner',
    isVetApproved: false,
    scope: 'weight',
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'owner_portal');
  assert.match(res.message, /peso/i);
});

test('blocks unapproved veterinary accounts in vet portal', () => {
  const res = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'vet',
    isVetApproved: false,
    scope: 'weight',
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'vet_unapproved');
});

test('allows approved veterinary clinic in vet portal for both clinical and weight forms', () => {
  const clinical = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'vet',
    isVetApproved: true,
    scope: 'clinical',
  });
  const weight = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'vet',
    isVetApproved: true,
    scope: 'weight',
  });
  const documents = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'vet',
    isVetApproved: true,
    scope: 'documents',
  });
  assert.equal(clinical.allowed, true);
  assert.equal(clinical.code, 'allowed');
  assert.equal(weight.allowed, true);
  assert.equal(weight.code, 'allowed');
  assert.equal(documents.allowed, true);
  assert.equal(documents.code, 'allowed');
});

test('blocks expedientes, vaccines, and exams mutations for pet owners', () => {
  const res = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'owner',
    isVetApproved: true,
    scope: 'documents',
  });
  assert.equal(res.allowed, false);
  assert.equal(res.code, 'owner_portal');
  assert.match(res.message, /vacunas y exámenes/i);
});
