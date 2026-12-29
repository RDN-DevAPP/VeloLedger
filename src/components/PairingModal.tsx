import { useEffect, useRef, useState } from "react";
import {
  X,
  QrCode,
  ClipboardPaste,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Camera,
  Laptop,
  ArrowRight,
  ShieldCheck,
} from "lucide-react";
import { api, extractErrorMessage } from "../lib/api";
import { useI18n } from "../lib/i18n";
import type { ClientPairResult } from "../types/sync";

interface PairingModalProps {
  open: boolean;
  onClose: () => void;
  onPaired: (result: ClientPairResult) => Promise<void> | void;
}

type PairingStep = "idle" | "verifying" | "snapshot" | "done" | "error";

function suggestDeviceName(): string {
  const ua = typeof navigator !== "undefined" ? navigator.userAgent.toLowerCase() : "";
  if (ua.includes("android")) return "Kasir-Android";
  if (ua.includes("iphone") || ua.includes("ipad")) return "VeloLedger-iOS";
  if (ua.includes("mac")) return "MacBook-Akuntansi";
  if (ua.includes("win")) return "PC-Akuntansi-01";
  return "Linux-Workstation-01";
}

interface BarcodeDetectorLike {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
}

export function PairingModal({ open, onClose, onPaired }: PairingModalProps) {
  const { tr } = useI18n();
  const [activeTab, setActiveTab] = useState<"paste" | "scan">("paste");
  const [deviceName, setDeviceName] = useState(suggestDeviceName);
  const [connectionString, setConnectionString] = useState("");
  const [step, setStep] = useState<PairingStep>("idle");
  const [error, setError] = useState<string | null>(null);
  const [pairResult, setPairResult] = useState<ClientPairResult | null>(null);

  // Camera QR scan state
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setScanning(false);
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      setStep("idle");
      setError(null);
      setPairResult(null);
      setCameraError(null);
      setActiveTab("paste");
    }
    return () => {
      stopCamera();
    };
  }, [open]);

  useEffect(() => {
    if (!open || activeTab !== "scan") {
      stopCamera();
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;

    const startScanner = async () => {
      setCameraError(null);
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          tr(
            "Kamera tidak tersedia di perangkat ini. Silakan gunakan tab 'Tempel Token'.",
            "Camera is unavailable on this device. Please use the 'Paste Token' tab."
          )
        );
        return;
      }

      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
        }
      ).BarcodeDetector;

      if (!DetectorCtor) {
        setCameraError(
          tr(
            "Pemindai QR kamera tidak didukung di WebView ini. Gunakan tab 'Tempel Token' untuk menempelkan token koneksi dari Admin.",
            "Camera QR scanning is not supported in this WebView. Switch to 'Paste Token' to paste the connection token from Admin."
          )
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setScanning(true);

        const detector = new DetectorCtor({ formats: ["qr_code"] });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const barcodes = await detector.detect(videoRef.current);
            const raw = barcodes.find((b) => b.rawValue)?.rawValue;
            if (raw && raw.trim().length > 0) {
              setConnectionString(raw.trim());
              stopCamera();
              setActiveTab("paste");
              return;
            }
          } catch {
            // ignore transient frame errors
          }
          rafId = requestAnimationFrame(() => {
            void tick();
          });
        };
        rafId = requestAnimationFrame(() => {
          void tick();
        });
      } catch {
        setCameraError(
          tr(
            "Izin kamera ditolak atau kamera tidak ditemukan. Gunakan tab 'Tempel Token'.",
            "Camera permission denied or no camera found. Please use the 'Paste Token' tab."
          )
        );
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      if (rafId !== null) cancelAnimationFrame(rafId);
      stopCamera();
    };
  }, [open, activeTab, tr]);

  if (!open) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = deviceName.trim();
    const cleanedToken = connectionString.trim();
    if (!cleanedName) {
      setError(tr("Nama perangkat wajib diisi.", "Device name is required."));
      return;
    }
    if (!cleanedToken) {
      setError(tr("Token koneksi wajib diisi.", "Connection token is required."));
      return;
    }

    setError(null);
    setStep("verifying");

    try {
      const result = await api.pairWithAdminServer({
        connection_string: cleanedToken,
        device_name: cleanedName,
      });
      setPairResult(result);
      setStep("snapshot");
      await api.syncInitialSnapshot();
      setStep("done");
      await onPaired(result);
    } catch (err) {
      setStep("error");
      setError(extractErrorMessage(err));
    }
  };

  const isBusy = step === "verifying" || step === "snapshot";

  const stepRow = (
    idx: number,
    label: string,
    status: "pending" | "active" | "done" | "error"
  ) => (
    <div
      key={idx}
      className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-all ${
        status === "done"
          ? "bg-emerald-50/70 border-emerald-200 text-emerald-800"
          : status === "active"
          ? "bg-amber-50/70 border-amber-200 text-amber-900"
          : status === "error"
          ? "bg-rose-50/70 border-rose-200 text-rose-800"
          : "bg-[#F8FAFC] border-slate-200/80 text-slate-400"
      }`}
    >
      {status === "done" ? (
        <CheckCircle2 className="w-4 h-4 text-[#10B981] shrink-0" />
      ) : status === "active" ? (
        <Loader2 className="w-4 h-4 text-[#D97706] animate-spin shrink-0" />
      ) : status === "error" ? (
        <AlertCircle className="w-4 h-4 text-[#E11D48] shrink-0" />
      ) : (
        <span className="w-4 h-4 rounded-full border border-slate-300 flex items-center justify-center text-[10px] font-bold shrink-0">
          {idx}
        </span>
      )}
      <span>{label}</span>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 backdrop-blur-sm p-4">
      <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200/80 overflow-hidden">
        {/* Header */}
        <div className="bg-[#0F172A] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#10B981]/20 border border-[#10B981]/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-[#10B981]" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold tracking-tight truncate">
                {tr("Hubungkan ke Server Admin", "Connect to Admin Server")}
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                {tr(
                  "Pairing sekali saja — token tersimpan permanen & mendukung mode offline",
                  "One-time pairing — token is saved permanently & supports offline work"
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {step === "idle" || step === "error" ? (
            <form onSubmit={handleConnect} className="space-y-4">
              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#E11D48]" />
                  <span className="break-words">{error}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {tr("Nama Perangkat", "Device Name")}
                </label>
                <div className="relative">
                  <Laptop className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                    required
                    placeholder="Kasir-Android / PC-Akuntansi-01"
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981]"
                  />
                </div>
              </div>

              {/* Tabs */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F8FAFC] border border-slate-200/80">
                <button
                  type="button"
                  onClick={() => setActiveTab("paste")}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                    activeTab === "paste"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-slate-500 hover:text-[#0F172A]"
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-[#10B981]" />
                  {tr("Tempel Token Koneksi", "Paste Connection Token")}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("scan")}
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold transition-all ${
                    activeTab === "scan"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-slate-500 hover:text-[#0F172A]"
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5 text-[#D97706]" />
                  {tr("Scan QR Code", "Scan QR Code")}
                </button>
              </div>

              {activeTab === "paste" ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {tr("Token Koneksi (Base64 dari Admin)", "Connection Token (Base64 from Admin)")}
                  </label>
                  <textarea
                    rows={4}
                    value={connectionString}
                    onChange={(e) => setConnectionString(e.target.value)}
                    placeholder={tr(
                      "Tempel token koneksi yang dibuat oleh Admin di Pengaturan → Sinkronisasi & Server...",
                      "Paste the connection token generated by Admin in Settings → Sync & Server..."
                    )}
                    className="w-full px-3 py-2.5 text-xs font-financial rounded-xl border border-slate-200 bg-[#F8FAFC] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#10B981]/30 focus:border-[#10B981] break-all"
                  />
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4 space-y-3 text-center">
                  {cameraError ? (
                    <div className="space-y-3 py-2">
                      <Camera className="w-8 h-8 text-slate-400 mx-auto" />
                      <p className="text-xs text-slate-600">{cameraError}</p>
                      <button
                        type="button"
                        onClick={() => setActiveTab("paste")}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0F172A] text-white text-xs font-semibold"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        {tr("Beralih ke Tempel Token", "Switch to Paste Token")}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative rounded-xl overflow-hidden bg-black aspect-video max-h-56 mx-auto">
                        <video
                          ref={videoRef}
                          muted
                          playsInline
                          className="w-full h-full object-cover"
                        />
                        {scanning && (
                          <div className="absolute inset-0 border-2 border-[#10B981]/70 rounded-xl pointer-events-none" />
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {tr(
                          "Arahkan kamera ke QR Code di layar Server Admin...",
                          "Point the camera at the QR Code on the Admin Server screen..."
                        )}
                      </p>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  {tr("Batal", "Cancel")}
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shadow-sm transition-all"
                >
                  {tr("Hubungkan Sekarang", "Connect Now")}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3 py-1">
              {stepRow(
                1,
                tr(
                  "Menghubungi Server Admin & Memverifikasi Token...",
                  "Contacting Admin Server & Verifying Token..."
                ),
                step === "verifying" ? "active" : "done"
              )}
              {stepRow(
                2,
                tr(
                  "Mengunduh Data Awal Perusahaan (Snapshot)...",
                  "Downloading Initial Company Data (Snapshot)..."
                ),
                step === "verifying" ? "pending" : step === "snapshot" ? "active" : "done"
              )}
              {stepRow(
                3,
                tr(
                  "Berhasil Terhubung! Token tersimpan permanen di perangkat ini.",
                  "Connected Successfully! Token is saved permanently on this device."
                ),
                step === "done" ? "done" : "pending"
              )}

              {step === "done" && pairResult && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-1.5 text-xs text-emerald-900 mt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-700 font-medium">
                      {tr("Prefix Dokumen Perangkat", "Device Document Prefix")}
                    </span>
                    <span className="font-financial font-bold px-2 py-0.5 rounded-md bg-white border border-emerald-200">
                      {pairResult.device_prefix}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-emerald-700 font-medium">
                      {tr("Akun Terhubung", "Linked Account")}
                    </span>
                    <span className="font-semibold">
                      {pairResult.user.full_name} ({pairResult.user.role})
                    </span>
                  </div>
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-semibold shadow-sm"
                    >
                      {tr("Selesai & Mulai Bekerja", "Done & Start Working")}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
