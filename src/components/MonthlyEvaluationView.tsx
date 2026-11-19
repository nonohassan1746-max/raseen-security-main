import React, { useState, useEffect } from "react";
import {
  Award,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  User,
  Calendar,
  Shield,
  RefreshCw,
  Trophy,
  AlertOctagon,
  Printer,
  ChevronDown,
  TrendingUp,
  Percent,
  Check,
  Building,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { MonthlyEvaluation } from "../types";
import { PrintBrandHeader } from "./PrintBrandHeader";
import { useSyncRefresh } from "../utils/syncBus";

export const MonthlyEvaluationView: React.FC = () => {
  const { user } = useAuth();
  const { branding } = useSettings();
  const isManager = user?.role === "manager";

  const [evaluations, setEvaluations] = useState<MonthlyEvaluation[]>([]);
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterGrade, setFilterGrade] = useState<string>("all");
  const [selectedEvaluation, setSelectedEvaluation] = useState<MonthlyEvaluation | null>(null);

  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const showToast = (type: "success" | "error", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  };

  const loadData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const res = await fetch("/api/evaluations", { cache: "no-store" });
      const data = await res.json();
      if (data.evaluations) setEvaluations(data.evaluations);
    } catch (e: any) {
      console.error(e);
      if (!silent) showToast("error", "فشل جلب بيانات التقييم الشهري.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  useSyncRefresh(
    ["evaluations", "violations", "warnings", "achievements", "attendance", "employees"],
    () => {
      loadData(true);
    },
    true
  );

  const handleRecalculate = async () => {
    setRecalculating(true);
    try {
      const res = await fetch("/api/evaluations/recalculate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      if (data.evaluations) setEvaluations(data.evaluations);
      showToast("success", "تمت إعادة احتساب جميع التقييمات الشهرية آلياً وفق أحدث البيانات.");
    } catch (err: any) {
      showToast("error", err?.message || "فشل إعادة الاحتساب.");
    } finally {
      setRecalculating(false);
    }
  };

  const filteredEvaluations = evaluations.filter((e) => {
    const matchesSearch =
      e.employeeName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.employeeNumber.toLowerCase().includes(searchTerm.toLowerCase());

    const matchesGrade = filterGrade === "all" || e.grade === filterGrade;

    return matchesSearch && matchesGrade;
  });

  const avgScore =
    evaluations.length > 0
      ? Math.round(
          evaluations.reduce((acc, curr) => acc + curr.totalScore, 0) / evaluations.length
        )
      : 95;

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-7xl mx-auto font-sans text-slate-900 dark:text-slate-100 bg-[#eef5fa] dark:bg-[#051424] min-h-full transition-colors">
      <PrintBrandHeader
        reportTitle={
          selectedEvaluation
            ? `بطاقة الأداء الشهري المعتمدة — ${selectedEvaluation.employeeName}`
            : "التقييم الشهري وبطاقات الأداء"
        }
        reportSubtitle={
          selectedEvaluation
            ? `الرقم الوظيفي: ${selectedEvaluation.employeeNumber} · التقدير: ${selectedEvaluation.grade} (${selectedEvaluation.totalScore}%)`
            : `${branding.organizationName}${branding.departmentName ? ` · ${branding.departmentName}` : ""}`
        }
      />

      {/* Toast */}
      {toast && (
        <div
          className={`fixed top-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-5 py-3 rounded-2xl shadow-xl border text-sm font-semibold print:hidden ${
            toast.type === "success"
              ? "bg-white dark:bg-[#081d33] border-cyan-300 dark:border-cyan-500/40 text-[#0891b2] dark:text-cyan-200"
              : "bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300"
          }`}
        >
          <CheckCircle2 className="w-5 h-5 brand-accent-text" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 rounded-2xl p-5 md:p-6 shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center text-cyan-300">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black text-white tracking-wide flex flex-wrap items-center gap-2">
                <span>التقييم الشهري وبطاقة الأداء</span>
                <span className="text-xs font-semibold text-cyan-200">· {branding.organizationName}</span>
              </h1>
              <p className="text-xs text-cyan-200/90">
                احتساب الدرجات آلياً من 100% بنقل المخالفات والغيابات والأعمال المتميزة تلقائياً دون تكرار
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <button
            onClick={handleRecalculate}
            disabled={recalculating}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl brand-primary-btn font-bold text-xs shadow-sm active:scale-95 transition-all cursor-pointer"
            title="إعادة احتساب وتحديث الدرجات الآن"
          >
            <RefreshCw className={`w-4 h-4 ${recalculating ? "animate-spin" : ""}`} />
            <span>{recalculating ? "جاري التحديث الآلي..." : "تحديث واحتساب التقييم آلياً"}</span>
          </button>

          <button
            onClick={() => window.print()}
            className="p-2.5 rounded-xl bg-white/10 border border-white/15 text-cyan-100 hover:text-white hover:bg-white/20 transition-colors cursor-pointer"
            title="طباعة تقرير التقييم"
          >
            <Printer className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">الموظفون المقيّمون</span>
          <span className="text-2xl font-black text-[#0a2540] dark:text-white font-mono tabular-nums">{evaluations.length}</span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-cyan-200 dark:border-cyan-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-semibold block mb-1">متوسط درجات المنظومة</span>
          <span className="text-2xl font-black text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">{avgScore}%</span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-emerald-200 dark:border-emerald-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold block mb-1">الحاصلون على تقدير ممتاز</span>
          <span className="text-2xl font-black text-emerald-600 dark:text-emerald-400 font-mono tabular-nums">
            {evaluations.filter((e) => e.grade === "ممتاز").length}
          </span>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-4 shadow-xs">
          <span className="text-[11px] text-rose-700 dark:text-rose-300 font-semibold block mb-1">بحاجة إلى تحسين</span>
          <span className="text-2xl font-black text-rose-600 dark:text-rose-400 font-mono tabular-nums">
            {evaluations.filter((e) => e.grade === "يحتاج تحسين").length}
          </span>
        </div>
      </div>

      {/* Formula Card Explainer */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 text-xs space-y-2.5 shadow-xs">
        <div className="flex items-center gap-2 text-[#0a2540] dark:text-white font-bold">
          <Percent className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
          <span>آلية الحساب الرقمية الدقيقة (المجموع الأقصى: 100%):</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-[11px] text-slate-700 dark:text-slate-300">
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
            <strong className="text-[#0891b2] dark:text-cyan-300">1. الانضباط والحضور (30%):</strong> مهلة سماح معتمدة ({evaluations[0]?.gracePeriodMinutesUsed ?? 10} د)، خصم آلي للتأخر والغياب المؤكد مع استثناء الإجازات والتكليفات المعتمدة.
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
            <strong className="text-[#0891b2] dark:text-cyan-300">2. الالتزام باللوائح (30%):</strong> خصم آلي لنقاط المخالفات المعتمدة (5 إلى 20 نقطة).
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
            <strong className="text-[#0891b2] dark:text-cyan-300">3. المهام والجولات (30%):</strong> إنجاز جولات السلامة واستلام وتسليم الورديات بنجاح.
          </div>
          <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
            <strong className="text-[#0891b2] dark:text-cyan-300">4. نقاط التميز (+10%):</strong> مكافآت الأعمال المتميزة واليقظة الأمنية الاستثنائية.
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 p-3 rounded-2xl shadow-xs flex flex-col md:flex-row items-center justify-between gap-3 text-xs">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="بحث بالموظف، أو الرقم الوظيفي..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl pr-9 pl-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          <select
            value={filterGrade}
            onChange={(e) => setFilterGrade(e.target.value)}
            className="bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
          >
            <option value="all">كافة التقديرات</option>
            <option value="ممتاز">تقدير ممتاز (90% فأعلى)</option>
            <option value="جيد جداً">تقدير جيد جداً (80% - 89%)</option>
            <option value="جيد">تقدير جيد (70% - 79%)</option>
            <option value="يحتاج تحسين">يحتاج تحسين (أقل من 70%)</option>
          </select>
        </div>
      </div>

      {/* Evaluations Table */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="brand-table-head font-bold">
              <tr>
                <th className="py-3.5 px-4">الموظف والرقم الوظيفي</th>
                <th className="py-3.5 px-4 text-center">الحضور (30)</th>
                <th className="py-3.5 px-4 text-center">الانضباط (30)</th>
                <th className="py-3.5 px-4 text-center">المهام والجولات (30)</th>
                <th className="py-3.5 px-4 text-center">التميز (+10)</th>
                <th className="py-3.5 px-4 text-center">الدرجة الإجمالية</th>
                <th className="py-3.5 px-4 text-center">التقدير العام</th>
                <th className="py-3.5 px-4">ملاحظات الإدارة</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-[#163d61]">
              {filteredEvaluations.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-slate-500 dark:text-slate-400">
                    لا توجد سجلات تقييم تطابق البحث.
                  </td>
                </tr>
              ) : (
                filteredEvaluations.map((ev) => (
                  <tr
                    key={ev.id}
                    onClick={() => setSelectedEvaluation(ev)}
                    className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] cursor-pointer transition-colors"
                  >
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 dark:text-white text-sm">{ev.employeeName}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {ev.employeeNumber} • شهر {ev.month}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                      {ev.attendanceScore}/30
                      {ev.lateDays > 0 && (
                        <span className="block text-[9px] text-amber-700 dark:text-amber-300 font-sans">
                          {ev.lateDays} تأخير{ev.totalDelayMinutes ? ` (${ev.totalDelayMinutes} د)` : ""}
                        </span>
                      )}
                      {ev.absenceDays > 0 && (
                        <span className="block text-[9px] text-rose-600 dark:text-rose-400 font-sans">
                          {ev.absenceDays} غياب مؤكد
                        </span>
                      )}
                      {(ev.provisionalAbsenceDays || 0) > 0 && (
                        <span className="block text-[9px] text-rose-500/90 dark:text-rose-300/90 font-sans">
                          {ev.provisionalAbsenceDays} غياب مبدئي
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono tabular-nums font-bold">
                      <span
                        className={ev.disciplineScore < 25 ? "text-rose-600 dark:text-rose-400" : "text-[#0891b2] dark:text-cyan-300"}
                      >
                        {ev.disciplineScore}/30
                      </span>
                      {ev.violationsCount > 0 && (
                        <span className="block text-[9px] text-rose-600 dark:text-rose-400 font-sans">
                          {ev.violationsCount} مخالفة
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono tabular-nums font-bold text-[#0891b2] dark:text-cyan-300">
                      {ev.dutiesScore}/30
                    </td>

                    <td className="py-3.5 px-4 text-center font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                      +{ev.bonusScore}
                      {ev.achievementsCount > 0 && (
                        <span className="block text-[9px] text-amber-600 dark:text-amber-400 font-sans">
                          {ev.achievementsCount} تكريم
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 font-mono tabular-nums font-black text-sm text-[#0891b2] dark:text-cyan-300">
                        <span>{ev.totalScore}%</span>
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-center">
                      <span
                        className={`inline-block px-3 py-1 rounded-lg text-xs font-bold border ${
                          ev.grade === "ممتاز"
                            ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                            : ev.grade === "جيد جداً"
                            ? "bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30"
                            : ev.grade === "جيد"
                            ? "bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                            : "bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
                        }`}
                      >
                        {ev.grade}
                      </span>
                    </td>

                    <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300 max-w-xs truncate" title={ev.notes}>
                      {ev.notes || "سجل انضباطي سليم"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Detailed Modal per Employee */}
      {selectedEvaluation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden">
            <div className="brand-header-bg px-6 py-4 flex items-center justify-between border-b border-cyan-400/35 text-white">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-cyan-300" />
                <h3 className="text-base font-bold">بطاقة الأداء الشهري المعتمدة</h3>
              </div>
              <button
                onClick={() => setSelectedEvaluation(null)}
                className="text-cyan-200 hover:text-white cursor-pointer print:hidden"
              >
                ✕
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-center justify-between brand-header-bg border border-cyan-400/30 p-4 rounded-xl text-white">
                <div>
                  <h4 className="text-base font-bold text-white">{selectedEvaluation.employeeName}</h4>
                  <p className="text-cyan-200 font-mono tabular-nums mt-0.5">
                    الرقم الوظيفي: {selectedEvaluation.employeeNumber}
                  </p>
                </div>
                <div className="text-left font-mono tabular-nums">
                  <div className="text-2xl font-black text-cyan-300">{selectedEvaluation.totalScore}%</div>
                  <span className="text-xs font-bold text-cyan-100">{selectedEvaluation.grade}</span>
                </div>
              </div>

              {/* Breakdown */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">حضور وانصراف</span>
                  <span className="text-base font-bold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                    {selectedEvaluation.attendanceScore} / 30
                  </span>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    تأخر: {selectedEvaluation.lateDays} ({selectedEvaluation.totalDelayMinutes || 0} د) · غياب مؤكد: {selectedEvaluation.absenceDays}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">انضباط ولوائح</span>
                  <span className="text-base font-bold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                    {selectedEvaluation.disciplineScore} / 30
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61]">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block mb-1">مهام وجولات</span>
                  <span className="text-base font-bold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                    {selectedEvaluation.dutiesScore} / 30
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30">
                  <span className="text-[10px] text-amber-700 dark:text-amber-300 font-semibold block mb-1">نقاط التميز</span>
                  <span className="text-base font-bold text-amber-700 dark:text-amber-300 font-mono tabular-nums">
                    +{selectedEvaluation.bonusScore} / 10
                  </span>
                </div>
              </div>

              {/* Notes */}
              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] text-slate-700 dark:text-slate-200">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block mb-0.5">ملاحظات الاعتماد:</span>
                <p>{selectedEvaluation.notes}</p>
                <div className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                  مراجع التقييم: {selectedEvaluation.reviewedBy || "إدارة الأمن والسلامة"}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-[#cadce9] dark:border-[#163d61] flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2.5 rounded-xl brand-primary-btn font-semibold flex items-center gap-2 cursor-pointer print:hidden"
                >
                  <Printer className="w-4 h-4" />
                  <span>طباعة بطاقة الأداء</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEvaluation(null)}
                  className="px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-[#0b2540] hover:bg-slate-200 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 font-medium cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
