"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Shift } from "@/types/database";

export default function AdminShiftsPage() {
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [form, setForm] = useState({
    name: "",
    start_time: "09:30",
    end_time: "18:30",
    is_overnight: false,
    is_flexible: false,
    grace_period_mins: 15,
    min_half_day_mins: 240,
    min_full_day_mins: 480,
    overtime_after_mins: 540,
    default_break_mins: 30,
  });

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from("shifts").select("*").order("name");
    setShifts(data || []);
  }
  useEffect(() => { load(); }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("shifts").insert(form);
    setForm({ ...form, name: "" });
    load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Shifts & Attendance Rules</h1>
      <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <input required placeholder="Shift Name (Night Shift)" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <input type="number" placeholder="Grace mins" value={form.grace_period_mins} onChange={(e) => setForm({ ...form, grace_period_mins: Number(e.target.value) })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={form.is_overnight} onChange={(e) => setForm({ ...form, is_overnight: e.target.checked })} /> Overnight Shift</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={form.is_flexible} onChange={(e) => setForm({ ...form, is_flexible: e.target.checked })} /> Flexible Shift</label>
        <button className="lg:col-span-2 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold">Add Shift</button>
      </form>

      <div className="grid md:grid-cols-2 gap-4">
        {shifts.map((s) => (
          <div key={s.id} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5 space-y-1">
            <div className="font-semibold">{s.name}</div>
            <div className="text-sm text-slate-600 dark:text-slate-300">{s.start_time} &ndash; {s.end_time} IST {s.is_overnight ? "(Overnight)" : ""} {s.is_flexible ? "(Flexible)" : ""}</div>
            <div className="text-xs text-slate-500">Grace: {s.grace_period_mins}m &bull; Half Day: {s.min_half_day_mins}m &bull; Full Day: {s.min_full_day_mins}m &bull; OT after: {s.overtime_after_mins}m</div>
          </div>
        ))}
      </div>
    </div>
  );
}
