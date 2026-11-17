import React, { useState, useEffect, useMemo, useRef } from "react";
import {
  HeartPulse,
  ChevronRight,
  PhoneCall,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  PlayCircle,
  Play,
  Pause,
  Volume2,
  VolumeX,
  BookOpen,
  ClipboardCheck,
  Users,
  ShieldCheck,
  Search,
  Printer,
  Trash2,
  RefreshCw,
  ZoomIn,
  X,
  RotateCcw,
  Eye,
  Clock,
  Award,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  FIRST_AID_TOPICS,
  FIRST_AID_MEDICAL_DISCLAIMER,
  TRUSTED_MEDICAL_SOURCES,
  FirstAidTopicGuide,
  FirstAidVideoChapter,
} from "../data/firstAidData";
import {
  FirstAidTopicId,
  FirstAidProgressRecord,
  FirstAidEmployeeStatus,
  FirstAidSummary,
} from "../types";
import { useSyncRefresh } from "../utils/syncBus";

interface FirstAidCenterViewProps {
  onBack?: () => void;
}

type CenterTab = "topics" | "sources" | "supervisor";

interface QuizFeedbackItem {
  questionId: string;
  question: string;
  selectedIndex: number;
  selectedOption: string;
  correctIndex: number;
  correctOption: string;
  isCorrect: boolean;
  explanation: string;
}

interface QuizSubmissionResponse {
  topicId: FirstAidTopicId;
  attemptScore: number;
  attemptPassed: boolean;
  correctCount: number;
  totalQuestions: number;
  feedback: QuizFeedbackItem[];
}

