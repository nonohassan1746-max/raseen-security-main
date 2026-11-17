import React, { useCallback, useEffect, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  Compass,
  FlaskConical,
  Info,
  LocateFixed,
  LogOut,
  MapPin,
  Navigation,
  RefreshCw,
  Rocket,
  RotateCcw,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  WifiOff,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  MinistryGeofenceConfig,
  MinistryGeofenceDashboardResponse,
  MinistryGeofenceEmployeeState,
  MinistryGeofenceEventLog,
  MinistryGeofenceStatus,
} from "../types";
import { LiveCameraCaptureModal, LiveCameraCapturePayload } from "./LiveCameraCaptureModal";
import {
  acquireSingleGeofenceFix,
  detectDevicePlatform,
  inspectBackgroundLocationCapabilities,
  isRunningStandalonePWA,
  PlatformGeofenceAuditResult,
} from "../utils/geofencePlatformAudit";
import { MinistryGeofenceMonitorSnapshot } from "../hooks/useMinistryGeofenceMonitor";
import { useSyncRefresh } from "../utils/syncBus";

interface MinistryGeofenceViewProps {
  onBack?: () => void;
  forceEmployeeView?: boolean;
  monitor?: MinistryGeofenceMonitorSnapshot;
}

function getClientTimeZone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.toUpperCase() !== "UTC" ? tz : "Asia/Riyadh";
  } catch {
    return "Asia/Riyadh";
  }
}

function formatIsoTimeArabic(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleTimeString("ar-SA", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
  } catch {
    return "—";
  }
}

function getStatusVisual(status: MinistryGeofenceStatus): {
  label: string;
  dot: string;
  badgeClass: string;
} {
  switch (status) {
    case "inside_ministry":
      return {
        label: "داخل المنشأة 🟢",
        dot: "🟢",
        badgeClass:
          "bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-500/40",
      };
    case "outside_ministry":
      return {
        label: "خارج المنشأة 🔴",
        dot: "🔴",
        badgeClass:
          "bg-rose-50 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-500/40",
      };
    case "location_unavailable":
      return {
        label: "الموقع غير متاح ⚪",
        dot: "⚪",
        badgeClass:
          "bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800/70 dark:text-slate-200 dark:border-slate-600",
      };
    case "stopped":
    default:
      return {
        label: "متوقف (خارج الدوام / انصراف)",
        dot: "⏹️",
        badgeClass:
          "bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-500/40",
      };
  }
}

function getEventTypeLabel(eventType: MinistryGeofenceEventLog["eventType"]): {
  label: string;
  badgeClass: string;
} {
  switch (eventType) {
    case "left_perimeter":
      return {
        label: "مغادرة النطاق 🔴",
        badgeClass:
          "bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-500/40",
      };
    case "returned_perimeter":
      return {
        label: "عودة إلى المنشأة 🟢",
        badgeClass:
          "bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-500/40",
      };
    case "check_in_verified":
      return {
        label: "حضور بالتصوير",
        badgeClass:
          "bg-cyan-100 text-cyan-800 border-cyan-300 dark:bg-cyan-950/70 dark:text-cyan-200 dark:border-cyan-500/40",
      };
    case "location_unavailable":
      return {
        label: "الموقع غير متاح ⚪",
        badgeClass:
          "bg-slate-200 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-600",
      };
    case "check_out_stopped":
      return {
        label: "انصراف وإيقاف تلقائي",
        badgeClass:
          "bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-200 dark:border-amber-500/40",
      };
    case "outside_shift_stopped":
    default:
      return {
        label: "إيقاف (انتهاء ساعات الوردية)",
        badgeClass:
          "bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-950/70 dark:text-indigo-200 dark:border-indigo-500/40",
      };
  }
}

