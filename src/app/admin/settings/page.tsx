"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AppSettings } from "@/types/database";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    createClient().from("app_settings").select("*").eq("id", 1).single().then(({ data }) => {
      if (data) setSettings(data);
    });
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaved(false);
    const supabase = createClient();
    await supabase.from("app_settings").update({
      company_name: settings.company_name,
      recognition_threshold: settings.recognition_threshold,
      duplicate_cooldown_secs: settings.duplicate_cooldown_secs,
      biometric_retention_days: settings.biometric_retention_days,
      kiosk_confirmation_secs: settings.kiosk_confirmation_secs,
      updated_at: new Date().toISOString(),
    }).eq("id", 1);
    setSaved(true);
  }

  if (!settings) return <div className="text-sm text-slate-500">Loading settings...</div>;

  return (
    <div className="space-y-6 max-w-2xl">
      <h1 className="text-2xl font-bold">Application & Biometric Policy Settings</h1>
      <form onSubmit={handleSave} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="space-y-1">
          <label className="text-xs font-medium">Company Name</label>
          <input value={settings.company_name} onChange={(e) => setSettings({ ...settings, company_name: e.target.value })} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-medium">Timezone</label>
            <input disabled value={settings.timezone} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Face Match Threshold (0.50 - 0.95)</label>
            <input type="number" step="0.01" min="0.5" max="0.95" value={settings.recognition_threshold} onChange={(e) => setSettings({ ...settings, recognition_threshold: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Duplicate Event Cooldown (seconds)</label>
            <input type="number" min="15" value={settings.duplicate_cooldown_secs} onChange={(e) => setSettings({ ...settings, duplicate_cooldown_secs: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Biometric Retention Policy (days)</label>
            <input type="number" min="30" value={settings.biometric_retention_days} onChange={(e) => setSettings({ ...settings, biometric_retention_days: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
          </div>
        </div>
        <button className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold">Save Settings</button>
        {saved && <p className="text-xs text-emerald-600">Settings saved successfully.</p>}
      </form>
    </div>
  );
}
