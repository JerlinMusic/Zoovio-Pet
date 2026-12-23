import fs from 'node:fs';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { getMetadata, ref, uploadBytes } from 'firebase/storage';

const projectId = 'zoovio-vet-rules-ci-test';
const bucket = `gs://${projectId}.appspot.com`;
const documentBytes = new TextEncoder().encode('%PDF-1.4 synthetic test');
const metadata = { contentType: 'application/pdf' };
let environment: RulesTestEnvironment;

test.before(async () => {
  environment = await initializeTestEnvironment({
    projectId,
    storage: { rules: fs.readFileSync('storage.rules', 'utf8') },
  });
});

test.after(async () => {
  await environment?.cleanup();
});

test('Verified owner documents are isolated by account', async () => {
  const path = 'pets/owner-a/pet-a/report.pdf';
  const owner = environment.authenticatedContext('owner-a', { email_verified: true });
  const other = environment.authenticatedContext('owner-b', { email_verified: true });
  const unverified = environment.authenticatedContext('owner-a', { email_verified: false });

  await assertSucceeds(uploadBytes(ref(owner.storage(bucket), path), documentBytes, metadata));
  await assertSucceeds(getMetadata(ref(owner.storage(bucket), path)));
  await assertFails(getMetadata(ref(other.storage(bucket), path)));
  await assertFails(getMetadata(ref(unverified.storage(bucket), path)));
  await assertFails(getMetadata(ref(environment.unauthenticatedContext().storage(bucket), path)));
});

test('Centralized clinical files cannot be read or written through the client SDK', async () => {
  const path = 'clinicalFiles/clinic-a/pet-a/report.pdf';
  await environment.withSecurityRulesDisabled(async (admin) => {
    await uploadBytes(ref(admin.storage(bucket), path), documentBytes, metadata);
  });

  for (const uid of ['clinic-a', 'owner-a', 'owner-b']) {
    const user = environment.authenticatedContext(uid, { email_verified: true });
    const storage = user.storage(bucket);
    await assertFails(getMetadata(ref(storage, path)));
    await assertFails(uploadBytes(ref(storage, 'clinicalFiles/clinic-a/pet-a/new.pdf'), documentBytes, metadata));
  }

  await assertFails(getMetadata(ref(environment.unauthenticatedContext().storage(bucket), path)));
});
