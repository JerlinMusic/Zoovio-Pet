import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { buildScheduleSlotLockId } from '../../src/lib/vetOperationCore';

const projectId = 'demo-zoovio-mobile';
const databaseId = 'ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d';

for (const previousStatus of ['cancelada', 'reprogramada'] as const) {
  test(`la clínica confirma un cupo liberado por una cita ${previousStatus} del tutor`, async ({ context, page }) => {
    if (
      process.env.FIREBASE_AUTH_EMULATOR_HOST !== '127.0.0.1:9099' ||
      process.env.FIRESTORE_EMULATOR_HOST !== '127.0.0.1:8080' ||
      process.env.FIREBASE_STORAGE_EMULATOR_HOST !== '127.0.0.1:9199'
    ) throw new Error('Start the isolated Zoovio emulators before running this test.');
    await context.route('**/*', (route) =>
      new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort()
    );

    const key = randomUUID().slice(0, 8);
    const admin = initializeApp({ projectId }, `released-slot-${key}`);
    const db = getFirestore(admin, databaseId);
    const clinicOwnerId = `vet-${key}`;
    const clinicId = `clinic-${key}`;
    const previousOwner = `previous-owner-${key}`;
    const newOwner = `next-owner-${key}`;
    const previous = db.collection('appointments').doc(`previous-appt-${key}`);
    const candidate = db.collection('appointments').doc(`candidate-appt-${key}`);
    const date = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const time = '10:00';
    const lock = db.collection('vetSlotLocks').doc(buildScheduleSlotLockId({
      clinicId, branchId: 'main', professionalId: 'general', date, time,
    }));
    try {
      const email = `agenda-${key}@example.test`;
      const password = 'ZoovioMobile!2026';
      const clinicName = `Clínica ficticia ${key}`;
      const vetName = 'Veterinaria de prueba';
      const now = Timestamp.now();
      const previousTime = previousStatus === 'reprogramada' ? '12:00' : time;
      const petName = `Nébula ${key}`;
      const reason = `Nueva solicitud ficticia ${key}`;

      await getAuth(admin).createUser({ uid: clinicOwnerId, email, emailVerified: true, password, displayName: vetName });
      const seed = db.batch();
      seed.set(db.collection('users').doc(clinicOwnerId), { uid: clinicOwnerId, accountType: 'vet', displayName: vetName });
      seed.set(db.collection('vetRegistrations').doc(clinicOwnerId), {
        ownerId: clinicOwnerId, commercialName: clinicName, corporateEmail: email,
        responsibleVetName: vetName, approvalStatus: 'aprobado', createdAt: now, updatedAt: now,
      });
      seed.set(db.collection('clinics').doc(clinicId), {
        ownerId: clinicOwnerId, name: clinicName, specialty: 'Medicina veterinaria general',
        address: 'Calle de prueba 15', city: 'Bogotá', hours: '08:00 a 18:00',
        clinicContact: '', vetName, avatarUrl: '', isActive: true, createdAt: now, updatedAt: now,
      });

      const baseAppointment = {
        ownerName: 'Tutor sintético', petSpecies: 'Perro', clinicId, clinicName, clinicOwnerId,
        packetId: '', requestedDate: date, clinicNotes: '', ownerNotes: '', createdAt: now, updatedAt: now,
      };
      for (const [ownerId, name] of [[previousOwner, 'Luna anterior'], [newOwner, petName]]) {
        seed.set(db.collection('users').doc(ownerId), { uid: ownerId, accountType: 'owner', displayName: 'Tutor sintético' });
        seed.set(db.collection('pets').doc(`pet-${ownerId}`), {
          ownerId, name, species: 'Perro', breed: 'Mestizo', birthDate: '2023-01-01', sex: 'Hembra',
          weightKg: 12, microchip: '', neutered: false, photoUrl: '', emergencyContact: '',
          notes: '', createdAt: now, updatedAt: now,
        });
      }
      seed.set(previous, {
        ...baseAppointment, ownerId: previousOwner, petId: `pet-${previousOwner}`,
        petName: 'Luna anterior', reason: 'Solicitud previa ficticia', requestedTime: previousTime, status: previousStatus,
      });
      seed.set(candidate, {
        ...baseAppointment, ownerId: newOwner, petId: `pet-${newOwner}`,
        petName, reason, requestedTime: time, status: 'solicitada',
      });
      seed.set(lock, {
        clinicId, clinicOwnerId, branchId: 'main', professionalId: 'general',
        date, time, appointmentId: previous.id, lockedByUid: clinicOwnerId,
        lockedAtIso: new Date().toISOString(), createdAt: now,
      });
      await seed.commit();
      expect((await lock.get()).get('appointmentId')).toBe(previous.id);

      await page.goto('/');
      await page.locator('#loginRoleVet').click();
      await page.locator('#gateEmailInput').fill(email);
      await page.locator('#gatePasswordInput').fill(password);
      await page.locator('#gateSubmitLoginBtn').click();
      await page.getByRole('navigation', { name: 'Grupos clínicos de Zoovio Vet' })
        .getByRole('button', { name: 'Atención clínica', exact: true }).click();
      await page.getByLabel('Fecha referencia').fill(date);

      const booking = page.getByRole('article').filter({ hasText: petName }).filter({ hasText: reason });
      await booking.getByRole('button', { name: 'Confirmar', exact: true }).click();
      await expect(booking).toContainText('Confirmada');
      await expect.poll(async () => (await candidate.get()).get('status')).toBe('confirmada');
      await expect.poll(async () => (await lock.get()).get('appointmentId')).toBe(candidate.id);
      expect((await previous.get()).data()).toMatchObject({ status: previousStatus, requestedTime: previousTime });
    } finally {
      try {
        // These unique synthetic fixtures must not affect later tests' clinic selection.
        const cleanup = db.batch();
        for (const ref of [lock, previous, candidate, db.collection('clinics').doc(clinicId),
          db.collection('vetRegistrations').doc(clinicOwnerId)]) cleanup.delete(ref);
        for (const uid of [clinicOwnerId, previousOwner, newOwner]) cleanup.delete(db.collection('users').doc(uid));
        for (const uid of [previousOwner, newOwner]) cleanup.delete(db.collection('pets').doc(`pet-${uid}`));
        await cleanup.commit();
        await getAuth(admin).deleteUser(clinicOwnerId);
      } finally {
        await deleteApp(admin);
      }
    }
  });
}
