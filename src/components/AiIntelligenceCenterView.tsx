import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BrainCircuit,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileCheck2,
  FileText,
  Flame,
  GraduationCap,
  ImagePlus,
  LayoutDashboard,
  Loader2,
  MessageSquareText,
  Printer,
  Radar,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Wrench,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  AI_CENTER_SERVICES,
  AI_TRAINER_TOPICS,
  CURATED_AI_TRAINER_SCENARIOS,
  SAFETY_EXPERT_QUICK_PROMPTS,
  SUPERVISOR_QUICK_QUESTIONS,
} from "../data/aiCenterData";
import {
  AiCenterOverviewResponse,
  AiCenterServiceId,
  AiEquipmentLabelScanResult,
  AiFormalReportResult,
  AiHazardAnalysisResult,
  AiHazardSeverityLevel,
  AiRiskPredictionResult,
  AiShiftCoverageResult,
  AiTrainerScenario,
} from "../types";

interface AiIntelligenceCenterViewProps {
  onBack: () => void;
}

const SERVICE_ICONS: Record<AiCenterServiceId, React.ElementType> = {
  intelligence_dashboard: LayoutDashboard,
  hazard_detector: Camera,
  report_writer: FileText,
  safety_expert: MessageSquareText,
  supervisor_advisor: UserCheck,
  risk_prediction: TrendingUp,
  equipment_monitor: Wrench,
  shift_assistant: CalendarClock,
  smart_trainer: GraduationCap,
};

