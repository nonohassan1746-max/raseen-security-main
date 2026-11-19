import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  BrainCircuit,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Edit3,
  FileBarChart2,
  FileCheck2,
  Flame,
  Gauge,
  GraduationCap,
  Layers,
  ListChecks,
  Lock,
  Play,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useSyncRefresh } from "../utils/syncBus";
import { safeReadJson } from "../utils/fetchSessionInterceptor";
import type {
  DepartmentReadinessReport,
  DrillDimensionKey,
  DrillInstructionStep,
  DrillParticipantAiAnalysis,
  DrillParticipantEvidence,
  DrillReadinessTier,
  DrillScenarioTemplate,
  DrillScenarioType,
  DrillsAiSystemConfig,
  EmployeeDrillProfileSummary,
  SecurityDrillRecord,
} from "../types";

interface OrgEmployeeLite {
  id: string;
  name: string;
  employeeCode: string;
  role: string;
  jobTitle?: string;
  department?: string;
}

interface DrillsOverviewResponse {
  config: DrillsAiSystemConfig;
  canManage: boolean;
  drills: SecurityDrillRecord[];
  employeeProfiles: EmployeeDrillProfileSummary[];
  departmentReadiness: DepartmentReadinessReport;
  templates: DrillScenarioTemplate[];
  orgEmployees: OrgEmployeeLite[];
  governanceNotice: string;
}

const SCENARIO_LABELS: Record<DrillScenarioType, string> = {
  fire_evacuation: "إخلاء وحريق",
  intrusion_response: "تسلل واشتباه أمني",
  medical_emergency: "طوارئ طبية وإسعاف",
  power_outage: "انقطاع كهرباء",
  gate_lockdown: "إغلاق أمني للبوابات",
  vip_protection: "تأمين كبار الشخصيات",
  general_readiness: "جاهزية أمنية عامة",
};

const DIMENSION_LABELS: Record<DrillDimensionKey, string> = {
  response_speed: "سرعة الاستجابة",
  discipline: "الانضباط والالتزام",
  communication: "التواصل والتنسيق",
  instruction_execution: "تنفيذ التعليمات",
};

function tierColors(tier?: DrillReadinessTier | string): {
  bg: string;
  text: string;
  border: string;
  bar: string;
} {
  switch (tier) {
    case "excellent":
      return {
        bg: "bg-emerald-50 dark:bg-emerald-950/40",
        text: "text-emerald-700 dark:text-emerald-300",
        border: "border-emerald-200 dark:border-emerald-800",
        bar: "bg-emerald-500",
      };
    case "very_good":
      return {
        bg: "bg-cyan-50 dark:bg-cyan-950/40",
        text: "text-cyan-700 dark:text-cyan-300",
        border: "border-cyan-200 dark:border-cyan-800",
        bar: "bg-cyan-500",
      };
    case "good":
      return {
        bg: "bg-blue-50 dark:bg-blue-950/40",
        text: "text-blue-700 dark:text-blue-300",
        border: "border-blue-200 dark:border-blue-800",
        bar: "bg-blue-500",
      };
    case "needs_development":
      return {
        bg: "bg-amber-50 dark:bg-amber-950/40",
        text: "text-amber-700 dark:text-amber-300",
        border: "border-amber-200 dark:border-amber-800",
        bar: "bg-amber-500",
      };
    default:
      return {
        bg: "bg-rose-50 dark:bg-rose-950/40",
        text: "text-rose-700 dark:text-rose-300",
        border: "border-rose-200 dark:border-rose-800",
        bar: "bg-rose-500",
      };
  }
}

