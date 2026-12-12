"use client";

import { useEffect, useRef, useState } from "react";
import { ScanFace, CheckCircle2, AlertTriangle, KeyRound, Coffee, RefreshCw, ShieldCheck } from "lucide-react";
import { LiveIstClock } from "./LiveIstClock";

interface VerificationResult {
  employee_id: string;
  employee_code: string;
  full_name: string;
  event_type: string;
  timestamp_ist: string;
  confidence?: number;
  message: string;
}

export function KioskTerminal({ companyName, confirmationSecs = 4 }: { companyName: string; confirmationSecs?: number }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [deviceToken, setDeviceToken] = useState<string>("");
  const [tokenSaved, setTokenSaved] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [actionMode, setActionMode] = useState<"auto" | "break_start" | "break_end">("auto");

  const [results, setResults] = useState<VerificationResult[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>("Waiting for employee...");

  // Manual fallback state
  const [showFallback, setShowFallback] = useState(false);
  const [empCode, setEmpCode] = useState("");
  const [pin, setPin] = useState("");
  const [fallbackReason, setFallbackReason] = useState("Camera/recognition fallback");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem("authorized_kiosk_token");
    if (saved) {
      setDeviceToken(saved);
      setTokenSaved(true);
    }
  }, []);

  useEffect(() => {
    if (!tokenSaved) return;
    let stream: MediaStream | null = null;
    async function startCamera() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
          audio: false,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraError(null);
      } catch (err) {
        setCameraError("Camera unavailable. Use Manual Fallback below.");
        setShowFallback(true);
      }
    }
    startCamera();
    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [tokenSaved]);

  // Automatic periodic face verification loop (every 2.5s when idle)
  useEffect(() => {
    if (!tokenSaved || cameraError || showFallback || results.length > 0) return;

    const timer = setInterval(() => {
      if (!scanning) {
        captureAndVerify();
      }
    }, 2500);
    return () => clearInterval(timer);
  }, [tokenSaved, cameraError, showFallback, scanning, results.length, actionMode]);

  // Auto-reset confirmation banner back to waiting screen
  useEffect(() => {
    if (results.length === 0) return;
    const t = setTimeout(() => {
      setResults([]);
      setWarnings([]);
      setActionMode("auto");
      setStatusMessage("Waiting for employee...");
    }, confirmationSecs * 1000);
    return () => clearTimeout(t);
  }, [results, confirmationSecs]);

  async function captureAndVerify() {
    if (!videoRef.current || !canvasRef.current || !deviceToken) return;
    const video = videoRef.current;
    if (video.readyState < 2) return;

    setScanning(true);
    setStatusMessage("Verifying live face...");

    try {
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth || 640;
      canvas.height = video.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const frameBase64 = canvas.toDataURL("image/jpeg", 0.85);

      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/kiosk-verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-kiosk-token": deviceToken,
        },
        body: JSON.stringify({ mode: "face", action: actionMode, frame_base64: frameBase64 }),
      });

      const data = await res.json();
      if (!res.ok) {
        setWarnings([data.error || "Verification service error"]);
        setStatusMessage("Verification unavailable — Manual Fallback ready");
      } else {
        setWarnings(data.warnings || []);
        if (data.results && data.results.length > 0) {
          setResults(data.results);
          setStatusMessage("Verified");
        } else {
          setStatusMessage("Waiting for employee...");
        }
      }
    } catch {
      setWarnings(["Network error reaching attendance server. Use Manual Fallback."]);
    } finally {
      setScanning(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setWarnings([]);
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/kiosk-verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-kiosk-token": deviceToken,
        },
        body: JSON.stringify({
          mode: "manual_fallback",
          action: actionMode,
          employee_code: empCode,
          pin,
          fallback_reason: fallbackReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setWarnings([data.error || "Fallback verification failed"]);
      } else {
        setResults(data.results || []);
        setEmpCode("");
        setPin("");
        setShowFallback(false);
      }
    } catch {
      setWarnings(["Network error — unable to reach server."]);
    } finally {
      setSubmitting(false);
    }
  }

  if (!tokenSaved) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-8 h-8 text-blue-400" />
            <div>
              <h1 className="text-xl font-bold">Authorize Kiosk Device</h1>
              <p className="text-xs text-slate-400">Enter the kiosk token provisioned in Admin &rarr; Attendance Kiosk.</p>
            </div>
          </div>
          <input
            type="password"
            value={deviceToken}
            onChange={(e) => setDeviceToken(e.target.value)}
            placeholder="Paste Kiosk Device Token"
            className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-700 text-sm focus:outline-none focus:border-blue-500"
          />
          <button
            onClick={() => {
              if (!deviceToken.trim()) return;
              localStorage.setItem("authorized_kiosk_token", deviceToken.trim());
              setTokenSaved(true);
            }}
            className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-500 font-semibold text-sm"
          >
            Activate Authorized Kiosk
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white flex flex-col">
      {/* Header */}
      <header className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center">
            <ScanFace className="w-6 h-6" />
          </div>
          <div>
            <div className="font-bold text-lg">{companyName}</div>
            <div className="text-xs text-emerald-400 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              Authorized Biometric Attendance Kiosk
            </div>
          </div>
        </div>
        <LiveIstClock large />
      </header>

      {/* Main Kiosk Stage */}
      <main className="flex-1 grid lg:grid-cols-3 gap-6 p-6 max-w-7xl w-full mx-auto items-center">
        <div className="lg:col-span-2 relative rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 aspect-video shadow-2xl">
          {cameraError ? (
            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 p-8 text-center">
              <AlertTriangle className="w-12 h-12 text-amber-400 mb-3" />
              <p className="text-base font-medium text-white">{cameraError}</p>
            </div>
          ) : (
            <>
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover scale-x-[-1]" />
              <canvas ref={canvasRef} className="hidden" />
              {/* Face alignment overlay */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                <div className="w-64 h-72 border-2 border-blue-400/70 rounded-[3rem] shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]" />
              </div>
              <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between bg-slate-950/75 backdrop-blur px-4 py-2.5 rounded-xl border border-slate-800">
                <span className="text-sm font-medium text-slate-200">{statusMessage}</span>
                <button
                  onClick={captureAndVerify}
                  disabled={scanning}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} />
                  Scan Now
                </button>
              </div>
            </>
          )}

          {/* Confirmation Overlay */}
          {results.length > 0 && (
            <div className="absolute inset-0 bg-emerald-950/92 backdrop-blur-sm flex flex-col items-center justify-center p-8 text-center animate-fade-in">
              <CheckCircle2 className="w-16 h-16 text-emerald-400 mb-4" />
              <div className="space-y-3">
                {results.map((r) => (
                  <div key={r.employee_id} className="bg-slate-900/80 border border-emerald-500/40 rounded-2xl px-6 py-4">
                    <div className="text-2xl font-bold text-white">{r.full_name}</div>
                    <div className="text-xs text-slate-400">{r.employee_code}</div>
                    <div className="mt-2 text-lg font-semibold text-emerald-300">{r.message}</div>
                  </div>
                ))}
              </div>
              <p className="mt-4 text-xs text-emerald-200/80">Returning to waiting screen automatically...</p>
            </div>
          )}
        </div>

        {/* Side Controls & Fallback */}
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-300 uppercase tracking-wider">Attendance Action</h2>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "auto", label: "Auto In/Out" },
                { id: "break_start", label: "Start Break" },
                { id: "break_end", label: "End Break" },
              ].map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => setActionMode(opt.id as "auto" | "break_start" | "break_end")}
                  className={`px-3 py-2.5 rounded-xl text-xs font-semibold border transition ${
                    actionMode === opt.id
                      ? "bg-blue-600 border-blue-500 text-white"
                      : "bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-400 flex items-center gap-1.5">
              <Coffee className="w-3.5 h-3.5 text-blue-400" />
              Server timestamps are strictly generated in Asia/Kolkata (IST).
            </p>
          </div>

          {warnings.length > 0 && (
            <div className="bg-amber-950/60 border border-amber-700/60 rounded-2xl p-4 space-y-1">
              {warnings.map((w, i) => (
                <p key={i} className="text-xs text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>{w}</span>
                </p>
              ))}
            </div>
          )}

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-blue-400" />
                Manual / Non-Biometric Fallback
              </h2>
              <button
                onClick={() => setShowFallback(!showFallback)}
                className="text-xs text-blue-400 hover:underline"
              >
                {showFallback ? "Hide" : "Open"}
              </button>
            </div>

            {showFallback && (
              <form onSubmit={handleManualSubmit} className="space-y-3">
                <input
                  required
                  value={empCode}
                  onChange={(e) => setEmpCode(e.target.value)}
                  placeholder="Employee Code (e.g. EMP-001)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                />
                <input
                  required
                  type="password"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder="Employee Kiosk PIN"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm"
                />
                <input
                  value={fallbackReason}
                  onChange={(e) => setFallbackReason(e.target.value)}
                  placeholder="Reason (e.g. Non-biometric opt-in)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-xs"
                />
                <button
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 font-semibold text-sm disabled:opacity-50"
                >
                  {submitting ? "Recording..." : "Record Attendance"}
                </button>
              </form>
            )}
          </div>

          <button
            onClick={() => {
              localStorage.removeItem("authorized_kiosk_token");
              setTokenSaved(false);
              setDeviceToken("");
            }}
            className="text-xs text-slate-500 hover:text-slate-300 underline"
          >
            Unlink Kiosk Token
          </button>
        </div>
      </main>
    </div>
  );
}
