import { Router } from 'express';
import { z } from 'zod';
import { db, saveDb } from '../data/store.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { generateId, notifyRole, recordAudit } from '../utils/security.js';

export const communityRouter = Router();

// ---------- NOTICES ----------
communityRouter.get('/notices', requireAuth, (req, res) => {
  const notices = db.notices
    .filter((n) => n.hostelId === req.user!.hostelId)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
  res.json({ notices });
});

const noticeSchema = z.object({
  title: z.string().trim().min(4).max(140),
  content: z.string().trim().min(8).max(1200),
  category: z.enum(['GENERAL', 'ACADEMIC', 'EVENTS', 'MAINTENANCE', 'URGENT', 'MESS']),
  pinned: z.boolean().optional().default(false),
});

communityRouter.post('/notices', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN', 'MESS_MANAGER'), (req, res) => {
  const parsed = noticeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid notice details' });
    return;
  }
  const notice = {
    id: generateId('ntc'),
    hostelId: req.user!.hostelId,
    ...parsed.data,
    createdBy: req.user!.id,
    authorName: req.user!.fullName,
    createdAt: new Date().toISOString(),
  };
  db.notices.unshift(notice);
  saveDb();

  notifyRole({
    hostelId: req.user!.hostelId,
    role: 'STUDENT',
    title: `${notice.pinned ? 'Pinned ' : ''}Notice: ${notice.title}`,
    message: notice.content.slice(0, 120),
    kind: notice.category === 'URGENT' ? 'ALERT' : 'INFO',
    linkPath: '/app/notices',
  });

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'NOTICE_PUBLISHED',
    entityType: 'NOTICE',
    entityId: notice.id,
    details: `Published notice "${notice.title}".`,
  });

  res.status(201).json({ notice });
});

communityRouter.delete('/notices/:id', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN'), (req, res) => {
  const idx = db.notices.findIndex((n) => n.id === req.params.id && n.hostelId === req.user!.hostelId);
  if (idx === -1) {
    res.status(404).json({ error: 'Notice not found.' });
    return;
  }
  db.notices.splice(idx, 1);
  saveDb();
  res.json({ message: 'Notice deleted.' });
});

// ---------- LOST & FOUND ----------
communityRouter.get('/lost-found', requireAuth, (req, res) => {
  const items = db.lostFoundItems
    .filter((i) => i.hostelId === req.user!.hostelId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({ items });
});

const lostFoundSchema = z.object({
  itemType: z.enum(['LOST', 'FOUND']),
  title: z.string().trim().min(3).max(100),
  category: z.string().trim().min(2).max(40),
  location: z.string().trim().min(2).max(100),
  description: z.string().trim().min(5).max(500),
  contactInfo: z.string().trim().min(3).max(100),
});

communityRouter.post('/lost-found', requireAuth, (req, res) => {
  const parsed = lostFoundSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid item details' });
    return;
  }
  const item = {
    id: generateId('lf'),
    hostelId: req.user!.hostelId,
    reportedBy: req.user!.id,
    reporterName: req.user!.fullName,
    ...parsed.data,
    status: 'OPEN' as const,
    createdAt: new Date().toISOString(),
  };
  db.lostFoundItems.unshift(item);
  saveDb();
  res.status(201).json({ item });
});

communityRouter.patch('/lost-found/:id', requireAuth, (req, res) => {
  const item = db.lostFoundItems.find((i) => i.id === req.params.id && i.hostelId === req.user!.hostelId);
  if (!item) {
    res.status(404).json({ error: 'Item not found.' });
    return;
  }
  const canEdit =
    item.reportedBy === req.user!.id || ['WARDEN', 'SUPER_ADMIN', 'SECURITY_GUARD'].includes(req.user!.role);
  if (!canEdit) {
    res.status(403).json({ error: 'Only the reporter or hostel staff can update this listing.' });
    return;
  }
  const nextStatus = z.enum(['OPEN', 'CLAIMED', 'CLOSED']).safeParse(req.body.status);
  if (!nextStatus.success) {
    res.status(400).json({ error: 'Invalid status.' });
    return;
  }
  item.status = nextStatus.data;
  saveDb();
  res.json({ item });
});

// ---------- NOTIFICATIONS ----------
communityRouter.get('/notifications', requireAuth, (req, res) => {
  const notifications = db.notifications
    .filter((n) => n.userId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  res.json({
    notifications,
    unreadCount: notifications.filter((n) => !n.isRead).length,
  });
});

communityRouter.post('/notifications/:id/read', requireAuth, (req, res) => {
  const item = db.notifications.find((n) => n.id === req.params.id && n.userId === req.user!.id);
  if (item) {
    item.isRead = true;
    saveDb();
  }
  res.json({ ok: true });
});

communityRouter.post('/notifications/read-all', requireAuth, (req, res) => {
  for (const n of db.notifications) {
    if (n.userId === req.user!.id) n.isRead = true;
  }
  saveDb();
  res.json({ ok: true });
});
