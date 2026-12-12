import { corsHeaders } from "../_shared/cors.ts";
import { getAdminClient, sha256Hex } from "../_shared/supabaseAdmin.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const admin = getAdminClient();
    const token = authHeader.replace("Bearer ", "");
    const { data: { user: caller }, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !caller) return new Response(JSON.stringify({ error: "Invalid token" }), { status: 401, headers: corsHeaders });

    const { data: callerProfile } = await admin.from("profiles").select("role, is_active").eq("id", caller.id).single();
    if (!callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: "Admin privileges required" }), { status: 403, headers: corsHeaders });
    }

    const body = await req.json();
    const { email, password, full_name, employee_code, role, department_id, designation, phone, shift_id, manual_pin, non_biometric_opt_in } = body;

    if (!email || !password || !full_name || !employee_code) {
      return new Response(JSON.stringify({ error: "Missing required employee fields" }), { status: 400, headers: corsHeaders });
    }

    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    if (createErr || !created.user) {
      return new Response(JSON.stringify({ error: createErr?.message || "Failed to create auth user" }), { status: 400, headers: corsHeaders });
    }

    const manual_pin_hash = manual_pin ? await sha256Hex(String(manual_pin).trim()) : null;

    const { error: profileErr } = await admin.from("profiles").insert({
      id: created.user.id,
      employee_code: employee_code.trim(),
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      role: role === "admin" ? "admin" : "employee",
      department_id: department_id || null,
      designation: designation || null,
      phone: phone || null,
      manual_pin_hash,
      non_biometric_opt_in: Boolean(non_biometric_opt_in),
      is_active: true,
    });

    if (profileErr) {
      await admin.auth.admin.deleteUser(created.user.id);
      return new Response(JSON.stringify({ error: profileErr.message }), { status: 400, headers: corsHeaders });
    }

    if (shift_id) {
      await admin.from("employee_shifts").insert({
        employee_id: created.user.id,
        shift_id,
      });
    }

    await admin.from("audit_logs").insert({
      actor_id: caller.id,
      action: "employee_created",
      entity_type: "profiles",
      entity_id: created.user.id,
      new_data: { employee_code, full_name, email, role },
    });

    return new Response(JSON.stringify({ id: created.user.id, employee_code }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
