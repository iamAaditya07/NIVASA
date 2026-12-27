import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { db } from '../data/store.js';
import { requireAuth } from '../middleware/auth.js';
import type { DayOfWeek } from '../types/index.js';

export const assistantRouter = Router();

const DAY_NAMES: DayOfWeek[] = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const ALLOWED_ROUTES = new Set([
  '/app',
  '/app/fees',
  '/app/mess',
  '/app/complaints',
  '/app/outpass',
  '/app/face-entry',
  '/app/attendance',
  '/app/notices',
  '/app/lost-found',
  '/app/rooms',
  '/app/users',
  '/app/audit-logs',
]);

const chatSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().min(1).max(2000),
      })
    )
    .max(16)
    .optional(),
});

interface AssistantAction {
  label: string;
  to: string;
}

interface AssistantPayload {
  reply: string;
  followUps: string[];
  actions: AssistantAction[];
}

function buildLiveContext(userId: string, hostelId: string, role: string): string {
  const user = db.users.find((u) => u.id === userId);
  const hostel = db.hostels.find((h) => h.id === hostelId);
  const room = user?.roomId ? db.rooms.find((r) => r.id === user.roomId) : undefined;
  const roommates = room
    ? db.users
        .filter((u) => u.roomId === room.id && u.id !== userId)
        .map((u) => `${u.fullName} (${u.rollNumber})`)
    : [];

  const todayDay = DAY_NAMES[new Date().getDay()];
  const tomorrowDay = DAY_NAMES[(new Date().getDay() + 1) % 7];
  const weekMenus = db.messMenus.filter((m) => m.hostelId === hostelId);
  const menuLines = weekMenus
    .map(
      (m) =>
        `${m.dayOfWeek}${m.dayOfWeek === todayDay ? ' [TODAY]' : m.dayOfWeek === tomorrowDay ? ' [TOMORROW]' : ''}: B=${m.breakfast} | L=${m.lunch} | S=${m.snacks} | D=${m.dinner}`
    )
    .join('\n  ');

  const messAnnouncements = db.messAnnouncements
    .filter((a) => a.hostelId === hostelId)
    .slice(0, 3)
    .map((a) => `${a.title}: ${a.message}`)
    .join('; ');

  const notices = db.notices
    .filter((n) => n.hostelId === hostelId)
    .slice(0, 5)
    .map((n) => `[${n.category}${n.pinned ? ', PINNED' : ''}] ${n.title}: ${n.content}`)
    .join('; ');

  const lostFound = db.lostFoundItems
    .filter((i) => i.hostelId === hostelId && i.status === 'OPEN')
    .slice(0, 5)
    .map((i) => `[${i.itemType}] ${i.title} at ${i.location} (${i.contactInfo})`)
    .join('; ');

  const fees = db.feeRecords.filter((f) => (role === 'STUDENT' ? f.studentId === userId : f.hostelId === hostelId));
  const pendingFees = fees.filter((f) => f.status !== 'PAID');
  const paidFees = fees.filter((f) => f.status === 'PAID');

  const complaints = db.complaints
    .filter((c) => (role === 'STUDENT' ? c.studentId === userId : c.hostelId === hostelId))
    .slice(0, 6);

  const outpasses = db.outpasses
    .filter((o) => (role === 'STUDENT' ? o.studentId === userId : o.hostelId === hostelId))
    .slice(0, 5);

  const totalStudents = db.users.filter((u) => u.hostelId === hostelId && u.role === 'STUDENT').length;
  const totalRooms = db.rooms.filter((r) => r.hostelId === hostelId).length;
  const flaggedGates = db.gateLogs.filter((g) => g.hostelId === hostelId && g.action === 'FLAGGED').length;

  return [
    `Current Date: ${new Date().toDateString()} (${todayDay})`,
    `Hostel: ${hostel?.name ?? 'Aravali Residence'} (${hostel?.blockLabel ?? 'Block A'}) | Curfew: ${hostel?.curfewTime ?? '22:30'} | Total Students: ${totalStudents} | Total Rooms: ${totalRooms}`,
    `Signed-in User: ${user?.fullName ?? 'Resident'} | ID: ${user?.rollNumber ?? '—'} | Role: ${role} | Dept: ${user?.department ?? '—'} | Room: ${room?.roomNumber ?? 'Unassigned'}${room ? ` (Floor ${room.floor}, ${room.roomType})` : ''} | Face ID Enrolled: ${Boolean(user?.faceDescriptor?.length) ? 'YES' : 'NO'}`,
    roommates.length ? `Roommates: ${roommates.join(', ')}` : 'Roommates: None listed',
    `Weekly Mess Menu:\n  ${menuLines || 'Not published yet.'}`,
    `Mess Announcements: ${messAnnouncements || 'None'}`,
    `Pending Fees (${pendingFees.length}): ${pendingFees.length ? pendingFees.map((f) => `${f.title} — ₹${f.amount} (${f.status}, due ${f.dueDate})`).join('; ') : 'None (all cleared!)'}`,
    `Paid Invoices Count: ${paidFees.length}`,
    `Complaints (${complaints.length}): ${complaints.length ? complaints.map((c) => `${c.title} [Room ${c.roomNumber}, ${c.status}, ${c.priority}${c.resolutionNote ? `, note: ${c.resolutionNote}` : ''}]`).join('; ') : 'None'}`,
    `Outpasses (${outpasses.length}): ${outpasses.length ? outpasses.map((o) => `${o.studentName} -> ${o.destination} [${o.status}, ${o.passType}${o.wardenRemark ? `, remark: ${o.wardenRemark}` : ''}]`).join('; ') : 'None'}`,
    `Active Notices: ${notices || 'None'}`,
    `Open Lost & Found: ${lostFound || 'None'}`,
    role !== 'STUDENT' ? `Security Alerts (Flagged Gate Attempts): ${flaggedGates}` : '',
    `Available In-App Routes (only suggest from this list): /app (Dashboard), /app/fees (Fees & Payments), /app/mess (Mess Menu), /app/complaints (Complaints), /app/outpass (Outpass), /app/face-entry (Face Entry), /app/attendance (Attendance), /app/notices (Notices), /app/lost-found (Lost & Found)${role === 'WARDEN' || role === 'SUPER_ADMIN' ? ', /app/rooms (Rooms & Students), /app/audit-logs (Audit Logs)' : ''}${role === 'SUPER_ADMIN' ? ', /app/users (Users & Roles)' : ''}`,
  ]
    .filter(Boolean)
    .join('\n');
}

