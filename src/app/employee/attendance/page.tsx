import { createClient } from "@/lib/supabase/server";
import { formatIstTime, formatMinutes } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function EmployeeAttendanceHistoryPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: records } = await supabase
    .from("attendance")
    .select("*")
    .eq("employee_id", user!.id)
    .order("work_date", { ascending: false })
    .limit(60);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">My Attendance History</h1>
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-500 border-b dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Check In (IST)</th>
              <th className="py-3 px-4">Check Out (IST)</th>
              <th className="py-3 px-4">Working Hours</th>
              <th className="py-3 px-4">Late</th>
              <th className="py-3 px-4">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y dark:divide-slate-800">
            {(records || []).map((r) => (
              <tr key={r.id}>
                <td className="py-3 px-4">{r.work_date}</td>
                <td className="py-3 px-4">{formatIstTime(r.first_check_in)}</td>
                <td className="py-3 px-4">{formatIstTime(r.last_check_out)}</td>
                <td className="py-3 px-4">{formatMinutes(r.total_work_mins)}</td>
                <td className="py-3 px-4">{r.late_mins > 0 ? `${r.late_mins}m` : "--"}</td>
                <td className="py-3 px-4 capitalize">{r.status.replace("_", " ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
