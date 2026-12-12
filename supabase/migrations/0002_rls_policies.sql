-- 0002_rls_policies.sql
-- Strict Row Level Security policies across all tables

create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.employee_shifts enable row level security;
alter table public.biometric_consents enable row level security;
alter table public.face_profiles enable row level security;
alter table public.kiosk_devices enable row level security;
alter table public.attendance_events enable row level security;
alter table public.attendance enable row level security;
alter table public.holidays enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.audit_logs enable row level security;
alter table public.app_settings enable row level security;

-- PROFILES
create policy "profiles_select_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- FACE_PROFILES: NO policies for anon or authenticated!
-- Embeddings are strictly restricted to service_role Edge Functions.
revoke all on public.face_profiles from anon, authenticated;

-- BIOMETRIC_CONSENTS
create policy "consents_select_own_or_admin" on public.biometric_consents
  for select using (employee_id = auth.uid() or public.is_admin());
create policy "consents_admin_all" on public.biometric_consents
  for all using (public.is_admin()) with check (public.is_admin());

-- ATTENDANCE (Employees strictly read-only on own records)
create policy "attendance_select_own_or_admin" on public.attendance
  for select using (employee_id = auth.uid() or public.is_admin());
create policy "attendance_admin_all" on public.attendance
  for all using (public.is_admin()) with check (public.is_admin());

-- ATTENDANCE_EVENTS (Employees strictly read-only on own records)
create policy "events_select_own_or_admin" on public.attendance_events
  for select using (employee_id = auth.uid() or public.is_admin());
create policy "events_admin_insert" on public.attendance_events
  for insert with check (public.is_admin());

-- REFERENCE TABLES
create policy "departments_read_auth" on public.departments for select to authenticated using (true);
create policy "departments_admin_all" on public.departments for all using (public.is_admin()) with check (public.is_admin());

create policy "shifts_read_auth" on public.shifts for select to authenticated using (true);
create policy "shifts_admin_all" on public.shifts for all using (public.is_admin()) with check (public.is_admin());

create policy "emp_shifts_select" on public.employee_shifts
  for select using (employee_id = auth.uid() or public.is_admin());
create policy "emp_shifts_admin_all" on public.employee_shifts
  for all using (public.is_admin()) with check (public.is_admin());

create policy "holidays_read_auth" on public.holidays for select to authenticated using (true);
create policy "holidays_admin_all" on public.holidays for all using (public.is_admin()) with check (public.is_admin());

create policy "settings_read_public_branding" on public.app_settings for select to anon, authenticated using (true);
create policy "settings_admin_all" on public.app_settings for all using (public.is_admin()) with check (public.is_admin());

-- ADMIN-ONLY TABLES
create policy "kiosks_admin_only" on public.kiosk_devices for all using (public.is_admin()) with check (public.is_admin());
create policy "corrections_admin_only" on public.attendance_corrections for all using (public.is_admin()) with check (public.is_admin());
create policy "audit_logs_admin_read" on public.audit_logs for select using (public.is_admin());
create policy "audit_logs_admin_insert" on public.audit_logs for insert with check (public.is_admin());

-- Secure access to enrollment status view (admins only)
create or replace function public.get_employee_enrollment_statuses()
returns setof public.employee_enrollment_status
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Admin access required';
  end if;
  return query select * from public.employee_enrollment_status order by employee_code;
end;
$$;
