-- 0003_functions_and_attendance_engine.sql
-- Vector matching, shift-aware IST attendance calculation, and admin correction RPCs

-- 1. Match 512-dim face embedding (ONLY callable by service_role)
create or replace function public.match_face_embedding(
  query_embedding vector(512),
  match_threshold float default 0.62,
  match_count int default 2
)
returns table (
  employee_id uuid,
  employee_code text,
  full_name text,
  similarity float
)
language sql
security definer
set search_path = public
as $$
  select
    p.id as employee_id,
    p.employee_code,
    p.full_name,
    (1 - (fp.embedding <=> query_embedding))::float as similarity
  from public.face_profiles fp
  join public.profiles p on p.id = fp.employee_id
  join public.biometric_consents bc on bc.id = fp.consent_id
  where fp.status = 'active'
    and p.is_active = true
    and bc.status = 'granted'
    and (fp.retention_expires_at is null or fp.retention_expires_at > now())
    and (1 - (fp.embedding <=> query_embedding)) >= match_threshold
  order by fp.embedding <=> query_embedding asc
  limit match_count;
$$;
revoke execute on function public.match_face_embedding(vector, float, int) from anon, authenticated;

-- 2. Resolve assigned shift for an employee on a given IST work_date
create or replace function public.get_employee_shift(
  p_employee_id uuid,
  p_work_date date
)
returns public.shifts
language sql
stable
set search_path = public
as $$
  select s.*
  from public.employee_shifts es
  join public.shifts s on s.id = es.shift_id
  where es.employee_id = p_employee_id
    and es.effective_from <= p_work_date
    and (es.effective_to is null or es.effective_to >= p_work_date)
  order by es.effective_from desc
  limit 1;
$$;

-- 3. Recalculate Daily Attendance Summary from verified attendance_events (Asia/Kolkata)
create or replace function public.recalculate_daily_attendance(
  p_employee_id uuid,
  p_work_date date
)
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_shift public.shifts;
  v_ev record;
  v_open_in timestamptz := null;
  v_open_break timestamptz := null;
  v_first_in timestamptz := null;
  v_last_out timestamptz := null;
  v_gross_mins int := 0;
  v_break_mins int := 0;
  v_net_mins int := 0;
  v_late_mins int := 0;
  v_early_mins int := 0;
  v_ot_mins int := 0;
  v_status attendance_status := 'absent';
  v_needs_review boolean := false;
  v_shift_start_ts timestamptz;
  v_shift_end_ts timestamptz;
  v_is_holiday boolean := false;
  v_result public.attendance;
