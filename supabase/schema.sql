-- =============================================================================
-- NIVASA — Smart Hostel Management & Student Living Platform
-- Production-ready PostgreSQL schema for Supabase (Multi-Hostel Ready)
-- Run this inside the Supabase SQL Editor to provision all tables & indexes.
-- =============================================================================

create extension if not exists "pgcrypto";

-- ---------- ENUMS ----------
create type user_role as enum (
  'STUDENT',
  'WARDEN',
  'MESS_MANAGER',
  'SECURITY_GUARD',
  'MAINTENANCE_STAFF',
  'SUPER_ADMIN'
);

create type complaint_status as enum ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED');
create type complaint_priority as enum ('LOW', 'MEDIUM', 'HIGH', 'URGENT');
create type outpass_status as enum ('PENDING', 'APPROVED', 'REJECTED', 'EXPIRED', 'CHECKED_OUT', 'RETURNED');
create type fee_status as enum ('PAID', 'PENDING', 'OVERDUE', 'PARTIAL');
create type gate_action as enum ('EXIT', 'ENTRY', 'FLAGGED');
create type lost_found_type as enum ('LOST', 'FOUND');

-- ---------- HOSTELS (Multi-hostel ready) ----------
create table hostels (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  block_label text not null default 'Block A',
  campus text not null,
  total_floors integer not null default 4,
  capacity integer not null default 200,
  curfew_time time not null default '22:30:00',
  created_at timestamptz not null default now()
);

-- ---------- ROOMS ----------
create table rooms (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  room_number text not null,
  floor integer not null,
  room_type text not null check (room_type in ('SINGLE', 'DOUBLE', 'TRIPLE')),
  capacity integer not null,
  status text not null default 'AVAILABLE' check (status in ('AVAILABLE', 'FULL', 'MAINTENANCE')),
  amenities text[] not null default array['Wi-Fi', 'Study Desk', 'Wardrobe'],
  unique (hostel_id, room_number)
);

-- ---------- USERS ----------
create table users (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete restrict,
  roll_number text unique not null, -- Roll number for students, Employee ID for staff
  full_name text not null,
  email text unique not null,
  phone text not null,
  password_hash text not null,
  role user_role not null,
  room_id uuid references rooms(id) on delete set null,
  department text,
  year_of_study text,
  guardian_name text,
  guardian_phone text,
  avatar_initials text not null,
  face_descriptor double precision[], -- 128-d FaceNet embedding for biometric gate entry
  face_enrolled_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index idx_users_hostel_role on users(hostel_id, role);
create index idx_users_roll_number on users(roll_number);

-- ---------- FEES & PAYMENTS ----------
create table fee_records (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  title text not null,
  category text not null check (category in ('HOSTEL_RENT', 'MESS_FEE', 'CAUTION_DEPOSIT', 'ELECTRICITY', 'OTHER')),
  semester text not null,
  amount numeric(10, 2) not null check (amount > 0),
  due_date date not null,
  status fee_status not null default 'PENDING',
  created_at timestamptz not null default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  fee_record_id uuid not null references fee_records(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  amount numeric(10, 2) not null,
  provider text not null default 'RAZORPAY_TEST',
  provider_order_id text not null,
  provider_payment_id text not null,
  receipt_number text unique not null,
  paid_at timestamptz not null default now()
);

-- ---------- MESS MENUS, ANNOUNCEMENTS & FEEDBACK ----------
create table mess_menus (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  day_of_week text not null check (day_of_week in ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday')),
  breakfast text not null,
  lunch text not null,
  snacks text not null,
  dinner text not null,
  updated_by uuid references users(id),
  updated_at timestamptz not null default now(),
  unique (hostel_id, day_of_week)
);

create table mess_announcements (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  title text not null,
  message text not null,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

create table mess_feedback (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  meal_type text not null check (meal_type in ('BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER')),
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  created_at timestamptz not null default now()
);

-- ---------- COMPLAINTS & MAINTENANCE ----------
create table complaints (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  room_number text not null,
  category text not null check (category in ('ELECTRICAL', 'PLUMBING', 'FURNITURE', 'WIFI', 'CLEANING', 'MESS', 'SECURITY', 'OTHER')),
  priority complaint_priority not null default 'MEDIUM',
  title text not null,
  description text not null,
  status complaint_status not null default 'OPEN',
  assigned_to uuid references users(id) on delete set null,
  resolution_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_complaints_hostel_status on complaints(hostel_id, status);

-- ---------- OUTPASSES ----------
create table outpasses (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  pass_type text not null check (pass_type in ('DAY_OUT', 'WEEKEND', 'HOME_LEAVE', 'MEDICAL', 'EMERGENCY')),
  destination text not null,
  reason text not null,
  leave_from timestamptz not null,
  return_by timestamptz not null,
  status outpass_status not null default 'PENDING',
  reviewed_by uuid references users(id) on delete set null,
  warden_remark text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- QR PASSES & GATE LOGS ----------
create table qr_passes (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  student_id uuid not null references users(id) on delete cascade,
  outpass_id uuid references outpasses(id) on delete set null,
  token_hash text not null,
  pass_code text unique not null,
  purpose text not null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table gate_logs (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  student_id uuid references users(id) on delete set null,
  guard_id uuid not null references users(id) on delete cascade,
  pass_code text,
  action gate_action not null,
  reason text not null,
  gate_name text not null default 'Main Gate',
  created_at timestamptz not null default now()
);

-- ---------- NOTICES ----------
create table notices (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  title text not null,
  content text not null,
  category text not null check (category in ('GENERAL', 'ACADEMIC', 'EVENTS', 'MAINTENANCE', 'URGENT', 'MESS')),
  pinned boolean not null default false,
  created_by uuid references users(id),
  created_at timestamptz not null default now()
);

-- ---------- LOST & FOUND ----------
create table lost_found_items (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  reported_by uuid not null references users(id) on delete cascade,
  item_type lost_found_type not null,
  title text not null,
  category text not null,
  location text not null,
  description text not null,
  contact_info text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLAIMED', 'CLOSED')),
  created_at timestamptz not null default now()
);

-- ---------- NOTIFICATIONS ----------
create table notifications (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  message text not null,
  kind text not null default 'INFO' check (kind in ('INFO', 'SUCCESS', 'WARNING', 'ALERT')),
  link_path text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------- AUDIT LOGS ----------
create table audit_logs (
  id uuid primary key default gen_random_uuid(),
  hostel_id uuid not null references hostels(id) on delete cascade,
  actor_id uuid references users(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details text not null,
  created_at timestamptz not null default now()
);

-- Note: Keep service_role key strictly on the Node.js backend.
-- Enable Row Level Security (RLS) on all tables if exposing PostgREST directly.
