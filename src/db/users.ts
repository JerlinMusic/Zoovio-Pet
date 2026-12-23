import { serverErrorDiagnostic } from '../lib/operationalDiagnostics.ts';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import { petSyncSummaries, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName = '') {
  try {
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          updatedAt: new Date(),
        },
      })
      .returning();

    return result[0];
  } catch (error) {
    console.error(JSON.stringify(serverErrorDiagnostic('db/user-upsert', 500, error)));
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserByUid(uid: string) {
  try {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.uid, uid));
    return result[0] ?? null;
  } catch (error) {
    console.error(JSON.stringify(serverErrorDiagnostic('db/user-lookup', 500, error)));
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getUserPetSyncSummaries(uid: string) {
  try {
    return await db
      .select({
        id: petSyncSummaries.id,
        petExternalId: petSyncSummaries.petExternalId,
        petName: petSyncSummaries.petName,
        species: petSyncSummaries.species,
        notes: petSyncSummaries.notes,
        updatedAt: petSyncSummaries.updatedAt,
      })
      .from(petSyncSummaries)
      .innerJoin(users, eq(petSyncSummaries.userId, users.id))
      .where(eq(users.uid, uid));
  } catch (error) {
    console.error(JSON.stringify(serverErrorDiagnostic('db/pet-summary', 500, error)));
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
