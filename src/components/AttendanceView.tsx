import React, { useState, useEffect } from "react";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  User,
  ShieldCheck,
  RefreshCw,
  Search,
  Users,
  Activity,
  X,
  AlertTriangle,
  Fingerprint,
  Edit3,
  FileCheck2,
  Plus,
  Trash2,
  CalendarClock,
  History,
} from "lucide-react";
import type {
  AttendanceExemptionRecord,
  AttendanceExemptionType,
  AttendancePolicyConfig,
  AttendanceRecord,
  AttendanceRecordStatus,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useSyncRefresh } from "../utils/syncBus";

interface ShiftGraceInfo {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceCutoffTime: string;
  gracePeriodMinutes: number;
}

interface AbsentSlotItem {
  userId: string;
  userName: string;
  employeeId: string;
  title: string;
  scheduledStart: string;
  scheduledEnd: string;
  shiftName: string;
  recordId?: string;
  absenceState?: "confirmed_absent" | "provisional_absent" | "waiting_shift";
}

interface ExemptSlotItem {
  userId: string;
  userName: string;
  employeeId: string;
  title: string;
  scheduledStart: string;
  scheduledEnd: string;
  shiftName: string;
  exemptionType: AttendanceExemptionType;
  exemptionLabel: string;
  exemptionReason: string;
}

const isRecordLateClient = (rec: AttendanceRecord): boolean => {
  if (rec.status === "excused" || rec.status === "absent" || rec.status === "provisional_absent") {
    return false;
  }
  if (rec.reviewStatus === "corrected" && rec.status === "present" && (rec.delayMinutes || 0) === 0) {
    return false;
  }
  return (
    rec.status === "late" ||
    rec.arrivalStatus === "late" ||
    (rec.status === "left" && (rec.delayMinutes || 0) > 0)
  );
};

