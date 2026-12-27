import { Router } from 'express';
import { z } from 'zod';
import { db, saveDb } from '../data/store.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { generateId, notifyRole, recordAudit } from '../utils/security.js';
import type { DayOfWeek } from '../types/index.js';

export const messRouter = Router();

const DAYS: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

messRouter.get('/menus', requireAuth, (req, res) => {
  const menus = db.messMenus
    .filter((m) => m.hostelId === req.user!.hostelId)
    .sort((a, b) => DAYS.indexOf(a.dayOfWeek) - DAYS.indexOf(b.dayOfWeek));
  res.json({ menus });
});

const menuSchema = z.object({
  dayOfWeek: z.enum(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']),
  breakfast: z.string().trim().min(3),
  lunch: z.string().trim().min(3),
  snacks: z.string().trim().min(3),
  dinner: z.string().trim().min(3),
});

messRouter.put('/menus/:dayOfWeek', requireAuth, requireRoles('MESS_MANAGER', 'SUPER_ADMIN'), (req, res) => {
  const parsed = menuSchema.safeParse({ ...req.body, dayOfWeek: req.params.dayOfWeek });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid menu details' });
    return;
  }
  const hostelId = req.user!.hostelId;
  let item = db.messMenus.find((m) => m.hostelId === hostelId && m.dayOfWeek === parsed.data.dayOfWeek);
  const now = new Date().toISOString();
  if (item) {
    item.breakfast = parsed.data.breakfast;
    item.lunch = parsed.data.lunch;
    item.snacks = parsed.data.snacks;
    item.dinner = parsed.data.dinner;
    item.updatedBy = req.user!.id;
    item.updatedAt = now;
  } else {
    item = {
      id: generateId('mn'),
      hostelId,
      ...parsed.data,
      updatedBy: req.user!.id,
      updatedAt: now,
    };
    db.messMenus.push(item);
  }
  saveDb();
  recordAudit({
    hostelId,
    actor: req.user!,
    action: 'MENU_UPDATED',
    entityType: 'MESS_MENU',
    entityId: item.id,
    details: `Updated ${item.dayOfWeek} mess schedule.`,
  });
  res.json({ menu: item });
});

messRouter.delete('/menus/:id', requireAuth, requireRoles('MESS_MANAGER', 'SUPER_ADMIN'), (req, res) => {
  const idx = db.messMenus.findIndex((m) => m.id === req.params.id && m.hostelId === req.user!.hostelId);
  if (idx === -1) {
    res.status(404).json({ error: 'Menu entry not found.' });
    return;
  }
  const [removed] = db.messMenus.splice(idx, 1);
  saveDb();
  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'MENU_DELETED',
    entityType: 'MESS_MENU',
    entityId: removed.id,
    details: `Deleted ${removed.dayOfWeek} menu entry.`,
  });
  res.json({ message: 'Menu entry removed.' });
});

messRouter.get('/announcements', requireAuth, (req, res) => {
  const announcements = db.messAnnouncements
    .filter((a) => a.hostelId === req.user!.hostelId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ announcements });
});

const announcementSchema = z.object({
  title: z.string().trim().min(3),
  message: z.string().trim().min(5),
});

messRouter.post('/announcements', requireAuth, requireRoles('MESS_MANAGER', 'WARDEN', 'SUPER_ADMIN'), (req, res) => {
  const parsed = announcementSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid announcement' });
    return;
  }
  const created = {
    id: generateId('ma'),
    hostelId: req.user!.hostelId,
    title: parsed.data.title,
    message: parsed.data.message,
    createdBy: req.user!.id,
    createdAt: new Date().toISOString(),
  };
  db.messAnnouncements.unshift(created);
  saveDb();
  notifyRole({
    hostelId: req.user!.hostelId,
    role: 'STUDENT',
    title: `Mess Update: ${created.title}`,
    message: created.message,
    kind: 'INFO',
    linkPath: '/app/mess',
  });
  res.status(201).json({ announcement: created });
});

messRouter.delete('/announcements/:id', requireAuth, requireRoles('MESS_MANAGER', 'SUPER_ADMIN'), (req, res) => {
  const idx = db.messAnnouncements.findIndex((a) => a.id === req.params.id && a.hostelId === req.user!.hostelId);
  if (idx === -1) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }
  db.messAnnouncements.splice(idx, 1);
  saveDb();
  res.json({ message: 'Announcement deleted.' });
});

messRouter.get('/feedback', requireAuth, (req, res) => {
  const all = db.messFeedback.filter((f) => f.hostelId === req.user!.hostelId);
  const feedback = req.user!.role === 'STUDENT' ? all.filter((f) => f.studentId === req.user!.id) : all;
  const averageRating = all.length
    ? Number((all.reduce((s, f) => s + f.rating, 0) / all.length).toFixed(1))
    : 0;
  res.json({
    feedback: feedback.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    averageRating,
    totalCount: all.length,
  });
});

const feedbackSchema = z.object({
  mealType: z.enum(['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER']),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(400),
});

messRouter.post('/feedback', requireAuth, requireRoles('STUDENT'), (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid feedback' });
    return;
  }
  const entry = {
    id: generateId('mf'),
    hostelId: req.user!.hostelId,
    studentId: req.user!.id,
    studentName: req.user!.fullName,
    rollNumber: req.user!.rollNumber,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  db.messFeedback.unshift(entry);
  saveDb();
  notifyRole({
    hostelId: req.user!.hostelId,
    role: 'MESS_MANAGER',
    title: 'New Mess Feedback',
    message: `${req.user!.fullName} rated ${entry.mealType} ${entry.rating}/5.`,
    kind: entry.rating <= 2 ? 'WARNING' : 'INFO',
    linkPath: '/app/mess',
  });
  res.status(201).json({ feedback: entry });
});
