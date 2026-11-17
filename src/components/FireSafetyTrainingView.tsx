import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  BookOpen,
  ClipboardCheck,
  Award,
  Printer,
  Search,
  ZoomIn,
  X,
  RefreshCw,
  Trash2,
  Zap,
  Utensils,
  DoorOpen,
  PhoneCall,
  Wrench,
  Eye,
  Clock,
  Calendar,
  ArrowRight,
  RotateCcw,
  PlayCircle,
  Volume2,
  VolumeX,
  Play,
  Pause,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  EXTINGUISHER_TYPES,
  FIRE_CLASSES,
  PASS_STEPS,
  EXTINGUISHER_PARTS,
  FIRE_TRAINING_QUIZ_QUESTIONS,
  ANATOMY_DIAGRAM_IMG,
  PASS_STEPS_IMG,
  TRAINING_VIDEOS,
  ExtinguisherTypeGuide,
  ExtinguisherPart,
  TrainingVideoChapter,
} from "../data/fireSafetyGuideData";
import {
  FireTrainingResult,
  FireTrainingEmployeeStatus,
  FireTrainingSummary,
} from "../types";
import { useSyncRefresh } from "../utils/syncBus";

interface FireSafetyTrainingViewProps {
  onBack?: () => void;
}

type GuideSectionTab =
  | "types"
  | "classes"
  | "usage"
  | "videos"
  | "awareness"
  | "quiz"
  | "supervisor";

type AwarenessTopic =
  | "parts"
  | "inspection"
  | "mistakes"
  | "officer_sop"
  | "evacuation"
  | "electric_oil";

