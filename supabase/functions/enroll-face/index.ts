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

    const { data: callerProfile } = await admin.from("profiles").select("role, is_active").eq("id", caller.id).single();
    if (!callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: "Admin role required" }), { status: 403, headers: corsHeaders });
    }

    const { employee_id, consent_version, consent_notes, frames_base64 } = await req.json();
    if (!employee_id || !Array.isArray(frames_base64) || frames_base64.length < 1) {
      return new Response(JSON.stringify({ error: "employee_id and at least one face frame are required" }), { status: 400, headers: corsHeaders });
    }

    // 1. Verify employee exists & is active
    const { data: employee } = await admin.from("profiles").select("id, full_name, is_active").eq("id", employee_id).single();
    if (!employee || !employee.is_active) {
      return new Response(JSON.stringify({ error: "Active employee profile not found" }), { status: 404, headers: corsHeaders });
    }

    // 2. Call trusted Biometric Service to check liveness, image quality, single face & average embedding
    const bioUrl = Deno.env.get("BIOMETRIC_SERVICE_URL");
    const bioKey = Deno.env.get("BIOMETRIC_API_KEY");
    if (!bioUrl || !bioKey) {
      return new Response(JSON.stringify({ error: "Biometric service is not configured on server" }), { status: 500, headers: corsHeaders });
    }

    const bioRes = await fetch(`${bioUrl}/api/v1/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": bioKey,
      },
      body: JSON.stringify({ frames_base64 }),
    });

    const bioData = await bioRes.json();
    if (!bioRes.ok || !bioData.embedding) {
      return new Response(JSON.stringify({ error: bioData.detail || bioData.error || "Face enrollment quality/liveness check failed" }), {
        status: 422,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3. Record explicit biometric consent
    const { data: consentRow, error: consentErr } = await admin
      .from("biometric_consents")
      .insert({
        employee_id,
        consent_version: consent_version || "v1.0",
        status: "granted",
        recorded_by: caller.id,
        notes: consent_notes || "Explicit informed consent captured during enrollment",
      })
      .select()
      .single();

    if (consentErr || !consentRow) {
      return new Response(JSON.stringify({ error: consentErr?.message || "Failed to record consent" }), { status: 500, headers: corsHeaders });
    }

    // 4. Compute retention expiry from app_settings
    const { data: settings } = await admin.from("app_settings").select("biometric_retention_days").eq("id", 1).single();
    const retentionDays = settings?.biometric_retention_days ?? 365;
    const retentionExpiresAt = new Date(Date.now() + retentionDays * 86400 * 1000).toISOString();

    // 5. Upsert secure embedding into face_profiles (never returned to client)
    const vectorLiteral = `[${bioData.embedding.join(",")}]`;
    const { error: upsertErr } = await admin.from("face_profiles").upsert(
      {
        employee_id,
        consent_id: consentRow.id,
        embedding: vectorLiteral,
        model_version: bioData.model_version || "insightface-buffalo_l",
        sample_count: frames_base64.length,
        status: "active",
        enrolled_by: caller.id,
        retention_expires_at: retentionExpiresAt,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "employee_id" }
    );

    if (upsertErr) {
      return new Response(JSON.stringify({ error: upsertErr.message }), { status: 500, headers: corsHeaders });
    }

    await admin.from("audit_logs").insert({
      actor_id: caller.id,
      action: "face_enrolled",
      entity_type: "face_profiles",
      entity_id: employee_id,
      new_data: { consent_id: consentRow.id, sample_count: frames_base64.length, retention_expires_at: retentionExpiresAt },
    });

    return new Response(
      JSON.stringify({
        success: true,
        employee_id,
        consent_id: consentRow.id,
        retention_expires_at: retentionExpiresAt,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