export const AttendanceView: React.FC = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [liveStats, setLiveStats] = useState<any>(null);
  const [absentList, setAbsentList] = useState<AbsentSlotItem[]>([]);
  const [exemptList, setExemptList] = useState<ExemptSlotItem[]>([]);
  const [policy, setPolicy] = useState<AttendancePolicyConfig | null>(null);
  const [shiftsWithGrace, setShiftsWithGrace] = useState<ShiftGraceInfo[]>([]);
  const [exemptionsRegistry, setExemptionsRegistry] = useState<AttendanceExemptionRecord[]>([]);
  const [employeesList, setEmployeesList] = useState<
    { id: string; name: string; employeeId: string; role: string; status: string }[]
  >([]);

  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  // Manager Review & Correction Modal State
  const [reviewModal, setReviewModal] = useState<{
    mode: "record" | "manual";
    record?: AttendanceRecord;
    slot?: AbsentSlotItem;
  } | null>(null);
  const [reviewNewStatus, setReviewNewStatus] = useState<AttendanceRecordStatus>("present");
  const [reviewDelayMinutes, setReviewDelayMinutes] = useState<number>(0);
  const [reviewExemptionType, setReviewExemptionType] =
    useState<AttendanceExemptionType>("manager_override");
  const [reviewManualCheckIn, setReviewManualCheckIn] = useState<string>("");
  const [reviewNote, setReviewNote] = useState<string>("");
  const [reviewSubmitting, setReviewSubmitting] = useState<boolean>(false);

  // Approved Exemptions Modal State
  const [showExemptionsModal, setShowExemptionsModal] = useState<boolean>(false);
  const [exEmpId, setExEmpId] = useState<string>("");
  const [exType, setExType] = useState<"leave" | "permission" | "assignment">("leave");
  const [exTitle, setExTitle] = useState<string>("");
  const [exStartDate, setExStartDate] = useState<string>(new Date().toLocaleDateString("en-CA"));
  const [exEndDate, setExEndDate] = useState<string>(new Date().toLocaleDateString("en-CA"));
  const [exNotes, setExNotes] = useState<string>("");
  const [exSaving, setExSaving] = useState<boolean>(false);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isManager = user?.role === "manager" || user?.role === "owner";
  const canReviewAttendance = Boolean(
    user?.role === "owner" ||
      (user?.role === "manager" &&
        (user.isPrimaryManager || (user.permissions || []).includes("attendance")))
  );

  const getClientTimeZone = () => {
    try {
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      return tz && tz.toUpperCase() !== "UTC" ? tz : "Asia/Riyadh";
    } catch {
      return "Asia/Riyadh";
    }
  };
  const today = new Date().toLocaleDateString("en-CA");

  const fetchAttendance = async () => {
    setLoading(true);
    try {
      const attRes = await fetch(
        `/api/attendance?timeZone=${encodeURIComponent(getClientTimeZone())}`,
        { cache: "no-store" }
      );
      const attData = await attRes.json();

      setAttendanceList(attData.attendance || []);
      if (attData.policy) setPolicy(attData.policy);
      if (Array.isArray(attData.shiftsWithGrace)) setShiftsWithGrace(attData.shiftsWithGrace);
      if (Array.isArray(attData.exemptions)) setExemptionsRegistry(attData.exemptions);
      if (attData.stats) {
        setLiveStats(attData.stats);
        setAbsentList(attData.stats.absentUsers || []);
        setExemptList(attData.stats.exemptUsers || []);
      }

      if (canReviewAttendance) {
        try {
          const empRes = await fetch("/api/employees", { cache: "no-store" });
          if (empRes.ok) {
            const empData = await empRes.json();
            const list = (empData.employees || empData.users || []).filter(
              (u: any) => u.role === "employee" && u.status === "active"
            );
            setEmployeesList(list);
          }
        } catch {
          // ignore secondary fetch error
        }
      }
    } catch (e: any) {
      console.error("Fetch attendance error:", e);
    } finally {
      setLoading(false);
    }
  };

  useSyncRefresh(
    ["attendance", "radar", "branches", "settings", "shifts", "schedules", "employees", "evaluations"],
    () => {
      void fetchAttendance();
    },
    true
  );

  useEffect(() => {
    void fetchAttendance();
  }, []);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  };

  const handleCheckIn = async () => {
    if (!user) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/attendance/check-in", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ userId: user.id, timeZone: getClientTimeZone() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message || "تم تسجيل حضورك الإلكتروني بنجاح!");
      void fetchAttendance();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تسجيل الحضور.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (!user) return;
    setActionLoading(true);
    try {
      const res = await fetch("/api/attendance/check-out", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ userId: user.id, timeZone: getClientTimeZone() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      showToast("success", data.message || "تم تسجيل انصرافك الإلكتروني بنجاح!");
      void fetchAttendance();
    } catch (err: any) {
      showToast("error", err?.message || "فشل تسجيل الانصراف.");
    } finally {
      setActionLoading(false);
    }
  };

  const openRecordReview = (rec: AttendanceRecord) => {
    setReviewModal({ mode: "record", record: rec });
    const initialStatus: AttendanceRecordStatus =
      rec.status === "left"
        ? isRecordLateClient(rec)
          ? "late"
          : "present"
        : rec.status === "provisional_absent"
        ? "excused"
        : rec.status;
    setReviewNewStatus(initialStatus);
    setReviewDelayMinutes(rec.delayMinutes || 0);
    setReviewExemptionType(rec.exemptionType || "manager_override");
    setReviewManualCheckIn(rec.checkInTime || rec.scheduledStart || "");
    setReviewNote(rec.reviewNote || "");
  };

  const openSlotReview = (slot: AbsentSlotItem) => {
    if (slot.recordId) {
      const found = attendanceList.find((a) => a.id === slot.recordId);
      if (found) {
        openRecordReview(found);
        return;
      }
    }
    setReviewModal({ mode: "manual", slot });
    setReviewNewStatus("excused");
    setReviewDelayMinutes(0);
    setReviewExemptionType("leave");
    setReviewManualCheckIn(slot.scheduledStart || "07:00");
    setReviewNote("");
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewModal || !user) return;
    if (reviewNote.trim().length < 3) {
      showToast("error", "يرجى كتابة سبب المراجعة أو التصحيح (3 أحرف على الأقل).");
      return;
    }

    setReviewSubmitting(true);
    try {
      let res: Response;
      if (reviewModal.mode === "record" && reviewModal.record) {
        res = await fetch(`/api/attendance/${encodeURIComponent(reviewModal.record.id)}/review`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            newStatus: reviewNewStatus,
            delayMinutes: reviewNewStatus === "late" ? reviewDelayMinutes : 0,
            exemptionType: reviewNewStatus === "excused" ? reviewExemptionType : null,
            checkInTime:
              (reviewNewStatus === "present" || reviewNewStatus === "late") &&
              !reviewModal.record.checkInTime
                ? reviewManualCheckIn
                : undefined,
            reviewNote: reviewNote.trim(),
          }),
        });
      } else if (reviewModal.mode === "manual" && reviewModal.slot) {
        res = await fetch("/api/attendance/review-manual", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": user.id,
            "x-user-role": user.role,
          },
          body: JSON.stringify({
            userId: reviewModal.slot.userId,
            date: today,
            newStatus: reviewNewStatus,
            delayMinutes: reviewNewStatus === "late" ? reviewDelayMinutes : 0,
            exemptionType: reviewNewStatus === "excused" ? reviewExemptionType : null,
            checkInTime:
              reviewNewStatus === "present" || reviewNewStatus === "late"
                ? reviewManualCheckIn
                : null,
            reviewNote: reviewNote.trim(),
          }),
        });
      } else {
        return;
      }

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل حفظ المراجعة.");

      showToast("success", data.message || "تم اعتماد المراجعة وتحديث السجل والتقييم الشهري.");
      setReviewModal(null);
      void fetchAttendance();
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ المراجعة.");
    } finally {
      setReviewSubmitting(false);
    }
  };

  const handleCreateExemption = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !exEmpId) {
      showToast("error", "يرجى اختيار الموظف أولاً.");
      return;
    }
    setExSaving(true);
    try {
      const res = await fetch("/api/attendance/exemptions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({
          userId: exEmpId,
          type: exType,
          title: exTitle.trim(),
          startDate: exStartDate,
          endDate: exEndDate || exStartDate,
          notes: exNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشل تسجيل الاستثناء.");
      showToast("success", data.message || "تم اعتماد الاستثناء بنجاح.");
      setExTitle("");
      setExNotes("");
      void fetchAttendance();
    } catch (err: any) {
      showToast("error", err?.message || "فشل حفظ الاستثناء.");
    } finally {
      setExSaving(false);
    }
  };

  const handleRevokeExemption = async (id: string) => {
    if (!user) return;
    try {
      const res = await fetch(`/api/attendance/exemptions/${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: {
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      showToast("success", "تم إلغاء الاستثناء بنجاح.");
      void fetchAttendance();
    } catch (err: any) {
      showToast("error", err?.message || "فشل إلغاء الاستثناء.");
    }
  };

  const yesterdayStr = new Date(Date.now() - 24 * 60 * 60 * 1000).toLocaleDateString("en-CA");
  const myOpenShiftRecord = attendanceList.find(
    (a) =>
      a.userId === user?.id &&
      Boolean(a.checkInTime) &&
      !a.checkOutTime &&
      (a.date === today || a.date === yesterdayStr)
  );
  const myTodayRecord =
    myOpenShiftRecord ||
    attendanceList.find((a) => a.userId === user?.id && a.date === today);

  // Dynamic Calculation of Attendance & Schedule Indicators
  const totalForce =
    liveStats?.totalForce ??
    (attendanceList.length > 0 ? new Set(attendanceList.map((a) => a.userId)).size : 0);
  const totalScheduledToday = liveStats?.totalScheduledToday ?? totalForce;
  const totalPresentToday =
    liveStats?.presentToday ??
    attendanceList.filter((a) => a.date === today && Boolean(a.checkInTime)).length;
  const onTimeCount =
    liveStats?.onTimeCount ??
    attendanceList.filter(
      (a) => a.date === today && Boolean(a.checkInTime) && !isRecordLateClient(a)
    ).length;
  const lateCount =
    liveStats?.lateCount ??
    attendanceList.filter((a) => a.date === today && isRecordLateClient(a)).length;
  const totalDelayMinutesToday = liveStats?.totalDelayMinutesToday ?? 0;
  const provisionalAbsentCount = liveStats?.provisionalAbsentCount ?? 0;
  const confirmedAbsentCount = liveStats?.confirmedAbsentCount ?? 0;
  const excusedCount = liveStats?.excusedCount ?? exemptList.length;
  const attendanceRate =
    liveStats?.attendanceRate ??
    (totalScheduledToday > 0 ? Math.round((totalPresentToday / totalScheduledToday) * 100) : 0);
  const onTimeRate =
    totalPresentToday > 0 ? Math.round((onTimeCount / totalPresentToday) * 100) : 0;

  const gracePeriodMinutes = policy?.gracePeriodMinutes ?? 10;

  // Dynamic shift-by-shift counts (only actually checked-in employees)
  const morningCount = attendanceList.filter(
    (a) =>
      a.date === today &&
      Boolean(a.checkInTime) &&
      (a.shiftId === "shift-morning" || a.scheduledStart === "07:00")
  ).length;
  const eveningCount = attendanceList.filter(
    (a) =>
      a.date === today &&
      Boolean(a.checkInTime) &&
      (a.shiftId === "shift-evening" || a.scheduledStart === "15:00")
  ).length;
  const nightCount = attendanceList.filter(
    (a) =>
      a.date === today &&
      Boolean(a.checkInTime) &&
      (a.shiftId === "shift-night" || a.scheduledStart === "23:00")
  ).length;

  const filteredList = attendanceList.filter((a) => {
    const visibleToUser = isManager || a.userId === user?.id;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      a.userName.toLowerCase().includes(term) ||
      a.employeeId.toLowerCase().includes(term) ||
      a.date.toLowerCase().includes(term);

    let matchesStatus = true;
    if (filterStatus === "present") {
      matchesStatus = Boolean(a.checkInTime) && !isRecordLateClient(a);
    } else if (filterStatus === "late") {
      matchesStatus = isRecordLateClient(a);
    } else if (filterStatus === "left") {
      matchesStatus = Boolean(a.checkOutTime);
    } else if (filterStatus === "provisional_absent") {
      matchesStatus = a.status === "provisional_absent";
    } else if (filterStatus === "absent") {
      matchesStatus = a.status === "absent";
    } else if (filterStatus === "excused") {
      matchesStatus = a.status === "excused";
    }

    return visibleToUser && matchesSearch && matchesStatus;
  });

  const renderStatusBadge = (rec: AttendanceRecord) => {
    const late = isRecordLateClient(rec);
    if (rec.status === "provisional_absent") {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-200 border border-rose-300/70 dark:border-rose-500/40">
          غياب مبدئي تلقائي
        </span>
      );
    }
    if (rec.status === "absent") {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-rose-600 text-white">
          غياب مؤكد
        </span>
      );
    }
    if (rec.status === "excused") {
      const labelMap: Record<string, string> = {
        leave: "إجازة معتمدة",
        permission: "استئذان معتمد",
        assignment: "تكليف رسمي",
        rest_day: "يوم راحة",
        manager_override: "استثناء إداري",
      };
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-500/40">
          {labelMap[rec.exemptionType || "manager_override"] || "مستثنى معتمد"}
        </span>
      );
    }
    if (rec.status === "left") {
      return (
        <div className="flex flex-col gap-0.5 items-start">
          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-300">
            {late ? "انصرف (حضر متأخراً)" : "انصرف (منضبط)"}
          </span>
        </div>
      );
    }
    if (late) {
      return (
        <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-300/60 dark:border-amber-500/40">
          حاضر متأخر
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300">
        حاضر بالموعد
      </span>
    );
  };

  return (
    <div
      className="p-4 lg:p-6 space-y-5 max-w-7xl mx-auto w-full text-slate-900 dark:text-slate-100 bg-[#eef5fa] dark:bg-[#051424] transition-colors"
      dir="rtl"
    >
      {/* Toast Alert */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 text-sm font-bold border transition-all ${
            toast.type === "success"
              ? "bg-[#0a2540] text-white border-cyan-400"
              : "bg-rose-700 text-white border-rose-400"
          }`}
        >
          {toast.type === "success" ? (
            <CheckCircle2 className="w-5 h-5 text-cyan-300" />
          ) : (
            <AlertCircle className="w-5 h-5 text-rose-200" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 p-4 lg:p-5 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 text-white">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-cyan-500/15 border border-cyan-400/35 rounded-xl text-cyan-300">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg lg:text-xl font-black text-white flex flex-wrap items-center gap-2">
              <span>نسب الحضور والانضباط الميداني</span>
              <span className="text-xs font-semibold text-cyan-200">
                · {branding.organizationName}
              </span>
            </h1>
            <p className="text-xs text-cyan-200/90 mt-1">
              نظام التأخير والغياب التلقائي المرتبط بجميع جداول المناوبات والتقارير والتقييم الشهري
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          {canReviewAttendance && (
            <button
              onClick={() => setShowExemptionsModal(true)}
              className="px-3.5 py-2.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-100 rounded-xl border border-cyan-400/40 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            >
              <FileCheck2 className="w-4 h-4 text-cyan-300" />
              <span>الإجازات والتكليفات المستثناة ({exemptionsRegistry.length})</span>
            </button>
          )}
          <button
            onClick={() => void fetchAttendance()}
            disabled={loading}
            className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-cyan-300" : "text-cyan-300"}`} />
            <span>تحديث السجل</span>
          </button>
        </div>
      </div>

      {/* Active Automatic Policy Strip */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-3.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 shrink-0">
            <CalendarClock className="w-4 h-4" />
          </div>
          <div>
            <div className="font-black text-[#0a2540] dark:text-white flex flex-wrap items-center gap-2">
              <span>مهلة السماح المعتمدة: {gracePeriodMinutes} دقائق من بداية كل مناوبة</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/40">
                تُطبّق تلقائياً على جميع الجداول
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              خلال أول {gracePeriodMinutes} دقائق: حاضر دون تأخير · بعد المهلة: حاضر متأخر بدقائق التأخير الفعلية (ولا يُسجّل غائباً أبداً) · عدم البصمة طوال المناوبة: غياب مبدئي تلقائي خاضع لمراجعة المدير.
            </p>
          </div>
        </div>

        {shiftsWithGrace.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {shiftsWithGrace.map((s) => (
              <div
                key={s.id}
                className="px-2.5 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[10px] font-bold text-slate-700 dark:text-slate-200"
              >
                <span>{s.name}: </span>
                <span className="font-mono text-[#0891b2] dark:text-cyan-300" dir="ltr">
                  {s.startTime} → {s.graceCutoffTime}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 1. ATTENDANCE INDICATOR & GAUGE SECTION */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Main Attendance Radial Ring Gauge Card */}
        <div className="lg:col-span-4 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs flex flex-col items-center justify-between text-center">
          <div className="w-full flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-[#143554]">
            <span className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              <span>مؤشر الحضور اليومي العام</span>
            </span>
            <span className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
              رصد مباشر
            </span>
          </div>

          <div className="relative w-36 h-36 my-3 flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="transparent"
                stroke="currentColor"
                className="text-slate-200 dark:text-[#103050]"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="transparent"
                stroke="#0891b2"
                strokeWidth="8"
                strokeDasharray="251.32"
                strokeDashoffset={251.32 * (1 - attendanceRate / 100)}
                strokeLinecap="round"
                className="transition-all duration-700"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-3xl font-black text-[#0a2540] dark:text-white tracking-tight leading-none tabular-nums">
                {attendanceRate}%
              </span>
              <span className="text-[10px] text-slate-600 dark:text-slate-300 font-bold mt-1">
                نسبة الحضور
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {totalPresentToday} من {totalScheduledToday || totalForce}
              </span>
            </div>
          </div>

          <div className="w-full pt-2.5 border-t border-slate-100 dark:border-[#143554] text-[11px] flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400 font-medium">حالة الانضباط:</span>
            <span className="text-[#0891b2] dark:text-cyan-300 font-bold bg-cyan-50 dark:bg-cyan-950/60 px-2.5 py-0.5 rounded-lg border border-cyan-200 dark:border-cyan-500/35">
              {totalForce === 0 ? "بانتظار تسجيل الموظفين" : attendanceRate >= 90 ? "انضباط ممتاز" : "متابعة مستمرة"}
            </span>
          </div>
        </div>

        {/* Detailed Breakdown Counters Card */}
        <div className="lg:col-span-8 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 lg:p-5 shadow-xs flex flex-col justify-between space-y-4">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-100 dark:border-[#143554]">
            <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              <span>تفصيل مؤشرات القوة البشرية والتأخير والغياب اليوم</span>
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">{today}</span>
          </div>

          {/* 4 Stat Boxes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-emerald-800 dark:text-emerald-200 block font-bold">حضور بالموعد</span>
              <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">{onTimeCount}</p>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-300/80">
                الانضباط: {totalPresentToday > 0 ? `${onTimeRate}%` : "0%"}
              </span>
            </div>

            <div className="bg-amber-50/70 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-amber-800 dark:text-amber-200 block font-bold">حاضر متأخر</span>
              <p className="text-xl font-black text-amber-700 dark:text-amber-300 mt-1 tabular-nums">{lateCount}</p>
              <span className="text-[10px] text-amber-700 dark:text-amber-300/80 tabular-nums">
                {totalDelayMinutesToday > 0 ? `إجمالي ${totalDelayMinutesToday} د تأخير` : "لا يوجد تأخر اليوم"}
              </span>
            </div>

            <div className="bg-rose-50/70 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-rose-800 dark:text-rose-200 block font-bold">غياب مبدئي / مؤكد</span>
              <p className="text-xl font-black text-rose-700 dark:text-rose-300 mt-1 tabular-nums">
                {provisionalAbsentCount + confirmedAbsentCount}
              </p>
              <span className="text-[10px] text-rose-700 dark:text-rose-300/80">
                {provisionalAbsentCount} مبدئي · {confirmedAbsentCount} مؤكد
              </span>
            </div>

            <div className="bg-indigo-50/70 dark:bg-indigo-950/45 border border-indigo-200 dark:border-indigo-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-indigo-900 dark:text-indigo-200 block font-bold">مستثنون معتمدون</span>
              <p className="text-xl font-black text-indigo-700 dark:text-indigo-300 mt-1 tabular-nums">
                {excusedCount}
              </p>
              <span className="text-[10px] text-indigo-700 dark:text-indigo-300/80">
                إجازات · استئذانات · تكليفات
              </span>
            </div>
          </div>

          {/* Shift-by-Shift Progress Bars (Real Counts) */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-[#143554]">
            <span className="text-[11px] text-slate-700 dark:text-slate-300 font-bold block">
              توزيع الحضور الفعلي حسب الورديات اليوم:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {[
                { label: "وردية الصباح (أ)", count: morningCount },
                { label: "وردية المساء (ب)", count: eveningCount },
                { label: "وردية الليل (ج)", count: nightCount },
              ].map((sh, i) => {
                const pct = totalPresentToday > 0 ? Math.round((sh.count / totalPresentToday) * 100) : 0;
                return (
                  <div
                    key={i}
                    className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-slate-200 dark:border-[#163d61] space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-slate-800 dark:text-slate-100">{sh.label}</span>
                      <span className="font-mono text-[#0891b2] dark:text-cyan-300 font-black tabular-nums">{pct}%</span>
                    </div>
                    <div className="w-full bg-slate-200 dark:bg-[#103050] h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-l from-emerald-400 to-cyan-500 h-full rounded-full transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block text-left font-mono tabular-nums">
                      {sh.count} حاضر اليوم
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 2. USER CHECK-IN / CHECK-OUT ACTION CARD (Employees only) / SUPERVISION NOTICE (Manager) */}
      {isManager ? (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#0891b2] dark:text-cyan-300 mb-1">
                <ShieldCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>وضع الإشراف ومراجعة حالات التأخير والغياب</span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                {user?.name || "المدير العام"}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                يمكنك مراجعة وتصحيح حالات التأخير والغياب المبدئي التلقائي واعتماد الاستثناءات والإجازات والتكليفات الرسمية، مع تحديث فوري للتقييم الشهري والتقارير.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e4f3fa] dark:bg-[#0d2c4b] text-[#0369a1] dark:text-cyan-200 border border-cyan-300/60 dark:border-cyan-500/30 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>{canReviewAttendance ? "صلاحية المراجعة والتصحيح مفعّلة" : "للاطلاع والمتابعة"}</span>
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-5 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#0891b2] dark:text-cyan-300 mb-1">
                <Fingerprint className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>تسجيل البصمة الإلكترونية الفورية للموظف</span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                {user?.name || "المستخدم الحالي"}
              </h2>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-2">
                <span>
                  الرقم الوظيفي:{" "}
                  <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                    {user?.employeeId || "-"}
                  </span>
                </span>
                <span>·</span>
                <span>{user?.title || "موظف أمن وسلامة"}</span>
              </div>
              <div className="mt-2.5 inline-flex flex-wrap items-center gap-2 text-xs bg-[#f7fbfe] dark:bg-[#0b2540] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#163d61]">
                <User className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  التاريخ: <span className="font-mono">{today}</span>
                </span>
                {myTodayRecord?.checkInTime && (
                  <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                    • حضور: {myTodayRecord.checkInTime}
                  </span>
                )}
                {myTodayRecord && isRecordLateClient(myTodayRecord) && (
                  <span className="text-amber-700 dark:text-amber-300 font-bold">
                    • تأخر {myTodayRecord.delayMinutes || 0} د
                  </span>
                )}
                {myTodayRecord?.checkOutTime && (
                  <span className="text-cyan-700 dark:text-cyan-300 font-bold">
                    • انصراف: {myTodayRecord.checkOutTime}
                  </span>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-center gap-2.5 shrink-0">
              <button
                onClick={() => void handleCheckIn()}
                disabled={actionLoading || !!myTodayRecord?.checkInTime}
                className={`w-full sm:w-auto px-5 h-11 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 ${
                  myTodayRecord?.checkInTime
                    ? "bg-slate-100 dark:bg-[#0b2540] text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-200 dark:border-[#163d61]"
                    : "bg-[#0891b2] hover:bg-[#0284c7] text-white cursor-pointer active:scale-95"
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {myTodayRecord?.checkInTime
                    ? `تم الحضور (${myTodayRecord.checkInTime})`
                    : "تسجيل حضور"}
                </span>
              </button>

              <button
                onClick={() => void handleCheckOut()}
                disabled={actionLoading || !myTodayRecord?.checkInTime || !!myTodayRecord?.checkOutTime}
                className={`w-full sm:w-auto px-5 h-11 rounded-xl text-xs font-bold transition-all shadow-xs flex items-center justify-center gap-2 ${
                  myTodayRecord?.checkOutTime || !myTodayRecord?.checkInTime
                    ? "bg-slate-100 dark:bg-[#0b2540] text-slate-400 dark:text-slate-500 cursor-not-allowed border border-slate-200 dark:border-[#163d61]"
                    : "bg-[#0a2540] hover:bg-[#0e3257] dark:bg-cyan-500 dark:hover:bg-cyan-400 text-white dark:text-slate-950 border border-cyan-400/40 cursor-pointer active:scale-95"
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>
                  {myTodayRecord?.checkOutTime
                    ? `تم الانصراف (${myTodayRecord.checkOutTime})`
                    : "تسجيل انصراف"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2.5. AUTOMATIC ABSENCE & EXEMPTIONS DETECTION (Managers) */}
      {isManager && (absentList.length > 0 || exemptList.length > 0) && (
        <div className="space-y-3">
          {absentList.length > 0 && (
            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/35 rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rose-200 dark:border-rose-500/30 pb-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-lg">
                    <AlertTriangle className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs font-black text-rose-900 dark:text-rose-100 flex flex-wrap items-center gap-2">
                      <span>رصد الغياب المبدئي التلقائي وعدم تسجيل البصمة اليوم</span>
                      <span className="text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded-lg font-bold tabular-nums">
                        {absentList.length} موظف
                      </span>
                    </h3>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
                {absentList.map((emp) => (
                  <div
                    key={emp.userId}
                    className="bg-white dark:bg-[#081d33] p-3 rounded-xl border border-rose-200 dark:border-rose-500/30 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-900 dark:text-white block truncate">
                        {emp.userName}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono block">
                        {emp.employeeId} · {emp.shiftName} ({emp.scheduledStart}-{emp.scheduledEnd})
                      </span>
                      <span
                        className={`inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          emp.absenceState === "confirmed_absent"
                            ? "bg-rose-600 text-white"
                            : emp.absenceState === "provisional_absent"
                            ? "bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300"
                            : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {emp.absenceState === "confirmed_absent"
                          ? "غياب مؤكد"
                          : emp.absenceState === "provisional_absent"
                          ? "غياب مبدئي تلقائي"
                          : "لم يسجل البصمة بعد"}
                      </span>
                    </div>

                    {canReviewAttendance && (
                      <button
                        type="button"
                        onClick={() => openSlotReview(emp)}
                        className="shrink-0 px-2.5 py-1.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>مراجعة</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {exemptList.length > 0 && (
            <div className="bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-500/35 rounded-2xl p-4 shadow-xs space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-indigo-900 dark:text-indigo-200">
                <FileCheck2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <span>المستثنون تلقائياً اليوم (إجازات / استئذانات / تكليفات معتمدة — {exemptList.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {exemptList.map((ex) => (
                  <div
                    key={ex.userId}
                    className="bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 dark:text-white">{ex.userName}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/60 text-indigo-800 dark:text-indigo-200">
                        {ex.exemptionLabel}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate" title={ex.exemptionReason}>
                      {ex.exemptionReason}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. ATTENDANCE LOG TABLE & LIVE SEARCH */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs space-y-3 p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-[#143554] pb-3">
          <div>
            <h3 className="text-xs sm:text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
              <span>
                {isManager
                  ? "سجل حضور وانصراف وتأخير وغياب المنسوبين"
                  : "سجل الحضور والانصراف الخاص بك"}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              إجمالي السجلات: {filteredList.length} سجل
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="ابحث بالاسم، الرقم، التاريخ..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full h-10 pr-8 pl-3 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm("")}
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-10 px-2.5 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl text-xs text-slate-900 dark:text-slate-100 font-semibold focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            >
              <option value="all">كافة الحالات</option>
              <option value="present">حاضر بالموعد</option>
              <option value="late">حاضر متأخر</option>
              <option value="provisional_absent">غياب مبدئي تلقائي</option>
              <option value="absent">غياب مؤكد</option>
              <option value="excused">مستثنى (إجازة / استئذان / تكليف)</option>
              <option value="left">انصرف</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-100 dark:border-[#143554]">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0a2540] dark:bg-[#06182c] text-white text-[11px] border-b border-cyan-500/30">
              <tr>
                <th className="py-2.5 px-3 font-bold">الموظف</th>
                <th className="py-2.5 px-3 font-bold">الرقم الوظيفي</th>
                <th className="py-2.5 px-3 font-bold">التاريخ</th>
                <th className="py-2.5 px-3 font-bold">الوردية المقررة</th>
                <th className="py-2.5 px-3 font-bold">الحضور</th>
                <th className="py-2.5 px-3 font-bold">الانصراف</th>
                <th className="py-2.5 px-3 font-bold">التأخير / الملاحظة</th>
                <th className="py-2.5 px-3 font-bold">الحالة</th>
                {canReviewAttendance && <th className="py-2.5 px-3 font-bold text-center">مراجعة المدير</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={canReviewAttendance ? 9 : 8} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    لا توجد سجلات حضور تطابق البحث حالياً
                  </td>
                </tr>
              ) : (
                filteredList.map((rec) => {
                  const late = isRecordLateClient(rec);
                  return (
                    <tr
                      key={rec.id}
                      className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] transition-colors"
                    >
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-1.5">
                          <div className="w-6 h-6 rounded-lg bg-[#0a2540] dark:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center justify-center text-[10px] font-bold shrink-0">
                            {rec.userName.slice(0, 1)}
                          </div>
                          <span>{rec.userName}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                        {rec.employeeId}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums font-mono">
                        {rec.date}
                      </td>
                      <td className="py-2.5 px-3">
                        {rec.isOffDayAttendance ? (
                          <span className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-500/35 font-bold">
                            يوم راحة معتمد
                          </span>
                        ) : rec.scheduledStart ? (
                          <span className="font-mono text-[#0891b2] dark:text-cyan-300 font-bold text-[11px] tabular-nums" dir="ltr">
                            {rec.scheduledStart} - {rec.scheduledEnd || "15:00"}
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">غير محدد</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-emerald-700 dark:text-emerald-300 font-bold tabular-nums">
                        {rec.checkInTime || "--:--"}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-rose-600 dark:text-rose-300 font-bold tabular-nums">
                        {rec.checkOutTime || "--:--"}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="space-y-0.5">
                          {late ? (
                            <span className="inline-block text-amber-800 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-500/35 text-[10px] tabular-nums">
                              تأخر {rec.delayMinutes || 0} دقيقة
                            </span>
                          ) : rec.status === "provisional_absent" ? (
                            <span className="text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                              لم تُسجّل بصمة طوال المناوبة
                            </span>
                          ) : rec.status === "absent" ? (
                            <span className="text-rose-700 dark:text-rose-300 font-bold text-[10px]">
                              غياب مؤكد إدارياً
                            </span>
                          ) : rec.status === "excused" ? (
                            <span className="text-indigo-700 dark:text-indigo-300 font-bold text-[10px] block max-w-[200px] truncate" title={rec.exemptionReason || rec.notes}>
                              {rec.exemptionReason || rec.notes || "مستثنى معتمد"}
                            </span>
                          ) : rec.isOffDayAttendance ? (
                            <span className="text-[#0891b2] dark:text-cyan-300 font-bold text-[10px]">تكليف إضافي</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                              منضبط بالموعد ✓
                            </span>
                          )}
                          {rec.reviewedByName && (
                            <div className="text-[9px] text-slate-500 dark:text-slate-400">
                              مراجعة: {rec.reviewedByName}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">{renderStatusBadge(rec)}</td>
                      {canReviewAttendance && (
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => openRecordReview(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 border border-[#cadce9] dark:border-[#184468] text-[10px] font-bold cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>مراجعة وتصحيح</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* MANAGER REVIEW & CORRECTION MODAL */}
      {reviewModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/35 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="brand-header-bg px-5 py-4 flex items-center justify-between text-white border-b border-cyan-400/30">
              <div className="flex items-center gap-2">
                <Edit3 className="w-4 h-4 text-cyan-300" />
                <h3 className="text-sm font-black">مراجعة وتصحيح حالة الحضور والتأخير</h3>
              </div>
              <button
                type="button"
                onClick={() => setReviewModal(null)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="p-5 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
                <div>
                  <div className="font-black text-slate-900 dark:text-white">
                    {reviewModal.record?.userName || reviewModal.slot?.userName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                    {reviewModal.record?.employeeId || reviewModal.slot?.employeeId} · التاريخ:{" "}
                    {reviewModal.record?.date || today}
                  </div>
                </div>
                <div className="text-left font-mono text-[11px]" dir="ltr">
                  <div className="text-[#0891b2] dark:text-cyan-300 font-bold">
                    {reviewModal.record?.scheduledStart || reviewModal.slot?.scheduledStart || "07:00"} -{" "}
                    {reviewModal.record?.scheduledEnd || reviewModal.slot?.scheduledEnd || "15:00"}
                  </div>
                  {reviewModal.record?.checkInTime && (
                    <div className="text-emerald-600 dark:text-emerald-400">
                      بصمة الدخول: {reviewModal.record.checkInTime}
                    </div>
                  )}
                </div>
              </div>

              {reviewModal.record?.checkInTime && (
                <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-700/40 text-[11px] text-emerald-800 dark:text-emerald-200 font-semibold">
                  هذا الموظف لديه بصمة حضور مسجلة ({reviewModal.record.checkInTime})، لذا لا يمكن تحويل حالته إلى غائب وفق سياسة رَصِين المعتمدة.
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200 block">
                  الحالة المعتمدة بعد المراجعة:
                </label>
                <select
                  value={reviewNewStatus}
                  onChange={(e) => setReviewNewStatus(e.target.value as AttendanceRecordStatus)}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2.5 text-slate-900 dark:text-white font-bold"
                >
                  <option value="present">حاضر بالموعد (إلغاء التأخير / تصحيح حضور)</option>
                  <option value="late">حاضر متأخر (اعتماد أو تعديل دقائق التأخير)</option>
                  <option value="excused">مستثنى معتمد (إجازة / استئذان / تكليف / عذر مقبول)</option>
                  {!reviewModal.record?.checkInTime && (
                    <option value="absent">تأكيد الغياب (اعتماد الغياب في التقييم الشهري)</option>
                  )}
                </select>
              </div>

              {reviewNewStatus === "late" && (
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-200 block">
                    دقائق التأخير الفعلية المعتمدة:
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={600}
                    value={reviewDelayMinutes}
                    onChange={(e) => setReviewDelayMinutes(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 font-mono font-bold text-amber-700 dark:text-amber-300"
                  />
                </div>
              )}

              {(reviewNewStatus === "present" || reviewNewStatus === "late") &&
                !reviewModal.record?.checkInTime && (
                  <div className="space-y-1.5">
                    <label className="font-bold text-slate-700 dark:text-slate-200 block">
                      وقت الحضور اليدوي المصحح:
                    </label>
                    <input
                      type="time"
                      value={reviewManualCheckIn}
                      onChange={(e) => setReviewManualCheckIn(e.target.value)}
                      dir="ltr"
                      className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                )}

              {reviewNewStatus === "excused" && (
                <div className="space-y-1.5">
                  <label className="font-bold text-slate-700 dark:text-slate-200 block">
                    نوع الاستثناء المعتمد:
                  </label>
                  <select
                    value={reviewExemptionType}
                    onChange={(e) => setReviewExemptionType(e.target.value as AttendanceExemptionType)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-900 dark:text-white font-bold"
                  >
                    <option value="leave">إجازة رسمية معتمدة</option>
                    <option value="permission">استئذان معتمد</option>
                    <option value="assignment">تكليف ميداني / مهمة رسمية</option>
                    <option value="manager_override">عذر إداري مقبول من المدير</option>
                  </select>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200 block">
                  سبب المراجعة / التوجيه الإداري (إلزامي للتوثيق):
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="مثال: تكليف ميداني خارجي معتمد / تأكيد الغياب بعد انتهاء المناوبة / عذر طارئ مقبول..."
                  value={reviewNote}
                  onChange={(e) => setReviewNote(e.target.value)}
                  className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              {reviewModal.record?.correctionHistory &&
                reviewModal.record.correctionHistory.length > 0 && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] space-y-1.5 max-h-28 overflow-y-auto">
                    <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <History className="w-3 h-3" />
                      <span>سجل المراجعات السابقة ({reviewModal.record.correctionHistory.length})</span>
                    </div>
                    {reviewModal.record.correctionHistory.map((h) => (
                      <div key={h.id} className="text-[10px] text-slate-600 dark:text-slate-300 border-t border-slate-200/60 dark:border-[#184468] pt-1">
                        <strong>{h.actorName}</strong>: {h.reason} ({h.at.slice(0, 16).replace("T", " ")})
                      </div>
                    ))}
                  </div>
                )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="submit"
                  disabled={reviewSubmitting}
                  className="flex-1 py-2.5 rounded-xl brand-primary-btn font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {reviewSubmitting ? "جاري الاعتماد..." : "حفظ واعتماد التصحيح"}
                </button>
                <button
                  type="button"
                  onClick={() => setReviewModal(null)}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-200 font-bold text-xs cursor-pointer"
                >
                  إلغاء
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* APPROVED EXEMPTIONS REGISTRY MODAL (LEAVES / PERMISSIONS / OFFICIAL ASSIGNMENTS) */}
      {showExemptionsModal && canReviewAttendance && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/35 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="brand-header-bg px-5 py-4 flex items-center justify-between text-white border-b border-cyan-400/30">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-cyan-300" />
                <h3 className="text-sm font-black">إدارة الإجازات والاستئذانات والتكليفات المعتمدة (المستثناة تلقائياً)</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowExemptionsModal(false)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 text-xs">
              <form
                onSubmit={handleCreateExemption}
                className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-3"
              >
                <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-[#0891b2]" />
                  <span>اعتماد إجازة أو استئذان أو تكليف رسمي جديد</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">الموظف:</label>
                    <select
                      required
                      value={exEmpId}
                      onChange={(e) => setExEmpId(e.target.value)}
                      className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="">اختر الموظف...</option>
                      {employeesList.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.employeeId})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">نوع الاستثناء:</label>
                    <select
                      value={exType}
                      onChange={(e) => setExType(e.target.value as "leave" | "permission" | "assignment")}
                      className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="leave">إجازة معتمدة</option>
                      <option value="permission">استئذان معتمد</option>
                      <option value="assignment">تكليف رسمي / مهمة خارجية</option>
                    </select>
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">من تاريخ:</label>
                    <input
                      type="date"
                      required
                      value={exStartDate}
                      onChange={(e) => setExStartDate(e.target.value)}
                      dir="ltr"
                      className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">إلى تاريخ:</label>
                    <input
                      type="date"
                      required
                      value={exEndDate}
                      onChange={(e) => setExEndDate(e.target.value)}
                      dir="ltr"
                      className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">العنوان / السبب المختصر:</label>
                    <input
                      type="text"
                      placeholder="مثال: إجازة سنوية / تكليف فرع آخر..."
                      value={exTitle}
                      onChange={(e) => setExTitle(e.target.value)}
                      className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-600 dark:text-slate-300 block mb-1">ملاحظات إضافية:</label>
                    <input
                      type="text"
                      placeholder="رقم القرار أو التفاصيل..."
                      value={exNotes}
                      onChange={(e) => setExNotes(e.target.value)}
                      className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2.5 py-2 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={exSaving}
                  className="px-4 py-2 rounded-xl brand-primary-btn font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {exSaving ? "جاري الاعتماد..." : "اعتماد الاستثناء واستثناء الموظف تلقائياً"}
                </button>
              </form>

              <div className="space-y-2">
                <div className="font-black text-[#0a2540] dark:text-white">
                  السجل النشط للاستثناءات المعتمدة ({exemptionsRegistry.length})
                </div>
                {exemptionsRegistry.length === 0 ? (
                  <div className="p-4 text-center text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#06182c] rounded-xl">
                    لا توجد إجازات أو تكليفات مسجلة حالياً (تُستثنى الاستئذانات المعتمدة في قسم الاستئذانات تلقائياً كذلك).
                  </div>
                ) : (
                  <div className="space-y-2">
                    {exemptionsRegistry.map((item) => (
                      <div
                        key={item.id}
                        className="p-3 rounded-xl bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {item.userName} ({item.employeeId}) —{" "}
                            <span className="text-[#0891b2] dark:text-cyan-300">{item.title}</span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                            من {item.startDate} إلى {item.endDate} · اعتمد بواسطة: {item.approvedByName}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleRevokeExemption(item.id)}
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                          title="إلغاء الاستثناء"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
