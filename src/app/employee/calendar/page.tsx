import { createClient } from "@/lib/supabase/server";
import { AttendanceCalendar } from "@/components/AttendanceCalendar";
import { getTodayIstDate } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function EmployeeCalendarPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const today = getTodayIstDate();
  const year = Number(today.slice(0, 4));
  const monthIdx = Number(today.slice(5, 7)) - 1;
  const start = `${year}-${String(monthIdx + 1).padStart(2, "0")}-01`;
  const end = `${year}-${String(monthIdx + 1).padStart(2, "0")}-31`;

  const [{ data: records }, { data: holidays }] = await Promise.all([
    supabase.from("attendance").select("*").eq("employee_id", user!.id).gte("work_date", start).lte("work_date", end),
    supabase.from("holidays").select("holiday_date, name").gte("holiday_date", start).lte("holiday_date", end),
  ]);

  const holidayMap = Object.fromEntries((holidays || []).map((h) => [h.holiday_date, h.name]));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Attendance Calendar ({today.slice(0, 7)})</h1>
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-6">
        <AttendanceCalendar year={year} month={monthIdx} records={(records as any) || []} holidayDates={holidayMap} />
      </div>
    </div>
  );
}
