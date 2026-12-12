import { createClient } from "@/lib/supabase/server";
import { formatIstTime, formatMinutes, getTodayIstDate } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const supabase = await createClient();
  const today = getTodayIstDate();

  const [{ data: employees }, { data: todayAttendance }, { data: departments }] = await Promise.all([
    supabase.from("profiles").select("id, department_id").eq("is_active", true),
    supabase
      .from("attendance")
      .select("*, profiles(employee_code, full_name, department_id, departments(name))")
      .eq("work_date", today)
      .order("first_check_in", { ascending: false }),
    supabase.from("departments").select("id, name"),
  ]);

  const totalEmployees = employees?.length || 0;
  const rows = todayAttendance || [];
  const presentCount = rows.filter((r) => ["present", "late", "half_day"].includes(r.status)).length;
  const lateCount = rows.filter((r) => r.late_mins > 0).length;
  const workingNow = rows.filter((r) => r.first_check_in && !r.last_check_out).length;
  const checkedOut = rows.filter((r) => r.last_check_out).length;
  const absentCount = Math.max(0, totalEmployees - presentCount);
  const totalMins = rows.reduce((acc, r) => acc + (r.total_work_mins || 0), 0);

  const kpis = [
    { label: "Total Active Employees", value: totalEmployees },
    { label: "Present Today", value: presentCount },
    { label: "Absent Today", value: absentCount },
    { label: "Late Arrivals", value: lateCount },
    { label: "Currently Working", value: workingNow },
    { label: "Checked Out", value: checkedOut },
    { label: "Total Work Hours", value: formatMinutes(totalMins) },
  ];

  // Department Summary
  const deptSummary = (departments || []).map((d) => {
    const deptTotal = (employees || []).filter((e) => e.department_id === d.id).length;
    const deptPresent = rows.filter((r: any) => r.profiles?.department_id === d.id && r.first_check_in).length;
    return { name: d.name, total: deptTotal, present: deptPresent };
  });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold">Admin Dashboard</h1>
        <p className="text-sm text-slate-500">Live attendance overview for {today} (Asia/Kolkata)</p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <div className="text-xs text-slate-500">{k.label}</div>
            <div className="mt-2 text-2xl font-bold">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Department Summary */}
      {deptSummary.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="font-semibold">Department Attendance Summary</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {deptSummary.map((d) => {
              const pct = d.total > 0 ? Math.round((d.present / d.total) * 100) : 0;
              return (
                <div key={d.name} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex justify-between text-sm font-medium">
                    <span>{d.name}</span>
                    <span>{d.present}/{d.total}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Live Attendance Table */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 className="font-semibold">Today&apos;s Live Attendance</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-3">Employee</th>
                <th className="py-3 px-3">Department</th>
                <th className="py-3 px-3">Check In (IST)</th>
                <th className="py-3 px-3">Check Out (IST)</th>
                <th className="py-3 px-3">Hours</th>
                <th className="py-3 px-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr><td colSpan={6} className="py-8 text-center text-slate-500">No attendance events recorded today yet.</td></tr>
              ) : (
                rows.map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-3 px-3 font-medium">
                      {r.profiles?.full_name} <span className="text-xs text-slate-500">({r.profiles?.employee_code})</span>
                    </td>
                    <td className="py-3 px-3">{r.profiles?.departments?.name || "--"}</td>
                    <td className="py-3 px-3">{formatIstTime(r.first_check_in)}</td>
                    <td className="py-3 px-3">{formatIstTime(r.last_check_out)}</td>
                    <td className="py-3 px-3">{formatMinutes(r.total_work_mins)}</td>
                    <td className="py-3 px-3">
                      <span className="px-2.5 py-1 rounded-full text-xs font-medium capitalize bg-slate-100 dark:bg-slate-800">
                        {r.status.replace("_", " ")}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
