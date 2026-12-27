import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db, saveDb } from '../data/store.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { generateId, generateReceiptNumber, notifyUser, recordAudit } from '../utils/security.js';

export const feesRouter = Router();

feesRouter.get('/', requireAuth, (req, res) => {
  const user = req.user!;
  const isStaff = ['WARDEN', 'SUPER_ADMIN', 'MESS_MANAGER'].includes(user.role);
  let records = db.feeRecords.filter((f) => f.hostelId === user.hostelId);
  if (!isStaff) {
    records = records.filter((f) => f.studentId === user.id);
  } else if (user.role === 'MESS_MANAGER') {
    records = records.filter((f) => f.category === 'MESS_FEE');
  }

  const enriched = records
    .map((f) => {
      const student = db.users.find((u) => u.id === f.studentId);
      const room = student?.roomId ? db.rooms.find((r) => r.id === student.roomId) : undefined;
      return {
        ...f,
        studentName: student?.fullName ?? 'Student',
        rollNumber: student?.rollNumber ?? '-',
        roomNumber: room?.roomNumber ?? '-',
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const payments = db.payments
    .filter((p) => p.hostelId === user.hostelId && (isStaff ? true : p.studentId === user.id))
    .map((p) => {
      const fee = db.feeRecords.find((f) => f.id === p.feeRecordId);
      const student = db.users.find((u) => u.id === p.studentId);
      return {
        ...p,
        feeTitle: fee?.title ?? 'Hostel Fee',
        studentName: student?.fullName ?? 'Student',
        rollNumber: student?.rollNumber ?? '-',
      };
    })
    .sort((a, b) => b.paidAt.localeCompare(a.paidAt));

  res.json({
    feeRecords: enriched,
    payments,
    paymentMode: env.razorpayKeyId && env.razorpayKeySecret ? 'RAZORPAY_TEST' : 'DEMO_CHECKOUT',
    razorpayKeyId: env.razorpayKeyId || null,
  });
});

const createFeeSchema = z.object({
  studentId: z.string().min(1),
  title: z.string().trim().min(3),
  category: z.enum(['HOSTEL_RENT', 'MESS_FEE', 'CAUTION_DEPOSIT', 'ELECTRICITY', 'OTHER']),
  semester: z.string().trim().min(2),
  amount: z.number().positive(),
  dueDate: z.string().min(8),
});

feesRouter.post('/', requireAuth, requireRoles('WARDEN', 'SUPER_ADMIN', 'MESS_MANAGER'), (req, res) => {
  const parsed = createFeeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fee details' });
    return;
  }
  if (req.user!.role === 'MESS_MANAGER' && parsed.data.category !== 'MESS_FEE') {
    res.status(403).json({ error: 'Mess managers can only create MESS_FEE records.' });
    return;
  }
  const student = db.users.find((u) => u.id === parsed.data.studentId && u.hostelId === req.user!.hostelId);
  if (!student) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const record = {
    id: generateId('fee'),
    hostelId: req.user!.hostelId,
    ...parsed.data,
    status: 'PENDING' as const,
    createdAt: new Date().toISOString(),
  };
  db.feeRecords.unshift(record);
  saveDb();

  notifyUser({
    hostelId: record.hostelId,
    userId: student.id,
    title: 'New Fee Invoice Issued',
    message: `${record.title} (₹${record.amount.toLocaleString('en-IN')}) is due by ${record.dueDate}.`,
    kind: 'INFO',
    linkPath: '/app/fees',
  });

  res.status(201).json({ feeRecord: record });
});

const orderSchema = z.object({
  feeRecordId: z.string().min(1),
});

feesRouter.post('/create-order', requireAuth, requireRoles('STUDENT'), (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Missing fee record ID.' });
    return;
  }
  const fee = db.feeRecords.find((f) => f.id === parsed.data.feeRecordId && f.studentId === req.user!.id);
  if (!fee) {
    res.status(404).json({ error: 'Fee record not found.' });
    return;
  }
  if (fee.status === 'PAID') {
    res.status(400).json({ error: 'This fee record is already paid.' });
    return;
  }

  const orderId = `order_${crypto.randomBytes(6).toString('hex')}`;
  res.json({
    orderId,
    amount: fee.amount,
    amountPaise: Math.round(fee.amount * 100),
    currency: 'INR',
    feeTitle: fee.title,
    mode: env.razorpayKeyId && env.razorpayKeySecret ? 'RAZORPAY_TEST' : 'DEMO_CHECKOUT',
    razorpayKeyId: env.razorpayKeyId || null,
  });
});

const verifyPaymentSchema = z.object({
  feeRecordId: z.string().min(1),
  orderId: z.string().min(4),
  method: z.enum(['UPI', 'CARD', 'NETBANKING']).optional().default('UPI'),
});

feesRouter.post('/verify-payment', requireAuth, requireRoles('STUDENT'), (req, res) => {
  const parsed = verifyPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid payment verification details.' });
    return;
  }
  const fee = db.feeRecords.find((f) => f.id === parsed.data.feeRecordId && f.studentId === req.user!.id);
  if (!fee) {
    res.status(404).json({ error: 'Fee record not found.' });
    return;
  }
  if (fee.status === 'PAID') {
    res.status(400).json({ error: 'Fee is already marked as paid.' });
    return;
  }

  fee.status = 'PAID';
  const payment = {
    id: generateId('pay'),
    hostelId: fee.hostelId,
    feeRecordId: fee.id,
    studentId: req.user!.id,
    amount: fee.amount,
    provider: (env.razorpayKeyId && env.razorpayKeySecret ? 'RAZORPAY_TEST' : 'DEMO_CHECKOUT') as
      | 'RAZORPAY_TEST'
      | 'DEMO_CHECKOUT',
    providerOrderId: parsed.data.orderId,
    providerPaymentId: `pay_${crypto.randomBytes(6).toString('hex')}`,
    receiptNumber: generateReceiptNumber(),
    paidAt: new Date().toISOString(),
  };
  db.payments.unshift(payment);
  saveDb();

  notifyUser({
    hostelId: fee.hostelId,
    userId: req.user!.id,
    title: 'Payment Successful',
    message: `Paid ₹${fee.amount.toLocaleString('en-IN')} for ${fee.title}. Receipt: ${payment.receiptNumber}.`,
    kind: 'SUCCESS',
    linkPath: '/app/fees',
  });

  recordAudit({
    hostelId: fee.hostelId,
    actor: req.user!,
    action: 'FEE_PAID',
    entityType: 'PAYMENT',
    entityId: payment.id,
    details: `${req.user!.fullName} paid ₹${fee.amount.toLocaleString('en-IN')} (${payment.receiptNumber}) via ${parsed.data.method}.`,
  });

  res.json({ payment, feeRecord: fee });
});
