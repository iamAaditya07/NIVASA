import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { db, saveDb } from '../data/store.js';
import { requireAuth } from '../middleware/auth.js';
import {
  generateId,
  hashPassword,
  recordAudit,
  signAuthToken,
  toPublicUser,
  verifyPassword,
} from '../utils/security.js';

export const authRouter = Router();

const loginSchema = z.object({
  rollNumber: z.string().trim().min(2, 'Enter your college roll number or employee ID'),
  password: z.string().min(4, 'Enter your password'),
  remember: z.boolean().optional().default(true),
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login payload' });
    return;
  }

  const normalized = parsed.data.rollNumber.toUpperCase();
  const user = db.users.find((u) => u.rollNumber.toUpperCase() === normalized);
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid roll number or password.' });
    return;
  }
  if (!user.isActive) {
    res.status(403).json({ error: 'Your account has been deactivated. Contact the hostel admin.' });
    return;
  }

  const token = signAuthToken(user, parsed.data.remember);
  const publicUser = toPublicUser(user);
  recordAudit({
    hostelId: user.hostelId,
    actor: publicUser,
    action: 'LOGIN',
    entityType: 'USER',
    entityId: user.id,
    details: `${user.fullName} (${user.rollNumber}) signed in.`,
  });

  res.json({ token, user: publicUser });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post('/logout', requireAuth, (req, res) => {
  if (req.user) {
    recordAudit({
      hostelId: req.user.hostelId,
      actor: req.user,
      action: 'LOGOUT',
      entityType: 'USER',
      entityId: req.user.id,
      details: `${req.user.fullName} signed out.`,
    });
  }
  res.json({ message: 'Logged out successfully.' });
});

const forgotSchema = z.object({
  rollNumber: z.string().trim().min(2),
});

authRouter.post('/forgot-password', (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid roll number.' });
    return;
  }
  const normalized = parsed.data.rollNumber.toUpperCase();
  const user = db.users.find((u) => u.rollNumber.toUpperCase() === normalized);

  // Never leak whether an account exists in production; return dev reset token only in non-production
  let devResetCode: string | undefined;
  if (user) {
    const token = crypto.randomInt(100000, 999999).toString();
    db.passwordResets.push({
      id: generateId('rst'),
      rollNumber: user.rollNumber,
      token,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      used: false,
      createdAt: new Date().toISOString(),
    });
    saveDb();
    if (process.env.NODE_ENV !== 'production') {
      devResetCode = token;
    }
  }

  res.json({
    message: 'If an account matches that roll number, a 6-digit reset code has been sent to the registered email.',
    devResetCode,
  });
});

const resetSchema = z.object({
  rollNumber: z.string().trim().min(2),
  code: z.string().trim().length(6, 'Enter the 6-digit reset code'),
  newPassword: z.string().min(6, 'Password must be at least 6 characters'),
});

authRouter.post('/reset-password', (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid input' });
    return;
  }
  const normalized = parsed.data.rollNumber.toUpperCase();
  const record = db.passwordResets
    .slice()
    .reverse()
    .find(
      (r) =>
        r.rollNumber.toUpperCase() === normalized &&
        r.token === parsed.data.code &&
        !r.used &&
        new Date(r.expiresAt).getTime() > Date.now()
    );

  if (!record) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const user = db.users.find((u) => u.rollNumber.toUpperCase() === normalized);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  user.passwordHash = hashPassword(parsed.data.newPassword);
  record.used = true;
  saveDb();

  recordAudit({
    hostelId: user.hostelId,
    actor: toPublicUser(user),
    action: 'PASSWORD_RESET',
    entityType: 'USER',
    entityId: user.id,
    details: 'Password updated via reset flow.',
  });

  res.json({ message: 'Password updated! You can now sign in with your new password.' });
});
