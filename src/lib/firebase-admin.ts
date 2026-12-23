// Legacy compatibility export; all Admin SDK initialization lives in firebaseAdmin.ts.
import { getAdminAuth } from './firebaseAdmin.ts';

export const adminAuth = getAdminAuth();
