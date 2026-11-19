import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { OwnerRecoveryCodeStatusSummary } from "../types";

interface OwnerRecoveryCodeManagerProps {
  ownerEmployeeId?: string;
  ownerPhone?: string;
  onSecurityUpdated?: () => void;
}

const TTL_PRESETS = [
  { label: "30 دقيقة", minutes: 30 },
  { label: "ساعتان", minutes: 120 },
  { label: "6 ساعات", minutes: 360 },
  { label: "24 ساعة", minutes: 1440 },
  { label: "72 ساعة", minutes: 4320 },
];

function formatDateTimeAr(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  try {
    return d.toLocaleString("ar-SA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

function formatRemainingCountdown(expiresAt?: string | null, nowMs?: number): string {
  if (!expiresAt) return "—";
  const target = new Date(expiresAt).getTime();
  if (!Number.isFinite(target)) return "—";
  const diffSec = Math.max(0, Math.floor((target - (nowMs ?? Date.now())) / 1000));
  if (diffSec === 0) return "انتهت الصلاحية";
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  if (days > 0) return `${days} يوم و ${hours} ساعة و ${minutes} دقيقة`;
  if (hours > 0) return `${hours} ساعة و ${minutes} دقيقة`;
  return `${minutes} دقيقة و ${seconds} ثانية`;
}

export const OwnerRecoveryCodeManager: React.FC<OwnerRecoveryCodeManagerProps> = ({
  ownerEmployeeId,
  ownerPhone,
  onSecurityUpdated,
}) => {
  const [statusData, setStatusData] = useState<OwnerRecoveryCodeStatusSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [issuing, setIssuing] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);

  const [codeMode, setCodeMode] = useState<"auto" | "custom">("auto");
  const [customCode, setCustomCode] = useState("");
  const [expiryMode, setExpiryMode] = useState<"preset" | "datetime">("preset");
  const [selectedMinutes, setSelectedMinutes] = useState<number>(120);
  const [customExpiresAt, setCustomExpiresAt] = useState<string>(() => {
    const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  });

  const [revealedCode, setRevealedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const fetchStatus = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/owner/recovery-code");
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.recoveryCodeStatus) {
        setStatusData(data.recoveryCodeStatus);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  // Live 1-second countdown while code is active
  useEffect(() => {
    if (statusData?.status !== "active") return;
    const timer = setInterval(() => {
      const next = Date.now();
      setNowMs(next);
      if (statusData.expiresAt && next >= new Date(statusData.expiresAt).getTime()) {
        setStatusData((prev) => (prev ? { ...prev, status: "expired", remainingMinutes: 0 } : prev));
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [statusData?.status, statusData?.expiresAt]);

  const handleIssueCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setConfirmRevoke(false);

    if (codeMode === "custom") {
      const clean = customCode.trim().replace(/\s+/g, "").toUpperCase();
      if (clean.length < 8) {
        setNotice({ type: "error", text: "رمز الدخول المؤقت المخصص يجب ألا يقل عن 8 خانات." });
        return;
      }
      if (!/^[A-Z0-9-]+$/.test(clean)) {
        setNotice({ type: "error", text: "يُسمح في الرمز المخصص بالأحرف الإنجليزية والأرقام والشرطة (-) فقط." });
        return;
      }
    }

    const payload: Record<string, unknown> = {};
    if (codeMode === "custom") {
      payload.customCode = customCode.trim().toUpperCase();
    }
    if (expiryMode === "datetime") {
      if (!customExpiresAt) {
        setNotice({ type: "error", text: "يرجى تحديد تاريخ ووقت انتهاء الصلاحية." });
        return;
      }
      payload.expiresAt = new Date(customExpiresAt).toISOString();
    } else {
      payload.expiresInMinutes = selectedMinutes;
    }

    setIssuing(true);
    try {
      const res = await fetch("/api/owner/recovery-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "error", text: data.error || "تعذر إصدار رمز الدخول المؤقت." });
        return;
      }
      if (data.recoveryCodeStatus) {
        setStatusData(data.recoveryCodeStatus);
      }
      if (data.oneTimeCode) {
        setRevealedCode(String(data.oneTimeCode));
        setCopied(false);
      }
      setCustomCode("");
      setNotice({
        type: "success",
        text: data.message || "تم تعيين رمز الدخول المؤقت لمرة واحدة بنجاح.",
      });
      onSecurityUpdated?.();
    } catch {
      setNotice({ type: "error", text: "تعذر الاتصال بالخادم." });
    } finally {
      setIssuing(false);
    }
  };

  const handleRevokeCode = async () => {
    setNotice(null);
    setRevoking(true);
    try {
      const res = await fetch("/api/owner/recovery-code", { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({ type: "error", text: data.error || "تعذر إلغاء رمز الدخول المؤقت." });
        return;
      }
      if (data.recoveryCodeStatus) {
        setStatusData(data.recoveryCodeStatus);
      }
      setRevealedCode(null);
      setConfirmRevoke(false);
      setNotice({ type: "success", text: data.message || "تم إلغاء رمز الدخول المؤقت نهائياً." });
      onSecurityUpdated?.();
    } catch {
      setNotice({ type: "error", text: "تعذر الاتصال بالخادم." });
    } finally {
      setRevoking(false);
    }
  };

  const handleCopyCode = async () => {
    if (!revealedCode) return;
    try {
      await navigator.clipboard.writeText(revealedCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setNotice({ type: "error", text: "تعذر النسخ التلقائي — يمكنك تحديد الرمز ونسخه يدوياً." });
    }
  };

  const currentStatus = statusData?.status || "none";

  const statusBadge = (() => {
    switch (currentStatus) {
      case "active":
        return {
          label: "نشط — صالح للاستخدام لمرة واحدة",
          cls: "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/35",
          icon: CheckCircle2,
        };
      case "used":
        return {
          label: "مُستخدم — تم استهلاكه بالكامل",
          cls: "bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/35",
          icon: ShieldCheck,
        };
      case "expired":
        return {
          label: "منتهي الصلاحية",
          cls: "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/35",
          icon: Clock,
        };
      case "invalidated":
        return {
          label: "مُلغى ومُبطل نهائياً",
          cls: "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/35",
          icon: ShieldAlert,
        };
      default:
        return {
          label: "لا يوجد رمز مؤقت نشط",
          cls: "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#184468]",
          icon: KeyRound,
        };
    }
  })();

  const StatusIcon = statusBadge.icon;

  return (
    <section
      aria-label="إدارة رمز الدخول المؤقت للمالك"
      className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#cadce9] dark:border-[#184468] pb-3.5">
        <div className="space-y-0.5">
          <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0891b2]" />
            <span>إدارة رمز الدخول المؤقت للمالك (Activation Code)</span>
          </h2>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            إنشاء ومراقبة رمز دخول احتياطي يُستخدم <strong>لمرة واحدة فقط</strong> لحساب المالك الرئيسي (
            <span className="font-mono font-bold text-[#0a2540] dark:text-cyan-300">
              {ownerEmployeeId || "OWN-001"}
            </span>
            {ownerPhone ? ` / ${ownerPhone}` : ""}) مع صلاحية محددة وتشفير كامل في قاعدة البيانات.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-bold text-[11px] ${statusBadge.cls}`}>
            <StatusIcon className="w-3.5 h-3.5" />
            <span>{statusBadge.label}</span>
          </span>
          <button
            type="button"
            onClick={() => void fetchStatus()}
            disabled={loading}
            title="تحديث حالة الرمز"
            className="h-8 w-8 rounded-lg border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 hover:border-[#0891b2] flex items-center justify-center cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Inline Feedback Notice */}
      {notice && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            notice.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* One-Time Plaintext Reveal Box (Shown ONCE immediately after creation) */}
      {revealedCode && (
        <div className="p-4 rounded-2xl bg-gradient-to-l from-[#0a2540] to-[#06182c] border-2 border-amber-400/70 text-white space-y-2.5 shadow-md">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-300 font-black text-xs">
              <Sparkles className="w-4 h-4" />
              <span>رمز الدخول المؤقت الجديد (يُعرض لمرة واحدة فقط — انسخه واحفظه بمكان آمن)</span>
            </div>
            <button
              type="button"
              onClick={() => setRevealedCode(null)}
              className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
              title="إخفاء الرمز"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div
              dir="ltr"
              className="flex-1 px-4 py-2.5 rounded-xl bg-[#04101f] border border-cyan-400/45 text-center font-mono text-base sm:text-lg font-black tracking-widest text-cyan-300 select-all"
            >
              {revealedCode}
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="h-11 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors shrink-0"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? "تم النسخ بنجاح" : "نسخ الرمز"}</span>
            </button>
          </div>

          <p className="text-[11px] text-cyan-100/85 leading-relaxed">
            يُستخدم هذا الرمز من بوابة دخول المالك المستقلة ← تبويب <strong>«رمز دخول مؤقت»</strong> مع المعرّف{" "}
            <span className="font-mono font-bold text-amber-200">{ownerEmployeeId || "OWN-001"}</span>. بمجرد استخدامه مرة واحدة يُبطل تلقائياً ويُطلب تعيين كلمة مرور رسمية جديدة.
          </p>
        </div>
      )}

      {/* Main 2-Column Content: Status & Controls + Issue New Code Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Column 1: Current Activation Code Status & Lifecycle Controls */}
        <div className="rounded-2xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] p-4 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4 text-[#0891b2]" />
                <span>حالة الرمز المؤقت الحالي وصلاحيته</span>
              </span>
              {statusData?.hasRecord && statusData.codeHint && (
                <span
                  dir="ltr"
                  className="px-2 py-0.5 rounded-md bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono text-[11px] font-bold text-[#0a2540] dark:text-cyan-300"
                >
                  {statusData.codeHint}
                </span>
              )}
            </div>

            {statusData?.hasRecord ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11.5px]">
                <div className="p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]">
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">تاريخ الإصدار</div>
                  <div className="font-bold text-[#0a2540] dark:text-white mt-0.5 tabular-nums">
                    {formatDateTimeAr(statusData.createdAt)}
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]">
                  <div className="text-[10.5px] text-slate-500 dark:text-slate-400">تاريخ انتهاء الصلاحية</div>
                  <div className="font-bold text-[#0a2540] dark:text-white mt-0.5 tabular-nums">
                    {formatDateTimeAr(statusData.expiresAt)}
                  </div>
                </div>

                <div className="sm:col-span-2 p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      {currentStatus === "active"
                        ? "الوقت المتبقي قبل الانتهاء"
                        : currentStatus === "used"
                        ? "وقت الاستخدام الفعلي"
                        : currentStatus === "invalidated"
                        ? "تاريخ الإلغاء اليدوي"
                        : "حالة الانتهاء"}
                    </div>
                    <div
                      className={`font-black mt-0.5 ${
                        currentStatus === "active"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : currentStatus === "expired"
                          ? "text-amber-700 dark:text-amber-300"
                          : currentStatus === "invalidated"
                          ? "text-rose-700 dark:text-rose-300"
                          : "text-[#0891b2] dark:text-cyan-300"
                      }`}
                    >
                      {currentStatus === "active"
                        ? formatRemainingCountdown(statusData.expiresAt, nowMs)
                        : currentStatus === "used"
                        ? formatDateTimeAr(statusData.usedAt)
                        : currentStatus === "invalidated"
                        ? formatDateTimeAr(statusData.invalidatedAt)
                        : "انتهت مدة الصلاحية المحددة"}
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                    استخدام لمرة واحدة
                  </span>
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl bg-white dark:bg-[#081d33] border border-dashed border-[#cadce9] dark:border-[#184468] text-center space-y-1">
                <div className="font-bold text-slate-700 dark:text-slate-200">
                  لا يوجد رمز دخول مؤقت نشط حالياً
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  الحساب محمي بكلمة المرور الرسمية فقط. يمكنك إصدار رمز مؤقت عند الحاجة للاستعادة الاحتياطية.
                </p>
              </div>
            )}
          </div>

          {/* Revoke Active Code Action */}
          {currentStatus === "active" && (
            <div className="pt-2 border-t border-[#cadce9] dark:border-[#184468]">
              {!confirmRevoke ? (
                <button
                  type="button"
                  onClick={() => setConfirmRevoke(true)}
                  className="w-full h-9 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>إلغاء وإبطال الرمز المؤقت النشط فوراً</span>
                </button>
              ) : (
                <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-500/40 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-rose-800 dark:text-rose-200">
                    تأكيد إبطال الرمز المؤقت نهائياً؟
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleRevokeCode}
                      disabled={revoking}
                      className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] cursor-pointer disabled:opacity-60"
                    >
                      {revoking ? "جارٍ الإلغاء..." : "نعم، إبطال الآن"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmRevoke(false)}
                      className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 font-bold text-[11px] cursor-pointer"
                    >
                      تراجع
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Column 2: Issue / Assign New One-Time Activation Code */}
        <form
          onSubmit={handleIssueCode}
          className="rounded-2xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] p-4 space-y-3"
        >
          <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#0891b2]" />
            <span>تعيين أو إصدار رمز دخول مؤقت جديد</span>
          </div>

          {/* Code Generation Mode */}
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]">
            <button
              type="button"
              onClick={() => setCodeMode("auto")}
              className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                codeMode === "auto"
                  ? "bg-[#0a2540] text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0d2d4d]"
              }`}
            >
              توليد عشوائي آمن (موصى به)
            </button>
            <button
              type="button"
              onClick={() => setCodeMode("custom")}
              className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                codeMode === "custom"
                  ? "bg-[#0a2540] text-white"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0d2d4d]"
              }`}
            >
              تعيين رمز مخصص
            </button>
          </div>

          {codeMode === "custom" && (
            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                الرمز المخصص (8 خانات فأكثر — أحرف إنجليزية وأرقام وشرطة)
              </label>
              <input
                type="text"
                dir="ltr"
                required
                minLength={8}
                maxLength={32}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                placeholder="مثال: RSN-2026-OWNER9"
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono text-xs text-[#0a2540] dark:text-white focus:outline-none focus:border-[#0891b2]"
              />
            </div>
          )}

          {/* Expiry Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                صلاحية الرمز المؤقت
              </label>
              <button
                type="button"
                onClick={() => setExpiryMode((m) => (m === "preset" ? "datetime" : "preset"))}
                className="text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
              >
                {expiryMode === "preset" ? "تحديد تاريخ وساعة مخصصة" : "اختيار مدة جاهزة"}
              </button>
            </div>

            {expiryMode === "preset" ? (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                {TTL_PRESETS.map((preset) => (
                  <button
                    key={preset.minutes}
                    type="button"
                    onClick={() => setSelectedMinutes(preset.minutes)}
                    className={`py-2 px-1.5 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                      selectedMinutes === preset.minutes
                        ? "bg-[#0891b2] text-white border-[#0891b2]"
                        : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            ) : (
              <input
                type="datetime-local"
                dir="ltr"
                required
                value={customExpiresAt}
                onChange={(e) => setCustomExpiresAt(e.target.value)}
                className="w-full h-10 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono text-xs text-[#0a2540] dark:text-white focus:outline-none focus:border-[#0891b2]"
              />
            )}
          </div>

          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 leading-relaxed">
            إصدار رمز جديد يستبدل تلقائياً أي رمز سابق ويوثّق العملية في سجل الأمان. لا يُخزن الرمز كنص صريح أبداً.
          </p>

          <button
            type="submit"
            disabled={issuing}
            className="w-full h-10 px-4 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/35 font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-60"
          >
            <KeyRound className="w-4 h-4 text-amber-300" />
            <span>
              {issuing
                ? "جارٍ التشفير والإصدار..."
                : currentStatus === "active"
                ? "إصدار رمز مؤقت جديد (يستبدل النشط)"
                : "إصدار وتفعيل رمز الدخول المؤقت"}
            </span>
          </button>
        </form>
      </div>
    </section>
  );
};
