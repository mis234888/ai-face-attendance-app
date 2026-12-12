import { corsHeaders } from "../_shared/cors.ts";
import { getAdminClient } from "../_shared/supabaseAdmin.ts";

// Invoke hourly via Supabase Cron or external scheduler with CRON_SECRET header
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const admin = getAdminClient();
  const { data: flaggedCount, error } = await admin.rpc("sweep_missing_checkouts");

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: corsHeaders });
  }

  return new Response(JSON.stringify({ success: true, flagged_missing_checkouts: flaggedCount }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});
