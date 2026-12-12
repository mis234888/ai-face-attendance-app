"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Department } from "@/types/database";

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from("departments").select("*").order("name");
    setDepartments(data || []);
  }
  useEffect(() => { load(); }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const supabase = createClient();
    await supabase.from("departments").insert({ name: name.trim(), code: code.trim() || null });
    setName(""); setCode("");
    load();
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Departments</h1>
      <form onSubmit={handleAdd} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5 flex flex-wrap gap-3">
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Department Name (e.g. Engineering)" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code (ENG)" className="w-36 px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <button className="px-5 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold">Add Department</button>
      </form>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {departments.map((d) => (
          <div key={d.id} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-5">
            <div className="font-semibold">{d.name}</div>
            <div className="text-xs text-slate-500 mt-1">Code: {d.code || "--"}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
