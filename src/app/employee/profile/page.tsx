"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function EmployeeProfilePage() {
  const [profile, setProfile] = useState<any>(null);
  const [consent, setConsent] = useState<any>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const [{ data: p }, { data: c }] = await Promise.all([
      supabase.from("profiles").select("*, departments(name)").eq("id", user.id).single(),
      supabase.from("biometric_consents").select("*").eq("employee_id", user.id).order("consented_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    setProfile(p);
    setConsent(c);
  }
  useEffect(() => { load(); }, []);

  async function withdrawOwnConsent() {
    if (!confirm("Withdraw biometric consent and permanently delete your facial template?")) return;
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/withdraw-consent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ reason: "Self-service consent withdrawal" }),
    });
    if (res.ok) {
      setMsg("Your biometric consent has been withdrawn and your facial template has been deleted.");
      load();
    }
  }

  if (!profile) return <div className="text-sm text-slate-500">Loading profile...</div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">My Profile & Biometric Privacy</h1>
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-6 space-y-3 text-sm">
        <div><span className="text-slate-500">Name:</span> <strong>{profile.full_name}</strong></div>
        <div><span className="text-slate-500">Employee Code:</span> {profile.employee_code}</div>
        <div><span className="text-slate-500">Email:</span> {profile.email}</div>
        <div><span className="text-slate-500">Department:</span> {profile.departments?.name || "--"}</div>
        <div><span className="text-slate-500">Designation:</span> {profile.designation || "--"}</div>
      </div>

      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-6 space-y-3">
        <h2 className="font-semibold">Biometric Consent Status</h2>
        <p className="text-sm text-slate-500">
          Current Status: <strong className="capitalize text-slate-900 dark:text-white">{consent?.status || "Not Enrolled"}</strong>
        </p>
        {consent?.status === "granted" && (
          <button onClick={withdrawOwnConsent} className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold">
            Withdraw Consent & Delete Facial Template
          </button>
        )}
        {msg && <p className="text-xs text-emerald-600">{msg}</p>}
      </div>
    </div>
  );
}
