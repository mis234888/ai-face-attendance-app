"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Department, Profile, Shift } from "@/types/database";

export default function AdminEmployeesPage() {
  const [employees, setEmployees] = useState<Profile[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [form, setForm] = useState({
    employee_code: "",
    full_name: "",
    email: "",
    password: "",
    role: "employee",
    department_id: "",
    designation: "",
    phone: "",
    shift_id: "",
    manual_pin: "",
    non_biometric_opt_in: false,
  });
  const [msg, setMsg] = useState<string | null>(null);

  async function loadAll() {
    const supabase = createClient();
    const [{ data: emps }, { data: depts }, { data: shfs }] = await Promise.all([
      supabase.from("profiles").select("*, departments(name)").order("employee_code"),
      supabase.from("departments").select("*").order("name"),
      supabase.from("shifts").select("*").order("name"),
    ]);
    setEmployees((emps as any) || []);
    setDepartments(depts || []);
    setShifts(shfs || []);
  }

  useEffect(() => { loadAll(); }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();

    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/create-employee`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify(form),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg(`Error: ${data.error}`);
    } else {
      setMsg(`Created employee ${data.employee_code}`);
      setForm({
        employee_code: "", full_name: "", email: "", password: "", role: "employee",
        department_id: "", designation: "", phone: "", shift_id: "", manual_pin: "", non_biometric_opt_in: false,
      });
      loadAll();
    }
  }

  async function toggleActive(emp: Profile) {
    const supabase = createClient();
    await supabase.from("profiles").update({ is_active: !emp.is_active }).eq("id", emp.id);
    loadAll();
  }

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold">Employee Management</h1>

      <form onSubmit={handleCreate} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <h2 className="font-semibold flex items-center gap-2"><UserPlus className="w-4 h-4 text-blue-600" /> Add Employee</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input required placeholder="Employee Code (EMP-002)" value={form.employee_code} onChange={(e) => setForm({ ...form, employee_code: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          <input required placeholder="Full Name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          <input required type="email" placeholder="Work Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          <input required type="password" placeholder="Initial Password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm">
            <option value="" className="text-slate-900">Select Department</option>
            {departments.map((d) => <option key={d.id} value={d.id} className="text-slate-900">{d.name}</option>)}
          </select>
          <input placeholder="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          <select value={form.shift_id} onChange={(e) => setForm({ ...form, shift_id: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm">
            <option value="" className="text-slate-900">Assign Shift</option>
            {shifts.map((s) => <option key={s.id} value={s.id} className="text-slate-900">{s.name}</option>)}
          </select>
          <input placeholder="Fallback Kiosk PIN (4-6 digits)" value={form.manual_pin} onChange={(e) => setForm({ ...form, manual_pin: e.target.value })} className="px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={form.non_biometric_opt_in} onChange={(e) => setForm({ ...form, non_biometric_opt_in: e.target.checked })} />
            Non-biometric attendance opt-in (uses PIN fallback)
          </label>
          <button className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
            Create Employee
          </button>
        </div>
        {msg && <p className="text-xs text-blue-600 dark:text-blue-400">{msg}</p>}
      </form>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-500 border-b dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Code</th>
              <th className="py-3 px-4">Name</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4">Department</th>
              <th className="py-3 px-4">Role</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y dark:divide-slate-800">
            {employees.map((emp) => (
              <tr key={emp.id}>
                <td className="py-3 px-4 font-mono text-xs">{emp.employee_code}</td>
                <td className="py-3 px-4 font-medium">{emp.full_name}</td>
                <td className="py-3 px-4">{emp.email}</td>
                <td className="py-3 px-4">{emp.departments?.name || "--"}</td>
                <td className="py-3 px-4 capitalize">{emp.role}</td>
                <td className="py-3 px-4">
                  <span className={`px-2 py-0.5 rounded-full text-xs ${emp.is_active ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                    {emp.is_active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="py-3 px-4">
                  <button onClick={() => toggleActive(emp)} className="text-xs text-blue-600 hover:underline">
                    {emp.is_active ? "Deactivate" : "Reactivate"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