function statusBadge(status: SecurityDrillRecord["status"]) {
  if (status === "completed") {
    return { label: "مكتملة ومحلّلة", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200" };
  }
  if (status === "active") {
    return { label: "جارية الآن", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200" };
  }
  return { label: "مسودة مجدولة", cls: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300" };
}

type InnerTab = "drills" | "profiles" | "comparison" | "report";

export const DrillsPerformanceCenterView: React.FC<{ onBack?: () => void }> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();

  const [data, setData] = useState<DrillsOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [activeTab, setActiveTab] = useState<InnerTab>("drills");
  const [selectedDrillId, setSelectedDrillId] = useState<string | null>(null);
  const [selectedProfileUserId, setSelectedProfileUserId] = useState<string | null>(null);
  const [profileSearch, setProfileSearch] = useState("");

  // Create Drill Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [formTitle, setFormTitle] = useState("");
  const [formScenario, setFormScenario] = useState<DrillScenarioType>("fire_evacuation");
  const [formLocation, setFormLocation] = useState("المبنى الرئيسي — البوابات ومخارج الطوارئ");
  const [formDate, setFormDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [formTargetSec, setFormTargetSec] = useState(90);
  const [formDesc, setFormDesc] = useState("");
  const [formStatus, setFormStatus] = useState<"active" | "completed" | "draft">("active");
  const [formInstructions, setFormInstructions] = useState<Array<{ id: string; title: string; mandatory: boolean }>>([]);
  const [newInstructionText, setNewInstructionText] = useState("");
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);

  // Participant Evidence Editor Modal State
  const [evidenceModalDrill, setEvidenceModalDrill] = useState<SecurityDrillRecord | null>(null);
  const [evidenceDraft, setEvidenceDraft] = useState<DrillParticipantEvidence[]>([]);

  // Manager Review Modal State
  const [reviewModal, setReviewModal] = useState<{
    drillId: string;
    analysis: DrillParticipantAiAnalysis;
  } | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewMode, setReviewMode] = useState<"approved" | "adjusted">("approved");
  const [reviewAdjustedScore, setReviewAdjustedScore] = useState<string>("");

  // Employee Self Check-in State
  const [selfNote, setSelfNote] = useState("");
  const [selfSteps, setSelfSteps] = useState<string[]>([]);

  const showMsg = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast(null), 4500);
  };

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (user?.id) h["x-user-id"] = user.id;
    if (user?.role) h["x-user-role"] = user.role;
    return h;
  }, [user?.id, user?.role]);

  const loadOverview = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/drills/overview", {
        cache: "no-store",
        headers: authHeaders(),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر تحميل بيانات مركز الفرضيات.");
      setData(json as DrillsOverviewResponse);
      setSelectedDrillId((prev) => {
        if (prev && (json.drills || []).some((d: SecurityDrillRecord) => d.id === prev)) return prev;
        return json.drills?.[0]?.id || null;
      });
      setSelectedProfileUserId((prev) => {
        if (prev && (json.employeeProfiles || []).some((p: EmployeeDrillProfileSummary) => p.userId === prev)) return prev;
        return json.employeeProfiles?.[0]?.userId || null;
      });
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر تحميل البيانات.");
    } finally {
      setLoading(false);
    }
  }, [authHeaders]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  useSyncRefresh(["drills", "employees", "settings"], () => {
    void loadOverview(true);
  });

  const selectedDrill = useMemo(
    () => (data?.drills || []).find((d) => d.id === selectedDrillId) || null,
    [data?.drills, selectedDrillId]
  );

  const filteredProfiles = useMemo(() => {
    const q = profileSearch.trim().toLowerCase();
    const list = data?.employeeProfiles || [];
    if (!q) return list;
    return list.filter(
      (p) =>
        p.userName.toLowerCase().includes(q) ||
        p.employeeCode.toLowerCase().includes(q) ||
        (p.jobTitle || "").toLowerCase().includes(q)
    );
  }, [data?.employeeProfiles, profileSearch]);

  const selectedProfile = useMemo(
    () =>
      filteredProfiles.find((p) => p.userId === selectedProfileUserId) ||
      (data?.employeeProfiles || []).find((p) => p.userId === selectedProfileUserId) ||
      filteredProfiles[0] ||
      null,
    [filteredProfiles, data?.employeeProfiles, selectedProfileUserId]
  );

  const applyTemplateToForm = (tpl: DrillScenarioTemplate) => {
    setFormTitle(tpl.title);
    setFormScenario(tpl.scenarioType);
    setFormLocation(tpl.defaultLocation);
    setFormTargetSec(tpl.targetResponseSeconds);
    setFormDesc(tpl.description);
    setFormInstructions(
      tpl.instructions.map((s, idx) => ({
        id: `tpl-step-${idx + 1}`,
        title: s.title,
        mandatory: s.mandatory,
      }))
    );
  };

  const openCreateModal = () => {
    const firstTpl = data?.templates?.[0];
    if (firstTpl) {
      applyTemplateToForm(firstTpl);
    } else {
      setFormTitle("");
      setFormScenario("fire_evacuation");
      setFormLocation("المبنى الرئيسي");
      setFormTargetSec(90);
      setFormDesc("");
      setFormInstructions([]);
    }
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormStatus("active");
    // Pre-select active guards/employees (up to 6) for convenience
    const guards = (data?.orgEmployees || []).filter((e) => e.role === "employee").slice(0, 6);
    setSelectedEmployeeIds(guards.map((g) => g.id));
    setCreateOpen(true);
  };

  const handleCreateDrill = async () => {
    if (formTitle.trim().length < 3) {
      showMsg("error", "يرجى إدخال عنوان للفرضية (3 أحرف على الأقل).");
      return;
    }
    if (selectedEmployeeIds.length === 0) {
      showMsg("error", "يرجى اختيار مشارك واحد على الأقل في الفرضية.");
      return;
    }
    setBusy(true);
    try {
      const participantsPayload = selectedEmployeeIds.map((uid) => ({
        userId: uid,
        attended: true,
        responseTimeSeconds: formTargetSec,
        completedStepIds: formInstructions.map((i) => i.id),
        disciplineScoreInput: 85,
        communicationScoreInput: 85,
        documentedNotes: "",
      }));
      const res = await fetch("/api/drills", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: formTitle.trim(),
          scenarioType: formScenario,
          location: formLocation.trim(),
          scheduledDate: formDate,
          targetResponseSeconds: Number(formTargetSec || 90),
          description: formDesc.trim(),
          instructions: formInstructions,
          participants: participantsPayload,
          status: formStatus,
        }),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر إنشاء الفرضية.");
      setCreateOpen(false);
      showMsg("success", json.message || "تم إنشاء الفرضية بنجاح.");
      if (json.drill?.id) setSelectedDrillId(json.drill.id);
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر إنشاء الفرضية.");
    } finally {
      setBusy(false);
    }
  };

  const openEvidenceEditor = (drill: SecurityDrillRecord) => {
    setEvidenceModalDrill(drill);
    setEvidenceDraft(JSON.parse(JSON.stringify(drill.participants || [])));
  };

  const handleSaveEvidenceAndAnalyze = async (markCompleted: boolean) => {
    if (!evidenceModalDrill) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/drills/${encodeURIComponent(evidenceModalDrill.id)}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          participants: evidenceDraft,
          status: markCompleted ? "completed" : evidenceModalDrill.status,
          runAiAnalysis: markCompleted,
        }),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر حفظ بيانات المشاركين.");
      setEvidenceModalDrill(null);
      showMsg("success", json.message || "تم الحفظ بنجاح.");
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر الحفظ.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunAiAnalysis = async (drillId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/drills/${encodeURIComponent(drillId)}/analyze`, {
        method: "POST",
        headers: authHeaders(),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر تشغيل التحليل الذكي.");
      showMsg("success", json.message || "تم تشغيل تحليل RASEEN AI بنجاح.");
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر تشغيل التحليل.");
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAllReviews = async (drillId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/drills/${encodeURIComponent(drillId)}/reviews-approve-all`, {
        method: "POST",
        headers: authHeaders(),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر الاعتماد الجماعي.");
      showMsg("success", json.message || "تم اعتماد جميع التحليلات.");
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر الاعتماد.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSingleReview = async () => {
    if (!reviewModal) return;
    setBusy(true);
    try {
      const res = await fetch(
        `/api/drills/${encodeURIComponent(reviewModal.drillId)}/reviews/${encodeURIComponent(reviewModal.analysis.userId)}`,
        {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            reviewStatus: reviewMode,
            managerReviewNotes: reviewNotes.trim(),
            managerAdjustedScore: reviewMode === "adjusted" && reviewAdjustedScore !== "" ? Number(reviewAdjustedScore) : null,
          }),
        }
      );
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر حفظ المراجعة.");
      setReviewModal(null);
      showMsg("success", json.message || "تم حفظ مراجعة المدير بنجاح.");
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر حفظ المراجعة.");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDrill = async (drillId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/drills/${encodeURIComponent(drillId)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر حذف الفرضية.");
      showMsg("success", json.message || "تم حذف الفرضية.");
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر الحذف.");
    } finally {
      setBusy(false);
    }
  };

  const handleEmployeeSelfCheckIn = async (drillId: string) => {
    setBusy(true);
    try {
      const res = await fetch(`/api/drills/${encodeURIComponent(drillId)}/self-checkin`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          selfReportNote: selfNote.trim(),
          completedStepIds: selfSteps,
        }),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر تسجيل الاستجابة.");
      setSelfNote("");
      showMsg("success", json.message || "تم توثيق استجابتك الميدانية.");
      await loadOverview(true);
    } catch (err: any) {
      showMsg("error", err?.message || "تعذر التسجيل.");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div dir="rtl" className="p-8 flex items-center justify-center">
        <div className="flex items-center gap-3 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] px-5 py-3.5 rounded-2xl shadow-sm">
          <div className="w-5 h-5 rounded-full border-2 border-[#0891b2] border-t-transparent animate-spin" />
          <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
            جاري تحميل مركز الفرضيات ومحلل الأداء RASEEN AI...
          </span>
        </div>
      </div>
    );
  }

  const readiness = data?.departmentReadiness;
  const readinessColors = tierColors(readiness?.readinessTier);
  const canManage = Boolean(data?.canManage);
  const isDisabledByOwner = data?.config && !data.config.enabled;

  return (
    <div dir="rtl" className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 pb-12">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed top-5 left-5 z-50 px-4 py-3 rounded-xl shadow-xl border text-xs font-bold flex items-center gap-2 ${
            toast.type === "success"
              ? "bg-emerald-600 text-white border-emerald-500"
              : "bg-rose-600 text-white border-rose-500"
          }`}
        >
          {toast.type === "success" ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Executive Header + Department Readiness Index */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#0d3358] to-[#0a2540] text-white rounded-2xl p-5 sm:p-6 border border-cyan-500/30 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5 rotate-180" />
                  <span>عودة</span>
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-[11px] font-black text-cyan-200">
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>RASEEN AI · محلل الأداء الأمني للفرضيات</span>
              </span>
              {isDisabledByOwner && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-rose-500/20 border border-rose-400/40 text-[11px] font-black text-rose-200">
                  <Lock className="w-3 h-3" />
                  <span>معطّل مؤقتاً من مركز المالك</span>
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight">
              مركز الفرضيات الأمنية وتحليل الجاهزية بالذكاء الاصطناعي
            </h1>
            <p className="text-xs text-cyan-100/85 max-w-2xl leading-relaxed">
              تحليل تلقائي موثّق لأداء الحراس والموظفين بعد كل فرضية عبر 4 محاور قياس (100 درجة)، مع مقارنة تاريخية بين الفرضيات، ملفات أداء مستقلة، وتوصيات تدريبية خاضعة لمراجعة المدير.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadOverview(false)}
              className="h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>تحديث</span>
            </button>
            {canManage && !isDisabledByOwner && (
              <button
                type="button"
                onClick={openCreateModal}
                className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-black flex items-center gap-2 shadow-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إنشاء فرضية أمنية جديدة</span>
              </button>
            )}
          </div>
        </div>

        {/* Department Readiness KPI Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2">
          <div className="md:col-span-4 rounded-xl bg-white/10 border border-white/15 p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold text-cyan-200 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5" />
                <span>مستوى الجاهزية الأمنية للإدارة</span>
              </div>
              <div className="text-3xl font-black font-mono mt-1">
                {readiness?.totalEvaluationsCount ? `${readiness.overallReadinessScore}%` : "—"}
              </div>
              <div className="text-[11px] font-bold text-cyan-100 mt-0.5">
                {readiness?.totalEvaluationsCount
                  ? `${readiness.readinessLabelAr} · ${readiness.completedDrillsCount} فرضية مكتملة`
                  : "بانتظار إتمام أول فرضية لاحتساب المؤشر"}
              </div>
            </div>
            <div className="w-16 h-16 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex flex-col items-center justify-center shrink-0">
              <ShieldCheck className="w-7 h-7 text-cyan-300" />
              <span className="text-[10px] font-mono font-black text-cyan-200">100pt</span>
            </div>
          </div>

          <div className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[]).map((key) => {
              const val = readiness?.dimensionAverages?.[key] ?? 0;
              return (
                <div key={key} className="rounded-xl bg-white/8 border border-white/12 p-3 flex flex-col justify-between">
                  <div className="text-[11px] font-bold text-cyan-100/90">{DIMENSION_LABELS[key]}</div>
                  <div className="text-xl font-black font-mono mt-1">{val > 0 ? `${val}%` : "—"}</div>
                  <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full bg-cyan-400 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Strict Governance Charter Strip */}
        <div className="rounded-xl bg-emerald-950/50 border border-emerald-400/35 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-emerald-100 font-bold">
            <ShieldCheck className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{data?.governanceNotice}</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-black shrink-0">
            منع العقوبات التلقائية: مفعّل 100%
          </span>
        </div>
      </div>

      {/* Inner Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#081d33] p-2 rounded-2xl border border-[#cadce9] dark:border-[#184468]">
        {[
          { id: "drills" as InnerTab, label: "الفرضيات وتحليل RASEEN AI", icon: Flame, badge: data?.drills.length || 0 },
          { id: "profiles" as InnerTab, label: canManage ? "ملفات أداء الموظفين" : "ملف أدائي التدريبي", icon: Users, badge: data?.employeeProfiles.length || 0 },
          ...(canManage
            ? [
                { id: "comparison" as InnerTab, label: "مقارنة الفرضيات السابقة", icon: BarChart3 },
                { id: "report" as InnerTab, label: "التقرير الذكي للمدير والمالك", icon: FileBarChart2 },
              ]
            : []),
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-2 transition cursor-pointer ${
                active
                  ? "bg-[#0a2540] text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5"
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              {t.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono ${
                    active ? "bg-cyan-500/30 text-cyan-200" : "bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* =================================================================== */}
      {/* TAB 1: SECURITY DRILLS & RASEEN AI AUTOMATIC ANALYSIS               */}
      {/* =================================================================== */}
      {activeTab === "drills" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Drills List Column */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0891b2]" />
                  <span>سجل الفرضيات ({data?.drills.length || 0})</span>
                </h2>
              </div>

              {(data?.drills || []).length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-12 h-12 rounded-2xl bg-cyan-50 dark:bg-cyan-950/50 text-[#0891b2] flex items-center justify-center mx-auto">
                    <Target className="w-6 h-6" />
                  </div>
                  <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    {canManage
                      ? "لا توجد فرضيات مسجلة بعد. ابدأ بإنشاء أول فرضية أمنية من القوالب المعتمدة."
                      : "لم يتم إدراجك في أي فرضية أمنية حتى الآن."}
                  </div>
                  {canManage && !isDisabledByOwner && (
                    <button
                      type="button"
                      onClick={openCreateModal}
                      className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إنشاء أول فرضية</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2 max-h-[620px] overflow-y-auto pl-0.5">
                  {(data?.drills || []).map((drill) => {
                    const active = drill.id === selectedDrill?.id;
                    const st = statusBadge(drill.status);
                    return (
                      <button
                        key={drill.id}
                        type="button"
                        onClick={() => setSelectedDrillId(drill.id)}
                        className={`w-full text-right p-3.5 rounded-xl border transition cursor-pointer space-y-2 ${
                          active
                            ? "bg-cyan-50/90 dark:bg-cyan-950/40 border-[#0891b2] shadow-xs"
                            : "bg-slate-50/70 dark:bg-[#06182c] border-slate-200 dark:border-[#184468] hover:border-cyan-400/60"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-mono font-black text-[#0891b2]">{drill.code}</span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                        </div>
                        <div className="text-xs font-black text-slate-900 dark:text-white line-clamp-2">{drill.title}</div>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-500 dark:text-slate-400">
                          <span>{SCENARIO_LABELS[drill.scenarioType]}</span>
                          <span>{drill.scheduledDate}</span>
                        </div>
                        <div className="flex items-center justify-between pt-1 border-t border-slate-200/70 dark:border-slate-700/60 text-[10.5px]">
                          <span className="font-bold text-slate-600 dark:text-slate-300">
                            المشاركون: {drill.participants.length}
                          </span>
                          {drill.aiSummary ? (
                            <span className="font-mono font-black text-emerald-700 dark:text-emerald-300">
                              جاهزية: {drill.aiSummary.averageScore}/100
                            </span>
                          ) : (
                            <span className="text-amber-600 dark:text-amber-300 font-bold">بانتظار التحليل</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Drill Detail & AI Analysis Workspace */}
          <div className="lg:col-span-8 space-y-4">
            {!selectedDrill ? (
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-10 text-center space-y-2">
                <BrainCircuit className="w-10 h-10 text-[#0891b2] mx-auto" />
                <div className="text-sm font-black text-slate-800 dark:text-white">اختر فرضية من القائمة أو أنشئ فرضية جديدة</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  عند إتمام الفرضية يقوم RASEEN AI تلقائياً بحساب تقييم كل مشارك من 100 درجة واستخراج نقاط القوة والضعف والتوصيات التدريبية الموثقة.
                </p>
              </div>
            ) : (
              <>
                {/* Drill Header Card */}
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px]">
                        <span className="font-mono font-black px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[#0891b2]">
                          {selectedDrill.code}
                        </span>
                        <span className="font-bold px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-950/60 text-cyan-800 dark:text-cyan-200">
                          {SCENARIO_LABELS[selectedDrill.scenarioType]}
                        </span>
                        <span className={`font-bold px-2 py-0.5 rounded-md ${statusBadge(selectedDrill.status).cls}`}>
                          {statusBadge(selectedDrill.status).label}
                        </span>
                      </div>
                      <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                        {selectedDrill.title}
                      </h2>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {selectedDrill.description || "فرضية ميدانية لتقييم الجاهزية الأمنية."}
                      </p>
                      <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                        <span>الموقع: {selectedDrill.location}</span>
                        <span>التاريخ: {selectedDrill.scheduledDate}</span>
                        <span>الزمن المستهدف: {selectedDrill.targetResponseSeconds} ثانية</span>
                      </div>
                    </div>

                    {canManage && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => openEvidenceEditor(selectedDrill)}
                          className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>توثيق نتائج المشاركين</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRunAiAnalysis(selectedDrill.id)}
                          className="px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>تحليل RASEEN AI</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteDrill(selectedDrill.id)}
                          className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 cursor-pointer"
                          title="حذف الفرضية"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Employee Live Response Box (for active drills) */}
                  {!canManage && selectedDrill.status === "active" && data?.config.allowEmployeeSelfCheckIn && (
                    <div className="rounded-xl bg-cyan-50 dark:bg-cyan-950/30 border border-cyan-200 dark:border-cyan-800 p-4 space-y-3">
                      <div className="text-xs font-black text-cyan-900 dark:text-cyan-200 flex items-center gap-2">
                        <Play className="w-4 h-4" />
                        <span>توثيق استجابتك الميدانية للفرضية الجارية</span>
                      </div>
                      {selectedDrill.instructions.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                            حدّد التعليمات التي نفّذتها ميدانياً:
                          </div>
                          {selectedDrill.instructions.map((step) => {
                            const checked = selfSteps.includes(step.id);
                            return (
                              <label
                                key={step.id}
                                className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelfSteps((prev) =>
                                      e.target.checked ? [...prev, step.id] : prev.filter((id) => id !== step.id)
                                    )
                                  }
                                />
                                <span>{step.title}</span>
                                {step.mandatory && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold">إلزامية</span>
                                )}
                              </label>
                            );
                          })}
                        </div>
                      )}
                      <input
                        type="text"
                        value={selfNote}
                        onChange={(e) => setSelfNote(e.target.value)}
                        placeholder="أضف بلاغك أو ملاحظتك الميدانية (اختياري)..."
                        className="w-full px-3 py-2 rounded-xl border border-cyan-200 dark:border-cyan-700 bg-white dark:bg-[#06182c] text-xs"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleEmployeeSelfCheckIn(selectedDrill.id)}
                        className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-black cursor-pointer"
                      >
                        تأكيد الاستجابة الميدانية الآن
                      </button>
                    </div>
                  )}

                  {/* Drill Executive AI Summary Banner */}
                  {selectedDrill.aiSummary && (
                    <div className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-black text-[#0a2540] dark:text-white">
                          <BrainCircuit className="w-4 h-4 text-[#0891b2]" />
                          <span>الملخص الذكي للفرضية — RASEEN AI</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200 font-black">
                            معتمد: {selectedDrill.aiSummary.approvedCount}
                          </span>
                          {selectedDrill.aiSummary.pendingReviewCount > 0 && (
                            <span className="px-2.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-800 dark:text-amber-200 font-black">
                              بانتظار مراجعة المدير: {selectedDrill.aiSummary.pendingReviewCount}
                            </span>
                          )}
                          {canManage && selectedDrill.aiSummary.pendingReviewCount > 0 && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleApproveAllReviews(selectedDrill.id)}
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                            >
                              اعتماد جميع التحليلات
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-medium">
                        {selectedDrill.aiSummary.executiveBriefAr}
                      </p>
                    </div>
                  )}
                </div>

                {/* Per-Participant RASEEN AI Analysis Cards */}
                {selectedDrill.aiAnalyses.length === 0 ? (
                  <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-8 text-center space-y-3">
                    <Sparkles className="w-8 h-8 text-amber-500 mx-auto" />
                    <div className="text-sm font-black text-slate-800 dark:text-white">
                      {canManage
                        ? "لم يتم توليد تحليل RASEEN AI لهذه الفرضية بعد"
                        : "بانتظار تحليل الفرضية واعتماد المدير للنتائج"}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                      {canManage
                        ? "قم بتوثيق نتائج المشاركين (زمن الاستجابة، الانضباط، التواصل، التعليمات المنفّذة) ثم اضغط «إتمام وتشغيل RASEEN AI» لتحليل جميع المشاركين فوراً."
                        : "ستظهر نتائجك الموثقة والتوصيات التدريبية هنا فور انتهاء الفرضية ومراجعتها من المدير."}
                    </p>
                    {canManage && (
                      <div className="flex items-center justify-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEvidenceEditor(selectedDrill)}
                          className="px-4 py-2 rounded-xl bg-[#0a2540] text-white text-xs font-black cursor-pointer"
                        >
                          توثيق النتائج الآن
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleRunAiAnalysis(selectedDrill.id)}
                          className="px-4 py-2 rounded-xl bg-[#0891b2] text-white text-xs font-black cursor-pointer"
                        >
                          تشغيل التحليل الفوري
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedDrill.aiAnalyses.map((anl) => {
                      const tc = tierColors(anl.readinessTier);
                      return (
                        <div
                          key={anl.id}
                          className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs"
                        >
                          {/* Top Row: Participant Identity + 100pt Score + Trend + Manager Review */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                            <div className="flex items-center gap-3">
                              <div
                                className={`w-14 h-14 rounded-2xl border flex flex-col items-center justify-center shrink-0 ${tc.bg} ${tc.border}`}
                              >
                                <span className={`text-xl font-black font-mono leading-none ${tc.text}`}>
                                  {anl.effectiveScore}
                                </span>
                                <span className="text-[9.5px] font-bold text-slate-500 dark:text-slate-400">من 100</span>
                              </div>
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-black text-[#0a2540] dark:text-white">{anl.userName}</span>
                                  <span className="text-[10.5px] font-mono text-slate-500">({anl.employeeCode})</span>
                                  <span className={`px-2 py-0.5 rounded-md text-[10.5px] font-black border ${tc.bg} ${tc.text} ${tc.border}`}>
                                    {anl.readinessLabelAr}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px]">
                                  {anl.comparison.trend === "first_assessment" ? (
                                    <span className="text-slate-500 font-bold">أول تقييم مسجل</span>
                                  ) : (
                                    <span
                                      className={`inline-flex items-center gap-1 font-black ${
                                        anl.comparison.trend === "improved"
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : anl.comparison.trend === "declined"
                                          ? "text-rose-600 dark:text-rose-400"
                                          : "text-slate-600 dark:text-slate-300"
                                      }`}
                                    >
                                      {anl.comparison.trend === "improved" ? (
                                        <TrendingUp className="w-3.5 h-3.5" />
                                      ) : anl.comparison.trend === "declined" ? (
                                        <TrendingDown className="w-3.5 h-3.5" />
                                      ) : (
                                        <Activity className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        مقارنة بالفرضية السابقة ({anl.comparison.previousScore}/100):{" "}
                                        {(anl.comparison.delta || 0) >= 0 ? `+${anl.comparison.delta}` : anl.comparison.delta} درجة
                                      </span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {anl.reviewStatus === "pending_review" ? (
                                <span className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-black flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>بانتظار مراجعة المدير</span>
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-black flex items-center gap-1">
                                  <UserCheck className="w-3.5 h-3.5" />
                                  <span>
                                    {anl.reviewStatus === "adjusted" ? "معتمد بتعديل المدير" : "معتمد من المدير"} ({anl.reviewedByName})
                                  </span>
                                </span>
                              )}

                              {canManage && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReviewModal({ drillId: selectedDrill.id, analysis: anl });
                                    setReviewNotes(anl.managerReviewNotes || "");
                                    setReviewMode(anl.reviewStatus === "adjusted" ? "adjusted" : "approved");
                                    setReviewAdjustedScore(
                                      anl.managerAdjustedScore !== null && anl.managerAdjustedScore !== undefined
                                        ? String(anl.managerAdjustedScore)
                                        : String(anl.totalScore)
                                    );
                                  }}
                                  className="px-3 py-1.5 rounded-xl bg-[#0a2540] hover:bg-[#133b63] text-white text-[11px] font-black cursor-pointer"
                                >
                                  مراجعة واعتماد
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedProfileUserId(anl.userId);
                                  setActiveTab("profiles");
                                }}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer"
                              >
                                ملف الموظف
                              </button>
                            </div>
                          </div>

                          {/* Executive Summary */}
                          <p className="text-xs text-slate-700 dark:text-slate-200 font-medium leading-relaxed">
                            {anl.executiveSummaryAr}
                          </p>

                          {/* 4 Documented Dimension Cards */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {anl.dimensions.map((dim) => (
                              <div
                                key={dim.key}
                                className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200/80 dark:border-[#184468] p-3 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-black text-slate-800 dark:text-white">{dim.label}</span>
                                  <span className="font-mono font-black text-[#0891b2]">
                                    {dim.score}/100 <span className="text-[10px] text-slate-400">(الوزن {dim.weight}%)</span>
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      dim.score >= 85
                                        ? "bg-emerald-500"
                                        : dim.score >= 70
                                        ? "bg-cyan-500"
                                        : dim.score >= 55
                                        ? "bg-amber-500"
                                        : "bg-rose-500"
                                    }`}
                                    style={{ width: `${dim.score}%` }}
                                  />
                                </div>
                                <div className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                  {dim.evidence}
                                </div>
                              </div>
                            ))}
                          </div>

                          {/* Strengths & Weaknesses */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900 p-3 space-y-1.5">
                              <div className="text-[11px] font-black text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>نقاط القوة الموثقة</span>
                              </div>
                              <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-200 list-disc pr-4">
                                {anl.strengths.map((s, i) => (
                                  <li key={i}>{s}</li>
                                ))}
                              </ul>
                            </div>

                            <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-900 p-3 space-y-1.5">
                              <div className="text-[11px] font-black text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                                <Target className="w-3.5 h-3.5" />
                                <span>نقاط الضعف وفرص التطوير</span>
                              </div>
                              {anl.weaknesses.length === 0 ? (
                                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                                  لا توجد نقاط ضعف حرجة في هذه الفرضية.
                                </div>
                              ) : (
                                <ul className="space-y-1 text-[11px] text-slate-700 dark:text-slate-200 list-disc pr-4">
                                  {anl.weaknesses.map((w, i) => (
                                    <li key={i}>{w}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>

                          {/* Personalized Training Recommendations */}
                          <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/25 border border-indigo-200/80 dark:border-indigo-900 p-3.5 space-y-2">
                            <div className="text-[11.5px] font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                              <GraduationCap className="w-4 h-4" />
                              <span>التوصيات التدريبية المخصصة (استشارية — بدون أي عقوبات)</span>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {anl.recommendations.map((rec) => (
                                <div
                                  key={rec.id}
                                  className="rounded-xl bg-white dark:bg-[#081d33] border border-indigo-100 dark:border-indigo-900/60 p-2.5 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-black text-slate-900 dark:text-white">{rec.title}</span>
                                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-200 shrink-0">
                                      {rec.suggestedDurationHours} س
                                    </span>
                                  </div>
                                  <p className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-relaxed">{rec.actionPlan}</p>
                                  <div className="text-[10px] text-slate-400">الدليل الموثق: {rec.evidenceBasis}</div>
                                </div>
                              ))}
                            </div>
                          </div>

                          {anl.managerReviewNotes && (
                            <div className="rounded-xl bg-slate-100 dark:bg-slate-800/70 px-3 py-2 text-[11px] text-slate-700 dark:text-slate-200">
                              <span className="font-black">ملاحظة المدير ({anl.reviewedByName}): </span>
                              <span>{anl.managerReviewNotes}</span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 2: DEDICATED EMPLOYEE PERFORMANCE PROFILES                      */}
      {/* =================================================================== */}
      {activeTab === "profiles" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
            <div className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0891b2]" />
              <span>ملفات أداء الموظفين ({filteredProfiles.length})</span>
            </div>
            {canManage && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={profileSearch}
                  onChange={(e) => setProfileSearch(e.target.value)}
                  placeholder="بحث باسم الموظف أو الرقم الوظيفي..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
            )}

            {filteredProfiles.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                لا توجد ملفات أداء محلّلة حتى الآن.
              </div>
            ) : (
              <div className="space-y-2 max-h-[580px] overflow-y-auto">
                {filteredProfiles.map((prof) => {
                  const active = prof.userId === selectedProfile?.userId;
                  const tc = tierColors(prof.readinessTier);
                  return (
                    <button
                      key={prof.userId}
                      type="button"
                      onClick={() => setSelectedProfileUserId(prof.userId)}
                      className={`w-full text-right p-3 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? "bg-cyan-50 dark:bg-cyan-950/40 border-[#0891b2]"
                          : "bg-slate-50/70 dark:bg-[#06182c] border-slate-200 dark:border-[#184468]"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-black text-slate-900 dark:text-white truncate">{prof.userName}</div>
                        <div className="text-[10.5px] text-slate-500 truncate">
                          {prof.employeeCode} · {prof.totalDrills} فرضيات
                        </div>
                      </div>
                      <div className={`px-2.5 py-1 rounded-lg border text-xs font-mono font-black ${tc.bg} ${tc.text} ${tc.border}`}>
                        {prof.averageScore}%
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8">
            {!selectedProfile ? (
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-10 text-center text-xs text-slate-500">
                اختر موظفاً لعرض ملف أدائه التدريبي الكامل عبر الفرضيات.
              </div>
            ) : (
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-xs font-bold text-[#0891b2]">ملف الأداء الأمني المستقل</div>
                    <h2 className="text-lg font-black text-[#0a2540] dark:text-white">{selectedProfile.userName}</h2>
                    <div className="text-xs text-slate-500">
                      {selectedProfile.employeeCode} · {selectedProfile.jobTitle} · {selectedProfile.department}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-center px-4 py-2 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-[10px] text-slate-500 font-bold">المتوسط العام</div>
                      <div className="text-2xl font-black font-mono text-[#0891b2]">{selectedProfile.averageScore}/100</div>
                    </div>
                    <div className="text-center px-3 py-2 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-[10px] text-slate-500 font-bold">متوسط الاستجابة</div>
                      <div className="text-lg font-black font-mono text-slate-800 dark:text-white">
                        {selectedProfile.averageResponseSeconds}ث
                      </div>
                    </div>
                  </div>
                </div>

                {/* KPI Mini Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {(["response_speed", "discipline", "communication", "instruction_execution"] as DrillDimensionKey[]).map((k) => (
                    <div key={k} className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-3">
                      <div className="text-[10.5px] font-bold text-slate-500">{DIMENSION_LABELS[k]}</div>
                      <div className="text-lg font-black font-mono text-slate-900 dark:text-white mt-0.5">
                        {selectedProfile.dimensionAverages[k]}%
                      </div>
                    </div>
                  ))}
                </div>

                {/* Historical Performance Chart Across Previous Drills */}
                <div className="space-y-2.5">
                  <div className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-[#0891b2]" />
                    <span>تطور الأداء عبر الفرضيات ({selectedProfile.history.length})</span>
                  </div>
                  <div className="space-y-2">
                    {selectedProfile.history.map((h) => (
                      <div
                        key={h.drillId}
                        className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-3 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-black text-slate-800 dark:text-white">
                            {h.drillCode} — {h.drillTitle}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[10.5px] text-slate-500">{h.drillDate}</span>
                            <span className="font-mono font-black text-[#0891b2]">{h.effectiveScore}/100</span>
                            {h.delta !== null && (
                              <span
                                className={`text-[10.5px] font-mono font-black ${
                                  h.delta >= 0 ? "text-emerald-600" : "text-rose-600"
                                }`}
                              >
                                ({h.delta >= 0 ? `+${h.delta}` : h.delta})
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full rounded-full bg-[#0891b2]" style={{ width: `${h.effectiveScore}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Active Training Plan */}
                <div className="space-y-2">
                  <div className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4" />
                    <span>خطة التوصيات التدريبية المخصصة للموظف</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {selectedProfile.activeRecommendations.map((r) => (
                      <div
                        key={r.id}
                        className="rounded-xl bg-indigo-50/60 dark:bg-indigo-950/25 border border-indigo-200 dark:border-indigo-900 p-3 space-y-1"
                      >
                        <div className="text-xs font-black text-slate-900 dark:text-white">{r.title}</div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">{r.actionPlan}</p>
                        <div className="text-[10px] text-slate-500">الدليل: {r.evidenceBasis}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 3: HISTORICAL DRILLS COMPARISON                                 */}
      {/* =================================================================== */}
      {activeTab === "comparison" && canManage && readiness && (
        <div className="space-y-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#0891b2]" />
              <span>مقارنة تطور الجاهزية عبر الفرضيات السابقة</span>
            </h2>

            {readiness.drillTrendSeries.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500">
                ستظهر المقارنة الزمنية فور تحليل فرضيتين أو أكثر.
              </div>
            ) : (
              <div className="space-y-3">
                {readiness.drillTrendSeries.map((item, idx) => {
                  const prev = idx > 0 ? readiness.drillTrendSeries[idx - 1] : null;
                  const diff = prev ? Number((item.averageScore - prev.averageScore).toFixed(1)) : null;
                  return (
                    <div
                      key={item.drillId}
                      className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-[10.5px] font-mono font-black text-[#0891b2] ml-2">{item.drillCode}</span>
                          <span className="text-xs font-black text-slate-900 dark:text-white">{item.drillTitle}</span>
                          <span className="text-[11px] text-slate-500 mr-2">({item.drillDate})</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="text-slate-500">متوسط الاستجابة: {item.averageResponseSeconds}ث</span>
                          <span className="font-mono font-black text-[#0a2540] dark:text-cyan-300">
                            {item.averageScore}/100
                          </span>
                          {diff !== null && (
                            <span className={`font-mono font-black ${diff >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                              {diff >= 0 ? `+${diff}` : diff}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div className="h-full rounded-full bg-gradient-to-l from-cyan-500 to-[#0a2540]" style={{ width: `${item.averageScore}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Scenario Breakdown */}
          {readiness.scenarioBreakdown.length > 0 && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-3">
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white">جاهزية الإدارة حسب نوع السيناريو الأمني</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {readiness.scenarioBreakdown.map((sc) => (
                  <div
                    key={sc.scenarioType}
                    className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-3.5 space-y-1.5"
                  >
                    <div className="text-xs font-black text-slate-900 dark:text-white">{sc.labelAr}</div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">عدد الفرضيات: {sc.drillsCount}</span>
                      <span className="font-mono font-black text-[#0891b2]">{sc.averageScore}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* TAB 4: SMART EXECUTIVE REPORT FOR MANAGER & OWNER                   */}
      {/* =================================================================== */}
      {activeTab === "report" && canManage && readiness && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-[11px] font-black text-[#0891b2]">التقرير التنفيذي الذكي — RASEEN AI</div>
              <h2 className="text-lg font-black text-[#0a2540] dark:text-white">
                تقرير الجاهزية الأمنية الشامل — {readiness.organizationName || branding.organizationName}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-xl bg-[#0a2540] hover:bg-[#133b63] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer print:hidden"
            >
              <Printer className="w-4 h-4" />
              <span>طباعة / تصدير PDF</span>
            </button>
          </div>

          <div className={`rounded-2xl border p-4 ${readinessColors.bg} ${readinessColors.border}`}>
            <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
              {readiness.executiveReportAr}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Top Employees */}
            <div className="rounded-xl border border-slate-200 dark:border-[#184468] p-4 space-y-3">
              <div className="text-xs font-black text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                <span>أعلى الحراس والموظفين جاهزية</span>
              </div>
              {readiness.topEmployees.length === 0 ? (
                <div className="text-xs text-slate-500">لا توجد بيانات بعد.</div>
              ) : (
                <div className="space-y-2">
                  {readiness.topEmployees.map((emp, idx) => (
                    <div
                      key={emp.userId}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 dark:bg-[#06182c]"
                    >
                      <span className="font-bold text-slate-800 dark:text-white">
                        {idx + 1}. {emp.userName} <span className="text-slate-400">({emp.drillsCount} فرضيات)</span>
                      </span>
                      <span className="font-mono font-black text-emerald-600">{emp.averageScore}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Priority Training Cohort */}
            <div className="rounded-xl border border-slate-200 dark:border-[#184468] p-4 space-y-3">
              <div className="text-xs font-black text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <GraduationCap className="w-4 h-4" />
                <span>الأفراد ذوو أولوية الدعم التدريبي (بدون عقوبات)</span>
              </div>
              {readiness.employeesNeedingTraining.length === 0 ? (
                <div className="text-xs text-slate-500">جميع المشاركين ضمن مستويات الجاهزية العالية.</div>
              ) : (
                <div className="space-y-2">
                  {readiness.employeesNeedingTraining.map((emp) => (
                    <div
                      key={emp.userId}
                      className="p-2.5 rounded-lg bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900 space-y-0.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-slate-900 dark:text-white">{emp.userName}</span>
                        <span className="font-mono font-black text-amber-700">{emp.averageScore}%</span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        المحور المستهدف: {emp.weakestDimensionLabel} ({emp.weakestDimensionScore}%) · التوصية: {emp.primaryRecommendation}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Department Recommendations */}
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-2">
            <div className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
              <BookOpen className="w-4 h-4" />
              <span>التوصيات الاستراتيجية للإدارة</span>
            </div>
            <ul className="list-disc pr-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
              {readiness.departmentRecommendations.map((rec, i) => (
                <li key={i}>{rec}</li>
              ))}
            </ul>
          </div>

          {/* Governance Audit */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-3.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span>المحرك: {readiness.governanceAudit.engineVersion}</span>
            <span>مبني على أدلة موثقة فقط: نعم</span>
            <span>منع العقوبات التلقائية: مفعّل</span>
            <span>تقييمات معتمدة: {readiness.approvedReviewsCount} / {readiness.totalEvaluationsCount}</span>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 1: CREATE SECURITY DRILL                                      */}
      {/* =================================================================== */}
      {createOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl w-full max-w-3xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#0891b2]" />
                <span>إنشاء فرضية أمنية جديدة</span>
              </h3>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Curated Saudi Templates */}
            {(data?.templates || []).length > 0 && (
              <div className="space-y-1.5">
                <div className="text-[11px] font-black text-slate-600 dark:text-slate-300">قوالب فرضيات معتمدة (تعبئة فورية):</div>
                <div className="flex flex-wrap gap-1.5">
                  {data!.templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplateToForm(tpl)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        formScenario === tpl.scenarioType
                          ? "bg-[#0a2540] text-white border-[#0a2540]"
                          : "bg-slate-50 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-[#184468]"
                      }`}
                    >
                      {tpl.labelAr}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">عنوان الفرضية *</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">الموقع</label>
                <input
                  type="text"
                  value={formLocation}
                  onChange={(e) => setFormLocation(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">التاريخ</label>
                  <input
                    type="date"
                    value={formDate}
                    onChange={(e) => setFormDate(e.target.value)}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">الزمن المستهدف (ثانية)</label>
                  <input
                    type="number"
                    min={15}
                    max={900}
                    value={formTargetSec}
                    onChange={(e) => setFormTargetSec(Number(e.target.value || 90))}
                    className="w-full mt-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs font-mono"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">وصف السيناريو والأهداف</label>
                <textarea
                  rows={2}
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
              </div>
            </div>

            {/* Instructions Checklist */}
            <div className="space-y-2">
              <div className="text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>التعليمات والخطوات المطلوب قياس تنفيذها ({formInstructions.length})</span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {formInstructions.map((st, idx) => (
                  <div key={st.id} className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#06182c] text-xs">
                    <span className="truncate">{idx + 1}. {st.title}</span>
                    <button
                      type="button"
                      onClick={() => setFormInstructions((prev) => prev.filter((x) => x.id !== st.id))}
                      className="text-rose-500 hover:text-rose-700 cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newInstructionText}
                  onChange={(e) => setNewInstructionText(e.target.value)}
                  placeholder="أضف خطوة/تعليمة جديدة..."
                  className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newInstructionText.trim()) return;
                    setFormInstructions((prev) => [
                      ...prev,
                      { id: `step-${Date.now()}`, title: newInstructionText.trim(), mandatory: true },
                    ]);
                    setNewInstructionText("");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-xs font-bold cursor-pointer"
                >
                  إضافة
                </button>
              </div>
            </div>

            {/* Select Participating Guards / Employees */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-black text-slate-700 dark:text-slate-200">
                  المشاركون في الفرضية ({selectedEmployeeIds.length} محدد)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedEmployeeIds((prev) =>
                      prev.length === (data?.orgEmployees || []).length
                        ? []
                        : (data?.orgEmployees || []).map((e) => e.id)
                    )
                  }
                  className="text-[11px] font-bold text-[#0891b2] cursor-pointer"
                >
                  تحديد / إلغاء الكل
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                {(data?.orgEmployees || []).map((emp) => {
                  const selected = selectedEmployeeIds.includes(emp.id);
                  return (
                    <label
                      key={emp.id}
                      className={`flex items-center gap-2 px-2.5 py-2 rounded-xl border text-xs cursor-pointer ${
                        selected
                          ? "bg-cyan-50 dark:bg-cyan-950/40 border-[#0891b2] font-bold"
                          : "bg-slate-50 dark:bg-[#06182c] border-slate-200 dark:border-[#184468]"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) =>
                          setSelectedEmployeeIds((prev) =>
                            e.target.checked ? [...prev, emp.id] : prev.filter((id) => id !== emp.id)
                          )
                        }
                      />
                      <span className="truncate">{emp.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-slate-800">
              <select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as any)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs font-bold"
              >
                <option value="active">بدء الفرضية كفرضية جارية الآن</option>
                <option value="completed">تسجيلها مكتملة وتشغيل تحليل RASEEN AI فوراً</option>
                <option value="draft">حفظ كمسودة مجدولة</option>
              </select>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer">
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateDrill()}
                  className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-black cursor-pointer"
                >
                  حفظ وإنشاء الفرضية
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: PARTICIPANT DOCUMENTED EVIDENCE EDITOR                     */}
      {/* =================================================================== */}
      {evidenceModalDrill && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                  توثيق البيانات والأدلة الميدانية للمشاركين — {evidenceModalDrill.title}
                </h3>
                <p className="text-[11px] text-slate-500">
                  يعتمد محلل RASEEN AI حصراً على هذه البيانات الموثقة لحساب الدرجة من 100 وتقديم التوصيات التدريبية.
                </p>
              </div>
              <button type="button" onClick={() => setEvidenceModalDrill(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              {evidenceDraft.map((p, idx) => (
                <div
                  key={p.userId}
                  className="rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] p-3.5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {p.userName} <span className="text-slate-400 font-mono">({p.employeeCode})</span>
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={p.attended}
                        onChange={(e) => {
                          const next = [...evidenceDraft];
                          next[idx] = { ...p, attended: e.target.checked };
                          setEvidenceDraft(next);
                        }}
                      />
                      <span>حضر وشارك فعلياً</span>
                    </label>
                  </div>

                  {p.attended && (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="text-[10.5px] font-bold text-slate-500">
                            زمن الاستجابة الفعلي (ثانية · الهدف {evidenceModalDrill.targetResponseSeconds}ث)
                          </label>
                          <input
                            type="number"
                            min={1}
                            max={1800}
                            value={p.responseTimeSeconds}
                            onChange={(e) => {
                              const next = [...evidenceDraft];
                              next[idx] = { ...p, responseTimeSeconds: Number(e.target.value || 0) };
                              setEvidenceDraft(next);
                            }}
                            className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-slate-500">تقييم الانضباط الميداني الموثق (0-100)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={p.disciplineScoreInput}
                            onChange={(e) => {
                              const next = [...evidenceDraft];
                              next[idx] = { ...p, disciplineScoreInput: Number(e.target.value || 0) };
                              setEvidenceDraft(next);
                            }}
                            className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="text-[10.5px] font-bold text-slate-500">تقييم التواصل والتنسيق الموثق (0-100)</label>
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={p.communicationScoreInput}
                            onChange={(e) => {
                              const next = [...evidenceDraft];
                              next[idx] = { ...p, communicationScoreInput: Number(e.target.value || 0) };
                              setEvidenceDraft(next);
                            }}
                            className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs font-mono"
                          />
                        </div>
                      </div>

                      {evidenceModalDrill.instructions.length > 0 && (
                        <div className="space-y-1">
                          <div className="text-[10.5px] font-bold text-slate-500">التعليمات المنفّذة بدقة:</div>
                          <div className="flex flex-wrap gap-2">
                            {evidenceModalDrill.instructions.map((st: DrillInstructionStep) => {
                              const checked = p.completedStepIds.includes(st.id);
                              return (
                                <label
                                  key={st.id}
                                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] cursor-pointer ${
                                    checked
                                      ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 text-emerald-800 dark:text-emerald-200"
                                      : "bg-white dark:bg-[#081d33] border-slate-200 dark:border-slate-700"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={(e) => {
                                      const next = [...evidenceDraft];
                                      const nextSteps = e.target.checked
                                        ? [...p.completedStepIds, st.id]
                                        : p.completedStepIds.filter((id) => id !== st.id);
                                      next[idx] = { ...p, completedStepIds: nextSteps };
                                      setEvidenceDraft(next);
                                    }}
                                  />
                                  <span className="max-w-xs truncate">{st.title}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <input
                        type="text"
                        value={p.documentedNotes}
                        onChange={(e) => {
                          const next = [...evidenceDraft];
                          next[idx] = { ...p, documentedNotes: e.target.value };
                          setEvidenceDraft(next);
                        }}
                        placeholder="ملاحظات ميدانية موثقة من المشرف (اختياري)..."
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs"
                      />
                    </>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setEvidenceModalDrill(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveEvidenceAndAnalyze(false)}
                className="px-4 py-2 rounded-xl bg-[#0a2540] text-white text-xs font-black cursor-pointer"
              >
                حفظ الأدلة فقط
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveEvidenceAndAnalyze(true)}
                className="px-5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>إتمام الفرضية وتشغيل RASEEN AI تلقائياً</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: MANAGER REVIEW & APPROVAL GATE                             */}
      {/* =================================================================== */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-emerald-600" />
                <span>مراجعة واعتماد المدير — {reviewModal.analysis.userName}</span>
              </h3>
              <button type="button" onClick={() => setReviewModal(null)} className="p-1 rounded-lg hover:bg-slate-100 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-[#06182c] p-3 text-xs space-y-1">
              <div>
                الدرجة المحسوبة من RASEEN AI:{" "}
                <span className="font-mono font-black text-[#0891b2]">{reviewModal.analysis.totalScore}/100</span>
              </div>
              <div className="text-[11px] text-slate-500">
                تذكير الحوكمة: هذا التقييم تدريبي وتطويري فقط ولا يترتب عليه أي عقوبة أو إجراء إداري تلقائي.
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="radio"
                  checked={reviewMode === "approved"}
                  onChange={() => setReviewMode("approved")}
                />
                <span>اعتماد تقييم RASEEN AI كما هو ({reviewModal.analysis.totalScore}/100)</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="radio"
                  checked={reviewMode === "adjusted"}
                  onChange={() => setReviewMode("adjusted")}
                />
                <span>اعتماد مع تعديل الدرجة المرجعية بواسطة المدير</span>
              </label>
            </div>

            {reviewMode === "adjusted" && (
              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">الدرجة المعتمدة من المدير (0-100)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={reviewAdjustedScore}
                  onChange={(e) => setReviewAdjustedScore(e.target.value)}
                  className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs font-mono"
                />
              </div>
            )}

            <div>
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">ملاحظة وتوجيه المدير (اختياري)</label>
              <textarea
                rows={3}
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                placeholder="أضف ملاحظة توجيهية أو سبب التعديل..."
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveSingleReview()}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
              >
                حفظ واعتماد رسمياً
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
