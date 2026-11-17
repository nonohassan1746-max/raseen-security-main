import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardCheck,
  Eye,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ShieldCheck,
  Users,
  Database,
  History,
  RefreshCw,
  ArrowRight,
  Lock,
  Unlock,
  Play,
  FileCheck2,
  Search,
  Check,
  RotateCcw,
  Wrench,
  Activity,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import {
  ManagerReviewCenterResponse,
  StagedChangeItem,
} from "../types";
import { getPermissionLabel, isPrimaryManagerUser } from "../utils/permissions";
import {
  clearCapturedClientErrors,
  getCapturedClientErrors,
} from "../utils/clientErrorTracker";
import { useSyncRefresh } from "../utils/syncBus";
import type { ExecutiveTab } from "./ExecutiveSidebar";

interface ManagerReviewViewProps {
  onBack?: () => void;
  onNavigate?: (tab: ExecutiveTab) => void;
  isStagingPreviewActive?: boolean;
  previewPerspective?: "manager" | "employee";
  onEnterStagingPreview?: (
    perspective: "manager" | "employee",
    targetTab?: ExecutiveTab
  ) => void;
  onExitStagingPreview?: () => void;
}

type ReviewSubTab = "staging" | "diagnostics" | "accounts_permissions" | "operations_log";

