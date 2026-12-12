import { corsHeaders } from "../_shared/cors.ts";
import { getAdminClient, getIstDate, sha256Hex } from "../_shared/supabaseAdmin.ts";

interface VerifiedPersonResult {
  employee_id: string;
  employee_code: string;
  full_name: string;
  event_type: "check_in" | "check_out" | "break_start" | "break_end" | "cooldown";
  timestamp_ist: string;
  confidence?: number;
  message: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const kioskToken = req.headers.get("x-kiosk-token");
    if (!kioskToken) {
      return new Response(JSON.stringify({ error: "Missing kiosk authorization token" }), { status: 401, headers: corsHeaders });
    }

    const admin = getAdminClient();
    const tokenHash = await sha256Hex(kioskToken.trim());

    // 1. Validate authorized kiosk device
    const { data: kiosk } = await admin
      .from("kiosk_devices")
      .select("id, device_name, location, is_active")
      .eq("device_token_hash", tokenHash)
      .single();

    if (!kiosk || !kiosk.is_active) {
      return new Response(JSON.stringify({ error: "Unauthorized or deactivated kiosk device" }), { status: 403, headers: corsHeaders });
    }

    await admin.from("kiosk_devices").update({ last_heartbeat_at: new Date().toISOString() }).eq("id", kiosk.id);

    // 2. Load system settings
    const { data: settings } = await admin.from("app_settings").select("*").eq("id", 1).single();
    const threshold = Number(settings?.recognition_threshold ?? 0.62);
    const cooldownSecs = Number(settings?.duplicate_cooldown_secs ?? 120);

    const body = await req.json();
    const mode = body.mode || "face"; // "face" | "manual_fallback"
    const requestedAction = body.action || "auto"; // "auto" | "break_start" | "break_end"

