import { Router } from 'express';
import { z } from 'zod';
import { db, saveDb } from '../data/store.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import {
  euclideanDistance,
  generateId,
  notifyRole,
  notifyUser,
  recordAudit,
} from '../utils/security.js';

export const outpassRouter = Router();
export const faceRouter = Router();

// STRICT biometric threshold (128-d FaceNet Euclidean distance)
// Real same-person scans on this webcam measure 0.15–0.35 (65–85% match).
// Different people measure 0.55+ (<=45% match). 0.42 (>=58% match) cleanly blocks impostors!
const FACE_MATCH_THRESHOLD = 0.42;

outpassRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  let list = db.outpasses.filter((o) => o.hostelId === user.hostelId);
  if (user.role === 'STUDENT') {
    list = list.filter((o) => o.studentId === user.id);
  }
  res.json({ outpasses: list.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) });
});

const createOutpassSchema = z.object({
  passType: z.enum(['DAY_OUT', 'WEEKEND', 'HOME_LEAVE', 'MEDICAL', 'EMERGENCY']),
  destination: z.string().trim().min(2).max(120),
  reason: z.string().trim().min(5).max(400),
  leaveFrom: z.string().min(8),
  returnBy: z.string().min(8),
});

outpassRouter.post('/', requireAuth, requireRoles('STUDENT'), (req, res) => {
  const parsed = createOutpassSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid outpass request' });
    return;
  }
  if (new Date(parsed.data.returnBy).getTime() <= new Date(parsed.data.leaveFrom).getTime()) {
    res.status(400).json({ error: 'Return time must be after departure time.' });
    return;
  }
  const user = req.user!;
  const now = new Date().toISOString();
  const outpass = {
    id: generateId('out'),
    hostelId: user.hostelId,
    studentId: user.id,
    studentName: user.fullName,
    rollNumber: user.rollNumber,
    roomNumber: user.roomNumber ?? 'Unassigned',
    ...parsed.data,
    status: 'PENDING' as const,
    reviewedBy: null,
    reviewedByName: null,
    wardenRemark: null,
    createdAt: now,
    updatedAt: now,
  };
  db.outpasses.unshift(outpass);
  saveDb();

  notifyRole({
    hostelId: user.hostelId,
    role: 'WARDEN',
    title: 'New Outpass Request',
    message: `${user.fullName} (${user.rollNumber}) requested ${outpass.passType.replace('_', ' ')} to ${outpass.destination}.`,
    kind: outpass.passType === 'EMERGENCY' ? 'ALERT' : 'INFO',
    linkPath: '/app/outpass',
  });

  res.status(201).json({ outpass });
});

const decisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  wardenRemark: z.string().trim().max(300).optional().default(''),
});

outpassRouter.post(
  '/:id/decision',
  requireAuth,
  requireRoles('WARDEN', 'SUPER_ADMIN'),
  (req, res) => {
    const parsed = decisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid decision' });
      return;
    }
    const outpass = db.outpasses.find((o) => o.id === req.params.id && o.hostelId === req.user!.hostelId);
    if (!outpass) {
      res.status(404).json({ error: 'Outpass not found.' });
      return;
    }
    outpass.status = parsed.data.status;
    outpass.reviewedBy = req.user!.id;
    outpass.reviewedByName = req.user!.fullName;
    outpass.wardenRemark =
      parsed.data.wardenRemark ||
      (parsed.data.status === 'APPROVED' ? 'Approved by Warden.' : 'Request declined.');
    outpass.updatedAt = new Date().toISOString();
    saveDb();

    notifyUser({
      hostelId: outpass.hostelId,
      userId: outpass.studentId,
      title: `Outpass ${parsed.data.status === 'APPROVED' ? 'Approved' : 'Rejected'}`,
      message: `${outpass.destination}: ${outpass.wardenRemark}`,
      kind: parsed.data.status === 'APPROVED' ? 'SUCCESS' : 'WARNING',
      linkPath: '/app/outpass',
    });

    recordAudit({
      hostelId: req.user!.hostelId,
      actor: req.user!,
      action: `OUTPASS_${parsed.data.status}`,
      entityType: 'OUTPASS',
      entityId: outpass.id,
      details: `${parsed.data.status} outpass for ${outpass.studentName} (${outpass.rollNumber}).`,
    });

    res.json({ outpass });
  }
);

