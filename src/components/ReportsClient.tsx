"use client";

import { useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { exportToCsv, exportToExcel, exportToPdf, type ReportRow } from "@/lib/exporters";
import { formatIstTime, formatMinutes, getTodayIstDate } from "@/lib/timezone";
import type { Department } from "@/types/database";

export function ReportsClient({ departments }: { departments: Department[] }) {
  const today = getTodayIstDate();
  const monthStart = today.slice(0, 8) + "01";

  const [reportType, setReportType] = useState("monthly");
  const [fromDate, setFromDate] = useState(monthStart);
  const [toDate, setToDate] = useState(today);
  const [deptId, setDeptId] = useState("");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(false);

  async function generateReport() {
    setLoading(true);
    try {
      const supabase = createClient();
      let query = supabase
        .from("attendance")
        .select("*, profiles!inner(employee_code, full_name, department_id, departments(name))")
        .gte("work_date", fromDate)
        .lte("work_date", toDate)
        .order("work_date", { ascending: false });

      if (deptId) query = query.eq("profiles.department_id", deptId);
      if (reportType === "late") query = query.gt("late_mins", 0);
      if (reportType === "early_departure") query = query.gt("early_departure_mins", 0);
      if (reportType === "overtime") query = query.gt("overtime_mins", 0);
      if (reportType === "missing_checkout") query = query.eq("status", "missing_checkout");

      const { data } = await query;
      const formatted: ReportRow[] = (data || []).map((r: any) => ({
        Date: r.work_date,
        "Employee Code": r.profiles?.employee_code || "-",
        "Employee Name": r.profiles?.full_name || "-",
        Department: r.profiles?.departments?.name || "-",
        "Check In (IST)": formatIstTime(r.first_check_in),
        "Check Out (IST)": formatIstTime(r.last_check_out),
        "Work Hours": formatMinutes(r.total_work_mins),
        "Late (mins)": r.late_mins,
        "Early Dep (mins)": r.early_departure_mins,
        "Overtime (mins)": r.overtime_mins,
        Status: r.status,
      }));
      setRows(formatted);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 grid md:grid-cols-5 gap-4 items-end">
        <div>
          <label className="text-xs font-medium text-slate-500">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          >
            <option value="monthly" className="text-slate-900">Daily / Monthly Summary</option>
            <option value="late" className="text-slate-900">Late Arrivals</option>
            <option value="early_departure" className="text-slate-900">Early Departures</option>
            <option value="overtime" className="text-slate-900">Overtime Report</option>
            <option value="missing_checkout" className="text-slate-900">Missing Check-Outs</option>
          </select>
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">From Date (IST)</label>
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">To Date (IST)</label>
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div>
          <label className="text-xs font-medium text-slate-500">Department</label>
          <select value={deptId} onChange={(e) => setDeptId(e.target.value)} className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm">
            <option value="" className="text-slate-900">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id} className="text-slate-900">{d.name}</option>
            ))}
          </select>
        </div>
        <button onClick={generateReport} disabled={loading} className="py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
          {loading ? "Loading..." : "Run Report"}
        </button>
      </div>

      {rows.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-semibold">{rows.length} attendance records found</div>
            <div className="flex gap-2">
              <button onClick={() => exportToCsv(rows, `attendance-${reportType}-${fromDate}`)} className="px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <Download className="w-3.5 h-3.5" /> CSV
              </button>
              <button onClick={() => exportToExcel(rows, `attendance-${reportType}-${fromDate}`)} className="px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" /> Excel
              </button>
              <button onClick={() => exportToPdf(rows, `Attendance Report (${fromDate} to ${toDate})`, `attendance-${reportType}-${fromDate}`)} className="px-3 py-2 rounded-lg border text-xs font-semibold flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800">
                <FileText className="w-3.5 h-3.5 text-red-600" /> PDF
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs uppercase text-slate-500 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  {Object.keys(rows[0]).map((h) => (
                    <th key={h} className="py-3 px-3 whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {Object.values(r).map((v, j) => (
                      <td key={j} className="py-2.5 px-3 whitespace-nowrap">{String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
