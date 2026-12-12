import { createClient } from "@/lib/supabase/server";
import { FaceEnrollmentWizard } from "@/components/FaceEnrollmentWizard";

export const dynamic = "force-dynamic";

export default async function AdminFaceEnrollmentPage() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_employee_enrollment_statuses");

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Face Enrollment & Biometric Consent</h1>
      <FaceEnrollmentWizard initialEmployees={data || []} />
    </div>
  );
}
