export type UserRole = "admin" | "employee";
export type AttendanceStatus =
  | "present"
  | "late"
  | "half_day"
  | "absent"
  | "on_holiday"
  | "missing_checkout";

export interface Department {
  id: string;
  name: string;
  code: string | null;
  created_at: string;
}

export interface Profile {
  id: string;
  employee_code: string;
  full_name: string;
  email: string;
  role: UserRole;
  department_id: string | null;
  designation: string | null;
  phone: string | null;
  is_active: boolean;
  non_biometric_opt_in: boolean;
  created_at: string;
  departments?: { name: string } | null;
}

export interface Shift {
  id: string;
  name: string;
  start_time: string;
  end_time: string;
  is_overnight: boolean;
  is_flexible: boolean;
  grace_period_mins: number;
  min_half_day_mins: number;
  min_full_day_mins: number;
  overtime_after_mins: number;
  default_break_mins: number;
}

export interface AttendanceRecord {
  id: string;
  employee_id: string;
  work_date: string;
  shift_id: string | null;
  first_check_in: string | null;
  last_check_out: string | null;
  total_work_mins: number;
  total_break_mins: number;
  late_mins: number;
  early_departure_mins: number;
  overtime_mins: number;
  status: AttendanceStatus;
  needs_admin_review: boolean;
  profiles?: {
    employee_code: string;
    full_name: string;
    department_id: string | null;
    departments?: { name: string } | null;
  } | null;
  shifts?: { name: string } | null;
}

export interface AppSettings {
  id: number;
  company_name: string;
  logo_url: string | null;
  timezone: string;
  working_days: number[];
  recognition_threshold: number;
  duplicate_cooldown_secs: number;
  biometric_retention_days: number;
  kiosk_confirmation_secs: number;
}

export interface EmployeeEnrollmentStatus {
  employee_id: string;
  employee_code: string;
  full_name: string;
  email: string;
  is_active: boolean;
  non_biometric_opt_in: boolean;
  face_status: string | null;
  model_version: string | null;
  sample_count: number | null;
  retention_expires_at: string | null;
  enrolled_at: string | null;
  consent_status: string | null;
  consent_version: string | null;
  consented_at: string | null;
  withdrawn_at: string | null;
}
