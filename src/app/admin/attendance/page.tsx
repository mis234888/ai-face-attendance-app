"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatIstTime, formatMinutes, getTodayIstDate } from "@/lib/timezone";
import type { AttendanceRecord } from "@/types/database";

export default function AdminAttendanceRecordsPage() {
  const [dateFilter, setDateFilter] = useState(getTodayIstDate());
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [editing, setEditing] = useState<AttendanceRecord | null>(null);
  const [reason, setReason] = useState("");
  const [editStatus, setEditStatus] = useState("present");
  const [editWorkMins, setEditWorkMins] = useState(480);

  async function load() {
    const supabase = createClient();
    let q = supabase
      .from("attendance")
      .select("*, profiles(employee_code, full_name, departments(name))")
      .order("work_date", { ascending: false })
      .limit(100);
    if (dateFilter) q = q.eq("work_date", dateFilter);
    if (statusFilter) q = q.eq("status", statusFilter);
    const { data } = await q;
    setRecords((data as any) || []);
  }

  useEffect(() => { load(); }, [dateFilter, statusFilter]);

  async function saveCorrection(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    const supabase = createClient();
    const { error } = await supabase.rpc("admin_correct_attendance", {
      p_attendance_id: editing.id,
      p_first_check_in: editing.first_check_in,
      p_last_check_out: editing.last_check_out || new Date().toISOString(),
      p_status: editStatus,
      p_total_work_mins: editWorkMins,
      p_reason: reason,
    });
    if (error) alert(error.message);
    else {
      setEditing(null);
      setReason("");
      load();
    }
  }

  const filtered = records.filter((r) =>
    !search ||
    r.profiles?.full_name.toLowerCase().includes(search.toLowerCase()) ||
    r.profiles?.employee_code.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Attendance Records & Corrections</h1>

      <div className="flex flex-wrap gap-3 bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-4">
        <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm">
          <option value="" className="text-slate-900">All Statuses</option>
          {["present", "late", "half_day", "absent", "missing_checkout", "on_holiday"].map((s) => (
            <option key={s} value={s} className="text-slate-900">{s}</option>
          ))}
        </select>
        <input placeholder="Search employee name or code..." value={search} onChange={(e) => setSearch(e.target.value)} className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
      </div>

      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-500 border-b dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Employee</th>
              <th className="py-3 px-4">Check In</th>
              <th className="py-3 px-4">Check Out</th>
              <th className="py-3 px-4">Work Time</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y dark:divide-slate-800">
            {filtered.map((r) => (
              <tr key={r.id}>
                <td className="py-3 px-4">{r.work_date}</td>
                <td className="py-3 px-4 font-medium">{r.profiles?.full_name} ({r.profiles?.employee_code})</td>
                <td className="py-3 px-4">{formatIstTime(r.first_check_in)}</td>
                <td className="py-3 px-4">{formatIstTime(r.last_check_out)}</td>
                <td className="py-3 px-4">{formatMinutes(r.total_work_mins)}</td>
                <td className="py-3 px-4 capitalize">{r.status.replace("_", " ")}</td>
                <td className="py-3 px-4">
                  <button
                    onClick={() => {
                      setEditing(r);
                      setEditStatus(r.status);
                      setEditWorkMins(r.total_work_mins || 480);
                    }}
                    className="text-xs text-blue-600 hover:underline"
                  >
                    Correct
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form onSubmit={saveCorrection} className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4">
            <h2 className="text-lg font-bold">Correct Attendance ({editing.profiles?.full_name})</h2>
            <div className="space-y-1">
              <label className="text-xs font-medium">Corrected Status</label>
              <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm">
                {["present", "late", "half_day", "absent", "missing_checkout"].map((s) => (
                  <option key={s} value={s} className="text-slate-900">{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Total Work Minutes</label>
              <input type="number" value={editWorkMins} onChange={(e) => setEditWorkMins(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium">Mandatory Audit Reason</label>
              <textarea required minLength={5} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Explain why this attendance record is being corrected..." className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-xl border text-sm">Cancel</button>
              <button className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold">Save Audited Correction</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
