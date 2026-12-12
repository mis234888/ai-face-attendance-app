"use client";

import { useEffect, useState } from "react";
import { MonitorSmartphone, Plus, ExternalLink } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatIstDateTime } from "@/lib/timezone";

export default function AdminKioskPage() {
  const [devices, setDevices] = useState<any[]>([]);
  const [deviceName, setDeviceName] = useState("");
  const [location, setLocation] = useState("");
  const [provisionedToken, setProvisionedToken] = useState<string | null>(null);

  async function load() {
    const supabase = createClient();
    const { data } = await supabase.from("kiosk_devices").select("*").order("created_at", { ascending: false });
    setDevices(data || []);
  }
  useEffect(() => { load(); }, []);

  async function createDevice(e: React.FormEvent) {
    e.preventDefault();
    const rawToken = `ksk_${crypto.randomUUID().replace(/-/g, "")}`;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rawToken));
    const tokenHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");

    const supabase = createClient();
    const { data: { user } } = await supabase.auth.getUser();
    await supabase.from("kiosk_devices").insert({
      device_name: deviceName.trim(),
      location: location.trim(),
      device_token_hash: tokenHash,
      created_by: user?.id,
    });
    setProvisionedToken(rawToken);
    setDeviceName(""); setLocation("");
    load();
  }

  async function toggleDevice(id: string, isActive: boolean) {
    const supabase = createClient();
    await supabase.from("kiosk_devices").update({ is_active: !isActive }).eq("id", id);
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Authorized Attendance Kiosks</h1>
        <a href="/kiosk" target="_blank" className="px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold flex items-center gap-2">
          <ExternalLink className="w-4 h-4" /> Open Kiosk Screen
        </a>
      </div>

      <form onSubmit={createDevice} className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl p-6 flex flex-wrap gap-3">
        <input required value={deviceName} onChange={(e) => setDeviceName(e.target.value)} placeholder="Kiosk Name (Main Lobby iPad)" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <input required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Location (Noida HQ Ground Floor)" className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border dark:border-slate-700 bg-transparent text-sm" />
        <button className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> Provision Device
        </button>
      </form>

      {provisionedToken && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 space-y-1">
          <div className="text-xs font-bold uppercase text-amber-800 dark:text-amber-300">Copy Kiosk Token Now (Shown Only Once)</div>
          <code className="block text-sm font-mono break-all select-all">{provisionedToken}</code>
        </div>
      )}

      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-500 border-b dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Device</th>
              <th className="py-3 px-4">Location</th>
              <th className="py-3 px-4">Last Heartbeat (IST)</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y dark:divide-slate-800">
            {devices.map((d) => (
              <tr key={d.id}>
                <td className="py-3 px-4 font-medium flex items-center gap-2"><MonitorSmartphone className="w-4 h-4 text-blue-600" /> {d.device_name}</td>
                <td className="py-3 px-4">{d.location}</td>
                <td className="py-3 px-4">{formatIstDateTime(d.last_heartbeat_at)}</td>
                <td className="py-3 px-4">{d.is_active ? "Authorized" : "Revoked"}</td>
                <td className="py-3 px-4">
                  <button onClick={() => toggleDevice(d.id, d.is_active)} className="text-xs text-blue-600 hover:underline">
                    {d.is_active ? "Revoke" : "Re-authorize"}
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