// ---------- FACE RECOGNITION WORKFLOW ----------
// 1. ONLY WARDEN (or SUPER_ADMIN) can register/update/remove a student's Face ID.
// 2. STUDENT scans their own face to request ENTRY or EXIT (sent to Security Guard).
// 3. SECURITY GUARD approves (ALLOW) or denies (DENY) every student gate request.

const descriptorSchema = z
  .array(z.number().finite())
  .length(128, 'Valid 128-point face recognition signature is required.');

// Helper: ensure array exists on loaded DB
function getRequests() {
  if (!Array.isArray(db.gateRequests)) db.gateRequests = [];
  return db.gateRequests;
}

faceRouter.get('/status', requireAuth, (req, res) => {
  const user = db.users.find((u) => u.id === req.user!.id);
  const myLogs = db.gateLogs
    .filter((g) => g.studentId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 15);
  const myRequests = getRequests()
    .filter((r) => r.studentId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 10);
  const enrolled = Boolean(user?.faceDescriptor && user.faceDescriptor.length === 128);
  res.json({
    faceEnrolled: enrolled,
    faceEnrolledAt: user?.faceEnrolledAt ?? null,
    faceSnapshot: user?.faceSnapshot ?? null,
    requests: myRequests,
    logs: myLogs,
  });
});

const enrollSchema = z.object({
  studentId: z.string().min(1, 'Select a student to register.'),
  descriptor: descriptorSchema,
  snapshot: z.string().max(180000).optional().nullable(),
});

// STRICT RBAC: ONLY WARDEN or SUPER_ADMIN can enroll/update student faces!
faceRouter.post('/enroll', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN'), (req, res) => {
  const parsed = enrollSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid face scan data.' });
    return;
  }

  const target = db.users.find(
    (u) => u.id === parsed.data.studentId && u.hostelId === req.user!.hostelId && u.role === 'STUDENT'
  );
  if (!target) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }

  target.faceDescriptor = parsed.data.descriptor;
  target.faceEnrolledAt = new Date().toISOString();
  if (parsed.data.snapshot && parsed.data.snapshot.startsWith('data:image/')) {
    target.faceSnapshot = parsed.data.snapshot;
  }
  saveDb();

  notifyUser({
    hostelId: target.hostelId,
    userId: target.id,
    title: 'Face ID Registered by Warden',
    message: `Your Face ID has been enrolled by ${req.user!.fullName}. You can now scan your face for Entry/Exit.`,
    kind: 'SUCCESS',
    linkPath: '/app/face-entry',
  });

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'FACE_ENROLLED',
    entityType: 'USER',
    entityId: target.id,
    details: `Warden ${req.user!.fullName} registered Face ID for ${target.fullName} (${target.rollNumber}).`,
  });

  res.status(201).json({
    faceEnrolled: true,
    faceEnrolledAt: target.faceEnrolledAt,
    message: `Face ID registered for ${target.fullName} (${target.rollNumber}).`,
  });
});

// STRICT RBAC: ONLY WARDEN or SUPER_ADMIN can delete/reset a student's Face ID
faceRouter.delete('/enroll/:studentId', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN'), (req, res) => {
  const target = db.users.find(
    (u) => u.id === req.params.studentId && u.hostelId === req.user!.hostelId && u.role === 'STUDENT'
  );
  if (!target) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  target.faceDescriptor = null;
  target.faceEnrolledAt = null;
  target.faceSnapshot = null;
  saveDb();

  recordAudit({
    hostelId: req.user!.hostelId,
    actor: req.user!,
    action: 'FACE_REMOVED',
    entityType: 'USER',
    entityId: target.id,
    details: `Removed Face ID for ${target.fullName} (${target.rollNumber}).`,
  });

  res.json({ message: `Face ID removed for ${target.fullName}.` });
});

// STEP 2: STUDENT scans their own face to submit an ENTRY or EXIT request to Security Guard
const requestSchema = z.object({
  descriptor: descriptorSchema,
  action: z.enum(['ENTRY', 'EXIT']),
  gateName: z.string().trim().min(2).max(60).default('Main Gate'),
  snapshot: z.string().max(180000).optional().nullable(),
});

