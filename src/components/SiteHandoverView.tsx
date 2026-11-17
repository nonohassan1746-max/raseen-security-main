import React, { useState, useEffect, useCallback } from "react";
import {
  Camera,
  CheckCircle2,
  XCircle,
  Clock,
  UserCheck,
  ShieldCheck,
  RefreshCw,
  ChevronLeft,
  Search,
  Check,
  BellRing,
  Building2,
  Eye,
  X,
  MessageSquareWarning,
  Image as ImageIcon,
  AlertTriangle,
  FileBarChart2,
  Users,
  Timer,
  Printer,
  Lock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import {
  BranchLocation,
  SiteHandoverCycleItem,
  SiteHandoverDailyReport,
  SiteHandoverEmployeeDailySummary,
  SiteHandoverRecord,
  SiteOperationStatus,
} from "../types";
import { useSyncRefresh } from "../utils/syncBus";
import {
  LiveCameraCaptureModal,
  LiveCameraCapturePayload,
} from "./LiveCameraCaptureModal";
import { OFFICIAL_HANDOVER_SIGN } from "../constants/officialHandoverSign";

interface SiteHandoverViewProps {
  onBack?: () => void;
  forceEmployeeView?: boolean;
}

interface EmployeeOption {
  id: string;
  name: string;
  employeeId: string;
  title: string;
}

const getStatusBadgeClasses = (status?: SiteOperationStatus) => {
  switch (status) {
    case "تم التسليم":
      return "bg-emerald-50 dark:bg-emerald-950/45 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/40";
    case "لم يتم التسليم":
      return "bg-rose-50 dark:bg-rose-950/45 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/40";
    case "تم الاستلام":
    default:
      return "bg-cyan-50 dark:bg-cyan-950/45 text-[#0369a1] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/40";
  }
};

export const SiteHandoverView: React.FC<SiteHandoverViewProps> = ({
  onBack,
  forceEmployeeView = false,
}) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = forceEmployeeView ? false : user?.role === "manager";
  const getClientTimeZone = () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return tz && tz.toUpperCase() !== "UTC" ? tz : "Asia/Riyadh";
    } catch {
      return "Asia/Riyadh";
    }
  };
  const todayStr = new Date().toLocaleDateString("en-CA");

  const [subTab, setSubTab] = useState<"operations" | "daily_report">("operations");
  const [branches, setBranches] = useState<BranchLocation[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>("");
  const [handovers, setHandovers] = useState<SiteHandoverRecord[]>([]);
  const [activeTakeover, setActiveTakeover] = useState<SiteHandoverRecord | null>(null);
  const [employeeSummary, setEmployeeSummary] =
    useState<SiteHandoverEmployeeDailySummary | null>(null);
  const [delayedAlerts, setDelayedAlerts] = useState<SiteHandoverCycleItem[]>([]);
  const [dailyReport, setDailyReport] = useState<SiteHandoverDailyReport | null>(null);
  const [employeesList, setEmployeesList] = useState<EmployeeOption[]>([]);

  const [selectedEmployeeFilter, setSelectedEmployeeFilter] = useState<string>("all");
  const [reportDate, setReportDate] = useState<string>(todayStr);

  const [loading, setLoading] = useState(true);
  const [reportLoading, setReportLoading] = useState(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterAction, setFilterAction] = useState<
    "all" | "takeover" | "handover" | "not_handed_over"
  >("all");

  // Active Live Camera Modal Action ("takeover" | "handover" | null)
  const [pendingCameraAction, setPendingCameraAction] = useState<"takeover" | "handover" | null>(
    null
  );

  // Optional Notes & Field Checklist
  const [notes, setNotes] = useState("");
  const [checklist, setChecklist] = useState({
    perimeterSecured: true,
    keysHandedOver: true,
    walkieTalkiesCharged: true,
    emergencyExitsClear: true,
    camerasFunctional: true,
  });

  // Photo Inspection & Manager Review Modal
  const [inspectedRecord, setInspectedRecord] = useState<SiteHandoverRecord | null>(null);
  const [reviewNoteInput, setReviewNoteInput] = useState("");
  const [reviewSaving, setReviewSaving] = useState(false);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 5000);
  };

  const fetchData = useCallback(
    async (silent = false) => {
      if (!user?.id) return;
      try {
        if (!silent) setLoading(true);
        const empQuery =
          isManager && selectedEmployeeFilter !== "all"
            ? `&employeeId=${encodeURIComponent(selectedEmployeeFilter)}`
            : "";

        const [branchesRes, handoversRes] = await Promise.all([
          fetch("/api/radar/branches", { cache: "no-store" }),
          fetch(
            `/api/site-handovers?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(
              user.id
            )}&date=${encodeURIComponent(reportDate)}&timeZone=${encodeURIComponent(
              getClientTimeZone()
            )}${empQuery}`,
            {
              cache: "no-store",
              headers: {
                "x-user-id": user.id,
                "x-user-role": user.role,
              },
            }
          ),
        ]);

        const branchesData = branchesRes.ok ? await branchesRes.json() : {};
        const handoversData = handoversRes.ok ? await handoversRes.json() : {};

        const branchList: BranchLocation[] = branchesData.branches || handoversData.branches || [];
        setBranches(branchList);

        if (branchList.length > 0) {
          setSelectedBranchId((prev) =>
            prev && branchList.some((b) => b.id === prev)
              ? prev
              : branchesData.defaultBranchId || branchList[0].id
          );
        }

        if (Array.isArray(handoversData.handovers)) {
          setHandovers(handoversData.handovers);
        }
        setActiveTakeover(handoversData.activeTakeover || null);
        setEmployeeSummary(handoversData.employeeSummary || null);
        setDelayedAlerts(
          Array.isArray(handoversData.delayedAlerts) ? handoversData.delayedAlerts : []
        );
        if (handoversData.dailyReport) {
          setDailyReport(handoversData.dailyReport);
        }
        if (Array.isArray(handoversData.employees)) {
          setEmployeesList(handoversData.employees);
        }
      } catch {
        if (!silent) {
          showToast("error", "تعذر تحميل بيانات استلام وتسليم الموقع.");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user?.id, user?.role, isManager, selectedEmployeeFilter, reportDate]
  );

  const fetchDailyReportOnly = useCallback(
    async (targetDate: string) => {
      if (!user?.id) return;
      try {
        setReportLoading(true);
        const empQuery =
          isManager && selectedEmployeeFilter !== "all"
            ? `&employeeId=${encodeURIComponent(selectedEmployeeFilter)}`
            : "";
        const res = await fetch(
          `/api/site-handovers/daily-report?date=${encodeURIComponent(
            targetDate
          )}&role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(
            user.id
          )}&timeZone=${encodeURIComponent(getClientTimeZone())}${empQuery}`,
          {
            cache: "no-store",
            headers: {
              "x-user-id": user.id,
              "x-user-role": user.role,
            },
          }
        );
        if (res.ok) {
          const data = await res.json();
          if (data.report) setDailyReport(data.report);
        }
      } catch {
        // ignore silent report fetch failure
      } finally {
        setReportLoading(false);
      }
    },
    [user?.id, user?.role, isManager, selectedEmployeeFilter]
  );

  useEffect(() => {
    void fetchData(false);
  }, [fetchData]);

  useEffect(() => {
    if (subTab === "daily_report") {
      void fetchDailyReportOnly(reportDate);
    }
  }, [subTab, reportDate, fetchDailyReportOnly]);

  useSyncRefresh(
    ["site_handovers", "branches", "security_posts", "employees", "radar", "notifications"],
    () => {
      void fetchData(true);
    },
    Boolean(user?.id)
  );

  const currentBranch =
    branches.find((b) => b.id === selectedBranchId) ||
    branches[0] || {
      id: "branch-jeddah-hq",
      name: branding.organizationName || "الموقع الرسمي المعتمد للمنشأة",
      code: "RSN-HQ-01",
      district: "الموقع المعتمد",
      city: "المملكة العربية السعودية",
      lat: 21.5433,
      lng: 39.1728,
      radiusMeters: 50,
    };

  const handleOpenCameraForAction = (actionType: "takeover" | "handover") => {
    if (!user) return;
    if (actionType === "takeover" && activeTakeover) {
      showToast(
        "error",
        `لا يمكن تكرار الاستلام قبل إتمام عملية التسليم السابقة (استلام مفتوح بتاريخ ${activeTakeover.date} الساعة ${activeTakeover.time}).`
      );
      return;
    }
    setPendingCameraAction(actionType);
  };

  const handleConfirmLivePhoto = async (payload: LiveCameraCapturePayload) => {
    if (!user || !pendingCameraAction) return;

    try {
      setSubmitting(true);
      const res = await fetch("/api/site-handovers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          branchId: currentBranch.id,
          actionType: pendingCameraAction,
          photo: payload.photo,
          captureSource: payload.captureSource,
          capturedAt: payload.capturedAt,
          timeZone: payload.timeZone,
          timezoneOffsetMinutes: payload.timezoneOffsetMinutes,
          notes,
          checklist,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "تعذر توثيق العملية.");
      }

      setNotes("");
      setPendingCameraAction(null);
      showToast("success", data.message || "تم توثيق العملية بالصورة المباشرة بنجاح.");
      void fetchData(true);
    } catch (err: any) {
      showToast("error", err?.message || "حدث خطأ أثناء توثيق استلام أو تسليم الموقع.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleManagerReview = async (status: "approved" | "flagged") => {
    if (!user || !isManager || !inspectedRecord) return;
    try {
      setReviewSaving(true);
      const res = await fetch(`/api/site-handovers/${inspectedRecord.id}/review`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          reviewStatus: status,
          reviewNote: reviewNoteInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ مراجعة المدير.");

      showToast("success", data.message || "تمت مراجعة الصورة وحفظ القرار بنجاح.");
      setInspectedRecord(data.handover || null);
      setReviewNoteInput("");
      void fetchData(true);
    } catch (err: any) {
      showToast("error", err?.message || "تعذر حفظ مراجعة الصورة.");
    } finally {
      setReviewSaving(false);
    }
  };

  const handleInspectCycle = (cycle: SiteHandoverCycleItem) => {
    const matchedRecord =
      handovers.find((r) => r.id === (cycle.handoverRecordId || cycle.takeoverRecordId)) || null;
    if (matchedRecord) {
      setInspectedRecord(matchedRecord);
      setReviewNoteInput(matchedRecord.managerReviewNote || "");
    } else {
      showToast("error", "يرجى التبديل لسجل العمليات لعرض تفاصيل الصورة.");
    }
  };

  const filteredHandovers = handovers.filter((h) => {
    if (filterAction === "takeover" && h.actionType !== "takeover") return false;
    if (filterAction === "handover" && h.actionType !== "handover") return false;
    if (filterAction === "not_handed_over" && h.operationStatus !== "لم يتم التسليم") return false;
    if (!searchTerm.trim()) return true;
    const q = searchTerm.trim().toLowerCase();
    return (
      h.employeeName.toLowerCase().includes(q) ||
      h.employeeId.toLowerCase().includes(q) ||
      h.branchName.toLowerCase().includes(q) ||
      h.code.toLowerCase().includes(q) ||
      h.date.includes(q)
    );
  });

  const latestTakeoverRecord = handovers.find((h) => h.actionType === "takeover") || null;
  const latestHandoverRecord = handovers.find((h) => h.actionType === "handover") || null;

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

  const formatRecordDateTime = (rec: SiteHandoverRecord | null) => {
    if (!rec) return null;
    if (rec.timeZone && rec.date && rec.time) {
      return {
        date: rec.date,
        time: rec.time.slice(0, 5),
      };
    }
    if (rec.capturedAt) {
      const dt = new Date(rec.capturedAt);
      if (!Number.isNaN(dt.getTime())) {
        return formatLocal24(dt);
      }
    }
    return {
      date: rec.date,
      time: (rec.time || "").slice(0, 5),
    };
  };

  const latestTakeoverTime = formatRecordDateTime(latestTakeoverRecord);
  const latestHandoverTime = formatRecordDateTime(latestHandoverRecord);

  const nowPreviewLocal = formatLocal24(new Date());
  const nowPreviewDate = nowPreviewLocal.date;
  const nowPreviewTime = nowPreviewLocal.time;

  const currentOperationStatus: SiteOperationStatus = activeTakeover
    ? activeTakeover.operationStatus === "لم يتم التسليم"
      ? "لم يتم التسليم"
      : "تم الاستلام"
    : employeeSummary?.latestOperationStatus || "تم التسليم";

  return (
    <div
      className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-800 dark:text-slate-100 font-sans overflow-y-auto pb-24 transition-colors"
      dir="rtl"
    >
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl flex items-center gap-2.5 text-xs sm:text-sm font-bold border max-w-md w-[92%] ${
            toast.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400"
              : "bg-red-700 text-white border-red-400"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
          ) : (
            <XCircle className="w-5 h-5 text-red-200 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Top Raseen Navy Header Bar */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-4 py-3.5 shadow-sm sticky top-0 z-30 border-b-2 border-cyan-400/50 print:hidden">
        <div className="flex items-center justify-between gap-2 max-w-5xl mx-auto">
          <button
            onClick={onBack}
            className="p-1.5 rounded-lg text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="رجوع"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>

          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-cyan-300" />
            <h1 className="text-sm sm:text-base font-black tracking-tight">
              استلام وتسليم الموقع (التصوير المباشر)
            </h1>
          </div>

          <button
            onClick={() => void fetchData(false)}
            className="p-1.5 rounded-lg text-cyan-200 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            title="تحديث السجلات"
          >
            <RefreshCw className={`w-5 h-5 ${loading ? "animate-spin text-cyan-300" : ""}`} />
          </button>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="max-w-5xl mx-auto mt-3 pt-2.5 border-t border-white/15 flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSubTab("operations")}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              subTab === "operations"
                ? "bg-[#0891b2] text-white shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20"
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>{isManager ? "تسجيل وسجل الموظفين" : "تسجيل وسجلي الشخصي"}</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab("daily_report")}
            className={`px-3.5 py-2 rounded-xl font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
              subTab === "daily_report"
                ? "bg-[#0891b2] text-white shadow-xs"
                : "bg-white/10 text-cyan-100 hover:bg-white/20"
            }`}
          >
            <FileBarChart2 className="w-4 h-4" />
            <span>التقرير اليومي والعمليات الناقصة</span>
            {dailyReport && dailyReport.summary.incompleteCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-mono tabular-nums">
                {dailyReport.summary.incompleteCount}
              </span>
            )}
          </button>
        </div>
      </div>

      <div className="p-3.5 sm:p-6 max-w-5xl mx-auto space-y-4">
        {/* Delayed Handover Alert Banner (Prominent for Manager & Relevant Employee) */}
        {delayedAlerts.length > 0 && (
          <div className="rounded-2xl border-2 border-rose-400/70 dark:border-rose-500/60 bg-rose-50 dark:bg-rose-950/45 p-4 shadow-xs space-y-2.5 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200 font-black text-xs sm:text-sm">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>
                  {isManager
                    ? `تنبيه تأخر تسليم الموقع للمدير (${delayedAlerts.length} حالة)`
                    : "تنبيه: لديك عملية استلام متأخرة عن موعد التسليم"}
                </span>
              </div>
              <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                تجاوز الحد المعتمد (8 ساعات ونصف)
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {delayedAlerts.slice(0, 4).map((al) => (
                <div
                  key={al.id}
                  className="rounded-xl bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/35 px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-black text-slate-900 dark:text-white truncate">
                      {al.employeeName} ({al.employeeId})
                    </div>
                    <div className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold truncate">
                      استلام: {al.takeoverTime} ({al.takeoverDate}) • المدة: {al.durationFormatted}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleInspectCycle(al)}
                    className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold shrink-0 cursor-pointer"
                  >
                    مراجعة
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {subTab === "operations" ? (
          <>
            {/* Live Camera Site Takeover & Handover Card */}
            <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs overflow-hidden">
              <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] px-4 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-cyan-400/30">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/40 flex items-center justify-center shrink-0">
                    <Camera className="w-6 h-6 text-cyan-300" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-bold">
                      توثيق استلام وتسليم الموقع بالكاميرا المباشرة فقط
                    </h2>
                    <p className="text-[11px] text-cyan-200/90 mt-0.5">
                      التصوير المباشر بكاميرا الجوال إلزامي بالكامل — يُمنع اختيار أو إرفاق أي صور من المعرض نهائياً، ويُسجل اسم الموظف والتاريخ والوقت تلقائياً
                    </p>
                  </div>
                </div>

                <span className="px-3 py-1.5 rounded-xl bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold flex items-center gap-1.5 shrink-0 self-start sm:self-auto">
                  <ShieldCheck className="w-4 h-4 text-cyan-300" />
                  <span>كاميرا مباشرة فقط</span>
                </span>
              </div>

              <div className="p-4 space-y-4">
                {/* Active Unhanded Takeover Lock Banner */}
                {activeTakeover && (
                  <div className="rounded-xl border border-amber-300 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-950/35 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="flex items-start gap-2.5">
                      <Lock className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-amber-900 dark:text-amber-200 block">
                          يوجد استلام موقع مفتوح حالياً (ممنوع تكرار الاستلام قبل التسليم)
                        </strong>
                        <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                          بدأت استلام موقع «{activeTakeover.branchName}» بتاريخ{" "}
                          {formatRecordDateTime(activeTakeover)?.date || activeTakeover.date} الساعة{" "}
                          {formatRecordDateTime(activeTakeover)?.time || activeTakeover.time} • المدة الحالية:{" "}
                          <strong>{activeTakeover.durationFormatted || "أقل من دقيقة"}</strong>
                        </p>
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-black shrink-0 self-start sm:self-center ${getStatusBadgeClasses(
                        activeTakeover.operationStatus
                      )}`}
                    >
                      {activeTakeover.operationStatus || "تم الاستلام"}
                    </span>
                  </div>
                )}

                {/* Site Selection + Live Capture Policy Box */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                      <Building2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                      <span>موقع العمل المراد استلامه أو تسليمه:</span>
                    </label>
                    {branches.length > 1 ? (
                      <select
                        value={currentBranch.id}
                        onChange={(e) => setSelectedBranchId(e.target.value)}
                        className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                      >
                        {branches.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center justify-between">
                        <span>{currentBranch.name}</span>
                        <span className="text-[11px] font-mono text-[#0891b2] dark:text-cyan-300">
                          {currentBranch.code || "SITE-01"}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl p-3 border bg-cyan-50/70 dark:bg-cyan-950/35 border-cyan-200 dark:border-cyan-500/35 flex items-center gap-3">
                    <div className="w-20 h-14 rounded-lg bg-white border border-rose-200 dark:border-rose-400/40 overflow-hidden shrink-0 shadow-xs">
                      <img
                        src={OFFICIAL_HANDOVER_SIGN.imageUrl}
                        alt={OFFICIAL_HANDOVER_SIGN.titleAr}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="space-y-0.5 text-xs min-w-0">
                      <div className="font-black text-[#0a2540] dark:text-white">
                        اللوحة الرسمية الموحدة للتصوير (مرجع)
                      </div>
                      <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        {OFFICIAL_HANDOVER_SIGN.titleAr}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                        تُلتقط صورة حية بالكاميرا في كل استلام وتسليم (يُمنع اختيار صور من المعرض).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Compact Read-Only Takeover & Handover Time + Work Hours Summary Box */}
                <div className="rounded-xl border border-cyan-300/70 dark:border-cyan-500/35 bg-gradient-to-l from-[#f3faff] to-[#eef7fc] dark:from-[#0a2540] dark:to-[#071c33] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                      <span>ملخص وقت الاستلام والتسليم وساعات العمل (تلقائي)</span>
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border text-[11px] font-black ${getStatusBadgeClasses(
                        currentOperationStatus
                      )}`}
                    >
                      حالة العملية: {currentOperationStatus}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                          وقت الاستلام:
                        </span>
                        <span className="text-[11px] font-bold text-[#0a2540] dark:text-slate-200 truncate block">
                          {latestTakeoverRecord
                            ? latestTakeoverRecord.employeeName
                            : "لم يُسجل استلام بعد"}
                        </span>
                      </div>
                      <div className="text-left font-mono tabular-nums shrink-0" dir="ltr">
                        {latestTakeoverTime ? (
                          <>
                            <strong className="text-sm font-black text-[#0891b2] dark:text-cyan-300 block leading-tight">
                              {latestTakeoverTime.time}
                            </strong>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                              {latestTakeoverTime.date}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-bold text-slate-400">--:--</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                          وقت التسليم:
                        </span>
                        <span className="text-[11px] font-bold text-[#0a2540] dark:text-slate-200 truncate block">
                          {latestHandoverRecord
                            ? latestHandoverRecord.employeeName
                            : "لم يُسجل تسليم بعد"}
                        </span>
                      </div>
                      <div className="text-left font-mono tabular-nums shrink-0" dir="ltr">
                        {latestHandoverTime ? (
                          <>
                            <strong className="text-sm font-black text-[#0891b2] dark:text-cyan-300 block leading-tight">
                              {latestHandoverTime.time}
                            </strong>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                              {latestHandoverTime.date}
                            </span>
                          </>
                        ) : (
                          <span className="text-xs font-bold text-slate-400">--:--</span>
                        )}
                      </div>
                    </div>

                    <div className="rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block">
                          إجمالي ساعات عملك اليوم:
                        </span>
                        <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 block">
                          {activeTakeover?.durationFormatted
                            ? `مدة الجلسة: ${activeTakeover.durationFormatted}`
                            : latestHandoverRecord?.durationFormatted
                            ? `آخر فترة: ${latestHandoverRecord.durationFormatted}`
                            : "يُحتسب تلقائياً"}
                        </span>
                      </div>
                      <div className="text-left shrink-0">
                        <strong className="text-xs sm:text-sm font-black text-emerald-600 dark:text-emerald-300 block">
                          {employeeSummary?.totalWorkFormatted || "0 دقيقة"}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Auto-captured employee/time preview */}
                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl p-3 border border-[#cadce9] dark:border-[#163d61] grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      اسم الموظف المسجل
                    </span>
                    <strong className="text-[#0a2540] dark:text-white font-bold">
                      {user?.name}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      الرقم الوظيفي
                    </span>
                    <strong className="text-[#0891b2] dark:text-cyan-300 font-mono">
                      {user?.employeeId}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      التاريخ والوقت التلقائي
                    </span>
                    <strong
                      className="text-slate-800 dark:text-slate-100 font-mono text-[11px]"
                      dir="ltr"
                    >
                      {nowPreviewDate} • {nowPreviewTime}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      توجيه الصورة والإشعار
                    </span>
                    <strong className="text-amber-700 dark:text-amber-300 flex items-center gap-1 text-[11px]">
                      <BellRing className="w-3.5 h-3.5 shrink-0" />
                      <span>فوري للمدير للمراجعة</span>
                    </strong>
                  </div>
                </div>

                {/* Safety Inspection Checklist */}
                <div className="space-y-2">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                    التحقق الميداني السريع عند الاستلام / التسليم:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {[
                      { key: "perimeterSecured", label: "محيط المبنى والبوابات مؤمنة" },
                      { key: "keysHandedOver", label: "المفاتيح والعهد مكتملة" },
                      { key: "walkieTalkiesCharged", label: "أجهزة الاتصال اللاسلكي تعمل" },
                      { key: "emergencyExitsClear", label: "مخارج الطوارئ سالكة" },
                      { key: "camerasFunctional", label: "أنظمة المراقبة والإنذار تعمل" },
                    ].map((item) => {
                      const checked = checklist[item.key as keyof typeof checklist];
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() =>
                            setChecklist((prev) => ({
                              ...prev,
                              [item.key]: !prev[item.key as keyof typeof checklist],
                            }))
                          }
                          className={`px-3 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                            checked
                              ? "bg-cyan-50 dark:bg-cyan-950/45 border-cyan-300 dark:border-cyan-500/40 text-[#0369a1] dark:text-cyan-200"
                              : "bg-[#f7fbfe] dark:bg-[#06182c] border-slate-200 dark:border-[#163d61] text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          <span>{item.label}</span>
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center ${
                              checked
                                ? "bg-[#0891b2] text-white"
                                : "bg-slate-200 dark:bg-[#123960] text-slate-400"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Optional Notes Input */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    ملاحظات الاستلام أو التسليم (اختياري):
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="مثال: الموقع سليم وتم استلام العهد والمفاتيح بالكامل..."
                    className="w-full h-11 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                {/* Action Buttons: Takeover & Handover (Open Direct Camera Modal Only) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleOpenCameraForAction("takeover")}
                    disabled={submitting || Boolean(activeTakeover)}
                    className={`h-12 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-sm ${
                      activeTakeover
                        ? "bg-slate-200 dark:bg-[#0b2540] text-slate-500 dark:text-slate-400 border border-slate-300 dark:border-[#184468] cursor-not-allowed"
                        : "bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white cursor-pointer active:scale-[0.99] disabled:opacity-60"
                    }`}
                  >
                    {activeTakeover ? (
                      <>
                        <Lock className="w-4 h-4 shrink-0" />
                        <span>استلام الموقع (يلزم التسليم أولاً)</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-5 h-5 text-cyan-300 dark:text-white shrink-0" />
                        <span>استلام الموقع (تصوير اللوحة بالكاميرا)</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleOpenCameraForAction("handover")}
                    disabled={submitting}
                    className="h-12 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition-all shadow-sm bg-[#0891b2] hover:bg-[#0284c7] dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 cursor-pointer active:scale-[0.99] disabled:opacity-60"
                  >
                    <Camera className="w-5 h-5 shrink-0" />
                    <span>تسليم الموقع (تصوير اللوحة بالكاميرا)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Dedicated Personal Employee History Log (or Manager All/Employee-Filtered Log) */}
            <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs p-4 space-y-3.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#163d61] pb-3">
                <div>
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                    <span>
                      {isManager && selectedEmployeeFilter === "all"
                        ? `سجل صور وعمليات استلام وتسليم المواقع (${handovers.length})`
                        : isManager
                        ? `سجل الموظف المحدد (${handovers.length})`
                        : `سجلي الشخصي للاستلام والتسليم والصور (${handovers.length})`}
                    </span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    يُعرض هنا جميع العمليات السابقة بالصور المباشرة، حالة العملية، ومدة البقاء بالساعات والدقائق
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isManager && (
                    <select
                      value={selectedEmployeeFilter}
                      onChange={(e) => setSelectedEmployeeFilter(e.target.value)}
                      className="h-10 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                    >
                      <option value="all">جميع الموظفين</option>
                      {employeesList.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          سجل: {emp.name} ({emp.employeeId})
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={filterAction}
                    onChange={(e) =>
                      setFilterAction(
                        e.target.value as "all" | "takeover" | "handover" | "not_handed_over"
                      )
                    }
                    className="h-10 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                  >
                    <option value="all">كل الحالات</option>
                    <option value="takeover">تم الاستلام</option>
                    <option value="handover">تم التسليم</option>
                    <option value="not_handed_over">لم يتم التسليم (متأخر / ناقص)</option>
                  </select>

                  <div className="relative w-full sm:w-48">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="بحث بالاسم، الرقم، التاريخ..."
                      className="w-full h-10 pr-9 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                </div>
              </div>

              {loading ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  جارٍ تحميل السجلات والصور...
                </div>
              ) : filteredHandovers.length === 0 ? (
                <div className="py-10 text-center space-y-2 border border-dashed border-[#cadce9] dark:border-[#163d61] rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540]/60">
                  <Camera className="w-9 h-9 text-slate-400 mx-auto" />
                  <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    لا توجد عمليات استلام أو تسليم مسجلة مطابقة للفلتر
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    سيظهر هنا سجل وصور كل عملية استلام أو تسليم يتم توثيقها بالكاميرا المباشرة.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredHandovers.map((rec) => {
                    const isTakeover = rec.actionType === "takeover";
                    const reviewStatus = rec.managerReviewStatus || "pending";
                    const opStatus: SiteOperationStatus =
                      rec.operationStatus || (isTakeover ? "تم الاستلام" : "تم التسليم");
                    return (
                      <div
                        key={rec.id}
                        className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50/40 dark:hover:bg-[#0f3154] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0 flex-1">
                          {rec.photo ? (
                            <button
                              type="button"
                              onClick={() => {
                                setInspectedRecord(rec);
                                setReviewNoteInput(rec.managerReviewNote || "");
                              }}
                              className="w-20 h-20 rounded-xl overflow-hidden border-2 border-cyan-400/50 bg-black shrink-0 relative group cursor-pointer shadow-xs"
                              title="عرض الصورة المباشرة بالحجم الكامل"
                            >
                              <img
                                src={rec.photo}
                                alt={`صورة ${isTakeover ? "استلام" : "تسليم"} الموقع - ${rec.employeeName}`}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                              />
                              <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] text-cyan-200 font-bold text-center py-0.5">
                                كاميرا مباشرة
                              </span>
                              <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                <Eye className="w-5 h-5" />
                              </span>
                            </button>
                          ) : (
                            <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 dark:border-[#184468] bg-slate-100 dark:bg-[#06182c] shrink-0 flex flex-col items-center justify-center text-slate-400 text-[10px] text-center p-1">
                              <ImageIcon className="w-5 h-5 mb-1 opacity-60" />
                              <span>سجل سابق</span>
                            </div>
                          )}

                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                                  isTakeover
                                    ? "bg-[#0a2540] dark:bg-cyan-500/20 text-white dark:text-cyan-200 border border-transparent dark:border-cyan-400/35"
                                    : "bg-[#0891b2] text-white"
                                }`}
                              >
                                {isTakeover ? "استلام الموقع" : "تسليم الموقع"}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[10.5px] font-black border ${getStatusBadgeClasses(
                                  opStatus
                                )}`}
                              >
                                {opStatus}
                              </span>
                              <span className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1">
                                <UserCheck className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                                <span>{rec.employeeName}</span>
                              </span>
                              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                ({rec.employeeId})
                              </span>
                              <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                {rec.code}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                              <span className="flex items-center gap-1">
                                <Building2 className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                                <span>{rec.branchName}</span>
                              </span>
                              <span className="flex items-center gap-1 font-bold text-[#0891b2] dark:text-cyan-300 tabular-nums">
                                <Clock className="w-3.5 h-3.5" />
                                <span>{isTakeover ? "وقت الاستلام:" : "وقت التسليم:"}</span>
                                <span className="font-mono" dir="ltr">
                                  {formatRecordDateTime(rec)?.time || rec.time} •{" "}
                                  {formatRecordDateTime(rec)?.date || rec.date}
                                </span>
                              </span>
                              {rec.durationFormatted && (
                                <span className="flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                                  <Timer className="w-3.5 h-3.5" />
                                  <span>مدة البقاء: {rec.durationFormatted}</span>
                                </span>
                              )}
                              {rec.isDelayed && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                                  تأخر في التسليم
                                </span>
                              )}
                            </div>

                            {rec.notes && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-[#06182c] px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468]">
                                {rec.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex sm:flex-col items-end justify-between gap-2 shrink-0">
                          <span
                            className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                              reviewStatus === "approved"
                                ? "text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/35"
                                : reviewStatus === "flagged"
                                ? "text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-500/35"
                                : "text-cyan-800 dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-500/35"
                            }`}
                          >
                            {reviewStatus === "approved"
                              ? "تمت المراجعة والاعتماد"
                              : reviewStatus === "flagged"
                              ? "توجد ملاحظة مراجعة"
                              : "بانتظار مراجعة المدير"}
                          </span>

                          <button
                            type="button"
                            onClick={() => {
                              setInspectedRecord(rec);
                              setReviewNoteInput(rec.managerReviewNote || "");
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {isManager ? "معاينة ومراجعة الصورة" : "عرض التفاصيل والصورة"}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        ) : (
          /* ============================================================= */
          /* Daily Report & Work Hours + Incomplete Operations View        */
          /* ============================================================= */
          <div className="space-y-4">
            {/* Report Header Controls */}
            <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <FileBarChart2 className="w-5 h-5 text-[#0891b2] dark:text-cyan-300" />
                  <span>التقرير اليومي لاستلام وتسليم المواقع وساعات العمل</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  يوضح أسماء الموظفين، أوقات الاستلام والتسليم، مدة البقاء، إجمالي ساعات العمل اليومية، والعمليات الناقصة
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <input
                  type="date"
                  value={reportDate}
                  onChange={(e) => setReportDate(e.target.value)}
                  className="h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono font-bold text-slate-800 dark:text-slate-100"
                />

                {isManager && (
                  <select
                    value={selectedEmployeeFilter}
                    onChange={(e) => setSelectedEmployeeFilter(e.target.value)}
                    className="h-10 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-800 dark:text-slate-100"
                  >
                    <option value="all">جميع الموظفين</option>
                    {employeesList.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId})
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-10 px-3.5 rounded-xl bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة التقرير</span>
                </button>
              </div>
            </div>

            {reportLoading && !dailyReport ? (
              <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-10 text-center text-xs text-slate-500">
                جارٍ إعداد التقرير اليومي...
              </div>
            ) : dailyReport ? (
              <>
                {/* 4 KPI Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-3.5 shadow-xs">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[#0891b2]" />
                      <span>الموظفون النشطون</span>
                    </span>
                    <div className="text-2xl font-black font-mono text-[#0a2540] dark:text-white mt-1">
                      {dailyReport.summary.totalEmployeesActive}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-emerald-200 dark:border-emerald-500/30 p-3.5 shadow-xs">
                    <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>تم التسليم (مكتمل)</span>
                    </span>
                    <div className="text-2xl font-black font-mono text-emerald-700 dark:text-emerald-300 mt-1">
                      {dailyReport.summary.completedCount}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-amber-200 dark:border-amber-500/30 p-3.5 shadow-xs">
                    <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      <span>العمليات الناقصة</span>
                    </span>
                    <div className="text-2xl font-black font-mono text-amber-700 dark:text-amber-300 mt-1">
                      {dailyReport.summary.incompleteCount}
                    </div>
                  </div>

                  <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/30 p-3.5 shadow-xs">
                    <span className="text-[11px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>حالات تأخر التسليم</span>
                    </span>
                    <div className="text-2xl font-black font-mono text-rose-700 dark:text-rose-300 mt-1">
                      {dailyReport.summary.delayedCount}
                    </div>
                  </div>
                </div>

                {/* Employee Daily Work Hours Summary Table */}
                <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-xs overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 dark:border-[#163d61] flex items-center justify-between">
                    <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                      <Timer className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                      <span>إجمالي ساعات عمل كل موظف خلال اليوم ({dailyReport.date})</span>
                    </h3>
                  </div>

                  {dailyReport.employees.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      لا توجد عمليات مسجلة في هذا التاريخ ({dailyReport.date}).
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white font-bold">
                          <tr>
                            <th className="py-2.5 px-4">الموظف</th>
                            <th className="py-2.5 px-3">آخر حالة</th>
                            <th className="py-2.5 px-3">وقت الاستلام</th>
                            <th className="py-2.5 px-3">وقت التسليم</th>
                            <th className="py-2.5 px-3">العمليات الناقصة</th>
                            <th className="py-2.5 px-3">إجمالي ساعات العمل اليوم</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                          {dailyReport.employees.map((emp) => (
                            <tr
                              key={emp.userId}
                              className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
                            >
                              <td className="py-2.5 px-4">
                                <div className="font-bold text-slate-900 dark:text-white">
                                  {emp.employeeName}
                                </div>
                                <div className="text-[10.5px] font-mono text-slate-500 dark:text-slate-400">
                                  {emp.employeeId}
                                </div>
                              </td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${getStatusBadgeClasses(
                                    emp.latestOperationStatus
                                  )}`}
                                >
                                  {emp.latestOperationStatus}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums" dir="ltr">
                                {emp.latestTakeoverTime || "--:--"}
                              </td>
                              <td className="py-2.5 px-3 font-mono tabular-nums" dir="ltr">
                                {emp.latestHandoverTime || "--:--"}
                              </td>
                              <td className="py-2.5 px-3 font-mono font-bold">
                                <span
                                  className={
                                    emp.incompleteCount > 0
                                      ? "text-rose-600 dark:text-rose-400"
                                      : "text-emerald-600 dark:text-emerald-400"
                                  }
                                >
                                  {emp.incompleteCount}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 font-black text-[#0891b2] dark:text-cyan-300">
                                {emp.totalWorkFormatted}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Incomplete Operations & Delayed Handovers Section */}
                {dailyReport.incompleteOperations.length > 0 && (
                  <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-rose-300 dark:border-rose-500/40 p-4 space-y-3 shadow-xs">
                    <h3 className="text-sm font-black text-rose-800 dark:text-rose-300 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4" />
                      <span>
                        العمليات الناقصة ولم يتم تسليمها ({dailyReport.incompleteOperations.length})
                      </span>
                    </h3>
                    <div className="space-y-2">
                      {dailyReport.incompleteOperations.map((cycle) => (
                        <div
                          key={cycle.id}
                          className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-500/35 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                              <span>{cycle.employeeName}</span>
                              <span className="font-mono text-[11px] text-slate-500">
                                ({cycle.employeeId})
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getStatusBadgeClasses(
                                  cycle.operationStatus
                                )}`}
                              >
                                {cycle.operationStatus}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 dark:text-slate-300">
                              وقت الاستلام:{" "}
                              <strong className="font-mono" dir="ltr">
                                {cycle.takeoverTime || "--:--"} ({cycle.takeoverDate || "--"})
                              </strong>{" "}
                              • وقت التسليم: <strong>غير مسجل</strong> • مدة البقاء:{" "}
                              <strong>{cycle.durationFormatted}</strong>
                            </div>
                            {cycle.incompleteReason && (
                              <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                                {cycle.incompleteReason}
                              </div>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => handleInspectCycle(cycle)}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 text-[11px] font-bold cursor-pointer"
                          >
                            عرض الصورة
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* All Daily Shift Cycles Table */}
                <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 space-y-3 shadow-xs">
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                    تفاصيل عمليات الاستلام والتسليم ليوم {dailyReport.date} (
                    {dailyReport.cycles.length})
                  </h3>

                  {dailyReport.cycles.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                      لا توجد دورات استلام وتسليم مسجلة لهذا اليوم.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {dailyReport.cycles.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] flex flex-wrap items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
                                {c.code}
                              </span>
                              <strong className="text-slate-900 dark:text-white">
                                {c.employeeName}
                              </strong>
                              <span
                                className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getStatusBadgeClasses(
                                  c.operationStatus
                                )}`}
                              >
                                {c.operationStatus}
                              </span>
                              {c.isDelayed && (
                                <span className="px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px] font-bold">
                                  متأخر
                                </span>
                              )}
                            </div>

                            <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3">
                              <span>
                                استلام:{" "}
                                <strong className="font-mono" dir="ltr">
                                  {c.takeoverTime || "--:--"}
                                </strong>
                              </span>
                              <span>
                                تسليم:{" "}
                                <strong className="font-mono" dir="ltr">
                                  {c.handoverTime || "لم يتم التسليم"}
                                </strong>
                              </span>
                              <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                                مدة البقاء: {c.durationFormatted}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleInspectCycle(c)}
                            className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>عرض الصور</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        )}
      </div>

      {/* Live Direct Camera Capture Modal (Strictly NO gallery/file upload) */}
      <LiveCameraCaptureModal
        isOpen={pendingCameraAction !== null}
        actionLabel={pendingCameraAction === "takeover" ? "استلام الموقع" : "تسليم الموقع"}
        employeeName={user?.name || "الموظف"}
        employeeId={user?.employeeId}
        submitting={submitting}
        onClose={() => setPendingCameraAction(null)}
        onConfirmCapture={handleConfirmLivePhoto}
      />

      {/* Photo Inspection & Manager Review Modal */}
      {inspectedRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
          dir="rtl"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-2xl shadow-2xl border border-[#cadce9] dark:border-cyan-500/35 overflow-hidden flex flex-col max-h-[92vh]">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white px-5 py-3.5 border-b-2 border-cyan-400/50 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <Camera className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black">
                  معاينة ومراجعة توثيق{" "}
                  {inspectedRecord.actionType === "takeover" ? "استلام الموقع" : "تسليم الموقع"} (
                  {inspectedRecord.code})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInspectedRecord(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs">
              {/* Live Camera Photo vs Official Reference Sign Comparison */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/40 border border-cyan-200 dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-300 font-bold text-[11px]">
                    صورة الموظف الملتقطة بالكاميرا المباشرة
                  </span>
                  {inspectedRecord.photo ? (
                    <div className="rounded-2xl overflow-hidden bg-black border border-[#cadce9] dark:border-cyan-500/30 h-[260px] flex items-center justify-center">
                      <img
                        src={inspectedRecord.photo}
                        alt={`صورة مباشرة - ${inspectedRecord.employeeName}`}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#184468] p-8 h-[260px] flex items-center justify-center text-center text-slate-500 dark:text-slate-400">
                      سجل قديم تم حفظه قبل تفعيل التصوير المباشر.
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-300 font-bold text-[11px]">
                    اللوحة الرسمية المرجعية للمقارنة
                  </span>
                  <div className="rounded-2xl overflow-hidden bg-white border border-rose-200 dark:border-rose-500/35 h-[260px] flex items-center justify-center p-2">
                    <img
                      src={inspectedRecord.referenceSignImage || OFFICIAL_HANDOVER_SIGN.imageUrl}
                      alt={inspectedRecord.referenceSignTitle || OFFICIAL_HANDOVER_SIGN.titleAr}
                      className="w-full h-full object-contain"
                    />
                  </div>
                </div>
              </div>

              {/* Metadata Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    اسم الموظف
                  </span>
                  <strong className="text-slate-900 dark:text-white">
                    {inspectedRecord.employeeName}
                  </strong>
                  <span className="block text-[10px] font-mono text-slate-500">
                    {inspectedRecord.employeeId}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    حالة العملية
                  </span>
                  <strong className="text-[#0891b2] dark:text-cyan-300">
                    {inspectedRecord.operationStatus ||
                      (inspectedRecord.actionType === "takeover" ? "تم الاستلام" : "تم التسليم")}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    {inspectedRecord.actionType === "takeover"
                      ? "وقت الاستلام (تلقائي)"
                      : "وقت التسليم (تلقائي)"}
                  </span>
                  <strong className="font-mono text-slate-800 dark:text-slate-100" dir="ltr">
                    {formatRecordDateTime(inspectedRecord)?.time || inspectedRecord.time} •{" "}
                    {formatRecordDateTime(inspectedRecord)?.date || inspectedRecord.date}
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    مدة البقاء / الموقع
                  </span>
                  <strong className="text-emerald-700 dark:text-emerald-300 block">
                    {inspectedRecord.durationFormatted || "مسجل"}
                  </strong>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                    {inspectedRecord.branchName}
                  </span>
                </div>
              </div>

              {inspectedRecord.notes && (
                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-bold mb-1">
                    ملاحظات الموظف:
                  </span>
                  <p className="text-slate-800 dark:text-slate-100">{inspectedRecord.notes}</p>
                </div>
              )}

              {/* Existing Review Status */}
              {inspectedRecord.managerReviewedBy && (
                <div className="bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-500/35 rounded-xl p-3 space-y-1">
                  <div className="font-bold text-emerald-900 dark:text-emerald-200">
                    قرار المراجعة:{" "}
                    {inspectedRecord.managerReviewStatus === "approved"
                      ? "معتمد"
                      : "ملاحظة مراجعة"}{" "}
                    — بواسطة {inspectedRecord.managerReviewedBy}
                  </div>
                  {inspectedRecord.managerReviewNote && (
                    <p className="text-slate-700 dark:text-slate-200">
                      ملاحظة المدير: {inspectedRecord.managerReviewNote}
                    </p>
                  )}
                </div>
              )}

              {/* Manager Review Controls */}
              {isManager && (
                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-cyan-300/60 dark:border-cyan-500/35 rounded-xl p-3.5 space-y-3">
                  <label className="block font-black text-[#0a2540] dark:text-white">
                    مراجعة المدير للصورة والعملية:
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNoteInput}
                    onChange={(e) => setReviewNoteInput(e.target.value)}
                    placeholder="اكتب ملاحظة المراجعة للموظف (اختياري عند الاعتماد، ومستحسن عند وجود ملاحظة)..."
                    className="w-full rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] p-2.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                  />
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={reviewSaving}
                      onClick={() => void handleManagerReview("flagged")}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <MessageSquareWarning className="w-4 h-4" />
                      <span>تسجيل ملاحظة مراجعة</span>
                    </button>
                    <button
                      type="button"
                      disabled={reviewSaving}
                      onClick={() => void handleManagerReview("approved")}
                      className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{reviewSaving ? "جارٍ الحفظ..." : "اعتماد الصورة والعملية"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