    // Helper: record event with cooldown & overnight shift anchoring
    async function recordEmployeeEvent(
      employeeId: string,
      employeeCode: string,
      fullName: string,
      method: "face" | "manual_fallback",
      confidence?: number,
      livenessPassed?: boolean,
      fallbackReason?: string
    ): Promise<VerifiedPersonResult> {
      const now = new Date();
      const istTime = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      }).format(now);

      // Duplicate cooldown check (server-side)
      const { data: recentEvents } = await admin
        .from("attendance_events")
        .select("id, event_type, event_timestamp, work_date")
        .eq("employee_id", employeeId)
        .order("event_timestamp", { ascending: false })
        .limit(1);

      const lastEvent = recentEvents?.[0];
      if (lastEvent) {
        const diffSecs = (now.getTime() - new Date(lastEvent.event_timestamp).getTime()) / 1000;
        if (diffSecs < cooldownSecs) {
          return {
            employee_id: employeeId,
            employee_code: employeeCode,
            full_name: fullName,
            event_type: "cooldown",
            timestamp_ist: istTime,
            confidence,
            message: `Already recorded (${lastEvent.event_type.replace("_", " ")}). Please wait ${Math.ceil(cooldownSecs - diffSecs)}s.`,
          };
        }
      }

      // Determine work_date in IST (anchor overnight checkout to yesterday if an open check_in exists)
      let workDate = getIstDate(now);
      const yesterdayDate = getIstDate(new Date(now.getTime() - 86400 * 1000));

      let nextEventType: "check_in" | "check_out" | "break_start" | "break_end" = "check_in";

      if (requestedAction === "break_start" || requestedAction === "break_end") {
        nextEventType = requestedAction;
        if (lastEvent && lastEvent.work_date === yesterdayDate && lastEvent.event_type !== "check_out") {
          workDate = yesterdayDate;
        }
      } else {
        // Auto toggle check_in / check_out
        if (lastEvent && (lastEvent.work_date === workDate || lastEvent.work_date === yesterdayDate)) {
          const hoursSinceLast = (now.getTime() - new Date(lastEvent.event_timestamp).getTime()) / 3600000;
          if (lastEvent.event_type === "check_in" || lastEvent.event_type === "break_end" || lastEvent.event_type === "break_start") {
            if (lastEvent.work_date === workDate || hoursSinceLast <= 16) {
              workDate = lastEvent.work_date;
              nextEventType = "check_out";
            }
          }
        }
      }

      // Insert server-timestamped event
      const { error: insertErr } = await admin.from("attendance_events").insert({
        employee_id: employeeId,
        kiosk_device_id: kiosk.id,
        work_date: workDate,
        event_type: nextEventType,
        verification_method: method,
        confidence_score: confidence ?? null,
        liveness_passed: livenessPassed ?? null,
        fallback_reason: fallbackReason ?? null,
      });

      if (insertErr) throw new Error(insertErr.message);

      // Recalculate shift-aware daily attendance summary
      await admin.rpc("recalculate_daily_attendance", {
        p_employee_id: employeeId,
        p_work_date: workDate,
      });

      const labelMap = {
        check_in: "Checked In",
        check_out: "Checked Out",
        break_start: "Break Started",
        break_end: "Break Ended",
      };

      return {
        employee_id: employeeId,
        employee_code: employeeCode,
        full_name: fullName,
        event_type: nextEventType,
        timestamp_ist: istTime,
        confidence,
        message: `${labelMap[nextEventType]} at ${istTime} IST`,
      };
    }

    // 3A. Manual Fallback Flow (Employee Code + PIN)
    if (mode === "manual_fallback") {
      const { employee_code, pin, fallback_reason } = body;
      if (!employee_code || !pin) {
        return new Response(JSON.stringify({ error: "Employee code and PIN are required for fallback" }), { status: 400, headers: corsHeaders });
      }
      const pinHash = await sha256Hex(String(pin).trim());
      const { data: emp } = await admin
        .from("profiles")
        .select("id, employee_code, full_name, is_active, manual_pin_hash")
        .eq("employee_code", employee_code.trim())
        .single();

      if (!emp || !emp.is_active || !emp.manual_pin_hash || emp.manual_pin_hash !== pinHash) {
        return new Response(JSON.stringify({ error: "Invalid employee code or PIN" }), { status: 401, headers: corsHeaders });
      }

      const result = await recordEmployeeEvent(
        emp.id,
        emp.employee_code,
        emp.full_name,
        "manual_fallback",
        undefined,
        undefined,
        fallback_reason || "Kiosk manual fallback"
      );

      return new Response(JSON.stringify({ results: [result], warnings: [] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // 3B. Facial Recognition + Liveness Flow (supports multiple faces in frame)
    const { frame_base64 } = body;
    if (!frame_base64) {
      return new Response(JSON.stringify({ error: "Camera frame required" }), { status: 400, headers: corsHeaders });
    }

    const bioUrl = Deno.env.get("BIOMETRIC_SERVICE_URL");
    const bioKey = Deno.env.get("BIOMETRIC_API_KEY");
    const bioRes = await fetch(`${bioUrl}/api/v1/extract`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-API-Key": bioKey! },
      body: JSON.stringify({ frame_base64 }),
    });

    const bioData = await bioRes.json();
    if (!bioRes.ok) {
      return new Response(JSON.stringify({ error: bioData.detail || "Biometric service error" }), { status: 502, headers: corsHeaders });
    }

    const faces = bioData.faces || [];
    if (faces.length === 0) {
      return new Response(JSON.stringify({ results: [], warnings: ["No clear face detected in frame."] }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: VerifiedPersonResult[] = [];
    const warnings: string[] = [];
    const matchedEmployeeIds = new Set<string>();

    for (const face of faces) {
      if (!face.quality_ok) {
        warnings.push(`Face rejected: ${face.quality_reason || "low image quality"}`);
        continue;
      }
      if (!face.liveness_passed) {
        warnings.push("Liveness check failed (possible photo/screen spoof).");
        continue;
      }

      const vectorLiteral = `[${face.embedding.join(",")}]`;
      const { data: candidates, error: matchErr } = await admin.rpc("match_face_embedding", {
        query_embedding: vectorLiteral,
        match_threshold: threshold,
        match_count: 2,
      });

      if (matchErr || !candidates || candidates.length === 0) {
        warnings.push("Unrecognized face — not recorded.");
        continue;
      }

      // Ambiguity guard: do not guess if top-2 candidates are dangerously close
      if (candidates.length > 1 && candidates[0].similarity - candidates[1].similarity < 0.04) {
        warnings.push("Uncertain match — please step closer and look straight at the camera.");
        continue;
      }

      const match = candidates[0];
      if (matchedEmployeeIds.has(match.employee_id)) continue;
      matchedEmployeeIds.add(match.employee_id);

      const rec = await recordEmployeeEvent(
        match.employee_id,
        match.employee_code,
        match.full_name,
        "face",
        Number(match.similarity.toFixed(4)),
        true
      );
      results.push(rec);
    }

    return new Response(JSON.stringify({ results, warnings, kiosk_name: kiosk.device_name }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