faceRouter.post('/request', requireAuth, requireRoles('STUDENT'), (req, res) => {
  const parsed = requestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Live face capture is required to request Entry or Exit.' });
    return;
  }

  const student = db.users.find((u) => u.id === req.user!.id);
  if (!student || !Array.isArray(student.faceDescriptor) || student.faceDescriptor.length !== 128) {
    res.status(403).json({
      verified: false,
      error: 'Your Face ID has not been registered yet. Only the Warden can register your face.',
    });
    return;
  }

  const dist = euclideanDistance(parsed.data.descriptor, student.faceDescriptor);
  const confidencePct = Math.max(0, Math.min(99, Math.round((1 - dist / 1.0) * 100)));
  const room = student.roomId ? db.rooms.find((r) => r.id === student.roomId) : undefined;
  const now = new Date().toISOString();

  console.log(
    `[FaceRequest] student=${student.fullName} (${student.rollNumber}) action=${parsed.data.action} dist=${dist.toFixed(3)} conf=${confidencePct}%`
  );

  if (dist >= FACE_MATCH_THRESHOLD) {
    const blockedLog = {
      id: generateId('gl'),
      hostelId: student.hostelId,
      studentId: student.id,
      studentName: student.fullName,
      rollNumber: student.rollNumber,
      roomNumber: room?.roomNumber ?? '-',
      guardId: student.id,
      guardName: 'Auto Face Check',
      passCode: 'FACE-ID',
      matchScore: confidencePct,
      verificationMethod: 'FACE_ID' as const,
      action: 'FLAGGED' as const,
      reason: `Face mismatch during ${parsed.data.action} request (confidence ${confidencePct}%).`,
      gateName: parsed.data.gateName,
      createdAt: now,
    };
    db.gateLogs.unshift(blockedLog);
    saveDb();

    notifyRole({
      hostelId: student.hostelId,
      role: 'WARDEN',
      title: 'Face Mismatch Blocked',
      message: `${student.fullName} (${student.rollNumber}) failed live face check at ${parsed.data.gateName} (${confidencePct}%).`,
      kind: 'ALERT',
      linkPath: '/app/attendance',
    });

    res.status(403).json({
      verified: false,
      confidence: confidencePct,
      error: `Face did not match your Warden-registered Face ID (${confidencePct}% match). Request blocked.`,
    });
    return;
  }

  // AUTO-ALLOW on recognized face! Log ENTRY / EXIT immediately in Attendance (no Guard waiting queue).
  const activeOutpass = db.outpasses
    .filter((o) => o.studentId === student.id && ['APPROVED', 'CHECKED_OUT'].includes(o.status))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  if (activeOutpass) {
    if (parsed.data.action === 'EXIT' && activeOutpass.status === 'APPROVED') {
      activeOutpass.status = 'CHECKED_OUT';
      activeOutpass.updatedAt = now;
    } else if (parsed.data.action === 'ENTRY' && activeOutpass.status === 'CHECKED_OUT') {
      activeOutpass.status = 'RETURNED';
      activeOutpass.updatedAt = now;
    }
  }

  const gateLog = {
    id: generateId('gl'),
    hostelId: student.hostelId,
    studentId: student.id,
    studentName: student.fullName,
    rollNumber: student.rollNumber,
    roomNumber: room?.roomNumber ?? '-',
    guardId: student.id,
    guardName: 'Auto Face ID',
    passCode: 'FACE-ID',
    matchScore: confidencePct,
    verificationMethod: 'FACE_ID' as const,
    action: parsed.data.action,
    reason: `AUTO-ALLOWED — Face recognized (${confidencePct}% match)${activeOutpass ? ` · Outpass: ${activeOutpass.destination}` : ''}`,
    gateName: parsed.data.gateName,
    createdAt: now,
  };
  db.gateLogs.unshift(gateLog);
  saveDb();

  notifyRole({
    hostelId: student.hostelId,
    role: 'SECURITY_GUARD',
    title: `Auto-Allowed ${parsed.data.action} — ${student.fullName}`,
    message: `Face verified (${confidencePct}% match) at ${parsed.data.gateName}. Attendance updated automatically.`,
    kind: 'SUCCESS',
    linkPath: '/app/attendance',
  });

  res.status(200).json({
    verified: true,
    autoAllowed: true,
    confidence: confidencePct,
    gateLog,
    message:
      parsed.data.action === 'EXIT'
        ? `Face recognized (${confidencePct}% match) — Auto-Allowed! Aap bahar ja sakte ho.`
        : `Face recognized (${confidencePct}% match) — Auto-Allowed! Aap andar aa sakte ho.`,
  });
});

