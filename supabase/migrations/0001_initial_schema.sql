-- 0001_initial_schema.sql
-- Normalized schema for AI-Powered Automatic Employee Attendance App (IST / Asia/Kolkata)

create extension if not exists "pgcrypto";
create extension if not exists "vector";

create type user_role as enum ('admin', 'employee');
create type consent_status as enum ('granted', 'withdrawn');
create type enrollment_status as enum ('pending', 'active', 'revoked', 'deleted');
create type attendance_event_type as enum ('check_in', 'check_out', 'break_start', 'break_end');
create type verification_method as enum ('face', 'manual_fallback', 'admin_correction');
create type attendance_status as enum (
  'present', 'late', 'half_day', 'absent', 'on_holiday', 'missing_checkout'
);

-- 1. Departments
create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  code text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Profiles (1:1 with auth.users)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  employee_code text not null unique,
  full_name text not null,
  email text not null unique,
  role user_role not null default 'employee',
  department_id uuid references public.departments(id) on delete set null,
  designation text,
  phone text,
  manual_pin_hash text, -- Optional hashed PIN for non-biometric / fallback kiosk attendance
  is_active boolean not null default true,
  non_biometric_opt_in boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_profiles_department on public.profiles (department_id);
create index idx_profiles_active on public.profiles (is_active);

-- 3. Shifts
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  start_time time not null,
  end_time time not null,
  is_overnight boolean not null default false,
  is_flexible boolean not null default false,
  grace_period_mins int not null default 15 check (grace_period_mins >= 0),
  min_half_day_mins int not null default 240 check (min_half_day_mins > 0),
  min_full_day_mins int not null default 480 check (min_full_day_mins >= min_half_day_mins),
  overtime_after_mins int not null default 540,
  default_break_mins int not null default 0 check (default_break_mins >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Seed a default General Shift (09:30 - 18:30 IST)
insert into public.shifts (name, start_time, end_time, is_overnight, is_flexible, grace_period_mins, min_half_day_mins, min_full_day_mins, overtime_after_mins, default_break_mins)
values ('General Day Shift', '09:30:00', '18:30:00', false, false, 15, 240, 480, 540, 30)
on conflict (name) do nothing;

-- 4. Employee Shift Assignments
create table public.employee_shifts (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  shift_id uuid not null references public.shifts(id) on delete restrict,
  effective_from date not null default ((now() at time zone 'Asia/Kolkata')::date),
  effective_to date,
  created_at timestamptz not null default now(),
  constraint valid_shift_dates check (effective_to is null or effective_to >= effective_from)
);
create index idx_employee_shifts_lookup on public.employee_shifts (employee_id, effective_from desc);

-- 5. Biometric Consents
create table public.biometric_consents (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  consent_version text not null default 'v1.0',
  status consent_status not null default 'granted',
  consented_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  recorded_by uuid references public.profiles(id) on delete set null,
  notes text,
  created_at timestamptz not null default now()
);
create index idx_biometric_consents_employee on public.biometric_consents (employee_id, consented_at desc);

-- 6. Face Profiles (Service Role ONLY - zero client access)
create table public.face_profiles (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null unique references public.profiles(id) on delete cascade,
  consent_id uuid not null references public.biometric_consents(id) on delete restrict,
  embedding vector(512),
  external_template_ref text,
  model_version text not null default 'insightface-buffalo_l',
  sample_count int not null default 1,
  status enrollment_status not null default 'active',
  enrolled_by uuid references public.profiles(id) on delete set null,
  retention_expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_face_profiles_embedding on public.face_profiles
  using hnsw (embedding vector_cosine_ops) where status = 'active';

-- 7. Authorized Kiosk Devices
create table public.kiosk_devices (
  id uuid primary key default gen_random_uuid(),
  device_name text not null,
  location text not null,
  device_token_hash text not null unique,
  is_active boolean not null default true,
  last_heartbeat_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Attendance Events (Immutable verified check-in/out/break logs)
create table public.attendance_events (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  kiosk_device_id uuid references public.kiosk_devices(id) on delete set null,
  work_date date not null,
  event_type attendance_event_type not null,
  event_timestamp timestamptz not null default now(),
  verification_method verification_method not null default 'face',
  confidence_score numeric(5,4),
  liveness_passed boolean,
  fallback_reason text,
  created_at timestamptz not null default now()
);
create index idx_attendance_events_emp_time on public.attendance_events (employee_id, event_timestamp desc);
create index idx_attendance_events_work_date on public.attendance_events (work_date, employee_id);

-- 9. Daily Attendance Summaries
create table public.attendance (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.profiles(id) on delete cascade,
  work_date date not null,
  shift_id uuid references public.shifts(id) on delete set null,
  first_check_in timestamptz,
  last_check_out timestamptz,
  total_work_mins int not null default 0,
  total_break_mins int not null default 0,
  late_mins int not null default 0,
  early_departure_mins int not null default 0,
  overtime_mins int not null default 0,
  status attendance_status not null default 'absent',
  needs_admin_review boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (employee_id, work_date)
);
create index idx_attendance_date_status on public.attendance (work_date desc, status);
create index idx_attendance_emp_date on public.attendance (employee_id, work_date desc);

-- 10. Holidays
create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  holiday_date date not null unique,
  name text not null,
  is_optional boolean not null default false,
  created_at timestamptz not null default now()
);

-- 11. Attendance Corrections
create table public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  employee_id uuid not null references public.profiles(id) on delete cascade,
  old_values jsonb not null,
  new_values jsonb not null,
  reason text not null check (length(trim(reason)) >= 5),
  corrected_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
create index idx_attendance_corrections_att on public.attendance_corrections (attendance_id, created_at desc);

-- 12. Audit Logs
create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);
create index idx_audit_logs_created on public.audit_logs (created_at desc);

-- 13. Application Settings (Singleton)
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  company_name text not null default 'Acme Workforce Pvt. Ltd.',
  logo_url text,
  timezone text not null default 'Asia/Kolkata',
  working_days int[] not null default '{1,2,3,4,5}',
  recognition_threshold numeric(4,3) not null default 0.620,
  duplicate_cooldown_secs int not null default 120,
  biometric_retention_days int not null default 365,
  kiosk_confirmation_secs int not null default 4,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (id) values (1) on conflict do nothing;

-- Safe view for Admin UI to check enrollment status WITHOUT ever exposing embeddings
create or replace view public.employee_enrollment_status as
select
  p.id as employee_id,
  p.employee_code,
  p.full_name,
  p.email,
  p.is_active,
  p.non_biometric_opt_in,
  fp.status as face_status,
  fp.model_version,
  fp.sample_count,
  fp.retention_expires_at,
  fp.updated_at as enrolled_at,
  bc.status as consent_status,
  bc.consent_version,
  bc.consented_at,
  bc.withdrawn_at
from public.profiles p
left join public.face_profiles fp on fp.employee_id = p.id
left join lateral (
  select status, consent_version, consented_at, withdrawn_at
  from public.biometric_consents
  where employee_id = p.id
  order by consented_at desc
  limit 1
) bc on true;
