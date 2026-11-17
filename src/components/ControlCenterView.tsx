import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  FileCheck2,
  FileText,
  History,
  LayoutDashboard,
  ListChecks,
  Loader2,
  Lock,
  MapPin,
  Plus,
  Printer,
  Radar,
  RefreshCw,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import {
  ControlCenterAlertItem,
  ControlCenterDashboardResponse,
  ControlExecutiveReportResponse,
  ControlTask,
} from "../types";
import { ExecutiveTab } from "./ExecutiveSidebar";
import { PrintBrandHeader } from "./PrintBrandHeader";
import { useSyncRefresh } from "../utils/syncBus";

interface ControlCenterViewProps {
  onNavigate: (tab: ExecutiveTab) => void;
}

type ControlSubTab =
  | "live_board"
  | "tasks_tracker"
  | "alerts_center"
  | "ai_advisor"
  | "executive_reports"
  | "audit_logs";

const ADVISOR_QUICK_QUESTIONS = [
  "ما حالة الأمن والسلامة اليوم؟",
  "من الموظفون المتواجدون على رأس العمل؟",
  "ما المهام التي لم تنفذ؟",
  "ما البلاغات التي تحتاج إلى متابعة؟",
  "ما أبرز المشكلات خلال هذا الأسبوع؟",
  "جهز لي التقرير اليومي للإدارة.",
];

function getTaskStatusLabel(status: ControlTask["status"]): {
  label: string;
  classes: string;
} {
  switch (status) {
    case "new":
      return { label: "جديدة", classes: "bg-slate-100 dark:bg-[#0b2540] text-slate-800 dark:text-slate-200 border-[#cadce9] dark:border-[#184468]" };
    case "in_progress":
      return { label: "قيد التنفيذ", classes: "bg-cyan-50 dark:bg-cyan-500/15 text-cyan-800 dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30" };
    case "submitted":
      return { label: "مرفوعة للاعتماد", classes: "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-500/30" };
    case "approved":
      return { label: "مكتملة ومعتمدة", classes: "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30" };
    case "rejected_rework":
      return { label: "معادة للاستكمال", classes: "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30" };
  }
}