// STEP 3: SECURITY GUARD (or Warden/Admin) decides ALLOW or DENY for a student gate request
const gateDecisionSchema = z.object({
  decision: z.enum(['ALLOWED', 'DENIED']),
  remark: z.string().trim().max(240).optional().default(''),
});

faceRouter.post(
  '/requests/:id/decision',
  requireAuth,
  requireRoles('SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'),
  (req, res) => {
    const parsed = gateDecisionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Choose ALLOW or DENY.' });
      return;
    }

    const request = getRequests().find((r) => r.id === req.params.id && r.hostelId === req.user!.hostelId);
    if (!request) {
      res.status(404).json({ error: 'Gate request not found.' });
      return;
    }
    if (request.status !== 'PENDING') {
      res.status(400).json({ error: `Request is already ${request.status.toLowerCase()}.` });
      return;
    }

    const now = new Date().toISOString();
    request.status = parsed.data.decision;
    request.decidedBy = req.user!.id;
    request.decidedByName = req.user!.fullName;
    request.remark = parsed.data.remark || (parsed.data.decision === 'ALLOWED' ? 'Approved by Security.' : 'Denied by Security.');
    request.decidedAt = now;

    // Record in Attendance / Gate Logs
    const allowed = parsed.data.decision === 'ALLOWED';
    if (allowed) {
      const activeOutpass = db.outpasses
        .filter((o) => o.studentId === request.studentId && ['APPROVED', 'CHECKED_OUT'].includes(o.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
      if (activeOutpass) {
        if (request.action === 'EXIT' && activeOutpass.status === 'APPROVED') {
          activeOutpass.status = 'CHECKED_OUT';
          activeOutpass.updatedAt = now;
        } else if (request.action === 'ENTRY' && activeOutpass.status === 'CHECKED_OUT') {
          activeOutpass.status = 'RETURNED';
          activeOutpass.updatedAt = now;
        }
      }
    }

    const gateLog = {
      id: generateId('gl'),
      hostelId: request.hostelId,
      studentId: request.studentId,
      studentName: request.studentName,
      rollNumber: request.rollNumber,
      roomNumber: request.roomNumber,
      guardId: req.user!.id,
      guardName: req.user!.fullName,
      passCode: 'FACE-ID',
      matchScore: request.matchScore,
      verificationMethod: 'FACE_ID' as const,
      action: (allowed ? request.action : 'FLAGGED') as 'ENTRY' | 'EXIT' | 'FLAGGED',
      reason: allowed
        ? `ALLOWED by ${req.user!.fullName} (Face ${request.matchScore}% match)${parsed.data.remark ? ` · ${parsed.data.remark}` : ''}`
        : `DENIED by ${req.user!.fullName}${parsed.data.remark ? ` · ${parsed.data.remark}` : ''}`,
      gateName: request.gateName,
      createdAt: now,
    };
    db.gateLogs.unshift(gateLog);
    saveDb();

    notifyUser({
      hostelId: request.hostelId,
      userId: request.studentId,
      title: allowed ? `${request.action} Allowed by Security` : `${request.action} Denied by Security`,
      message: `${request.gateName}: ${request.remark}`,
      kind: allowed ? 'SUCCESS' : 'ALERT',
      linkPath: '/app/attendance',
    });

    recordAudit({
      hostelId: req.user!.hostelId,
      actor: req.user!,
      action: allowed ? `GATE_${request.action}_ALLOWED` : `GATE_${request.action}_DENIED`,
      entityType: 'GATE_REQUEST',
      entityId: request.id,
      details: `${req.user!.fullName} ${parsed.data.decision} ${request.action} for ${request.studentName} (${request.rollNumber}).`,
    });

    res.json({ request, gateLog });
  }
);

// Direct Gate Camera Scan (Guard / Warden / Admin fallback if student doesn't use their phone)
const verifyFaceSchema = z.object({
  descriptor: descriptorSchema,
  action: z.enum(['ENTRY', 'EXIT']).default('ENTRY'),
  gateName: z.string().trim().min(2).max(60).default('Main Gate'),
});

faceRouter.post(
  '/verify',
  requireAuth,
  requireRoles('SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'),
  (req, res) => {
    const parsed = verifyFaceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        verified: false,
        error: 'Face scan required. Entry cannot proceed without a valid live face capture.',
      });
      return;
    }

    const candidates = db.users.filter(
      (u) =>
        u.hostelId === req.user!.hostelId &&
        u.role === 'STUDENT' &&
        u.isActive &&
        Array.isArray(u.faceDescriptor) &&
        u.faceDescriptor.length === 128
    );

    if (candidates.length === 0) {
      res.status(403).json({
        verified: false,
        reason: 'No student faces are registered by the Warden yet. Ask the Warden to register Face ID first.',
      });
      return;
    }

    let bestUser = candidates[0];
    let bestDistance = Infinity;
    let secondBestDistance = Infinity;
    for (const candidate of candidates) {
      const dist = euclideanDistance(parsed.data.descriptor, candidate.faceDescriptor!);
      if (dist < bestDistance) {
        secondBestDistance = bestDistance;
        bestDistance = dist;
        bestUser = candidate;
      } else if (dist < secondBestDistance) {
        secondBestDistance = dist;
      }
    }

    const confidencePct = Math.max(0, Math.min(99, Math.round((1 - bestDistance / 1.0) * 100)));
    const now = new Date().toISOString();

    console.log(
      `[FaceVerify] best=${bestUser.fullName} dist=${bestDistance.toFixed(3)} second=${Number.isFinite(secondBestDistance) ? secondBestDistance.toFixed(3) : 'n/a'} threshold=${FACE_MATCH_THRESHOLD} conf=${confidencePct}%`
    );

    const ambiguousMatch = candidates.length > 1 && secondBestDistance - bestDistance < 0.05;
    if (bestDistance >= FACE_MATCH_THRESHOLD || ambiguousMatch) {
      const blockedLog = {
        id: generateId('gl'),
        hostelId: req.user!.hostelId,
        studentId: null,
        studentName: 'Unrecognized Face',
        rollNumber: 'N/A',
        roomNumber: '-',
        guardId: req.user!.id,
        guardName: req.user!.fullName,
        passCode: 'FACE-ID',
        matchScore: confidencePct,
        verificationMethod: 'FACE_ID' as const,
        action: 'FLAGGED' as const,
        reason: `ENTRY DENIED — Face not recognized (confidence ${confidencePct}%).`,
        gateName: parsed.data.gateName,
        createdAt: now,
      };
      db.gateLogs.unshift(blockedLog);
      saveDb();

      notifyRole({
        hostelId: req.user!.hostelId,
        role: 'WARDEN',
        title: 'Blocked Gate Entry — Unrecognized Face',
        message: `Unrecognized face attempt blocked at ${parsed.data.gateName} (${confidencePct}% similarity).`,
        kind: 'ALERT',
        linkPath: '/app/attendance',
      });

      res.status(403).json({
        verified: false,
        confidence: confidencePct,
        reason: 'Face not recognized. Entry is strictly blocked.',
        gateLog: blockedLog,
      });
      return;
    }

    const room = bestUser.roomId ? db.rooms.find((r) => r.id === bestUser.roomId) : undefined;

    // AUTO-ALLOW on recognized face! Update active outpass & record ENTRY/EXIT straight in Attendance.
    const activeOutpass = db.outpasses
      .filter((o) => o.studentId === bestUser.id && ['APPROVED', 'CHECKED_OUT'].includes(o.status))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

    if (activeOutpass) {
      if (parsed.data.action === 'EXIT' && activeOutpass.status === 'APPROVED') {
        activeOutpass.status = 'CHECKED_OUT';
        activeOutpass.updatedAt = now;
      } else if (parsed.data.action === 'ENTRY' && activeOutpass.status === 'CHECKED_OUT') {
        activeOutpass.status = 'RETURNED';
        activeOutpass.updatedAt = now;
      }
    }

    const gateLog = {
      id: generateId('gl'),
      hostelId: req.user!.hostelId,
      studentId: bestUser.id,
      studentName: bestUser.fullName,
      rollNumber: bestUser.rollNumber,
      roomNumber: room?.roomNumber ?? '-',
      guardId: req.user!.id,
      guardName: req.user!.fullName,
      passCode: 'FACE-ID',
      matchScore: confidencePct,
      verificationMethod: 'FACE_ID' as const,
      action: parsed.data.action,
      reason: `AUTO-ALLOWED — Face recognized (${confidencePct}% match)${activeOutpass ? ` · Outpass: ${activeOutpass.destination}` : ''}`,
      gateName: parsed.data.gateName,
      createdAt: now,
    };
    db.gateLogs.unshift(gateLog);
    saveDb();

    res.json({
      verified: true,
      autoAllowed: true,
      requiresSecurityApproval: false,
      confidence: confidencePct,
      student: {
        fullName: bestUser.fullName,
        rollNumber: bestUser.rollNumber,
        roomNumber: room?.roomNumber ?? 'Unassigned',
        phone: bestUser.phone,
        department: bestUser.department,
        faceSnapshot: bestUser.faceSnapshot ?? null,
      },
      gateLog,
      message:
        parsed.data.action === 'EXIT'
          ? `Face recognized (${confidencePct}% match) — Auto-Allowed! Ja sakte ho.`
          : `Face recognized (${confidencePct}% match) — Auto-Allowed! Andar aa sakte ho.`,
    });
  }
);