export const ManagerReviewView: React.FC<ManagerReviewViewProps> = ({
  onBack,
  onNavigate,
  isStagingPreviewActive = false,
  previewPerspective = "manager",
  onEnterStagingPreview,
  onExitStagingPreview,
}) => {
  const { user } = useAuth();
  const { refreshSettings } = useSettings();
  const isPrimary = isPrimaryManagerUser(user);

  const [activeSubTab, setActiveSubTab] = useState<ReviewSubTab>("staging");
  const [data, setData] = useState<ManagerReviewCenterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Draft staging settings editor
  const [draftOperational, setDraftOperational] = useState("");
  const [draftSystemInst, setDraftSystemInst] = useState("");
  const [draftNotificationsEnabled, setDraftNotificationsEnabled] = useState(true);

  // Filters
  const [empSearch, setEmpSearch] = useState("");
  const [empStatusFilter, setEmpStatusFilter] = useState<
    "all" | "active" | "pending_activation" | "suspended" | "no_shift"
  >("all");
  const [opsSearch, setOpsSearch] = useState("");
  const [opsCategoryFilter, setOpsCategoryFilter] = useState<string>("all");

  // Approve & Reject modals
  const [isApproveModalOpen, setIsApproveModalOpen] = useState(false);
  const [approvalNote, setApprovalNote] = useState("");
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");

  // Client runtime errors snapshot
  const [clientErrors, setClientErrors] = useState(() => getCapturedClientErrors());

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-user-id": user?.id || "",
      "x-user-role": user?.role || "",
    }),
    [user?.id, user?.role]
  );

  const loadReviewCenter = useCallback(
    async (silent = false) => {
      if (!user || !isPrimary) {
        if (!silent) setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/manager/review-center", {
          cache: "no-store",
          headers: authHeaders,
        });
        const json = await res.json();
        if (!res.ok) {
          if (!silent) {
            setFeedback({
              type: "error",
              text: json?.error || "تعذر تحميل مركز المراجعة والاعتماد.",
            });
          }
        } else {
          setData(json);
          setDraftOperational(json.stagedDraftSettings?.operationalInstructions || "");
          setDraftSystemInst(json.stagedDraftSettings?.systemInstruction || "");
          setDraftNotificationsEnabled(
            json.stagedDraftSettings?.notificationsEnabled !== false
          );
          setClientErrors(getCapturedClientErrors());
        }
      } catch {
        if (!silent) {
          setFeedback({
            type: "error",
            text: "تعذر الاتصال بالخادم أثناء تحميل بيانات المراجعة.",
          });
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, isPrimary, authHeaders]
  );

  useEffect(() => {
    loadReviewCenter(false);
  }, [loadReviewCenter]);

  useSyncRefresh(
    ["employees", "managers", "settings", "site_handovers", "shifts", "*"],
    () => {
      loadReviewCenter(true);
    },
    Boolean(user?.id && isPrimary)
  );

  const handleRunDiagnostics = async () => {
    setBusyAction("diagnostics");
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/review-center/run-diagnostics", {
        method: "POST",
        headers: authHeaders,
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json?.error || "فشل فحص الأخطاء." });
      } else {
        setClientErrors(getCapturedClientErrors());
        await loadReviewCenter(true);
        const crit = json?.diagnostics?.criticalCount || 0;
        const warn = json?.diagnostics?.warningCount || 0;
        setFeedback({
          type: crit > 0 ? "error" : "success",
          text:
            crit > 0
              ? `رصد الفحص ${crit} مشكلة حرجة و${warn} تنبيهات تتطلب المعالجة قبل الاعتماد.`
              : `اكتمل الفحص بنجاح: لا توجد أخطاء حرجة (${warn} تنبيهات اختيارية للمراجعة).`,
        });
      }
    } catch {
      setFeedback({ type: "error", text: "فشل تشغيل الفحص الشامل." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleStagingHold = async (holdUpdatesFromEmployees: boolean) => {
    setBusyAction("toggle_hold");
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/review-center/staging-mode", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ holdUpdatesFromEmployees }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json?.error || "تعذر تغيير حالة حجز التحديثات." });
      } else {
        setFeedback({ type: "success", text: json.message });
        await loadReviewCenter(true);
      }
    } catch {
      setFeedback({ type: "error", text: "فشل الاتصال بالخادم." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTestStagedItem = async (
    item: StagedChangeItem,
    status: "tested" | "pending_review" | "rejected"
  ) => {
    setBusyAction(`test-${item.id}`);
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/review-center/test-item", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ itemId: item.id, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json?.error || "تعذر تحديث حالة التجربة." });
      } else {
        await loadReviewCenter(true);
      }
    } catch {
      setFeedback({ type: "error", text: "تعذر الاتصال بالخادم." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveStagedSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction("save_draft");
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/review-center/save-staged-settings", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          operationalInstructions: draftOperational,
          systemInstruction: draftSystemInst,
          notificationsEnabled: draftNotificationsEnabled,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json?.error || "فشل حفظ المسودة." });
      } else {
        setFeedback({ type: "success", text: json.message });
        await Promise.all([loadReviewCenter(true), refreshSettings()]);
      }
    } catch {
      setFeedback({ type: "error", text: "فشل الاتصال بالخادم أثناء حفظ المسودة." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleApproveAndPublish = async () => {
    setBusyAction("approve_publish");
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/review-center/approve-publish", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ approvalNote }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json?.error || "تعذر اعتماد ونشر التحديث.",
        });
        setIsApproveModalOpen(false);
        await loadReviewCenter(true);
      } else {
        setIsApproveModalOpen(false);
        setApprovalNote("");
        setFeedback({ type: "success", text: json.message });
        await Promise.all([loadReviewCenter(true), refreshSettings()]);
      }
    } catch {
      setFeedback({ type: "error", text: "فشل الاتصال بالخادم أثناء الاعتماد." });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRejectRelease = async () => {
    if (!rejectReason.trim()) return;
    setBusyAction("reject_release");
    setFeedback(null);
    try {
      const res = await fetch("/api/manager/review-center/reject", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ reason: rejectReason.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json?.error || "تعذر حفظ قرار الإيقاف." });
      } else {
        setIsRejectModalOpen(false);
        setRejectReason("");
        setFeedback({ type: "success", text: json.message });
        await loadReviewCenter(true);
      }
    } catch {
      setFeedback({ type: "error", text: "فشل الاتصال بالخادم." });
    } finally {
      setBusyAction(null);
    }
  };

  const filteredEmployees = useMemo(() => {
    const list = data?.accountsReview?.employees || [];
    const q = empSearch.trim().toLowerCase();
    return list.filter((emp) => {
      if (empStatusFilter === "no_shift") {
        if (emp.status !== "active" || emp.shiftName || emp.hasSchedule) return false;
      } else if (empStatusFilter !== "all" && emp.status !== empStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        emp.name.toLowerCase().includes(q) ||
        emp.employeeId.toLowerCase().includes(q) ||
        emp.phone.toLowerCase().includes(q)
      );
    });
  }, [data?.accountsReview?.employees, empSearch, empStatusFilter]);

  const filteredOperations = useMemo(() => {
    const list = data?.operationsFeed || [];
    const q = opsSearch.trim().toLowerCase();
    return list.filter((op) => {
      if (opsCategoryFilter !== "all" && op.sourceCategory !== opsCategoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        op.summary.toLowerCase().includes(q) ||
        op.actorName.toLowerCase().includes(q) ||
        op.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [data?.operationsFeed, opsSearch, opsCategoryFilter]);

  if (!isPrimary) {
    return (
      <div className="p-6 max-w-xl mx-auto mt-10" dir="rtl">
        <div className="bg-white dark:bg-[#09213a] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            قسم مقيد — مخصص للمدير العام الأساسي فقط
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            وضع المراجعة والإشراف والاعتماد النهائي متاح حصرياً لحساب المدير الأساسي.
          </p>
        </div>
      </div>
    );
  }

  const gov = data?.releaseGovernance;
  const diag = data?.diagnostics;
  const isHeld = Boolean(gov?.holdUpdatesFromEmployees);
  const testedCount = (gov?.stagedChanges || []).filter(
    (c) => c.status === "tested" || c.status === "approved"
  ).length;
  const totalChangesCount = (gov?.stagedChanges || []).length;
  const totalCriticalIssues = (diag?.criticalCount || 0) + clientErrors.length;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 text-right" dir="rtl">
      {/* Header Bar */}
      <div className="bg-[#0a2540] text-white rounded-2xl p-5 border border-cyan-500/25 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
                title="عودة"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <ClipboardCheck className="w-6 h-6 text-cyan-300 shrink-0" />
            <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
              وضع المراجعة والإشراف والاعتماد النهائي للمدير
            </h1>
          </div>
          <p className="text-xs text-cyan-100/85 leading-relaxed max-w-3xl">
            تحكّم إداري كامل لمراجعة النسخة التجريبية، تجربة جميع التعديلات بنفسك (بمنظور المدير أو الموظف)، فحص الأخطاء والحسابات والصلاحيات، وعدم نشر أي تحديث للموظفين إلا بعد موافقتك النهائية.
          </p>
          {gov && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-cyan-200/90 pt-1 tabular-nums">
              <span>الإصدار المعتمد حالياً للموظفين: {gov.publishedVersion}</span>
              <span aria-hidden="true">·</span>
              <span>النسخة التجريبية قيد المراجعة: {gov.stagingVersion}</span>
              <span aria-hidden="true">·</span>
              <span>
                حالة النشر:{" "}
                {gov.status === "approved_live" && !gov.holdUpdatesFromEmployees
                  ? "معتمد ومنشور للموظفين"
                  : gov.status === "changes_requested"
                  ? "موقوف للتعديل (محجوز عن الموظفين)"
                  : "قيد المراجعة — محجوز عن الموظفين"}
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadReviewCenter(false)}
            disabled={loading || busyAction !== null}
            className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث الفحص</span>
          </button>

          {!isStagingPreviewActive ? (
            <button
              type="button"
              onClick={() => onEnterStagingPreview?.("manager", "site_handover")}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>تجربة النسخة التجريبية</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onExitStagingPreview?.()}
              className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>إنهاء المعاينة ({previewPerspective === "employee" ? "منظور موظف" : "منظور مدير"})</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-xl px-4 py-3 border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-100"
              : "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-500/35 text-rose-900 dark:text-rose-100"
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-current opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Gate Governance Control Strip */}
      {gov && (
        <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                isHeld
                  ? "bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300"
                  : "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300"
              }`}
            >
              {isHeld ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
            </div>
            <div className="space-y-1">
              <div className="text-sm font-black text-slate-900 dark:text-white">
                {isHeld
                  ? "بوابة الحماية مفعّلة: التعديلات الجديدة محجوزة في النسخة التجريبية عن الموظفين"
                  : "التحديث معتمد ومنشور للموظفين — يمكنك إعادة تفعيل الحجز قبل أي تعديل جديد"}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {isHeld
                  ? gov.lastRejectedReason
                    ? `آخر قرار: إيقاف النشر — ${gov.lastRejectedReason}`
                    : "لن يتم إرسال أو تفعيل مسودة التحديثات لدى حسابات الموظفين إلا بعد ضغطك على زر «اعتماد ونشر التحديث رسمياً للموظفين»."
                  : `آخر اعتماد رسمي: ${gov.lastApprovedBy || "المدير العام"}${
                      gov.lastApprovedAt
                        ? ` بتاريخ ${new Date(gov.lastApprovedAt).toLocaleString("ar-SA")}`
                        : ""
                    }`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isHeld ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(true)}
                  disabled={busyAction !== null}
                  className="px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <XCircle className="w-4 h-4" />
                  <span>رفض / إرجاع للتعديل</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsApproveModalOpen(true)}
                  disabled={busyAction !== null}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>اعتماد ونشر التحديث رسمياً للموظفين</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleToggleStagingHold(true)}
                disabled={busyAction !== null}
                className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
              >
                <Lock className="w-4 h-4 text-cyan-300" />
                <span>تفعيل وضع المراجعة لتعديل جديد</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* 4 Summary Metrics */}
      {data && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              جاهزية التعديلات المجربة
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {testedCount} / {totalChangesCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              بنود تعديل قيد المراجعة والتجربة
            </div>
          </div>

          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              فحص الأخطاء والمشاكل
            </div>
            <div
              className={`text-2xl font-black mt-1 tabular-nums ${
                totalCriticalIssues > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : (diag?.warningCount || 0) > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400"
              }`}
            >
              {totalCriticalIssues} حرجة · {diag?.warningCount || 0} تنبيه
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {totalCriticalIssues === 0 ? "جاهز للاعتماد الفني" : "يوجد عائق يمنع النشر"}
            </div>
          </div>

          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              الحسابات والصلاحيات
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {data.accountsReview.counts.activeEmployees} موظف · {data.accountsReview.counts.activeManagers} مدير
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              بانتظار التفعيل: {data.accountsReview.counts.pendingActivationEmployees} · بدون وردية:{" "}
              {data.accountsReview.counts.unassignedShiftEmployees}
            </div>
          </div>

          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-4">
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              سجل العمليات والتغييرات
            </div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {data.operationsFeed.length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              تعديلات برمجية وإدارية مسجلة بالقاعدة
            </div>
          </div>
        </div>
      )}

      {/* Segmented Navigation Tabs */}
      <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-1.5 flex flex-wrap gap-1">
        {[
          { id: "staging" as const, label: "معاينة النسخة التجريبية والتعديلات", icon: Eye },
          {
            id: "diagnostics" as const,
            label: `فحص الأخطاء والمشاكل (${totalCriticalIssues + (diag?.warningCount || 0)})`,
            icon: Wrench,
          },
          { id: "accounts_permissions" as const, label: "مراجعة الحسابات والبيانات والصلاحيات", icon: Users },
          { id: "operations_log" as const, label: "سجل العمليات والتغييرات", icon: History },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                active
                  ? "bg-[#0a2540] text-white dark:bg-[#0891b2]"
                  : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0d2d4f]"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Staging Preview & Changes Testing */}
      {activeSubTab === "staging" && data && (
        <div className="space-y-4">
          {/* Interactive Role Simulator Launcher */}
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  تجربة النسخة التجريبية مباشرة قبل النشر
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  افتح النسخة التجريبية وتنقل بين الشاشات بنفسك للتأكد من كاميرا استلام المواقع المباشرة وإلغاء GPS وصلاحيات الموظفين قبل الموافقة النهائية.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onEnterStagingPreview?.("manager", "site_handover")}
                  className="px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>تجربة بمنظور المدير</span>
                </button>
                <button
                  type="button"
                  onClick={() => onEnterStagingPreview?.("employee", "site_handover")}
                  className="px-3.5 py-2 rounded-xl bg-[#0a2540] hover:bg-[#10355b] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 text-cyan-300" />
                  <span>محاكاة تجربة الموظف (استلام بالكاميرا)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Staged Changes Checklist */}
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                قائمة التعديلات المدرجة في النسخة التجريبية ({gov?.stagingVersion})
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                مُختبر: {testedCount} من {totalChangesCount}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#163d61]">
              {(gov?.stagedChanges || []).map((item) => (
                <div
                  key={item.id}
                  className="py-4 first:pt-2 last:pb-2 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-black text-sm text-slate-900 dark:text-white">
                        {item.title}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span
                        className={`font-bold ${
                          item.status === "tested" || item.status === "approved"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : item.status === "rejected"
                            ? "text-rose-600 dark:text-rose-400"
                            : "text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {item.status === "approved"
                          ? "معتمد ومنشور"
                          : item.status === "tested"
                          ? "تمت التجربة بنجاح"
                          : item.status === "rejected"
                          ? "يتطلب تعديل"
                          : "بانتظار التجربة"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {item.description}
                    </p>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      الوحدات المتأثرة: {item.affectedModules.join(" / ")}
                      {item.testedBy && item.testedAt
                        ? ` · آخر مراجعة بواسطة ${item.testedBy} (${new Date(item.testedAt).toLocaleString("ar-SA")})`
                        : ""}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.targetTab && (
                      <button
                        type="button"
                        onClick={() =>
                          onEnterStagingPreview?.(
                            "manager",
                            item.targetTab as ExecutiveTab
                          )
                        }
                        className="px-3 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#1d4c78] hover:bg-slate-50 dark:hover:bg-[#0e2d4d] text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                      >
                        فتح وتجربة الشاشة
                      </button>
                    )}

                    {item.status !== "approved" && (
                      <>
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() =>
                            handleTestStagedItem(
                              item,
                              item.status === "tested" ? "pending_review" : "tested"
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap ${
                            item.status === "tested"
                              ? "bg-emerald-600 text-white hover:bg-emerald-700"
                              : "bg-[#0891b2] text-white hover:bg-[#0284c7]"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>
                            {item.status === "tested" ? "مُجرب ✓" : "تأكيد نجاح التجربة"}
                          </span>
                        </button>

                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleTestStagedItem(item, "rejected")}
                          className="px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          تسجيل ملاحظة
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Staged Settings Draft Sandbox */}
          <form
            onSubmit={handleSaveStagedSettings}
            className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  تعديل واختبار التعليمات والإعدادات في النسخة التجريبية
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  أي تعديل تحفظه هنا يبقى محجوزاً في النسخة التجريبية لك فقط ولن يظهر للموظفين إلا بعد ضغط «اعتماد ونشر التحديث رسمياً».
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  التعليمات التشغيلية للميدان (مسودة تجريبية)
                </label>
                <textarea
                  rows={3}
                  value={draftOperational}
                  onChange={(e) => setDraftOperational(e.target.value)}
                  className="w-full rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  التوجيه العام لمنظومة رَصِين (مسودة تجريبية)
                </label>
                <textarea
                  rows={3}
                  value={draftSystemInst}
                  onChange={(e) => setDraftSystemInst(e.target.value)}
                  className="w-full rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draftNotificationsEnabled}
                  onChange={(e) => setDraftNotificationsEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[#0891b2]"
                />
                <span>تفعيل الإشعارات الفورية في النسخة القادمة</span>
              </label>

              <button
                type="submit"
                disabled={busyAction !== null}
                className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
              >
                {busyAction === "save_draft"
                  ? "جاري الحفظ في المسودة..."
                  : "حفظ في النسخة التجريبية (دون نشر للموظفين)"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: Diagnostics & Pre-Release Error Scanner */}
      {activeSubTab === "diagnostics" && data && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  نتائج الفحص التلقائي للأخطاء والمشاكل قبل الاعتماد
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  آخر فحص:{" "}
                  {diag?.ranAt
                    ? new Date(diag.ranAt).toLocaleString("ar-SA")
                    : "--"}
                </p>
              </div>
              <button
                type="button"
                onClick={handleRunDiagnostics}
                disabled={busyAction !== null}
                className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Wrench className="w-4 h-4" />
                <span>إعادة الفحص الشامل الآن</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {(diag?.items || []).map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    item.severity === "critical"
                      ? "bg-rose-50/70 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/40"
                      : item.severity === "warning"
                      ? "bg-amber-50/70 dark:bg-amber-950/35 border-amber-200 dark:border-amber-500/40"
                      : "bg-emerald-50/50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-500/30"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {item.severity === "critical" ? (
                      <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    ) : item.severity === "warning" ? (
                      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5">
                      <div className="text-xs font-black text-slate-900 dark:text-white">
                        {item.title}{" "}
                        <span className="font-normal text-slate-500 dark:text-slate-400">
                          · {item.category}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                        {item.description}
                      </p>
                    </div>
                  </div>

                  {item.targetTab && item.severity !== "ok" && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(item.targetTab as ExecutiveTab)}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#1c4b75] text-xs font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-50 cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      انتقال للمعالجة
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Client Runtime Errors Panel */}
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#0891b2]" />
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  أخطاء التشغيل المرصودة أثناء تجربة الواجهة ({clientErrors.length})
                </h3>
              </div>
              {clientErrors.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    clearCapturedClientErrors();
                    setClientErrors([]);
                  }}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>مسح السجل</span>
                </button>
              )}
            </div>

            {clientErrors.length === 0 ? (
              <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-3">
                لم يتم رصد أي أخطاء برمجية أو استثناءات تشغيل في واجهة المتصفح خلال جلستك الحالية.
              </div>
            ) : (
              <div className="space-y-2">
                {clientErrors.map((err) => (
                  <div
                    key={err.id}
                    className="rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs space-y-1"
                  >
                    <div className="font-bold text-rose-900 dark:text-rose-100">
                      {err.message}
                    </div>
                    <div className="text-[11px] text-rose-700 dark:text-rose-300 font-mono" dir="ltr">
                      {err.source} · {new Date(err.timestamp).toLocaleTimeString()}
                      {err.details ? ` · ${err.details}` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Employee Accounts, Manager Permissions & Central Data Audit */}
      {activeSubTab === "accounts_permissions" && data && (
        <div className="space-y-4">
          {/* Central Data Integrity Snapshot */}
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0891b2]" />
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  ملخص سلامة البيانات المركزية
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                حجم قاعدة البيانات:{" "}
                {(data.dataIntegrity.databaseFileSizeBytes / 1024).toFixed(1)} كيلوبايت
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
              {[
                { label: "الحسابات النشطة", val: data.dataIntegrity.usersCount },
                { label: "الورديات", val: data.dataIntegrity.shiftsCount },
                { label: "سجلات الحضور", val: data.dataIntegrity.attendanceCount },
                { label: "استلام المواقع", val: data.dataIntegrity.siteHandoversCount },
                { label: "البلاغات والمخالفات", val: data.dataIntegrity.incidentsCount + data.dataIntegrity.violationsCount },
                { label: "التعاميم والنسخ", val: data.dataIntegrity.circularsCount + data.dataIntegrity.backupsCount },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#163d61] rounded-xl p-2.5"
                >
                  <div className="text-lg font-black text-slate-900 dark:text-white tabular-nums">
                    {stat.val}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Managers & Permissions Audit */}
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                مراجعة حسابات المدراء والمشرفين وصلاحياتهم ({data.accountsReview.managers.length})
              </h2>
              {onNavigate && (
                <button
                  type="button"
                  onClick={() => onNavigate("managers_permissions")}
                  className="text-xs font-bold text-[#0891b2] hover:underline cursor-pointer"
                >
                  إدارة وتعديل الصلاحيات
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#163d61]">
              {data.accountsReview.managers.map((mgr) => (
                <div key={mgr.id} className="py-3 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {mgr.name}{" "}
                      <span className="font-normal text-slate-500 dark:text-slate-400">
                        · {mgr.title} · {mgr.employeeId}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold tabular-nums">
                      <span
                        className={
                          mgr.status === "active"
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }
                      >
                        {mgr.status === "active" ? "نشط" : "موقوف"}
                      </span>
                      <span aria-hidden="true" className="mx-1.5 text-slate-400">·</span>
                      <span className="text-slate-600 dark:text-slate-300">
                        {mgr.isPrimaryManager
                          ? "كامل الصلاحيات الإدارية (المدير الأساسي)"
                          : `${mgr.permissionsCount} صلاحية ممنوحة`}
                      </span>
                    </div>
                  </div>
                  {!mgr.isPrimaryManager && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                      {mgr.permissions.length > 0
                        ? mgr.permissions.map((p) => getPermissionLabel(p)).join(" · ")
                        : "لا توجد صلاحيات ممنوحة لهذا الحساب حالياً."}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Employees Accounts Audit */}
          <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                مراجعة حسابات الموظفين والورديات ({filteredEmployees.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    placeholder="بحث بالاسم أو الرقم..."
                    className="pr-8 pl-3 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <select
                  value={empStatusFilter}
                  onChange={(e) => setEmpStatusFilter(e.target.value as any)}
                  className="px-3 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">جميع الحالات</option>
                  <option value="active">نشط</option>
                  <option value="pending_activation">بانتظار التفعيل</option>
                  <option value="suspended">موقوف</option>
                  <option value="no_shift">بدون وردية/جدول</option>
                </select>
                {onNavigate && (
                  <button
                    type="button"
                    onClick={() => onNavigate("employees")}
                    className="px-3 py-1.5 rounded-xl bg-[#0891b2] text-white text-xs font-bold cursor-pointer"
                  >
                    إدارة الموظفين
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-right">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#163d61] text-slate-500 dark:text-slate-400">
                    <th className="py-2 px-3">الموظف</th>
                    <th className="py-2 px-3">الجوال</th>
                    <th className="py-2 px-3">الحالة</th>
                    <th className="py-2 px-3">الوردية / الجدول</th>
                    <th className="py-2 px-3">الحضور</th>
                    <th className="py-2 px-3">استلام المواقع</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                  {filteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-[#0b2540]">
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {emp.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {emp.employeeId} · {emp.title}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300" dir="ltr">
                        {emp.phone}
                      </td>
                      <td className="py-2.5 px-3 font-bold">
                        <span
                          className={
                            emp.status === "active"
                              ? "text-emerald-600 dark:text-emerald-400"
                              : emp.status === "pending_activation"
                              ? "text-amber-600 dark:text-amber-400"
                              : "text-rose-600 dark:text-rose-400"
                          }
                        >
                          {emp.status === "active"
                            ? "مفعل"
                            : emp.status === "pending_activation"
                            ? "بانتظار التفعيل"
                            : "موقوف"}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                        {emp.shiftName || (emp.hasSchedule ? "جدول أسبوعي مخصص" : "غير معين")}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {emp.attendanceCount} سجل
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-700 dark:text-slate-300">
                        {emp.siteHandoversCount} عملية
                        {emp.hasOpenTakeover ? " (مستلم حالياً)" : ""}
                      </td>
                    </tr>
                  ))}
                  {filteredEmployees.length === 0 && (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-6 text-center text-slate-500 dark:text-slate-400"
                      >
                        لا توجد حسابات مطابقة للتصفية المحددة.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Operations & Changelogs Timeline */}
      {activeSubTab === "operations_log" && data && (
        <div className="bg-white dark:bg-[#09213a] rounded-2xl border border-[#cadce9] dark:border-[#163d61] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                سجل جميع العمليات والتغييرات في التطبيق ({filteredOperations.length})
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                سجل موحد يوضح كل تغيير برمجي أو إداري، التعديلات على الحسابات والصلاحيات، وقرارات المراجعة والاعتماد.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={opsSearch}
                  onChange={(e) => setOpsSearch(e.target.value)}
                  placeholder="بحث في السجل..."
                  className="pr-8 pl-3 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <select
                value={opsCategoryFilter}
                onChange={(e) => setOpsCategoryFilter(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] text-xs text-slate-900 dark:text-white"
              >
                <option value="all">كل الأقسام</option>
                <option value="control_operations">المراجعة والقيادة والسيطرة</option>
                <option value="code_changes">التعديلات البرمجية</option>
                <option value="managers_permissions">المدراء والصلاحيات</option>
                <option value="attendance">الحضور والانصراف</option>
                <option value="incidents">البلاغات والحوادث</option>
                <option value="violations">المخالفات</option>
              </select>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#163d61] max-h-[540px] overflow-y-auto">
            {filteredOperations.map((op) => (
              <div key={op.id} className="py-3 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="font-bold text-slate-900 dark:text-white">
                    {op.sourceLabel}{" "}
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      · {op.actorName} ({op.actorRole})
                    </span>
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {op.date} · {op.time}
                  </div>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    op.severity === "critical"
                      ? "text-rose-700 dark:text-rose-300 font-semibold"
                      : op.severity === "warning"
                      ? "text-amber-700 dark:text-amber-300"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {op.summary}
                </p>
              </div>
            ))}
            {filteredOperations.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد عمليات مطابقة لخيارات البحث.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal: Confirm Final Manager Approval & Publish */}
      {isApproveModalOpen && data && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/35 w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="bg-[#0a2540] text-white px-5 py-3.5 flex items-center justify-between border-b border-cyan-500/30">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-emerald-300" />
                <h3 className="text-sm font-black">
                  تأكيد الاعتماد النهائي ونشر التحديث للموظفين
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsApproveModalOpen(false)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {totalCriticalIssues > 0 ? (
                <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 rounded-xl p-3.5 text-xs text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="font-black">
                    يوجد {totalCriticalIssues} مشكلة حرجة تمنع الاعتماد الرسمي حالياً
                  </div>
                  <p>
                    يرجى معالجة المشاكل الحرجة في تبويب «فحص الأخطاء والمشاكل» أولاً قبل النشر للموظفين.
                  </p>
                </div>
              ) : (
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/35 rounded-xl p-3.5 text-xs text-emerald-900 dark:text-emerald-100 space-y-1">
                  <div className="font-black">
                    الفحص الفني سليم — جاهز للنشر ({gov?.stagingVersion})
                  </div>
                  <p>
                    سيتم اعتماد التحديث رسمياً وتفعيله لدى جميع الموظفين ومزامنته فوراً عبر الخادم مع إرسال إشعار رسمي بذلك.
                  </p>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  ملاحظة الاعتماد (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={approvalNote}
                  onChange={(e) => setApprovalNote(e.target.value)}
                  placeholder="مثال: تمت مراجعة الكاميرا المباشرة والصلاحيات واعتماد النشر..."
                  className="w-full rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsApproveModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null || totalCriticalIssues > 0}
                  onClick={handleApproveAndPublish}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer"
                >
                  {busyAction === "approve_publish"
                    ? "جاري النشر والمزامنة..."
                    : "موافقة ونشر رسمي الآن"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Reject / Hold Release */}
      {isRejectModalOpen && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-rose-500/35 w-full max-w-md shadow-2xl overflow-hidden">
            <div className="bg-rose-900 text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="text-sm font-black">إيقاف النشر وإبقاء التحديث في المسودة</h3>
              <button
                type="button"
                onClick={() => setIsRejectModalOpen(false)}
                className="text-rose-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                سيبقى التحديث محجوزاً في النسخة التجريبية ولن يصل أي شيء لحسابات الموظفين. اكتب سبب الإيقاف أو التعديل المطلوب:
              </p>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="اكتب ملاحظاتك للتعديل قبل الاعتماد..."
                className="w-full rounded-xl border border-[#cadce9] dark:border-[#1b4670] bg-slate-50 dark:bg-[#06182c] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsRejectModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
                >
                  تراجع
                </button>
                <button
                  type="button"
                  disabled={!rejectReason.trim() || busyAction !== null}
                  onClick={handleRejectRelease}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-black cursor-pointer"
                >
                  تأكيد حجز التحديث
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
