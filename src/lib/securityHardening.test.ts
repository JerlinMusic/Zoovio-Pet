import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { validateClinicalWritePermission } from './clinicalPermissions.ts';
import { isSafeAttachmentDataUrl } from './files.ts';

test('isSafeAttachmentDataUrl accepts safe clinical document/image/audio formats and blocks active payloads', () => {
  assert.equal(isSafeAttachmentDataUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isSafeAttachmentDataUrl('data:image/png;base64,iVBORw0KGgo='), true);
  assert.equal(isSafeAttachmentDataUrl('data:image/webp;base64,UklGRh4AAABXRUJQ'), true);
  assert.equal(isSafeAttachmentDataUrl('data:application/pdf;base64,JVBERi0xLjQ='), true);
  assert.equal(isSafeAttachmentDataUrl('data:text/plain;base64,SGVsbG8='), true);
  assert.equal(isSafeAttachmentDataUrl('data:audio/webm;codecs=opus;base64,GkXfo59C'), true);

  // Blocked dangerous payloads
  assert.equal(isSafeAttachmentDataUrl('data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='), false);
  assert.equal(isSafeAttachmentDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='), false);
  assert.equal(isSafeAttachmentDataUrl('javascript:alert(1)'), false);
  assert.equal(isSafeAttachmentDataUrl('https://evil.example/payload.pdf'), false);
  assert.equal(isSafeAttachmentDataUrl('data:application/pdf;base64,not*valid!'), false);
  assert.equal(isSafeAttachmentDataUrl(''), false);

  // Blocked oversized payload (>700KB)
  const oversized = `data:application/pdf;base64,${'A'.repeat(700_005)}`;
  assert.equal(isSafeAttachmentDataUrl(oversized), false);
});

test('clinical permission helper blocks owner & unapproved vet mutations while allowing approved clinics in vet portal', () => {
  const ownerAttempt = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'owner',
    isVetApproved: false,
    scope: 'clinical',
  });
  assert.equal(ownerAttempt.allowed, false);

  const vetInOwnerPortal = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'owner',
    isVetApproved: true,
    scope: 'documents',
  });
  assert.equal(vetInOwnerPortal.allowed, false);

  const unapprovedVet = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'vet',
    isVetApproved: false,
    scope: 'weight',
  });
  assert.equal(unapprovedVet.allowed, false);

  const approvedClinic = validateClinicalWritePermission({
    signedIn: true,
    portalMode: 'vet',
    isVetApproved: true,
    scope: 'clinical',
  });
  assert.equal(approvedClinic.allowed, true);
});