function smartLocalReply(
  query: string,
  context: {
    todayDay: DayOfWeek;
    menu?: { breakfast: string; lunch: string; snacks: string; dinner: string };
    pendingFees: Array<{ title: string; amount: number; status: string; dueDate: string }>;
    activeComplaints: Array<{ title: string; status: string; roomNumber: string }>;
    latestOutpass?: { destination: string; status: string; returnBy: string; wardenRemark: string | null };
    notices: Array<{ title: string; content: string; category: string }>;
    curfewTime: string;
    roomNumber: string | null;
    role: string;
  }
): AssistantPayload {
  const q = query.toLowerCase();

  if (q.includes('menu') || q.includes('food') || q.includes('mess') || q.includes('dinner') || q.includes('lunch') || q.includes('breakfast') || q.includes('snack')) {
    if (!context.menu) {
      return {
        reply: 'Today’s mess menu has not been published yet. Please check the Mess Menu page.',
        followUps: ['Any hostel notices?', 'Check my pending fees'],
        actions: [{ label: 'Open Mess Menu', to: '/app/mess' }],
      };
    }
    return {
      reply: `Here is today’s (**${context.todayDay}**) menu at Aravali Mess:\n• **Breakfast:** ${context.menu.breakfast}\n• **Lunch:** ${context.menu.lunch}\n• **Snacks:** ${context.menu.snacks}\n• **Dinner:** ${context.menu.dinner}\n\nYou can also rate meals or check dining alerts from the Mess Menu tab.`,
      followUps: ['What are the mess timings?', 'Any dining announcements?', 'Do I have pending fees?'],
      actions: [{ label: 'Open Mess Menu', to: '/app/mess' }],
    };
  }

  if (q.includes('fee') || q.includes('pay') || q.includes('due') || q.includes('dues') || q.includes('rent')) {
    if (context.role !== 'STUDENT') {
      return {
        reply: 'Open **Fees & Payments** to review collected dues, issue new invoices, or track overdue accounts.',
        followUps: ['Show active complaints', 'Any flagged gate logs?'],
        actions: [{ label: 'Manage Fees', to: '/app/fees' }],
      };
    }
    if (!context.pendingFees.length) {
      return {
        reply: 'You have **zero pending hostel fees** right now — all invoices are paid!',
        followUps: ['What is for dinner tonight?', 'Check my outpass status'],
        actions: [{ label: 'View Receipts', to: '/app/fees' }],
      };
    }
    const total = context.pendingFees.reduce((s, f) => s + f.amount, 0);
    const lines = context.pendingFees
      .map((f) => `• **${f.title}**: ₹${f.amount.toLocaleString('en-IN')} (${f.status}, due ${f.dueDate})`)
      .join('\n');
    return {
      reply: `You currently have **₹${total.toLocaleString('en-IN')}** in pending dues:\n${lines}`,
      followUps: ['How do I pay online?', 'Show my active complaints'],
      actions: [{ label: 'Pay Fees Now', to: '/app/fees' }],
    };
  }

  if (q.includes('outpass') || q.includes('leave') || q.includes('gate') || q.includes('face') || q.includes('entry') || q.includes('curfew')) {
    const outpassLine = context.latestOutpass
      ? `Your latest outpass to **${context.latestOutpass.destination}** is currently **${context.latestOutpass.status}**${context.latestOutpass.wardenRemark ? ` (${context.latestOutpass.wardenRemark})` : ''}.`
      : 'You do not have an active outpass request yet.';
    return {
      reply: `${outpassLine}\n\nHostel curfew is **${context.curfewTime}**. Gate entry uses **Face Recognition** — unrecognized faces are strictly blocked and logged.`,
      followUps: ['Check my attendance', 'Show hostel notices'],
      actions: [
        { label: 'Outpass Requests', to: '/app/outpass' },
        { label: 'Face Entry', to: '/app/face-entry' },
      ],
    };
  }

  if (q.includes('complaint') || q.includes('repair') || q.includes('wifi') || q.includes('plumb') || q.includes('electr') || q.includes('maintenance')) {
    if (!context.activeComplaints.length) {
      return {
        reply: 'You have **no open complaints** right now. If something needs attention, raise a ticket anytime.',
        followUps: ['Check hostel notices', 'What is on today’s menu?'],
        actions: [{ label: 'Raise Complaint', to: '/app/complaints' }],
      };
    }
    const lines = context.activeComplaints
      .map((c) => `• **${c.title}** (Room ${c.roomNumber}) — ${c.status.replace('_', ' ')}`)
      .join('\n');
    return {
      reply: `Here are your active maintenance tickets:\n${lines}`,
      followUps: ['Any maintenance notices?', 'Check my room details'],
      actions: [{ label: 'Track Complaints', to: '/app/complaints' }],
    };
  }

  if (q.includes('notice') || q.includes('event') || q.includes('announcement')) {
    if (!context.notices.length) {
      return {
        reply: 'No hostel notices are posted right now.',
        followUps: ['What is for dinner tonight?', 'Check lost & found'],
        actions: [{ label: 'Open Notices', to: '/app/notices' }],
      };
    }
    const lines = context.notices.map((n) => `• **[${n.category}] ${n.title}:** ${n.content}`).join('\n');
    return {
      reply: `Latest hostel notices:\n${lines}`,
      followUps: ['Check lost & found', 'Show my pending fees'],
      actions: [{ label: 'Notice Board', to: '/app/notices' }],
    };
  }

  if (q.includes('room')) {
    return {
      reply: context.roomNumber
        ? `You are assigned to **Room ${context.roomNumber}** in Aravali Residence (Block A). Standard amenities include Wi-Fi, study desk, and wardrobe.`
        : 'No room is linked to this account yet. Reach out to the Warden office for allocation details.',
      followUps: ['Show my active complaints', 'What is for dinner tonight?'],
      actions: [{ label: 'Dashboard', to: '/app' }],
    };
  }

  return {
    reply: `I’m your **NIVASA Hostel Assistant**. I can help with:\n• Today’s & weekly mess menu\n• Pending fees & receipts\n• Outpass status, Face ID entry & curfew (**${context.curfewTime}**)\n• Maintenance tickets & resolution updates\n• Notices & Lost and Found items`,
    followUps: ['What is for dinner tonight?', 'Do I have pending fees?', 'Check my outpass status'],
    actions: [
      { label: 'Mess Menu', to: '/app/mess' },
      { label: 'Fees', to: '/app/fees' },
    ],
  };
}

