export interface FeatureItem {
  index: string;
  tag: string;
  title: string;
  summary: string;
  details: string[];
  metric: string;
  metricLabel: string;
  routeHint: string;
}

export interface RoleItem {
  id: string;
  code: string;
  label: string;
  scope: string;
  headline: string;
  perks: string[];
}

export interface FlowStep {
  step: string;
  phase: string;
  title: string;
  desc: string;
  spec: string;
}

export const MARQUEE_TOKENS = [
  'RESIDENCE OS',
  'FACE ID GATE VERIFICATION',
  'ZERO-PAPER OUTPASS',
  'LIVE MESS SCHEDULES',
  'RAZORPAY-READY LEDGER',
  'BACKEND RBAC SECURITY',
  'AI HOSTEL ASSISTANT',
  'IMMUTABLE AUDIT LOGS',
];

export const FEATURES: FeatureItem[] = [
  {
    index: '01',
    tag: 'FINANCE',
    title: 'Seamless Fee Payments',
    summary:
      'Track hostel rent, mess advances, and utility dues with instant digital receipts and Razorpay test checkout.',
    details: [
      'Real-time pending, overdue & cleared balance ledger',
      'Instant printable receipt generation per payment',
      'Warden & Mess Manager invoice publishing',
    ],
    metric: '₹0',
    metricLabel: 'Manual paperwork',
    routeHint: '/app/fees',
  },
  {
    index: '02',
    tag: 'BIOMETRIC',
    title: 'Face Recognition Entry',
    summary:
      'Strict live biometric gate verification powered by face-api — unrecognized attempts are automatically blocked and logged.',
    details: [
      'Warden-only Face ID enrollment & revocation',
      'Instant match confirmation synced to Attendance',
      'Automatic flagging & alert on unknown faces',
    ],
    metric: '<2s',
    metricLabel: 'Verification time',
    routeHint: '/app/face-entry',
  },
  {
    index: '03',
    tag: 'DINING',
    title: 'Live Mess Management',
    summary:
      'Publish weekly breakfast, lunch, snacks, and dinner schedules with dining broadcasts and student meal ratings.',
    details: [
      'Full 7-day interactive menu editor for mess managers',
      'Live dining alerts delivered straight to residents',
      'Meal-by-meal star ratings & comment feedback inbox',
    ],
    metric: '4×',
    metricLabel: 'Daily meal slots',
    routeHint: '/app/mess',
  },
  {
    index: '04',
    tag: 'OPERATIONS',
    title: 'Faster Maintenance',
    summary:
      'Residents log room issues with priority tags; wardens assign technicians and share transparent resolution notes.',
    details: [
      'Category & urgency tagging for rapid triage',
      'Live progression: Open → Assigned → In Progress → Resolved',
      'Direct resolution notes pushed to student dashboards',
    ],
    metric: '24/7',
    metricLabel: 'Ticket tracking',
    routeHint: '/app/complaints',
  },
  {
    index: '05',
    tag: 'INTELLIGENCE',
    title: 'Smart Hostel Assistant',
    summary:
      'Ask about dinner tonight, pending dues, curfew rules, or complaint status — grounded in live hostel records.',
    details: [
      'Context-aware answers pulled from live database state',
      'Instant fallback smart engine + Gemini API ready',
      'Quick suggestion prompts for everyday queries',
    ],
    metric: 'LIVE',
    metricLabel: 'Context grounded',
    routeHint: '/app/assistant',
  },
  {
    index: '06',
    tag: 'COMMUNITY',
    title: 'Notices & Lost and Found',
    summary:
      'Pinned residence notices align every floor while a shared Lost & Found board reunites misplaced essentials.',
    details: [
      'Pinned urgent, maintenance, and event notices',
      'Searchable Lost & Found listings with claim workflow',
      'In-app notification bell with unread counters',
    ],
    metric: '100%',
    metricLabel: 'Floor reach',
    routeHint: '/app/notices',
  },
];

