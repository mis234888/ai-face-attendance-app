import { createClient } from "@/lib/supabase/server";
import { formatIstTime, formatMinutes, getTodayIstDate } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function EmployeeDashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const today = getTodayIstDate();
  const monthStart = today.slice(0, 8) + "01";

  const [{ data: todayRec }, { data: monthRecs }] = await Promise.all([
    supabase.from("attendance").select("*").eq("employee_id", user!.id).eq("work_date", today).maybeSingle(),
    supabase.from("attendance").select("*").eq("employee_id", user!.id).gte("work_date", monthStart).lte("work_date", today),
  ]);

  const rows = monthRecs || [];
  const presentDays = rows.filter((r) => ["present", "late", "half_day"].includes(r.status)).length;
  const lateDays = rows.filter((r) => r.late_mins > 0).length;
  const absentDays = rows.filter((r) => r.status === "absent").length;
  const pct = rows.length > 0 ? Math.round((presentDays / rows.length) * 100) : 0;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">My Attendance Dashboard</h1>
        <p className="text-sm text-slate-500">Read-only view of your attendance in Asia/Kolkata (IST)</p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Today&apos;s Status</div>
          <div className="mt-2 text-2xl font-bold capitalize">{todayRec?.status?.replace("_", " ") || "Not Checked In"}</div>
          <div className="text-xs text-slate-500 mt-1">In: {formatIstTime(todayRec?.first_check_in)} &bull; Out: {formatIstTime(todayRec?.last_check_out)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Today&apos;s Working Hours</div>
          <div className="mt-2 text-2xl font-bold">{formatMinutes(todayRec?.total_work_mins)}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-500">This Month (Present / Late / Absent)</div>
          <div className="mt-2 text-2xl font-bold">{presentDays} / {lateDays} / {absentDays}</div>
        </div>
        <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5">
          <div className="text-xs text-slate-500">Monthly Attendance %</div>
          <div className="mt-2 text-2xl font-bold">{pct}%</div>
        </div>
      </div>
    </div>
  );
}