begin
  -- Find employee shift (or fallback to first shift)
  select * into v_shift from public.get_employee_shift(p_employee_id, p_work_date);
  if v_shift.id is null then
    select * into v_shift from public.shifts order by created_at asc limit 1;
  end if;

  select exists(select 1 from public.holidays where holiday_date = p_work_date and is_optional = false)
  into v_is_holiday;

  -- Walk events chronologically
  for v_ev in
    select * from public.attendance_events
    where employee_id = p_employee_id and work_date = p_work_date
    order by event_timestamp asc
  loop
    if v_ev.event_type = 'check_in' then
      if v_first_in is null then
        v_first_in := v_ev.event_timestamp;
      end if;
      if v_open_in is null then
        v_open_in := v_ev.event_timestamp;
      end if;
    elsif v_ev.event_type = 'break_start' then
      if v_open_break is null then
        v_open_break := v_ev.event_timestamp;
      end if;
    elsif v_ev.event_type = 'break_end' then
      if v_open_break is not null then
        v_break_mins := v_break_mins + greatest(0, floor(extract(epoch from (v_ev.event_timestamp - v_open_break)) / 60)::int);
        v_open_break := null;
      end if;
    elsif v_ev.event_type = 'check_out' then
      v_last_out := v_ev.event_timestamp;
      if v_open_in is not null then
        v_gross_mins := v_gross_mins + greatest(0, floor(extract(epoch from (v_ev.event_timestamp - v_open_in)) / 60)::int);
        v_open_in := null;
      end if;
    end if;
  end loop;

  -- Apply default break deduction only if full session worked and no explicit breaks logged
  if v_break_mins = 0 and v_gross_mins >= coalesce(v_shift.min_full_day_mins, 480) and coalesce(v_shift.default_break_mins, 0) > 0 then
    v_break_mins := v_shift.default_break_mins;
  end if;
  v_net_mins := greatest(0, v_gross_mins - v_break_mins);

  -- Compute shift boundaries in Asia/Kolkata
  if v_shift.id is not null and v_first_in is not null then
    v_shift_start_ts := ((p_work_date::text || ' ' || v_shift.start_time::text)::timestamp at time zone 'Asia/Kolkata');
    if v_shift.is_overnight then
      v_shift_end_ts := (((p_work_date + 1)::text || ' ' || v_shift.end_time::text)::timestamp at time zone 'Asia/Kolkata');
    else
      v_shift_end_ts := ((p_work_date::text || ' ' || v_shift.end_time::text)::timestamp at time zone 'Asia/Kolkata');
    end if;

    if not v_shift.is_flexible then
      if v_first_in > (v_shift_start_ts + make_interval(mins => v_shift.grace_period_mins)) then
        v_late_mins := greatest(0, floor(extract(epoch from (v_first_in - v_shift_start_ts)) / 60)::int);
      end if;
      if v_last_out is not null and v_open_in is null and v_last_out < v_shift_end_ts then
        v_early_mins := greatest(0, floor(extract(epoch from (v_shift_end_ts - v_last_out)) / 60)::int);
      end if;
    end if;

    if v_net_mins > v_shift.overtime_after_mins then
      v_ot_mins := v_net_mins - v_shift.overtime_after_mins;
    end if;
  end if;

  -- Determine attendance status
  if v_first_in is null then
    v_status := case when v_is_holiday then 'on_holiday' else 'absent' end;
  elsif v_open_in is not null then
    -- Still clocked in (or missing checkout if checked later by sweep)
    v_status := case when v_late_mins > 0 then 'late' else 'present' end;
  else
    if v_net_mins < coalesce(v_shift.min_half_day_mins, 240) then
      v_status := 'half_day';
      v_needs_review := true;
    elsif v_net_mins < coalesce(v_shift.min_full_day_mins, 480) then
      v_status := 'half_day';
    elsif v_late_mins > 0 then
      v_status := 'late';
    else
      v_status := 'present';
    end if;
  end if;

  insert into public.attendance (
    employee_id, work_date, shift_id, first_check_in, last_check_out,
    total_work_mins, total_break_mins, late_mins, early_departure_mins,
    overtime_mins, status, needs_admin_review, updated_at
  )
  values (
    p_employee_id, p_work_date, v_shift.id, v_first_in, v_last_out,
    v_net_mins, v_break_mins, v_late_mins, v_early_mins,
    v_ot_mins, v_status, v_needs_review, now()
  )
  on conflict (employee_id, work_date)
  do update set
    shift_id = excluded.shift_id,
    first_check_in = excluded.first_check_in,
    last_check_out = excluded.last_check_out,
    total_work_mins = excluded.total_work_mins,
    total_break_mins = excluded.total_break_mins,
    late_mins = excluded.late_mins,
    early_departure_mins = excluded.early_departure_mins,
    overtime_mins = excluded.overtime_mins,
    status = excluded.status,
    needs_admin_review = excluded.needs_admin_review,
    updated_at = now()
  returning * into v_result;

  return v_result;
end;
$$;

-- 4. Atomic Admin Attendance Correction with mandatory reason & audit trail
create or replace function public.admin_correct_attendance(
  p_attendance_id uuid,
  p_first_check_in timestamptz,
  p_last_check_out timestamptz,
  p_status attendance_status,
  p_total_work_mins int,
  p_reason text
)
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old public.attendance;
  v_new public.attendance;
begin
  if not public.is_admin() then
    raise exception 'Forbidden: Only administrators can correct attendance';
  end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then
    raise exception 'Correction reason must be at least 5 characters';
  end if;

  select * into v_old from public.attendance where id = p_attendance_id for update;
  if not found then
    raise exception 'Attendance record not found';
  end if;

  update public.attendance
  set
    first_check_in = p_first_check_in,
    last_check_out = p_last_check_out,
    status = p_status,
    total_work_mins = greatest(0, p_total_work_mins),
    needs_admin_review = false,
    updated_at = now()
  where id = p_attendance_id
  returning * into v_new;

  insert into public.attendance_corrections (
    attendance_id, employee_id, old_values, new_values, reason, corrected_by
  ) values (
    p_attendance_id, v_old.employee_id, to_jsonb(v_old), to_jsonb(v_new), trim(p_reason), auth.uid()
  );

  insert into public.audit_logs (actor_id, action, entity_type, entity_id, old_data, new_data)
  values (auth.uid(), 'attendance_corrected', 'attendance', p_attendance_id, to_jsonb(v_old), to_jsonb(v_new));

  return v_new;
end;
$$;

-- 5. Flag Missing Checkouts (callable by scheduled Edge Function / pg_cron)
create or replace function public.sweep_missing_checkouts()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_count int := 0;
begin
  update public.attendance
  set
    status = 'missing_checkout',
    needs_admin_review = true,
    updated_at = now()
  where work_date < v_today_ist
    and first_check_in is not null
    and last_check_out is null
    and status in ('present', 'late');

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