export const FLOW_STEPS: FlowStep[] = [
  {
    step: '01',
    phase: 'AUTHENTICATE',
    title: 'Sign in with Roll Number',
    desc: 'Every resident and staff member logs in via bcrypt-hashed credentials and signed JWTs with role checks enforced server-side.',
    spec: 'JWT / BCRYPT / ZOD',
  },
  {
    step: '02',
    phase: 'OPERATE',
    title: 'Run Daily Life Digitally',
    desc: 'Pay fees, check menus, apply for outpasses, raise complaints, or clear the gate instantly with live Face Recognition.',
    spec: 'REST / FACE-API / REALTIME',
  },
  {
    step: '03',
    phase: 'AUDIT',
    title: 'Observe Every Movement',
    desc: 'Wardens, guards, mess teams, and admins monitor occupancy, fee analytics, gate registers, and immutable audit logs.',
    spec: 'ANALYTICS / RBAC / MULTI-HOSTEL',
  },
];

export const ROLES: RoleItem[] = [
  {
    id: 'STUDENT',
    code: 'R-01',
    label: 'Students',
    scope: 'ROLE::STUDENT',
    headline: 'Everything about hostel life, one calm workspace away.',
    perks: [
      'Check today’s mess menu & rate meals',
      'Pay semester fees online & keep receipts',
      'Apply for outpasses & view Face ID status',
      'Raise maintenance tickets & ask NIVASA AI',
    ],
  },
  {
    id: 'WARDEN',
    code: 'R-02',
    label: 'Wardens',
    scope: 'ROLE::WARDEN',
    headline: 'Approve outpasses and oversee your block without paper trails.',
    perks: [
      'Live overview of occupancy, dues & urgent tickets',
      'One-click outpass approval or rejection with remarks',
      'Assign maintenance complaints to technicians',
      'Enroll student Face IDs & inspect gate logs',
    ],
  },
  {
    id: 'MESS_MANAGER',
    code: 'R-03',
    label: 'Mess Managers',
    scope: 'ROLE::MESS_MANAGER',
    headline: 'Plan weekly menus and turn feedback into better dining.',
    perks: [
      'Weekly breakfast, lunch, snacks & dinner editor',
      'Broadcast instant dining announcements',
      'Monitor meal ratings and student comments',
      'Track authorized mess fee invoices cleanly',
    ],
  },
  {
    id: 'SECURITY_GUARD',
    code: 'R-04',
    label: 'Security Guards',
    scope: 'ROLE::SECURITY_GUARD',
    headline: 'Verify every entry and exit in under two seconds.',
    perks: [
      'Scan student faces live at the gate camera',
      'Block unrecognized faces automatically',
      'Log entry/exit timestamps with verification card',
      'Auto-flag anomalies and alert the warden office',
    ],
  },
  {
    id: 'MAINTENANCE_STAFF',
    code: 'R-05',
    label: 'Maintenance',
    scope: 'ROLE::MAINTENANCE_STAFF',
    headline: 'Clear assigned job queues with room numbers and priorities.',
    perks: [
      'View tickets sorted by urgency and category',
      'Move tasks from Assigned to In Progress to Resolved',
      'Add clear resolution notes sent to students',
      'Check room maintenance status across floors',
    ],
  },
  {
    id: 'SUPER_ADMIN',
    code: 'R-06',
    label: 'Super Admins',
    scope: 'ROLE::SUPER_ADMIN',
    headline: 'Built for one hostel today, multi-hostel campuses tomorrow.',
    perks: [
      'Manage users, staff roles & account status',
      'Create rooms and oversee bed allocations',
      'Monitor fee collections & complaint analytics',
      'Review immutable security & operational audit logs',
    ],
  },
];

export const TELEMETRY_STATS = [
  { value: '06', label: 'Role Tiers', note: 'Isolated API scopes' },
  { value: '<2s', label: 'Gate Match', note: 'Live Face-API scan' },
  { value: '100%', label: 'RBAC Enforced', note: 'Server-side middleware' },
  { value: '24/7', label: 'Audit Trail', note: 'Immutable event log' },
];
