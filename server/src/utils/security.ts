import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import type { PublicUser, User, UserRole } from '../types/index.js';
import { db, saveDb } from '../data/store.js';

export interface AuthTokenPayload {
  sub: string;
  role: UserRole;
  hostelId: string;
  rollNumber: string;
}

export function hashPassword(password: string): string {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcrypt.compareSync(password, hash);
}

export function signAuthToken(user: User, remember = true): string {
  const payload: AuthTokenPayload = {
    sub: user.id,
    role: user.role,
    hostelId: user.hostelId,
    rollNumber: user.rollNumber,
  };
  return jwt.sign(payload, env.jwtSecret, { expiresIn: remember ? '7d' : '12h' });
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, env.jwtSecret) as AuthTokenPayload;
}

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _removed, faceDescriptor, ...rest } = user;
  const room = user.roomId ? db.rooms.find((r) => r.id === user.roomId) : undefined;
  const hostel = db.hostels.find((h) => h.id === user.hostelId);
  return {
    ...rest,
    roomNumber: room?.roomNumber ?? null,
    hostelName: hostel?.name ?? 'NIVASA Residence',
    blockLabel: hostel?.blockLabel ?? 'Block A',
    faceEnrolled: Array.isArray(faceDescriptor) && faceDescriptor.length === 128,
  };
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return Infinity;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export interface QrPayload {
  passCode: string;
  studentId: string;
  hostelId: string;
  outpassId: string | null;
  exp: number;
}

export function signQrToken(payload: QrPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', env.qrSecret).update(encoded).digest('base64url');
  return `NVQR.${encoded}.${sig}`;
}

export function verifyQrToken(token: string): { valid: boolean; payload?: QrPayload; reason?: string } {
  const trimmed = token.trim();
  const parts = trimmed.split('.');
  if (parts.length !== 3 || parts[0] !== 'NVQR') {
    return { valid: false, reason: 'Invalid QR format or unrecognized pass.' };
  }
  const [, encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', env.qrSecret).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Signature mismatch — possible tampered QR pass.' };
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as QrPayload;
    if (Date.now() > payload.exp) {
      return { valid: false, payload, reason: 'QR pass has expired.' };
    }
    return { valid: true, payload };
  } catch {
    return { valid: false, reason: 'Corrupted QR payload.' };
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

export function generateReceiptNumber(): string {
  const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = crypto.randomInt(1000, 9999);
  return `NV-${stamp}-${rand}`;
}

export function generatePassCode(): string {
  return `PASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function recordAudit(params: {
  hostelId: string;
  actor: PublicUser | User | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details: string;
}): void {
  db.auditLogs.unshift({
    id: generateId('aud'),
    hostelId: params.hostelId,
    actorId: params.actor?.id ?? null,
    actorName: params.actor?.fullName ?? 'System',
    actorRole: params.actor?.role ?? 'SYSTEM',
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId ?? null,
    details: params.details,
    createdAt: new Date().toISOString(),
  });
  saveDb();
}

export function notifyUser(params: {
  hostelId: string;
  userId: string;
  title: string;
  message: string;
  kind?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  linkPath?: string;
}): void {
  db.notifications.unshift({
    id: generateId('ntf'),
    hostelId: params.hostelId,
    userId: params.userId,
    title: params.title,
    message: params.message,
    kind: params.kind ?? 'INFO',
    linkPath: params.linkPath ?? '/app',
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  saveDb();
}

export function notifyRole(params: {
  hostelId: string;
  role: UserRole;
  title: string;
  message: string;
  kind?: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  linkPath?: string;
}): void {
  const recipients = db.users.filter((u) => u.hostelId === params.hostelId && u.role === params.role && u.isActive);
  for (const r of recipients) {
    db.notifications.unshift({
      id: generateId('ntf'),
      hostelId: params.hostelId,
      userId: r.id,
      title: params.title,
      message: params.message,
      kind: params.kind ?? 'INFO',
      linkPath: params.linkPath ?? '/app',
      isRead: false,
      createdAt: new Date().toISOString(),
    });
  }
  saveDb();
}
