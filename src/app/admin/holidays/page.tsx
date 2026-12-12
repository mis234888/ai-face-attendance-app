"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function AdminHolidaysPage() {
  const [holidays, setHolidays] = useState<any[]>([]);
  const [holidayDate, setHolidayDate] = useState("");
  const [name, setName] = useState("");

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from("holidays").select("*").order("holiday_date");
    setHolidays(data || []);
  }
  useEffect(() => { load(); }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("holidays").insert({ holiday_date: holidayDate, name: name.trim() });
    setHolidayDate(""); setName("");
    load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Public & Company Holidays</h1>
      <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5 flex flex-wrap gap-3">
        <input required type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Holiday Name (e.g. Republic Day)" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <button className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold">Add Holiday</button>
      </form>
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl divide-y dark:divide-slate-800">
        {holidays.map((h) => (
          <div key={h.id} className="p-4 flex justify-between text-sm">
            <span className="font-medium">{h.name}</span>
            <span className="text-slate-500">{h.holiday_date}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