export const FireSafetyTrainingView: React.FC<FireSafetyTrainingViewProps> = ({
  onBack,
}) => {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [activeTab, setActiveTab] = useState<GuideSectionTab>("types");
  const [selectedExtinguisher, setSelectedExtinguisher] =
    useState<ExtinguisherTypeGuide | null>(null);
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Fire Classes interactive filter
  const [selectedClassCode, setSelectedClassCode] = useState<string>("ALL");

  // PASS step active highlight
  const [activePassStep, setActivePassStep] = useState<number>(1);

  // Awareness sub-topic
  const [awarenessTopic, setAwarenessTopic] = useState<AwarenessTopic>("parts");
  const [selectedPartId, setSelectedPartId] = useState<string>(
    EXTINGUISHER_PARTS[0].id
  );
  const [partModal, setPartModal] = useState<ExtinguisherPart | null>(null);
  const [inspectionChecks, setInspectionChecks] = useState<
    Record<number, boolean>
  >({});

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [latestQuizResult, setLatestQuizResult] =
    useState<FireTrainingResult | null>(null);

  // Server records for personal attempts & Supervisor Panel
  const [results, setResults] = useState<FireTrainingResult[]>([]);
  const [employeeStatusList, setEmployeeStatusList] = useState<
    FireTrainingEmployeeStatus[]
  >([]);
  const [summary, setSummary] = useState<FireTrainingSummary>({
    totalEmployees: 0,
    completedCount: 0,
    passedCount: 0,
    failedCount: 0,
    notStartedCount: 0,
    passRate: 0,
    averageScore: 0,
    totalAttempts: 0,
  });
  const [passingScore, setPassingScore] = useState<number>(80);
  const [loadingResults, setLoadingResults] = useState<boolean>(false);

  // Supervisor panel filters & delete confirmation
  const [supervisorSearch, setSupervisorSearch] = useState("");
  const [supervisorFilter, setSupervisorFilter] = useState<
    "all" | "passed" | "failed" | "not_started"
  >("all");
  const [deletingAttempt, setDeletingAttempt] =
    useState<FireTrainingResult | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Explanatory training videos state
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const [videoTimes, setVideoTimes] = useState<Record<string, number>>({});
  const [videoPlaying, setVideoPlaying] = useState<Record<string, boolean>>({});
  const [narrationEnabled, setNarrationEnabled] = useState<
    Record<string, boolean>
  >({});
  const lastSpokenChapterRef = useRef<Record<string, number>>({});

  const speakVideoChapter = (
    videoId: string,
    chapter: TrainingVideoChapter
  ) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        `${chapter.title}. ${chapter.caption}`
      );
      utterance.lang = "ar-SA";
      utterance.rate = 0.95;
      lastSpokenChapterRef.current[videoId] = chapter.stepNumber;
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore if speech synthesis is blocked by browser
    }
  };

  const stopSpeechNarration = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore
    }
  };

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const fetchTrainingData = async (silent = false) => {
    if (!user) return;
    try {
      if (!silent) setLoadingResults(true);
      const res = await fetch(
        `/api/fire-training/results?role=${encodeURIComponent(
          user.role
        )}&userId=${encodeURIComponent(user.id)}`,
        {
          cache: "no-store",
          headers: {
            "x-user-role": user.role,
            "x-user-id": user.id,
          },
        }
      );
      if (res.ok) {
        const data = await res.json();
        setResults(Array.isArray(data.results) ? data.results : []);
        setEmployeeStatusList(
          Array.isArray(data.employeeStatusList) ? data.employeeStatusList : []
        );
        if (data.summary) setSummary(data.summary);
        if (data.passingScore) setPassingScore(data.passingScore);
      }
    } catch {
      // silent fallback
    } finally {
      if (!silent) setLoadingResults(false);
    }
  };

  useEffect(() => {
    fetchTrainingData(false);
  }, [user?.id, user?.role]);

  useSyncRefresh(
    ["fire_training", "employees"],
    () => {
      void fetchTrainingData(true);
    },
    Boolean(user?.id)
  );

  useEffect(() => {
    if (activeTab !== "videos") {
      stopSpeechNarration();
    }
    return () => {
      stopSpeechNarration();
    };
  }, [activeTab]);

  const answeredCount = Object.keys(quizAnswers).length;
  const totalQuizCount = FIRE_TRAINING_QUIZ_QUESTIONS.length;

  const handleSelectOption = (questionId: string, optionIndex: number) => {
    setQuizError(null);
    setQuizAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  };

  const handleSubmitQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (answeredCount < totalQuizCount) {
      setQuizError(
        `يرجى الإجابة على جميع الأسئلة (${answeredCount} من ${totalQuizCount}) قبل اعتماد النتيجة.`
      );
      return;
    }

    try {
      setSubmittingQuiz(true);
      setQuizError(null);
      const res = await fetch("/api/fire-training/submit", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user.role,
          "x-user-id": user.id,
        },
        body: JSON.stringify({
          userId: user.id,
          answers: quizAnswers,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuizError(data.error || "تعذر إرسال الإجابات.");
        return;
      }
      setLatestQuizResult(data.result);
      showToast(
        data.result.passed ? "success" : "error",
        data.message || "تم تسجيل نتيجة الاختبار."
      );
      await fetchTrainingData();
    } catch {
      setQuizError("حدث خطأ في الاتصال بالخادم أثناء تصحيح الاختبار.");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleResetQuiz = () => {
    setQuizAnswers({});
    setLatestQuizResult(null);
    setQuizError(null);
  };

  const handleDeleteAttempt = async () => {
    if (!deletingAttempt || !user) return;
    try {
      setDeletingLoading(true);
      const res = await fetch(
        `/api/fire-training/results/${encodeURIComponent(deletingAttempt.id)}`,
        {
          method: "DELETE",
          headers: {
            "x-user-role": user.role,
            "x-user-id": user.id,
          },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        showToast("error", data.error || "تعذر حذف سجل الاختبار.");
        return;
      }
      showToast("success", "تم حذف سجل الاختبار بنجاح.");
      setDeletingAttempt(null);
      await fetchTrainingData();
    } catch {
      showToast("error", "حدث خطأ أثناء حذف السجل.");
    } finally {
      setDeletingLoading(false);
    }
  };

  const filteredEmployeeStatus = useMemo(() => {
    return employeeStatusList.filter((emp) => {
      const matchesFilter =
        supervisorFilter === "all" || emp.status === supervisorFilter;
      const q = supervisorSearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        emp.userName.toLowerCase().includes(q) ||
        emp.employeeId.toLowerCase().includes(q) ||
        emp.title.toLowerCase().includes(q);
      return matchesFilter && matchesSearch;
    });
  }, [employeeStatusList, supervisorFilter, supervisorSearch]);

  const personalResults = useMemo(() => {
    if (!user) return [];
    return results.filter((r) => r.userId === user.id);
  }, [results, user]);

  const selectedExtinguisherIdx = selectedExtinguisher
    ? EXTINGUISHER_TYPES.findIndex((e) => e.id === selectedExtinguisher.id)
    : -1;

  const openExtinguisherByName = (nameHint: string) => {
    const lower = nameHint.toLowerCase();
    const matched = EXTINGUISHER_TYPES.find(
      (ext) =>
        lower.includes(ext.name) ||
        (lower.includes("الماء") && ext.id === "water") ||
        (lower.includes("البودرة") && ext.id === "dry_powder") ||
        (lower.includes("co2") && ext.id === "co2") ||
        (lower.includes("الرغوة") && ext.id === "foam") ||
        (lower.includes("الرطبة") && ext.id === "wet_chemical")
    );
    if (matched) {
      setActiveTab("types");
      setSelectedExtinguisher(matched);
    }
  };

  const renderExtinguisherImage = (
    src: string,
    alt: string,
    keyId: string,
    className: string
  ) => {
    if (failedImages[keyId]) {
      return (
        <div
          className={`${className} bg-gradient-to-br from-[#0a2540]/10 dark:from-cyan-500/15 to-cyan-50 dark:to-[#0b2540] flex flex-col items-center justify-center gap-2 p-4 text-center`}
        >
          <Flame className="w-10 h-10 text-[#0891b2] dark:text-cyan-300" />
          <span className="text-xs font-bold text-[#0a2540] dark:text-cyan-200">{alt}</span>
        </div>
      );
    }
    return (
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() =>
          setFailedImages((prev) => ({ ...prev, [keyId]: true }))
        }
        className={className}
      />
    );
  };

  // =========================================================================
  // SUB-VIEW: DEDICATED EXTINGUISHER DETAIL PAGE (Opens when any photo clicked)
  // =========================================================================
  const renderExtinguisherDetailPage = (ext: ExtinguisherTypeGuide) => {
    const prevExt =
      selectedExtinguisherIdx > 0
        ? EXTINGUISHER_TYPES[selectedExtinguisherIdx - 1]
        : null;
    const nextExt =
      selectedExtinguisherIdx >= 0 &&
      selectedExtinguisherIdx < EXTINGUISHER_TYPES.length - 1
        ? EXTINGUISHER_TYPES[selectedExtinguisherIdx + 1]
        : null;

    return (
      <div className="space-y-4">
        {/* Top detail return & navigation bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-3 sm:p-4 shadow-xs">
          <button
            type="button"
            onClick={() => setSelectedExtinguisher(null)}
            className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة إلى أنواع طفايات الحريق</span>
          </button>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
            <span>البطاقة {selectedExtinguisherIdx + 1} من 5</span>
            <span aria-hidden="true">·</span>
            <span>{ext.bandLabel}</span>
          </div>
        </div>

        {/* Main Detail Layout */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Image Showcase Column */}
            <div className="lg:col-span-5 bg-[#f7fbfe] dark:bg-[#06182c] p-5 flex flex-col items-center justify-center border-b lg:border-b-0 lg:border-l border-[#cadce9] dark:border-[#163d61]">
              <button
                type="button"
                onClick={() =>
                  setLightboxImage({ src: ext.image, title: ext.name })
                }
                className="group relative w-full max-w-sm rounded-xl overflow-hidden bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] cursor-zoom-in"
                title="اضغط لتكبير الصورة"
              >
                {renderExtinguisherImage(
                  ext.image,
                  ext.name,
                  `detail-${ext.id}`,
                  "w-full aspect-[3/4] object-cover group-hover:scale-[1.02] transition-transform duration-200"
                )}
                <div className="absolute bottom-3 left-3 bg-[#061a30]/85 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 border border-cyan-400/30">
                  <ZoomIn className="w-3.5 h-3.5 text-cyan-300" />
                  <span>تكبير الصورة</span>
                </div>
              </button>

              {/* Color Identification Bar */}
              <div className="w-full max-w-sm mt-4 pt-3 border-t border-[#cadce9] dark:border-[#163d61] flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-semibold">
                  الشريط التعريفي المعتمد
                </span>
                <span className="inline-flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                  <span
                    className="w-4 h-4 rounded-sm border border-slate-300 dark:border-slate-500 shrink-0"
                    style={{ backgroundColor: ext.bandHex }}
                  />
                  <span>{ext.bandLabel}</span>
                </span>
              </div>
            </div>

            {/* Technical & Safety Content Column */}
            <div className="lg:col-span-7 p-5 sm:p-6 space-y-6">
              <div className="space-y-2 pb-4 border-b border-[#cadce9] dark:border-[#163d61]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                  <span>{ext.englishName}</span>
                  <span aria-hidden="true">·</span>
                  <span>مدى الرش: {ext.dischargeDistance}</span>
                  <span aria-hidden="true">·</span>
                  <span>الأحجام الشائعة: {ext.typicalCapacity}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-black text-[#0a2540] dark:text-white">
                  {ext.name}
                </h2>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {ext.summary}
                </p>
              </div>

              {/* Fire Class Compatibility Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-emerald-50/70 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black text-emerald-900 dark:text-emerald-300">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>فئات الحرائق المناسبة</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {ext.suitableClasses.map((cls) => (
                      <span
                        key={cls}
                        className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-black tabular-nums"
                      >
                        الفئة {cls}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="bg-rose-50/70 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-black text-rose-900 dark:text-rose-300">
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>ممنوع استخدامها على</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {ext.forbiddenClasses.map((cls) => (
                      <span
                        key={cls}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white text-xs font-black tabular-nums"
                      >
                        الفئة {cls}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mechanism */}
              <div className="space-y-1.5">
                <h3 className="text-sm font-black text-[#0a2540] dark:text-cyan-300">
                  طريقة العمل: {ext.mechanism}
                </h3>
                <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  {ext.mechanismDetail}
                </p>
              </div>

              {/* Uses */}
              <div className="space-y-2 pt-3 border-t border-[#cadce9] dark:border-[#163d61]">
                <h3 className="text-sm font-black text-[#0a2540] dark:text-cyan-300 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                  <span>الاستخدامات الميدانية المعتمدة</span>
                </h3>
                <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                  {ext.uses.map((u, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      <span>{u}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Critical Warnings */}
              <div className="space-y-2 pt-3 border-t border-[#cadce9] dark:border-[#163d61]">
                <h3 className="text-sm font-black text-rose-800 dark:text-rose-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>التحذيرات وموانع الاستخدام</span>
                </h3>
                <ul className="space-y-2 text-sm text-rose-950 dark:text-rose-100 bg-rose-50/60 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-4">
                  {ext.warnings.map((w, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Quick Inspection Checkpoints */}
              <div className="space-y-2 pt-3 border-t border-[#cadce9] dark:border-[#163d61]">
                <h3 className="text-sm font-black text-[#0a2540] dark:text-cyan-300 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                  <span>نقاط الفحص السريعة لهذا النوع</span>
                </h3>
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                  {ext.inspectionPoints.map((pt, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-400">
                        0{idx + 1}.
                      </span>
                      <span>{pt}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Prev / Next Extinguisher Footer */}
          <div className="bg-[#f7fbfe] dark:bg-[#06182c] border-t border-[#cadce9] dark:border-[#163d61] p-4 flex items-center justify-between gap-3">
            {prevExt ? (
              <button
                type="button"
                onClick={() => setSelectedExtinguisher(prevExt)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-[#0891b2] dark:hover:border-cyan-400 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-4 h-4" />
                <span>السابق: {prevExt.name}</span>
              </button>
            ) : (
              <div />
            )}
            {nextExt && (
              <button
                type="button"
                onClick={() => setSelectedExtinguisher(nextExt)}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer transition-colors"
              >
                <span>التالي: {nextExt.name}</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  // =========================================================================
  // MAIN SECTION TAB RENDERERS
  // =========================================================================
  const renderTypesSection = () => {
    if (selectedExtinguisher) {
      return renderExtinguisherDetailPage(selectedExtinguisher);
    }

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
              أنواع طفايات الحريق المعتمدة (5 أنواع رئيسية)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
              اضغط على صورة أو بطاقة أي طفاية لفتح صفحتها التفصيلية الكاملة ومراجعة استخداماتها وتحذيراتها.
            </p>
          </div>
          <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap shrink-0">
            5 طفايات · صور توضيحية حقيقية
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {EXTINGUISHER_TYPES.map((ext, index) => (
            <div
              key={ext.id}
              onClick={() => setSelectedExtinguisher(ext)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setSelectedExtinguisher(ext);
                }
              }}
              className="group bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 hover:border-[#0891b2] dark:hover:border-cyan-400 rounded-2xl overflow-hidden transition-all cursor-pointer flex flex-col justify-between shadow-xs focus-visible:outline-2 focus-visible:outline-[#0891b2]"
            >
              {/* Photo Header (Clickable to open Detail Page) */}
              <div className="relative bg-slate-100 dark:bg-[#06182c] aspect-[4/3] overflow-hidden border-b border-[#cadce9] dark:border-[#163d61]">
                {renderExtinguisherImage(
                  ext.image,
                  ext.name,
                  `card-${ext.id}`,
                  "w-full h-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-200"
                )}
                <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#061a30]/85 via-[#061a30]/40 to-transparent pointer-events-none" />
                <div className="absolute bottom-3 right-3 left-3 flex items-center justify-between text-white">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <span
                      className="w-3 h-3 rounded-xs border border-white/70 shrink-0"
                      style={{ backgroundColor: ext.bandHex }}
                    />
                    <span>{ext.bandLabel}</span>
                  </span>
                  <span className="text-xs font-bold text-cyan-300 flex items-center gap-1">
                    <Eye className="w-3.5 h-3.5" />
                    <span>التفاصيل</span>
                  </span>
                </div>
              </div>

              {/* Card Body */}
              <div className="p-4 sm:p-5 space-y-3 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-400">
                      0{index + 1}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>الفئات: {ext.suitableClasses.join(" / ")}</span>
                  </div>
                  <h3 className="text-base font-black text-[#0a2540] dark:text-white group-hover:text-[#0891b2] dark:group-hover:text-cyan-300 transition-colors">
                    {ext.name}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {ext.summary}
                  </p>
                </div>

                <div className="space-y-2 pt-3 border-t border-[#cadce9] dark:border-[#163d61] text-xs">
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-100">طريقة العمل: </span>
                    <span className="text-slate-600 dark:text-slate-300">{ext.mechanism}</span>
                  </div>
                  <div>
                    <span className="font-bold text-emerald-700 dark:text-emerald-300">الاستخدام: </span>
                    <span className="text-slate-600 dark:text-slate-300">{ext.uses[0]}</span>
                  </div>
                  <div className="text-rose-800 dark:text-rose-200 bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/30 rounded-lg p-2.5 leading-relaxed">
                    <span className="font-bold">تحذير هام: </span>
                    <span>{ext.warnings[0]}</span>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between text-xs font-black text-[#0891b2] dark:text-cyan-300">
                  <span>فتح الصفحة التفصيلية الكاملة</span>
                  <ChevronLeft className="w-4 h-4" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderClassesSection = () => {
    const visibleClasses =
      selectedClassCode === "ALL"
        ? FIRE_CLASSES
        : FIRE_CLASSES.filter((c) => c.code === selectedClassCode);

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                تصنيف الحرائق المعتمد (A · B · C · D · K)
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                اختيار الطفاية الصحيحة يعتمد على نوع المادة المشتعلة؛ استخدام طفاية خاطئة قد يضاعف الخطر.
              </p>
            </div>
          </div>

          {/* Interactive Filter Controls */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedClassCode("ALL")}
              className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedClassCode === "ALL"
                  ? "bg-[#0891b2] text-white shadow-xs"
                  : "bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:border-[#0891b2] dark:hover:border-cyan-400"
              }`}
            >
              جميع الفئات (5)
            </button>
            {FIRE_CLASSES.map((fc) => (
              <button
                key={fc.code}
                type="button"
                onClick={() => setSelectedClassCode(fc.code)}
                className={`px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedClassCode === fc.code
                    ? "bg-[#0891b2] text-white shadow-xs"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:border-[#0891b2] dark:hover:border-cyan-400"
                }`}
              >
                الفئة {fc.code}
              </button>
            ))}
          </div>
        </div>

        {/* Fire Class Cards */}
        <div className="space-y-3">
          {visibleClasses.map((fc) => (
            <div
              key={fc.code}
              className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start shadow-xs"
            >
              {/* Class Identifier */}
              <div className="lg:col-span-4 flex items-start gap-3.5">
                <div
                  className="w-12 h-12 rounded-xl text-white flex items-center justify-center text-xl font-black shrink-0 font-mono shadow-xs"
                  style={{ backgroundColor: fc.badgeHex }}
                >
                  {fc.code}
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {fc.title}
                  </h3>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    {fc.subtitle}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed pt-1">
                    {fc.materials}
                  </p>
                </div>
              </div>

              {/* Suitable Extinguishers */}
              <div className="lg:col-span-4 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>الطفاية المناسبة</span>
                </div>
                <div className="space-y-1.5">
                  {fc.recommendedExtinguishers.map((rec, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => openExtinguisherByName(rec)}
                      className="w-full text-right text-xs font-bold text-emerald-950 dark:text-emerald-100 hover:text-[#0891b2] dark:hover:text-cyan-300 hover:underline flex items-center justify-between gap-2 cursor-pointer py-0.5"
                    >
                      <span>• {rec}</span>
                      {!rec.includes("المعدنية") &&
                        !rec.includes("بطانية") && (
                          <ChevronLeft className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                    </button>
                  ))}
                </div>
              </div>

              {/* Prohibited & Tip */}
              <div className="lg:col-span-4 space-y-2.5">
                <div className="bg-rose-50/70 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3.5 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-rose-900 dark:text-rose-300">
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>ممنوع استخدامها</span>
                  </div>
                  <ul className="space-y-1 text-xs text-rose-950 dark:text-rose-100">
                    {fc.avoidExtinguishers.map((av, i) => (
                      <li key={i}>• {av}</li>
                    ))}
                  </ul>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed px-1">
                  <span className="font-bold text-[#0891b2] dark:text-cyan-300">توجيه ميداني: </span>
                  {fc.fieldTip}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderUsageSection = () => {
    const currentStep =
      PASS_STEPS.find((s) => s.number === activePassStep) || PASS_STEPS[0];

    return (
      <div className="space-y-4">
        {/* Priority Life-Safety Banner */}
        <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/35 rounded-2xl p-4 sm:p-5 flex items-start gap-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-black text-amber-950 dark:text-amber-200">
              تنبيه أولوية السلامة قبل استخدام الطفاية
            </h3>
            <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-100 leading-relaxed">
              الإخلاء وإطلاق الإنذار وطلب الدفاع المدني (998) لهما الأولوية القصوى عند وجود خطر. لا تحاول المكافحة إلا إذا كان الحريق في بدايته ومحدوداً، ومعك الطفاية المناسبة، ومسار الهروب خلف ظهرك خالياً تماماً.
            </p>
          </div>
        </div>

        {/* 4-Panel Visual Illustration */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 sm:p-5 border-b border-[#cadce9] dark:border-[#163d61] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                طريقة استخدام طفاية الحريق بالخطوات الأربع (PASS)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                سحب مسمار الأمان · توجيه الخرطوم إلى قاعدة النار · الضغط على المقبض · تحريك الفوهة يميناً ويساراً
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setLightboxImage({
                  src: PASS_STEPS_IMG,
                  title: "الخطوات الأربع لاستخدام طفاية الحريق (PASS)",
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <ZoomIn className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              <span>تكبير اللوحة التوضيحية</span>
            </button>
          </div>

          <div
            onClick={() =>
              setLightboxImage({
                src: PASS_STEPS_IMG,
                title: "الخطوات الأربع لاستخدام طفاية الحريق (PASS)",
              })
            }
            className="bg-white p-3 sm:p-5 cursor-zoom-in border-b border-[#cadce9] dark:border-[#163d61]"
          >
            {renderExtinguisherImage(
              PASS_STEPS_IMG,
              "الخطوات الأربع لاستخدام طفاية الحريق",
              "pass-4-steps",
              "w-full max-w-4xl mx-auto rounded-xl object-contain"
            )}
          </div>

          {/* Interactive 4-Step Selector */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {PASS_STEPS.map((step) => {
                const isActive = step.number === activePassStep;
                return (
                  <button
                    key={step.number}
                    type="button"
                    onClick={() => setActivePassStep(step.number)}
                    className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer min-h-[84px] flex flex-col justify-between ${
                      isActive
                        ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/70 ring-1 ring-cyan-400/40 shadow-xs"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-mono font-black ${
                          isActive ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-400"
                        }`}
                      >
                        الخطوة 0{step.number}
                      </span>
                      <span
                        className={`text-[11px] font-mono ${
                          isActive ? "text-cyan-200/80" : "text-slate-500 dark:text-slate-400"
                        }`}
                      >
                        {step.englishKey}
                      </span>
                    </div>
                    <div className="text-xs sm:text-sm font-black mt-2">
                      {step.title}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Step Explanation Box */}
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-black text-[#0a2540] dark:text-white">
                  0{currentStep.number}. {currentStep.title}
                </h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activePassStep <= 1}
                    onClick={() => setActivePassStep((p) => Math.max(1, p - 1))}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-700 dark:text-slate-200 disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    السابق
                  </button>
                  <button
                    type="button"
                    disabled={activePassStep >= 4}
                    onClick={() => setActivePassStep((p) => Math.min(4, p + 1))}
                    className="px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    الخطوة التالية
                  </button>
                </div>
              </div>
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {currentStep.summary}
              </p>
              <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {currentStep.instruction}
              </p>
              <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 rounded-lg p-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100">
                <span className="font-bold">ملاحظة أمان مهمة: </span>
                <span>{currentStep.safetyNote}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderAwarenessSection = () => {
    const selectedPart =
      EXTINGUISHER_PARTS.find((p) => p.id === selectedPartId) ||
      EXTINGUISHER_PARTS[0];

    const inspectionList = [
      "التأكد من وجود الطفاية في موقعها المخصص دون عوائق أو أثاث يحجب الوصول إليها.",
      "مؤشر الضغط (العداد) في المنطقة الخضراء (وبالنسبة لـ CO2 التحقق من الوزن الدوري).",
      "سلامة مسمار الأمان ووجود الختم البلاستيكي غير مقطوع.",
      "سلامة جسم الأسطوانة من الصدأ أو التآكل أو الانبعاجات أو أي تسريب.",
      "مرونة خرطوم التفريغ وسلامة الفوهة أو البوق المخروطي من الانسداد والتشققات.",
      "وضوح ملصق التعليمات وتاريخ الفحص والصيانة الدورية ساري المفعول.",
      "ثبات حامل التثبيت الجداري على الارتفاع المناسب (بحيث يسهل سحبها دون عناء).",
    ];

    const completedChecksCount = Object.values(inspectionChecks).filter(Boolean).length;

    return (
      <div className="space-y-4">
        {/* Topic Selector */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-3 sm:p-4 shadow-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: "parts", label: "أجزاء الطفاية" },
                { id: "inspection", label: "فحص الصلاحية" },
                { id: "mistakes", label: "الأخطاء الشائعة والتحذيرات" },
                { id: "officer_sop", label: "إجراءات رجل الأمن" },
                { id: "evacuation", label: "متى يجب الإخلاء" },
                { id: "electric_oil", label: "حرائق الكهرباء والزيوت" },
              ] as { id: AwarenessTopic; label: string }[]
            ).map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => setAwarenessTopic(topic.id)}
                className={`px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  awarenessTopic === topic.id
                    ? "bg-[#0891b2] text-white shadow-xs"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:border-[#0891b2] dark:hover:border-cyan-400"
                }`}
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. Extinguisher Parts & Functions — 100% Arabic Interactive Diagram */}
        {awarenessTopic === "parts" && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-6 space-y-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#cadce9] dark:border-[#163d61]">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                  أجزاء طفاية الحريق ووظيفة كل جزء
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  اضغط على أي اسم أو سهم أو نقطة على الرسم لعرض نافذة تفصيلية تشرح وظيفة الجزء وكيفية فحصه.
                </p>
              </div>
              <span className="text-xs font-bold text-[#0891b2] dark:text-cyan-300">
                ٨ أجزاء رئيسية · رسم توضيحي تفاعلي
              </span>
            </div>

            {/* Full-Width Centered Interactive Arabic Diagram */}
            <div className="bg-white border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl p-2 sm:p-4 overflow-hidden">
              <div
                dir="ltr"
                className="relative w-full max-w-4xl mx-auto aspect-[4/3] bg-white select-none"
              >
                {/* Clean Centered Original Extinguisher Illustration (Zero English Text) */}
                {renderExtinguisherImage(
                  ANATOMY_DIAGRAM_IMG,
                  "رسم توضيحي لأجزاء طفاية الحريق باللغة العربية",
                  "anatomy-diagram",
                  "w-full h-full object-contain pointer-events-none"
                )}

                {/* Precision Vector Leader Arrows & Clickable Part Hotspots */}
                <svg
                  viewBox="0 0 1000 750"
                  className="absolute inset-0 w-full h-full"
                  aria-label="الأسهم التوضيحية لأجزاء طفاية الحريق"
                >
                  <defs>
                    <marker
                      id="partArrowEmerald"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0a2540" />
                    </marker>
                    <marker
                      id="partArrowGold"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="7"
                      markerHeight="7"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#0891b2" />
                    </marker>
                  </defs>

                  {EXTINGUISHER_PARTS.map((part) => {
                    const isActive =
                      partModal?.id === part.id || selectedPartId === part.id;
                    const startX = part.side === "left" ? 268 : 732;
                    const startY = part.labelY;
                    const elbowX =
                      part.side === "left"
                        ? Math.round((startX + part.targetX) / 2)
                        : Math.round((startX + part.targetX) / 2);

                    const pathD =
                      Math.abs(startY - part.targetY) <= 12
                        ? `M ${startX} ${startY} L ${part.targetX} ${part.targetY}`
                        : `M ${startX} ${startY} L ${elbowX} ${startY} L ${part.targetX} ${part.targetY}`;

                    return (
                      <g
                        key={part.id}
                        className="cursor-pointer"
                        onClick={() => {
                          setSelectedPartId(part.id);
                          setPartModal(part);
                        }}
                      >
                        {/* White halo under arrow for readability */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {/* Crisp leader arrow pointing directly to the part */}
                        <path
                          d={pathD}
                          fill="none"
                          stroke={isActive ? "#0891b2" : "#0a2540"}
                          strokeWidth={isActive ? "3.5" : "2.6"}
                          strokeDasharray={isActive ? undefined : "7 5"}
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          markerEnd={
                            isActive
                              ? "url(#partArrowGold)"
                              : "url(#partArrowEmerald)"
                          }
                        />
                        {/* Interactive clickable target circle on the part */}
                        <circle
                          cx={part.targetX}
                          cy={part.targetY}
                          r={isActive ? "18" : "15"}
                          fill={isActive ? "#0891b2" : "#0a2540"}
                          fillOpacity="0.18"
                          stroke={isActive ? "#0891b2" : "#0a2540"}
                          strokeWidth="2.5"
                        />
                        <circle
                          cx={part.targetX}
                          cy={part.targetY}
                          r="6"
                          fill={isActive ? "#0891b2" : "#0a2540"}
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Crisp Large Arabic Interactive Labels on Left & Right */}
                {EXTINGUISHER_PARTS.map((part) => {
                  const isActive =
                    partModal?.id === part.id || selectedPartId === part.id;
                  const topPercent = `${(part.labelY / 750) * 100}%`;
                  const posStyle: React.CSSProperties =
                    part.side === "left"
                      ? {
                          top: topPercent,
                          left: "1%",
                          transform: "translateY(-50%)",
                          maxWidth: "26.5%",
                        }
                      : {
                          top: topPercent,
                          right: "1%",
                          transform: "translateY(-50%)",
                          maxWidth: "26.5%",
                        };

                  return (
                    <button
                      key={part.id}
                      type="button"
                      dir="rtl"
                      style={posStyle}
                      onClick={() => {
                        setSelectedPartId(part.id);
                        setPartModal(part);
                      }}
                      className={`absolute z-10 w-full px-2 py-1.5 sm:px-3.5 sm:py-2 rounded-xl border text-right transition-all cursor-pointer flex items-center justify-between gap-1.5 shadow-xs ${
                        isActive
                          ? "bg-[#0a2540] text-white border-[#0891b2] ring-2 ring-cyan-400/60"
                          : "bg-white/95 text-[#0a2540] border-[#cadce9] hover:border-[#0891b2] hover:bg-cyan-50/70"
                      }`}
                    >
                      <span className="text-[11px] sm:text-sm md:text-[15px] font-black leading-tight">
                        {part.name}
                      </span>
                      <span
                        className={`w-5 h-5 sm:w-6 sm:h-6 rounded-lg text-[10px] sm:text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${
                          isActive
                            ? "bg-[#0891b2] text-white"
                            : "bg-[#0a2540]/10 text-[#0a2540]"
                        }`}
                      >
                        {part.number}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive 8-Part Quick Cards Grid (Also Opens Modal Window on Click) */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                أو اختر أي جزء من القائمة التالية لعرض الشرح والوظيفة:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {EXTINGUISHER_PARTS.map((part) => {
                  const active = part.id === selectedPart.id;
                  return (
                    <button
                      key={part.id}
                      type="button"
                      onClick={() => {
                        setSelectedPartId(part.id);
                        setPartModal(part);
                      }}
                      className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer min-h-[76px] flex flex-col justify-between ${
                        active
                          ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/70 ring-1 ring-cyan-400/40"
                          : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-black tabular-nums ${
                            active ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-400"
                          }`}
                        >
                          0{part.number}
                        </span>
                        <Eye
                          className={`w-3.5 h-3.5 ${
                            active ? "text-cyan-300" : "text-slate-400"
                          }`}
                        />
                      </div>
                      <span className="text-xs sm:text-sm font-black leading-snug mt-1.5">
                        {part.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 2. Inspection & Readiness */}
        {awarenessTopic === "inspection" && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#cadce9] dark:border-[#163d61]">
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                  كيفية فحص طفايات الحريق والتأكد من صلاحيتها (قائمة الفحص الشهري)
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  جرّب تطبيق خطوات الفحص الميداني السبع على إحدى طفايات الموقع للتدريب العملي:
                </p>
              </div>
              <span className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                تم التحقق: {completedChecksCount} / {inspectionList.length}
              </span>
            </div>

            <div className="space-y-2.5">
              {inspectionList.map((item, idx) => {
                const checked = !!inspectionChecks[idx];
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() =>
                      setInspectionChecks((prev) => ({
                        ...prev,
                        [idx]: !prev[idx],
                      }))
                    }
                    className={`w-full text-right p-3.5 rounded-xl border transition-colors flex items-start gap-3 cursor-pointer ${
                      checked
                        ? "bg-emerald-50/70 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-100"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] border-[#cadce9] dark:border-[#163d61] text-slate-800 dark:text-slate-100 hover:border-[#0891b2] dark:hover:border-cyan-400"
                    }`}
                  >
                    <div
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                        checked
                          ? "bg-emerald-600 border-emerald-600 text-white"
                          : "bg-white dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468]"
                      }`}
                    >
                      {checked && <CheckCircle2 className="w-3.5 h-3.5" />}
                    </div>
                    <span className="text-sm leading-relaxed">{item}</span>
                  </button>
                );
              })}
            </div>

            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200">
              <span className="font-bold text-[#0891b2] dark:text-cyan-300">ملاحظة الصيانة: </span>
              عند اكتشاف انخفاض الضغط أو قطع الختم أو تلف الخرطوم، يجب عزل الطفاية فوراً وتوثيق حالتها في قسم «معدات إطفاء الحريق» وإبلاغ المشرف لاستبدالها أو إعادة تعبئتها لدى جهة معتمدة.
            </div>
          </div>
        )}

        {/* 3. Common Mistakes & Warnings */}
        {awarenessTopic === "mistakes" && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
            <h2 className="text-base sm:text-lg font-black text-rose-800 dark:text-rose-300">
              الأخطاء الشائعة والتحذيرات الميدانية الخطرة
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {[
                {
                  mistake: "استخدام الماء أو الرغوة على الكهرباء أو زيوت الطبخ",
                  why: "يؤدي إلى صعق كهربائي فوري أو تناثر الزيت المشتعل وانفجاره بفعل تبخر الماء.",
                },
                {
                  mistake: "توجيه الفوهة إلى أعلى قمة اللهب بدلاً من قاعدته",
                  why: "يهدر المادة المطفئة في الهواء دون عزل مصدر الوقود المشتعل في الأسفل.",
                },
                {
                  mistake: "الوقوف عكس اتجاه الهواء أو إغلاق طريق الهروب خلفك",
                  why: "يدفع الدخان السام والحرارة نحوك وقد يحاصرك الحريق إذا فشل الإطفاء.",
                },
                {
                  mistake: "ملامسة القمع الأسود لطفاية CO2 باليد العارية",
                  why: "برودة الغاز الشديدة (-78°م) تسبب حروق صقيع بالغة والتصاق الجلد.",
                },
                {
                  mistake: "ترك الموقع وإعطاء الظهر للنار فور انطفاء اللهب الظاهر",
                  why: "الجمر الكامن قد يعاود الاشتعال خلال ثوانٍ؛ يجب المراقبة والتراجع بحذر.",
                },
                {
                  mistake: "استخدام طفاية منتهية الصلاحية أو إرجاع طفاية مستعملة جزئياً لمكانها",
                  why: "تفقد الطفاية ضغطها بعد أي استخدام جزئي؛ يجب إعادة تعبئتها فوراً بعد كل استخدام.",
                },
              ].map((item, idx) => (
                <div
                  key={idx}
                  className="bg-rose-50/50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-4 space-y-1.5"
                >
                  <div className="flex items-start gap-2 text-sm font-black text-rose-900 dark:text-rose-200">
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
                    <span>{item.mistake}</span>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed pr-6">
                    {item.why}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. Security Officer SOP on Discovering Fire */}
        {awarenessTopic === "officer_sop" && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
            <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
              إجراءات رجل الأمن المعتمدة عند اكتشاف حريق (بروتوكول RACE)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                {
                  step: "01. الإنقاذ والإبعاد الفوري (Rescue)",
                  detail:
                    "إبعاد الأشخاص الموجودين في منطقة الخطر المباشر وتوجيههم لأقرب مخرج طوارئ آمن دون تعريض نفسك للخطر.",
                },
                {
                  step: "02. تفعيل الإنذار وطلب المساعدة (Alarm - 998)",
                  detail:
                    "كسر نقطة الإنذار اليدوية فوراً وإبلاغ غرفة العمليات والمدير المناوب والاتصال بالدفاع المدني (998) مع تحديد الموقع بدقة.",
                },
                {
                  step: "03. احتواء الحريق وعزله (Contain)",
                  detail:
                    "إغلاق الأبواب والنوافذ المقاومة للحريق خلفك أثناء الإخلاء لمنع انتشار الدخان وتدفق الأكسجين، وفصل التيار/الغاز إن أمكن بأمان.",
                },
                {
                  step: "04. الإطفاء الآمن أو الإخلاء الكامل (Extinguish / Evacuate)",
                  detail:
                    "إذا كان الحريق صغيراً في بدايته ومسار الخروج خلفك آمناً، استخدم الطفاية المناسبة بطريقة PASS؛ وإلا فأخلِ فوراً لنقطة التجمع.",
                },
              ].map((card, i) => (
                <div
                  key={i}
                  className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-2"
                >
                  <h3 className="text-sm font-black text-[#0891b2] dark:text-cyan-300">
                    {card.step}
                  </h3>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {card.detail}
                  </p>
                </div>
              ))}
            </div>

            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border border-cyan-400/40 text-white rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <PhoneCall className="w-5 h-5 text-cyan-300 shrink-0" />
                <div>
                  <div className="text-xs text-cyan-200/90">
                    رقم طوارئ الدفاع المدني المعتمد في المملكة
                  </div>
                  <div className="text-base font-black">
                    الاتصال الفوري: 998 — عند أي حريق يتعدى المرحلة الأولية
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. When to Evacuate & NOT Fight Fire */}
        {awarenessTopic === "evacuation" && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
            <div className="bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/35 rounded-xl p-4 flex items-start gap-3">
              <DoorOpen className="w-6 h-6 text-rose-700 dark:text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-black text-rose-950 dark:text-rose-200">
                  الإخلاء وطلب المساعدة لهما الأولوية المطلقة عند وجود خطر
                </h2>
                <p className="text-xs sm:text-sm text-rose-900 dark:text-rose-100 leading-relaxed">
                  سلامتك وسلامة المراجعين والموظفين أهم من أي ممتلكات. أوقف محاولة الإطفاء وأخلِ المكان فوراً وأغلق الباب خلفك إذا تحقّق أيٌّ من الحالات التالية:
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                "إذا انتشر الحريق خارج نطاق بدايته (أكبر من حجم سلة مهملات صغيرة) أو وصل للسقف.",
                "إذا تصاعد دخان أسود كثيف أو حرارة شديدة تجعل التنفس والرؤية صعبة.",
                "إذا كان الحريق يهدد مخرج الطوارئ أو يقف بينك وبين طريق الهروب الآمن.",
                "إذا لم تعرف المادة المشتعلة أو كان هناك خطر مواد كيميائية أو أسطوانات غاز أو انفجار.",
                "إذا بدأت استخدام طفاية واحدة ولم ينحسر اللهب خلال 10–15 ثانية أو نفدت الطفاية.",
                "إذا لم تكن الطفاية المتوفرة مناسبة لنوع الحريق (مثل وجود ماء فقط أمام حريق كهربائي أو زيت).",
              ].map((rule, idx) => (
                <div
                  key={idx}
                  className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3.5 flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-100"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-1" />
                  <span className="leading-relaxed">{rule}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. Electrical & Cooking Oil Fires */}
        {awarenessTopic === "electric_oil" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Electrical Fires */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#cadce9] dark:border-[#163d61]">
                <div className="w-10 h-10 rounded-xl bg-[#0891b2] text-white flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    التعامل مع الحرائق الكهربائية (الفئة C)
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    لوحات التوزيع · السيرفرات · المكيفات · الأسلاك
                  </span>
                </div>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                  <span>
                    <strong>افصل المصدر الكهربائي أولاً</strong> من القاطع الرئيسي إذا أمكن الوصول إليه بأمان دون لمس أجزاء موصلة أو مبللة.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                  <span>
                    استخدم <strong>طفاية CO2</strong> (الخيار الأول لغرف السيرفرات والأجهزة لأنها لا تترك أثراً) أو <strong>البودرة الجافة ABC</strong> عند عدم توفر CO2.
                  </span>
                </li>
                <li className="flex items-start gap-2 text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>ممنوع استخدام الماء أو الرغوة نهائياً</strong> لتفادي الصعق الكهربائي المميت.
                  </span>
                </li>
              </ul>
            </div>

            {/* Cooking Oil Fires */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 space-y-3 shadow-xs">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#cadce9] dark:border-[#163d61]">
                <div className="w-10 h-10 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                  <Utensils className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 dark:text-white">
                    التعامل مع حرائق زيوت الطبخ (الفئة K)
                  </h3>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    المقالي العميقة · المطابخ · الشحوم الساخنة
                  </span>
                </div>
              </div>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                  <span>
                    <strong>أغلق مصدر الحرارة</strong> (الغاز أو مفتاح الموقد الكهربائي) إذا أمكن بأمان، ولا تحاول حمل القدر المشتعل أو تحريكه أبداً.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-1" />
                  <span>
                    استخدم <strong>طفاية المواد الكيميائية الرطبة (الشريط الأصفر)</strong> بذراع الرش الطويل لتكوين طبقة صابونية عازلة، أو غطِّ المقلاة ببطانية الحريق بهدوء لخنق الأكسجين.
                  </span>
                </li>
                <li className="flex items-start gap-2 text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-xl p-3">
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>
                    <strong>ممنوع سكب الماء نهائياً</strong> لأنه يتسبب بانفجار بخاري يقذف الزيت الملتهب في المكان.
                  </span>
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderQuizSection = () => {
    return (
      <div className="space-y-4">
        {/* Quiz Header Info */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
              الاختبار التفاعلي للسلامة من الحرائق واستخدام الطفايات
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              المتقدم: <strong className="text-slate-900 dark:text-white">{user?.name}</strong>{" "}
              ({user?.employeeId}) · درجة النجاح المعتمدة:{" "}
              <strong className="font-mono">{passingScore} / 100</strong>
            </p>
          </div>
          <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl px-3.5 py-2 font-mono tabular-nums">
            تمت الإجابة: {answeredCount} / {totalQuizCount}
          </div>
        </div>

        {/* Graded Result View */}
        {latestQuizResult ? (
          <div className="space-y-4">
            <div
              className={`rounded-2xl border p-5 sm:p-6 ${
                latestQuizResult.passed
                  ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-100"
                  : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/35 text-rose-950 dark:text-rose-100"
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-white ${
                      latestQuizResult.passed ? "bg-emerald-600" : "bg-rose-600"
                    }`}
                  >
                    {latestQuizResult.passed ? (
                      <Award className="w-6 h-6" />
                    ) : (
                      <AlertTriangle className="w-6 h-6" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-lg font-black">
                      {latestQuizResult.passed
                        ? "ناجح — تم اجتياز التدريب بنجاح"
                        : "لم يتم الاجتياز — يرجى المراجعة وإعادة المحاولة"}
                    </h3>
                    <p className="text-xs sm:text-sm opacity-90">
                      {latestQuizResult.userName} · الرقم الوظيفي{" "}
                      {latestQuizResult.employeeId} · بتاريخ{" "}
                      {latestQuizResult.date} الساعة {latestQuizResult.time}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold">
                      الإجابات الصحيحة:{" "}
                      <span className="font-mono">
                        {latestQuizResult.correctCount} من{" "}
                        {latestQuizResult.totalQuestions}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="bg-white/90 dark:bg-[#081d33]/90 border border-[#cadce9] dark:border-cyan-500/30 rounded-xl px-5 py-3 text-center shrink-0">
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    الدرجة النهائية
                  </div>
                  <div
                    className={`text-3xl font-black font-mono tabular-nums ${
                      latestQuizResult.passed
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-rose-700 dark:text-rose-300"
                    }`}
                  >
                    {latestQuizResult.score}
                    <span className="text-sm text-slate-500 dark:text-slate-400 font-normal">
                      {" "}
                      / 100
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-4 mt-4 border-t border-black/10 dark:border-white/15 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>إعادة إجراء الاختبار</span>
                </button>
                {isManager && (
                  <button
                    type="button"
                    onClick={() => setActiveTab("supervisor")}
                    className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 hover:border-[#0891b2] dark:hover:border-cyan-400 cursor-pointer transition-colors"
                  >
                    <span>عرض لوحة المشرف</span>
                  </button>
                )}
              </div>
            </div>

            {/* Per-Question Answer Review */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
              <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
                مراجعة الإجابات والتصحيح التلقائي
              </h3>
              <div className="space-y-3">
                {latestQuizResult.answersDetail.map((ans, idx) => (
                  <div
                    key={ans.questionId}
                    className={`rounded-xl border p-4 space-y-2 ${
                      ans.isCorrect
                        ? "bg-emerald-50/40 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30"
                        : "bg-rose-50/40 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                        {idx + 1}. {ans.question}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-black shrink-0 ${
                          ans.isCorrect
                            ? "text-emerald-700 dark:text-emerald-300"
                            : "text-rose-700 dark:text-rose-300"
                        }`}
                      >
                        {ans.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>صحيحة (+10)</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4" />
                            <span>خاطئة (0)</span>
                          </>
                        )}
                      </span>
                    </div>
                    <div className="text-xs space-y-1 text-slate-700 dark:text-slate-200">
                      <div>
                        <span className="font-bold">إجابتك: </span>
                        <span
                          className={
                            ans.isCorrect
                              ? "text-emerald-800 dark:text-emerald-300"
                              : "text-rose-800 dark:text-rose-300"
                          }
                        >
                          {ans.selectedOption}
                        </span>
                      </div>
                      {!ans.isCorrect && (
                        <div>
                          <span className="font-bold text-emerald-800 dark:text-emerald-300">
                            الإجابة الصحيحة:{" "}
                          </span>
                          <span className="text-emerald-900 dark:text-emerald-200 font-semibold">
                            {ans.correctOption}
                          </span>
                        </div>
                      )}
                      <div className="text-slate-600 dark:text-slate-300 pt-1">
                        <span className="font-bold text-slate-800 dark:text-white">الشرح: </span>
                        {ans.explanation}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* Interactive Questions Form */
          <form onSubmit={handleSubmitQuiz} className="space-y-3.5">
            {FIRE_TRAINING_QUIZ_QUESTIONS.map((q, qIndex) => {
              const selectedOpt = quizAnswers[q.id];
              return (
                <div
                  key={q.id}
                  className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                      <span className="font-mono text-[#0891b2] dark:text-cyan-400 ml-1.5">
                        {qIndex + 1}.
                      </span>
                      {q.question}
                    </h3>
                    <span className="text-[11px] font-mono font-bold text-slate-400 dark:text-slate-500 shrink-0">
                      10 درجات
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2">
                    {q.options.map((opt, oIndex) => {
                      const isChosen = selectedOpt === oIndex;
                      return (
                        <button
                          key={oIndex}
                          type="button"
                          onClick={() => handleSelectOption(q.id, oIndex)}
                          className={`w-full text-right p-3.5 min-h-[46px] rounded-xl border text-xs sm:text-sm transition-all flex items-center gap-3 cursor-pointer ${
                            isChosen
                              ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/70 ring-1 ring-cyan-400/40 font-bold"
                              : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400"
                          }`}
                        >
                          <span
                            className={`w-5 h-5 rounded-full border flex items-center justify-center text-[11px] font-mono shrink-0 ${
                              isChosen
                                ? "border-cyan-300 bg-[#0891b2] text-white font-black"
                                : "border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#06182c] text-slate-500 dark:text-slate-400"
                            }`}
                          >
                            {oIndex + 1}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {quizError && (
              <div className="bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/35 text-rose-900 dark:text-rose-200 rounded-xl p-3.5 text-xs sm:text-sm font-bold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>{quizError}</span>
              </div>
            )}

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
              <div className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                تأكد من مراجعة جميع إجاباتك ({answeredCount} / {totalQuizCount}
                ). يتم التصحيح وحفظ الدرجة تلقائياً في سجل المشرف.
              </div>
              <button
                type="submit"
                disabled={submittingQuiz}
                className="px-6 py-3 min-h-[46px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-black shadow-xs transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                {submittingQuiz
                  ? "جاري التصحيح وحفظ النتيجة..."
                  : "اعتماد الإجابات وحساب الدرجة"}
              </button>
            </div>
          </form>
        )}

        {/* Personal Past Attempts Table */}
        {personalResults.length > 0 && (
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              سجل محاولاتك السابقة ({personalResults.length})
            </h3>
            <div className="overflow-x-auto rounded-xl border border-[#cadce9] dark:border-[#163d61]">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead>
                  <tr className="bg-[#0a2540] dark:bg-[#06182c] text-white border-b border-[#cadce9] dark:border-[#163d61]">
                    <th className="py-2.5 px-3 font-bold">التاريخ</th>
                    <th className="py-2.5 px-3 font-bold">الوقت</th>
                    <th className="py-2.5 px-3 font-bold">الدرجة</th>
                    <th className="py-2.5 px-3 font-bold">النتيجة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                  {personalResults.map((att) => (
                    <tr key={att.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {att.date}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {att.time}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-black tabular-nums text-slate-900 dark:text-white">
                        {att.score} / 100
                      </td>
                      <td className="py-2.5 px-3 font-bold">
                        {att.passed ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>ناجح</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-300">
                            <XCircle className="w-4 h-4" />
                            <span>لم يجتز</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderVideosSection = () => {
    const speechSupported =
      typeof window !== "undefined" && "speechSynthesis" in window;

    const getActiveChapter = (
      chapters: TrainingVideoChapter[],
      currentTime: number
    ): TrainingVideoChapter => {
      return (
        chapters.find(
          (ch) => currentTime >= ch.startTime && currentTime < ch.endTime
        ) || chapters[0]
      );
    };

    const handleTogglePlay = (videoId: string) => {
      const el = videoRefs.current[videoId];
      if (!el) return;
      if (el.paused) {
        Object.entries(videoRefs.current).forEach(([otherId, otherEl]) => {
          if (otherId !== videoId && otherEl && !otherEl.paused) {
            otherEl.pause();
          }
        });
        el.play()?.catch(() => {});
      } else {
        el.pause();
      }
    };

    const handleSeekChapter = (
      videoId: string,
      chapter: TrainingVideoChapter
    ) => {
      const el = videoRefs.current[videoId];
      if (!el) return;
      Object.entries(videoRefs.current).forEach(([otherId, otherEl]) => {
        if (otherId !== videoId && otherEl && !otherEl.paused) {
          otherEl.pause();
        }
      });
      el.currentTime = chapter.startTime + 0.05;
      setVideoTimes((prev) => ({ ...prev, [videoId]: chapter.startTime }));
      el.play()?.catch(() => {});
      if (narrationEnabled[videoId]) {
        speakVideoChapter(videoId, chapter);
      }
    };

    return (
      <div className="space-y-5">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
              الفيديوهات التوضيحية للسلامة والوقاية والإطفاء
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              مقاطع تدريبية مبسطة توضح التعامل مع الحريق والإنذار والإخلاء والطفاية وبطانية الحريق ومخاطر الدخان ومهام الأمن.
            </p>
          </div>
          <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] px-3 py-2 rounded-xl shrink-0">
            {TRAINING_VIDEOS.length} مقاطع توعوية معتمدة للتدريب
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {TRAINING_VIDEOS.map((video) => {
            const currentTime = videoTimes[video.id] || 0;
            const activeChapter = getActiveChapter(video.chapters, currentTime);
            const isPlaying = Boolean(videoPlaying[video.id]);
            const isNarrationOn = Boolean(narrationEnabled[video.id]);

            return (
              <div
                key={video.id}
                className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs flex flex-col"
              >
                {/* Video Card Header */}
                <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b border-cyan-400/40 text-white px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-bold text-cyan-300">
                      {video.badge} · المدة {video.durationLabel}
                    </div>
                    <h3 className="text-sm sm:text-base font-black text-white mt-0.5">
                      {video.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleTogglePlay(video.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black shadow-xs cursor-pointer transition-colors"
                    >
                      {isPlaying ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          <span>إيقاف مؤقت</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          <span>تشغيل الفيديو</span>
                        </>
                      )}
                    </button>

                    {speechSupported && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !isNarrationOn;
                          setNarrationEnabled((prev) => ({
                            ...prev,
                            [video.id]: next,
                          }));
                          if (next) {
                            speakVideoChapter(video.id, activeChapter);
                          } else {
                            stopSpeechNarration();
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                          isNarrationOn
                            ? "bg-white text-[#0a2540]"
                            : "bg-white/10 border border-white/20 text-white hover:bg-white/20"
                        }`}
                        title="تشغيل أو إيقاف الشرح الصوتي المرافق"
                      >
                        {isNarrationOn ? (
                          <Volume2 className="w-4 h-4 text-[#0891b2]" />
                        ) : (
                          <VolumeX className="w-4 h-4 text-cyan-300" />
                        )}
                        <span className="hidden sm:inline">
                          {isNarrationOn ? "الصوت مفعل" : "شرح صوتي"}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Subtitle Description */}
                <div className="px-4 sm:px-5 py-2.5 bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#163d61] text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {video.subtitle}
                </div>

                {/* Native HTML5 Video Player */}
                <div className="bg-[#051424] relative">
                  <video
                    ref={(el) => {
                      videoRefs.current[video.id] = el;
                    }}
                    src={video.videoUrl}
                    poster={video.posterImg}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full aspect-video block"
                    onPlay={() => {
                      setVideoPlaying((prev) => ({ ...prev, [video.id]: true }));
                      if (narrationEnabled[video.id]) {
                        speakVideoChapter(video.id, activeChapter);
                      }
                    }}
                    onPause={() => {
                      setVideoPlaying((prev) => ({ ...prev, [video.id]: false }));
                      stopSpeechNarration();
                    }}
                    onEnded={() => {
                      setVideoPlaying((prev) => ({ ...prev, [video.id]: false }));
                      lastSpokenChapterRef.current[video.id] = 0;
                      stopSpeechNarration();
                    }}
                    onTimeUpdate={(e) => {
                      const t = e.currentTarget.currentTime;
                      setVideoTimes((prev) => ({ ...prev, [video.id]: t }));
                      const ch = getActiveChapter(video.chapters, t);
                      if (
                        narrationEnabled[video.id] &&
                        !e.currentTarget.paused &&
                        lastSpokenChapterRef.current[video.id] !== ch.stepNumber
                      ) {
                        speakVideoChapter(video.id, ch);
                      }
                    }}
                  />
                </div>

                {/* Synchronized Arabic Caption Panel */}
                <div className="p-4 sm:p-5 bg-[#f7fbfe] dark:bg-[#06182c] border-t border-[#cadce9] dark:border-[#163d61] space-y-3 flex-1 flex flex-col justify-between">
                  <div className="bg-white dark:bg-[#081d33] border border-cyan-200 dark:border-cyan-500/30 rounded-xl p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-black text-[#0891b2] dark:text-cyan-300">
                        {activeChapter.title}
                      </span>
                      <span className="text-[11px] font-mono font-bold text-slate-500 dark:text-slate-400 tabular-nums">
                        المرحلة {activeChapter.stepNumber} / {video.chapters.length}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                      {activeChapter.caption}
                    </p>
                    <p className="text-[11px] sm:text-xs text-cyan-950 dark:text-cyan-100 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200/80 dark:border-cyan-500/30 rounded-lg px-2.5 py-1.5 leading-relaxed">
                      <strong>تنبيه السلامة:</strong> {activeChapter.safetyTip}
                    </p>
                  </div>

                  {/* Interactive Stage Jump Buttons */}
                  <div>
                    <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mb-2">
                      مراحل الفيديو (اضغط للانتقال مباشرة إلى الخطوة):
                    </div>
                    <div
                      className={`grid gap-2 ${
                        video.chapters.length === 3
                          ? "grid-cols-1 sm:grid-cols-3"
                          : "grid-cols-2 sm:grid-cols-4"
                      }`}
                    >
                      {video.chapters.map((ch) => {
                        const isActive =
                          activeChapter.stepNumber === ch.stepNumber;
                        const mm = String(Math.floor(ch.startTime / 60)).padStart(
                          2,
                          "0"
                        );
                        const ss = String(Math.floor(ch.startTime % 60)).padStart(
                          2,
                          "0"
                        );
                        return (
                          <button
                            key={ch.stepNumber}
                            type="button"
                            onClick={() => handleSeekChapter(video.id, ch)}
                            className={`text-right p-2.5 min-h-[48px] rounded-xl border transition-colors cursor-pointer flex flex-col justify-between gap-1 ${
                              isActive
                                ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] border-cyan-400/70 ring-1 ring-cyan-400/40 text-white"
                                : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:border-[#0891b2] dark:hover:border-cyan-400"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`text-[11px] font-black ${
                                  isActive ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-400"
                                }`}
                              >
                                خطوة {ch.stepNumber}
                              </span>
                              <span
                                className={`text-[10px] font-mono tabular-nums ${
                                  isActive ? "text-cyan-200/80" : "text-slate-400 dark:text-slate-500"
                                }`}
                              >
                                {mm}:{ss}
                              </span>
                            </div>
                            <span className="text-[11px] font-bold leading-snug line-clamp-2">
                              {ch.title.replace(/^[١٢٣٤]\.\s*/, "")}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderSupervisorSection = () => {
    if (!isManager) {
      return (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-6 text-center space-y-2 shadow-xs">
          <ShieldAlert className="w-10 h-10 text-amber-600 dark:text-amber-400 mx-auto" />
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            لوحة المشرف مخصصة لإدارة المنظومة فقط
          </h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            يمكنك إجراء الاختبار والاطلاع على سجل درجاتك الشخصية من تبويب «الاختبارات والتدريب».
          </p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* Print-Only Formal Header */}
        <div className="hidden print:block border-b-2 border-[#0a2540] pb-4 mb-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-black text-[#0a2540]">
                منظومة الأمن والسلامة — التقرير الإحصائي للتوعية والتدريب على طفايات الحريق
              </h1>
              <p className="text-xs text-slate-600 mt-1">
                المشرف العام: {user?.name} · تاريخ الطباعة:{" "}
                {new Date().toISOString().slice(0, 10)}
              </p>
            </div>
            <div className="text-left text-xs font-mono">
              نسبة الاجتياز المعتمدة: {summary.passRate}%
            </div>
          </div>
        </div>

        {/* Controls Header */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 print:hidden shadow-xs">
          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
              لوحة المشرف — سجل التدريب والاختبارات
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
              متابعة فورية لدرجات الموظفين، حالة الإكمال، ونسبة اجتياز التدريب على مستوى الفرع.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => fetchTrainingData(false)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[42px] rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-800 dark:text-slate-100 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RefreshCw
                className={`w-4 h-4 ${loadingResults ? "animate-spin" : ""}`}
              />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[42px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shadow-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Printer className="w-4 h-4 text-cyan-100" />
              <span>طباعة التقرير الإحصائي</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              إجمالي الموظفين
            </div>
            <div className="text-2xl font-black text-[#0a2540] dark:text-white font-mono tabular-nums mt-1">
              {summary.totalEmployees}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              أكمل الاختبار: {summary.completedCount}
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              المجتازون (ناجحون)
            </div>
            <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 font-mono tabular-nums mt-1">
              {summary.passedCount}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              لم يجتز: {summary.failedCount} · بانتظار: {summary.notStartedCount}
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              نسبة اجتياز التدريب
            </div>
            <div className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums mt-1">
              {summary.passRate}%
            </div>
            <div className="w-full h-2 bg-slate-100 dark:bg-[#06182c] rounded-full overflow-hidden mt-2">
              <div
                className="h-full bg-[#0891b2] dark:bg-cyan-400 transition-all"
                style={{ width: `${summary.passRate}%` }}
              />
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
            <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
              متوسط الدرجات
            </div>
            <div className="text-2xl font-black text-amber-700 dark:text-amber-300 font-mono tabular-nums mt-1">
              {summary.averageScore}
              <span className="text-xs font-normal text-slate-500 dark:text-slate-400"> / 100</span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              إجمالي المحاولات: {summary.totalAttempts}
            </div>
          </div>
        </div>

        {/* Search & Filter Controls */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 print:hidden shadow-xs">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={supervisorSearch}
              onChange={(e) => setSupervisorSearch(e.target.value)}
              placeholder="بحث باسم الموظف أو الرقم الوظيفي..."
              className="w-full pr-9 pl-3 py-2 min-h-[42px] rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 text-xs sm:text-sm focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: "all", label: "الكل" },
                { id: "passed", label: "اجتاز التدريب" },
                { id: "failed", label: "لم يجتز" },
                { id: "not_started", label: "لم يختبر بعد" },
              ] as {
                id: "all" | "passed" | "failed" | "not_started";
                label: string;
              }[]
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSupervisorFilter(f.id)}
                className={`px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  supervisorFilter === f.id
                    ? "bg-[#0891b2] text-white shadow-xs"
                    : "bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:border-[#0891b2] dark:hover:border-cyan-400"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Employee Training Status Table */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#163d61] flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              سجل الموظفين التدريبي ({filteredEmployeeStatus.length})
            </h3>
          </div>

          {filteredEmployeeStatus.length === 0 ? (
            <div className="p-8 text-center space-y-2 text-slate-500 dark:text-slate-400 text-sm">
              <ClipboardCheck className="w-9 h-9 mx-auto text-slate-300 dark:text-slate-600" />
              <p className="font-bold text-slate-700 dark:text-slate-200">
                لا توجد بيانات موظفين مطابقة للعرض حالياً
              </p>
              <p className="text-xs">
                يتم إدراج كافة الموظفين المضافين في إدارة الموظفين تلقائياً هنا لمتابعة إكمالهم للتدريب والاختبار.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-[#0a2540] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#163d61] text-white">
                  <tr>
                    <th className="py-3 px-4 font-bold">اسم الموظف</th>
                    <th className="py-3 px-4 font-bold">الرقم الوظيفي</th>
                    <th className="py-3 px-4 font-bold">حالة التدريب</th>
                    <th className="py-3 px-4 font-bold">آخر درجة</th>
                    <th className="py-3 px-4 font-bold">أعلى درجة</th>
                    <th className="py-3 px-4 font-bold">تاريخ آخر تدريب</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                  {filteredEmployeeStatus.map((emp) => (
                    <tr key={emp.userId} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        <div>{emp.userName}</div>
                        <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {emp.title}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {emp.employeeId}
                      </td>
                      <td className="py-3 px-4 font-bold">
                        {emp.status === "passed" && (
                          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-4 h-4 shrink-0" />
                            <span>مكتمل — ناجح</span>
                          </span>
                        )}
                        {emp.status === "failed" && (
                          <span className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                            <XCircle className="w-4 h-4 shrink-0" />
                            <span>غير مجتاز</span>
                          </span>
                        )}
                        {emp.status === "not_started" && (
                          <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-300">
                            <Clock className="w-4 h-4 shrink-0" />
                            <span>لم يختبر بعد</span>
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono font-black tabular-nums text-slate-900 dark:text-white">
                        {emp.latestScore !== null ? `${emp.latestScore} / 100` : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {emp.bestScore !== null ? `${emp.bestScore} / 100` : "—"}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {emp.lastTrainingDate
                          ? `${emp.lastTrainingDate} (${emp.lastTrainingTime || ""})`
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* All Recorded Quiz Attempts */}
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#163d61]">
            <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              سجل محاولات الاختبار المسجلة ({results.length})
            </h3>
          </div>
          {results.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              لم يتم تسليم أي محاولات اختبار حتى الآن.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs sm:text-sm">
                <thead className="bg-[#0a2540] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#163d61] text-white">
                  <tr>
                    <th className="py-3 px-4 font-bold">الاسم</th>
                    <th className="py-3 px-4 font-bold">الرقم الوظيفي</th>
                    <th className="py-3 px-4 font-bold">الدرجة</th>
                    <th className="py-3 px-4 font-bold">الحالة</th>
                    <th className="py-3 px-4 font-bold">التاريخ والوقت</th>
                    <th className="py-3 px-4 font-bold print:hidden">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                  {results.map((r) => (
                    <tr key={r.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white">
                        {r.userName}
                        {r.role === "manager" && (
                          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400 mr-1.5">
                            (تجربة مشرف)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {r.employeeId}
                      </td>
                      <td className="py-3 px-4 font-mono font-black tabular-nums text-slate-900 dark:text-white">
                        {r.score} / 100
                      </td>
                      <td className="py-3 px-4 font-bold">
                        {r.passed ? (
                          <span className="text-emerald-700 dark:text-emerald-300">ناجح</span>
                        ) : (
                          <span className="text-rose-700 dark:text-rose-300">لم يجتز</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
                          <span>
                            {r.date} {r.time}
                          </span>
                        </span>
                      </td>
                      <td className="py-3 px-4 print:hidden">
                        <button
                          type="button"
                          onClick={() => setDeletingAttempt(r)}
                          className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer transition-colors"
                          title="حذف المحاولة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  };

  // =========================================================================
  // MAIN COMPONENT LAYOUT
  // =========================================================================
  const sectionTabs: { id: GuideSectionTab; label: string; icon: React.ElementType; managerOnly?: boolean }[] = [
    { id: "types", label: "أنواع الطفايات", icon: Flame },
    { id: "classes", label: "تصنيف الحرائق", icon: ShieldAlert },
    { id: "usage", label: "طريقة الاستخدام", icon: BookOpen },
    { id: "videos", label: "الفيديوهات التوضيحية", icon: PlayCircle },
    { id: "awareness", label: "التوعية والسلامة", icon: ShieldCheck },
    { id: "quiz", label: "الاختبارات والتدريب", icon: Award },
    { id: "supervisor", label: "لوحة المشرف", icon: ClipboardCheck, managerOnly: true },
  ];

  return (
    <div
      className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 print:bg-white print:text-slate-900 flex flex-col font-sans overflow-y-auto pb-24 lg:pb-8 select-none transition-colors"
      dir="rtl"
    >
      {/* Top App Bar */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-4 sm:px-6 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-sm print:hidden">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-2 -mr-2 text-white hover:text-cyan-300 transition-colors cursor-pointer"
              title="رجوع"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
          <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-sm sm:text-base font-black text-white">
              دليل طفايات الحريق والتوعية والتدريب
            </h1>
            <p className="text-[11px] text-cyan-200/90 hidden sm:block">
              مرجع السلامة الميداني · التصنيفات المعتمدة · الاختبار التدريبي وسجل المشرف
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs font-bold bg-rose-500/15 border border-rose-400/40 text-rose-200 px-3 py-1.5 rounded-xl whitespace-nowrap shrink-0">
          <PhoneCall className="w-4 h-4 text-rose-300" />
          <span>الطوارئ: 998</span>
        </div>
      </div>

      {/* Section Segmented Navigation */}
      <div className="bg-white dark:bg-[#081d33] border-b border-[#cadce9] dark:border-cyan-500/25 px-3 sm:px-6 py-2.5 sticky top-[58px] sm:top-[64px] z-20 print:hidden">
        <div className="max-w-[1320px] mx-auto flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {sectionTabs
            .filter((t) => !t.managerOnly || isManager)
            .map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    if (tab.id !== "types") setSelectedExtinguisher(null);
                  }}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[#0891b2] text-white shadow-xs"
                      : "bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200 hover:border-[#0891b2] dark:hover:border-cyan-400"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-white" : "text-[#0891b2] dark:text-cyan-400"
                    }`}
                  />
                  <span>{tab.label}</span>
                </button>
              );
            })}
        </div>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 pt-3 print:hidden">
          <div
            className={`rounded-xl border px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-between gap-2 ${
              toast.type === "success"
                ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-900 dark:text-emerald-200"
                : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/35 text-rose-900 dark:text-rose-200"
            }`}
          >
            <span>{toast.text}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Container */}
      <div className="p-3 sm:p-5 lg:p-6 max-w-[1320px] w-full mx-auto">
        {activeTab === "types" && renderTypesSection()}
        {activeTab === "classes" && renderClassesSection()}
        {activeTab === "usage" && renderUsageSection()}
        {activeTab === "videos" && renderVideosSection()}
        {activeTab === "awareness" && renderAwarenessSection()}
        {activeTab === "quiz" && renderQuizSection()}
        {activeTab === "supervisor" && renderSupervisorSection()}
      </div>

      {/* Interactive Part Detail Window Modal */}
      {partModal && (() => {
        const currentIdx = EXTINGUISHER_PARTS.findIndex(
          (p) => p.id === partModal.id
        );
        const prevPart =
          currentIdx > 0 ? EXTINGUISHER_PARTS[currentIdx - 1] : null;
        const nextPart =
          currentIdx >= 0 && currentIdx < EXTINGUISHER_PARTS.length - 1
            ? EXTINGUISHER_PARTS[currentIdx + 1]
            : null;

        return (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setPartModal(null)}
          >
            <div
              className="bg-white dark:bg-[#081d33] rounded-2xl max-w-lg w-full overflow-hidden border border-[#cadce9] dark:border-cyan-500/30 shadow-2xl"
              dir="rtl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b border-cyan-400/40 text-white px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-9 h-9 rounded-xl bg-[#0891b2] text-white font-black text-base flex items-center justify-center shrink-0 tabular-nums border border-cyan-300/40">
                    {partModal.number}
                  </span>
                  <div>
                    <div className="text-[11px] text-cyan-200/90 font-semibold">
                      أجزاء طفاية الحريق · الجزء {partModal.number} من 8
                    </div>
                    <h3 className="text-base sm:text-lg font-black text-white">
                      {partModal.name}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPartModal(null)}
                  className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer transition-colors"
                  title="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-black text-[#0891b2] dark:text-cyan-300">
                    وظيفة الجزء
                  </div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white leading-relaxed">
                    {partModal.functionDesc}
                  </p>
                </div>

                <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-1.5">
                  <div className="text-xs font-black text-[#0891b2] dark:text-cyan-300">
                    شرح مبسط
                  </div>
                  <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {partModal.simpleExplanation}
                  </p>
                </div>

                <div className="bg-emerald-50/80 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-xl p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-black text-emerald-900 dark:text-emerald-300">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>نقطة الفحص والصلاحية</span>
                  </div>
                  <p className="text-xs sm:text-sm text-emerald-950 dark:text-emerald-100 leading-relaxed">
                    {partModal.inspectionNote}
                  </p>
                </div>
              </div>

              {/* Modal Footer Navigation */}
              <div className="bg-[#f7fbfe] dark:bg-[#06182c] border-t border-[#cadce9] dark:border-[#163d61] px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {prevPart && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPartId(prevPart.id);
                        setPartModal(prevPart);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-white dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-800 dark:text-slate-100 hover:border-[#0891b2] dark:hover:border-cyan-400 cursor-pointer transition-colors"
                    >
                      <ChevronRight className="w-4 h-4" />
                      <span>السابق</span>
                    </button>
                  )}
                  {nextPart && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPartId(nextPart.id);
                        setPartModal(nextPart);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
                    >
                      <span>التالي: {nextPart.name}</span>
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setPartModal(null)}
                  className="px-4 py-2 min-h-[40px] rounded-xl bg-slate-100 dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer transition-colors"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Fullscreen Image Lightbox Modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b border-cyan-400/40 text-white flex items-center justify-between">
              <span className="text-sm font-bold">{lightboxImage.title}</span>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#f7fbfe] dark:bg-[#06182c] flex items-center justify-center max-h-[80vh] overflow-auto">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[72vh] w-auto object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Inline Delete Attempt Confirmation Modal */}
      {deletingAttempt && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDeletingAttempt(null)}
        >
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl max-w-md w-full p-5 space-y-4 border border-[#cadce9] dark:border-cyan-500/30 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-black text-rose-700 dark:text-rose-300">
              تأكيد حذف سجل الاختبار
            </h3>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              هل تريد حذف محاولة الاختبار الخاصة بـ{" "}
              <strong>{deletingAttempt.userName}</strong> بتاريخ{" "}
              <span className="font-mono">{deletingAttempt.date}</span> (الدرجة:{" "}
              <span className="font-mono font-bold">
                {deletingAttempt.score}/100
              </span>
              )؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingAttempt(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-[#123960] cursor-pointer transition-colors"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingLoading}
                onClick={handleDeleteAttempt}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition-colors"
              >
                {deletingLoading ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