export const ControlCenterView: React.FC<ControlCenterViewProps> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-user-id": user?.id || "",
      "x-user-role": user?.role || "employee",
    }),
    [user?.id, user?.role]
  );

  const [activeSubTab, setActiveSubTab] = useState<ControlSubTab>(
    isManager ? "live_board" : "tasks_tracker"
  );
  const [data, setData] = useState<ControlCenterDashboardResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error" | "info"; text: string } | null>(null);

  const showToast = (type: "success" | "error" | "info", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const fetchDashboard = useCallback(async () => {
    if (!user?.id) return;
    try {
      setError(null);
      const res = await fetch("/api/control-center/dashboard", { headers: authHeaders });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر تحميل بيانات مركز القيادة والسيطرة.");
      setData(json);
    } catch (err: any) {
      setError(err?.message || "حدث خطأ أثناء الاتصال بمركز القيادة والسيطرة.");
    } finally {
      setLoading(false);
    }
  }, [user?.id, authHeaders]);

  useEffect(() => {
    setActiveSubTab(isManager ? "live_board" : "tasks_tracker");
  }, [isManager]);

  useSyncRefresh(
    ["control_center", "incidents", "risks", "employees", "attendance", "radar", "shifts", "permissions", "fingerprint_corrections"],
    () => {
      fetchDashboard();
    },
    Boolean(user?.id)
  );

  useEffect(() => {
    setLoading(true);
    fetchDashboard();
    const timer = setInterval(fetchDashboard, 20000);
    return () => clearInterval(timer);
  }, [fetchDashboard]);

  // ---------------- Tasks State ----------------
  const [taskFilter, setTaskFilter] = useState<
    "all" | "new" | "in_progress" | "submitted" | "approved" | "overdue"
  >("all");
  const [showNewTaskForm, setShowNewTaskForm] = useState<boolean>(false);
  const [taskTitle, setTaskTitle] = useState<string>("");
  const [taskDescription, setTaskDescription] = useState<string>("");
  const [taskLocation, setTaskLocation] = useState<string>("المقر الرئيسي - جدة");
  const [taskPriority, setTaskPriority] = useState<"عاجلة" | "عالية" | "متوسطة" | "منخفضة">("عالية");
  const [taskCategory, setTaskCategory] = useState<
    "حراسة وتفتيش" | "صيانة سلامة" | "متابعة بلاغ" | "إجراء وقائي" | "تغطية وردية" | "أخرى"
  >("حراسة وتفتيش");
  const [taskAssigneeId, setTaskAssigneeId] = useState<string>("");
  const [taskDueDate, setTaskDueDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [taskDueTime, setTaskDueTime] = useState<string>("17:00");
  const [submittingTask, setSubmittingTask] = useState<boolean>(false);

  // Employee inline task progress edits
  const [empProgressMap, setEmpProgressMap] = useState<Record<string, number>>({});
  const [empNotesMap, setEmpNotesMap] = useState<Record<string, string>>({});
  const [taskActionLoadingId, setTaskActionLoadingId] = useState<string | null>(null);

  // Supervisor task review note
  const [reviewingTaskId, setReviewingTaskId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState<string>("");

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager) return;
    if (!taskTitle.trim() || !taskAssigneeId) {
      showToast("error", "يرجى إدخال عنوان المهمة واختيار الموظف المسؤول.");
      return;
    }
    setSubmittingTask(true);
    try {
      const res = await fetch("/api/control-center/tasks", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          title: taskTitle.trim(),
          description: taskDescription.trim(),
          location: taskLocation.trim(),
          priority: taskPriority,
          category: taskCategory,
          assignedToUserId: taskAssigneeId,
          dueDate: taskDueDate,
          dueTime: taskDueTime,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل إصدار المهمة.");
      showToast("success", json.message);
      setTaskTitle("");
      setTaskDescription("");
      setShowNewTaskForm(false);
      await fetchDashboard();
    } catch (err: any) {
      showToast("error", err?.message || "تعذر إنشاء المهمة.");
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleEmployeeTaskUpdate = async (
    task: ControlTask,
    targetStatus: "in_progress" | "submitted"
  ) => {
    setTaskActionLoadingId(task.id);
    try {
      const progress =
        targetStatus === "submitted"
          ? 100
          : empProgressMap[task.id] ?? task.progressPercent ?? 50;
      const notes = empNotesMap[task.id] ?? task.employeeNotes ?? "";
      const res = await fetch(`/api/control-center/tasks/${task.id}/employee-update`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({
          status: targetStatus,
          progressPercent: progress,
          employeeNotes: notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل تحديث المهمة.");
      showToast("success", json.message);
      await fetchDashboard();
    } catch (err: any) {
      showToast("error", err?.message || "تعذر تحديث المهمة.");
    } finally {
      setTaskActionLoadingId(null);
    }
  };

  const handleSupervisorTaskDecision = async (
    taskId: string,
    decision: "approve" | "request_rework"
  ) => {
    if (!isManager) return;
    setTaskActionLoadingId(taskId);
    try {
      const res = await fetch(`/api/control-center/tasks/${taskId}/supervisor-decision`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          decision,
          supervisorReviewNote: reviewNote,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "فشل تنفيذ القرار.");
      showToast("success", json.message);
      setReviewingTaskId(null);
      setReviewNote("");
      await fetchDashboard();
    } catch (err: any) {
      showToast("error", err?.message || "تعذر اعتماد المهمة.");
    } finally {
      setTaskActionLoadingId(null);
    }
  };

  // ---------------- Alerts State ----------------
  const [alertCategoryFilter, setAlertCategoryFilter] = useState<
    "all" | ControlCenterAlertItem["category"]
  >("all");

  // ---------------- AI Advisor State (Manager Only) ----------------
  const [advisorInput, setAdvisorInput] = useState<string>("");
  const [advisorLoading, setAdvisorLoading] = useState<boolean>(false);
  const [advisorMessages, setAdvisorMessages] = useState<
    { id: string; role: "user" | "assistant"; text: string; timestamp: string }[]
  >([]);

  const askAdvisor = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || !isManager || advisorLoading) return;
    const nowIso = new Date().toISOString();
    setAdvisorMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: "user", text: clean, timestamp: nowIso },
    ]);
    setAdvisorInput("");
    setAdvisorLoading(true);
    try {
      const res = await fetch("/api/control-center/advisor", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ question: clean }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "تعذر الحصول على رد المستشار.");
      setAdvisorMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: json.reply,
          timestamp: json.generatedAt || new Date().toISOString(),
        },
      ]);
      fetchDashboard();
    } catch (err: any) {
      setAdvisorMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: `تنبيه: ${err?.message || "تعذر استشارة المستشار الذكي حالياً."}`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setAdvisorLoading(false);
    }
  };

  // ---------------- Executive Reports State (Manager Only) ----------------
  const [reportPeriod, setReportPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [execReport, setExecReport] = useState<ControlExecutiveReportResponse | null>(null);
  const [reportLoading, setReportLoading] = useState<boolean>(false);

  const loadExecutiveReport = useCallback(
    async (period: "daily" | "weekly" | "monthly") => {
      if (!isManager || !user?.id) return;
      setReportLoading(true);
      try {
        const res = await fetch(`/api/control-center/executive-report?period=${period}`, {
          headers: authHeaders,
        });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "فشل جلب التقرير التنفيذي.");
        setExecReport(json);
      } catch (err: any) {
        showToast("error", err?.message || "تعذر تحميل التقرير التنفيذي.");
      } finally {
        setReportLoading(false);
      }
    },
    [isManager, user?.id, authHeaders]
  );

  useEffect(() => {
    if (isManager && activeSubTab === "executive_reports") {
      loadExecutiveReport(reportPeriod);
    }
  }, [isManager, activeSubTab, reportPeriod, loadExecutiveReport]);

  const handlePrintExecutiveReport = async () => {
    try {
      await fetch("/api/control-center/executive-report/log-export", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ period: reportPeriod }),
      });
      fetchDashboard();
    } catch {
      //
    }
    window.print();
  };

  // ---------------- Filtered Lists ----------------
  const allTasks = data?.tasks || [];
  const filteredTasks = useMemo(() => {
    return allTasks.filter((t) => {
      if (taskFilter === "overdue") return Boolean(t.isOverdue);
      if (taskFilter === "all") return true;
      return t.status === taskFilter;
    });
  }, [allTasks, taskFilter]);

  const allAlerts = data?.alerts || [];
  const filteredAlerts = useMemo(() => {
    if (alertCategoryFilter === "all") return allAlerts;
    return allAlerts.filter((a) => a.category === alertCategoryFilter);
  }, [allAlerts, alertCategoryFilter]);

  const subTabs: {
    id: ControlSubTab;
    label: string;
    icon: React.ElementType;
    managerOnly?: boolean;
    count?: number;
  }[] = [
    {
      id: "live_board",
      label: "لوحة المتابعة المباشرة",
      icon: LayoutDashboard,
      managerOnly: true,
    },
    {
      id: "tasks_tracker",
      label: isManager ? "متابعة المهام" : "مهامي الميدانية",
      icon: ListChecks,
      count: allTasks.filter((t) => t.status !== "approved").length,
    },
    {
      id: "alerts_center",
      label: "مركز التنبيهات",
      icon: ShieldAlert,
      count: allAlerts.length,
    },
    {
      id: "ai_advisor",
      label: "المستشار الذكي للمشرف",
      icon: Bot,
      managerOnly: true,
    },
    {
      id: "executive_reports",
      label: "التقارير التنفيذية",
      icon: FileText,
      managerOnly: true,
    },
    {
      id: "audit_logs",
      label: "الصلاحيات وسجل الإجراءات",
      icon: History,
    },
  ];

  const handleAlertActionClick = (alert: ControlCenterAlertItem) => {
    if (alert.targetTab === "tasks") {
      setActiveSubTab("tasks_tracker");
      setTaskFilter("overdue");
      return;
    }
    onNavigate(alert.targetTab);
  };

  return (
    <div
      className="bg-[#eef5fa] dark:bg-[#051424] min-h-full p-4 md:p-6 space-y-5 max-w-[1440px] mx-auto text-slate-900 dark:text-slate-100 transition-colors print:bg-white print:text-slate-900"
      dir="rtl"
    >
      {/* Feedback Toast */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-5 py-3 rounded-xl shadow-xl border text-sm font-semibold ${
            toast.type === "success"
              ? "bg-gradient-to-l from-[#0a2540] to-[#08223d] border-cyan-400 text-white"
              : toast.type === "error"
              ? "bg-rose-700 border-rose-400 text-white"
              : "bg-[#0a2540] border-cyan-500/40 text-white"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300 shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-amber-200 shrink-0" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-white/75 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Executive Command Header */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 rounded-2xl p-5 md:p-6 text-white shadow-sm print:bg-white print:text-slate-900 print:border-slate-300">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300 shrink-0">
                <Shield className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg md:text-2xl font-black tracking-tight text-white print:text-slate-900">
                  {isManager ? "مركز القيادة والسيطرة الذكي" : "مهامي وبوابة القيادة والسيطرة"}
                </h1>
                <p className="text-xs md:text-sm text-cyan-200/90 print:text-slate-600">
                  {isManager
                    ? "AI Security Control Center · لوحة الإدارة الرئيسية الموحدة للرصد الفوري والمهام والتنبيهات والتقارير التنفيذية"
                    : "استعراض المهام المكلف بها ومتابعة تنفيذها ورفعها لاعتماد المشرف العام"}
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setActiveSubTab("tasks_tracker");
                  setShowNewTaskForm(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-xs transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>تكليف مهمة جديدة</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setLoading(true);
                fetchDashboard();
              }}
              className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>تحديث فوري</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center gap-2 print:hidden">
          {subTabs
            .filter((t) => !t.managerOnly || isManager)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? "bg-[#0891b2] text-white font-black shadow-xs"
                      : "bg-white/10 text-cyan-100 hover:bg-white/20 hover:text-white border border-white/15"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {typeof tab.count === "number" && tab.count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums font-bold ${
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-rose-600 text-white"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
        </div>
      </div>

      {/* Loading / Error Handling */}
      {error && (
        <div className="bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-4 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between">
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchDashboard}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300 shadow-xs">
          <Loader2 className="w-7 h-7 animate-spin text-[#0891b2] dark:text-cyan-400" />
          <span className="text-sm font-bold">جاري تحميل البيانات الحية لمركز القيادة والسيطرة...</span>
        </div>
      ) : null}

      {/* ===================================================================== */}
      {/* VIEW 1: LIVE OPERATIONS BOARD (لوحة المتابعة المباشرة - للمشرف)        */}
      {/* ===================================================================== */}
      {data && isManager && activeSubTab === "live_board" && (
        <div className="space-y-5">
          {/* 4-Column Live KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {/* KPI 1: Site Handover & Presence */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-200">استلام المواقع والحضور</span>
                <Radar className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-2xl font-black font-mono tabular-nums text-[#0891b2] dark:text-cyan-300">
                    {data.liveBoard.attendance.presentCount}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 mr-1.5 font-semibold">مسجل اليوم</span>
                </div>
                <div>
                  <span className="text-xl font-black font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    {data.liveBoard.attendance.checkedOutCount}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 mr-1 font-semibold">انصراف</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between tabular-nums">
                <span>غير مسجل دخول: {data.liveBoard.attendance.notCheckedInCount}</span>
                <button
                  type="button"
                  onClick={() => onNavigate("site_handover")}
                  className="text-[#0891b2] dark:text-cyan-300 font-bold hover:underline cursor-pointer"
                >
                  سجل التصوير المباشر
                </button>
              </div>
            </div>

            {/* KPI 2: Attendance & Shifts Coverage */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-200">الحضور والورديات والتغطية</span>
                <Clock className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {data.liveBoard.attendance.presentCount}/
                    {data.liveBoard.attendance.totalActiveEmployees}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 mr-1.5 font-semibold">حضور اليوم</span>
                </div>
                <div className="text-left">
                  <span className="text-lg font-black font-mono tabular-nums text-amber-600 dark:text-amber-400">
                    {data.liveBoard.shifts.coveragePercent}%
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">نسبة التغطية</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between tabular-nums">
                <span>
                  تأخر: {data.liveBoard.attendance.lateCount} · انصراف:{" "}
                  {data.liveBoard.attendance.checkedOutCount}
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate("shifts")}
                  className="text-[#0891b2] dark:text-cyan-300 font-bold hover:underline cursor-pointer"
                >
                  الورديات ({data.liveBoard.shifts.shiftsCount})
                </button>
              </div>
            </div>

            {/* KPI 3: Tasks Pipeline */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-200">حالة المهام والتكليفات</span>
                <ListChecks className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                    {data.liveBoard.tasks.approvedCount}/{data.liveBoard.tasks.total}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 mr-1.5 font-semibold">مكتملة</span>
                </div>
                <div className="text-left">
                  <span className="text-lg font-black font-mono tabular-nums text-[#0891b2] dark:text-cyan-300">
                    {data.liveBoard.tasks.completionPercent}%
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">نسبة الإنجاز</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between tabular-nums">
                <span>
                  جديدة: {data.liveBoard.tasks.newCount} · قيد التنفيذ:{" "}
                  {data.liveBoard.tasks.inProgressCount}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("tasks_tracker")}
                  className="text-[#0891b2] dark:text-cyan-300 font-bold hover:underline cursor-pointer"
                >
                  متأخرة ({data.liveBoard.tasks.overdueCount})
                </button>
              </div>
            </div>

            {/* KPI 4: Incidents & Security Alerts */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-2.5 shadow-xs">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span className="font-bold text-slate-700 dark:text-slate-200">البلاغات والتنبيهات الأمنية</span>
                <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <div>
                  <span className="text-2xl font-black font-mono tabular-nums text-rose-700 dark:text-rose-400">
                    {data.liveBoard.incidents.openCount + data.liveBoard.incidents.inProgressCount}
                  </span>
                  <span className="text-xs text-slate-600 dark:text-slate-300 mr-1.5 font-semibold">بلاغ مفتوح</span>
                </div>
                <div className="text-left">
                  <span className="text-lg font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                    {data.liveBoard.incidents.closedCount}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">بلاغات مغلقة</span>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between tabular-nums">
                <span>
                  تنبيهات نشطة: {allAlerts.length}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("alerts_center")}
                  className="text-rose-700 dark:text-rose-400 font-bold hover:underline cursor-pointer"
                >
                  عرض التنبيهات
                </button>
              </div>
            </div>
          </div>

          {/* Direct Camera Site & Shift Handover Quick Center (Replaces Satellite Map) */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#0891b2] dark:text-cyan-300" />
                <span>توثيق المواقع والورديات بالتصوير المباشر</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                يعتمد استلام وتسليم المواقع والورديات بالكامل على التصوير المباشر بكاميرا الجوال مع تسجيل الاسم والوقت وحساب ساعات العمل تلقائياً دون تتبع جغرافي.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onNavigate("site_handover")}
                className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-[#0e3257] dark:bg-[#0891b2] dark:hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
              >
                استلام وتسليم الموقع والتقرير اليومي
              </button>
              <button
                type="button"
                onClick={() => onNavigate("radar")}
                className="px-4 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 text-xs font-bold cursor-pointer"
              >
                تسليم الورديات بالكاميرا
              </button>
            </div>
          </div>

          {/* Live Roster + Active Shifts / Incidents */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Live Roster Table */}
            <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-[#163d61] flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm md:text-base font-black text-slate-900 dark:text-white">
                    الموقف الميداني المباشر للموظفين (الحضور والانصراف)
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    يُعرض هنا فقط الموظفون المسجلون فعلياً في المنظومة وحالتهم لليوم ({data.todayDate})
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                  {data.liveBoard.allEmployeesLive.length} موظف
                </span>
              </div>

              {data.liveBoard.allEmployeesLive.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">لا يوجد موظفون مسجلون حالياً</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    عند إضافة الموظفين من قسم «إدارة الموظفين»، ستظهر حالات حضورهم هنا مباشرة.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigate("employees")}
                    className="mt-2 px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    الانتقال لإدارة الموظفين
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white font-bold">
                      <tr>
                        <th className="py-2.5 px-4">الموظف</th>
                        <th className="py-2.5 px-3">حالة الوردية</th>
                        <th className="py-2.5 px-3">حالة البصمة اليوم</th>
                        <th className="py-2.5 px-3">دخول / خروج</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                      {data.liveBoard.allEmployeesLive.map((emp) => (
                        <tr key={emp.userId} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]">
                          <td className="py-2.5 px-4">
                            <div className="font-bold text-slate-900 dark:text-white">{emp.userName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                              {emp.employeeId} · {emp.title || "فرد أمن"}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-[#0891b2] dark:text-cyan-300">
                              {emp.shiftName || "الوردية المعتمدة"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                            {emp.attendanceStatus === "present"
                              ? "حاضر بالموعد"
                              : emp.attendanceStatus === "late"
                              ? "متأخر"
                              : emp.attendanceStatus === "left"
                              ? "منصرف نظامياً"
                              : emp.attendanceStatus === "absent"
                              ? "غائب"
                              : "لم يسجل دخول"}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                            {emp.checkInTime || "--:--"} / {emp.checkOutTime || "--:--"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Right Stack: Incidents + Safety Notes + Shifts Overview */}
            <div className="lg:col-span-5 space-y-4">
              {/* Incidents Status Card */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    البلاغات المفتوحة والمغلقة
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate("incidents")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    إدارة البلاغات
                  </button>
                </div>

                {data.liveBoard.incidents.recent.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                    لا توجد بلاغات مسجلة حتى الآن.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#163d61]">
                    {data.liveBoard.incidents.recent.slice(0, 5).map((inc) => (
                      <div key={inc.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 dark:text-white truncate">
                            {inc.code} · {inc.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {inc.location} · {inc.date} {inc.time}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] font-bold shrink-0 ${
                            inc.status === "مغلق"
                              ? "text-emerald-700 dark:text-emerald-400"
                              : inc.severity === "حرجة"
                              ? "text-rose-700 dark:text-rose-400"
                              : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {inc.status} ({inc.severity})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Shifts & Coverage Card */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    حالة الورديات والتغطية
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate("shifts")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    تعديل الورديات
                  </button>
                </div>
                {data.liveBoard.shifts.shiftSummaries.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    لم يتم إنشاء ورديات بعد. التغطية الحالية: {data.liveBoard.shifts.coveragePercent}%
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#163d61] text-xs">
                    {data.liveBoard.shifts.shiftSummaries.map((sh) => (
                      <div key={sh.id} className="py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">{sh.name}</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                            {sh.startTime} - {sh.endTime} · {sh.locationName}
                          </div>
                        </div>
                        <span className="font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                          {sh.assignedCount} أفراد
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Safety Notes & Alerts Summary */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white">
                    ملاحظات السلامة والجاهزية ({data.liveBoard.securityAlerts.safetyNotesCount})
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigate("risks")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    المخاطر والوقاية
                  </button>
                </div>
                {data.liveBoard.securityAlerts.safetyNotes.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    لا توجد ملاحظات سلامة أو أعطال معدات مسجلة حالياً.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-[#163d61] text-xs">
                    {data.liveBoard.securityAlerts.safetyNotes.slice(0, 5).map((note) => (
                      <div key={note.id} className="py-2 space-y-0.5">
                        <div className="font-bold text-slate-800 dark:text-slate-200">{note.note}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {note.source} · {note.location} · {note.date}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 2: TASK TRACKING & APPROVALS (متابعة المهام - للمشرف والموظف)    */}
      {/* ===================================================================== */}
      {data && activeSubTab === "tasks_tracker" && (
        <div className="space-y-4">
          {/* Task Stats Strip */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">إجمالي المهام</span>
                <span className="text-lg font-black text-slate-900 dark:text-white font-mono">
                  {data.liveBoard.tasks.total}
                </span>
              </div>
              <div className="h-7 w-px bg-[#cadce9] dark:bg-[#163d61]" />
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">جديدة</span>
                <span className="text-lg font-black text-slate-700 dark:text-slate-200 font-mono">
                  {data.liveBoard.tasks.newCount}
                </span>
              </div>
              <div className="h-7 w-px bg-[#cadce9] dark:bg-[#163d61]" />
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">قيد التنفيذ</span>
                <span className="text-lg font-black text-sky-700 dark:text-sky-400 font-mono">
                  {data.liveBoard.tasks.inProgressCount}
                </span>
              </div>
              <div className="h-7 w-px bg-[#cadce9] dark:bg-[#163d61]" />
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">بانتظار الاعتماد</span>
                <span className="text-lg font-black text-amber-700 dark:text-amber-400 font-mono">
                  {data.liveBoard.tasks.submittedCount}
                </span>
              </div>
              <div className="h-7 w-px bg-[#cadce9] dark:bg-[#163d61]" />
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">معتمدة</span>
                <span className="text-lg font-black text-[#0891b2] dark:text-cyan-300 font-mono">
                  {data.liveBoard.tasks.approvedCount}
                </span>
              </div>
              <div className="h-7 w-px bg-[#cadce9] dark:bg-[#163d61]" />
              <div>
                <span className="text-slate-500 dark:text-slate-400 block">متأخرة</span>
                <span className="text-lg font-black text-rose-700 dark:text-rose-400 font-mono">
                  {data.liveBoard.tasks.overdueCount}
                </span>
              </div>
            </div>

            {isManager && (
              <button
                type="button"
                onClick={() => setShowNewTaskForm((prev) => !prev)}
                className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start md:self-auto transition-colors shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>{showNewTaskForm ? "إغلاق النموذج" : "تكليف مهمة جديدة لموظف"}</span>
              </button>
            )}
          </div>

          {/* Manager Create Task Form */}
          {isManager && showNewTaskForm && (
            <form
              onSubmit={handleCreateTask}
              className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
                <h3 className="text-sm font-black text-slate-900 dark:text-white">
                  إصدار مهمة ميدانية جديدة وتحديد الموظف المسؤول
                </h3>
                <button
                  type="button"
                  onClick={() => setShowNewTaskForm(false)}
                  className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  إلغاء
                </button>
              </div>

              {data.employeesList.length === 0 ? (
                <div className="p-4 bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-xl text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span>لا يوجد موظفون نشطون حالياً في النظام. أضف موظفاً أولاً لتتمكن من تكليفه بمهام.</span>
                  <button
                    type="button"
                    onClick={() => onNavigate("employees")}
                    className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer shrink-0 transition-colors"
                  >
                    إدارة الموظفين
                  </button>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">عنوان المهمة *</label>
                      <input
                        type="text"
                        required
                        value={taskTitle}
                        onChange={(e) => setTaskTitle(e.target.value)}
                        placeholder="مثال: تفتيش مخارج الطوارئ بالدور الثاني"
                        className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">الموظف المسؤول *</label>
                      <select
                        required
                        value={taskAssigneeId}
                        onChange={(e) => setTaskAssigneeId(e.target.value)}
                        className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      >
                        <option value="">-- اختر الموظف المكلف --</option>
                        {data.employeesList.map((emp) => (
                          <option key={emp.id} value={emp.id}>
                            {emp.name} ({emp.employeeId} - {emp.title})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">الموقع</label>
                      <input
                        type="text"
                        value={taskLocation}
                        onChange={(e) => setTaskLocation(e.target.value)}
                        className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">تصنيف المهمة</label>
                      <select
                        value={taskCategory}
                        onChange={(e) => setTaskCategory(e.target.value as any)}
                        className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      >
                        <option value="حراسة وتفتيش">حراسة وتفتيش</option>
                        <option value="صيانة سلامة">صيانة سلامة</option>
                        <option value="متابعة بلاغ">متابعة بلاغ</option>
                        <option value="إجراء وقائي">إجراء وقائي</option>
                        <option value="تغطية وردية">تغطية وردية</option>
                        <option value="أخرى">أخرى</option>
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="font-bold text-slate-700 dark:text-slate-300 block">الأولوية</label>
                      <select
                        value={taskPriority}
                        onChange={(e) => setTaskPriority(e.target.value as any)}
                        className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      >
                        <option value="عاجلة">عاجلة</option>
                        <option value="عالية">عالية</option>
                        <option value="متوسطة">متوسطة</option>
                        <option value="منخفضة">منخفضة</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <label className="font-bold text-slate-700 dark:text-slate-300 block">تاريخ التسليم</label>
                        <input
                          type="date"
                          value={taskDueDate}
                          onChange={(e) => setTaskDueDate(e.target.value)}
                          className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="font-bold text-slate-700 dark:text-slate-300 block">الوقت</label>
                        <input
                          type="time"
                          value={taskDueTime}
                          onChange={(e) => setTaskDueTime(e.target.value)}
                          className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2 text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1 text-xs">
                    <label className="font-bold text-slate-700 dark:text-slate-300 block">تفاصيل وتعليمات التنفيذ</label>
                    <textarea
                      rows={2}
                      value={taskDescription}
                      onChange={(e) => setTaskDescription(e.target.value)}
                      placeholder="اشرح المطلوب تنفيذه بدقة للموظف المكلف..."
                      className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-2.5 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>

                  <div className="flex justify-end gap-2">
                    <button
                      type="submit"
                      disabled={submittingTask}
                      className="px-5 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors shadow-xs"
                    >
                      {submittingTask ? "جاري الإرسال..." : "إصدار المهمة وإشعار الموظف"}
                    </button>
                  </div>
                </>
              )}
            </form>
          )}

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-2 shadow-xs">
            {[
              { id: "all" as const, label: `الكل (${allTasks.length})` },
              { id: "new" as const, label: `جديدة (${allTasks.filter((t) => t.status === "new").length})` },
              {
                id: "in_progress" as const,
                label: `قيد التنفيذ (${allTasks.filter((t) => t.status === "in_progress").length})`,
              },
              {
                id: "submitted" as const,
                label: `بانتظار الاعتماد (${allTasks.filter((t) => t.status === "submitted").length})`,
              },
              {
                id: "approved" as const,
                label: `معتمدة (${allTasks.filter((t) => t.status === "approved").length})`,
              },
              {
                id: "overdue" as const,
                label: `المتأخرة (${allTasks.filter((t) => t.isOverdue).length})`,
              },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTaskFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  taskFilter === f.id
                    ? "bg-[#0891b2] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0b2540]"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Tasks List */}
          {filteredTasks.length === 0 ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center space-y-2 shadow-xs">
              <ClipboardCheck className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">لا توجد مهام في هذه القائمة</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isManager
                  ? "يمكنك إصدار مهمة ميدانية جديدة وتكليف أحد أفراد الأمن لمتابعة تنفيذها واعتمادها."
                  : "لا توجد مهام مكلف بها حالياً ضمن هذا التصنيف."}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTasks.map((task) => {
                const st = getTaskStatusLabel(task.status);
                const draftProgress = empProgressMap[task.id] ?? task.progressPercent;
                const draftNotes = empNotesMap[task.id] ?? task.employeeNotes ?? "";
                const canEmployeeAct =
                  (!isManager && task.assignedToUserId === user?.id && task.status !== "approved") ||
                  (isManager && task.status !== "approved");

                return (
                  <div
                    key={task.id}
                    className={`bg-white dark:bg-[#081d33] border rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs ${
                      task.isOverdue ? "border-rose-300 dark:border-rose-500/40" : "border-[#cadce9] dark:border-cyan-500/25"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">{task.code}</span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="font-semibold text-slate-600 dark:text-slate-300">{task.category}</span>
                          <span className="text-slate-300 dark:text-slate-600">·</span>
                          <span
                            className={`font-bold ${
                              task.priority === "عاجلة"
                                ? "text-rose-700 dark:text-rose-400"
                                : task.priority === "عالية"
                                ? "text-amber-700 dark:text-amber-400"
                                : "text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            الأولوية: {task.priority}
                          </span>
                          {task.isOverdue && (
                            <>
                              <span className="text-slate-300 dark:text-slate-600">·</span>
                              <span className="text-rose-700 dark:text-rose-400 font-black">متأخرة عن الموعد</span>
                            </>
                          )}
                        </div>
                        <h4 className="text-base font-black text-slate-900 dark:text-white">{task.title}</h4>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{task.description}</p>
                      </div>

                      <div className={`px-3 py-1 rounded-xl border text-xs font-bold shrink-0 self-start ${st.classes}`}>
                        {st.label}
                      </div>
                    </div>

                    {/* Metadata & Progress Bar */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-100 dark:border-[#163d61]">
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">الموظف المسؤول:</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {task.assignedToName} ({task.assignedToEmployeeId})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 dark:text-slate-400 block">الموقع وموعد الاستحقاق:</span>
                        <span className="font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                          {task.location} · {task.dueDate} ({task.dueTime})
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-slate-500 dark:text-slate-400">نسبة الإنجاز:</span>
                          <span className="font-mono tabular-nums font-black text-[#0891b2] dark:text-cyan-300">
                            {task.progressPercent}%
                          </span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 dark:bg-[#06182c] rounded-full overflow-hidden">
                          <div
                            className={`h-full transition-all ${
                              task.status === "approved"
                                ? "bg-emerald-500"
                                : task.isOverdue
                                ? "bg-rose-600"
                                : "bg-[#0891b2]"
                            }`}
                            style={{ width: `${task.progressPercent}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {(task.employeeNotes || task.supervisorReviewNote) && (
                      <div className="text-xs text-slate-600 dark:text-slate-300 bg-[#f7fbfe] dark:bg-[#0b2540] rounded-xl p-3 space-y-1 border border-[#cadce9] dark:border-[#163d61]">
                        {task.employeeNotes && (
                          <div>
                            <span className="font-bold text-slate-800 dark:text-white">ملاحظة الموظف: </span>
                            {task.employeeNotes}
                          </div>
                        )}
                        {task.supervisorReviewNote && (
                          <div>
                            <span className="font-bold text-[#0891b2] dark:text-cyan-300">ملاحظة المشرف: </span>
                            {task.supervisorReviewNote}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Employee Update Controls (Only assignee updates progress / submits) */}
                    {!isManager && canEmployeeAct && (
                      <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] flex flex-col sm:flex-row items-stretch sm:items-end gap-3 text-xs">
                        <div className="w-full sm:w-44 space-y-1">
                          <label className="font-bold text-slate-700 dark:text-slate-300 flex justify-between">
                            <span>تحديث التقدم:</span>
                            <span className="font-mono tabular-nums">{draftProgress}%</span>
                          </label>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            step="10"
                            value={draftProgress}
                            onChange={(e) =>
                              setEmpProgressMap((prev) => ({
                                ...prev,
                                [task.id]: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#0891b2]"
                          />
                        </div>
                        <div className="flex-1 space-y-1">
                          <label className="font-bold text-slate-700 dark:text-slate-300 block">ملاحظات التنفيذ:</label>
                          <input
                            type="text"
                            value={draftNotes}
                            onChange={(e) =>
                              setEmpNotesMap((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            placeholder="اكتب ما تم إنجازه ميدانياً..."
                            className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                          />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={taskActionLoadingId === task.id}
                            onClick={() => handleEmployeeTaskUpdate(task, "in_progress")}
                            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 font-bold cursor-pointer transition-colors"
                          >
                            حفظ التقدم
                          </button>
                          <button
                            type="button"
                            disabled={taskActionLoadingId === task.id}
                            onClick={() => handleEmployeeTaskUpdate(task, "submitted")}
                            className="px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer transition-colors"
                          >
                            رفع للاعتماد
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Supervisor Approval Controls (Manager Only) */}
                    {isManager && task.status !== "approved" && (
                      <div className="pt-2 border-t border-slate-100 dark:border-[#163d61]">
                        {reviewingTaskId !== task.id ? (
                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewingTaskId(task.id);
                                setReviewNote("");
                              }}
                              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <FileCheck2 className="w-4 h-4" />
                              <span>مراجعة واعتماد المهمة</span>
                            </button>
                          </div>
                        ) : (
                          <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3 space-y-2 text-xs">
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-slate-900 dark:text-white">
                                قرار المشرف بخصوص المهمة ({task.code})
                              </span>
                              <button
                                type="button"
                                onClick={() => setReviewingTaskId(null)}
                                className="text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                              >
                                إلغاء
                              </button>
                            </div>
                            <input
                              type="text"
                              value={reviewNote}
                              onChange={(e) => setReviewNote(e.target.value)}
                              placeholder="ملاحظة أو توجيه للموظف (اختياري)..."
                              className="w-full bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2]"
                            />
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                disabled={taskActionLoadingId === task.id}
                                onClick={() =>
                                  handleSupervisorTaskDecision(task.id, "request_rework")
                                }
                                className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:bg-slate-100 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-200 font-bold cursor-pointer transition-colors"
                              >
                                إعادة للاستكمال
                              </button>
                              <button
                                type="button"
                                disabled={taskActionLoadingId === task.id}
                                onClick={() => handleSupervisorTaskDecision(task.id, "approve")}
                                className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                              >
                                <Check className="w-4 h-4" />
                                <span>اعتماد إنجاز المهمة رسمياً</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 3: UNIFIED ALERTS CENTER (مركز التنبيهات)                         */}
      {/* ===================================================================== */}
      {data && activeSubTab === "alerts_center" && (
        <div className="space-y-4">
          {/* Category Filter Tabs */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-3 flex flex-wrap items-center gap-1.5 shadow-xs">
            {[
              { id: "all" as const, label: `جميع التنبيهات (${allAlerts.length})` },
              ...(isManager
                ? [
                    {
                      id: "radar_exit" as const,
                      label: `خروج بدون بصمة (${allAlerts.filter((a) => a.category === "radar_exit").length})`,
                    },
                    {
                      id: "attendance" as const,
                      label: `التأخير والغياب (${allAlerts.filter((a) => a.category === "attendance").length})`,
                    },
                    {
                      id: "incident" as const,
                      label: `بلاغات أولوية عالية (${allAlerts.filter((a) => a.category === "incident").length})`,
                    },
                    {
                      id: "overdue_task" as const,
                      label: `مهام متأخرة (${allAlerts.filter((a) => a.category === "overdue_task").length})`,
                    },
                    {
                      id: "risk_safety" as const,
                      label: `مخاطر وسلامة (${allAlerts.filter((a) => a.category === "risk_safety").length})`,
                    },
                  ]
                : []),
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setAlertCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  alertCategoryFilter === cat.id
                    ? "bg-[#0891b2] text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300 hover:bg-[#eef5fa] dark:hover:bg-[#0b2540]"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 text-center space-y-2 shadow-xs">
              <ShieldCheck className="w-9 h-9 text-emerald-600 dark:text-emerald-400 mx-auto" />
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                لا توجد تنبيهات مفتوحة ضمن هذا التصنيف حالياً
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                النظام يراقب الرادار والحضور والبلاغات والمهام المتأخرة والمخاطر تلقائياً على مدار الساعة.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`bg-white dark:bg-[#081d33] border rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
                    alert.severity === "حرج"
                      ? "border-rose-300 dark:border-rose-500/40"
                      : "border-[#cadce9] dark:border-cyan-500/25"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
                        alert.severity === "حرج"
                          ? "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                          : alert.severity === "مرتفع"
                          ? "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#163d61]"
                      }`}
                    >
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-700 dark:text-slate-200">
                          {alert.categoryLabel}
                        </span>
                        <span>·</span>
                        <span
                          className={`font-black ${
                            alert.severity === "حرج"
                              ? "text-rose-700 dark:text-rose-300"
                              : "text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          الخطورة: {alert.severity}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">
                          {alert.date} {alert.time || ""}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">{alert.title}</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{alert.detail}</p>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                        <MapPin className="w-3 h-3 shrink-0 text-[#0891b2] dark:text-cyan-400" />
                        <span>{alert.location}</span>
                        <span>·</span>
                        <span>الحالة: {alert.statusLabel}</span>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAlertActionClick(alert)}
                    className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shrink-0 cursor-pointer self-start sm:self-center shadow-xs transition-colors"
                  >
                    الانتقال للمراجعة
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 4: AI SUPERVISOR ADVISOR (المستشار الذكي للمشرف - للمشرف فقط)      */}
      {/* ===================================================================== */}
      {data && isManager && activeSubTab === "ai_advisor" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Quick Prompts Sidebar */}
          <div className="lg:col-span-4 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 space-y-3 shadow-xs">
            <div className="space-y-1">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                <span>استفسارات القيادة الفورية</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                متصل مباشرة بالبيانات الحية للحضور والرادار والمهام والبلاغات دون أرقام وهمية.
              </p>
            </div>

            <div className="space-y-2">
              {ADVISOR_QUICK_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={advisorLoading}
                  onClick={() => askAdvisor(q)}
                  className="w-full text-right p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400 text-xs font-bold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Chat Workspace */}
          <div className="lg:col-span-8 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl flex flex-col min-h-[480px] shadow-xs">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#163d61] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white">المستشار الذكي للمشرف</h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  تحليل فوري لوضع المنشأة وتجهيز الإحاطات والتقارير الإدارية بناءً على قاعدة البيانات الحية
                </p>
              </div>
              {advisorMessages.some((m) => m.role === "assistant") && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer print:hidden transition-colors"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة الإحاطة</span>
                </button>
              )}
            </div>

            <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[520px]">
              {advisorMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-12 space-y-2 text-slate-500 dark:text-slate-400">
                  <Bot className="w-10 h-10 text-[#0891b2]/50 dark:text-cyan-400/50" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                    مرحباً يا سعادة المشرف، اطرح سؤالك القيادي أو اختر من الاستفسارات السريعة
                  </p>
                  <p className="text-xs max-w-md">
                    يعتمد المستشار على القراءة الحية من سجلات الرادار والحضور والمهام والبلاغات والمخاطر المسجلة في النظام.
                  </p>
                </div>
              ) : (
                advisorMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-start" : "items-stretch"
                    }`}
                  >
                    <div
                      className={`rounded-2xl p-4 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === "user"
                          ? "bg-[#0a2540] dark:bg-[#0891b2] text-white font-bold max-w-[85%]"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-800 dark:text-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5 text-[10px] opacity-80">
                        <span>{msg.role === "user" ? user?.name : "المستشار الذكي"}</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono tabular-nums">
                            {new Date(msg.timestamp).toLocaleTimeString("ar-SA", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                          {msg.role === "assistant" && (
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard?.writeText(msg.text);
                                showToast("info", "تم نسخ نص الإحاطة.");
                              }}
                              className="text-[#0891b2] dark:text-cyan-300 hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Copy className="w-3 h-3" />
                              <span>نسخ</span>
                            </button>
                          )}
                        </div>
                      </div>
                      {msg.text}
                    </div>
                  </div>
                ))
              )}

              {advisorLoading && (
                <div className="flex items-center gap-2 text-xs text-[#0891b2] dark:text-cyan-300 font-bold">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جاري قراءة السجلات الحية وإعداد الإجابة القيادية...</span>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                askAdvisor(advisorInput);
              }}
              className="p-3.5 border-t border-slate-200 dark:border-[#163d61] flex items-center gap-2 print:hidden"
            >
              <input
                type="text"
                value={advisorInput}
                onChange={(e) => setAdvisorInput(e.target.value)}
                placeholder="اكتب سؤالاً للمستشار الذكي (مثال: جهز لي التقرير اليومي للإدارة)..."
                className="flex-1 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={advisorLoading || !advisorInput.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>إرسال</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 5: EXECUTIVE REPORTS (التقارير التنفيذية + طباعة و PDF)            */}
      {/* ===================================================================== */}
      {data && isManager && activeSubTab === "executive_reports" && (
        <div className="space-y-4">
          <PrintBrandHeader
            reportTitle={execReport?.periodLabel || "التقارير التنفيذية للأمن والسلامة"}
            reportSubtitle={
              execReport
                ? `${branding.organizationName} · الفترة: من ${execReport.startDate} إلى ${execReport.endDate} · المشرف: ${execReport.supervisorName}`
                : `${branding.organizationName} · بيانات حية مستخرجة مباشرة من سجلات الحضور والمهام والبلاغات`
            }
          />
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs print:bg-white print:text-slate-900 print:border-slate-300">
            <div className="space-y-1">
              <h2 className="text-base font-black text-slate-900 dark:text-white print:text-slate-900">
                {execReport?.periodLabel || "التقارير التنفيذية للأمن والسلامة"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums print:text-slate-600">
                {execReport
                  ? `الفترة: من ${execReport.startDate} إلى ${execReport.endDate} · أعدّه النظام للمشرف: ${execReport.supervisorName}`
                  : "بيانات حية مستخرجة مباشرة من سجلات الحضور والمهام والبلاغات"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <div className="flex items-center gap-1 p-1 bg-[#eef5fa] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#163d61] rounded-xl">
                {[
                  { id: "daily" as const, label: "يومي" },
                  { id: "weekly" as const, label: "أسبوعي" },
                  { id: "monthly" as const, label: "شهري" },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setReportPeriod(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                      reportPeriod === p.id
                        ? "brand-primary-btn shadow-xs"
                        : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handlePrintExecutiveReport}
                className="px-4 py-2 rounded-xl brand-primary-btn text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>تصدير للطباعة / PDF</span>
              </button>
            </div>
          </div>

          {reportLoading || !execReport ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-10 flex items-center justify-center gap-2 text-xs text-slate-600 dark:text-slate-300 shadow-xs">
              <Loader2 className="w-5 h-5 animate-spin text-[#0891b2] dark:text-cyan-400" />
              <span>جاري احتساب إحصائيات التقرير التنفيذي من البيانات الفعلية...</span>
            </div>
          ) : (
            <>
              {/* Executive Metrics Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs print:bg-white print:border-slate-300">
                  <span className="text-slate-500 dark:text-slate-400 block">نسبة إنجاز المهام</span>
                  <span className="text-2xl font-black font-mono text-[#0891b2] dark:text-cyan-400">
                    {execReport.summary.taskCompletionRate}%
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    ({execReport.summary.approvedTasks} من {execReport.summary.totalTasks})
                  </span>
                </div>
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs print:bg-white print:border-slate-300">
                  <span className="text-slate-500 dark:text-slate-400 block">إحصائيات البلاغات</span>
                  <span className="text-2xl font-black font-mono text-slate-900 dark:text-white print:text-slate-900">
                    {execReport.summary.totalIncidents}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    مفتوح: {execReport.summary.openIncidents} · مغلق: {execReport.summary.closedIncidents}
                  </span>
                </div>
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs print:bg-white print:border-slate-300">
                  <span className="text-slate-500 dark:text-slate-400 block">سجلات الحضور والتأخير</span>
                  <span className="text-2xl font-black font-mono text-slate-900 dark:text-white print:text-slate-900">
                    {execReport.summary.attendanceRecordsCount}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    تأخير مرصود: {execReport.summary.lateRecordsCount}
                  </span>
                </div>
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs print:bg-white print:border-slate-300">
                  <span className="text-slate-500 dark:text-slate-400 block">الجولات والمخالفات</span>
                  <span className="text-2xl font-black font-mono text-slate-900 dark:text-white print:text-slate-900">
                    {execReport.summary.toursCompleted}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                    مخالفات: {execReport.summary.violationsCount} · خروج رادار: {execReport.summary.radarExitAlertsCount}
                  </span>
                </div>
              </div>

              {/* Employee Performance Table */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs print:bg-white print:border-slate-300">
                <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#163d61] flex items-center justify-between">
                  <h3 className="text-sm font-black text-slate-900 dark:text-white print:text-slate-900">
                    مؤشرات أداء الموظفين الفعلية ({execReport.periodLabel})
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {execReport.employeePerformance.length} موظف
                  </span>
                </div>

                {execReport.employeePerformance.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا يوجد موظفون نشطون مسجلون لعرض مؤشرات أدائهم في التقرير.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="brand-table-head font-bold">
                        <tr>
                          <th className="py-3 px-4">الموظف والرقم الوظيفي</th>
                          <th className="py-3 px-3">أيام الحضور</th>
                          <th className="py-3 px-3">التأخير</th>
                          <th className="py-3 px-3">المهام (معتمد/إجمالي)</th>
                          <th className="py-3 px-3">نسبة الإنجاز</th>
                          <th className="py-3 px-3">المهام المتأخرة</th>
                          <th className="py-3 px-3">خروج بدون بصمة / مخالفات</th>
                          <th className="py-3 px-3">الإنجازات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-[#163d61] tabular-nums">
                        {execReport.employeePerformance.map((row) => (
                          <tr
                            key={row.userId}
                            className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors"
                          >
                            <td className="py-2.5 px-4">
                              <div className="font-bold text-slate-900 dark:text-white print:text-slate-900">
                                {row.userName}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                {row.employeeId} · {row.title}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200 print:text-slate-900">
                              {row.attendanceDays}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-amber-700 dark:text-amber-300 font-bold">
                              {row.lateDays}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-bold text-slate-800 dark:text-slate-200 print:text-slate-900">
                              {row.tasksApproved}/{row.tasksAssigned}
                            </td>
                            <td className="py-2.5 px-3 font-mono font-black text-[#0891b2] dark:text-cyan-400">
                              {row.taskCompletionRate}%
                            </td>
                            <td className="py-2.5 px-3 font-mono text-rose-700 dark:text-rose-300 font-bold">
                              {row.tasksOverdue}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-slate-700 dark:text-slate-300 print:text-slate-900">
                              {row.radarExitAlertsCount} / {row.violationsCount}
                            </td>
                            <td className="py-2.5 px-3 font-mono text-emerald-700 dark:text-emerald-300 font-bold">
                              {row.achievementsCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* VIEW 6: PERMISSIONS & AUDIT LOGS (الصلاحيات وسجل الإجراءات السابقة)    */}
      {/* ===================================================================== */}
      {data && activeSubTab === "audit_logs" && (
        <div className="space-y-4">
          {/* RBAC Summary */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs shadow-xs">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-black text-[#0891b2] dark:text-cyan-400">
                <ShieldCheck className="w-4 h-4" />
                <span>صلاحيات المشرف العام (المدير)</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                وصول كامل للوحة المتابعة المباشرة، إصدار واعتماد المهام، مركز التنبيهات الشامل، المستشار الذكي، التقارير التنفيذية، ومراجعة جميع الإجراءات السابقة.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 font-black text-slate-800 dark:text-white">
                <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>صلاحيات الموظف المحددة</span>
              </div>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                لا يرى الموظف إلا المهام المكلف بها شخصياً وتنبيهاته الخاصة فقط، ولا يمكنه الاطلاع على بيانات الزملاء أو المستشار الذكي أو التقارير التنفيذية للإدارة.
              </p>
            </div>
          </div>

          {/* Immutable Timestamped Audit Table */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-[#163d61] flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                سجل الإجراءات والعمليات الموثق بالتاريخ والوقت
              </h3>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {data.auditLogs.length} عملية مسجلة
              </span>
            </div>

            {data.auditLogs.length === 0 ? (
              <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد عمليات مسجلة في سجل مركز القيادة والسيطرة حتى الآن. سيتم تسجيل كل تكليف مهمة أو اعتماد أو استشارة أو تصدير تقرير تلقائياً بالتاريخ والوقت.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white font-bold">
                    <tr>
                      <th className="py-2.5 px-4">التاريخ والوقت</th>
                      <th className="py-2.5 px-3">المنفذ</th>
                      <th className="py-2.5 px-3">المرجع</th>
                      <th className="py-2.5 px-4">تفاصيل الإجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                    {data.auditLogs.map((log) => (
                      <tr
                        key={log.id}
                        className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {log.date} · {log.time}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                          {log.actorName} ({log.actorRole === "manager" ? "مشرف" : "موظف"})
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-400">
                          {log.targetCode || log.targetTitle || "--"}
                        </td>
                        <td className="py-2.5 px-4 text-slate-700 dark:text-slate-200">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
