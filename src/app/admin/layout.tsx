import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SidebarShell } from "@/components/SidebarShell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: settings }] = await Promise.all([
    supabase.from("profiles").select("full_name, role").eq("id", user.id).single(),
    supabase.from("app_settings").select("company_name").eq("id", 1).single(),
  ]);

  if (profile?.role !== "admin") redirect("/employee/dashboard");

  return (
    <SidebarShell
      role="admin"
      companyName={settings?.company_name || "Attendance SaaS"}
      userName={profile.full_name}
    >
      {children}
    </SidebarShell>
  );
}
