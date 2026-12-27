export type UserRole =
  | 'STUDENT'
  | 'WARDEN'
  | 'MESS_MANAGER'
  | 'SECURITY_GUARD'
  | 'MAINTENANCE_STAFF'
  | 'SUPER_ADMIN';

export type ComplaintStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
export type ComplaintPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
export type ComplaintCategory =
  | 'ELECTRICAL'
  | 'PLUMBING'
  | 'FURNITURE'
  | 'WIFI'
  | 'CLEANING'
  | 'MESS'
  | 'SECURITY'
  | 'OTHER';

export type OutpassStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CHECKED_OUT' | 'RETURNED';
export type OutpassType = 'DAY_OUT' | 'WEEKEND' | 'HOME_LEAVE' | 'MEDICAL' | 'EMERGENCY';
export type FeeStatus = 'PAID' | 'PENDING' | 'OVERDUE' | 'PARTIAL';
export type FeeCategory = 'HOSTEL_RENT' | 'MESS_FEE' | 'CAUTION_DEPOSIT' | 'ELECTRICITY' | 'OTHER';
export type GateAction = 'EXIT' | 'ENTRY' | 'FLAGGED';
export type NoticeCategory = 'GENERAL' | 'ACADEMIC' | 'EVENTS' | 'MAINTENANCE' | 'URGENT' | 'MESS';
export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';

export interface Hostel {
  id: string;
  code: string;
  name: string;
  blockLabel: string;
  campus: string;
  totalFloors: number;
  capacity: number;
  curfewTime: string;
  createdAt: string;
}

export interface Room {
  id: string;
  hostelId: string;
  roomNumber: string;
  floor: number;
  roomType: 'SINGLE' | 'DOUBLE' | 'TRIPLE';
  capacity: number;
  status: 'AVAILABLE' | 'FULL' | 'MAINTENANCE';
  amenities: string[];
}

export interface User {
  id: string;
  hostelId: string;
  rollNumber: string;
  fullName: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: UserRole;
  roomId: string | null;
  department?: string;
  yearOfStudy?: string;
  guardianName?: string;
  guardianPhone?: string;
  avatarInitials: string;
  faceDescriptor?: number[] | null;
  faceEnrolledAt?: string | null;
  faceSnapshot?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface PublicUser extends Omit<User, 'passwordHash' | 'faceDescriptor'> {
  roomNumber?: string | null;
  hostelName?: string;
  blockLabel?: string;
  faceEnrolled?: boolean;
}

export interface FeeRecord {
  id: string;
  hostelId: string;
  studentId: string;
  title: string;
  category: FeeCategory;
  semester: string;
  amount: number;
  dueDate: string;
  status: FeeStatus;
  createdAt: string;
}

export interface Payment {
  id: string;
  hostelId: string;
  feeRecordId: string;
  studentId: string;
  amount: number;
  provider: 'RAZORPAY_TEST' | 'DEMO_CHECKOUT';
  providerOrderId: string;
  providerPaymentId: string;
  receiptNumber: string;
  paidAt: string;
}

export interface MessMenu {
  id: string;
  hostelId: string;
  dayOfWeek: DayOfWeek;
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
  updatedBy: string;
  updatedAt: string;
}

export interface MessAnnouncement {
  id: string;
  hostelId: string;
  title: string;
  message: string;
  createdBy: string;
  createdAt: string;
}

export interface MessFeedback {
  id: string;
  hostelId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  mealType: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Complaint {
  id: string;
  hostelId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  category: ComplaintCategory;
  priority: ComplaintPriority;
  title: string;
  description: string;
  status: ComplaintStatus;
  assignedTo: string | null;
  assignedToName?: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Outpass {
  id: string;
  hostelId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  passType: OutpassType;
  destination: string;
  reason: string;
  leaveFrom: string;
  returnBy: string;
  status: OutpassStatus;
  reviewedBy: string | null;
  reviewedByName?: string | null;
  wardenRemark: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QrPass {
  id: string;
  hostelId: string;
  studentId: string;
  outpassId: string | null;
  passCode: string;
  token: string;
  purpose: string;
  expiresAt: string;
  usedForExitAt: string | null;
  usedForEntryAt: string | null;
  createdAt: string;
}

export interface GateLog {
  id: string;
  hostelId: string;
  studentId: string | null;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  guardId: string;
  guardName: string;
  passCode: string | null;
  matchScore?: number | null;
  verificationMethod?: 'FACE_ID';
  action: GateAction;
  reason: string;
  gateName: string;
  createdAt: string;
}

export interface Notice {
  id: string;
  hostelId: string;
  title: string;
  content: string;
  category: NoticeCategory;
  pinned: boolean;
  createdBy: string;
  authorName: string;
  createdAt: string;
}

export interface LostFoundItem {
  id: string;
  hostelId: string;
  reportedBy: string;
  reporterName: string;
  itemType: 'LOST' | 'FOUND';
  title: string;
  category: string;
  location: string;
  description: string;
  contactInfo: string;
  status: 'OPEN' | 'CLAIMED' | 'CLOSED';
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  hostelId: string;
  userId: string;
  title: string;
  message: string;
  kind: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  linkPath: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  hostelId: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string;
  createdAt: string;
}

export interface PasswordResetRequest {
  id: string;
  rollNumber: string;
  token: string;
  expiresAt: string;
  used: boolean;
  createdAt: string;
}

export interface GateRequest {
  id: string;
  hostelId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  action: 'ENTRY' | 'EXIT';
  gateName: string;
  matchScore: number;
  liveSnapshot?: string | null;
  enrolledSnapshot?: string | null;
  status: 'PENDING' | 'ALLOWED' | 'DENIED';
  decidedBy?: string | null;
  decidedByName?: string | null;
  remark?: string | null;
  createdAt: string;
  decidedAt?: string | null;
}

export interface DatabaseSchema {
  hostels: Hostel[];
  rooms: Room[];
  users: User[];
  feeRecords: FeeRecord[];
  payments: Payment[];
  messMenus: MessMenu[];
  messAnnouncements: MessAnnouncement[];
  messFeedback: MessFeedback[];
  complaints: Complaint[];
  outpasses: Outpass[];
  qrPasses: QrPass[];
  gateLogs: GateLog[];
  gateRequests: GateRequest[];
  notices: Notice[];
  lostFoundItems: LostFoundItem[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  passwordResets: PasswordResetRequest[];
}
