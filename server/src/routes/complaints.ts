import { Router } from 'express';
import { z } from 'zod';
import { db, saveDb } from '../data/store.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { generateId, notifyRole, notifyUser, recordAudit } from '../utils/security.js';

export const complaintsRouter = Router();

complaintsRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  let list = db.complaints.filter((c) => c.hostelId === user.hostelId);
  if (user.role === 'STUDENT') {
    list = list.filter((c) => c.studentId === user.id);
  } else if (user.role === 'MAINTENANCE_STAFF') {
    list = list.filter((c) => c.assignedTo === user.id || c.status === 'OPEN');
  }
  const maintenanceStaff = db.users
    .filter((u) => u.hostelId === user.hostelId && u.role === 'MAINTENANCE_STAFF' && u.isActive)
    .map((u) => ({ id: u.id, fullName: u.fullName, department: u.department }));

  res.json({
    complaints: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    maintenanceStaff,
  });
});

const createComplaintSchema = z.object({
  category: z.enum(['ELECTRICAL', 'PLUMBING', 'FURNITURE', 'WIFI', 'CLEANING', 'MESS', 'SECURITY', 'OTHER']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']),
  title: z.string().trim().min(4).max(120),
  description: z.string().trim().min(8).max(800),
});

complaintsRouter.post('/', requireAuth, requireRoles('STUDENT'), (req, res) => {
  const parsed = createComplaintSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid complaint details' });
    return;
  }
  const user = req.user!;
  const now = new Date().toISOString();
  const complaint = {
    id: generateId('cmp'),
    hostelId: user.hostelId,
    studentId: user.id,
    studentName: user.fullName,
    rollNumber: user.rollNumber,
    roomNumber: user.roomNumber ?? 'Unassigned',
    ...parsed.data,
    status: 'OPEN' as const,
    assignedTo: null,
    assignedToName: null,
    resolutionNote: null,
    createdAt: now,
    updatedAt: now,
  };
  db.complaints.unshift(complaint);
  saveDb();

  notifyRole({
    hostelId: user.hostelId,
    role: 'WARDEN',
    title: `${complaint.priority === 'URGENT' ? 'Urgent ' : ''}Complaint: ${complaint.title}`,
    message: `${user.fullName} (Room ${complaint.roomNumber}) raised a ${complaint.category} issue.`,
    kind: complaint.priority === 'URGENT' ? 'ALERT' : 'WARNING',
    linkPath: '/app/complaints',
  });

  res.status(201).json({ complaint });
});

const updateComplaintSchema = z.object({
  status: z.enum(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  assignedTo: z.string().nullable().optional(),
  resolutionNote: z.string().trim().max(500).nullable().optional(),
});

complaintsRouter.patch(
  '/:id',
  requireAuth,
  requireRoles('WARDEN', 'MAINTENANCE_STAFF', 'SUPER_ADMIN'),
  (req, res) => {
    const parsed = updateComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload' });
      return;
    }

    const complaint = db.complaints.find((c) => c.id === req.params.id && c.hostelId === req.user!.hostelId);
    if (!complaint) {
      res.status(404).json({ error: 'Complaint not found.' });
      return;
    }

    if (parsed.data.assignedTo !== undefined) {
      if (parsed.data.assignedTo) {
        const staff = db.users.find((u) => u.id === parsed.data.assignedTo && u.role === 'MAINTENANCE_STAFF');
        if (!staff) {
          res.status(400).json({ error: 'Selected maintenance staff member not found.' });
          return;
        }
        complaint.assignedTo = staff.id;
        complaint.assignedToName = staff.fullName;
        if (complaint.status === 'OPEN') complaint.status = 'ASSIGNED';
        notifyUser({
          hostelId: complaint.hostelId,
          userId: staff.id,
          title: 'New Maintenance Task Assigned',
          message: `Room ${complaint.roomNumber}: ${complaint.title}`,
          kind: 'INFO',
          linkPath: '/app/complaints',
        });
      } else {
        complaint.assignedTo = null;
        complaint.assignedToName = null;
      }
    }

    if (parsed.data.status) {
      complaint.status = parsed.data.status;
    }
    if (parsed.data.resolutionNote !== undefined) {
      complaint.resolutionNote = parsed.data.resolutionNote;
    }
    complaint.updatedAt = new Date().toISOString();
    saveDb();

    notifyUser({
      hostelId: complaint.hostelId,
      userId: complaint.studentId,
      title: `Complaint ${complaint.status.replace('_', ' ')}`,
      message: `${complaint.title}${complaint.resolutionNote ? ` — ${complaint.resolutionNote}` : ''}`,
      kind: complaint.status === 'RESOLVED' ? 'SUCCESS' : 'INFO',
      linkPath: '/app/complaints',
    });

    recordAudit({
      hostelId: req.user!.hostelId,
      actor: req.user!,
      action: 'COMPLAINT_UPDATED',
      entityType: 'COMPLAINT',
      entityId: complaint.id,
      details: `Status set to ${complaint.status}${complaint.assignedToName ? `, assigned to ${complaint.assignedToName}` : ''}.`,
    });

    res.json({ complaint });
  }
);