function compressImageToDataUrl(file: File, maxDim = 1280): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("فشل قراءة ملف الصورة."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("تعذر معالجة الصورة المحددة."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function severityBadgeClass(sev: string) {
  if (sev === "حرج" || sev === "حرجة" || sev === "عاجل") {
    return "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30";
  }
  if (sev === "مرتفع" || sev === "مرتفعة") {
    return "bg-orange-50 dark:bg-orange-500/15 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-500/30";
  }
  if (sev === "متوسط" || sev === "متوسطة") {
    return "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30";
  }
  return "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30";
}

export const AiIntelligenceCenterView: React.FC<AiIntelligenceCenterViewProps> = ({
  onBack,
}) => {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const visibleServices = useMemo(
    () => AI_CENTER_SERVICES.filter((s) => !s.managerOnly || isManager),
    [isManager]
  );

  const [activeService, setActiveService] = useState<AiCenterServiceId>(
    isManager ? "intelligence_dashboard" : "hazard_detector"
  );

  useEffect(() => {
    const allowed = visibleServices.some((s) => s.id === activeService);
    if (!allowed) {
      setActiveService(isManager ? "intelligence_dashboard" : "hazard_detector");
    }
  }, [isManager, visibleServices, activeService]);

  const authHeaders = useMemo(
    () => ({
      "Content-Type": "application/json",
      "x-user-id": user?.id || "",
      "x-user-role": user?.role || "employee",
    }),
    [user?.id, user?.role]
  );

  // Overview live data
  const [overview, setOverview] = useState<AiCenterOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const fetchOverview = async () => {
    if (!user?.id) return;
    setLoadingOverview(true);
    setOverviewError(null);
    try {
      const res = await fetch("/api/ai-center/overview", { headers: authHeaders });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تحميل مؤشرات مركز الذكاء الاصطناعي");
      setOverview(data);
    } catch (err: any) {
      setOverviewError(err?.message || "حدث خطأ في الاتصال بالخادم");
    } finally {
      setLoadingOverview(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [user?.id, user?.role]);

  // ------------------------------------------------------------------
  // 1. Hazard Detector State
  // ------------------------------------------------------------------
  const hazardGalleryRef = useRef<HTMLInputElement | null>(null);
  const hazardCameraRef = useRef<HTMLInputElement | null>(null);
  const [hazardImage, setHazardImage] = useState<string>("");
  const [hazardLocationInput, setHazardLocationInput] = useState("");
  const [hazardNotesInput, setHazardNotesInput] = useState("");
  const [hazardAnalyzing, setHazardAnalyzing] = useState(false);
  const [hazardError, setHazardError] = useState<string | null>(null);
  const [hazardResult, setHazardResult] = useState<AiHazardAnalysisResult | null>(null);

  // Human Review fields before submitting incident report
  const [reviewTitle, setReviewTitle] = useState("");
  const [reviewCategory, setReviewCategory] = useState<AiHazardAnalysisResult["incidentCategory"]>("مخالفة سلامة");
  const [reviewSeverity, setReviewSeverity] = useState<AiHazardSeverityLevel>("متوسط");
  const [reviewLocation, setReviewLocation] = useState("");
  const [reviewAction, setReviewAction] = useState("");
  const [reviewNotes, setReviewNotes] = useState("");
  const [submittingHazard, setSubmittingHazard] = useState(false);
  const [hazardSubmittedMsg, setHazardSubmittedMsg] = useState<string | null>(null);

  const handleHazardImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setHazardError(null);
      setHazardSubmittedMsg(null);
      const dataUrl = await compressImageToDataUrl(file);
      setHazardImage(dataUrl);
      setHazardResult(null);
    } catch (err: any) {
      setHazardError(err?.message || "تعذر تحميل الصورة.");
    }
  };

  const handleAnalyzeHazard = async () => {
    if (!hazardImage) {
      setHazardError("يرجى التقاط أو رفع صورة للموقع أولاً.");
      return;
    }
    setHazardAnalyzing(true);
    setHazardError(null);
    setHazardSubmittedMsg(null);
    try {
      const res = await fetch("/api/ai-center/analyze-hazard", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          imageDataUrl: hazardImage,
          location: hazardLocationInput,
          notes: hazardNotesInput,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تحليل الصورة");
      const a: AiHazardAnalysisResult = data.analysis;
      setHazardResult(a);
      setReviewTitle(a.suggestedReportTitle || a.hazardTitle);
      setReviewCategory(a.incidentCategory || "مخالفة سلامة");
      setReviewSeverity(a.severityLevel || "متوسط");
      setReviewLocation(hazardLocationInput || a.recommendedLocationHint || "الموقع الميداني");
      setReviewAction((a.preventiveActions || []).join(" — "));
      setReviewNotes(a.suggestedReportNotes || a.summary);
    } catch (err: any) {
      setHazardError(err?.message || "تعذر إتمام تحليل الصورة.");
    } finally {
      setHazardAnalyzing(false);
    }
  };

  const handleSubmitHazardReport = async () => {
    if (!reviewTitle.trim() || !reviewLocation.trim()) {
      setHazardError("يرجى التأكد من تعبئة عنوان البلاغ والموقع قبل الإرسال للمشرف.");
      return;
    }
    setSubmittingHazard(true);
    setHazardError(null);
    try {
      const res = await fetch("/api/ai-center/submit-hazard-report", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          title: reviewTitle,
          category: reviewCategory,
          severityLevel: reviewSeverity,
          location: reviewLocation,
          actionTaken: reviewAction,
          notes: reviewNotes,
          aiSummary: hazardResult?.summary || "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر إرسال البلاغ");
      setHazardSubmittedMsg(data.message);
      fetchOverview();
    } catch (err: any) {
      setHazardError(err?.message || "تعذر إرسال البلاغ للمشرف.");
    } finally {
      setSubmittingHazard(false);
    }
  };

  // ------------------------------------------------------------------
  // 2. Smart Report Writer State
  // ------------------------------------------------------------------
  const [reportType, setReportType] = useState("تقرير حادث أمني / سلامة");
  const [reportLocation, setReportLocation] = useState("");
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [rawNotes, setRawNotes] = useState("");
  const [writingReport, setWritingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [formalReport, setFormalReport] = useState<AiFormalReportResult | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);

  const handleGenerateReport = async () => {
    if (rawNotes.trim().length < 6) {
      setReportError("يرجى إدخال الملاحظات المختصرة (6 أحرف على الأقل) لصياغة التقرير الرسمي.");
      return;
    }
    setWritingReport(true);
    setReportError(null);
    try {
      const res = await fetch("/api/ai-center/write-report", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          reportType,
          rawNotes,
          location: reportLocation,
          reporterName: user?.name || "",
          date: reportDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر إعداد التقرير");
      setFormalReport(data.report);
    } catch (err: any) {
      setReportError(err?.message || "تعذر صياغة التقرير الرسمي.");
    } finally {
      setWritingReport(false);
    }
  };

  const handleCopyReport = async () => {
    if (!formalReport) return;
    const formatted = [
      `العنوان: ${formalReport.reportTitle}`,
      `النوع: ${formalReport.reportType} | التاريخ: ${formalReport.formalDate} | الأهمية: ${formalReport.urgencyLevel}`,
      `معد التقرير: ${user?.name || ""} (${user?.employeeId || ""})`,
      reportLocation ? `الموقع: ${reportLocation}` : "",
      "",
      `الملخص التنفيذي:\n${formalReport.executiveSummary}`,
      "",
      `نص التقرير الرسمي:\n${formalReport.formalBody}`,
      "",
      `الإجراءات المتخذة:\n${formalReport.actionsTaken.map((a, i) => `${i + 1}. ${a}`).join("\n")}`,
      "",
      `التوصيات:\n${formalReport.recommendations.map((r, i) => `${i + 1}. ${r}`).join("\n")}`,
    ]
      .filter((x) => x !== "")
      .join("\n");
    await navigator.clipboard.writeText(formatted);
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
  };

  // ------------------------------------------------------------------
  // 3. Accredited Safety Expert Chat State
  // ------------------------------------------------------------------
  const [expertMessages, setExpertMessages] = useState<
    { id: string; role: "user" | "assistant"; text: string }[]
  >([
    {
      id: "exp-welcome",
      role: "assistant",
      text: "مرحباً بك في خدمة خبير الأمن والسلامة الذكي. يمكنك سؤالي عن طفايات الحريق، إجراءات الإخلاء، التعامل مع الحرائق الكهربائية أو الزيوت، وبروتوكولات السلامة والطوارئ (998 / 997).",
    },
  ]);
  const [expertInput, setExpertInput] = useState("");
  const [expertLoading, setExpertLoading] = useState(false);

  const sendExpertQuestion = async (textToSend?: string) => {
    const q = String(textToSend ?? expertInput).trim();
    if (!q || expertLoading) return;
    const nextHistory = [
      ...expertMessages,
      { id: `u-${Date.now()}`, role: "user" as const, text: q },
    ];
    setExpertMessages(nextHistory);
    setExpertInput("");
    setExpertLoading(true);
    try {
      const res = await fetch("/api/ai-center/safety-expert", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر الحصول على الإجابة");
      setExpertMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: data.reply },
      ]);
    } catch (err: any) {
      setExpertMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          text: `تنبيه: ${err?.message || "تعذر الاتصال بخبير السلامة حالياً."}`,
        },
      ]);
    } finally {
      setExpertLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // 4. Supervisor Smart Advisor (Manager-Only)
  // ------------------------------------------------------------------
  const [advisorQuery, setAdvisorQuery] = useState("");
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const [advisorAnswer, setAdvisorAnswer] = useState<string>("");
  const [advisorMeta, setAdvisorMeta] = useState<string>("");
  const [advisorError, setAdvisorError] = useState<string | null>(null);

  const runSupervisorAdvisor = async (opts: { question?: string; reportPeriod?: "daily" | "weekly" | "monthly" }) => {
    setAdvisorLoading(true);
    setAdvisorError(null);
    try {
      const res = await fetch("/api/ai-center/supervisor-advisor", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify(opts),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل استشارة المستشار الذكي");
      setAdvisorAnswer(data.reply);
      setAdvisorMeta(
        opts.reportPeriod
          ? `ملخص ${opts.reportPeriod === "daily" ? "يومي" : opts.reportPeriod === "weekly" ? "أسبوعي" : "شهري"} من البيانات الحية`
          : `إجابة استفسار: ${opts.question}`
      );
    } catch (err: any) {
      setAdvisorError(err?.message || "تعذر تحليل البيانات الحية.");
    } finally {
      setAdvisorLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // 5. Predictive Risk Engine (Manager-Only)
  // ------------------------------------------------------------------
  const [predictingRisks, setPredictingRisks] = useState(false);
  const [riskPrediction, setRiskPrediction] = useState<AiRiskPredictionResult | null>(null);
  const [riskPredError, setRiskPredError] = useState<string | null>(null);

  const handleRunRiskPrediction = async () => {
    setPredictingRisks(true);
    setRiskPredError(null);
    try {
      const res = await fetch("/api/ai-center/predict-risks", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر تشغيل محرك التنبؤ");
      setRiskPrediction(data.prediction);
    } catch (err: any) {
      setRiskPredError(err?.message || "فشل تشغيل تحليل التنبؤ بالمخاطر.");
    } finally {
      setPredictingRisks(false);
    }
  };

  // ------------------------------------------------------------------
  // 6. Smart Equipment Monitor
  // ------------------------------------------------------------------
  const eqGalleryRef = useRef<HTMLInputElement | null>(null);
  const eqCameraRef = useRef<HTMLInputElement | null>(null);
  const [eqImage, setEqImage] = useState("");
  const [eqLocationHint, setEqLocationHint] = useState("");
  const [eqNotesHint, setEqNotesHint] = useState("");
  const [eqScanning, setEqScanning] = useState(false);
  const [eqScanResult, setEqScanResult] = useState<AiEquipmentLabelScanResult | null>(null);
  const [eqScanError, setEqScanError] = useState<string | null>(null);
  const [eqFlagSubmitting, setEqFlagSubmitting] = useState(false);
  const [eqFlagSuccess, setEqFlagSuccess] = useState<string | null>(null);

  const handleEqImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      setEqScanError(null);
      setEqFlagSuccess(null);
      const dataUrl = await compressImageToDataUrl(file);
      setEqImage(dataUrl);
      setEqScanResult(null);
    } catch (err: any) {
      setEqScanError(err?.message || "فشل قراءة الصورة.");
    }
  };

  const handleScanEquipment = async () => {
    if (!eqImage) {
      setEqScanError("يرجى تصوير أو رفع صورة بطاقة الصلاحية أو عداد الضغط أولاً.");
      return;
    }
    setEqScanning(true);
    setEqScanError(null);
    setEqFlagSuccess(null);
    try {
      const res = await fetch("/api/ai-center/scan-equipment", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          imageDataUrl: eqImage,
          locationHint: eqLocationHint,
          notes: eqNotesHint,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر قراءة بيانات المعدة");
      setEqScanResult(data.scan);
    } catch (err: any) {
      setEqScanError(err?.message || "فشل فحص المعدة.");
    } finally {
      setEqScanning(false);
    }
  };

  const handleSubmitEquipmentFlag = async () => {
    if (!eqScanResult) return;
    setEqFlagSubmitting(true);
    setEqScanError(null);
    try {
      const res = await fetch("/api/ai-center/equipment-flag", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          equipmentType: eqScanResult.equipmentType || "طفاية حريق",
          serialNumber: eqScanResult.serialNumber,
          location: eqLocationHint || "الموقع الميداني",
          expiryDate: eqScanResult.expiryDate,
          pressureCondition: eqScanResult.pressureCondition,
          detectedStatus: eqScanResult.overallStatus,
          recommendedAction: eqScanResult.recommendedAction,
          aiNotes: eqScanResult.visibleIssues?.join(" | "),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل رفع التنبيه");
      setEqFlagSuccess(data.message);
      fetchOverview();
    } catch (err: any) {
      setEqScanError(err?.message || "تعذر رفع تنبيه الصيانة.");
    } finally {
      setEqFlagSubmitting(false);
    }
  };

  const handleDecideEquipmentFlag = async (
    flagId: string,
    status: "approved" | "resolved" | "dismissed"
  ) => {
    try {
      const res = await fetch(`/api/ai-center/equipment-flags/${flagId}`, {
        method: "PATCH",
        headers: authHeaders,
        body: JSON.stringify({ status }),
      });
      if (res.ok) fetchOverview();
    } catch {
      //
    }
  };

  // ------------------------------------------------------------------
  // 7. Shift Advisor (Manager-Only, Read-Only)
  // ------------------------------------------------------------------
  const [shiftFocusNote, setShiftFocusNote] = useState("");
  const [shiftLoading, setShiftLoading] = useState(false);
  const [shiftResult, setShiftResult] = useState<AiShiftCoverageResult | null>(null);
  const [shiftError, setShiftError] = useState<string | null>(null);

  const handleAnalyzeShifts = async () => {
    setShiftLoading(true);
    setShiftError(null);
    try {
      const res = await fetch("/api/ai-center/shift-advisor", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ focusNote: shiftFocusNote }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل تحليل الورديات");
      setShiftResult(data.result);
    } catch (err: any) {
      setShiftError(err?.message || "تعذر تحليل تغطية الورديات.");
    } finally {
      setShiftLoading(false);
    }
  };

  // ------------------------------------------------------------------
  // 8. Smart Interactive Trainer
  // ------------------------------------------------------------------
  const [trainerTopic, setTrainerTopic] = useState(AI_TRAINER_TOPICS[0].id);
  const [trainerDifficulty, setTrainerDifficulty] = useState<"أساسي" | "متوسط" | "متقدم">("متوسط");
  const [trainerLoading, setTrainerLoading] = useState(false);
  const [activeScenario, setActiveScenario] = useState<AiTrainerScenario | null>(
    CURATED_AI_TRAINER_SCENARIOS[AI_TRAINER_TOPICS[0].id]
  );
  const [trainerAnswers, setTrainerAnswers] = useState<Record<number, number>>({});
  const [trainerSubmitting, setTrainerSubmitting] = useState(false);
  const [trainerFeedback, setTrainerFeedback] = useState<{
    message: string;
    score: number;
    passed: boolean;
    details: { questionId: string; isCorrect: boolean; correctIndex: number; explanation: string }[];
  } | null>(null);

  const handleGenerateTrainingScenario = async () => {
    setTrainerLoading(true);
    setTrainerFeedback(null);
    setTrainerAnswers({});
    try {
      const res = await fetch("/api/ai-center/trainer/generate", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ topic: trainerTopic, difficulty: trainerDifficulty }),
      });
      const data = await res.json();
      if (data.scenario) {
        setActiveScenario(data.scenario);
      } else {
        const fb =
          CURATED_AI_TRAINER_SCENARIOS[trainerTopic] || CURATED_AI_TRAINER_SCENARIOS.default;
        setActiveScenario({ ...fb, difficulty: trainerDifficulty });
      }
    } catch {
      const fb =
        CURATED_AI_TRAINER_SCENARIOS[trainerTopic] || CURATED_AI_TRAINER_SCENARIOS.default;
      setActiveScenario({ ...fb, difficulty: trainerDifficulty });
    } finally {
      setTrainerLoading(false);
    }
  };

  const handleSubmitTrainer = async () => {
    if (!activeScenario) return;
    const answersArr = activeScenario.questions.map((_, idx) => trainerAnswers[idx]);
    if (answersArr.some((a) => typeof a !== "number")) return;

    setTrainerSubmitting(true);
    try {
      const res = await fetch("/api/ai-center/trainer/submit", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          topic: activeScenario.topic,
          scenarioTitle: activeScenario.title,
          questions: activeScenario.questions,
          answers: answersArr,
          source: activeScenario.source,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setTrainerFeedback({
          message: data.message,
          score: data.record.score,
          passed: data.record.passed,
          details: data.feedback || [],
        });
        fetchOverview();
      }
    } finally {
      setTrainerSubmitting(false);
    }
  };

  const highRiskCount = overview?.highRiskAlerts?.length || 0;

  return (
    <div
      className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 min-h-full transition-colors print:bg-white print:text-slate-900"
      dir="rtl"
    >
      {/* Header Banner */}
      <div className="print:hidden bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white rounded-2xl p-5 sm:p-6 shadow-sm border-b-2 border-cyan-400/50">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
                <BrainCircuit className="w-6 h-6 text-cyan-300" />
              </div>
              <div>
                <h1 className="text-lg sm:text-xl font-black tracking-tight">
                  مركز الذكاء الاصطناعي للأمن والسلامة
                </h1>
                <p className="text-[11px] font-mono text-cyan-200/90" dir="ltr">
                  AI Security &amp; Safety Intelligence Center
                </p>
              </div>
            </div>
            <p className="text-xs sm:text-sm text-cyan-100/90 max-w-3xl leading-relaxed">
              منصة ذكاء اصطناعي مساعدة لتحليل المخاطر بالصور، صياغة التقارير الرسمية، الاستشارات الأمنية، متابعة المعدات، التدريب التفاعلي، ودعم قرارات المشرف.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px]">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/10 border border-white/15 font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
                جميع المخرجات استرشادية وتتطلب مراجعة واعتماد المشرف
              </span>
              {highRiskCount > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-rose-500/20 border border-rose-400/40 text-rose-100 font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />
                  <span className="font-mono tabular-nums">{highRiskCount}</span> تنبيهات مخاطر تستدعي المتابعة
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-center">
            <button
              onClick={fetchOverview}
              disabled={loadingOverview}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold border border-white/20 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? "animate-spin" : ""}`} />
              تحديث المؤشرات
            </button>
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              العودة للرئيسية
            </button>
          </div>
        </div>
      </div>

      {/* High-Risk Alert Strip (when active) */}
      {overview && overview.highRiskAlerts.length > 0 && (
        <div className="print:hidden bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-rose-900 dark:text-rose-200">
                تنبيه مخاطر مرتفعة نشط: {overview.highRiskAlerts[0].title}
              </p>
              <p className="text-rose-700 dark:text-rose-300 mt-0.5">
                الموقع: {overview.highRiskAlerts[0].location} — {overview.highRiskAlerts[0].detail}
              </p>
            </div>
          </div>
          {isManager && (
            <button
              onClick={() => setActiveService("risk_prediction")}
              className="text-xs font-bold text-rose-700 dark:text-rose-300 hover:underline shrink-0 self-end sm:self-center cursor-pointer"
            >
              عرض تحليل التنبؤ بالمخاطر
            </button>
          )}
        </div>
      )}

      {/* Service Navigation Grid (9 modules for Manager / 5 modules for Employee) */}
      <div className="print:hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {visibleServices.map((svc) => {
          const Icon = SERVICE_ICONS[svc.id];
          const isActive = activeService === svc.id;
          return (
            <button
              key={svc.id}
              onClick={() => setActiveService(svc.id)}
              className={`group text-right rounded-2xl border transition-all overflow-hidden flex items-stretch cursor-pointer ${
                isActive
                  ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/60 shadow-md ring-2 ring-cyan-400/40"
                  : "bg-white dark:bg-[#081d33] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-cyan-500/25 hover:border-[#0891b2] dark:hover:border-cyan-400/60 shadow-xs"
              }`}
            >
              <div className="w-24 sm:w-28 shrink-0 bg-slate-900 relative overflow-hidden">
                <img
                  src={svc.image}
                  alt={svc.title}
                  className="w-full h-full object-cover opacity-90 group-hover:scale-105 transition-transform duration-300"
                />
              </div>
              <div className="p-3 flex-1 min-w-0 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span
                      className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border ${
                        isActive
                          ? "bg-cyan-500/20 text-cyan-300 border-cyan-400/40"
                          : svc.managerOnly
                          ? "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                          : "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30"
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {svc.shortTag}
                    </span>
                  </div>
                  <h3 className="text-xs sm:text-sm font-black leading-snug">{svc.title}</h3>
                  <p
                    className={`text-[11px] mt-1 line-clamp-2 leading-relaxed ${
                      isActive ? "text-cyan-100/90" : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {svc.description}
                  </p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* ================================================================= */}
      {/* MODULE 9: INTELLIGENCE DASHBOARD (MANAGER ONLY)                   */}
      {/* ================================================================= */}
      {activeService === "intelligence_dashboard" && isManager && (
        <div className="space-y-4">
          {overviewError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
              {overviewError}
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                البلاغات المفتوحة / المغلقة
              </p>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-black text-rose-600 dark:text-rose-400">
                  {overview?.kpis.openIncidents ?? 0}
                </span>
                <span className="text-xs text-slate-400">/</span>
                <span className="text-lg font-bold text-emerald-700 dark:text-emerald-400">
                  {overview?.kpis.closedIncidents ?? 0} مغلق
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                مستوى المخاطر العالية
              </p>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-black text-amber-600 dark:text-amber-400">
                  {overview?.kpis.highOrCriticalRisks ?? 0}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  من إجمالي {overview?.kpis.totalRisks ?? 0} خطر
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                إنجاز الجولات التفتيشية
              </p>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-black text-[#0891b2] dark:text-cyan-400">
                  {overview?.kpis.completedTours ?? 0}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  من {overview?.kpis.totalTours ?? 0} جولة
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
              <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                تغطية الورديات النشطة
              </p>
              <div className="mt-2 flex items-baseline gap-2 font-mono tabular-nums">
                <span className="text-2xl font-black text-slate-900 dark:text-white">
                  {overview?.kpis.shiftCoveragePercent ?? 0}%
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ({overview?.kpis.scheduledEmployeesCount ?? 0}/{overview?.kpis.activeEmployeesCount ?? 0})
                </span>
              </div>
            </div>
          </div>

          {/* Secondary Operational Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-slate-800 dark:text-white">
                  جاهزية المعدات والصيانة
                </h4>
                <Wrench className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-600 dark:text-slate-300">الطفايات الموثقة</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {overview?.kpis.totalFireExtinguishers ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">تنبيهات معدات تحتاج متابعة</span>
                <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                  {overview?.kpis.equipmentAlertsCount ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">بلاغات فحص AI بانتظار المراجعة</span>
                <span className="font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400">
                  {overview?.kpis.pendingEquipmentFlags ?? 0}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-slate-800 dark:text-white">
                  نتائج التدريب التوعوي
                </h4>
                <GraduationCap className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-600 dark:text-slate-300">اجتياز دليل الطفايات</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                  {overview?.kpis.fireTrainingPassRate ?? 0}%
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">إكمال الإسعافات الأولية</span>
                <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                  {overview?.kpis.firstAidCompletionRate ?? 0}%
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">متوسط درجات المدرب الذكي</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {overview?.kpis.aiTrainingAverageScore !== null &&
                  overview?.kpis.aiTrainingAverageScore !== undefined
                    ? `${overview.kpis.aiTrainingAverageScore}%`
                    : "لا توجد جلسات"}
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 space-y-2 shadow-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-slate-800 dark:text-white">
                  اعتمادات المشرف المعلقة
                </h4>
                <ClipboardCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <div className="flex items-center justify-between text-xs pt-1">
                <span className="text-slate-600 dark:text-slate-300">طلبات الاستئذان المعلقة</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {overview?.kpis.pendingLeaveRequests ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">طلبات تعديل البصمة المعلقة</span>
                <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white">
                  {overview?.kpis.pendingFingerprintRequests ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300">فجوات أو تعارضات الورديات</span>
                <span className="font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                  {overview?.shiftPreview?.conflictsCount ?? 0}
                </span>
              </div>
            </div>
          </div>

          {/* Alerts & Quick Strategic Actions */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-2.5">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  تنبيهات المخاطر والأولويات الحية
                </h4>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                  {overview?.highRiskAlerts.length ?? 0} عنصر
                </span>
              </div>
              {overview && overview.highRiskAlerts.length > 0 ? (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {overview.highRiskAlerts.map((alert) => (
                    <div
                      key={alert.id}
                      className="p-3 rounded-lg border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] flex items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5 text-xs">
                        <p className="font-bold text-slate-900 dark:text-white">{alert.title}</p>
                        <p className="text-slate-600 dark:text-slate-300">
                          {alert.location} • {alert.source}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400">{alert.detail}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${severityBadgeClass(
                          alert.severity
                        )}`}
                      >
                        {alert.severity}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
                  لا توجد تنبيهات مخاطر عالية مفتوحة حالياً.
                </p>
              )}
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-2.5">
                <h4 className="text-sm font-black text-slate-900 dark:text-white">
                  أدوات القرار الاستراتيجي للمشرف
                </h4>
                <Sparkles className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                استعن بمحركات الذكاء الاصطناعي المربوطة ببيانات المنظومة لإعداد الملخصات التنفيذية، استشراف المخاطر، أو مراجعة توازن الورديات دون أي تعديل تلقائي:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  onClick={() => {
                    setActiveService("supervisor_advisor");
                    runSupervisorAdvisor({ reportPeriod: "daily" });
                  }}
                  className="p-3 rounded-xl border border-cyan-200 dark:border-cyan-500/30 bg-cyan-50/70 dark:bg-cyan-500/10 hover:bg-cyan-100 dark:hover:bg-cyan-500/20 text-right transition-colors cursor-pointer"
                >
                  <p className="text-xs font-black text-[#0891b2] dark:text-cyan-300">
                    توليد الملخص اليومي فوراً
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    تقرير حالة المنشأة والبلاغات والمعدات
                  </p>
                </button>
                <button
                  onClick={() => {
                    setActiveService("risk_prediction");
                    handleRunRiskPrediction();
                  }}
                  className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-right transition-colors cursor-pointer"
                >
                  <p className="text-xs font-black text-amber-900 dark:text-amber-300">
                    تشغيل التنبؤ بالمخاطر
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    كشف النقاط الساخنة والتوصيات الوقائية
                  </p>
                </button>
                <button
                  onClick={() => {
                    setActiveService("shift_assistant");
                    handleAnalyzeShifts();
                  }}
                  className="p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] text-right transition-colors cursor-pointer"
                >
                  <p className="text-xs font-black text-slate-900 dark:text-white">فحص تغطية الورديات</p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    مقترحات قراءة فقط لاكتشاف الفجوات
                  </p>
                </button>
                <button
                  onClick={() => setActiveService("equipment_monitor")}
                  className="p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] text-right transition-colors cursor-pointer"
                >
                  <p className="text-xs font-black text-slate-900 dark:text-white">
                    مراجعة تنبيهات المعدات
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    اعتماد أو إغلاق بلاغات فحص الطفايات
                  </p>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 1: AI HAZARD DETECTOR                                      */}
      {/* ================================================================= */}
      {activeService === "hazard_detector" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-[#163d61] pb-3">
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                كاشف المخاطر بالذكاء الاصطناعي
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                التقط صورة مباشرة من الموقع أو ارفع صورة لتحليل المخاطر المحتملة واقتراح الإجراءات الوقائية.
              </p>
            </div>

            <input
              ref={hazardCameraRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleHazardImagePick}
              className="hidden"
            />
            <input
              ref={hazardGalleryRef}
              type="file"
              accept="image/*"
              onChange={handleHazardImagePick}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => hazardCameraRef.current?.click()}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0a2540] hover:bg-[#08223d] dark:bg-[#0b2540] dark:hover:bg-[#123960] border border-cyan-500/30 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                <Camera className="w-4 h-4 text-cyan-300" />
                تصوير الموقع الآن
              </button>
              <button
                onClick={() => hazardGalleryRef.current?.click()}
                className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-slate-100 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-100 text-xs font-bold border border-[#cadce9] dark:border-[#163d61] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                رفع صورة من الجهاز
              </button>
            </div>

            {hazardImage ? (
              <div className="relative rounded-xl overflow-hidden border border-[#cadce9] dark:border-[#163d61] bg-slate-950">
                <img
                  src={hazardImage}
                  alt="صورة الموقع قيد الفحص"
                  className="w-full max-h-64 object-contain mx-auto"
                />
              </div>
            ) : (
              <div className="rounded-xl border-2 border-dashed border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#06182c] p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                لم يتم اختيار صورة بعد — استخدم التصوير المباشر أو اختر صورة من ملفاتك.
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الموقع الدقيق (اختياري)
                </label>
                <input
                  type="text"
                  value={hazardLocationInput}
                  onChange={(e) => setHazardLocationInput(e.target.value)}
                  placeholder="مثال: ممر الطوارئ بالدور الثاني / غرفة المحولات"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ملاحظات ميدانية إضافية (اختياري)
                </label>
                <textarea
                  rows={2}
                  value={hazardNotesInput}
                  onChange={(e) => setHazardNotesInput(e.target.value)}
                  placeholder="صف ما لاحظته في الموقع لمساعدة التحليل..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>
            </div>

            {hazardError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
                {hazardError}
              </div>
            )}

            <button
              onClick={handleAnalyzeHazard}
              disabled={hazardAnalyzing || !hazardImage}
              className="w-full py-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              {hazardAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  جاري تحليل الصورة بالذكاء الاصطناعي...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  تحليل المخاطر بالذكاء الاصطناعي
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-[#163d61] pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  نتيجة الفحص والمراجعة البشرية
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  لا يُرسل البلاغ تلقائياً — راجع التقدير وعدّل البيانات ثم اعتمد الإرسال للمشرف.
                </p>
              </div>
              {hazardResult && (
                <span
                  className={`px-2.5 py-1 rounded-md border text-xs font-black ${severityBadgeClass(
                    hazardResult.severityLevel
                  )}`}
                >
                  درجة الخطورة: {hazardResult.severityLevel}
                </span>
              )}
            </div>

            {!hazardResult ? (
              <div className="py-16 text-center space-y-2">
                <Radar className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">بانتظار تحليل الصورة</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  سيقوم النظام بتحديد نوع الخطر، درجة الخطورة المقترحة، والأدلة المرئية، ثم يتيح لك مراجعة البلاغ وتعديله قبل رفعه للمشرف.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {(hazardResult.severityLevel === "مرتفع" ||
                  hazardResult.severityLevel === "حرج" ||
                  hazardResult.immediateActionRequired) && (
                  <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 flex items-start gap-2.5">
                    <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="text-xs">
                      <p className="font-black text-rose-900 dark:text-rose-200">
                        تحذير مخاطر مرتفعة: يتطلب هذا الموقف إجراءً وقائياً فورياً وإبلاغ المشرف!
                      </p>
                      <p className="text-rose-700 dark:text-rose-300 mt-0.5">{hazardResult.summary}</p>
                    </div>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#0891b2] dark:text-cyan-300">
                      {hazardResult.hazardTitle} ({hazardResult.hazardType})
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      نسبة التقدير: {hazardResult.confidenceScore}%
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    {hazardResult.summary}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div>
                      <p className="text-xs font-bold text-slate-800 dark:text-white mb-1">
                        الملاحظات المرصودة:
                      </p>
                      <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc list-inside">
                        {hazardResult.evidenceObserved.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 mb-1">
                        التوصيات الوقائية:
                      </p>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc list-inside">
                        {hazardResult.preventiveActions.map((act, idx) => (
                          <li key={idx}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Human Review Form Before Creating Incident */}
                <div className="border border-cyan-200 dark:border-cyan-500/30 bg-cyan-50/40 dark:bg-cyan-500/10 rounded-xl p-4 space-y-3">
                  <h4 className="text-xs font-black text-[#0891b2] dark:text-cyan-300 flex items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4" />
                    مراجعة الموظف قبل إرسال البلاغ للمشرف
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        عنوان البلاغ النهائي
                      </label>
                      <input
                        type="text"
                        value={reviewTitle}
                        onChange={(e) => setReviewTitle(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#06182c] rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        التصنيف
                      </label>
                      <select
                        value={reviewCategory}
                        onChange={(e) =>
                          setReviewCategory(e.target.value as AiHazardAnalysisResult["incidentCategory"])
                        }
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#06182c] rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      >
                        <option value="مخالفة سلامة">مخالفة سلامة</option>
                        <option value="حريق">حريق</option>
                        <option value="تسرب">تسرب</option>
                        <option value="عطل فني">عطل فني</option>
                        <option value="أمني">أمني</option>
                        <option value="إصابة">إصابة</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        درجة الخطورة المعتمدة
                      </label>
                      <select
                        value={reviewSeverity}
                        onChange={(e) => setReviewSeverity(e.target.value as AiHazardSeverityLevel)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#06182c] rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      >
                        <option value="منخفض">منخفض</option>
                        <option value="متوسط">متوسط</option>
                        <option value="مرتفع">مرتفع</option>
                        <option value="حرج">حرج</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        الموقع
                      </label>
                      <input
                        type="text"
                        value={reviewLocation}
                        onChange={(e) => setReviewLocation(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#06182c] rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        الإجراء الوقائي المتخذ / المقترح
                      </label>
                      <input
                        type="text"
                        value={reviewAction}
                        onChange={(e) => setReviewAction(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#06182c] rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                        تفاصيل البلاغ المراجعة
                      </label>
                      <textarea
                        rows={2}
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-white dark:bg-[#06182c] rounded-lg border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                      />
                    </div>
                  </div>

                  {hazardSubmittedMsg && (
                    <div className="p-3 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-500/40 text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300 shrink-0" />
                      <span>{hazardSubmittedMsg}</span>
                    </div>
                  )}

                  <button
                    onClick={handleSubmitHazardReport}
                    disabled={submittingHazard}
                    className="w-full py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
                  >
                    {submittingHazard ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    اعتماد المراجعة وإرسال البلاغ للمشرف
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 2: SMART OFFICIAL REPORT WRITER                            */}
      {/* ================================================================= */}
      {activeService === "report_writer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="print:hidden lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-[#163d61] pb-3">
              <h2 className="text-base font-black text-slate-900 dark:text-white">كاتب التقارير الذكي</h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                حوّل ملاحظاتك السريعة إلى تقرير رسمي منضبط إملائياً مع توصيات وإجراءات واضحة.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  نوع التقرير
                </label>
                <select
                  value={reportType}
                  onChange={(e) => setReportType(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                >
                  <option value="تقرير حادث أمني / سلامة">تقرير حادث أمني / سلامة</option>
                  <option value="تقرير رصد مخالفة">تقرير رصد مخالفة</option>
                  <option value="تقرير جولة تفتيشية">تقرير جولة تفتيشية</option>
                  <option value="تقرير تسليم واستلام وردية">تقرير تسليم واستلام وردية</option>
                  <option value="مذكرة رفع ملاحظة وقائية">مذكرة رفع ملاحظة وقائية</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    الموقع
                  </label>
                  <input
                    type="text"
                    value={reportLocation}
                    onChange={(e) => setReportLocation(e.target.value)}
                    placeholder="البوابة الرئيسية / الدور الأول"
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={reportDate}
                    onChange={(e) => setReportDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الملاحظات المختصرة (اكتبها بطريقتك حتى لو مختصرة)
                </label>
                <textarea
                  rows={5}
                  value={rawNotes}
                  onChange={(e) => setRawNotes(e.target.value)}
                  placeholder="مثال: الساعه 10 صباحا شفنا مويه تتسرب من المكيف عند ممر المراجعين وحطينا لوحة تحذير وبلغنا الصيانة بس باقي ما جو..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 leading-relaxed focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>
            </div>

            {reportError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
                {reportError}
              </div>
            )}

            <button
              onClick={handleGenerateReport}
              disabled={writingReport}
              className="w-full py-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
            >
              {writingReport ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  جاري الصياغة الرسمية والتدقيق الإملائي...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  صياغة التقرير الرسمي وتصحيح الأخطاء
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-6 space-y-4 shadow-xs print:bg-white print:text-slate-900 print:border-none print:shadow-none">
            <div className="print:hidden flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-[#163d61] pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                معاينة التقرير الرسمي
              </h3>
              {formalReport && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopyReport}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-100 text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedReport ? "تم النسخ" : "نسخ التقرير"}
                  </button>
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    طباعة التقرير
                  </button>
                </div>
              )}
            </div>

            {!formalReport ? (
              <div className="py-16 text-center space-y-2">
                <FileText className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  سيظهر التقرير الرسمي المنسق هنا
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  أدخل ملاحظاتك الميدانية المختصرة وسيقوم النظام بتدقيقها إملائياً وصياغتها بأسلوب إداري رسمي جاهز للنسخ أو الطباعة.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b-2 border-[#0891b2] pb-3 flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-400">
                      منظومة الأمن والسلامة
                    </p>
                    <h4 className="text-lg font-black text-slate-900 dark:text-white print:text-slate-900 mt-0.5">
                      {formalReport.reportTitle}
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-600 mt-1">
                      {formalReport.reportType} • الموقع: {reportLocation || "مقر المنشأة"} • التاريخ:{" "}
                      <span className="font-mono">{formalReport.formalDate}</span>
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded border text-xs font-bold shrink-0 ${severityBadgeClass(
                      formalReport.urgencyLevel
                    )}`}
                  >
                    الأهمية: {formalReport.urgencyLevel}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] print:bg-slate-50 print:border-slate-200">
                  <p className="text-xs font-black text-slate-800 dark:text-white print:text-slate-900 mb-1">
                    الملخص التنفيذي
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 print:text-slate-800 leading-relaxed">
                    {formalReport.executiveSummary}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <p className="text-xs font-black text-slate-800 dark:text-white print:text-slate-900">
                    تفاصيل التقرير الرسمي
                  </p>
                  <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 print:text-slate-900 leading-7 whitespace-pre-line">
                    {formalReport.formalBody}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] print:border-slate-200">
                    <p className="text-xs font-black text-slate-800 dark:text-white print:text-slate-900 mb-1.5">
                      الإجراءات المتخذة
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 print:text-slate-800 list-disc list-inside">
                      {formalReport.actionsTaken.map((a, idx) => (
                        <li key={idx}>{a}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-500/30 bg-cyan-50/40 dark:bg-cyan-500/10 print:border-slate-200 print:bg-slate-50">
                    <p className="text-xs font-black text-[#0891b2] dark:text-cyan-300 print:text-slate-900 mb-1.5">
                      التوصيات المقترحة
                    </p>
                    <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 print:text-slate-800 list-disc list-inside">
                      {formalReport.recommendations.map((r, idx) => (
                        <li key={idx}>{r}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="print:hidden p-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-[11px] text-slate-600 dark:text-slate-300">
                  <strong>ملحوظة التدقيق اللغوي:</strong> {formalReport.spellingCorrectionsNote}
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-[#163d61] flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 print:text-slate-700">
                  <span>معد التقرير: {user?.name} ({user?.employeeId})</span>
                  <span>اعتماد مشرف الأمن والسلامة: ________________</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 3: ACCREDITED SAFETY & SECURITY EXPERT                     */}
      {/* ================================================================= */}
      {activeService === "safety_expert" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-100 dark:border-[#163d61] pb-3">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                خبير الأمن والسلامة الذكي
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                إجابات فورية مستندة إلى إرشادات الدفاع المدني (998)، الهلال الأحمر (997)، وأدلة الطفايات والإخلاء.
              </p>
            </div>
            <button
              onClick={() =>
                setExpertMessages([
                  {
                    id: "exp-reset",
                    role: "assistant",
                    text: "تم بدء جلسة استشارة جديدة. تفضل بطرح سؤالك حول إجراءات الأمن أو السلامة.",
                  },
                ])
              }
              className="text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer self-start transition-colors"
            >
              محادثة جديدة
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {SAFETY_EXPERT_QUICK_PROMPTS.map((qp) => (
              <button
                key={qp}
                onClick={() => sendExpertQuestion(qp)}
                className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 transition-colors cursor-pointer"
              >
                {qp}
              </button>
            ))}
          </div>

          <div className="h-96 overflow-y-auto bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-3">
            {expertMessages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === "user" ? "justify-start" : "justify-end"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-line ${
                    msg.role === "user"
                      ? "bg-[#0a2540] dark:bg-[#0891b2] text-white"
                      : "bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] text-slate-800 dark:text-slate-100 shadow-xs"
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            ))}
            {expertLoading && (
              <div className="flex justify-end">
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] rounded-2xl px-4 py-3 text-xs text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin text-[#0891b2] dark:text-cyan-400" />
                  جاري مراجعة الأدلة المعتمدة وصياغة الإجابة...
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={expertInput}
              onChange={(e) => setExpertInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") sendExpertQuestion();
              }}
              placeholder="اكتب استفسارك حول الطفايات، الإخلاء، الحرائق، أو التعامل مع الطوارئ..."
              className="flex-1 px-4 py-3 text-xs sm:text-sm rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <button
              onClick={() => sendExpertQuestion()}
              disabled={expertLoading || !expertInput.trim()}
              className="px-5 py-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Send className="w-4 h-4" />
              إرسال
            </button>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 4: SUPERVISOR SMART ADVISOR (MANAGER-ONLY)                 */}
      {/* ================================================================= */}
      {activeService === "supervisor_advisor" && isManager && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-[#163d61] pb-3">
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                المستشار الذكي للمشرف
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                مربوط مباشرة بقاعدة بيانات المنظومة الحية للإجابة على أسئلة الإشراف وإصدار الملخصات الدورية.
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-black text-slate-800 dark:text-white">
                إعداد ملخصات تنفيذية فورية:
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  onClick={() => runSupervisorAdvisor({ reportPeriod: "daily" })}
                  disabled={advisorLoading}
                  className="py-2.5 px-2 rounded-xl bg-[#0a2540] hover:bg-[#08223d] dark:bg-[#0b2540] dark:hover:bg-[#123960] border border-cyan-500/30 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  ملخص يومي
                </button>
                <button
                  onClick={() => runSupervisorAdvisor({ reportPeriod: "weekly" })}
                  disabled={advisorLoading}
                  className="py-2.5 px-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  ملخص أسبوعي
                </button>
                <button
                  onClick={() => runSupervisorAdvisor({ reportPeriod: "monthly" })}
                  disabled={advisorLoading}
                  className="py-2.5 px-2 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 text-xs font-black cursor-pointer transition-colors"
                >
                  ملخص شهري
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-black text-slate-800 dark:text-white">
                استفسارات شائعة للمشرف:
              </p>
              <div className="space-y-1.5">
                {SUPERVISOR_QUICK_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    onClick={() => runSupervisorAdvisor({ question: q })}
                    disabled={advisorLoading}
                    className="w-full text-right text-xs font-semibold p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400 text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] space-y-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                سؤال مخصص من بيانات المنظومة:
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={advisorQuery}
                  onChange={(e) => setAdvisorQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && advisorQuery.trim()) {
                      runSupervisorAdvisor({ question: advisorQuery });
                    }
                  }}
                  placeholder="اسأل عن البلاغات، الورديات، المخاطر، أو أداء الفريق..."
                  className="flex-1 px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
                <button
                  onClick={() => runSupervisorAdvisor({ question: advisorQuery })}
                  disabled={advisorLoading || !advisorQuery.trim()}
                  className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer disabled:opacity-50 transition-colors"
                >
                  تحليل
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-3 shadow-xs">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-[#163d61] pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  التحليل والتوجيه التنفيذي
                </h3>
                {advisorMeta && (
                  <p className="text-xs text-[#0891b2] dark:text-cyan-400 font-bold mt-0.5">
                    {advisorMeta}
                  </p>
                )}
              </div>
              {advisorAnswer && (
                <button
                  onClick={() => navigator.clipboard.writeText(advisorAnswer)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                  نسخ
                </button>
              )}
            </div>

            {advisorError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
                {advisorError}
              </div>
            )}

            {advisorLoading ? (
              <div className="py-20 text-center space-y-2">
                <Loader2 className="w-8 h-8 animate-spin text-[#0891b2] dark:text-cyan-400 mx-auto" />
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  جاري قراءة سجلات البلاغات والمخاطر والورديات والتدريب وإعداد الرد...
                </p>
              </div>
            ) : advisorAnswer ? (
              <div className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-7 whitespace-pre-line max-h-[520px] overflow-y-auto">
                {advisorAnswer}
              </div>
            ) : (
              <div className="py-20 text-center space-y-2">
                <UserCheck className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  اختر ملخصاً دورياً أو اطرح سؤالاً للمستشار
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  يعتمد المستشار على بيانات المنظومة الفعلية فقط ولا ينشئ أي بيانات وهمية.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 5: PREDICTIVE RISK ENGINE (MANAGER-ONLY)                   */}
      {/* ================================================================= */}
      {activeService === "risk_prediction" && isManager && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-5 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-[#163d61] pb-4">
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                نظام التنبؤ بالمخاطر وتحليل الأنماط
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                تحليل استباقي لسجل البلاغات، المخاطر، الجولات، والمعدات لتحديد المواقع الأكثر عرضة للخطر واقتراح الوقاية.
              </p>
            </div>
            <button
              onClick={handleRunRiskPrediction}
              disabled={predictingRisks}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black cursor-pointer shrink-0 shadow-xs transition-colors"
            >
              {predictingRisks ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <TrendingUp className="w-4 h-4" />
              )}
              {predictingRisks ? "جاري التحليل الاستباقي..." : "تشغيل تحليل التنبؤ الآن"}
            </button>
          </div>

          {riskPredError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
              {riskPredError}
            </div>
          )}

          {!riskPrediction ? (
            <div className="py-16 text-center space-y-2">
              <TrendingUp className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                جاهز لقراءة السجلات التاريخية والتنبؤ بالمخاطر
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                اضغط على «تشغيل تحليل التنبؤ الآن» لاستخلاص الأنماط المتكررة والمواقع الحرجة والتوصيات الوقائية.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
                  <p className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    مؤشر المخاطر العام
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-3xl font-black font-mono tabular-nums text-slate-900 dark:text-white">
                      {riskPrediction.overallRiskScore}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">/ 100</span>
                  </div>
                  <span
                    className={`inline-block mt-2 px-2.5 py-0.5 rounded border text-xs font-bold ${severityBadgeClass(
                      riskPrediction.overallStatus === "حرج"
                        ? "حرج"
                        : riskPrediction.overallStatus === "مرتفع الخطورة"
                        ? "مرتفع"
                        : "متوسط"
                    )}`}
                  >
                    {riskPrediction.overallStatus}
                  </span>
                </div>
                <div className="md:col-span-2 p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
                  <p className="text-xs font-black text-slate-800 dark:text-white mb-1">
                    الخلاصة التنبؤية للمشرف
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {riskPrediction.executiveSummary}
                  </p>
                </div>
              </div>

              {riskPrediction.highRiskAlerts?.length > 0 && (
                <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 space-y-2">
                  <p className="text-xs font-black text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    تنبيهات عالية الخطورة للمشرف
                  </p>
                  <ul className="space-y-1 text-xs text-rose-800 dark:text-rose-200 list-disc list-inside">
                    {riskPrediction.highRiskAlerts.map((a, idx) => (
                      <li key={idx}>{a}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {riskPrediction.hotspots.map((spot) => (
                  <div
                    key={spot.id}
                    className="p-4 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-[#0891b2] dark:text-cyan-400">
                          {spot.location}
                        </p>
                        <p className="text-xs font-bold text-slate-900 dark:text-white mt-0.5">
                          {spot.hazardPattern}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold shrink-0 ${severityBadgeClass(
                          spot.severity
                        )}`}
                      >
                        {spot.severity} • احتمال {spot.likelihood}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-[#081d33] p-2 rounded-lg border border-[#cadce9]/70 dark:border-[#163d61]">
                      <strong>الأساس التاريخي:</strong> {spot.historicalBasis}
                    </p>
                    <div>
                      <p className="text-[11px] font-bold text-slate-800 dark:text-white mb-1">
                        إجراءات وقائية مقترحة:
                      </p>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc list-inside">
                        {spot.preventiveActions.map((act, i) => (
                          <li key={i}>{act}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                ))}
              </div>

              {riskPrediction.strategicRecommendations?.length > 0 && (
                <div className="p-4 rounded-xl bg-cyan-50/50 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/30 space-y-1.5">
                  <p className="text-xs font-black text-[#0891b2] dark:text-cyan-300">
                    توصيات وقائية استراتيجية
                  </p>
                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-200 list-disc list-inside">
                    {riskPrediction.strategicRecommendations.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 6: SMART EQUIPMENT MONITOR                                 */}
      {/* ================================================================= */}
      {activeService === "equipment_monitor" && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="border-b border-slate-100 dark:border-[#163d61] pb-3">
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  فحص بطاقة المعدة والطفاية بالصورة
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  صوّر ملصق الصلاحية أو عداد الضغط لقراءة البيانات آلياً ورفع تنبيه صيانة للمشرف عند الحاجة.
                </p>
              </div>

              <input
                ref={eqCameraRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleEqImagePick}
                className="hidden"
              />
              <input
                ref={eqGalleryRef}
                type="file"
                accept="image/*"
                onChange={handleEqImagePick}
                className="hidden"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  onClick={() => eqCameraRef.current?.click()}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#0a2540] hover:bg-[#08223d] dark:bg-[#0b2540] dark:hover:bg-[#123960] border border-cyan-500/30 text-white text-xs font-bold cursor-pointer transition-colors"
                >
                  <Camera className="w-4 h-4 text-cyan-300" />
                  تصوير البطاقة/العداد
                </button>
                <button
                  onClick={() => eqGalleryRef.current?.click()}
                  className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-slate-100 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-100 text-xs font-bold border border-[#cadce9] dark:border-[#163d61] cursor-pointer transition-colors"
                >
                  <ImagePlus className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                  رفع صورة
                </button>
              </div>

              {eqImage && (
                <div className="rounded-xl overflow-hidden border border-[#cadce9] dark:border-[#163d61] bg-slate-950">
                  <img src={eqImage} alt="بطاقة المعدة" className="w-full max-h-52 object-contain mx-auto" />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2.5">
                <input
                  type="text"
                  value={eqLocationHint}
                  onChange={(e) => setEqLocationHint(e.target.value)}
                  placeholder="موقع المعدة (مثال: الدور الأول - مدخل الإدارات)"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
                <input
                  type="text"
                  value={eqNotesHint}
                  onChange={(e) => setEqNotesHint(e.target.value)}
                  placeholder="ملاحظة فحص إضافية (اختياري)"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              {eqScanError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
                  {eqScanError}
                </div>
              )}

              <button
                onClick={handleScanEquipment}
                disabled={eqScanning || !eqImage}
                className="w-full py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
              >
                {eqScanning ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Flame className="w-4 h-4" />
                )}
                {eqScanning ? "جاري قراءة البطاقة والمؤشر..." : "فحص واستخراج بيانات المعدة"}
              </button>

              {eqScanResult && (
                <div className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-900 dark:text-white">
                      {eqScanResult.equipmentType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                        eqScanResult.overallStatus === "صالح"
                          ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                          : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                      }`}
                    >
                      {eqScanResult.overallStatus}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 dark:text-slate-300">
                    <div>
                      الرقم التسلسلي: <strong className="font-mono">{eqScanResult.serialNumber}</strong>
                    </div>
                    <div>
                      تاريخ الانتهاء: <strong className="font-mono">{eqScanResult.expiryDate}</strong>
                    </div>
                    <div>
                      آخر فحص: <strong className="font-mono">{eqScanResult.lastInspectionDate}</strong>
                    </div>
                    <div>
                      الضغط: <strong>{eqScanResult.pressureCondition}</strong>
                    </div>
                  </div>
                  <p className="text-slate-700 dark:text-slate-200">
                    <strong>التوصية:</strong> {eqScanResult.recommendedAction}
                  </p>
                  {eqFlagSuccess && (
                    <div className="p-2.5 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 font-bold">
                      {eqFlagSuccess}
                    </div>
                  )}
                  <button
                    onClick={handleSubmitEquipmentFlag}
                    disabled={eqFlagSubmitting}
                    className="w-full py-2 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {eqFlagSubmitting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    رفع تنبيه صيانة / مراجعة للمشرف
                  </button>
                </div>
              )}
            </div>

            {/* Live Equipment Alerts + Maintenance Flag Queue */}
            <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
              <div className="border-b border-slate-100 dark:border-[#163d61] pb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    تنبيهات المعدات والصيانة الحية
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    متابعة الصلاحية، ضغط الطفايات، وتنبيهات الفحص المحالة للمشرف.
                  </p>
                </div>
                <span className="text-xs font-mono tabular-nums font-bold px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                  {overview?.equipmentAlerts.length ?? 0} تنبيه
                </span>
              </div>

              {overview && overview.equipmentAlerts.length > 0 ? (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {overview.equipmentAlerts.map((eq) => (
                    <div
                      key={eq.id}
                      className="p-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/40 dark:bg-amber-500/10 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {eq.name}{" "}
                          <span className="font-mono text-slate-500 dark:text-slate-400">
                            ({eq.code})
                          </span>
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                          {eq.location} — {eq.alertReason}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-500/30 text-[10px] font-bold shrink-0">
                        {eq.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-3 font-bold">
                  جميع معدات السلامة والطفايات المسجلة بحالة صالحة ولا توجد تأخيرات صيانة.
                </p>
              )}

              <div className="pt-2 border-t border-slate-100 dark:border-[#163d61] space-y-2">
                <h4 className="text-xs font-black text-slate-800 dark:text-white">
                  سجل تنبيهات الفحص الذكي (بانتظار مراجعة المشرف)
                </h4>
                {overview && overview.equipmentFlags.length > 0 ? (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {overview.equipmentFlags.map((flag) => (
                      <div
                        key={flag.id}
                        className="p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] space-y-2 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="font-bold text-slate-900 dark:text-white">
                              {flag.equipmentType} — {flag.location}{" "}
                              <span className="font-mono text-slate-500 dark:text-slate-400">
                                ({flag.code})
                              </span>
                            </p>
                            <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                              رفعها: {flag.reportedByName} • الحالة المرصودة: {flag.detectedStatus} • الضغط:{" "}
                              {flag.pressureCondition}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                              {flag.recommendedAction}
                            </p>
                          </div>
                          <span className="px-2 py-0.5 rounded border text-[10px] font-bold bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 shrink-0">
                            {flag.status === "pending_review"
                              ? "بانتظار المشرف"
                              : flag.status === "approved"
                              ? "تمت الموافقة للصيانة"
                              : flag.status === "resolved"
                              ? "تمت المعالجة"
                              : "مرفوض"}
                          </span>
                        </div>
                        {isManager && flag.status === "pending_review" && (
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              onClick={() => handleDecideEquipmentFlag(flag.id, "approved")}
                              className="px-2.5 py-1 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[11px] font-bold cursor-pointer transition-colors"
                            >
                              اعتماد للصيانة
                            </button>
                            <button
                              onClick={() => handleDecideEquipmentFlag(flag.id, "resolved")}
                              className="px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer transition-colors"
                            >
                              تحديد كمنجز
                            </button>
                            <button
                              onClick={() => handleDecideEquipmentFlag(flag.id, "dismissed")}
                              className="px-2.5 py-1 rounded-lg bg-slate-200 dark:bg-[#081d33] hover:bg-slate-300 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 text-[11px] font-bold cursor-pointer transition-colors"
                            >
                              استبعاد
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                    لا توجد تنبيهات فحص ذكي مسجلة حتى الآن.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 7: READ-ONLY SHIFT ADVISOR (MANAGER-ONLY)                  */}
      {/* ================================================================= */}
      {activeService === "shift_assistant" && isManager && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 dark:text-amber-100">
              <p className="font-black">وضع القراءة والاقتراح فقط (Read-Only)</p>
              <p className="mt-0.5">
                يقوم المساعد بمراجعة جداول الورديات واكتشاف النقص أو التعارض واقتراح البدائل فقط، ولا يعدّل أي جدول تلقائياً دون إجراء المشرف اليدوي من شاشة الورديات.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={shiftFocusNote}
              onChange={(e) => setShiftFocusNote(e.target.value)}
              placeholder="ملاحظة إضافية للمشرف (مثال: التركيز على تغطية نهاية الأسبوع أو البوابة الرئيسية)..."
              className="flex-1 px-3.5 py-2.5 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <button
              onClick={handleAnalyzeShifts}
              disabled={shiftLoading}
              className="px-5 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-xs transition-colors"
            >
              {shiftLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CalendarClock className="w-4 h-4" />
              )}
              تحليل الجداول واقتراح التوزيع
            </button>
          </div>

          {shiftError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 font-bold">
              {shiftError}
            </div>
          )}

          {shiftResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    أفراد الأمن النشطون
                  </p>
                  <p className="text-xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                    {shiftResult.totalActiveEmployees}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    المجدولون حالياً
                  </p>
                  <p className="text-xl font-black font-mono tabular-nums text-[#0891b2] dark:text-cyan-400 mt-1">
                    {shiftResult.scheduledEmployeesCount}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    غير مجدولين
                  </p>
                  <p className="text-xl font-black font-mono tabular-nums text-amber-700 dark:text-amber-300 mt-1">
                    {shiftResult.unscheduledEmployees.length}
                  </p>
                </div>
                <div className="p-3.5 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540]">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
                    تعارضات / فجوات
                  </p>
                  <p className="text-xl font-black font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
                    {shiftResult.detectedConflicts.length}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                <strong>الخلاصة التحليلية:</strong> {shiftResult.aiSummary}
              </div>

              {shiftResult.detectedConflicts.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">
                    الفجوات والتعارضات المكتشفة:
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {shiftResult.detectedConflicts.map((c, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/50 dark:bg-rose-500/10 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-rose-900 dark:text-rose-200">
                            {c.dayName} — {c.shiftLabel}
                          </span>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300">
                            {c.issueType}
                          </span>
                        </div>
                        <p className="text-rose-800 dark:text-rose-200">{c.details}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {shiftResult.recommendedDistributions.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-black text-[#0891b2] dark:text-cyan-400">
                    مقترحات التوزيع المتوازن للمشرف:
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {shiftResult.recommendedDistributions.map((rec, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl border border-cyan-200 dark:border-cyan-500/30 bg-cyan-50/40 dark:bg-cyan-500/10 text-xs space-y-1"
                      >
                        <p className="font-black text-[#0891b2] dark:text-cyan-300">{rec.title}</p>
                        <p className="text-slate-700 dark:text-slate-200 font-semibold">
                          النطاق: {rec.targetShiftOrDay} • التوزيع المقترح: {rec.suggestedStaffing}
                        </p>
                        <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          {rec.rationale}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODULE 8: SMART INTERACTIVE TRAINER                               */}
      {/* ================================================================= */}
      {activeService === "smart_trainer" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-[#163d61] pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-base font-black text-slate-900 dark:text-white">
                  المدرب الذكي التفاعلي
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  توليد سيناريوهات أمنية وأسئلة توعوية مخصصة مع تصحيح فوري وحفظ درجات التدريب.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <select
                value={trainerTopic}
                onChange={(e) => setTrainerTopic(e.target.value)}
                className="sm:col-span-2 px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              >
                {AI_TRAINER_TOPICS.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
              <select
                value={trainerDifficulty}
                onChange={(e) =>
                  setTrainerDifficulty(e.target.value as "أساسي" | "متوسط" | "متقدم")
                }
                className="px-3 py-2 text-xs rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              >
                <option value="أساسي">مستوى أساسي</option>
                <option value="متوسط">مستوى متوسط</option>
                <option value="متقدم">مستوى متقدم</option>
              </select>
            </div>

            <button
              onClick={handleGenerateTrainingScenario}
              disabled={trainerLoading}
              className="w-full py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer shadow-xs transition-colors"
            >
              {trainerLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {trainerLoading ? "جاري توليد سيناريو وأسئلة بالذكاء الاصطناعي..." : "توليد سيناريو واختبار ذكي جديد"}
            </button>

            {activeScenario && (
              <div className="space-y-4 pt-2">
                <div className="p-4 rounded-xl bg-cyan-50/60 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-black text-[#0891b2] dark:text-cyan-300">
                      {activeScenario.title}
                    </h4>
                    <span className="px-2 py-0.5 rounded bg-white dark:bg-[#081d33] border border-cyan-200 dark:border-cyan-500/30 text-[10px] font-bold text-[#0891b2] dark:text-cyan-300">
                      {activeScenario.difficulty}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                    {activeScenario.situationDescription}
                  </p>
                  <div className="pt-1">
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                      القواعد الذهبية للتصرف:
                    </p>
                    <ul className="space-y-0.5 text-xs text-slate-700 dark:text-slate-200 list-disc list-inside">
                      {activeScenario.keyRules.map((rule, idx) => (
                        <li key={idx}>{rule}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="space-y-3">
                  {activeScenario.questions.map((q, qIdx) => {
                    const detail = trainerFeedback?.details[qIdx];
                    return (
                      <div
                        key={q.id}
                        className="p-4 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] space-y-2.5"
                      >
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          {qIdx + 1}. {q.question}
                        </p>
                        <div className="space-y-1.5">
                          {q.options.map((opt, optIdx) => {
                            const selected = trainerAnswers[qIdx] === optIdx;
                            const isCorrectOpt = detail && detail.correctIndex === optIdx;
                            const isWrongPick = detail && selected && !detail.isCorrect;
                            return (
                              <button
                                key={optIdx}
                                disabled={Boolean(trainerFeedback)}
                                onClick={() =>
                                  setTrainerAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))
                                }
                                className={`w-full text-right px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                                  isCorrectOpt
                                    ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400 dark:border-emerald-500/50 text-emerald-900 dark:text-emerald-200 font-bold"
                                    : isWrongPick
                                    ? "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-900 dark:text-rose-200"
                                    : selected
                                    ? "bg-[#0a2540] dark:bg-[#0891b2] border-[#0a2540] dark:border-cyan-400 text-white"
                                    : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-800 dark:text-slate-100 hover:border-[#0891b2] dark:hover:border-cyan-400"
                                }`}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {detail && (
                          <div
                            className={`p-2.5 rounded-lg text-xs border ${
                              detail.isCorrect
                                ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-500/30"
                                : "bg-amber-50 dark:bg-amber-500/15 text-amber-950 dark:text-amber-200 border-amber-200 dark:border-amber-500/30"
                            }`}
                          >
                            <strong>{detail.isCorrect ? "إجابة صحيحة:" : "التصحيح والتفسير:"}</strong>{" "}
                            {detail.explanation}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {trainerFeedback ? (
                  <div
                    className={`p-4 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
                      trainerFeedback.passed
                        ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200"
                        : "bg-amber-50 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 text-amber-900 dark:text-amber-200"
                    }`}
                  >
                    <span>{trainerFeedback.message}</span>
                    <span className="font-mono text-base font-black">{trainerFeedback.score}%</span>
                  </div>
                ) : (
                  <button
                    onClick={handleSubmitTrainer}
                    disabled={
                      trainerSubmitting ||
                      activeScenario.questions.some((_, idx) => typeof trainerAnswers[idx] !== "number")
                    }
                    className="w-full py-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-50 text-white text-xs font-black cursor-pointer shadow-xs transition-colors"
                  >
                    {trainerSubmitting ? "جاري التصحيح وحفظ النتيجة..." : "تصحيح الإجابات وحفظ الدرجة"}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Training Records Panel */}
          <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-4 shadow-xs">
            <div className="border-b border-slate-100 dark:border-[#163d61] pb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  {isManager ? "سجل نتائج تدريب الفريق" : "سجل تدريباتي الذكية"}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  متوسط الدرجات المسجلة:{" "}
                  <strong className="font-mono text-[#0891b2] dark:text-cyan-400">
                    {overview?.kpis.aiTrainingAverageScore !== null &&
                    overview?.kpis.aiTrainingAverageScore !== undefined
                      ? `${overview.kpis.aiTrainingAverageScore}%`
                      : "—"}
                  </strong>
                </p>
              </div>
              <GraduationCap className="w-5 h-5 text-[#0891b2] dark:text-cyan-400" />
            </div>

            {isManager && overview && overview.employeeTrainingSummary.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-black text-slate-800 dark:text-white">ملخص أداء الأفراد:</p>
                <div className="space-y-1.5 max-h-48 overflow-y-auto">
                  {overview.employeeTrainingSummary.map((emp) => (
                    <div
                      key={emp.userId}
                      className="p-2.5 rounded-lg border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] flex items-center justify-between text-xs"
                    >
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{emp.userName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {emp.employeeId} • {emp.sessionsCount} جلسات
                        </p>
                      </div>
                      <span className="font-mono tabular-nums font-black text-[#0891b2] dark:text-cyan-400">
                        {emp.averageScore !== null ? `${emp.averageScore}%` : "لم يختبر"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-black text-slate-800 dark:text-white">آخر الجلسات المكتملة:</p>
              {overview && overview.trainingLogs.length > 0 ? (
                <div className="space-y-2 max-h-96 overflow-y-auto">
                  {overview.trainingLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61] bg-[#f7fbfe] dark:bg-[#0b2540] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 dark:text-white truncate">
                          {log.scenarioTitle}
                        </p>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                          {log.userName} • {log.topic}
                        </p>
                        <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                          {log.completedAt.slice(0, 10)}
                        </p>
                      </div>
                      <span
                        className={`px-2 py-1 rounded border font-mono tabular-nums font-black shrink-0 ${
                          log.passed
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                            : "bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                        }`}
                      >
                        {log.score}%
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
                  لا توجد جلسات تدريب مسجلة بعد — ابدأ أول سيناريو الآن!
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
