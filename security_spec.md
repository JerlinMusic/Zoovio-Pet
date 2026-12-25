# Zoovio Pet Security Specification (Phase 0)

## 1. Data Invariants
1. **Owner Exclusivity on Pets & Sub-records**: A `Pet`, `MedicalRecord`, or `PetDocument` can only be read, created, updated, or deleted by its verified `ownerId == request.auth.uid`.
2. **PII Isolation**: User email and phone are stored exclusively in `/users/{userId}/private/info` and are strictly unreadable and unwritable by any user other than `request.auth.uid == userId`.
3. **Clinic Ownership & Directory Integrity**: A `Clinic` can only be created, updated, or deleted by its `ownerId`. Clinics only expose business directory metadata (`name`, `specialty`, `address`, `city`, `hours`, `clinicContact`, `vetName`), never personal user PII.
4. **Relational Sync on Shared Packets, Appointments & Chat**:
   - Every `SharedPacket`, `Appointment`, and `ChatThread` created by an owner must reference an existing `Pet` owned by `request.auth.uid` and an existing `Clinic` whose `ownerId` matches `incoming().clinicOwnerId`.
   - Access to `SharedPacket`, `Appointment`, and `ChatThread` is restricted solely to `ownerId` or `clinicOwnerId`.
5. **Terminal State Locking**: Once an `Appointment` reaches `'cancelada'` or `'completada'`, no further mutations are permitted.
6. **Temporal Integrity**: `createdAt` is immutable and must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
7. **Volumetric & ID Poisoning Guards**: All document IDs match `^[a-zA-Z0-9_\\-]+$` with length `1..128`, and every string and bounded list enforces strict `.size()` limits.
8. **Verified Identity Clinical Gate**: All reads and writes across clinical collections (`pets`, `records`, `documents`, `petPassports`, `sharedPackets`, `appointments`, `examConfirmations`, `chatThreads`, `medicationPlans`, `auditLogs`) require either `request.auth.token.email_verified == true` or verified Firebase Phone SMS authentication (`sign_in_provider == 'phone'` with a valid `phone_number`). Administrative privileges strictly require `email_verified == true`.
9. **Veterinary Onboarding & Admin Approval Isolation**: Business applicants write `/vetRegistrations/{uid}` strictly with `approvalStatus == 'pendiente_revision'` and empty review fields. Only an authenticated verified admin (`/admins/{uid}` or bootstrap admin) may transition `approvalStatus` to `'aprobado'`, `'observado'`, or `'rechazado'`. Creating `/clinics/{clinicId}` requires either `isAdmin()` or an `'aprobado'` registration.
10. **Zero Credential Persistence**: Passwords, OTP codes, and external provider secrets are never written to Firestore, Storage, `localStorage`, or logs.
11. **Clinic-Only Clinical Authority**: Only verified approved veterinary clinics (`isAdmin() || isApprovedVetApplicant()`) may create/update/delete prescribed `MedicationPlan` / `MedicationDoseLog` documents, create/update/delete any `MedicalRecord` clinical event entries under `/pets/{petId}/records/{recordId}`, or modify `weightKg` on existing `Pet` documents. Owners retain read-only visibility (`get`, `list`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Pet Read**: Unauthenticated client attempts `getDoc('/pets/pet1')` -> `PERMISSION_DENIED`.
2. **Unverified Email Pet Write**: Signed-in user with `email_verified: false` attempts to create `/pets/pet1` -> `PERMISSION_DENIED`.
3. **Cross-Owner Pet Read/List**: User B attempts `getDocs(collection(db, 'pets'))` without `where('ownerId', '==', uidB)` or reads User A's pet -> `PERMISSION_DENIED`.
4. **Identity Spoofing on Pet Create**: User B creates `/pets/petX` with `ownerId: 'userA'` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: User A creates `/pets/pet1` with extra key `isVerifiedAdmin: true` -> `PERMISSION_DENIED`.
6. **PII Scraping**: User B attempts `getDoc('/users/userA/private/info')` -> `PERMISSION_DENIED`.
7. **Orphaned Medical Record**: Approved clinic attempts to create `/pets/nonexistentPet/records/rec1` -> `PERMISSION_DENIED`.
8. **Clinic Impersonation on Appointment Create**: User A creates `/appointments/apt1` with `clinicOwnerId: 'attackerUid'` while `clinics/clinic1.ownerId == 'vetUid'` -> `PERMISSION_DENIED`.
9. **Owner Self-Confirming Appointment**: Owner tries to update `appointments/apt1` changing `status` to `'confirmada'` -> `PERMISSION_DENIED`.
10. **Terminal Appointment Mutation**: Vet tries to update `appointments/apt1` after `status == 'cancelada'` -> `PERMISSION_DENIED`.
11. **Chat Message Role Spoofing**: Owner (in a thread with another clinic) attempts to send a message with `senderRole: 'vet'` -> `PERMISSION_DENIED`.
12. **ID Poisoning / 1.5KB Junk ID**: User attempts to create `/pets/${'a'.repeat(300)}` -> `PERMISSION_DENIED`.
13. **FCM Token Scraping**: User B attempts `getDoc('/users/userA/pushSubscriptions/sub1')` -> `PERMISSION_DENIED`.
14. **Unsolicited Exam Confirmation**: Clinic B attempts to create `/examConfirmations/ex1` for User A without an appointment owned by Clinic B -> `PERMISSION_DENIED`.
15. **Empty Health Status Confirmation**: User sends `messageType: 'confirmacion_salud'` with empty `healthStatus: ''` -> `PERMISSION_DENIED`.
16. **Invalid Vaccine Alert Lead Days**: User updates `users/userA/pushSubscriptions/sub1` with `vaccineLeadDays: 999` -> `PERMISSION_DENIED`.
17. **Orphaned Passport Write**: User A creates `/petPassports/nonexistentPet` -> `PERMISSION_DENIED`.
18. **Short/Guessable QR Token Create**: User A creates `/qrAccessTokens/short123` (under 16 chars) -> `PERMISSION_DENIED`.
19. **Revoked or Expired QR Token Public Read**: Unauthenticated client runs `getDoc('/qrAccessTokens/revokedOrExpiredToken')` -> `PERMISSION_DENIED`.
19b. **Unauthenticated Clinical QR Token Read**: Unauthenticated client runs `getDoc` on a live `cuidador` or `veterinario` token -> `PERMISSION_DENIED`. Unauthenticated get is limited to live `publico_limitado` tokens.
20. **Immutable Audit Log Tampering**: User A attempts to `updateDoc` or `deleteDoc` `/auditLogs/log1` -> `PERMISSION_DENIED`.
21. **QR Token List Enumeration**: Unauthenticated or non-owner user runs `getDocs(collection(db, 'qrAccessTokens'))` -> `PERMISSION_DENIED`.
22. **Unauthorized Clinic Service Creation**: Non-owner of `clinic1` attempts to create `/clinicServices/srv1` for `clinic1` -> `PERMISSION_DENIED`.
23. **Orphaned Medication Dose Log**: User A attempts to create `/medicationPlans/nonexistentPlan/doseLogs/dose1` -> `PERMISSION_DENIED`.
24. **Cross-Owner Medication Plan Read**: User B attempts to read or list `/medicationPlans` owned by User A -> `PERMISSION_DENIED`.
25. **Chat Attachment Injection Outside Thread**: User C (neither owner nor clinicOwner of `thread1`) attempts to create `/chatThreads/thread1/attachments/att1` -> `PERMISSION_DENIED`.
26. **Unverified Email Clinical Read**: Signed-in user with `email_verified: false` attempts `getDoc('/pets/pet1')` -> `PERMISSION_DENIED`.
27. **Vet Self-Approval Escalation**: Verified non-admin applicant creates `/vetRegistrations/uidA` with `approvalStatus: 'aprobado'` or updates `approvalStatus` to `'aprobado'` -> `PERMISSION_DENIED`.
28. **Unapproved Clinic Creation**: Verified user without an `'aprobado'` `/vetRegistrations/{uid}` attempts to create `/clinics/clinic1` -> `PERMISSION_DENIED`.
29. **User Profile Privilege Escalation**: Non-admin user updates `/users/uidA` setting `vetApprovalStatus: 'aprobado'` -> `PERMISSION_DENIED`.
30. **Cross-Applicant Vet Document Read**: Non-admin user B attempts to read `/vetRegistrations/uidA/documents/doc1` -> `PERMISSION_DENIED`.
31. **Invalid Voice Note Attachment Injection**: User creates `/chatThreads/thread1/attachments/attVoice1` with `attachmentType: 'nota_voz'` and non-audio `mimeType: 'text/html'` or non-audio `fileDataUrl` -> `PERMISSION_DENIED`.
32. **Voice Note Tampering on Transcription Update**: Thread participant updates `/chatThreads/thread1/attachments/attVoice1` modifying `fileDataUrl` or overwriting an already populated `transcription` -> `PERMISSION_DENIED`.
33. **Invalid Medication Dose Reminder Lead Window**: User updates `users/userA/pushSubscriptions/sub1` with `medicationLeadMinutes: 999` -> `PERMISSION_DENIED`.
34. **Cross-Participant Chat Thread Archive Tampering**: Owner of `thread1` updates `chatThreads/thread1` setting `archivedByVet: true` without sending a message -> `PERMISSION_DENIED`.
35. **Inflated Unread Counter Tampering**: Owner marks `chatThreads/thread1` read by setting `unreadOwnerCount: 500` instead of `0` -> `PERMISSION_DENIED`.
36. **Non-Clinic Owner Mutating Medication Plan or Dose Log**: Non-clinic pet owner attempts to create/update `/medicationPlans/{planId}` or toggle `/medicationPlans/{planId}/doseLogs/{doseLogId}` -> `PERMISSION_DENIED`.
37. **Non-Clinic Owner Mutating Pet Weight**: Non-clinic pet owner updates `/pets/{petId}` modifying `weightKg` -> `PERMISSION_DENIED`.
38. **Non-Clinic Owner Creating or Editing Any Clinical Event Record**: Non-clinic pet owner creates, edits, or deletes `/pets/{petId}/records/{recId}` (any category: `'consulta'`, `'vacuna'`, `'control'`, `'diagnostico'`, etc.) -> `PERMISSION_DENIED`.