function sanitizePayload(raw: unknown): AssistantPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const reply = typeof obj.reply === 'string' ? obj.reply.trim() : '';
  if (!reply) return null;

  const followUps = Array.isArray(obj.followUps)
    ? obj.followUps
        .filter((f): f is string => typeof f === 'string' && f.trim().length > 0 && f.trim().length <= 90)
        .slice(0, 3)
    : [];

  const actions = Array.isArray(obj.actions)
    ? obj.actions
        .filter(
          (a): a is AssistantAction =>
            Boolean(a) &&
            typeof a === 'object' &&
            typeof (a as Record<string, unknown>).label === 'string' &&
            typeof (a as Record<string, unknown>).to === 'string' &&
            ALLOWED_ROUTES.has(String((a as Record<string, unknown>).to))
        )
        .slice(0, 3)
    : [];

  return { reply, followUps, actions };
}

assistantRouter.get('/status', requireAuth, (_req, res) => {
  res.json({
    aiEnabled: Boolean(env.geminiApiKey),
    model: env.aiModel,
    mode: env.geminiApiKey ? 'GEMINI_AI' : 'NIVASA_SMART_ENGINE',
  });
});

assistantRouter.post('/chat', requireAuth, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a message to ask NIVASA Assistant.' });
    return;
  }

  const user = req.user!;
  const todayDay = DAY_NAMES[new Date().getDay()];
  const hostel = db.hostels.find((h) => h.id === user.hostelId);
  const todayMenu = db.messMenus.find((m) => m.hostelId === user.hostelId && m.dayOfWeek === todayDay);
  const pendingFees = db.feeRecords.filter((f) => f.studentId === user.id && f.status !== 'PAID');
  const activeComplaints = db.complaints.filter(
    (c) =>
      (user.role === 'STUDENT' ? c.studentId === user.id : c.hostelId === user.hostelId) &&
      !['RESOLVED', 'CLOSED'].includes(c.status)
  );
  const latestOutpass = db.outpasses
    .filter((o) => o.studentId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const notices = db.notices.filter((n) => n.hostelId === user.hostelId).slice(0, 3);

  // Live Gemini AI call (passes AQ. keys securely via x-goog-api-key header!)
  if (env.geminiApiKey) {
    try {
      const liveContext = buildLiveContext(user.id, user.hostelId, user.role);
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${env.aiModel}:generateContent`;

      const systemPrompt = [
        'You are NIVASA AI, a warm, sharp, interactive hostel living concierge for Aravali Residence.',
        'Always answer accurately using the LIVE CONTEXT below for any personal or hostel data. Never invent fees, names, menu items, or statuses not present in context.',
        'Keep replies concise, friendly, and easy to scan using light markdown (**bold** and bullet points "• ").',
        'Return ONLY valid JSON with this exact shape:',
        '{ "reply": string, "followUps": string[] (2-3 short next questions the user might ask), "actions": [{ "label": string (2-3 words), "to": string (must be one of the Available In-App Routes) }] (0-2 relevant quick navigation buttons) }',
        '',
        'LIVE CONTEXT:',
        liveContext,
      ].join('\n');

      const contents = [
        ...(parsed.data.history ?? []).slice(-10).map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.text }],
        })),
        {
          role: 'user',
          parts: [{ text: parsed.data.message }],
        },
      ];

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': env.geminiApiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.55,
            maxOutputTokens: 700,
            responseMimeType: 'application/json',
          },
        }),
      });

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (rawText) {
          try {
            const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
            const parsedJson = sanitizePayload(JSON.parse(cleaned));
            if (parsedJson) {
              res.json({ ...parsedJson, source: 'GEMINI_AI', model: env.aiModel });
              return;
            }
          } catch {
            // Plain text fallback if JSON mode returned markdown text
            res.json({
              reply: rawText,
              followUps: ['What is for dinner tonight?', 'Check my pending fees'],
              actions: [],
              source: 'GEMINI_AI',
              model: env.aiModel,
            });
            return;
          }
        }
      } else {
        const errBody = await response.text().catch(() => '');
        console.warn('[NIVASA AI] Gemini API non-OK:', response.status, errBody.slice(0, 240));
      }
    } catch (err) {
      console.warn('[NIVASA AI] Gemini request failed:', err instanceof Error ? err.message : String(err));
    }
  }

  const local = smartLocalReply(parsed.data.message, {
    todayDay,
    menu: todayMenu,
    pendingFees,
    activeComplaints,
    latestOutpass,
    notices,
    curfewTime: hostel?.curfewTime ?? '22:30',
    roomNumber: user.roomNumber ?? null,
    role: user.role,
  });

  res.json({ ...local, source: 'NIVASA_SMART_ENGINE' });
});
