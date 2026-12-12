"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, ShieldAlert, Trash2, UserCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { EmployeeEnrollmentStatus } from "@/types/database";

export function FaceEnrollmentWizard({ initialEmployees }: { initialEmployees: EmployeeEnrollmentStatus[] }) {
  const [employees, setEmployees] = useState(initialEmployees);
  const [selectedId, setSelectedId] = useState<string>(initialEmployees[0]?.employee_id || "");
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentNotes, setConsentNotes] = useState("");
  const [samples, setSamples] = useState<string[]>([]);
  const [cameraOn, setCameraOn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  async function refreshList() {
    const supabase = createClient();
    const { data } = await supabase.rpc("get_employee_enrollment_statuses");
    if (data) setEmployees(data);
  }

  async function startCamera() {
    setMessage(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraOn(true);
    } catch {
      setMessage({ type: "err", text: "Unable to access webcam. Check browser permissions." });
    }
  }

  function stopCamera() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  }

  useEffect(() => () => stopCamera(), []);

  function captureSample() {
    if (!videoRef.current || !canvasRef.current) return;
    const canvas = canvasRef.current;
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    canvas.getContext("2d")?.drawImage(videoRef.current, 0, 0);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    setSamples((prev) => [...prev, dataUrl].slice(-3));
  }

  async function submitEnrollment() {
    if (!selectedId || !consentChecked || samples.length === 0) return;
    setLoading(true);
    setMessage(null);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/enroll-face`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({
          employee_id: selectedId,
          consent_version: "v1.0",
          consent_notes: consentNotes,
          frames_base64: samples,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Enrollment failed" });
      } else {
        setMessage({ type: "ok", text: "Face template securely enrolled and consent logged." });
        setSamples([]);
        setConsentChecked(false);
        stopCamera();
        await refreshList();
      }
    } catch {
      setMessage({ type: "err", text: "Network error communicating with Edge Function." });
    } finally {
      setLoading(false);
    }
  }

  async function handleWithdrawConsent(employeeId: string) {
    if (!confirm("Withdraw consent and permanently delete this employee's facial template?")) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/withdraw-consent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ employee_id: employeeId, reason: "Admin processed consent withdrawal" }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Withdrawal failed" });
      } else {
        setMessage({ type: "ok", text: "Consent withdrawn and biometric template deleted." });
        await refreshList();
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid lg:grid-cols-5 gap-6">
      {/* Enrollment Form */}
      <div className="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
        <div>
          <h2 className="text-lg font-semibold">Consent-Based Face Enrollment</h2>
          <p className="text-xs text-slate-500 mt-1">
            Facial embeddings are extracted server-side and never exposed to browsers. Non-biometric PIN fallback remains available.
          </p>
        </div>

        <div className="space-y-2">
          <label className="text-sm font-medium">Select Employee</label>
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
          >
            {employees.filter((e) => e.is_active).map((emp) => (
              <option key={emp.employee_id} value={emp.employee_id} className="text-slate-900">
                {emp.employee_code} — {emp.full_name} ({emp.face_status || "Not Enrolled"})
              </option>
            ))}
          </select>
        </div>

        {/* Biometric Informed Consent Disclosure */}
        <div className="p-4 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900 space-y-3">
          <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <strong>Biometric Privacy Notice (v1.0):</strong> By consenting, your facial geometry is converted into a mathematical template solely for automatic attendance verification at authorized office kiosks. It is never used for covert monitoring or unrelated profiling. You may withdraw consent and delete your template at any time and use the PIN fallback instead.
          </div>
          <label className="flex items-start gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-1 rounded border-slate-400"
            />
            <span className="font-medium">
              I confirm that the employee has been informed and has provided explicit consent.
            </span>
          </label>
          <input
            value={consentNotes}
            onChange={(e) => setConsentNotes(e.target.value)}
            placeholder="Optional consent verification notes"
            className="w-full px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800 bg-white dark:bg-slate-950 text-xs"
          />
        </div>

        {/* Camera Capture */}
        <div className="space-y-3">
          <div className="aspect-video rounded-xl overflow-hidden bg-slate-950 relative border border-slate-800">
            <video ref={videoRef} playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
            <canvas ref={canvasRef} className="hidden" />
            {!cameraOn && (
              <div className="absolute inset-0 flex items-center justify-center">
                <button
                  onClick={startCamera}
                  className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium flex items-center gap-2 hover:bg-blue-500"
                >
                  <Camera className="w-4 h-4" /> Start Enrollment Camera
                </button>
              </div>
            )}
          </div>

          {cameraOn && (
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Capture 3 clear front-facing samples ({samples.length}/3)</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={captureSample}
                  className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold"
                >
                  Capture Sample
                </button>
                <button type="button" onClick={stopCamera} className="px-3 py-2 rounded-lg border text-xs">
                  Stop
                </button>
              </div>
            </div>
          )}

          {samples.length > 0 && (
            <div className="flex gap-3">
              {samples.map((s, i) => (
                <img key={i} src={s} alt={`Sample ${i + 1}`} className="w-20 h-20 object-cover rounded-lg border" />
              ))}
            </div>
          )}
        </div>

        {message && (
          <div className={`p-3 rounded-xl text-sm flex items-center gap-2 ${message.type === "ok" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300" : "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"}`}>
            {message.type === "ok" ? <CheckCircle2 className="w-4 h-4" /> : <ShieldAlert className="w-4 h-4" />}
            {message.text}
          </div>
        )}

        <button
          disabled={loading || !consentChecked || samples.length === 0}
          onClick={submitEnrollment}
          className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-sm disabled:opacity-50"
        >
          {loading ? "Processing & Encrypting Template..." : "Complete Face Enrollment"}
        </button>
      </div>

      {/* Enrollment Status Table */}
      <div className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
        <h3 className="font-semibold text-base flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-blue-600" />
          Enrollment & Consent Registry
        </h3>
        <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[560px] overflow-y-auto">
          {employees.map((e) => (
            <div key={e.employee_id} className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{e.full_name}</div>
                <div className="text-xs text-slate-500">{e.employee_code}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                    e.face_status === "active"
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
                      : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                  }`}>
                    Face: {e.face_status || "none"}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[11px] bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                    Consent: {e.consent_status || "pending"}
                  </span>
                </div>
              </div>
              {e.face_status === "active" && (
                <button
                  onClick={() => handleWithdrawConsent(e.employee_id)}
                  title="Withdraw Consent & Delete Template"
                  className="p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
