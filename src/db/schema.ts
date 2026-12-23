import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  preferredPortal: text('preferred_portal').notNull().default('owner'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const petSyncSummaries = pgTable('pet_sync_summaries', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id)
    .notNull(),
  petExternalId: text('pet_external_id').notNull(),
  petName: text('pet_name').notNull(),
  species: text('species').notNull(),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  petSummaries: many(petSyncSummaries),
}));

export const petSyncSummariesRelations = relations(petSyncSummaries, ({ one }) => ({
  owner: one(users, {
    fields: [petSyncSummaries.userId],
    references: [users.id],
  }),
}));