test('storage.rules enforces default-deny on legacy chatAttachments path and validates filenames', () => {
  const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
  assert.match(storageRules, /match \/\{allPaths=\*\*\}\s*\{\s*allow read, write: if false;/);
  assert.match(storageRules, /match \/chatAttachments\/\{threadId\}\/\{userId\}\/\{fileName\}\s*\{\s*allow read, write: if false;/);
  assert.equal(/function isAdmin\(\)/.test(storageRules), false);
  assert.match(storageRules, /fileName\.size\(\) <= 160/);
  assert.match(storageRules, /!fileName\.matches\('\.\*\\\\\.\\\\\.\.\*'\)/);
});

test('firestore.rules enforces chat attachment safety, clinic approval revocation, admin immutability, and QR expiration', () => {
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  // Admin records are managed exclusively by super admins; self-create is restricted to exact-match verified invites
  assert.match(
    firestoreRules,
    /match \/admins\/\{adminUid\}\s*\{\s*allow get: if isVerifiedIdentity\(\) && isValidId\(adminUid\) && \(isOwner\(adminUid\) \|\| isSuperAdmin\(\)\);\s*allow list, update, delete: if isSuperAdmin\(\);\s*allow create: if isSuperAdmin\(\) \|\| \(isVerifiedIdentity\(\) && isValidId\(adminUid\) && isOwner\(adminUid\) && claimMatchesAdminInvite\(\)\);/
  );
  assert.match(firestoreRules, /function claimMatchesAdminInvite\(\)/);
  assert.match(firestoreRules, /match \/adminInvites\/\{inviteEmail\}/);

  // Rejected vet cannot reset status back to pendiente_revision
  assert.match(
    firestoreRules,
    /existing\(\)\.get\('vetApprovalStatus', 'none'\) != 'rechazado'/
  );

  // Chat attachments validate safe MIME and base64 data URLs
  assert.match(firestoreRules, /function isSafeChatAttachmentMime\(mime\)/);
  assert.match(firestoreRules, /function isSafeChatAttachmentDataUrl\(dataUrl\)/);
  assert.match(firestoreRules, /isSafeChatAttachmentMime\(data\.mimeType\)/);
  assert.match(firestoreRules, /isSafeChatAttachmentDataUrl\(data\.fileDataUrl\)/);

  // Clinic access in chatThreads/messages/attachments requires active approval + institutional membership (revoked clinics/members lose access)
  assert.match(firestoreRules, /function isAuthorizedForClinicOwner\(clinicOwnerId\)/);
  assert.match(
    firestoreRules,
    /match \/chatThreads\/\{threadId\}[\s\S]*isAuthorizedForClinicOwner\(existing\(\)\.clinicOwnerId\)/
  );

  // QR token documents include internal owner/pet identifiers: direct reads are owner-only.
  // Public and recipient access must pass through the server projection endpoint.
  assert.match(
    firestoreRules,
    /match \/qrAccessTokens\/\{tokenId\}[\s\S]*allow get: if isVerifiedUser\(\)[\s\S]*exOwn\(\)/
  );
  assert.doesNotMatch(
    firestoreRules,
    /allow get: if isValidId\(tokenId\)[\s\S]*existing\(\)\.accessLevel == 'publico_limitado'/
  );

  const publicView = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PassportPublicView.tsx'), 'utf8');
  assert.equal(/if \(!isAuthenticated\) \{\s*const localFallback/.test(publicView), false);
  assert.match(publicView, /\/api\/pet\/qr-passport\//);
  assert.match(publicView, /Inicia sesión para ver este enlace/);
  assert.match(publicView, /loadLocalQrTokens\(\)/);
  assert.match(publicView, /if \(isAuthenticated\) \{\s*const localFound = loadLocalQrTokens/);

  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /app\.get\('\/api\/pet\/qr-passport\/:tokenId'/);
  assert.match(serverSource, /toPublicLimitedQrPassport/);
  assert.match(serverSource, /qrAccessRequiresAuthentication\(accessLevel\) && !verifiedCaller/);
});

test('firestore.rules enforces Zoovio Health addendum immutability, creator-only draft edits, scoped clinic grants, and owner adherence isolation', () => {
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

  // 1. Clinical record in-place edit blocked once clinic-verified or corrected by addendum; Case 2 verification/addendum links restricted
  assert.match(
    firestoreRules,
    /existing\(\)\.get\('creatorUid', existing\(\)\.ownerId\) == request\.auth\.uid[\s\S]*existing\(\)\.get\('verificationStatus', 'pendiente_confirmacion'\) != 'registro_clinico_verificado'[\s\S]*existing\(\)\.get\('verificationStatus', 'pendiente_confirmacion'\) != 'corregido_adenda'/
  );
  assert.match(
    firestoreRules,
    /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\[\s*'verificationStatus', 'addendaCount', 'latestAddendumId', 'updatedAt'\s*\]\)/
  );

  assert.match(firestoreRules, /function isRecordVerification\(\)[\s\S]*?hasOnly\(\['verificationStatus', 'verifiedByUid', 'verifiedAtIso', 'updatedAt'\]\)/);
  assert.match(firestoreRules, /function isAtomicAddendum\(recordId\)[\s\S]*?!exists\([\s\S]*?getAfter\([\s\S]*?authorUid == request\.auth\.uid/);
  // 2. Clinical addenda subcollection is strictly append-only (no update/delete)
  assert.match(
    firestoreRules,
    /match \/addenda\/\{addendumId\}[\s\S]*allow create: if isVerifiedUser\(\)[\s\S]*allow update, delete: if false;/
  );

  // 3. Health access grants require active status + non-expired request.time and clinic ownership match
  assert.match(
    firestoreRules,
    /function hasActiveHealthGrant\(petId\)[\s\S]*status == 'active'[\s\S]*expiresAt > request\.time/
  );
  assert.match(
    firestoreRules,
    /match \/healthAccessGrants\/\{grantId\}[\s\S]*grantId == \(incoming\(\)\.petId \+ '_' \+ incoming\(\)\.granteeClinicOwnerUid\)/
  );

  // 4. Health access requests cannot be deleted and only owner can approve/reject pending requests
  assert.match(
    firestoreRules,
    /match \/healthAccessRequests\/\{requestId\}[\s\S]*existing\(\)\.status == 'pending'[\s\S]*incoming\(\)\.status in \['approved', 'rejected'\]/
  );
  assert.match(
    firestoreRules,
    /match \/healthAccessRequests\/\{requestId\}[\s\S]*allow delete: if false;/
  );

  // 5. Health audit logs are strictly append-only
  assert.match(
    firestoreRules,
    /match \/healthAuditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/
  );

  // 6. Owner medication adherence is isolated to ownerAdherenceLogs with recordedByRole == 'owner' while doseLogs remains clinic-only
  assert.match(
    firestoreRules,
    /match \/ownerAdherenceLogs\/\{logId\}[\s\S]*isValidOwnerMedicationAdherenceLog\(incoming\(\)\)/
  );
  assert.match(
    firestoreRules,
    /function isValidOwnerMedicationAdherenceLog\(data\)[\s\S]*data\.recordedByRole == 'owner'/
  );
});

test('App.tsx & server.ts enforce OCR non-auto-promotion, fail-closed auth on health endpoints, and read-only owner clinical guards', () => {
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

  // OCR records always saved as ocr_pendiente_revision
  assert.match(appSource, /verificationStatus:\s*'ocr_pendiente_revision'/);
  assert.match(appSource, /\[Digitalizado con OCR de PetBot · pendiente revisión profesional\]/);

  // Direct clinical editing redirects to ClinicalAddendumModal when clinic-verified
  assert.match(appSource, /setAddendumTarget\(/);

  // Server health interoperability & storage policy routes enforce verified Firebase bearer auth
  assert.match(serverSource, /app\.post\('\/api\/health\/export'[\s\S]*requireVerifiedFirebaseBearerToken/);
  assert.match(serverSource, /app\.post\('\/api\/health\/interoperability\/validate'[\s\S]*requireVerifiedFirebaseBearerToken/);
  assert.match(serverSource, /app\.get\('\/api\/health\/interoperability\/schema'[\s\S]*requireVerifiedFirebaseBearerToken/);
  assert.match(serverSource, /app\.get\('\/api\/health\/storage-policy'[\s\S]*requireVerifiedFirebaseBearerToken/);
});

test('firestore.rules & zoovioPet enforce owner entries isolation, collaborator anti-escalation, lost pet zero-PII, and owner clinical weight immutability', () => {
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');

  // 1. OwnerPetEntries require ownerId == auth.uid, parent pet ownership, immutable sourceOrigin & entryType (via affectedKeys allowlist)
  assert.match(
    firestoreRules,
    /function exOwn\(\)\s*\{\s*return existing\(\)\.ownerId == request\.auth\.uid;\s*\}/
  );
  assert.match(
    firestoreRules,
    /match \/ownerPetEntries\/\{entryId\}[\s\S]*isValidOwnerPetEntry\(incoming\(\)\)[\s\S]*(?:existing\(\)\.ownerId == request\.auth\.uid|exOwn\(\))[\s\S]*incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\[\s*'entryDate', 'title', 'notes', 'payloadJson',\s*'storagePath', 'fileName', 'mimeType', 'fileSizeBytes',\s*'updatedAtIso', 'updatedAt'\s*\]\)/
  );
  assert.match(
    firestoreRules,
    /function isValidOwnerPetEntry\(data\)[\s\S]*data\.sourceOrigin == 'aporte_propietario'/
  );

  // 2. PetCollaborators forbid principal owner role escalation and forbid collaborators from mutating role/permissions when accepting
  assert.match(
    firestoreRules,
    /function isValidPetCollaborator\(data\)[\s\S]*data\.role in \['copropietario', 'cuidador', 'consulta'\]/
  );
  assert.match(
    firestoreRules,
    /match \/petCollaborators\/\{collabId\}[\s\S]*existing\(\)\.status == 'pendiente'[\s\S]*incoming\(\)\.status in \['activo', 'rechazado'\][\s\S]*(?:incoming\(\)\.role == existing\(\)\.role|keep\('role'\))[\s\S]*(?:incoming\(\)\.permissions == existing\(\)\.permissions|keep\('permissions'\))/
  );

  // 3. LostPetReports enforce strict keys().hasOnly allowlist excluding exact street address or email leakage
  assert.match(
    firestoreRules,
    /function isValidLostPetReport\(data\)[\s\S]*data\.keys\(\)\.hasOnly\(\[\s*'petId', 'ownerId', 'petName', 'species', 'breed', 'photoUrl',\s*'physicalTraits', 'lostDate', 'lastSeenZone', 'contactPhone',\s*'rewardNote', 'status', 'createdAtIso', 'updatedAtIso', 'createdAt', 'updatedAt'\s*\]\)/
  );

  // 4. LostPetSightings parent report validation + immutable entries
  assert.match(
    firestoreRules,
    /match \/lostPetReports\/\{reportId\}[\s\S]*match \/sightings\/\{sightingId\}[\s\S]*get\(\/databases\/\$\(database\)\/documents\/lostPetReports\/\$\(reportId\)\)\.data\.ownerId == request\.auth\.uid[\s\S]*allow update: if false;/
  );

  // 5. PrivacySettings strictly scoped to ownerUid
  assert.match(
    firestoreRules,
    /match \/privacySettings\/\{settingId\}[\s\S]*isVerifiedUser\(\) && isValidId\(userId\) && isValidId\(settingId\)[\s\S]*isOwner\(userId\) && (?:existing\(\)\.ownerId == request\.auth\.uid|exOwn\(\))/
  );

  // 6. Owner cannot mutate Pet.weightKg directly from client update paths or add clinic-verified records from owner wellness
  assert.match(
    firestoreRules,
    /match \/pets\/\{petId\}[\s\S]*\(!\('weightKg' in incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\) \|\| isApprovedClinic\(\)\)/
  );
  assert.match(appSource, /entryType:\s*'owner_weight'/);
});

test('Zoovio Vet enforces clinicVetOps multi-tenant isolation, Kardex/Consent/Certificate immutability, Pet weightKg grant isolation, and clinicImaging storage bounds', () => {
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const storageRules = fs.readFileSync(path.resolve(process.cwd(), 'storage.rules'), 'utf8');
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

  // 1. clinicVetOps requires isApprovedClinic(), clinicOwnerId == auth.uid, and forbids modifying/deleting kardex_admin, consent, or certificate
  assert.match(
    firestoreRules,
    /match \/clinicVetOps\/\{opId\}[\s\S]*existing\(\)\.opType != 'kardex_admin'[\s\S]*existing\(\)\.opType != 'consent'[\s\S]*existing\(\)\.opType != 'certificate'/
  );
  assert.match(
    firestoreRules,
    /match \/clinicVetOps\/\{opId\}[\s\S]*allow delete:[\s\S]*existing\(\)\.opType != 'kardex_admin'[\s\S]*existing\(\)\.opType != 'consent'[\s\S]*existing\(\)\.opType != 'certificate'/
  );

  // 2. External clinic write grant can ONLY update weightKg + updatedAt (cannot alter owner identity/profile fields)
  assert.match(
    firestoreRules,
    /match \/pets\/\{petId\}[\s\S]*hasClinicalWriteGrant\(petId\)[\s\S]*incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['weightKg', 'updatedAt'\]\)/
  );

  // 3. storage.rules isolates /clinicImaging/{clinicOwnerId}/{petId}/{fileName} to <= 10MB safe MIME & owner UID without isAdmin()
  assert.match(storageRules, /match \/clinicImaging\/\{clinicOwnerId\}\/\{petId\}\/\{fileName\}/);
  assert.match(storageRules, /request\.resource\.size <= 10 \* 1024 \* 1024/);
  assert.match(storageRules, /request\.auth\.uid == clinicOwnerId/);
  assert.equal(/function\s+isAdmin/.test(storageRules), false);

  // 4. Server Zoovio Vet endpoints enforce verified Firebase bearer auth + RBAC/ABAC via vetApiRouter
  const vetRouterSource = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/vetApiRouter.ts'), 'utf8');
  assert.match(serverSource, /app\.use\(\s*'\/api\/vet',\s*createVetApiRouter\([\s\S]*requireVerifiedBearerToken:\s*requireVerifiedFirebaseBearerToken/);
  assert.match(vetRouterSource, /router\.get\('\/storage-policy'[\s\S]*requireVerifiedBearerToken[\s\S]*verifyVetEndpointAccess/);
  assert.match(vetRouterSource, /router\.post\('\/patient-lookup-request'[\s\S]*requireVerifiedBearerToken[\s\S]*verifyVetEndpointAccess/);
  assert.match(vetRouterSource, /router\.post\('\/reports\/export'[\s\S]*requireVerifiedBearerToken[\s\S]*verifyVetEndpointAccess/);

  // 5. Multi-account memberships, atomic locks, parent hospitalization guard, medication rectification & PetBot vet draft banner
  assert.match(firestoreRules, /match \/clinicMemberships\/\{membershipId\}[\s\S]*isValidClinicMembership\(incoming\(\)\)/);
  assert.match(firestoreRules, /match \/clinicInvites\/\{inviteId\}[\s\S]*isValidClinicInvite\(incoming\(\)\)/);
  assert.match(firestoreRules, /match \/clinicBindings\/\{memberUid\}[\s\S]*isValidClinicBinding\(incoming\(\)\)/);
  assert.match(firestoreRules, /match \/vetSlotLocks\/\{lockId\}[\s\S]*allow update: if false;/);
  assert.match(firestoreRules, /match \/vetIdempotencyLocks\/\{lockId\}[\s\S]*allow update, delete: if false;/);
  assert.match(firestoreRules, /incoming\(\)\.opType != 'kardex_admin'[\s\S]*parentOpId[\s\S]*\.data\.opType == 'hospitalization'[\s\S]*\.data\.status != 'alta_clinica'/);
  assert.match(firestoreRules, /match \/medicationPlans\/\{planId\}[\s\S]*affectedKeys\(\)\.hasOnly\(\['status', 'updatedAt'\]\)/);
  assert.match(firestoreRules, /function isClinicVetOpImmutable\(data\)[\s\S]*'finalizada', 'finalizado', 'completado', 'informado'/);
  assert.match(serverSource, /\[Borrador sugerido · Requiere criterio veterinario\]/);
});

test('server.ts enforces stopOnQuota: true on all Gemini endpoints, pure multipart streaming on /api/files, and src/ never reassigns window.fetch', () => {
  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

  // /api/files mounts createClinicalFilesRouter before global express.json so Busboy handles multipart streaming directly
  const filesMountIdx = serverSource.indexOf("app.use(\n    '/api/files'");
  const jsonMountIdx = serverSource.indexOf("app.use(express.json({ limit: '4mb' }))");
  assert.ok(filesMountIdx !== -1 && jsonMountIdx !== -1 && filesMountIdx < jsonMountIdx);
  assert.equal(
    /app\.use\(\s*'\/api\/files'\s*,\s*express\.json/.test(serverSource),
    false,
    '/api/files must not wrap uploads with a large express.json parser'
  );

  // Every generateContentWithFallback call (4, including Market IA) and direct fallback check (transcribe-voice) stops immediately on 429 quota exhaustion
  const fallbackMatches = [...serverSource.matchAll(/generateContentWithFallback\([^)]*,\s*\{([\s\S]*?)\}\s*\)/g)];
  assert.equal(fallbackMatches.length, 4, `Expected 4 Gemini fallback calls, found ${fallbackMatches.length}`);
  for (const match of fallbackMatches) {
    assert.match(match[1], /stopOnQuota:\s*true/, 'All Gemini routes must set stopOnQuota: true to prevent costly retries on 429');
  }
  assert.match(serverSource, /canFallbackAfterGeminiError\(status,\s*true\)/);

  // Zero window.fetch / globalThis.fetch reassignments across src/
  const walkTs = (dir: string): string[] => {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const out: string[] = [];
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...walkTs(full));
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry.name)) {
        out.push(full);
      }
    }
    return out;
  };
  const srcFiles = walkTs(path.resolve(process.cwd(), 'src'));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /(window|globalThis)\.fetch\s*=/.test(content),
      false,
      `Disallowed fetch reassignment detected in ${path.relative(process.cwd(), file)}`
    );
  }

  // clinicalFiles Firestore rule isolates cross-clinic metadata and enforces clinic_only + active lifecycle on owner branch
  const firestoreRules = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');
  const clinicalFilesBlock = firestoreRules.match(/match \/clinicalFiles\/\{fileId\}[\s\S]*?\n    \}/)?.[0] || '';
  assert.match(clinicalFilesBlock, /accessScope', 'clinic_and_authorized_owner'\) != 'clinic_only'/);
  assert.match(clinicalFilesBlock, /lifecycleStatus', 'active'\) == 'active'/);
  assert.equal(/hasActiveHealthGrant\(/.test(clinicalFilesBlock), false);
});

test('GitHub sync & CI/Render configurations ignore test artifacts, pin Firebase CLI, unify production start/build, and target nominal Firestore DB exclusively in isolated emulators', () => {
  const gitignore = fs.readFileSync(path.resolve(process.cwd(), '.gitignore'), 'utf8');
  assert.match(gitignore, /^test-results\/$/m);
  assert.match(gitignore, /^playwright-report\/$/m);

  const workflow = fs.readFileSync(
    path.resolve(process.cwd(), '.github/workflows/firebase-rules-ci.yml'),
    'utf8'
  );
  assert.match(workflow, /^permissions:\s*\n  contents: read\s*$/m);
  assert.match(workflow, /persist-credentials:\s*false/);
  assert.match(workflow, /firebase-tools@\d+\.\d+\.\d+/);
  assert.match(workflow, /--project zoovio-vet-rules-ci-test/);
  assert.match(workflow, /--project demo-zoovio-mobile/);
  assert.equal(/quantum-house-43rp2/.test(workflow), false);

  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const renderYaml = fs.readFileSync(path.resolve(process.cwd(), 'render.yaml'), 'utf8');
  assert.equal(pkg.scripts?.start, 'node --import tsx server.ts');
  assert.equal(pkg.scripts?.build, 'vite build && node scripts/check-initial-bundle.mjs');
  assert.ok(pkg.dependencies?.tsx, 'tsx must be in dependencies for NODE_ENV=production');
  assert.equal(pkg.devDependencies?.tsx, undefined, 'tsx must not remain only in devDependencies');
  assert.match(renderYaml, /plan:\s*free/);
  assert.match(renderYaml, /autoDeployTrigger:\s*checksPass/);
  assert.match(renderYaml, /healthCheckPath:\s*\/api\/health/);
  assert.match(renderYaml, /buildCommand:\s*bun install --frozen-lockfile && bun run build/);
  assert.match(renderYaml, /startCommand:\s*node --import tsx server\.ts/);

  const appletConfig = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8')
  ) as { projectId: string; firestoreDatabaseId: string };
  const nominalDb = appletConfig.firestoreDatabaseId;
  const firebaseJson = fs.readFileSync(path.resolve(process.cwd(), 'firebase.json'), 'utf8');
  const mobileFirebaseJson = fs.readFileSync(
    path.resolve(process.cwd(), 'firebase.mobile-test.json'),
    'utf8'
  );
  assert.match(firebaseJson, new RegExp(`"database":\\s*"${nominalDb}"`));
  assert.match(mobileFirebaseJson, new RegExp(`"database":\\s*"${nominalDb}"`));

  const firestoreEmuTests = fs.readFileSync(
    path.resolve(process.cwd(), 'tests/emulator/firestore.rules.emulator.test.ts'),
    'utf8'
  );
  const storageAndBackendEmuTests = fs.readFileSync(
    path.resolve(process.cwd(), 'tests/emulator/storage.rules.and.backend.emulator.test.ts'),
    'utf8'
  );
  const mobileSpec = fs.readFileSync(
    path.resolve(process.cwd(), 'tests/mobile-emulator/owner.spec.ts'),
    'utf8'
  );
  const clientFirebase = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');

  assert.match(firestoreEmuTests, new RegExp(nominalDb));
  assert.match(firestoreEmuTests, /getClientFirestore\([^,]+,\s*NOMINAL_DATABASE_ID\)/);
  assert.match(storageAndBackendEmuTests, new RegExp(nominalDb));
  assert.match(mobileSpec, new RegExp(nominalDb));
  assert.equal(/firestoreDatabaseId:\s*'\(default\)'/.test(clientFirebase), false);

  for (const testSource of [firestoreEmuTests, storageAndBackendEmuTests, mobileSpec]) {
    assert.equal(
      testSource.includes(appletConfig.projectId),
      false,
      'Isolated emulator tests must never reference production projectId'
    );
  }
});

test('Vercel & Render deployment configs and Express server enforce CSSLP/CSSD headers, origin hygiene, graceful shutdown, SQL TLS, and OAuth popup fallback', () => {
  const vercelJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
    headers?: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const globalHeaders = Object.fromEntries(
    (vercelJson.headers?.find((h) => h.source === '/:path*')?.headers ?? []).map((h) => [h.key, h.value])
  );
  const apiHeaders = Object.fromEntries(
    (vercelJson.headers?.find((h) => h.source === '/api/:path*')?.headers ?? []).map((h) => [h.key, h.value])
  );
  assert.match(globalHeaders['Strict-Transport-Security'] || '', /max-age=63072000/);
  assert.equal(globalHeaders['X-Content-Type-Options'], 'nosniff');
  assert.equal(globalHeaders['Referrer-Policy'], 'strict-origin-when-cross-origin');
  assert.equal(globalHeaders['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.match(globalHeaders['Permissions-Policy'] || '', /payment=\(\)/);
  assert.equal(globalHeaders['X-DNS-Prefetch-Control'], 'off');
  assert.equal(globalHeaders['X-Permitted-Cross-Domain-Policies'], 'none');
  assert.equal(globalHeaders['CDN-Cache-Control'], 'no-store');
  assert.equal(globalHeaders['X-Frame-Options'], undefined);
  assert.match(apiHeaders['Content-Security-Policy'] || '', /default-src 'none'/);
  assert.match(apiHeaders['Cache-Control'] || '', /no-store/);

  const renderYaml = fs.readFileSync(path.resolve(process.cwd(), 'render.yaml'), 'utf8');
  assert.match(renderYaml, /key:\s*ALLOWED_ORIGINS/);
  assert.match(renderYaml, /key:\s*TRUST_PROXY_HOPS/);
  assert.match(renderYaml, /key:\s*SQL_SSL/);
  assert.match(renderYaml, /key:\s*DISABLE_HMR/);

  const serverSource = fs.readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
  assert.match(serverSource, /app\.set\('trust proxy'/);
  assert.match(serverSource, /Cross-Origin-Opener-Policy.*same-origin-allow-popups/);
  assert.match(serverSource, /Permissions-Policy/);
  assert.match(serverSource, /Strict-Transport-Security/);
  assert.match(serverSource, /default-src 'none'; frame-ancestors 'none'/);
  assert.match(serverSource, /dotfiles:\s*'deny'/);
  assert.match(serverSource, /process\.once\('SIGTERM'/);
  assert.match(serverSource, /httpServer\.requestTimeout\s*=\s*30_000/);
  assert.match(serverSource, /AbortSignal\.timeout\(10_000\)/);
  assert.match(serverSource, /entity\.parse\.failed/);
  assert.equal(/Settings > Secrets/.test(serverSource), false, 'Client-facing errors must not expose internal secret panel names');
  assert.equal(/res\.status\([^)]+\)\.json\([\s\S]{0,160}GEMINI_API_KEY/.test(serverSource), false, 'Client-facing errors must not expose env var names');
  assert.equal(/X-Frame-Options/.test(serverSource), false, 'Server must not set X-Frame-Options');

  const dbSource = fs.readFileSync(path.resolve(process.cwd(), 'src/db/index.ts'), 'utf8');
  assert.match(dbSource, /rejectUnauthorized:\s*true/);
  assert.match(dbSource, /export async function closeSqlPool/);

  const filesRouter = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/clinicalFilesRouter.ts'), 'utf8');
  assert.match(filesRouter, /downloadFileName\.replace\(\/\[\^a-zA-Z0-9\._-\]\/g, '_'\)/);
  assert.match(filesRouter, /Math\.min\(Math\.max\(Math\.floor\([^)]+\), 30\), 600\)/);

  const firebaseClient = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/firebase.ts'), 'utf8');
  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  const authLanding = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AuthLanding.tsx'), 'utf8');
  const authModal = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AuthRegistrationModal.tsx'), 'utf8');
  assert.match(firebaseClient, /export async function signInWithProviderSafe/);
  assert.match(firebaseClient, /signInWithRedirect\(auth, provider, browserPopupRedirectResolver\)/);
  assert.match(firebaseClient, /signInWithPopup\(auth, provider, browserPopupRedirectResolver\)/);
  assert.match(firebaseClient, /shouldFallbackToRedirect && !isEmbeddedFrame\(\)/);
  assert.match(firebaseClient, /persistence: \[browserLocalPersistence, browserSessionPersistence\]/);
  assert.match(firebaseClient, /auth\/session-not-persisted/);
  assert.match(appSource, /auth\/session-lost/);
  assert.doesNotMatch(appSource, /if \(firebaseUser \? !isCurrentAccount\(firebaseUser\.uid, auth\.currentUser\?\.uid\)/);
  assert.match(firebaseClient, /export function mapFirebaseAuthError/);
  assert.match(firebaseClient, /\$\{message\} \(\$\{diagnostic\}\)/);
  assert.match(firebaseClient, /export function getSafeStandaloneAppUrl/);
  assert.match(appSource, /getRedirectResult\(auth\)/);
  assert.match(appSource, /signInWithProviderSafe\(googleProvider/);
  assert.match(authLanding, /signInWithProviderSafe\(microsoftProvider/);
  assert.match(authLanding, /rel="noopener noreferrer"/);
  assert.match(authModal, /signInWithProviderSafe\(provider/);
  assert.match(authModal, /rel="noopener noreferrer"/);
});


