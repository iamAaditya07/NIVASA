import { Router } from 'express';
import { z } from 'zod';
import { db, saveDb } from '../data/store.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { generateId, hashPassword, recordAudit, toPublicUser } from '../utils/security.js';

export const adminRouter = Router();

adminRouter.get('/hostels', requireAuth, (_req, res) => {
  res.json({ hostels: db.hostels });
});

adminRouter.get(
  '/rooms',
  requireAuth,
  requireRoles('WARDEN', 'SUPER_ADMIN', 'MAINTENANCE_STAFF'),
  (req, res) => {
    const rooms = db.rooms
      .filter((r) => r.hostelId === req.user!.hostelId)
      .map((room) => {
        const occupants = db.users
          .filter((u) => u.roomId === room.id && u.role === 'STUDENT')
          .map((u) => ({
            id: u.id,
            fullName: u.fullName,
            rollNumber: u.rollNumber,
            department: u.department,
          }));
        return { ...room, occupants, occupancyCount: occupants.length };
      })
      .sort((a, b) => a.roomNumber.localeCompare(b.roomNumber));

    res.json({ rooms });
  }
);

const createRoomSchema = z.object({
  roomNumber: z.string().trim().min(2).max(16),
  floor: z.number().int().min(0).max(20),
  roomType: z.enum(['SINGLE', 'DOUBLE', 'TRIPLE']),
  capacity: z.number().int().min(1).max(6),
  amenities: z.array(z.string()).optional().default(['Wi-Fi', 'Study Desk', 'Wardrobe']),
});

adminRouter.post('/rooms', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
  const parsed = createRoomSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid room payload' });
    return;
  }
  const exists = db.rooms.some(
    (r) => r.hostelId === req.user!.hostelId && r.roomNumber.toUpperCase() === parsed.data.roomNumber.toUpperCase()
  );
  if (exists) {
    res.status(409).json({ error: 'A room with this number already exists.' });
    return;
  }
  const room = {
    id: generateId('rm'),
    hostelId: req.user!.hostelId,
    ...parsed.data,
    roomNumber: parsed.data.roomNumber.toUpperCase(),
    status: 'AVAILABLE' as const,
  };
  db.rooms.push(room);
  saveDb();

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'ROOM_CREATED',
    entityType: 'ROOM',
    entityId: room.id,
    details: `Created room ${room.roomNumber} (${room.roomType}).`,
  });

  res.status(201).json({ room });
});

adminRouter.patch('/rooms/:id/allocate', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN'), (req, res) => {
  const parsed = z.object({ studentId: z.string().min(1) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Select a student to allocate.' });
    return;
  }
  const room = db.rooms.find((r) => r.id === req.params.id && r.hostelId === req.user!.hostelId);
  const student = db.users.find((u) => u.id === parsed.data.studentId && u.role === 'STUDENT');
  if (!room || !student) {
    res.status(404).json({ error: 'Room or student not found.' });
    return;
  }
  const currentOccupants = db.users.filter((u) => u.roomId === room.id && u.id !== student.id);
  if (currentOccupants.length >= room.capacity) {
    res.status(400).json({ error: 'Room is already at full capacity.' });
    return;
  }
  const prevRoomId = student.roomId;
  student.roomId = room.id;
  room.status = currentOccupants.length + 1 >= room.capacity ? 'FULL' : 'AVAILABLE';
  if (prevRoomId) {
    const prevRoom = db.rooms.find((r) => r.id === prevRoomId);
    if (prevRoom && prevRoom.status === 'FULL') {
      const prevCount = db.users.filter((u) => u.roomId === prevRoom.id).length;
      if (prevCount < prevRoom.capacity) prevRoom.status = 'AVAILABLE';
    }
  }
  saveDb();

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'ROOM_ALLOCATED',
    entityType: 'ROOM',
    entityId: room.id,
    details: `Allocated ${student.fullName} (${student.rollNumber}) to ${room.roomNumber}.`,
  });

  res.json({ message: `${student.fullName} assigned to ${room.roomNumber}.` });
});

adminRouter.get('/students', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN', 'MESS_MANAGER'), (req, res) => {
  const students = db.users
    .filter((u) => u.hostelId === req.user!.hostelId && u.role === 'STUDENT')
    .map(toPublicUser)
    .sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
  res.json({ students });
});

adminRouter.get('/users', requireAuth, requireRoles('SUPER_ADMIN', 'WARDEN'), (req, res) => {
  const users = db.users
    .filter((u) => u.hostelId === req.user!.hostelId)
    .map(toPublicUser)
    .sort((a, b) => a.role.localeCompare(b.role) || a.fullName.localeCompare(b.fullName));
  res.json({ users });
});

const createUserSchema = z.object({
  rollNumber: z.string().trim().min(3).max(24),
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email(),
  phone: z.string().trim().min(6).max(20),
  role: z.enum(['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SECURITY_GUARD', 'MAINTENANCE_STAFF', 'SUPER_ADMIN']),
  department: z.string().trim().optional(),
  password: z.string().min(6).optional().default('password123'),
});

adminRouter.post('/users', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
  const parsed = createUserSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid user payload' });
    return;
  }
  const normalizedRoll = parsed.data.rollNumber.toUpperCase();
  if (db.users.some((u) => u.rollNumber.toUpperCase() === normalizedRoll)) {
    res.status(409).json({ error: 'Roll number or employee ID already exists.' });
    return;
  }
  const initials = parsed.data.fullName
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  const user = {
    id: generateId('usr'),
    hostelId: req.user!.hostelId,
    rollNumber: normalizedRoll,
    fullName: parsed.data.fullName,
    email: parsed.data.email,
    phone: parsed.data.phone,
    passwordHash: hashPassword(parsed.data.password),
    role: parsed.data.role,
    roomId: null,
    department: parsed.data.department ?? 'General',
    avatarInitials: initials || 'NV',
    isActive: true,
    createdAt: new Date().toISOString(),
  };
  db.users.push(user);
  saveDb();

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'USER_CREATED',
    entityType: 'USER',
    entityId: user.id,
    details: `Created ${user.role} account for ${user.fullName} (${user.rollNumber}).`,
  });

  res.status(201).json({ user: toPublicUser(user) });
});

adminRouter.patch('/users/:id', requireAuth, requireRoles('SUPER_ADMIN'), (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id && u.hostelId === req.user!.hostelId);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  const parsed = z
    .object({
      role: z.enum(['STUDENT', 'WARDEN', 'MESS_MANAGER', 'SECURITY_GUARD', 'MAINTENANCE_STAFF', 'SUPER_ADMIN']).optional(),
      isActive: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload.' });
    return;
  }
  if (parsed.data.role) user.role = parsed.data.role;
  if (parsed.data.isActive !== undefined) user.isActive = parsed.data.isActive;
  saveDb();

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'USER_UPDATED',
    entityType: 'USER',
    entityId: user.id,
    details: `Updated ${user.fullName} (${user.rollNumber}): role=${user.role}, active=${user.isActive}.`,
  });

  res.json({ user: toPublicUser(user) });
});

adminRouter.get('/audit-logs', requireAuth, requireRoles('SUPER_ADMIN', 'WARDEN'), (req, res) => {
  const logs = db.auditLogs
    .filter((l) => l.hostelId === req.user!.hostelId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 100);
  res.json({ logs });
});
