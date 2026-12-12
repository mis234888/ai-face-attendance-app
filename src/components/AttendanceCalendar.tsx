"use client";

import type { AttendanceRecord } from "@/types/database";
import { formatIstTime, formatMinutes } from "@/lib/timezone";

const STATUS_COLORS: Record<string, string> = {
  present: "bg-emerald-100 border-emerald-300 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200",
  late: "bg-amber-100 border-amber-300 text-amber-900 dark:bg-amber-950/60 dark:border-amber-800 dark:text-amber-200",
  half_day: "bg-orange-100 border-orange-300 text-orange-900 dark:bg-orange-950/60 dark:border-orange-800 dark:text-orange-200",
  absent: "bg-red-100 border-red-300 text-red-900 dark:bg-red-950/60 dark:border-red-800 dark:text-red-200",
  missing_checkout: "bg-purple-100 border-purple-300 text-purple-900 dark:bg-purple-950/60 dark:border-purple-800 dark:text-purple-200",
  on_holiday: "bg-sky-100 border-sky-300 text-sky-900 dark:bg-sky-950/60 dark:border-sky-800 dark:text-sky-200",
};

export function AttendanceCalendar({
  year,
  month,
  records,
  holidayDates,
}: {
  year: number;
  month: number; // 0-indexed
  records: AttendanceRecord[];
  holidayDates: Record<string, string>;
}) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const byDate = new Map(records.map((r) => [r.work_date, r]));

  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3 text-xs">
        {Object.entries(STATUS_COLORS).map(([k, cls]) => (
          <span key={k} className={`px-2.5 py-1 rounded-full border capitalize ${cls}`}>
            {k.replace("_", " ")}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-slate-500">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="py-2">{d}</div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-2">
        {cells.map((day, idx) => {
          if (!day) return <div key={idx} className="h-24 rounded-xl bg-slate-100/50 dark:bg-slate-900/40" />;
          const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const rec = byDate.get(dateKey);
          const holidayName = holidayDates[dateKey];
          const status = rec?.status || (holidayName ? "on_holiday" : "");
          const colorClass = status ? STATUS_COLORS[status] : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800";

          return (
            <div key={dateKey} className={`h-24 p-2 rounded-xl border flex flex-col justify-between text-left ${colorClass}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{day}</span>
                {rec && <span className="text-[10px] font-semibold uppercase">{rec.status.replace("_", " ")}</span>}
              </div>
              {rec ? (
                <div className="text-[10px] space-y-0.5 leading-tight">
                  <div>In: {formatIstTime(rec.first_check_in)}</div>
                  <div>Out: {formatIstTime(rec.last_check_out)}</div>
                  <div className="font-semibold">{formatMinutes(rec.total_work_mins)}</div>
                </div>
              ) : holidayName ? (
                <div className="text-[10px] font-medium truncate">{holidayName}</div>
              ) : (
                <div className="text-[10px] text-slate-400">--</div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
