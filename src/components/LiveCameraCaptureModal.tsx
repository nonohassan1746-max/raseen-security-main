import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  SwitchCamera,
  X,
  AlertTriangle,
  Clock,
  User,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { OFFICIAL_HANDOVER_SIGN } from "../constants/officialHandoverSign";

export interface LiveCameraCapturePayload {
  photo: string;
  captureSource: "live_camera";
  capturedAt: string;
  timeZone: string;
  timezoneOffsetMinutes: number;
}

interface LiveCameraCaptureModalProps {
  isOpen: boolean;
  actionLabel: string; // e.g., "استلام الموقع" or "تسليم الموقع" or "استلام الوردية"
  employeeName: string;
  employeeId?: string;
  submitting?: boolean;
  onClose: () => void;
  onConfirmCapture: (payload: LiveCameraCapturePayload) => Promise<void> | void;
}

export const LiveCameraCaptureModal: React.FC<LiveCameraCaptureModalProps> = ({
  isOpen,
  actionLabel,
  employeeName,
  employeeId,
  submitting = false,
  onClose,
  onConfirmCapture,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [cameraState, setCameraState] = useState<"initializing" | "ready" | "error">("initializing");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [capturedAtIso, setCapturedAtIso] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState<Date>(() => new Date());
  const [showReferenceZoom, setShowReferenceZoom] = useState(false);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore track stop error
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      stopStream();
      setCameraState("initializing");
      setErrorMessage(null);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraState("error");
        setErrorMessage(
          "المتصفح الحالي أو الاتصال غير آمن لا يدعم فتح الكاميرا المباشرة. يرجى فتح التطبيق عبر متصفح حديث والسماح بصلاحية الكاميرا."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraState("ready");
      } catch (err: any) {
        setCameraState("error");
        const name = String(err?.name || "");
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setErrorMessage(
            "تم رفض صلاحية الكاميرا. يجب السماح بالوصول إلى كاميرا الجوال لإتمام التصوير المباشر (يُمنع اختيار أو إرفاق أي صور من المعرض نهائياً)."
          );
        } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
          setErrorMessage("لم يتم العثور على كاميرا متصلة في هذا الجهاز.");
        } else {
          setErrorMessage(
            "تعذر تشغيل الكاميرا المباشرة. يرجى التأكد من عدم استخدامها في تطبيق آخر والمحاولة مجدداً."
          );
        }
      }
    },
    [stopStream]
  );

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      setCapturedPhoto(null);
      setCapturedAtIso(null);
      setErrorMessage(null);
      setShowReferenceZoom(false);
      return;
    }

    if (!capturedPhoto) {
      void startCamera(facingMode);
    }

    const clockId = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => {
      window.clearInterval(clockId);
    };
  }, [isOpen, facingMode, capturedPhoto, startCamera, stopStream]);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  if (!isOpen) return null;

  const getResolvedTimeZone = (): string => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return tz && tz.toUpperCase() !== "UTC" ? tz : "Asia/Riyadh";
    } catch {
      return "Asia/Riyadh";
    }
  };

  const formatLocal24 = (d: Date) => {
    const parts = new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(d);
    const map: Record<string, string> = {};
    for (const p of parts) {
      if (p.type !== "literal") map[p.type] = p.value;
    }
    const hour = map.hour === "24" ? "00" : map.hour || "00";
    return {
      date: `${map.year}-${map.month}-${map.day}`,
      time: `${hour}:${map.minute || "00"}`,
    };
  };

  const displayDateObj = capturedAtIso ? new Date(capturedAtIso) : nowClock;
  const { date: formattedDate, time: formattedTimeHHMM } = formatLocal24(displayDateObj);

  const handleCaptureFrame = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setErrorMessage("بانتظار جاهزية البث المباشر للكاميرا...");
      return;
    }

    const maxWidth = 1080;
    const scale = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
    const targetW = Math.round(video.videoWidth * scale);
    const targetH = Math.round(video.videoHeight * scale);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, targetW, targetH);

    // Stamp live verification metadata strip directly onto the captured image
    const captureNow = new Date();
    const { date: stampDate, time: stampTime } = formatLocal24(captureNow);
    const stripHeight = Math.max(44, Math.round(targetH * 0.09));

    ctx.fillStyle = "rgba(6, 24, 44, 0.84)";
    ctx.fillRect(0, targetH - stripHeight, targetW, stripHeight);

    ctx.fillStyle = "#22d3ee";
    ctx.fillRect(0, targetH - stripHeight, targetW, 2);

    const fontSize = Math.max(13, Math.round(targetW * 0.021));
    ctx.font = `bold ${fontSize}px sans-serif`;
    ctx.fillStyle = "#ffffff";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.textAlign = "right";
    const rightText = `${actionLabel} • ${employeeName}${employeeId ? ` (${employeeId})` : ""}`;
    ctx.fillText(rightText, targetW - 14, targetH - stripHeight / 2);

    ctx.direction = "ltr";
    ctx.textAlign = "left";
    ctx.fillStyle = "#67e8f9";
    ctx.fillText(`${stampDate} ${stampTime} • LIVE CAM`, 14, targetH - stripHeight / 2);

    const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
    setCapturedPhoto(dataUrl);
    setCapturedAtIso(captureNow.toISOString());
    stopStream();
  };

  const handleRetake = () => {
    setCapturedPhoto(null);
    setCapturedAtIso(null);
    void startCamera(facingMode);
  };

  const handleSwitchCamera = () => {
    const nextMode = facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextMode);
  };

  const handleSubmitConfirmed = async () => {
    if (!capturedPhoto || !capturedAtIso || submitting) return;
    await onConfirmCapture({
      photo: capturedPhoto,
      captureSource: "live_camera",
      capturedAt: capturedAtIso,
      timeZone: getResolvedTimeZone(),
      timezoneOffsetMinutes: new Date(capturedAtIso).getTimezoneOffset(),
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
      dir="rtl"
    >
      <div className="bg-white dark:bg-[#081d33] border border-cyan-400/50 rounded-2xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-4 py-3.5 flex items-center justify-between border-b-2 border-cyan-400/50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-300">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black">
                التصوير المباشر — {actionLabel}
              </h3>
              <p className="text-[11px] text-cyan-200/90">
                تصوير مباشر بكاميرا الجوال فقط — ممنوع اختيار أو إرفاق صور من المعرض نهائياً
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer disabled:opacity-50"
            title="إغلاق الكاميرا"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5 overflow-y-auto">
          {/* Live Auto Metadata Strip (Read-only, No manual edit) */}
          <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            <div className="flex items-center gap-1.5 min-w-0">
              <User className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
              <div className="truncate">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الموظف</span>
                <strong className="text-slate-900 dark:text-white truncate block">{employeeName}</strong>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">نوع العملية</span>
                <strong className="text-[#0891b2] dark:text-cyan-300">{actionLabel}</strong>
              </div>
            </div>
            <div className="col-span-2 sm:col-span-1 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300 shrink-0" />
              <div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                  {capturedAtIso ? "وقت الالتقاط التلقائي" : "التاريخ والوقت (تلقائي)"}
                </span>
                <strong className="font-mono text-[11px] text-slate-800 dark:text-slate-100" dir="ltr">
                  {formattedDate} • {formattedTimeHHMM}
                </strong>
              </div>
            </div>
          </div>

          {/* Official Reference Plaque Guide (Exact Unmodified Sign) */}
          <div className="bg-rose-50/75 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-500/35 rounded-xl p-2.5 flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setShowReferenceZoom((prev) => !prev)}
                className="w-20 h-14 rounded-lg bg-white border border-rose-200 dark:border-rose-400/40 overflow-hidden shrink-0 relative group cursor-pointer shadow-xs"
                title={showReferenceZoom ? "تصغير صورة اللوحة المرجعية" : "تكبير صورة اللوحة المرجعية"}
              >
                <img
                  src={OFFICIAL_HANDOVER_SIGN.imageUrl}
                  alt={OFFICIAL_HANDOVER_SIGN.titleAr}
                  className="w-full h-full object-contain"
                />
                <span className="absolute bottom-0.5 left-0.5 w-5 h-5 rounded bg-black/65 text-white flex items-center justify-center">
                  {showReferenceZoom ? <ZoomOut className="w-3 h-3" /> : <ZoomIn className="w-3 h-3" />}
                </span>
              </button>
              <div className="min-w-0 flex-1 space-y-0.5 text-[11px]">
                <div className="font-black text-rose-900 dark:text-rose-200">
                  اللوحة الرسمية المطلوب تصويرها بالكاميرا المباشرة
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-snug">
                  وجّه كاميرا الجوال لتصوير لوحة «{OFFICIAL_HANDOVER_SIGN.titleAr}» تصويرًا حقيقياً الآن — يُمنع استخدام الصور المخزنة أو المعرض.
                </p>
              </div>
            </div>
            {showReferenceZoom && (
              <div className="rounded-lg bg-white border border-rose-200 dark:border-rose-500/40 p-1.5">
                <img
                  src={OFFICIAL_HANDOVER_SIGN.imageUrl}
                  alt={OFFICIAL_HANDOVER_SIGN.titleAr}
                  className="w-full max-h-48 object-contain mx-auto"
                />
              </div>
            )}
          </div>

          {/* Camera Viewfinder OR Captured Preview */}
          <div className="relative rounded-2xl overflow-hidden bg-[#030d18] border-2 border-cyan-500/40 aspect-[4/3] flex items-center justify-center">
            {capturedPhoto ? (
              <>
                <img
                  src={capturedPhoto}
                  alt={`صورة ${actionLabel}`}
                  className="w-full h-full object-contain bg-black"
                />
                <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg bg-[#0a2540]/90 border border-cyan-400/50 text-cyan-200 text-[10px] font-black">
                  التقاط مباشر بالكاميرا
                </span>
              </>
            ) : cameraState === "error" ? (
              <div className="p-6 text-center space-y-3 max-w-sm">
                <div className="w-12 h-12 rounded-2xl bg-rose-500/20 border border-rose-400/50 text-rose-300 flex items-center justify-center mx-auto">
                  <AlertTriangle className="w-6 h-6" />
                </div>
                <p className="text-xs sm:text-sm font-bold text-rose-200 leading-relaxed">
                  {errorMessage}
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera(facingMode)}
                  className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة محاولة فتح الكاميرا</span>
                </button>
              </div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {cameraState === "initializing" && (
                  <div className="absolute inset-0 bg-[#04111f]/80 flex flex-col items-center justify-center gap-2 text-cyan-200 text-xs font-bold">
                    <RefreshCw className="w-6 h-6 animate-spin text-cyan-300" />
                    <span>جاري تشغيل الكاميرا المباشرة...</span>
                  </div>
                )}
                {cameraState === "ready" && (
                  <>
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-black/65 border border-rose-400/60 text-white text-[10px] font-bold">
                      الهدف: لوحة ممنوع الدخول (الأشخاص المصرح لهم فقط)
                    </span>
                    <button
                      type="button"
                      onClick={handleSwitchCamera}
                      className="absolute top-3 left-3 px-3 py-1.5 rounded-xl bg-black/60 hover:bg-black/80 text-white border border-white/25 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      title="تبديل الكاميرا (أمامية / خلفية)"
                    >
                      <SwitchCamera className="w-4 h-4 text-cyan-300" />
                      <span>{facingMode === "environment" ? "خلفية" : "أمامية"}</span>
                    </button>
                  </>
                )}
              </>
            )}
          </div>

          {/* Controls */}
          {capturedPhoto ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={handleRetake}
                className="h-11 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-4 h-4" />
                <span>إعادة التصوير المباشر</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmitConfirmed}
                className="h-11 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{submitting ? "جاري الحفظ والتوثيق..." : `اعتماد وإتمام ${actionLabel}`}</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  stopStream();
                  onClose();
                }}
                className="w-full sm:w-auto px-5 h-12 rounded-xl bg-slate-100 dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={cameraState !== "ready"}
                onClick={handleCaptureFrame}
                className="w-full flex-1 h-12 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:bg-slate-300 dark:disabled:bg-[#0b2540] disabled:text-slate-500 text-white text-sm font-black flex items-center justify-center gap-2 shadow-md cursor-pointer disabled:cursor-not-allowed"
              >
                <Camera className="w-5 h-5" />
                <span>التقاط الصورة المباشرة الآن</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
