import { createClient } from "@/lib/supabase/server";
import { ReportsClient } from "@/components/ReportsClient";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const supabase = await createClient();
  const { data: departments } = await supabase.from("departments").select("*").order("name");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Attendance Reports & Exports</h1>
        <p className="text-sm text-slate-500">Filter by date range, department, or exception type and export to CSV, Excel, or PDF.</p>
      </div>
      <ReportsClient departments={departments || []} />
    </div>
  );
}
