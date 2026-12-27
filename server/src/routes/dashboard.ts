import { Router } from 'express';
import { db } from '../data/store.js';
import { requireAuth } from '../middleware/auth.js';
import type { DayOfWeek } from '../types/index.js';

export const dashboardRouter = Router();

const DAY_NAMES: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function getTodayName(): DayOfWeek {
  return DAY_NAMES[new Date().getDay()];
}

dashboardRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  const hostelId = user.hostelId;
  const todayDay = getTodayName();
  const todayMenu = db.messMenus.find((m) => m.hostelId === hostelId && m.dayOfWeek === todayDay) ?? null;
  const hostel = db.hostels.find((h) => h.id === hostelId) ?? null;
  const room = user.roomId ? db.rooms.find((r) => r.id === user.roomId) ?? null : null;
  const notifications = db.notifications
    .filter((n) => n.userId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 6);
  const unreadCount = db.notifications.filter((n) => n.userId === user.id && !n.isRead).length;
  const notices = db.notices
    .filter((n) => n.hostelId === hostelId)
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  if (user.role === 'STUDENT') {
    const fees = db.feeRecords.filter((f) => f.studentId === user.id);
    const pendingAmount = fees.filter((f) => f.status !== 'PAID').reduce((sum, f) => sum + f.amount, 0);
    const paidAmount = fees.filter((f) => f.status === 'PAID').reduce((sum, f) => sum + f.amount, 0);
    const overdueCount = fees.filter((f) => f.status === 'OVERDUE').length;
    const myComplaints = db.complaints
      .filter((c) => c.studentId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const myOutpasses = db.outpasses
      .filter((o) => o.studentId === user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const studentRecord = db.users.find((u) => u.id === user.id);
    const faceEnrolled = Boolean(studentRecord?.faceDescriptor && studentRecord.faceDescriptor.length === 128);

    const roommates = room
      ? db.users
          .filter((u) => u.roomId === room.id && u.id !== user.id)
          .map((u) => ({ fullName: u.fullName, rollNumber: u.rollNumber, department: u.department }))
      : [];

    res.json({
      role: user.role,
      hostel,
      room,
      roommates,
      todayDay,
      todayMenu,
      notices,
      notifications,
      unreadCount,
      stats: {
        pendingAmount,
        paidAmount,
        overdueCount,
        activeComplaints: myComplaints.filter((c) => !['RESOLVED', 'CLOSED'].includes(c.status)).length,
        latestOutpassStatus: myOutpasses[0]?.status ?? 'NONE',
        faceEnrolled,
      },
      recentComplaints: myComplaints.slice(0, 3),
      latestOutpass: myOutpasses[0] ?? null,
    });
    return;
  }

  // Staff / Warden / Mess / Security / Maintenance / Admin analytics & summary
  const students = db.users.filter((u) => u.hostelId === hostelId && u.role === 'STUDENT');
  const rooms = db.rooms.filter((r) => r.hostelId === hostelId);
  const complaints = db.complaints.filter((c) => c.hostelId === hostelId);
  const outpasses = db.outpasses.filter((o) => o.hostelId === hostelId);
  const fees = db.feeRecords.filter((f) => f.hostelId === hostelId);
  const gateLogs = db.gateLogs.filter((g) => g.hostelId === hostelId);
  const feedback = db.messFeedback.filter((f) => f.hostelId === hostelId);
  const avgRating = feedback.length
    ? Number((feedback.reduce((sum, f) => sum + f.rating, 0) / feedback.length).toFixed(1))
    : 0;

  const totalCapacity = rooms.reduce((sum, r) => sum + r.capacity, 0);
  const occupiedBeds = students.filter((s) => s.roomId).length;
  const complaintsByCategory = Object.entries(
    complaints.reduce<Record<string, number>>((acc, c) => {
      acc[c.category] = (acc[c.category] ?? 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const feeSummary = [
    { name: 'Collected', value: fees.filter((f) => f.status === 'PAID').reduce((s, f) => s + f.amount, 0) },
    { name: 'Pending', value: fees.filter((f) => f.status === 'PENDING').reduce((s, f) => s + f.amount, 0) },
    { name: 'Overdue', value: fees.filter((f) => f.status === 'OVERDUE').reduce((s, f) => s + f.amount, 0) },
  ];

  res.json({
    role: user.role,
    hostel,
    todayDay,
    todayMenu,
    notices,
    notifications,
    unreadCount,
    stats: {
      totalStudents: students.length,
      totalRooms: rooms.length,
      occupiedBeds,
      totalCapacity,
      openComplaints: complaints.filter((c) => c.status === 'OPEN').length,
      activeComplaints: complaints.filter((c) => !['RESOLVED', 'CLOSED'].includes(c.status)).length,
      resolvedComplaints: complaints.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length,
      myAssignedTasks: complaints.filter((c) => c.assignedTo === user.id && !['RESOLVED', 'CLOSED'].includes(c.status)).length,
      pendingOutpasses: outpasses.filter((o) => o.status === 'PENDING').length,
      approvedOutpasses: outpasses.filter((o) => o.status === 'APPROVED').length,
      flaggedGateEvents: gateLogs.filter((g) => g.action === 'FLAGGED').length,
      todayGateMovements: gateLogs.length,
      avgMessRating: avgRating,
      feedbackCount: feedback.length,
      totalCollectedFees: feeSummary[0].value,
      totalPendingFees: feeSummary[1].value + feeSummary[2].value,
    },
    charts: {
      complaintsByCategory,
      feeSummary,
    },
    recentComplaints: complaints.slice(0, 5),
    pendingOutpassList: outpasses.filter((o) => o.status === 'PENDING').slice(0, 5),
    recentGateLogs: gateLogs.slice(0, 5),
    recentFeedback: feedback.slice(0, 4),
    messAnnouncements: db.messAnnouncements.filter((a) => a.hostelId === hostelId).slice(0, 4),
  });
});
