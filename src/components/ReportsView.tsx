import React, { useState, useEffect, useCallback } from "react";
import {
  Calendar,
  ChevronLeft,
  Download,
  Printer,
  FileCheck2,
  TrendingUp,
  AlertTriangle,
  Award,
  CheckCircle2,
  ShieldCheck,
  Check,
  MapPin,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { PrintBrandHeader } from "./PrintBrandHeader";
import { ParkingViolationIcon, VehiclePlateBadge } from "./ParkingViolationBadge";
import { useSyncRefresh } from "../utils/syncBus";

interface ReportsViewProps {
  onBack?: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({ onBack }) => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const [reportType, setReportType] = useState<"general" | "custom">("general");
  const [startDate, setStartDate] = useState(
    new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 10));

  const [violations, setViolations] = useState<any[]>([]);
  const [attendance, setAttendance] = useState<any[]>([]);
  const [attendancePolicy, setAttendancePolicy] = useState<any>(null);
  const [inspections, setInspections] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchReportData = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setLoading(true);
      try {
        const [vData, aData, iData] = await Promise.all([
          fetch(
            `/api/violations?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
            {
              cache: "no-store",
              headers: { "x-user-role": user.role, "x-user-id": user.id },
            }
          ).then((r) => (r.ok ? r.json() : { violations: [] })),
          fetch("/api/attendance", { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : { attendance: [] }
          ),
          fetch("/api/inspections", { cache: "no-store" }).then((r) =>
            r.ok ? r.json() : { inspections: [] }
          ),
        ]);
        setViolations(vData.violations || []);
        setAttendance(aData.attendance || []);
        if (aData.policy) setAttendancePolicy(aData.policy);
        setInspections(iData.inspections || []);
      } catch {
        // silent
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user?.id, user?.role]
  );

  useEffect(() => {
    void fetchReportData(false);
  }, [fetchReportData]);

  useSyncRefresh(
    ["violations", "attendance", "inspections", "branding", "warnings", "achievements", "evaluations", "employees"],
    () => {
      void fetchReportData(true);
    },
    Boolean(user?.id)
  );

  const handlePrint = () => {
    window.print();
  };

  // Scoped records based on reportType ("general" = all records, "custom" = date range filter)
  const scopedViolations =
    reportType === "custom"
      ? violations.filter((v) => (!startDate || v.date >= startDate) && (!endDate || v.date <= endDate))
      : violations;
  const scopedAttendance =
    reportType === "custom"
      ? attendance.filter((a) => (!startDate || (a.date || "") >= startDate) && (!endDate || (a.date || "") <= endDate))
      : attendance;

  // Dynamic calculations based on real database records
  const totalViolations = scopedViolations.length;
  const parkingViolationsCount = scopedViolations.filter((v) => v.type === "الوقوف الخاطئ").length;
  const violationCountsByType: Record<string, number> = {};
  scopedViolations.forEach((v) => {
    const type = v.type || "أخرى";
    violationCountsByType[type] = (violationCountsByType[type] || 0) + 1;
  });

  const violationStats = Object.entries(violationCountsByType)
    .map(([type, count]) => ({
      type,
      count,
      pct: totalViolations > 0 ? Math.round((count / totalViolations) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Dynamic commitment rate with automatic tardiness & absence rules
  const totalAtt = scopedAttendance.length;
  const isLateAtt = (a: any) =>
    a.status !== "excused" &&
    a.status !== "absent" &&
    a.status !== "provisional_absent" &&
    (a.status === "late" || a.arrivalStatus === "late" || (a.status === "left" && (a.delayMinutes || 0) > 0));
  const lateAttRecords = scopedAttendance.filter(isLateAtt);
  const lateAttCount = lateAttRecords.length;
  const totalDelayMinutes = lateAttRecords.reduce((sum, a) => sum + Math.max(0, Number(a.delayMinutes || 0)), 0);
  const confirmedAbsCount = scopedAttendance.filter((a) => !a.checkInTime && a.status === "absent").length;
  const provisionalAbsCount = scopedAttendance.filter((a) => !a.checkInTime && a.status === "provisional_absent").length;
  const excusedAttCount = scopedAttendance.filter((a) => a.status === "excused").length;
  const onTimeAtt = scopedAttendance.filter((a) => Boolean(a.checkInTime) && !isLateAtt(a)).length;
  const evaluatedAttDenom = Math.max(0, totalAtt - excusedAttCount);
  const attendanceCommitment =
    evaluatedAttDenom > 0 ? Math.round((onTimeAtt / evaluatedAttDenom) * 100) : totalAtt > 0 ? 100 : 0;
  const commitmentRate =
    totalAtt === 0 && totalViolations === 0
      ? 0
      : Math.max(0, (totalAtt > 0 ? attendanceCommitment : 100) - totalViolations * 2);

  const dashOffset = 238.76 * (1 - commitmentRate / 100);

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans overflow-y-auto pb-24 select-none transition-colors">
      {/* 1. TOP APP BAR */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30 print:hidden">
        <button
          onClick={onBack}
          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-200 hover:text-white transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="text-center">
          <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
            التقارير والإحصائيات
          </h2>
          <p className="text-[11px] text-cyan-200/90 font-medium">{branding.organizationName}</p>
        </div>
        <div className="w-8" />
      </div>

      {/* 2. BODY CONTENT */}
      <div className="p-4 sm:p-5 max-w-3xl mx-auto w-full space-y-3.5 my-auto print:max-w-full print:my-0">
        <PrintBrandHeader
          reportTitle="تقرير الالتزام والانضباط والمخالفات"
          reportSubtitle={`${branding.organizationName}${branding.departmentName ? ` · ${branding.departmentName}` : ""} · الفترة ${startDate.replace(/-/g, "/")} - ${endDate.replace(/-/g, "/")}`}
        />

        {/* Toggle Segmented Control */}
        <div className="flex items-center gap-1.5 p-1 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#163d61] rounded-xl shadow-xs print:hidden">
          <button
            onClick={() => setReportType("general")}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all text-center cursor-pointer ${
              reportType === "general"
                ? "brand-primary-btn shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            التقارير العامة
          </button>
          <button
            onClick={() => setReportType("custom")}
            className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all text-center cursor-pointer ${
              reportType === "custom"
                ? "brand-primary-btn shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            التقارير الخاصة (حسب التاريخ)
          </button>
        </div>

        {/* Date Range Selector Card */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-3 flex flex-wrap items-center justify-between gap-2 shadow-xs print:border-slate-300">
          {reportType === "custom" ? (
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold w-full justify-between">
              <div className="flex items-center gap-2">
                <span className="font-sans font-bold text-slate-600 dark:text-slate-300">من:</span>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  dir="ltr"
                  className="bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="font-sans font-bold text-slate-600 dark:text-slate-300">إلى:</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  dir="ltr"
                  className="bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-lg px-2 py-1 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 text-xs font-sans font-semibold">
                <span>كافة السجلات المرصودة حتى</span>
                <span className="font-mono" dir="ltr">{endDate.replace(/-/g, "/")}</span>
              </div>
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300 text-xs font-bold">
                <Calendar className="w-4 h-4 brand-accent-text" />
              </div>
            </>
          )}
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-3 text-center shadow-xs">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">إجمالي المخالفات</div>
            <div className="text-xl font-black text-[#0a2540] dark:text-white font-mono mt-1">{totalViolations}</div>
          </div>
          <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-cyan-300/70 dark:border-cyan-500/35 p-3 text-center shadow-xs">
            <div className="text-[11px] font-bold text-[#0891b2] dark:text-cyan-300 flex items-center justify-center gap-1">
              <ParkingViolationIcon size="sm" />
              <span>الوقوف الخاطئ</span>
            </div>
            <div className="text-xl font-black text-[#0891b2] dark:text-cyan-300 font-mono mt-1">{parkingViolationsCount}</div>
          </div>
          <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-3 text-center shadow-xs">
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">جولات الفحص</div>
            <div className="text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono mt-1">{inspections.length}</div>
          </div>
        </div>

        {/* Tardiness & Absence Automated Summary Card */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 shadow-xs space-y-2.5 print:border-slate-300">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white">
              تقرير التأخير والغياب التلقائي والاستثناءات
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30">
              مهلة السماح المعتمدة: {attendancePolicy?.gracePeriodMinutes ?? 10} دقائق
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
            <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-700/40">
              <div className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300">حضور بالموعد</div>
              <div className="text-lg font-black font-mono text-emerald-700 dark:text-emerald-300">{onTimeAtt}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-700/40">
              <div className="text-[10px] font-bold text-amber-800 dark:text-amber-300">حالات التأخر</div>
              <div className="text-lg font-black font-mono text-amber-700 dark:text-amber-300">{lateAttCount}</div>
              <div className="text-[9px] text-amber-700/90 dark:text-amber-300/80">إجمالي {totalDelayMinutes} دقيقة</div>
            </div>
            <div className="p-2.5 rounded-xl bg-rose-50/70 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-700/40">
              <div className="text-[10px] font-bold text-rose-800 dark:text-rose-300">الغياب</div>
              <div className="text-lg font-black font-mono text-rose-700 dark:text-rose-300">{confirmedAbsCount}</div>
              <div className="text-[9px] text-rose-700/90 dark:text-rose-300/80">مؤكد · {provisionalAbsCount} مبدئي</div>
            </div>
            <div className="p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/80 dark:border-indigo-700/40">
              <div className="text-[10px] font-bold text-indigo-800 dark:text-indigo-300">استثناءات معتمدة</div>
              <div className="text-lg font-black font-mono text-indigo-700 dark:text-indigo-300">{excusedAttCount}</div>
              <div className="text-[9px] text-indigo-700/90 dark:text-indigo-300/80">إجازة / استئذان / تكليف</div>
            </div>
          </div>
        </div>

        {/* Radial Donut Gauge: نسبة الالتزام */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 shadow-xs flex flex-col items-center print:border-slate-300">
          <h3 className="text-xs font-bold text-slate-800 dark:text-white mb-2 self-start">
            مؤشر الالتزام والانضباط العام
          </h3>

          <div className="relative w-36 h-36 flex items-center justify-center my-1">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke="#cbd5e1"
                strokeOpacity="0.4"
                strokeWidth="10"
              />
              <circle
                cx="50"
                cy="50"
                r="38"
                fill="transparent"
                stroke={branding.secondaryColor || "#0891b2"}
                strokeWidth="10"
                strokeDasharray="238.76"
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-3xl font-black brand-accent-text leading-none font-sans" dir="ltr">
                {commitmentRate}%
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-bold mt-1">
                {totalViolations === 0 && totalAtt === 0 ? "لا توجد بيانات" : "معدل الانضباط"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-300 pt-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: branding.secondaryColor || "#0891b2" }} />
              ملتزم
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#f97316]" />
              غير ملتزم
            </span>
          </div>
        </div>

        {/* الأكثر تكراراً: Progress Bars Section */}
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 shadow-xs space-y-3 print:border-slate-300">
          <h3 className="text-xs font-bold text-slate-800 dark:text-white">
            أكثر المخالفات تكراراً
          </h3>

          {violationStats.length === 0 ? (
            <div className="py-6 text-center">
              <div className="w-10 h-10 rounded-full bg-cyan-50 dark:bg-cyan-500/15 brand-accent-text flex items-center justify-center mx-auto mb-2 border border-cyan-200 dark:border-cyan-500/30">
                <Check className="w-5 h-5" />
              </div>
              <span className="text-xs font-bold text-slate-800 dark:text-white">
                {totalAtt === 0 ? "لا توجد بيانات مخالفات مسجلة" : "السجل خالٍ تماماً من المخالفات"}
              </span>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                لم تُسجل أي مخالفات. سيتم حساب النسب آلياً بمجرد رصد أي مخالفة فعلية.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {violationStats.map((item, idx) => {
                const colors = ["bg-[#0891b2]", "bg-[#0284c7]", "bg-[#4f46e5]", "bg-amber-600"];
                const barColor = colors[idx % colors.length];
                return (
                  <div key={item.type}>
                    <div className="flex items-center justify-between text-slate-700 dark:text-slate-300 font-semibold mb-1">
                      <span className="flex items-center gap-1.5">
                        {item.type === "الوقوف الخاطئ" && <ParkingViolationIcon size="sm" />}
                        <span>{item.type}</span>
                      </span>
                      <span className="font-mono brand-accent-text font-bold">{item.pct}% ({item.count})</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 dark:bg-[#0b2540] rounded-full overflow-hidden">
                      <div className={`h-full ${barColor} rounded-full`} style={{ width: `${item.pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Violations Detail Table in Report */}
        {scopedViolations.length > 0 && (
          <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 p-4 shadow-xs space-y-2.5 print:border-slate-300">
            <h3 className="text-xs font-bold text-slate-800 dark:text-white">
              سجل المخالفات التفصيلي في التقرير
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-[11px] border-collapse">
                <thead>
                  <tr className="brand-table-head">
                    <th className="p-2 rounded-tr-lg">اسم المخالف</th>
                    <th className="p-2">نوع المخالفة</th>
                    <th className="p-2">الموقع والبوابة</th>
                    <th className="p-2">اللوحة</th>
                    <th className="p-2">التاريخ</th>
                    <th className="p-2 rounded-tl-lg">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
                  {scopedViolations.slice(0, 20).map((v) => (
                    <tr key={v.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]">
                      <td className="p-2 font-bold text-slate-900 dark:text-white">{v.employeeName}</td>
                      <td className="p-2 font-semibold">
                        <span className="inline-flex items-center gap-1">
                          {v.type === "الوقوف الخاطئ" && <ParkingViolationIcon size="sm" />}
                          <span>{v.type}</span>
                        </span>
                      </td>
                      <td className="p-2 text-slate-600 dark:text-slate-300">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#0891b2]" />
                          {v.location}
                          {v.gate ? ` — ${v.gate}` : ""}
                        </span>
                      </td>
                      <td className="p-2">
                        {v.vehiclePlateLetters || v.vehiclePlateNumbers ? (
                          <VehiclePlateBadge
                            letters={v.vehiclePlateLetters}
                            numbers={v.vehiclePlateNumbers}
                            compact
                          />
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="p-2 font-mono text-slate-500 dark:text-slate-400" dir="ltr">
                        {v.date} {v.time}
                      </td>
                      <td className="p-2 font-bold text-[#0891b2] dark:text-cyan-300">{v.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Print / Export Actions */}
        <div className="flex items-center gap-2 pt-1 print:hidden">
          <button
            onClick={handlePrint}
            className="flex-1 h-11 bg-white dark:bg-[#081d33] hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-800 dark:text-slate-100 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 brand-accent-text" />
            <span>طباعة التقرير</span>
          </button>
          <button
            onClick={handlePrint}
            className="flex-1 h-11 brand-primary-btn rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>حفظ / تصدير PDF</span>
          </button>
        </div>
      </div>

      {/* Bottom wave */}
      <div className="relative w-full h-16 overflow-hidden pointer-events-none mt-auto print:hidden">
        <svg
          className="absolute bottom-0 w-full h-full"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
        >
          <path
            fill={branding.secondaryColor || "#0891b2"}
            fillOpacity="0.16"
            d="M0,96L48,117.3C96,139,192,181,288,186.7C384,192,480,160,576,149.3C672,139,768,149,864,170.7C960,192,1056,224,1152,218.7C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
          />
        </svg>
      </div>
    </div>
  );
};
