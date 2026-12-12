import { corsHeaders } from "../_shared/cors.ts";
import { getAdminClient } from "../_shared/supabaseAdmin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const admin = getAdminClient();
    const { data: { user: caller }, error: authErr } = await admin.auth.getUser(authHeader.replace("Bearer ", ""));
    if (authErr || !caller) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const { employee_id, reason } = await req.json();
    const { data: callerProfile } = await admin.from("profiles").select("role, is_active").eq("id", caller.id).single();

    // Employees may withdraw their own consent; admins may withdraw on behalf of any employee
    const targetId = employee_id || caller.id;
    if (targetId !== caller.id && callerProfile?.role !== "admin") {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: corsHeaders });
    }

    // 1. Mark active consents as withdrawn
    await admin
      .from("biometric_consents")
      .update({
        status: "withdrawn",
        withdrawn_at: new Date().toISOString(),
        notes: reason || "Consent withdrawn",
      })
      .eq("employee_id", targetId)
      .eq("status", "granted");

    // 2. Immediately erase facial vector template & set status to deleted
    await admin
      .from("face_profiles")
      .update({
        embedding: null,
        external_template_ref: null,
        status: "deleted",
        updated_at: new Date().toISOString(),
      })
      .eq("employee_id", targetId);

    // 3. Opt employee into non-biometric attendance alternative
    await admin.from("profiles").update({ non_biometric_opt_in: true }).eq("id", targetId);

    await admin.from("audit_logs").insert({
      actor_id: caller.id,
      action: "biometric_consent_withdrawn_and_deleted",
      entity_type: "face_profiles",
      entity_id: targetId,
      new_data: { reason: reason || "Consent withdrawn" },
    });

    return new Response(JSON.stringify({ success: true, employee_id: targetId }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
