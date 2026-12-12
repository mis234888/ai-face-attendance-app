import { createClient } from "@/lib/supabase/server";
import { formatIstDateTime } from "@/lib/timezone";

export const dynamic = "force-dynamic";

export default async function AdminAuditLogsPage() {
  const supabase = await createClient();
  const { data: logs } = await supabase
    .from("audit_logs")
    .select("*, profiles:actor_id(full_name, employee_code)")
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Audit Logs</h1>
      <div className="bg-white dark:bg-slate-900 border dark:border-slate-800 rounded-2xl overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs uppercase text-slate-500 border-b dark:border-slate-800">
            <tr>
              <th className="py-3 px-4">Timestamp (IST)</th>
              <th className="py-3 px-4">Actor</th>
              <th className="py-3 px-4">Action</th>
              <th className="py-3 px-4">Entity</th>
              <th className="py-3 px-4">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y dark:divide-slate-800">
            {(logs || []).map((l: any) => (
              <tr key={l.id}>
                <td className="py-3 px-4 whitespace-nowrap">{formatIstDateTime(l.created_at)}</td>
                <td className="py-3 px-4">{l.profiles?.full_name || "System"}</td>
                <td className="py-3 px-4 font-mono text-xs">{l.action}</td>
                <td className="py-3 px-4">{l.entity_type}</td>
                <td className="py-3 px-4 text-xs text-slate-500 max-w-md truncate">{JSON.stringify(l.new_data)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