export const FirstAidCenterView: React.FC<FirstAidCenterViewProps> = ({
  onBack,
}) => {
  const { user } = useAuth();
  const isManager = user?.role === "manager";

  const [activeTab, setActiveTab] = useState<CenterTab>("topics");
  const [selectedTopicId, setSelectedTopicId] = useState<FirstAidTopicId>("cpr");
  const [lightboxImage, setLightboxImage] = useState<{
    src: string;
    title: string;
  } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Progress & Manager Registry state
  const [ownRecords, setOwnRecords] = useState<FirstAidProgressRecord[]>([]);
  const [allRecords, setAllRecords] = useState<FirstAidProgressRecord[]>([]);
  const [employeeStatusList, setEmployeeStatusList] = useState<
    FirstAidEmployeeStatus[]
  >([]);
  const [summary, setSummary] = useState<FirstAidSummary>({
    totalEmployees: 0,
    totalTopics: FIRST_AID_TOPICS.length,
    fullyCompletedCount: 0,
    inProgressCount: 0,
    notStartedCount: 0,
    totalWatchedEvents: 0,
    totalQuizzesPassed: 0,
    overallWatchRate: 0,
    overallAverageQuizScore: null,
    overallCompletionRate: 0,
  });
  const [loadingProgress, setLoadingProgress] = useState(false);

  // Video state per topic
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [narrationEnabled, setNarrationEnabled] = useState(false);
  const lastSpokenStepRef = useRef<number | null>(null);
  const watchSubmittedTopicsRef = useRef<Record<string, boolean>>({});
  const [recordingWatch, setRecordingWatch] = useState(false);

  // Per-topic Quiz state
  const [quizAnswersByTopic, setQuizAnswersByTopic] = useState<
    Record<string, Record<number, number>>
  >({});
  const [quizResultByTopic, setQuizResultByTopic] = useState<
    Record<string, QuizSubmissionResponse>
  >({});
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Supervisor panel filters & delete confirmation
  const [supervisorSearch, setSupervisorSearch] = useState("");
  const [supervisorFilter, setSupervisorFilter] = useState<
    "all" | "completed_all" | "in_progress" | "not_started"
  >("all");
  const [deletingRecord, setDeletingRecord] =
    useState<FirstAidProgressRecord | null>(null);
  const [deletingLoading, setDeletingLoading] = useState(false);

  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const stopSpeechNarration = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // ignore speech errors
    }
  };

  const speakChapter = (chapter: FirstAidVideoChapter) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(
        `${chapter.title}. ${chapter.caption}`
      );
      utterance.lang = "ar-SA";
      utterance.rate = 0.95;
      lastSpokenStepRef.current = chapter.stepNumber;
      window.speechSynthesis.speak(utterance);
    } catch {
      // ignore speech errors
    }
  };

  const fetchProgress = async (silent = false) => {
    if (!user) return;
    try {
      if (!silent) setLoadingProgress(true);
      const res = await fetch(
        `/api/first-aid/progress?role=${encodeURIComponent(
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
        const own: FirstAidProgressRecord[] = Array.isArray(data.records)
          ? data.records
          : [];
        setOwnRecords(own);
        own.forEach((r) => {
          if (r.watchedCompleted) {
            watchSubmittedTopicsRef.current[r.topicId] = true;
          }
        });
        setAllRecords(Array.isArray(data.allRecords) ? data.allRecords : []);
        setEmployeeStatusList(
          Array.isArray(data.employeeStatusList) ? data.employeeStatusList : []
        );
        if (data.summary) setSummary(data.summary);
      }
    } catch {
      // silent fallback
    } finally {
      if (!silent) setLoadingProgress(false);
    }
  };

  useEffect(() => {
    fetchProgress(false);
    return () => {
      stopSpeechNarration();
    };
  }, [user?.id, user?.role]);

  useSyncRefresh(
    ["first_aid", "employees"],
    () => {
      void fetchProgress(true);
    },
    Boolean(user?.id)
  );

  useEffect(() => {
    // Reset active video state when switching topics or tabs
    stopSpeechNarration();
    lastSpokenStepRef.current = null;
    setCurrentTime(0);
    setIsPlaying(false);
    setQuizError(null);
  }, [selectedTopicId, activeTab]);

  const activeTopic: FirstAidTopicGuide = useMemo(
    () =>
      FIRST_AID_TOPICS.find((t) => t.id === selectedTopicId) ||
      FIRST_AID_TOPICS[0],
    [selectedTopicId]
  );

  const ownRecordMap = useMemo(() => {
    const map: Partial<Record<FirstAidTopicId, FirstAidProgressRecord>> = {};
    for (const r of ownRecords) {
      map[r.topicId] = r;
    }
    return map;
  }, [ownRecords]);

  const ownWatchedCount = useMemo(
    () =>
      FIRST_AID_TOPICS.filter((t) => ownRecordMap[t.id]?.watchedCompleted).length,
    [ownRecordMap]
  );

  const ownPassedCount = useMemo(
    () => FIRST_AID_TOPICS.filter((t) => ownRecordMap[t.id]?.quizPassed).length,
    [ownRecordMap]
  );

  const activeRecord = ownRecordMap[activeTopic.id];
  const activeChapter = useMemo(() => {
    return (
      activeTopic.chapters.find(
        (ch) => currentTime >= ch.startSec && currentTime < ch.endSec
      ) || activeTopic.chapters[0]
    );
  }, [activeTopic, currentTime]);

  const recordWatchCompletion = async (
    topicId: FirstAidTopicId,
    durationSec: number,
    silent = true
  ) => {
    if (!user) return;
    if (watchSubmittedTopicsRef.current[topicId] && silent) return;
    watchSubmittedTopicsRef.current[topicId] = true;

    try {
      setRecordingWatch(true);
      const res = await fetch("/api/first-aid/watch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          topicId,
          watchDurationSec: Math.round(durationSec || 18),
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (!silent) {
          showToast(
            "success",
            data.message || "تم توثيق إكمال مشاهدة الفيديو التوعوي."
          );
        }
        await fetchProgress();
      } else {
        watchSubmittedTopicsRef.current[topicId] = false;
        if (!silent) {
          showToast("error", data.error || "تعذر تسجيل المشاهدة.");
        }
      }
    } catch {
      watchSubmittedTopicsRef.current[topicId] = false;
      if (!silent) {
        showToast("error", "حدث خطأ أثناء الاتصال بالخادم.");
      }
    } finally {
      setRecordingWatch(false);
    }
  };

  const handleVideoTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const t = vid.currentTime || 0;
    setCurrentTime(t);

    if (narrationEnabled && !vid.paused) {
      const ch = activeTopic.chapters.find(
        (c) => t >= c.startSec && t < c.endSec
      );
      if (ch && lastSpokenStepRef.current !== ch.stepNumber) {
        speakChapter(ch);
      }
    }

    if (
      vid.duration &&
      vid.duration > 0 &&
      t / vid.duration >= 0.85 &&
      !watchSubmittedTopicsRef.current[activeTopic.id]
    ) {
      void recordWatchCompletion(activeTopic.id, vid.duration, true);
    }
  };

  const handleVideoEnded = () => {
    setIsPlaying(false);
    stopSpeechNarration();
    const vid = videoRef.current;
    void recordWatchCompletion(activeTopic.id, vid?.duration || 18, false);
  };

  const togglePlayPause = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
      stopSpeechNarration();
    }
  };

  const jumpToChapter = (ch: FirstAidVideoChapter) => {
    const vid = videoRef.current;
    if (!vid) return;
    vid.currentTime = ch.startSec + 0.05;
    setCurrentTime(ch.startSec + 0.05);
    vid.play().catch(() => {});
    if (narrationEnabled) {
      speakChapter(ch);
    }
  };

  const toggleNarration = () => {
    const next = !narrationEnabled;
    setNarrationEnabled(next);
    if (!next) {
      stopSpeechNarration();
      lastSpokenStepRef.current = null;
    } else if (isPlaying) {
      speakChapter(activeChapter);
    }
  };

  // Quiz handlers for active topic
  const activeAnswers = quizAnswersByTopic[activeTopic.id] || {};
  const activeQuizResult = quizResultByTopic[activeTopic.id] || null;
  const answeredCount = Object.keys(activeAnswers).length;
  const totalQuestions = activeTopic.quizQuestions.length;

  const handleSelectOption = (qIndex: number, optionIndex: number) => {
    setQuizError(null);
    setQuizAnswersByTopic((prev) => ({
      ...prev,
      [activeTopic.id]: {
        ...(prev[activeTopic.id] || {}),
        [qIndex]: optionIndex,
      },
    }));
  };

  const handleSubmitTopicQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (answeredCount < totalQuestions) {
      setQuizError(
        `يرجى الإجابة على جميع الأسئلة (${answeredCount} من ${totalQuestions}) قبل اعتماد الاختبار.`
      );
      return;
    }

    const answersArray = activeTopic.quizQuestions.map(
      (_q, idx) => activeAnswers[idx]
    );

    try {
      setSubmittingQuiz(true);
      setQuizError(null);
      const res = await fetch("/api/first-aid/quiz", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: user.id,
          topicId: activeTopic.id,
          answers: answersArray,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setQuizError(data.error || "تعذر تصحيح الاختبار.");
        return;
      }
      setQuizResultByTopic((prev) => ({
        ...prev,
        [activeTopic.id]: {
          topicId: activeTopic.id,
          attemptScore: data.attemptScore,
          attemptPassed: data.attemptPassed,
          correctCount: data.correctCount,
          totalQuestions: data.totalQuestions,
          feedback: Array.isArray(data.feedback) ? data.feedback : [],
        },
      }));
      showToast(
        data.attemptPassed ? "success" : "error",
        data.message || "تم حفظ نتيجة الاختبار."
      );
      await fetchProgress();
    } catch {
      setQuizError("حدث خطأ أثناء الاتصال بالخادم لتصحيح الاختبار.");
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleResetTopicQuiz = () => {
    setQuizError(null);
    setQuizAnswersByTopic((prev) => ({
      ...prev,
      [activeTopic.id]: {},
    }));
    setQuizResultByTopic((prev) => {
      const next = { ...prev };
      delete next[activeTopic.id];
      return next;
    });
  };

  const handleDeleteRecord = async () => {
    if (!deletingRecord || !user || !isManager) return;
    try {
      setDeletingLoading(true);
      const res = await fetch(
        `/api/first-aid/progress/${encodeURIComponent(deletingRecord.id)}`,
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
        showToast("error", data.error || "تعذر حذف السجل.");
        return;
      }
      setDeletingRecord(null);
      showToast("success", "تم حذف السجل بنجاح.");
      await fetchProgress();
    } catch {
      showToast("error", "حدث خطأ أثناء الحذف.");
    } finally {
      setDeletingLoading(false);
    }
  };

  const filteredEmployees = useMemo(() => {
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

  const handleImgError = (key: string) => {
    setFailedImages((prev) => ({ ...prev, [key]: true }));
  };

  return (
    <div
      className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 min-h-full p-4 sm:p-6 space-y-5 transition-colors print:bg-white print:text-slate-900"
      dir="rtl"
    >
      {/* Toast feedback */}
      {toast && (
        <div
          className={`fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-xl border text-xs sm:text-sm font-bold flex items-center gap-2.5 transition-all print:hidden ${
            toast.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400/50"
              : "bg-rose-950 text-white border-rose-700"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 text-cyan-300 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Lightbox modal */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          onClick={() => setLightboxImage(null)}
        >
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl border border-[#cadce9] dark:border-cyan-500/25"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b border-cyan-400/40 text-white">
              <h3 className="text-sm font-bold">{lightboxImage.title}</h3>
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
                aria-label="إغلاق الصورة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-[#f7fbfe] dark:bg-[#06182c] flex items-center justify-center">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                referrerPolicy="no-referrer"
                className="max-h-[75vh] w-auto object-contain rounded-xl"
              />
            </div>
          </div>
        </div>
      )}

      {/* Manager Delete Record Confirmation Modal */}
      {deletingRecord && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 print:hidden"
          onClick={() => !deletingLoading && setDeletingRecord(null)}
        >
          <div
            className="bg-white dark:bg-[#081d33] rounded-2xl max-w-md w-full border border-[#cadce9] dark:border-cyan-500/25 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  تأكيد حذف سجل التوعية
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  سيتم حذف سجل الموظف وإتاحة إعادة التسجيل من جديد
                </p>
              </div>
            </div>
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3 text-xs text-slate-700 dark:text-slate-200 space-y-1">
              <div>
                <span className="font-bold">الموظف: </span>
                {deletingRecord.userName} ({deletingRecord.employeeId})
              </div>
              <div>
                <span className="font-bold">الموضوع: </span>
                {deletingRecord.topicTitle}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deletingLoading}
                onClick={() => setDeletingRecord(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingLoading}
                onClick={handleDeleteRecord}
                className="px-4 py-2 rounded-xl bg-rose-700 text-white text-xs font-bold hover:bg-rose-800 disabled:opacity-50 cursor-pointer"
              >
                {deletingLoading ? "جاري الحذف..." : "تأكيد الحذف"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Banner */}
      <header className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white rounded-2xl p-5 sm:p-6 shadow-sm border-b-2 border-cyan-400/50">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center shrink-0">
                <HeartPulse className="w-6 h-6 text-cyan-300" />
              </div>
              <div>
                <h1 className="text-xl sm:text-2xl font-black tracking-tight">
                  مركز الإسعافات الأولية
                </h1>
                <p className="text-xs sm:text-sm text-cyan-200/90 mt-0.5">
                  توعية ميدانية مرئية ومصورة من مصادر طبية معتمدة مع اختبار تقييمي قصير بعد كل فيديو
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0 print:hidden">
            <a
              href="tel:997"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-black transition-colors whitespace-nowrap shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span>الهلال الأحمر السعودي: 997</span>
            </a>

            <div className="bg-white/10 border border-white/20 rounded-xl px-4 py-2 text-xs font-bold text-cyan-50 font-mono tabular-nums whitespace-nowrap shrink-0">
              المشاهدة: {ownWatchedCount} / {FIRST_AID_TOPICS.length} · الاختبارات:{" "}
              {ownPassedCount} / {FIRST_AID_TOPICS.length}
            </div>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronRight className="w-4 h-4" />
                <span>العودة للرئيسية</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mandatory Medical Disclaimer */}
      <div className="bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/30 rounded-2xl p-4 sm:p-5 flex items-start gap-3.5">
        <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 flex items-center justify-center shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-sm font-black text-amber-950 dark:text-amber-200">
            {FIRST_AID_MEDICAL_DISCLAIMER.title}
          </h2>
          <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-100/90 leading-relaxed">
            {FIRST_AID_MEDICAL_DISCLAIMER.body}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-2 shadow-xs print:hidden">
        <button
          type="button"
          onClick={() => setActiveTab("topics")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "topics"
              ? "bg-[#0891b2] text-white shadow-xs"
              : "text-slate-700 dark:text-slate-200 hover:bg-[#eef5fa] dark:hover:bg-[#0b2540]"
          }`}
        >
          <PlayCircle className="w-4 h-4" />
          <span>الموضوعات والفيديوهات التعليمية ({FIRST_AID_TOPICS.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("sources")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeTab === "sources"
              ? "bg-[#0891b2] text-white shadow-xs"
              : "text-slate-700 dark:text-slate-200 hover:bg-[#eef5fa] dark:hover:bg-[#0b2540]"
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>المصادر الطبية وضوابط البلاغ (997)</span>
        </button>

        {isManager && (
          <button
            type="button"
            onClick={() => setActiveTab("supervisor")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === "supervisor"
                ? "bg-[#0891b2] text-white shadow-xs"
                : "text-slate-700 dark:text-slate-200 hover:bg-[#eef5fa] dark:hover:bg-[#0b2540]"
            }`}
          >
            <Users className="w-4 h-4" />
            <span>متابعة المشرف (المشاهدة والاختبارات)</span>
          </button>
        )}
      </div>

      {/* TAB 1: TOPICS, VIDEOS, ILLUSTRATIONS & PER-VIDEO QUIZ */}
      {activeTab === "topics" && (
        <div className="space-y-5">
          {/* 9 Topics Selector Grid */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-black text-[#0891b2] dark:text-cyan-400">
                اختر موضوع الإسعافات الأولية لمشاهدة الفيديو وإتمام الاختبار
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold font-mono tabular-nums">
                تقدمك الشخصي: {ownWatchedCount}/{FIRST_AID_TOPICS.length} مشاهدة ·{" "}
                {ownPassedCount}/{FIRST_AID_TOPICS.length} اختبار
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {FIRST_AID_TOPICS.map((topic) => {
                const isSelected = topic.id === activeTopic.id;
                const rec = ownRecordMap[topic.id];
                const isWatched = Boolean(rec?.watchedCompleted);
                const isPassed = Boolean(rec?.quizPassed);

                return (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => setSelectedTopicId(topic.id)}
                    className={`text-right p-3.5 rounded-xl border transition-all flex flex-col justify-between gap-2 cursor-pointer ${
                      isSelected
                        ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/60 shadow-sm ring-1 ring-cyan-400/40"
                        : "bg-[#f7fbfe] dark:bg-[#0b2540] text-slate-900 dark:text-slate-100 border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-xs font-mono font-black tabular-nums ${
                          isSelected ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-400"
                        }`}
                      >
                        {String(topic.order).padStart(2, "0")}.
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs sm:text-sm font-black leading-snug">
                          {topic.title}
                        </div>
                        <div
                          className={`text-[11px] mt-0.5 line-clamp-1 ${
                            isSelected ? "text-cyan-100/85" : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {topic.subtitle}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`flex items-center gap-2 text-[11px] font-bold pt-1 border-t ${
                        isSelected
                          ? "border-white/15 text-cyan-100"
                          : "border-[#cadce9] dark:border-[#163d61] text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {isWatched ? (
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              isSelected ? "text-cyan-300" : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          />
                        ) : (
                          <Eye className="w-3.5 h-3.5 opacity-60" />
                        )}
                        <span>{isWatched ? "تمت المشاهدة" : "غير مشاهد"}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1">
                        {isPassed ? (
                          <Award
                            className={`w-3.5 h-3.5 ${
                              isSelected ? "text-cyan-300" : "text-emerald-600 dark:text-emerald-400"
                            }`}
                          />
                        ) : (
                          <ClipboardCheck className="w-3.5 h-3.5 opacity-60" />
                        )}
                        <span>{isPassed ? "اجتاز الاختبار" : "اختبار قصير"}</span>
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Active Topic Detailed Workspace */}
          <div className="space-y-5">
            {/* Video Player + Synced Chapters Stage */}
            <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
              <div className="p-4 sm:p-5 border-b border-[#cadce9] dark:border-[#163d61] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-semibold">
                    <span>الموضوع {String(activeTopic.order).padStart(2, "0")} من 09</span>
                    <span aria-hidden="true">·</span>
                    <span>{activeTopic.severityLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{activeTopic.estimatedTime}</span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-black text-[#0891b2] dark:text-cyan-400 mt-1">
                    {activeTopic.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                    {activeTopic.overview}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activeRecord?.watchedCompleted ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-black text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>مسجل: أكملت المشاهدة</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={recordingWatch}
                      onClick={() =>
                        recordWatchCompletion(
                          activeTopic.id,
                          videoRef.current?.currentTime || 18,
                          false
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0 shadow-xs transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {recordingWatch ? "جاري التوثيق..." : "توثيق إكمال المشاهدة"}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-0">
                {/* Video Viewport (7 cols) */}
                <div className="lg:col-span-7 bg-slate-950 flex flex-col">
                  <div className="relative aspect-video bg-black">
                    <video
                      key={activeTopic.id}
                      ref={videoRef}
                      src={activeTopic.videoUrl}
                      poster={activeTopic.posterImg}
                      controls
                      playsInline
                      preload="metadata"
                      onTimeUpdate={handleVideoTimeUpdate}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => {
                        setIsPlaying(false);
                        stopSpeechNarration();
                      }}
                      onEnded={handleVideoEnded}
                      className="w-full h-full object-contain"
                    />
                  </div>

                  {/* Custom Synchronized Caption & Voice Control Bar */}
                  <div className="p-3.5 sm:p-4 bg-[#061a30] text-white space-y-2.5 border-t border-cyan-500/30">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={togglePlayPause}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black cursor-pointer whitespace-nowrap shrink-0 transition-colors"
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

                        <button
                          type="button"
                          onClick={toggleNarration}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 ${
                            narrationEnabled
                              ? "bg-[#0891b2] border-cyan-400 text-white"
                              : "bg-white/10 border-white/20 text-cyan-100 hover:bg-white/20"
                          }`}
                        >
                          {narrationEnabled ? (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>القراءة الصوتية: مفعّلة</span>
                            </>
                          ) : (
                            <>
                              <VolumeX className="w-3.5 h-3.5" />
                              <span>تفعيل القراءة الصوتية</span>
                            </>
                          )}
                        </button>
                      </div>

                      <span className="text-[11px] font-mono tabular-nums text-cyan-200/80">
                        {Math.floor(currentTime)}ث / 18ث
                      </span>
                    </div>

                    <div className="bg-white/5 border border-cyan-500/20 rounded-xl p-3">
                      <div className="text-xs font-black text-cyan-300">
                        الخطوة {activeChapter.stepNumber}: {activeChapter.title}
                      </div>
                      <p className="text-xs text-cyan-50 mt-1 leading-relaxed">
                        {activeChapter.caption}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Chapter Jumps + Two Illustrated Step Cards (5 cols) */}
                <div className="lg:col-span-5 p-4 sm:p-5 bg-[#f7fbfe] dark:bg-[#06182c] border-t lg:border-t-0 lg:border-r border-[#cadce9] dark:border-[#163d61] space-y-4">
                  <div>
                    <h3 className="text-xs font-black text-[#0a2540] dark:text-cyan-300 mb-2">
                      مقاطع الشرح التوضيحي ({activeTopic.chapters.length})
                    </h3>
                    <div className="space-y-2">
                      {activeTopic.chapters.map((ch) => {
                        const isActiveCh =
                          activeChapter.stepNumber === ch.stepNumber;
                        return (
                          <button
                            key={ch.stepNumber}
                            type="button"
                            onClick={() => jumpToChapter(ch)}
                            className={`w-full text-right p-2.5 rounded-xl border text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                              isActiveCh
                                ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/60 ring-1 ring-cyan-400/40"
                                : "bg-white dark:bg-[#081d33] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400"
                            }`}
                          >
                            <div className="font-bold">
                              <span
                                className={`font-mono ml-1.5 ${
                                  isActiveCh
                                    ? "text-cyan-300"
                                    : "text-[#0891b2] dark:text-cyan-400"
                                }`}
                              >
                                0{ch.stepNumber}.
                              </span>
                              <span>{ch.title}</span>
                            </div>
                            <span className="font-mono text-[11px] opacity-80 shrink-0">
                              {Math.floor(ch.startSec)}ث
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Two visual step illustrations */}
                  <div className="space-y-3">
                    <h3 className="text-xs font-black text-[#0a2540] dark:text-cyan-300">
                      صور توضيحية للحالة الإسعافية (انقر للتكبير)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
                      {activeTopic.illustrations.map((ill) => {
                        const imgKey = `${activeTopic.id}-${ill.stepNumber}`;
                        const broken = failedImages[imgKey];
                        return (
                          <div
                            key={imgKey}
                            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] rounded-xl overflow-hidden"
                          >
                            <div className="relative aspect-video bg-slate-100 dark:bg-[#061a30]">
                              {broken ? (
                                <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-cyan-50 dark:bg-[#0b2540] text-[#0891b2] dark:text-cyan-300">
                                  <HeartPulse className="w-7 h-7 mb-1" />
                                  <span className="text-xs font-bold">
                                    {ill.title}
                                  </span>
                                </div>
                              ) : (
                                <img
                                  src={ill.image}
                                  alt={ill.imageAlt}
                                  referrerPolicy="no-referrer"
                                  onError={() => handleImgError(imgKey)}
                                  className="w-full h-full object-cover"
                                />
                              )}
                              {!broken && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setLightboxImage({
                                      src: ill.image,
                                      title: `${activeTopic.title} — ${ill.title}`,
                                    })
                                  }
                                  className="absolute bottom-2 left-2 p-1.5 rounded-lg bg-[#061a30]/80 hover:bg-[#0891b2] text-white border border-cyan-400/30 cursor-pointer transition-colors"
                                  aria-label="تكبير الصورة التوضيحية"
                                >
                                  <ZoomIn className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                            <div className="p-2.5 space-y-0.5">
                              <div className="text-xs font-black text-[#0a2540] dark:text-white">
                                {ill.title}
                              </div>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                {ill.description}
                              </p>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* Medical Protocol Steps + Common Mistakes + When to Call 997 */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
                  شرح الخطوات الصحيحة للتعامل مع الحالة
                </h3>
                <ol className="space-y-2.5">
                  {activeTopic.steps.map((stepText, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 text-xs sm:text-sm text-slate-800 dark:text-slate-100 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3"
                    >
                      <span className="w-6 h-6 rounded-lg bg-[#0891b2] text-white font-mono text-xs font-black flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{stepText}</span>
                    </li>
                  ))}
                </ol>
                <div className="pt-2 border-t border-[#cadce9] dark:border-[#163d61] text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-[#0a2540] dark:text-cyan-300">المصدر الطبي المعتمد: </span>
                  {activeTopic.sourceName} · {activeTopic.sourceReference}
                </div>
              </div>

              <div className="lg:col-span-5 space-y-4">
                <div className="bg-rose-50/80 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-4 sm:p-5 space-y-2.5">
                  <h3 className="text-sm font-black text-rose-900 dark:text-rose-300 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>الأخطاء الشائعة التي يجب تجنبها</span>
                  </h3>
                  <ul className="space-y-2">
                    {activeTopic.warnings.map((w, i) => (
                      <li
                        key={i}
                        className="text-xs sm:text-sm text-rose-950 dark:text-rose-100 leading-relaxed flex items-start gap-2"
                      >
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="bg-cyan-50/70 dark:bg-cyan-500/10 border border-cyan-200 dark:border-cyan-500/30 rounded-2xl p-4 sm:p-5 space-y-2">
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-cyan-300 flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>متى تتصل بالهلال الأحمر (997) فوراً؟</span>
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
                    {activeTopic.whenToCall997}
                  </p>
                </div>
              </div>
            </section>

            {/* PER-VIDEO SHORT AWARENESS QUIZ */}
            <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#cadce9] dark:border-[#163d61]">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                    اختبار توعوي قصير: {activeTopic.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                    أجب عن الأسئلة الثلاثة التالية بعد مشاهدة الفيديو لتثبيت الفهم وتسجيل إكمالك في النظام.
                  </p>
                </div>
                <div className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl px-3.5 py-2 font-mono tabular-nums">
                  تمت الإجابة: {answeredCount} / {totalQuestions}
                </div>
              </div>

              {!activeQuizResult && activeRecord?.quizCompleted && (
                <div
                  className={`rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    activeRecord.quizPassed
                      ? "bg-emerald-50/80 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200"
                      : "bg-amber-50 dark:bg-amber-500/15 border-amber-200 dark:border-amber-500/30 text-amber-950 dark:text-amber-200"
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    {activeRecord.quizPassed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <span>
                      نتيجتك المسجلة مسبقاً لهذا الفيديو:{" "}
                      <span className="font-mono">
                        {activeRecord.correctCount}/{activeRecord.totalQuestions} (
                        {activeRecord.quizScore}%)
                      </span>{" "}
                      — {activeRecord.quizPassed ? "مجتاز" : "لم يجتز (يمكنك إعادة المحاولة أدناه)"}
                    </span>
                  </div>
                </div>
              )}

              {activeQuizResult ? (
                <div className="space-y-4">
                  <div
                    className={`rounded-xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      activeQuizResult.attemptPassed
                        ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/35 text-emerald-950 dark:text-emerald-100"
                        : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/35 text-rose-950 dark:text-rose-100"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 ${
                          activeQuizResult.attemptPassed
                            ? "bg-emerald-600"
                            : "bg-rose-600"
                        }`}
                      >
                        {activeQuizResult.attemptPassed ? (
                          <CheckCircle2 className="w-5 h-5" />
                        ) : (
                          <AlertTriangle className="w-5 h-5" />
                        )}
                      </div>
                      <div>
                        <h4 className="text-sm sm:text-base font-black">
                          {activeQuizResult.attemptPassed
                            ? `اجتزت اختبار «${activeTopic.title}» بنجاح`
                            : "لم تحقق درجة الاجتياز المطلوبة (2 من 3 على الأقل)"}
                        </h4>
                        <p className="text-xs mt-1">
                          النتيجة:{" "}
                          <span className="font-mono font-bold">
                            {activeQuizResult.correctCount} من{" "}
                            {activeQuizResult.totalQuestions} (
                            {activeQuizResult.attemptScore}%)
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleResetTopicQuiz}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shadow-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>إعادة المحاولة</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {activeQuizResult.feedback.map((fb, idx) => (
                      <div
                        key={fb.questionId}
                        className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${
                          fb.isCorrect
                            ? "bg-emerald-50/40 dark:bg-emerald-500/10 border-emerald-200 dark:border-emerald-500/30"
                            : "bg-rose-50/40 dark:bg-rose-500/10 border-rose-200 dark:border-rose-500/30"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 font-bold text-slate-900 dark:text-white">
                          <span>
                            {idx + 1}. {fb.question}
                          </span>
                          <span
                            className={
                              fb.isCorrect
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-rose-700 dark:text-rose-300"
                            }
                          >
                            {fb.isCorrect ? "صحيحة" : "خاطئة"}
                          </span>
                        </div>
                        {!fb.isCorrect && (
                          <div className="text-emerald-800 dark:text-emerald-300 font-semibold">
                            الإجابة الصحيحة: {fb.correctOption}
                          </div>
                        )}
                        <div className="text-slate-600 dark:text-slate-300 leading-relaxed">
                          <span className="font-bold text-slate-800 dark:text-white">
                            التوضيح الطبي:{" "}
                          </span>
                          {fb.explanation}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitTopicQuiz} className="space-y-3.5">
                  {activeTopic.quizQuestions.map((q, qIdx) => {
                    const selected = activeAnswers[qIdx];
                    return (
                      <div
                        key={q.id}
                        className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-2.5"
                      >
                        <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white">
                          <span className="font-mono text-[#0891b2] dark:text-cyan-400 ml-1.5">
                            {qIdx + 1}.
                          </span>
                          {q.question}
                        </div>
                        <div className="space-y-2">
                          {q.options.map((opt, optIdx) => {
                            const isChosen = selected === optIdx;
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                onClick={() => handleSelectOption(qIdx, optIdx)}
                                className={`w-full text-right p-3 min-h-[44px] rounded-xl border text-xs sm:text-sm transition-colors flex items-center gap-2.5 cursor-pointer ${
                                  isChosen
                                    ? "bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white border-cyan-400/70 ring-1 ring-cyan-400/40 font-bold"
                                    : "bg-white dark:bg-[#081d33] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-[#163d61] hover:border-[#0891b2] dark:hover:border-cyan-400"
                                }`}
                              >
                                <span
                                  className={`w-5 h-5 rounded-full border flex items-center justify-center text-[11px] font-mono shrink-0 ${
                                    isChosen
                                      ? "bg-[#0891b2] border-cyan-300 text-white font-black"
                                      : "bg-slate-50 dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468] text-slate-500 dark:text-slate-400"
                                  }`}
                                >
                                  {optIdx + 1}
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
                    <div className="bg-rose-50 dark:bg-rose-500/15 border border-rose-300 dark:border-rose-500/35 text-rose-900 dark:text-rose-200 rounded-xl p-3 text-xs font-bold flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{quizError}</span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      يُسجّل إكمال المشاهدة ونتيجة الاختبار باسمك ({user?.name} —{" "}
                      {user?.employeeId}) تلقائياً.
                    </span>
                    <button
                      type="submit"
                      disabled={submittingQuiz}
                      className="px-5 py-2.5 min-h-[44px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs sm:text-sm font-black shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      {submittingQuiz
                        ? "جاري التصحيح وحفظ النتيجة..."
                        : "اعتماد الإجابات وتسجيل الإكمال"}
                    </button>
                  </div>
                </form>
              )}
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: TRUSTED MEDICAL SOURCES & 997 GUIDELINES */}
      {activeTab === "sources" && (
        <div className="space-y-5">
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                  المصادر الطبية الموثوقة المعتمدة في إعداد المادة التوعوية
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-0.5">
                  صُممت الإرشادات والخطوات المصورة والاختبارات استناداً إلى المراجع الوطنية والدولية المعتمدة للإسعافات الأولية.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {TRUSTED_MEDICAL_SOURCES.map((src) => (
                <div
                  key={src.id}
                  className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 sm:p-5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 font-mono">
                    <span>مرجع معتمد</span>
                    <span className="font-bold text-[#0891b2] dark:text-cyan-300">{src.shortTag}</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                    {src.organization}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {src.scope}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 pt-1 border-t border-[#cadce9] dark:border-[#163d61]">
                    {src.notes}
                  </p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 sm:p-6 space-y-3 shadow-xs">
            <h3 className="text-base font-black text-[#0a2540] dark:text-white">
              قواعد البلاغ السريع لطوارئ الهلال الأحمر السعودي (997)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {[
                {
                  num: "01",
                  title: "تحديد الموقع بدقة",
                  text: "اسم المنشأة، الشارع، ورقم البوابة الأقرب لدخول سيارة الإسعاف.",
                },
                {
                  num: "02",
                  title: "وصف حالة المصاب",
                  text: "عدد المصابين، حالة الوعي والتنفس، وجود نزيف أو اشتباه كسر.",
                },
                {
                  num: "03",
                  title: "عدم إغلاق الخط",
                  text: "الاستماع لتعليمات مأمور العمليات عبر الهاتف حتى انتهاء التوجيه.",
                },
                {
                  num: "04",
                  title: "فتح المسار بالبوابة",
                  text: "تكليف فرد أمن عند البوابة لإرشاد سيارة الإسعاف ومنع التجمهر.",
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-4 space-y-1.5"
                >
                  <div className="text-xs font-mono font-black text-[#0891b2] dark:text-cyan-400">
                    {step.num}
                  </div>
                  <div className="text-sm font-black text-slate-900 dark:text-white">
                    {step.title}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {step.text}
                  </p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: MANAGER COMPLETION REGISTRY */}
      {activeTab === "supervisor" && isManager && (
        <div className="space-y-5">
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-bold">إجمالي الموظفين</div>
              <div className="text-2xl font-black text-[#0a2540] dark:text-white font-mono tabular-nums mt-1">
                {summary.totalEmployees}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                مكتمل كلياً: {summary.fullyCompletedCount}
              </div>
            </div>
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-bold">نسبة مشاهدة الفيديوهات</div>
              <div className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums mt-1">
                {summary.overallWatchRate}%
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                إجمالي المشاهدات: {summary.totalWatchedEvents}
              </div>
            </div>
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-bold">متوسط نتائج الاختبارات</div>
              <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300 font-mono tabular-nums mt-1">
                {summary.overallAverageQuizScore !== null
                  ? `${summary.overallAverageQuizScore}%`
                  : "—"}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                اختبارات مجتازة: {summary.totalQuizzesPassed}
              </div>
            </div>
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
              <div className="text-xs text-slate-500 dark:text-slate-400 font-bold">نسبة الإكمال الشاملة</div>
              <div className="text-2xl font-black text-amber-700 dark:text-amber-300 font-mono tabular-nums mt-1">
                {summary.overallCompletionRate}%
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                قيد الإكمال: {summary.inProgressCount}
              </div>
            </div>
          </div>

          {/* Search, Filter & Actions */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 print:hidden shadow-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 max-w-xs">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={supervisorSearch}
                  onChange={(e) => setSupervisorSearch(e.target.value)}
                  placeholder="بحث باسم الموظف أو الرقم الوظيفي..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 text-xs focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#163d61] p-1 rounded-xl">
                {[
                  { id: "all", label: "الكل" },
                  { id: "completed_all", label: "مكتمل كلياً" },
                  { id: "in_progress", label: "قيد الإكمال" },
                  { id: "not_started", label: "لم يبدأ" },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() =>
                      setSupervisorFilter(f.id as typeof supervisorFilter)
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                      supervisorFilter === f.id
                        ? "bg-[#0891b2] text-white shadow-xs"
                        : "text-slate-700 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fetchProgress(false)}
                disabled={loadingProgress}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <RefreshCw
                  className={`w-4 h-4 ${loadingProgress ? "animate-spin" : ""}`}
                />
                <span>تحديث</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold shadow-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة السجل</span>
              </button>
            </div>
          </div>

          {/* Employee Completion Registry Table */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <h2 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              متابعة المشرف لنسبة مشاهدة الموظفين ونتائج الاختبارات ({filteredEmployees.length})
            </h2>

            {filteredEmployees.length === 0 ? (
              <div className="text-center py-8 text-xs text-slate-500 dark:text-slate-400">
                لا توجد نتائج مطابقة للبحث أو التصفية الحالية.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead>
                    <tr className="bg-[#0a2540] dark:bg-[#06182c] text-white border-b border-[#cadce9] dark:border-[#163d61]">
                      <th className="py-2.5 px-3 font-bold">الموظف</th>
                      <th className="py-2.5 px-3 font-bold">الرقم الوظيفي</th>
                      <th className="py-2.5 px-3 font-bold">نسبة المشاهدة</th>
                      <th className="py-2.5 px-3 font-bold">نتائج الاختبارات</th>
                      <th className="py-2.5 px-3 font-bold">الإجمالي الكلي</th>
                      <th className="py-2.5 px-3 font-bold">الموضوعات المكتملة</th>
                      <th className="py-2.5 px-3 font-bold">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                    {filteredEmployees.map((emp) => (
                      <tr key={emp.userId} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                        <td className="py-3 px-3 font-bold text-slate-900 dark:text-white">
                          <div>{emp.userName}</div>
                          <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {emp.title}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {emp.employeeId}
                        </td>
                        <td className="py-3 px-3 min-w-[140px]">
                          <div className="flex items-center justify-between gap-2 text-xs font-mono font-bold tabular-nums text-[#0891b2] dark:text-cyan-300">
                            <span>{emp.watchPercentage}%</span>
                            <span className="text-slate-500 dark:text-slate-400 font-normal">
                              ({emp.watchedCount}/{emp.totalTopics})
                            </span>
                          </div>
                          <div className="w-full h-1.5 bg-slate-200 dark:bg-[#06182c] rounded-full overflow-hidden mt-1">
                            <div
                              className="h-full bg-[#0891b2] dark:bg-cyan-400 rounded-full"
                              style={{ width: `${emp.watchPercentage}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono tabular-nums">
                          <div className="font-bold text-emerald-700 dark:text-emerald-300">
                            {emp.averageQuizScore !== null
                              ? `${emp.averageQuizScore}% متوسط`
                              : "لم يختبر"}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            اجتاز {emp.quizzesPassedCount} من {emp.totalTopics}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono font-black tabular-nums text-slate-900 dark:text-white">
                          {emp.completionRate}%
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                          {emp.watchedTopicIds.length > 0 ? (
                            emp.watchedTopicIds
                              .map(
                                (tid) =>
                                  FIRST_AID_TOPICS.find((t) => t.id === tid)
                                    ?.title || tid
                              )
                              .join(" · ")
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">لا يوجد بعد</span>
                          )}
                        </td>
                        <td className="py-3 px-3 font-bold">
                          {emp.status === "completed_all" ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                              <CheckCircle2 className="w-4 h-4" />
                              <span>مكتمل</span>
                            </span>
                          ) : emp.status === "in_progress" ? (
                            <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                              <Clock className="w-4 h-4" />
                              <span>قيد الإكمال</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
                              <XCircle className="w-4 h-4" />
                              <span>لم يبدأ</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Per-Topic Watch & Quiz Breakdown for Supervisor */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              نسبة المشاهدة واجتياز الاختبارات حسب الحالة الإسعافية
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {FIRST_AID_TOPICS.map((topic) => {
                const topicRecords = allRecords.filter(
                  (r) =>
                    r.topicId === topic.id &&
                    employeeStatusList.some((e) => e.userId === r.userId)
                );
                const watchedEmpCount = topicRecords.filter(
                  (r) => r.watchedCompleted
                ).length;
                const passedEmpCount = topicRecords.filter(
                  (r) => r.quizPassed
                ).length;
                const watchRate =
                  summary.totalEmployees > 0
                    ? Math.round(
                        (watchedEmpCount / summary.totalEmployees) * 100
                      )
                    : 0;
                return (
                  <div
                    key={topic.id}
                    className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-xl p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-slate-900 dark:text-white">
                        {String(topic.order).padStart(2, "0")}. {topic.title}
                      </span>
                      <span className="text-xs font-mono font-bold text-[#0891b2] dark:text-cyan-300 tabular-nums">
                        {watchRate}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 bg-slate-200 dark:bg-[#06182c] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0891b2] dark:bg-cyan-400 rounded-full"
                        style={{ width: `${watchRate}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 font-mono tabular-nums">
                      <span>شاهدوه: {watchedEmpCount}/{summary.totalEmployees}</span>
                      <span>اجتازوا الاختبار: {passedEmpCount}/{summary.totalEmployees}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Detailed Individual Topic Completion Logs */}
          <section className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
              السجل التفصيلي للمشاهدات والاختبارات ({allRecords.length})
            </h3>
            {allRecords.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-500 dark:text-slate-400">
                لم يتم تسجيل أي مشاهدات أو اختبارات حتى الآن.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <table className="w-full text-right text-xs">
                  <thead>
                    <tr className="bg-[#0a2540] dark:bg-[#06182c] text-white border-b border-[#cadce9] dark:border-[#163d61]">
                      <th className="py-2.5 px-3 font-bold">الموظف</th>
                      <th className="py-2.5 px-3 font-bold">الموضوع</th>
                      <th className="py-2.5 px-3 font-bold">المشاهدة</th>
                      <th className="py-2.5 px-3 font-bold">الاختبار التوعوي</th>
                      <th className="py-2.5 px-3 font-bold">آخر تحديث</th>
                      <th className="py-2.5 px-3 font-bold print:hidden">إجراء</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                    {allRecords.map((rec) => (
                      <tr key={rec.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                          {rec.userName}{" "}
                          <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                            ({rec.employeeId})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-800 dark:text-slate-200">
                          {rec.topicTitle}
                        </td>
                        <td className="py-2.5 px-3 font-bold">
                          {rec.watchedCompleted ? (
                            <span className="text-emerald-700 dark:text-emerald-300">تمت المشاهدة</span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500">غير مكتملة</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums">
                          {rec.quizCompleted ? (
                            <span
                              className={
                                rec.quizPassed
                                  ? "text-emerald-700 dark:text-emerald-300 font-bold"
                                  : "text-rose-700 dark:text-rose-300 font-bold"
                              }
                            >
                              {rec.correctCount}/{rec.totalQuestions} (
                              {rec.quizScore}%) —{" "}
                              {rec.quizPassed ? "مجتاز" : "لم يجتز"}
                            </span>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-500 font-sans">
                              لم يُجرَ بعد
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {rec.updatedAt.slice(0, 10)}{" "}
                          {rec.updatedAt.slice(11, 16)}
                        </td>
                        <td className="py-2.5 px-3 print:hidden">
                          <button
                            type="button"
                            onClick={() => setDeletingRecord(rec)}
                            className="p-1.5 rounded-lg text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 cursor-pointer transition-colors"
                            aria-label="حذف السجل"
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
          </section>
        </div>
      )}
    </div>
  );
};
