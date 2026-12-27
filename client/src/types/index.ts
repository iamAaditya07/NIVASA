export type UserRole =
  | 'STUDENT'
  | 'WARDEN'
  | 'MESS_MANAGER'
  | 'SECURITY_GUARD'
  | 'MAINTENANCE_STAFF'
  | 'SUPER_ADMIN';

export interface User {
  id: string;
  hostelId: string;
  rollNumber: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  roomId: string | null;
  roomNumber?: string | null;
  hostelName?: string;
  blockLabel?: string;
  department?: string;
  yearOfStudy?: string;
  guardianName?: string;
  guardianPhone?: string;
  avatarInitials: string;
  faceEnrolled?: boolean;
  faceEnrolledAt?: string | null;
  faceSnapshot?: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface MessMenu {
  id: string;
  hostelId: string;
  dayOfWeek: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday' | 'Sunday';
  breakfast: string;
  lunch: string;
  snacks: string;
  dinner: string;
  updatedAt: string;
}

export interface MessAnnouncement {
  id: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface MessFeedback {
  id: string;
  studentName: string;
  rollNumber: string;
  mealType: 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'DINNER';
  rating: number;
  comment: string;
  createdAt: string;
}

export interface Complaint {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  category: 'ELECTRICAL' | 'PLUMBING' | 'FURNITURE' | 'WIFI' | 'CLEANING' | 'MESS' | 'SECURITY' | 'OTHER';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  title: string;
  description: string;
  status: 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';
  assignedTo: string | null;
  assignedToName?: string | null;
  resolutionNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Outpass {
  id: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  passType: 'DAY_OUT' | 'WEEKEND' | 'HOME_LEAVE' | 'MEDICAL' | 'EMERGENCY';
  destination: string;
  reason: string;
  leaveFrom: string;
  returnBy: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'EXPIRED' | 'CHECKED_OUT' | 'RETURNED';
  reviewedByName?: string | null;
  wardenRemark: string | null;
  createdAt: string;
}

export interface QrPass {
  id: string;
  passCode: string;
  token: string;
  purpose: string;
  outpassId: string | null;
  expiresAt: string;
  usedForExitAt: string | null;
  usedForEntryAt: string | null;
  createdAt: string;
}

export interface GateRequest {
  id: string;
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
  decidedByName?: string | null;
  remark?: string | null;
  createdAt: string;
  decidedAt?: string | null;
}

export interface GateLog {
  id: string;
  studentName: string;
  rollNumber: string;
  roomNumber: string;
  guardName: string;
  passCode: string | null;
  matchScore?: number | null;
  verificationMethod?: 'FACE_ID';
  action: 'EXIT' | 'ENTRY' | 'FLAGGED';
  reason: string;
  gateName: string;
  createdAt: string;
}

export interface FeeRecord {
  id: string;
  studentId: string;
  studentName?: string;
  rollNumber?: string;
  roomNumber?: string;
  title: string;
  category: 'HOSTEL_RENT' | 'MESS_FEE' | 'CAUTION_DEPOSIT' | 'ELECTRICITY' | 'OTHER';
  semester: string;
  amount: number;
  dueDate: string;
  status: 'PAID' | 'PENDING' | 'OVERDUE' | 'PARTIAL';
  createdAt: string;
}

export interface Payment {
  id: string;
  feeRecordId: string;
  feeTitle?: string;
  studentName?: string;
  rollNumber?: string;
  amount: number;
  provider: string;
  providerOrderId: string;
  providerPaymentId: string;
  receiptNumber: string;
  paidAt: string;
}

export interface Notice {
  id: string;
  title: string;
  content: string;
  category: 'GENERAL' | 'ACADEMIC' | 'EVENTS' | 'MAINTENANCE' | 'URGENT' | 'MESS';
  pinned: boolean;
  authorName: string;
  createdAt: string;
}

export interface LostFoundItem {
  id: string;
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
  title: string;
  message: string;
  kind: 'INFO' | 'SUCCESS' | 'WARNING' | 'ALERT';
  linkPath: string;
  isRead: boolean;
  createdAt: string;
}

export interface Room {
  id: string;
  roomNumber: string;
  floor: number;
  roomType: 'SINGLE' | 'DOUBLE' | 'TRIPLE';
  capacity: number;
  status: 'AVAILABLE' | 'FULL' | 'MAINTENANCE';
  amenities: string[];
  occupants?: Array<{ id: string; fullName: string; rollNumber: string; department?: string }>;
  occupancyCount?: number;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  details: string;
  createdAt: string;
}
