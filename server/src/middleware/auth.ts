import type { NextFunction, Request, Response } from 'express';
import { db } from '../data/store.js';
import type { PublicUser, UserRole } from '../types/index.js';
import { toPublicUser, verifyAuthToken } from '../utils/security.js';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please log in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const payload = verifyAuthToken(token);
    const user = db.users.find((u) => u.id === payload.sub && u.isActive);
    if (!user) {
      res.status(401).json({ error: 'Account not found or deactivated.' });
      return;
    }
    req.user = toPublicUser(user);
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please log in again.' });
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.user.role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };
}