export const MinistryGeofenceView: React.FC<MinistryGeofenceViewProps> = ({
  onBack,
  forceEmployeeView = false,
  monitor,
}) => {
  const { user } = useAuth();
  const isManager = !forceEmployeeView && user?.role === "manager";

  const [subTab, setSubTab] = useState<"supervisor" | "employee" | "diagnostics">(
    isManager ? "supervisor" : "employee"
  );
  const [dashboard, setDashboard] = useState<MinistryGeofenceDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Manual config form state
  const [ministryName, setMinistryName] = useState("مقر المنشأة الرسمي");
  const [radiusMeters, setRadiusMeters] = useState<number>(50);
  const [latInput, setLatInput] = useState<string>("21.5433");
  const [lngInput, setLngInput] = useState<string>("39.1728");
  const [enforceShiftHoursOnly, setEnforceShiftHoursOnly] = useState(true);
  const [staleTimeoutSeconds, setStaleTimeoutSeconds] = useState<number>(120);
  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);

  // Employee live camera check-in modal
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [submittingCheckIn, setSubmittingCheckIn] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<string | null>(null);

  // Device capability diagnostics
  const [capabilityReport, setCapabilityReport] = useState<PlatformGeofenceAuditResult | null>(null);

  const showMessage = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 5000);
  };

  useEffect(() => {
    setSubTab(isManager ? "supervisor" : "employee");
  }, [isManager]);

  const fetchDashboard = useCallback(
    async (silent = false) => {
      if (!user?.id) return;
      if (!silent) setLoading(true);
      try {
        const tz = getClientTimeZone();
        const res = await fetch(
          `/api/ministry-geofence/dashboard?userId=${encodeURIComponent(user.id)}&role=${encodeURIComponent(
            isManager ? "manager" : "employee"
          )}&timeZone=${encodeURIComponent(tz)}`,
          {
            cache: "no-store",
            headers: {
              "x-user-id": user.id,
              "x-user-role": isManager ? "manager" : "employee",
            },
          }
        );
        if (!res.ok) return;
        const data: MinistryGeofenceDashboardResponse = await res.json();
        setDashboard(data);
        if (data.config) {
          setMinistryName(data.config.ministryName || "مقر المنشأة الرسمي");
          setRadiusMeters(data.config.radiusMeters ?? 50);
          setLatInput(String(data.config.ministryCoords?.lat ?? 21.5433));
          setLngInput(String(data.config.ministryCoords?.lng ?? 39.1728));
          setEnforceShiftHoursOnly(Boolean(data.config.enforceShiftHoursOnly));
          setStaleTimeoutSeconds(data.config.staleTimeoutSeconds ?? 120);
        }
      } catch (err: any) {
        if (!silent) showMessage("error", err?.message || "تعذر تحميل بيانات نطاق المنشأة.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user?.id, isManager]
  );

  const loadDiagnostics = useCallback(async () => {
    const report = await inspectBackgroundLocationCapabilities();
    setCapabilityReport(report);
  }, []);

  useEffect(() => {
    void fetchDashboard(false);
    void loadDiagnostics();
  }, [fetchDashboard, loadDiagnostics]);

  useSyncRefresh(
    ["ministry_geofence", "attendance", "settings", "notifications"],
    () => {
      void fetchDashboard(true);
    },
    Boolean(user?.id)
  );

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/ministry-geofence/config", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          ministryName,
          radiusMeters: Number(radiusMeters),
          ministryCoords: {
            lat: Number(latInput),
            lng: Number(lngInput),
          },
          enforceShiftHoursOnly,
          staleTimeoutSeconds: Number(staleTimeoutSeconds),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر حفظ الإعدادات.");
      showMessage("success", data.message || "تم حفظ إعدادات نطاق المنشأة.");
      await fetchDashboard(true);
    } catch (err: any) {
      showMessage("error", err?.message || "تعذر حفظ إعدادات نطاق المنشأة.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleCaptureCurrentHq = async () => {
    setBusyAction(true);
    const fix = await acquireSingleGeofenceFix(12000);
    setBusyAction(false);
    if (fix.ok && fix.coords) {
      setLatInput(String(fix.coords.lat));
      setLngInput(String(fix.coords.lng));
      showMessage(
        "success",
        `تم التقاط إحداثيات موقعك الحالي (${fix.coords.lat}, ${fix.coords.lng}) بدقة ~${fix.accuracyMeters ?? "?"}م — اضغط حفظ الإعدادات لاعتمادها.`
      );
    } else {
      showMessage("error", fix.unavailableReason || "تعذر التقاط إحداثيات الموقع الحالي.");
    }
  };

  const handlePublishFeature = async () => {
    if (!user?.id) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/ministry-geofence/publish", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر اعتماد الميزة.");
      setConfirmPublishOpen(false);
      showMessage("success", data.message || "تم اعتماد وتفعيل الميزة لجميع الموظفين.");
      await fetchDashboard(true);
      await monitor?.refreshMonitorStatus();
    } catch (err: any) {
      showMessage("error", err?.message || "تعذر اعتماد الميزة.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleRevertTrial = async () => {
    if (!user?.id) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/ministry-geofence/revert-trial", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر الإرجاع للوضع التجريبي.");
      showMessage("success", data.message);
      await fetchDashboard(true);
      await monitor?.refreshMonitorStatus();
    } catch (err: any) {
      showMessage("error", err?.message || "تعذر الإرجاع للوضع التجريبي.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleTrialSimulate = async (
    action:
      | "simulate_checkin_inside"
      | "simulate_leave"
      | "simulate_return"
      | "simulate_unavailable"
      | "simulate_checkout_stop"
      | "clear_trial_simulations"
  ) => {
    if (!user?.id) return;
    setBusyAction(true);
    try {
      const res = await fetch("/api/ministry-geofence/trial-simulate", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          action,
          timeZone: getClientTimeZone(),
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تنفيذ المحاكاة.");
      showMessage("success", data.message);
      await fetchDashboard(true);
    } catch (err: any) {
      showMessage("error", err?.message || "تعذر تنفيذ المحاكاة.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmPhotoCheckIn = async (payload: LiveCameraCapturePayload) => {
    if (!user?.id) return;
    setSubmittingCheckIn(true);
    try {
      const fix = await acquireSingleGeofenceFix(10000);
      const res = await fetch("/api/ministry-geofence/check-in", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          photo: payload.photo,
          captureSource: payload.captureSource,
          coords: fix.ok ? fix.coords : null,
          accuracyMeters: fix.accuracyMeters,
          locationAvailable: fix.ok,
          unavailableReason: fix.unavailableReason,
          devicePlatform: detectDevicePlatform(),
          isStandalonePWA: isRunningStandalonePWA(),
          timeZone: payload.timeZone || getClientTimeZone(),
          timezoneOffsetMinutes: payload.timezoneOffsetMinutes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تسجيل الحضور بالتصوير.");
      setIsCameraOpen(false);
      showMessage("success", data.message);
      await fetchDashboard(true);
      await monitor?.refreshMonitorStatus();
      await loadDiagnostics();
    } catch (err: any) {
      showMessage("error", err?.message || "تعذر إتمام تسجيل الحضور.");
    } finally {
      setSubmittingCheckIn(false);
    }
  };

  const handleGeofenceCheckOut = async () => {
    if (!user?.id) return;
    setBusyAction(true);
    try {
      const fix = await acquireSingleGeofenceFix(7000);
      const res = await fetch("/api/ministry-geofence/check-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          coords: fix.ok ? fix.coords : null,
          timeZone: getClientTimeZone(),
          timezoneOffsetMinutes: new Date().getTimezoneOffset(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تسجيل الانصراف.");
      showMessage("success", data.message);
      await fetchDashboard(true);
      await monitor?.refreshMonitorStatus();
    } catch (err: any) {
      showMessage("error", err?.message || "تعذر تسجيل الانصراف.");
    } finally {
      setBusyAction(false);
    }
  };

  const handleGrantConsentAndVerify = async () => {
    setBusyAction(true);
    const ok = monitor
      ? await monitor.grantConsentAndVerifyNow()
      : (await acquireSingleGeofenceFix(10000)).ok;
    await loadDiagnostics();
    await fetchDashboard(true);
    setBusyAction(false);
    if (ok) {
      showMessage("success", "تم تفعيل صلاحية الموقع والتحقق من إحداثيات الجهاز بنجاح.");
    } else {
      showMessage(
        "error",
        "تعذر قراءة موقع الجهاز (تم الرفض أو الإشارة غير متاحة) — ستظهر الحالة (الموقع غير متاح ⚪) دون تسجيل خروج."
      );
    }
  };

  const config: MinistryGeofenceConfig | undefined = dashboard?.config;
  const myState: MinistryGeofenceEmployeeState | null = dashboard?.myState || null;
  const shiftWin = dashboard?.myShiftWindow;
  const summary = dashboard?.summary || {
    insideCount: 0,
    outsideCount: 0,
    unavailableCount: 0,
    activeMonitoredCount: 0,
    todayDeparturesCount: 0,
    todayReturnsCount: 0,
  };

  if (!loading && dashboard && !dashboard.canAccessFeature) {
    return (
      <div className="p-4 sm:p-6 max-w-2xl mx-auto" dir="rtl">
        <div className="bg-white dark:bg-[#09213a] border border-cyan-200 dark:border-cyan-500/30 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center mx-auto">
            <FlaskConical className="w-6 h-6" />
          </div>
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            ميزة التحقق من نطاق المنشأة في الوضع التجريبي حالياً
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            هذه الميزة قيد التجربة والمراجعة من قِبل المشرف العام وسيتم تفعيلها لحسابات الموظفين فور اعتمادها رسمياً.
          </p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
            >
              العودة
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-5 space-y-4 max-w-7xl mx-auto" dir="rtl">
      {/* Header Banner */}
      <div className="bg-white dark:bg-[#09213a] border border-cyan-200/80 dark:border-[#184b73] rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0a2540] to-[#0891b2] text-white flex items-center justify-center shrink-0 shadow-sm">
            <Compass className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                التحقق من مغادرة نطاق المنشأة
              </h1>
              {config?.isTrialOnly ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-500/40 text-[11px] font-black">
                  <FlaskConical className="w-3.5 h-3.5" />
                  نسخة تجريبية (للمشرف فقط)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-500/40 text-[11px] font-black">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  مفعّل رسمياً للموظفين
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              التحقق من التواجد داخل <strong>{config?.ministryName || "مقر المنشأة"}</strong> (نطاق{" "}
              <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                {config?.radiusMeters ?? 50}م
              </span>{" "}
              قابل للتعديل اليدوي) أثناء ساعات الوردية فقط مع إيقاف تلقائي عند الانصراف.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchDashboard(false)}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-[#0e3254] dark:hover:bg-[#13426e] text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-3 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-bold cursor-pointer"
            >
              رجوع
            </button>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`rounded-2xl px-4 py-3 border text-xs font-bold flex items-center justify-between gap-2 ${
            toast.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-200 dark:border-emerald-500/40"
              : "bg-rose-50 text-rose-900 border-rose-300 dark:bg-rose-950/70 dark:text-rose-200 dark:border-rose-500/40"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="p-1 rounded-lg hover:bg-black/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Manager Trial Banner & One-Click Publish Control */}
      {isManager && config?.isTrialOnly && (
        <div className="bg-gradient-to-l from-amber-50 to-cyan-50 dark:from-amber-950/40 dark:to-[#082440] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <FlaskConical className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  أنت الآن في النسخة التجريبية لميزة التحقق من نطاق المنشأة
                </h2>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  هذه الميزة مخفية حالياً عن حسابات الموظفين. يمكنك تجربة الحضور بالتصوير من تبويب{" "}
                  <strong>«بوابة الموظف»</strong> أو استخدام <strong>«محاكي التجربة الفوري»</strong> أدناه
                  للتحقق من الحالات الثلاث (🟢 داخل المنشأة / 🔴 خارج المنشأة / ⚪ الموقع غير متاح) وإشعارات
                  المشرف، ثم اعتمادها لجميع الموظفين.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!confirmPublishOpen ? (
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={() => setConfirmPublishOpen(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
                >
                  <Rocket className="w-4 h-4" />
                  <span>اعتماد وتفعيل الميزة للموظفين</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-white dark:bg-[#09213a] p-2 rounded-xl border border-emerald-300 dark:border-emerald-500/40">
                  <span className="text-[11px] font-bold text-slate-800 dark:text-slate-200">
                    تأكيد النشر لجميع الموظفين؟
                  </span>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handlePublishFeature()}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                  >
                    نعم، اعتمد وانشر
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmPublishOpen(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isManager && config && !config.isTrialOnly && (
        <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-500/35 rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200 font-bold">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              الميزة معتمدة ومفعّلة لجميع الموظفين (تم الاعتماد بواسطة {config.trialPublishedBy || "المدير"}).
            </span>
          </div>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleRevertTrial()}
            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#09213a] border border-slate-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 cursor-pointer hover:bg-slate-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة للوضع التجريبي</span>
          </button>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#09213a] p-2 rounded-2xl border border-[#cadce9] dark:border-[#184468]">
        {isManager && (
          <button
            type="button"
            onClick={() => setSubTab("supervisor")}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
              subTab === "supervisor"
                ? "bg-[#0a2540] text-white"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0e3254]"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>لوحة المشرف (متابعة النطاق)</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setSubTab("employee")}
          className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === "employee"
              ? "bg-[#0891b2] text-white"
              : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0e3254]"
          }`}
        >
          <Camera className="w-4 h-4" />
          <span>{isManager ? "بوابة الموظف (معاينة واختبار)" : "بوابة الموظف (الحضور بالتصوير)"}</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab("diagnostics")}
          className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors ${
            subTab === "diagnostics"
              ? "bg-indigo-600 text-white"
              : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0e3254]"
          }`}
        >
          <Smartphone className="w-4 h-4" />
          <span>فحص iPhone وAndroid والخلفية</span>
        </button>
      </div>

      {/* ============================================================ */}
      {/* TAB 1: SUPERVISOR DASHBOARD                                  */}
      {/* ============================================================ */}
      {subTab === "supervisor" && isManager && (
        <div className="space-y-4">
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#09213a] border border-emerald-200 dark:border-emerald-500/35 rounded-2xl p-3.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-300">
                داخل المنشأة 🟢
              </div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 mt-1">
                {summary.insideCount}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                ضمن نطاق {config?.radiusMeters ?? 50}م
              </div>
            </div>

            <div className="bg-white dark:bg-[#09213a] border border-rose-200 dark:border-rose-500/35 rounded-2xl p-3.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-300">
                خارج المنشأة 🔴
              </div>
              <div className="text-2xl font-black text-rose-700 dark:text-rose-300 mt-1">
                {summary.outsideCount}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                تم إشعار المشرف فوراً
              </div>
            </div>

            <div className="bg-white dark:bg-[#09213a] border border-slate-300 dark:border-slate-600 rounded-2xl p-3.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-300">
                الموقع غير متاح ⚪
              </div>
              <div className="text-2xl font-black text-slate-700 dark:text-slate-200 mt-1">
                {summary.unavailableCount}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                لا يُحتسب خروجاً من المنشأة
              </div>
            </div>

            <div className="bg-white dark:bg-[#09213a] border border-cyan-200 dark:border-cyan-500/35 rounded-2xl p-3.5">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-300">
                حركات المغادرة / العودة اليوم
              </div>
              <div className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 mt-1">
                {summary.todayDeparturesCount} / {summary.todayReturnsCount}
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                قيد المتابعة الآن: {summary.activeMonitoredCount}
              </div>
            </div>
          </div>

          {/* Trial Sandbox Simulator (Supervisor Testing Tools) */}
          <div className="bg-white dark:bg-[#09213a] border border-amber-200 dark:border-amber-500/35 rounded-2xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-amber-600 dark:text-amber-300" />
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  محاكي التجربة للمشرف (اختبر جميع الحالات قبل النشر)
                </h2>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                يُنشئ سجل موظف اختباري آمن دون التأثير على بيانات الحضور الحقيقية
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleTrialSimulate("simulate_checkin_inside")}
                className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                1. حضور داخل المنشأة 🟢
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleTrialSimulate("simulate_leave")}
                className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                2. خروج من النطاق 🔴 + إشعار
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleTrialSimulate("simulate_return")}
                className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                3. عودة للمنشأة 🟢 + وقت العودة
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleTrialSimulate("simulate_unavailable")}
                className="px-3 py-2 rounded-xl bg-slate-600 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                4. الموقع غير متاح ⚪
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleTrialSimulate("simulate_checkout_stop")}
                className="px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                5. انصراف وإيقاف تلقائي
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleTrialSimulate("clear_trial_simulations")}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>مسح المحاكاة</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            {/* Live Employee States */}
            <div className="xl:col-span-2 bg-white dark:bg-[#09213a] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0891b2]" />
                  <span>حالة الموظفين المباشرة أثناء الوردية</span>
                </h2>
                <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  العدد: {dashboard?.employeesStates?.length || 0}
                </span>
              </div>

              {!dashboard?.employeesStates?.length ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  لا يوجد موظفون في حالة تحقق حالياً. سجّل الحضور بالتصوير من «بوابة الموظف» أو جرّب أزرار المحاكي أعلاه.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {dashboard.employeesStates.map((st) => {
                    const vis = getStatusVisual(st.status);
                    return (
                      <div
                        key={st.userId}
                        className="rounded-xl border border-slate-200 dark:border-[#1a4971] bg-slate-50/70 dark:bg-[#0b2946] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          {st.checkInPhoto ? (
                            <button
                              type="button"
                              onClick={() => setPreviewPhoto(st.checkInPhoto || null)}
                              className="w-12 h-12 rounded-xl overflow-hidden border border-cyan-300 dark:border-cyan-500/40 shrink-0 cursor-pointer"
                              title="معاينة صورة الحضور"
                            >
                              <img
                                src={st.checkInPhoto}
                                alt={st.userName}
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-cyan-50 dark:bg-cyan-950/60 border border-cyan-200 dark:border-cyan-500/30 flex items-center justify-center shrink-0 text-[#0891b2] dark:text-cyan-300 font-black text-sm">
                              {st.userName.slice(0, 1)}
                            </div>
                          )}

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                                {st.userName}
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                ({st.employeeId})
                              </span>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-black ${vis.badgeClass}`}
                              >
                                {vis.label}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                              <span>
                                الوردية: <strong>{st.shiftName}</strong> ({st.scheduledStart} -{" "}
                                {st.scheduledEnd})
                              </span>
                              <span>
                                الحضور: <strong className="font-mono">{st.checkInTime}</strong>
                              </span>
                              {st.checkOutTime && (
                                <span>
                                  الانصراف: <strong className="font-mono">{st.checkOutTime}</strong>
                                </span>
                              )}
                              <span>
                                المسافة:{" "}
                                <strong className="font-mono">
                                  {st.distanceMeters !== null ? `${st.distanceMeters}م` : "غير محدد"}
                                </strong>
                              </span>
                              <span>
                                آخر تحديث: <strong className="font-mono">{formatIsoTimeArabic(st.lastPingAt)}</strong>
                              </span>
                            </div>

                            {st.unavailableReason && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white/80 dark:bg-[#071c31] px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                                {st.unavailableReason}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Manual Ministry Perimeter Settings */}
            <form
              onSubmit={handleSaveConfig}
              className="bg-white dark:bg-[#09213a] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#0891b2]" />
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  إعدادات نطاق المنشأة (تعديل يدوي)
                </h2>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم مقر المنشأة
                </label>
                <input
                  type="text"
                  value={ministryName}
                  onChange={(e) => setMinistryName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#06182c] text-xs font-bold text-slate-900 dark:text-white"
                  required
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    نطاق المسافة المسموح (بالمتر)
                  </label>
                  <button
                    type="button"
                    onClick={() => setRadiusMeters(50)}
                    className="text-[10.5px] font-bold text-[#0891b2] hover:underline cursor-pointer"
                  >
                    ضبط 50 متراً (الافتراضي)
                  </button>
                </div>
                <input
                  type="number"
                  min={20}
                  max={5000}
                  value={radiusMeters}
                  onChange={(e) => setRadiusMeters(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#06182c] text-xs font-mono font-bold text-slate-900 dark:text-white"
                  required
                />
                <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-1">
                  القيمة الافتراضية 50 متراً ويمكنك تعديلها يدوياً (20م – 5000م).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    خط العرض (Lat)
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={latInput}
                    onChange={(e) => setLatInput(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#06182c] text-xs font-mono text-slate-900 dark:text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    خط الطول (Lng)
                  </label>
                  <input
                    type="number"
                    step="0.000001"
                    value={lngInput}
                    onChange={(e) => setLngInput(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#06182c] text-xs font-mono text-slate-900 dark:text-white"
                    required
                  />
                </div>
              </div>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleCaptureCurrentHq()}
                className="w-full py-2 rounded-xl bg-cyan-50 hover:bg-cyan-100 dark:bg-cyan-950/60 dark:hover:bg-cyan-900/60 border border-cyan-300 dark:border-cyan-500/40 text-cyan-900 dark:text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-4 h-4" />
                <span>التقاط إحداثيات موقعي الحالي كمقر المنشأة</span>
              </button>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  مهلة التحول إلى (الموقع غير متاح ⚪) بالثواني
                </label>
                <input
                  type="number"
                  min={30}
                  max={600}
                  value={staleTimeoutSeconds}
                  onChange={(e) => setStaleTimeoutSeconds(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#06182c] text-xs font-mono font-bold text-slate-900 dark:text-white"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={enforceShiftHoursOnly}
                  onChange={(e) => setEnforceShiftHoursOnly(e.target.checked)}
                  className="rounded border-slate-300 text-[#0891b2]"
                />
                <span>تشغيل التحقق خلال ساعات الوردية فقط (إلزامي)</span>
              </label>

              <button
                type="submit"
                disabled={busyAction}
                className="w-full py-2.5 rounded-xl bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-black cursor-pointer disabled:opacity-60"
              >
                حفظ إعدادات نطاق المنشأة
              </button>
            </form>
          </div>

          {/* Departure & Return Automatic Log */}
          <div className="bg-white dark:bg-[#09213a] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
            <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0891b2]" />
              <span>سجل المغادرة والعودة التلقائي وإشعارات النطاق</span>
            </h2>

            {!dashboard?.logs?.length ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد سجلات مغادرة أو تحقق مسجلة حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-[#1a4971] text-slate-500 dark:text-slate-300">
                      <th className="py-2 px-2.5 font-bold">الموظف</th>
                      <th className="py-2 px-2.5 font-bold">الحدث</th>
                      <th className="py-2 px-2.5 font-bold">وقت المغادرة</th>
                      <th className="py-2 px-2.5 font-bold">وقت العودة</th>
                      <th className="py-2 px-2.5 font-bold">مدة البقاء بالخارج</th>
                      <th className="py-2 px-2.5 font-bold">المسافة / النطاق</th>
                      <th className="py-2 px-2.5 font-bold">التفاصيل</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#133859]">
                    {dashboard.logs.map((log) => {
                      const ev = getEventTypeLabel(log.eventType);
                      return (
                        <tr key={log.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0c2d4d]">
                          <td className="py-2.5 px-2.5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                            <div>{log.userName}</div>
                            <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                              {log.date} · {log.shiftName}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded-lg border text-[11px] font-black ${ev.badgeClass}`}
                            >
                              {ev.label}
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                            {log.departureTime || "—"}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono font-bold text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
                            {log.returnTime || "—"}
                          </td>
                          <td className="py-2.5 px-2.5 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                            {log.awayDurationFormatted || "—"}
                          </td>
                          <td className="py-2.5 px-2.5 font-mono whitespace-nowrap">
                            {log.distanceMeters !== null && log.distanceMeters !== undefined
                              ? `${log.distanceMeters}م / ${log.allowedRadiusMeters}م`
                              : `— / ${log.allowedRadiusMeters}م`}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 max-w-xs">
                            {log.reason || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 2: EMPLOYEE PORTAL (PHOTO CHECK-IN + PERMISSION + STOP)  */}
      {/* ============================================================ */}
      {subTab === "employee" && (
        <div className="space-y-4">
          {/* Arabic Explanation of Location & Background Permissions */}
          <div className="bg-cyan-50 dark:bg-[#082440] border border-cyan-300 dark:border-cyan-500/40 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-start gap-2.5">
              <Info className="w-5 h-5 text-[#0891b2] dark:text-cyan-300 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  توضيح استخدام صلاحية الموقع والتحقق في الخلفية للموظف
                </h2>
                <ul className="text-xs text-slate-700 dark:text-slate-200 space-y-1 list-disc pr-4 leading-relaxed">
                  <li>
                    يُستخدم الموقع الجغرافي فقط عند <strong>تسجيل الحضور بالتصوير</strong> وأثناء{" "}
                    <strong>ساعات ورديتك الرسمية</strong> للتحقق من وجودك داخل مقر{" "}
                    <strong>{config?.ministryName || "المنشأة"}</strong> (نطاق{" "}
                    <strong>{config?.radiusMeters ?? 50} متراً</strong>).
                  </li>
                  <li>
                    <strong>لا يتم أي تتبع نهائياً خارج ساعات العمل</strong>، ويتوقف التحقق تلقائياً بمجرد
                    تسجيل الانصراف أو انتهاء وقت الوردية.
                  </li>
                  <li>
                    في حال إغلاق الشاشة أو وضع التطبيق في الخلفية أو عدم توفر إشارة GPS، يظهر للمشرف حالة{" "}
                    <strong>«الموقع غير متاح ⚪»</strong> ولا يتم تسجيل مغادرة كاذبة.
                  </li>
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                حالة إذن الموقع على جهازك:{" "}
                <strong className="text-[#0891b2] dark:text-cyan-300">
                  {capabilityReport?.geolocationPermission === "granted"
                    ? "مسموح (مفعّل) ✓"
                    : capabilityReport?.geolocationPermission === "denied"
                    ? "مرفوض من إعدادات المتصفح/الجهاز"
                    : "بانتظار السماح من الموظف"}
                </strong>
              </span>

              <button
                type="button"
                disabled={busyAction}
                onClick={() => void handleGrantConsentAndVerify()}
                className="px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <MapPin className="w-4 h-4" />
                <span>منح صلاحية الموقع وتحديث التحقق</span>
              </button>
            </div>
          </div>

          {/* Employee Shift Window + Active Guard Card */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#09213a] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0891b2]" />
                <span>نطاق ساعات ورديتك اليوم</span>
              </h3>

              <div className="rounded-xl bg-slate-50 dark:bg-[#0b2946] border border-slate-200 dark:border-[#1a4971] p-3 space-y-1.5 text-xs">
                <div>
                  الوردية:{" "}
                  <strong className="text-slate-900 dark:text-white">
                    {shiftWin?.shiftName || "غير محددة"}
                  </strong>
                </div>
                <div>
                  الساعات الرسمية:{" "}
                  <strong className="font-mono text-[#0891b2] dark:text-cyan-300">
                    {shiftWin?.scheduledStart || "--:--"} - {shiftWin?.scheduledEnd || "--:--"}
                  </strong>
                </div>
                <div>
                  حالة التتبع المسموحة:{" "}
                  {shiftWin?.withinShiftHours ? (
                    <span className="font-black text-emerald-700 dark:text-emerald-300">
                      داخل ساعات الوردية — التحقق متاح 🟢
                    </span>
                  ) : isManager && config?.isTrialOnly ? (
                    <span className="font-black text-amber-700 dark:text-amber-300">
                      وضع تجربة المشرف متاح للاختبار 🧪
                    </span>
                  ) : (
                    <span className="font-black text-slate-600 dark:text-slate-300">
                      خارج ساعات العمل — التتبع متوقف تماماً ⏹️
                    </span>
                  )}
                </div>
                {shiftWin?.reasonIfInactive && !(isManager && config?.isTrialOnly) && (
                  <p className="text-[11px] text-amber-800 dark:text-amber-200 pt-1">
                    {shiftWin.reasonIfInactive}
                  </p>
                )}
              </div>

              {!myState?.monitoringActive || myState?.checkOutTime ? (
                <button
                  type="button"
                  disabled={
                    submittingCheckIn ||
                    (!shiftWin?.withinShiftHours && !(isManager && config?.isTrialOnly))
                  }
                  onClick={() => setIsCameraOpen(true)}
                  className="w-full py-3 rounded-xl bg-gradient-to-l from-[#0a2540] to-[#0891b2] hover:opacity-95 text-white text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>تسجيل الحضور بالتصوير والتحقق من نطاق المنشأة</span>
                </button>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void (monitor ? monitor.sendImmediateVerificationPing() : fetchDashboard(true))
                    }
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Navigation className="w-4 h-4" />
                    <span>تحقق فوري الآن</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleGeofenceCheckOut()}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>تسجيل الانصراف وإيقاف التحقق</span>
                  </button>
                </div>
              )}
            </div>

            {/* Live Status Card for Current User */}
            <div className="bg-white dark:bg-[#09213a] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#0891b2]" />
                <span>حالتك الحالية في نطاق المنشأة</span>
              </h3>

              {!myState ? (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  لم تسجل الحضور بالتصوير اليوم بعد. عند الضغط على «تسجيل الحضور بالتصوير»، سيتم التحقق من موقعك داخل نطاق {config?.radiusMeters ?? 50} متراً.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center px-3 py-1 rounded-xl border text-xs font-black ${
                        getStatusVisual(myState.status).badgeClass
                      }`}
                    >
                      {getStatusVisual(myState.status).label}
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-600 dark:text-slate-300">
                      المسافة:{" "}
                      {myState.distanceMeters !== null
                        ? `${myState.distanceMeters}م / ${config?.radiusMeters ?? 50}م`
                        : "غير متاحة"}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 dark:bg-[#0b2946] p-3 rounded-xl border border-slate-200 dark:border-[#1a4971]">
                    <div>
                      وقت الحضور: <strong className="font-mono">{myState.checkInTime}</strong>
                    </div>
                    <div>
                      وقت الانصراف:{" "}
                      <strong className="font-mono">{myState.checkOutTime || "مستمر بالوردية"}</strong>
                    </div>
                    <div>
                      آخر تحديث موقع:{" "}
                      <strong className="font-mono">{formatIsoTimeArabic(myState.lastPingAt)}</strong>
                    </div>
                    <div>
                      خروج مسجّل حالياً:{" "}
                      <strong className="font-mono text-rose-700 dark:text-rose-300">
                        {myState.activeDepartureTime || "لا يوجد"}
                      </strong>
                    </div>
                  </div>

                  {myState.checkInPhoto && (
                    <div className="flex items-center gap-3">
                      <img
                        src={myState.checkInPhoto}
                        alt="صورة الحضور"
                        onClick={() => setPreviewPhoto(myState.checkInPhoto || null)}
                        className="w-16 h-16 rounded-xl object-cover border border-cyan-300 dark:border-cyan-500/40 cursor-pointer"
                      />
                      <span className="text-[11px] text-slate-600 dark:text-slate-300">
                        صورة التحقق المباشر عند الحضور ({myState.date} · {myState.checkInTime})
                      </span>
                    </div>
                  )}

                  {myState.unavailableReason && (
                    <div className="text-xs text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-300 dark:border-slate-600">
                      {myState.unavailableReason}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* TAB 3: iPhone & Android Background Feasibility Diagnostics   */}
      {/* ============================================================ */}
      {subTab === "diagnostics" && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#09213a] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-indigo-600 dark:text-indigo-300" />
                <span>نتيجة الفحص الفني للتشغيل على iPhone وAndroid</span>
              </h2>
              <button
                type="button"
                onClick={() => void loadDiagnostics()}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-500/35 text-indigo-800 dark:text-indigo-200 text-xs font-bold cursor-pointer"
              >
                إعادة الفحص الآن
              </button>
            </div>

            {capabilityReport && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0b2946] border border-slate-200 dark:border-[#1a4971] space-y-1">
                    <div className="text-slate-500 dark:text-slate-400 font-bold">جهازك الحالي</div>
                    <div className="text-sm font-black text-slate-900 dark:text-white">
                      {capabilityReport.platformLabelAr}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      التثبيت كـ PWA: {capabilityReport.isStandalonePWA ? "مثبّت ✓" : "متصفح ويب"} ·
                      HTTPS: {capabilityReport.isSecureContext ? "آمن ✓" : "غير آمن"}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0b2946] border border-slate-200 dark:border-[#1a4971] space-y-1">
                    <div className="text-slate-500 dark:text-slate-400 font-bold">صلاحيات الموقع والإشعارات</div>
                    <div className="font-bold text-slate-900 dark:text-white">
                      الموقع: {capabilityReport.geolocationPermission} · واجهة GPS:{" "}
                      {capabilityReport.hasGeolocationApi ? "متاحة ✓" : "غير متاحة"}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      الإشعارات: {capabilityReport.notificationPermission}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#0b2946] border border-slate-200 dark:border-[#1a4971] space-y-1">
                    <div className="text-slate-500 dark:text-slate-400 font-bold">التحقق في الخلفية (الويب)</div>
                    <div className="text-sm font-black text-amber-700 dark:text-amber-300">
                      {capabilityReport.trueClosedBackgroundTrackingSupported
                        ? "تطبيق أصيل (مفتوح)"
                        : "مقيّد بسياسات iOS / Android Web"}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      {capabilityReport.backgroundCapabilityLabelAr}
                    </div>
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-[#0b2946] border border-indigo-200 dark:border-indigo-500/30 text-xs text-slate-700 dark:text-slate-200">
                  {capabilityReport.technicalSummaryAr}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs leading-relaxed">
              <div className="p-3.5 rounded-xl bg-cyan-50/70 dark:bg-[#0b2946] border border-cyan-200 dark:border-cyan-500/30 space-y-1.5">
                <h3 className="font-black text-slate-900 dark:text-white">
                  أولاً: كيف يعمل على iPhone (iOS)؟
                </h3>
                <p className="text-slate-700 dark:text-slate-300">
                  • أثناء فتح التطبيق أو عند استخدامه كتطبيق شاشة رئيسية (PWA)، يعمل التحقق بدقة عالية
                  عبر GPS ويعيد الفحص تلقائياً فور فتح الشاشة أو الرجوع للتطبيق.
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  • عند قفل الشاشة أو إغلاق Safari تماماً، تقوم Apple iOS بإيقاف JavaScript ومراقبة الموقع
                  في الخلفية (ما لم يتم تغليف التطبيق بتطبيق iOS أصيل مع إذن Always). لذلك يبدّل الخادم الحالة
                  تلقائياً إلى <strong>«الموقع غير متاح ⚪»</strong> بعد انقضاء مهلة التحديث.
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-[#0b2946] border border-emerald-200 dark:border-emerald-500/30 space-y-1.5">
                <h3 className="font-black text-slate-900 dark:text-white">
                  ثانياً: كيف يعمل على Android؟
                </h3>
                <p className="text-slate-700 dark:text-slate-300">
                  • يعمل التحقق المباشر داخل Chrome وتطبيق PWA المثبت على الشاشة الرئيسية، ويستجيب فوراً
                  عند تنشيط التطبيق.
                </p>
                <p className="text-slate-700 dark:text-slate-300">
                  • عند تفعيل وضع توفير البطارية (Doze) أو إغلاق المتصفح في الخلفية، تتوقف إشارة الموقع
                  تلقائياً دون استنزاف البطارية، وتتحول الحالة إلى <strong>«الموقع غير متاح ⚪»</strong> بدون
                  إطلاق أي إنذار خروج كاذب.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800/70 border border-slate-300 dark:border-slate-600 flex items-start gap-2.5 text-xs">
              <WifiOff className="w-4 h-4 text-slate-700 dark:text-slate-200 shrink-0 mt-0.5" />
              <div className="text-slate-800 dark:text-slate-200 leading-relaxed">
                <strong>الضمان التشغيلي ضد الإنذارات الكاذبة:</strong> تم برمجة النظام بحيث لا يعتبر الموظف{" "}
                <strong>«خارج المنشأة 🔴»</strong> أبداً عند رفض الإذن، أو ضعف GPS، أو تعليق الخلفية على
                iPhone/Android، بل تُعرض حالته بدقة كـ <strong>«الموقع غير متاح ⚪»</strong>.
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Live Camera Capture Modal for Check-In */}
      <LiveCameraCaptureModal
        isOpen={isCameraOpen}
        actionLabel="الحضور والتحقق من نطاق المنشأة"
        employeeName={user?.name || "الموظف"}
        employeeId={user?.employeeId}
        submitting={submittingCheckIn}
        onClose={() => {
          if (!submittingCheckIn) setIsCameraOpen(false);
        }}
        onConfirmCapture={handleConfirmPhotoCheckIn}
      />

      {/* Photo Preview Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white dark:bg-[#09213a] rounded-2xl p-3 max-w-lg w-full space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-900 dark:text-white">
                صورة التحقق عند الحضور
              </span>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewPhoto}
              alt="صورة الحضور"
              className="w-full max-h-[70vh] object-contain rounded-xl bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
