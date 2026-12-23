import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { requireAdmittedFirebaseSession } from '../lib/firebaseSession.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    req.user = await requireAdmittedFirebaseSession(req.headers.authorization);
    next();
  } catch (error) {
    const code = error instanceof Error ? error.message : 'INVALID_SESSION';
    if (code === 'ADMISSION_REQUIRED') return res.status(403).json({ error: 'Forbidden: Pilot admission required' });
    if (code === 'UNVERIFIED_ACCOUNT') {
      return res.status(403).json({ error: 'Forbidden: Verified email or phone required' });
    }
    return res.status(401).json({ error: 'Unauthorized: Invalid token' });
  }
};
