import { createClient } from "@/lib/supabase/server";
import { KioskTerminal } from "@/components/KioskTerminal";

export const dynamic = "force-dynamic";

export default async function KioskPage() {
  const supabase = await createClient();
  const { data: settings } = await supabase.from("app_settings").select("company_name, kiosk_confirmation_secs").eq("id", 1).single();

  return (
    <KioskTerminal
      companyName={settings?.company_name || "Attendance Kiosk"}
      confirmationSecs={settings?.kiosk_confirmation_secs || 4}
    />
  );
}