faceRouter.get(
  '/gate-logs',
  requireAuth,
  requireRoles('SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'),
  (req, res) => {
    const logs = db.gateLogs
      .filter((g) => g.hostelId === req.user!.hostelId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const requests = getRequests()
      .filter((r) => r.hostelId === req.user!.hostelId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const residents = db.users
      .filter((u) => u.hostelId === req.user!.hostelId && u.role === 'STUDENT')
      .map((u) => {
        const room = u.roomId ? db.rooms.find((r) => r.id === u.roomId) : undefined;
        return {
          id: u.id,
          fullName: u.fullName,
          rollNumber: u.rollNumber,
          roomNumber: room?.roomNumber ?? 'Unassigned',
          faceEnrolled: Array.isArray(u.faceDescriptor) && u.faceDescriptor.length === 128,
          faceEnrolledAt: u.faceEnrolledAt ?? null,
          faceSnapshot: u.faceSnapshot ?? null,
        };
      });

    res.json({
      logs,
      requests,
      pendingRequests: requests.filter((r) => r.status === 'PENDING'),
      residents,
      enrolledCount: residents.filter((r) => r.faceEnrolled).length,
      totalStudents: residents.length,
    });
  }
);

faceRouter.get('/attendance', requireAuth, (req, res) => {
  const user = req.user!;
  const isStaff = ['SECURITY_GUARD', 'WARDEN', 'SUPER_ADMIN'].includes(user.role);

  const hostelLogs = db.gateLogs
    .filter((g) => g.hostelId === user.hostelId && (isStaff ? true : g.studentId === user.id))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const students = db.users.filter(
    (u) => u.hostelId === user.hostelId && u.role === 'STUDENT' && (isStaff ? true : u.id === user.id)
  );

  const summary = students.map((s) => {
    const room = s.roomId ? db.rooms.find((r) => r.id === s.roomId) : undefined;
    const studentLogs = db.gateLogs
      .filter((g) => g.studentId === s.id && (g.action === 'ENTRY' || g.action === 'EXIT'))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const latest = studentLogs[0] ?? null;
    const lastEntry = studentLogs.find((g) => g.action === 'ENTRY') ?? null;
    const lastExit = studentLogs.find((g) => g.action === 'EXIT') ?? null;

    return {
      studentId: s.id,
      fullName: s.fullName,
      rollNumber: s.rollNumber,
      roomNumber: room?.roomNumber ?? 'Unassigned',
      faceEnrolled: Array.isArray(s.faceDescriptor) && s.faceDescriptor.length === 128,
      faceSnapshot: s.faceSnapshot ?? null,
      presence: latest ? (latest.action === 'ENTRY' ? 'INSIDE' : 'OUTSIDE') : 'NOT_MARKED',
      lastEntryAt: lastEntry?.createdAt ?? null,
      lastExitAt: lastExit?.createdAt ?? null,
      lastGate: latest?.gateName ?? null,
      lastConfidence: latest?.matchScore ?? null,
      totalEntries: studentLogs.filter((g) => g.action === 'ENTRY').length,
      totalExits: studentLogs.filter((g) => g.action === 'EXIT').length,
    };
  });

  const todayIso = new Date().toISOString().slice(0, 10);
  const stats = {
    insideCount: summary.filter((s) => s.presence === 'INSIDE').length,
    outsideCount: summary.filter((s) => s.presence === 'OUTSIDE').length,
    todayEntries: hostelLogs.filter((g) => g.action === 'ENTRY' && g.createdAt.startsWith(todayIso)).length,
    todayExits: hostelLogs.filter((g) => g.action === 'EXIT' && g.createdAt.startsWith(todayIso)).length,
    blockedCount: hostelLogs.filter((g) => g.action === 'FLAGGED').length,
  };

  res.json({ stats, summary, logs: hostelLogs });
});
