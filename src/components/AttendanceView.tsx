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
} from "lucide-react";
import { AttendanceRecord } from "../types";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useSyncRefresh } from "../utils/syncBus";

export const AttendanceView: React.FC = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const [attendanceList, setAttendanceList] = useState<AttendanceRecord[]>([]);
  const [liveStats, setLiveStats] = useState<any>(null);
  const [absentList, setAbsentList] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isManager = user?.role === "manager";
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
      if (attData.stats) {
        setLiveStats(attData.stats);
        setAbsentList(attData.stats.absentUsers || []);
      }
    } catch (e: any) {
      console.error("Fetch attendance error:", e);
    } finally {
      setLoading(false);
    }
  };

  useSyncRefresh(
    ["attendance", "radar", "branches", "settings", "shifts", "schedules", "employees"],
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
    setTimeout(() => setToast(null), 4000);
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
    liveStats?.presentToday ?? attendanceList.filter((a) => a.date === today).length;
  const onTimeCount =
    liveStats?.onTimeCount ??
    attendanceList.filter((a) => a.date === today && a.status === "present").length;
  const lateCount =
    liveStats?.lateCount ??
    attendanceList.filter((a) => a.date === today && a.status === "late").length;
  const attendanceRate =
    totalScheduledToday > 0 ? Math.round((totalPresentToday / totalScheduledToday) * 100) : 0;
  const onTimeRate =
    totalPresentToday > 0 ? Math.round((onTimeCount / totalPresentToday) * 100) : 0;

  // Dynamic shift-by-shift counts
  const morningCount = attendanceList.filter(
    (a) => a.date === today && (a.shiftId === "shift-morning" || a.scheduledStart === "07:00")
  ).length;
  const eveningCount = attendanceList.filter(
    (a) => a.date === today && (a.shiftId === "shift-evening" || a.scheduledStart === "15:00")
  ).length;
  const nightCount = attendanceList.filter(
    (a) => a.date === today && (a.shiftId === "shift-night" || a.scheduledStart === "23:00")
  ).length;

  const filteredList = attendanceList.filter((a) => {
    const visibleToUser = isManager || a.userId === user?.id;
    const term = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !term ||
      a.userName.toLowerCase().includes(term) ||
      a.employeeId.toLowerCase().includes(term) ||
      a.date.toLowerCase().includes(term);
    const matchesStatus =
      filterStatus === "all" ||
      (filterStatus === "left" ? Boolean(a.checkOutTime) : a.status === filterStatus);
    return visibleToUser && matchesSearch && matchesStatus;
  });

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
              رصد لحظي لمؤشرات حضور وانصراف منسوبي الأمن والسلامة وجداول المناوبات اليومية
            </p>
          </div>
        </div>

        <button
          onClick={() => void fetchAttendance()}
          disabled={loading}
          className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl border border-white/20 text-xs font-bold flex items-center gap-1.5 transition-all self-start md:self-auto cursor-pointer"
          title="تحديث البيانات"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-cyan-300" : "text-cyan-300"}`} />
          <span>تحديث السجل</span>
        </button>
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
                {totalPresentToday} من {totalForce}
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
              <span>تفصيل مؤشرات القوة البشرية والانضباط اليوم</span>
            </h3>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">{today}</span>
          </div>

          {/* 4 Stat Boxes */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-slate-200 dark:border-[#163d61] p-3 rounded-xl">
              <span className="text-[11px] text-slate-500 dark:text-slate-300 block font-bold">إجمالي القوة المسجلة</span>
              <p className="text-xl font-black text-[#0a2540] dark:text-white mt-1 tabular-nums">{totalForce}</p>
              <span className="text-[10px] text-slate-500 dark:text-slate-400">أفراد ومشرفين</span>
            </div>

            <div className="bg-emerald-50/70 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-emerald-800 dark:text-emerald-200 block font-bold">حضور بالموعد</span>
              <p className="text-xl font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">{onTimeCount}</p>
              <span className="text-[10px] text-emerald-700 dark:text-emerald-300/80">حضور منتظم اليوم</span>
            </div>

            <div className="bg-amber-50/70 dark:bg-amber-950/45 border border-amber-200 dark:border-amber-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-amber-800 dark:text-amber-200 block font-bold">تأخر مرصود</span>
              <p className="text-xl font-black text-amber-700 dark:text-amber-300 mt-1 tabular-nums">{lateCount}</p>
              <span className="text-[10px] text-amber-700 dark:text-amber-300/80">سجل متأخر اليوم</span>
            </div>

            <div className="bg-cyan-50/70 dark:bg-cyan-950/50 border border-cyan-200 dark:border-cyan-500/35 p-3 rounded-xl">
              <span className="text-[11px] text-cyan-900 dark:text-cyan-200 block font-bold">الانضباط بالموعد</span>
              <p className="text-xl font-black text-[#0891b2] dark:text-cyan-300 mt-1 tabular-nums">
                {totalPresentToday > 0 ? `${onTimeRate}%` : "0%"}
              </p>
              <span className="text-[10px] text-cyan-800 dark:text-cyan-300/80">
                {totalPresentToday > 0 ? "نسبة الالتزام الزمني" : "لا توجد بيانات"}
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
                <span>وضع الإشراف والمتابعة الإدارية (للاطلاع فقط)</span>
              </div>
              <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white">
                {user?.name || "المدير العام"}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                حساب المدير العام مخصص للاطلاع ومراقبة انضباط منسوبي الأمن والسلامة فقط، ومعفى تلقائياً من بصمة الدخول والانصراف وجداول الورديات.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#e4f3fa] dark:bg-[#0d2c4b] text-[#0369a1] dark:text-cyan-200 border border-cyan-300/60 dark:border-cyan-500/30 text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span>للاطلاع والمتابعة دون تسجيل حضور أو انصراف</span>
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
              <div className="mt-2.5 inline-flex items-center gap-2 text-xs bg-[#f7fbfe] dark:bg-[#0b2540] px-3 py-2 rounded-xl border border-slate-200 dark:border-[#163d61]">
                <User className="w-4 h-4 text-[#0891b2] dark:text-cyan-300" />
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  التاريخ: <span className="font-mono">{today}</span>
                </span>
                {myTodayRecord?.checkInTime && (
                  <span className="text-emerald-700 dark:text-emerald-300 font-bold">
                    • حضور: {myTodayRecord.checkInTime}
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

      {/* 2.5. AUTOMATIC ABSENCE DETECTION */}
      {isManager && absentList.length > 0 && (
        <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/35 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between border-b border-rose-200 dark:border-rose-500/30 pb-2">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 rounded-lg">
                <AlertTriangle className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black text-rose-900 dark:text-rose-100 flex items-center gap-2">
                  <span>رصد الغياب والتأخر التلقائي لليوم</span>
                  <span className="text-[10px] bg-rose-600 text-white px-2 py-0.5 rounded-lg font-bold tabular-nums">
                    {absentList.length} موظف لم يسجلوا الحضور بعد
                  </span>
                </h3>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1">
            {absentList.map((emp) => (
              <div
                key={emp.userId}
                className="bg-white dark:bg-[#081d33] p-3 rounded-xl border border-rose-200 dark:border-rose-500/30 flex items-center justify-between text-xs"
              >
                <div>
                  <span className="font-bold text-slate-900 dark:text-white block">{emp.userName}</span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                    {emp.employeeId} · {emp.shiftName}
                  </span>
                </div>
                <div className="text-left">
                  <span className="text-[10px] font-mono text-amber-700 dark:text-amber-300 block" dir="ltr">
                    {emp.scheduledStart}
                  </span>
                  <span className="text-[10px] bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 px-1.5 py-0.5 rounded font-bold">
                    لم يسجل بعد
                  </span>
                </div>
              </div>
            ))}
          </div>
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
                  ? "سجل حضور وانصراف منسوبي الأمن والسلامة الميداني"
                  : "سجل الحضور والانصراف الخاص بك"}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              إجمالي السجلات المسجلة: {attendanceList.length} سجل
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-60">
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
              <option value="present">حاضر في الموعد</option>
              <option value="late">متأخر</option>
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
                <th className="py-2.5 px-3 font-bold">التأخير</th>
                <th className="py-2.5 px-3 font-bold">طريقة التوثيق</th>
                <th className="py-2.5 px-3 font-bold">الحالة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
              {filteredList.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-slate-500 dark:text-slate-400">
                    لا توجد سجلات حضور مسجلة حالياً
                  </td>
                </tr>
              ) : (
                filteredList.map((rec) => (
                  <tr
                    key={rec.id}
                    className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] transition-colors"
                  >
                    <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <div className="w-6 h-6 rounded-lg bg-[#0a2540] dark:bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 flex items-center justify-center text-[10px] font-bold">
                        {rec.userName.slice(0, 1)}
                      </div>
                      <span>{rec.userName}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      {rec.employeeId}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 tabular-nums">{rec.date}</td>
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
                      {rec.status === "late" || (rec.delayMinutes || 0) > 0 ? (
                        <span className="text-amber-800 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-500/35 text-[10px] tabular-nums">
                          تأخر {rec.delayMinutes || 0} د
                        </span>
                      ) : rec.isOffDayAttendance ? (
                        <span className="text-[#0891b2] dark:text-cyan-300 font-bold text-[10px]">تكليف إضافي</span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-300 font-bold text-[10px]">
                          منضبط بالموعد ✓
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[11px]">
                      {rec.verificationMethod === "camera_auto" ||
                      rec.notes?.includes("تلقائي") ? (
                        <span className="text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-500/35 text-[10px] font-semibold">
                          تلقائي عند الاستلام/التسليم
                        </span>
                      ) : (
                        <span className="text-[#0891b2] dark:text-cyan-300 bg-cyan-50 dark:bg-cyan-950/50 px-2 py-0.5 rounded border border-cyan-200 dark:border-cyan-500/35 text-[10px] font-semibold">
                          بصمة إلكترونية
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          rec.status === "present"
                            ? "bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300"
                            : rec.status === "late"
                            ? "bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300"
                            : "bg-slate-100 dark:bg-[#0b2540] text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {rec.status === "present"
                          ? "حاضر بالموعد"
                          : rec.status === "late"
                          ? "متأخر"
                          : "انصرف"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
