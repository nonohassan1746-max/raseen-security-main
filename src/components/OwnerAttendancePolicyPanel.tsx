import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
} from "lucide-react";
import type { AttendancePolicyConfig } from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";

interface ShiftGracePreview {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  graceCutoffTime: string;
  assignedCount: number;
}

interface OrgOption {
  id: string;
  name: string;
  slug: string;
}

interface OwnerAttendancePolicyPanelProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

const GRACE_PRESETS = [0, 5, 10, 15, 20, 30];

export const OwnerAttendancePolicyPanel: React.FC<OwnerAttendancePolicyPanelProps> = ({
  onNotify,
  onChanged,
}) => {
  const [organizations, setOrganizations] = useState<OrgOption[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [policy, setPolicy] = useState<AttendancePolicyConfig | null>(null);
  const [shifts, setShifts] = useState<ShiftGracePreview[]>([]);
  const [recalculateToday, setRecalculateToday] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const loadPolicy = useCallback(
    async (orgId?: string) => {
      try {
        setLoading(true);
        const query = orgId ? `?orgId=${encodeURIComponent(orgId)}` : "";
        const res = await fetch(`/api/owner/attendance-policy${query}`, { cache: "no-store" });
        const data = await safeReadJson<any>(res);
        if (!res.ok || !data?.policy) {
          throw new Error(extractApiErrorMessage(res, data, "تعذر تحميل سياسة التأخير والغياب."));
        }
        setOrganizations(Array.isArray(data.organizations) ? data.organizations : []);
        setSelectedOrgId(data.organizationId || data.policy.organizationId || "");
        setPolicy(data.policy);
        setShifts(Array.isArray(data.shifts) ? data.shifts : []);
      } catch (err: any) {
        onNotify("error", err?.message || "فشل تحميل إعدادات سياسة التأخير والغياب.");
      } finally {
        setLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadPolicy();
  }, [loadPolicy]);

  const computeLocalCutoff = (startHHMM: string, graceMin: number): string => {
    const m = startHHMM.match(/^(\d{1,2}):(\d{2})/);
    if (!m) return startHHMM;
    const total = (Number(m[1]) * 60 + Number(m[2]) + Math.max(0, graceMin)) % 1440;
    const h = Math.floor(total / 60);
    const mins = total % 60;
    return `${String(h).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  };

  const handleSave = async () => {
    if (!policy) return;
    try {
      setSaving(true);
      const res = await fetch("/api/owner/attendance-policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId || policy.organizationId,
          recalculateUnreviewedToday: recalculateToday,
          enabled: policy.enabled,
          gracePeriodMinutes: policy.gracePeriodMinutes,
          applyToAllShifts: true,
          autoProvisionalAbsenceEnabled: policy.autoProvisionalAbsenceEnabled,
          exemptApprovedLeaves: policy.exemptApprovedLeaves,
          exemptApprovedPermissions: policy.exemptApprovedPermissions,
          exemptApprovedAssignments: policy.exemptApprovedAssignments,
          countProvisionalAbsenceInEvaluation: policy.countProvisionalAbsenceInEvaluation,
          lateDeductionPoints: policy.lateDeductionPoints,
          absenceDeductionPoints: policy.absenceDeductionPoints,
        }),
      });
      const data = await safeReadJson<any>(res);
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(res, data, "تعذر حفظ سياسة التأخير والغياب."));
      }
      if (data?.policy) setPolicy(data.policy);
      if (Array.isArray(data?.shifts)) setShifts(data.shifts);
      onNotify("success", data?.message || "تم حفظ سياسة التأخير والغياب بنجاح.");
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "فشل حفظ سياسة التأخير والغياب.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !policy) {
    return (
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-300">
        جاري تحميل إعدادات نظام التأخير والغياب التلقائي...
      </div>
    );
  }

  if (!policy) return null;

  return (
    <div className="space-y-4">
      {/* Header & Org Selector */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base font-black text-[#0a2540] dark:text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-[#0891b2] dark:text-cyan-400" />
            <span>نظام التأخير والغياب التلقائي — تحكم المالك</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            ضبط مهلة السماح المعتمدة من بداية كل مناوبة، وقواعد الغياب المبدئي التلقائي والاستثناءات وربطها بالتقييم الشهري والتقارير.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {organizations.length > 0 && (
            <div className="flex items-center gap-2 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-xs">
              <Building2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
              <select
                value={selectedOrgId}
                onChange={(e) => {
                  const nextOrg = e.target.value;
                  setSelectedOrgId(nextOrg);
                  void loadPolicy(nextOrg);
                }}
                className="bg-transparent text-slate-800 dark:text-white font-bold focus:outline-none"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id} className="bg-white dark:bg-[#081d33]">
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => void loadPolicy(selectedOrgId)}
            className="px-3 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0d2844] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>تحديث</span>
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 rounded-xl brand-primary-btn text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? "جاري الحفظ..." : "حفظ واعتماد السياسة"}</span>
          </button>
        </div>
      </div>

      {/* Immutable Protection Rule Banner */}
      <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-700/50 rounded-2xl p-3.5 flex items-start gap-3 text-xs">
        <Lock className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <div className="font-bold text-emerald-900 dark:text-emerald-200">
            قاعدة حماية ثابتة في منظومة رَصِين:
          </div>
          <p className="text-emerald-800/90 dark:text-emerald-300/90">
            لا يُسجَّل أي موظف غائباً نهائياً إذا حضر وسجّل بصمة الحضور حتى لو كان متأخراً؛ يُحتسب «حاضراً متأخراً» بدقائق التأخير الفعلية فقط. وتخضع جميع حالات الغياب المبدئي لمراجعة وتصحيح المدير حسب الصلاحيات.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Grace Period & Rules */}
        <div className="lg:col-span-7 space-y-4">
          {/* Grace Period Control Card */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                  1. مهلة السماح من بداية وقت الدوام (بالدقائق)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تُطبّق تلقائياً على جميع جداول المناوبات حسب وقت بداية كل مناوبة (صباحية / مسائية / ليلية).
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                <input
                  type="checkbox"
                  checked={policy.enabled}
                  onChange={(e) => setPolicy({ ...policy, enabled: e.target.checked })}
                  className="w-4 h-4 accent-[#0891b2]"
                />
                <span className="text-slate-700 dark:text-slate-200">تفعيل النظام</span>
              </label>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex items-center gap-2 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">مهلة السماح:</span>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={policy.gracePeriodMinutes}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      gracePeriodMinutes: Math.max(0, Math.min(120, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-20 text-center font-mono font-black text-lg text-[#0891b2] dark:text-cyan-300 bg-white dark:bg-[#0a223b] border border-[#cadce9] dark:border-[#184468] rounded-lg py-1"
                />
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">دقيقة</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {GRACE_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setPolicy({ ...policy, gracePeriodMinutes: mins })}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                      policy.gracePeriodMinutes === mins
                        ? "bg-[#0891b2] text-white border-[#0891b2]"
                        : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468] hover:border-cyan-400"
                    }`}
                  >
                    {mins} د{mins === 10 ? " (الافتراضي)" : ""}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
              <div className="p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-700/40">
                <div className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>خلال أول {policy.gracePeriodMinutes} دقائق</span>
                </div>
                <p className="text-emerald-700/90 dark:text-emerald-300/80 mt-1">
                  يُسجّل الموظف <strong>حاضر دون تأخير</strong> (دقائق التأخير = 0).
                </p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-700/40">
                <div className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>بعد مرور {policy.gracePeriodMinutes} دقائق</span>
                </div>
                <p className="text-amber-700/90 dark:text-amber-300/80 mt-1">
                  يُسجّل الموظف <strong>حاضر متأخر</strong> مع احتساب دقائق التأخير الفعلية من بداية المناوبة.
                </p>
              </div>
            </div>
          </div>

          {/* Automatic Absence & Exemptions Card */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
              2. الغياب المبدئي التلقائي والاستثناءات المعتمدة
            </h3>

            <div className="space-y-2.5 text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                <input
                  type="checkbox"
                  checked={policy.autoProvisionalAbsenceEnabled}
                  onChange={(e) =>
                    setPolicy({ ...policy, autoProvisionalAbsenceEnabled: e.target.checked })
                  }
                  className="w-4 h-4 mt-0.5 accent-[#0891b2]"
                />
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    تسجيل «غياب مبدئي تلقائي» عند انتهاء المناوبة دون بصمة حضور
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    إذا لم يسجل الموظف الحضور طوال فترة الدوام، يُسجّل غياب مبدئي تلقائياً ويُرفع لمراجعة المدير وتصحيحه أو اعتماده.
                  </div>
                </div>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policy.exemptApprovedLeaves}
                    onChange={(e) =>
                      setPolicy({ ...policy, exemptApprovedLeaves: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">استثناء الإجازات المعتمدة</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policy.exemptApprovedPermissions}
                    onChange={(e) =>
                      setPolicy({ ...policy, exemptApprovedPermissions: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">استثناء الاستئذانات المعتمدة</span>
                </label>

                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={policy.exemptApprovedAssignments}
                    onChange={(e) =>
                      setPolicy({ ...policy, exemptApprovedAssignments: e.target.checked })
                    }
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span className="font-bold text-slate-800 dark:text-slate-200">استثناء التكليفات الرسمية</span>
                </label>
              </div>
            </div>
          </div>

          {/* Monthly Evaluation Weights Card */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
              3. الربط التلقائي مع التقييم الشهري والتقارير
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200 block">
                  خصم نقاط التقييم لكل يوم تأخير
                </label>
                <input
                  type="number"
                  min={0}
                  max={15}
                  value={policy.lateDeductionPoints}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      lateDeductionPoints: Math.max(0, Math.min(15, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-3 py-1.5 font-mono font-bold text-[#0891b2] dark:text-cyan-300"
                />
              </div>

              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-1.5">
                <label className="font-bold text-slate-700 dark:text-slate-200 block">
                  خصم نقاط التقييم لكل يوم غياب مؤكد
                </label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={policy.absenceDeductionPoints}
                  onChange={(e) =>
                    setPolicy({
                      ...policy,
                      absenceDeductionPoints: Math.max(0, Math.min(30, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-lg px-3 py-1.5 font-mono font-bold text-rose-600 dark:text-rose-400"
                />
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={policy.countProvisionalAbsenceInEvaluation}
                  onChange={(e) =>
                    setPolicy({ ...policy, countProvisionalAbsenceInEvaluation: e.target.checked })
                  }
                  className="w-4 h-4 accent-[#0891b2]"
                />
                <span className="text-slate-700 dark:text-slate-200 font-semibold">
                  احتساب «الغياب المبدئي» ضمن خصم التقييم قبل تأكيد المدير (الافتراضي: ينتظر تأكيد المدير)
                </span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={recalculateToday}
                  onChange={(e) => setRecalculateToday(e.target.checked)}
                  className="w-4 h-4 accent-[#0891b2]"
                />
                <span className="text-slate-700 dark:text-slate-200 font-semibold">
                  إعادة تطبيق مهلة السماح الجديدة على بصمات اليوم التلقائية غير المراجعة فور الحفظ
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Right: Live Shift Cutoff Preview */}
        <div className="lg:col-span-5">
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#0891b2] dark:text-cyan-400" />
                <span>تطبيق مهلة السماح على جميع المناوبات</span>
              </h3>
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30">
                +{policy.gracePeriodMinutes} دقيقة
              </span>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              تُحسب المهلة تلقائياً من وقت بداية كل مناوبة بما فيها المناوبات الليلية الممتدة بعد منتصف الليل:
            </p>

            <div className="space-y-2.5">
              {shifts.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-[#f7fbfe] dark:bg-[#06182c] rounded-xl border border-[#cadce9] dark:border-[#184468]">
                  لا توجد مناوبات مسجلة حالياً؛ ستُطبّق المهلة تلقائياً فور إضافة أي مناوبة.
                </div>
              ) : (
                shifts.map((shift) => {
                  const liveCutoff = computeLocalCutoff(shift.startTime, policy.gracePeriodMinutes);
                  return (
                    <div
                      key={shift.id}
                      className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-3"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#0a2540] dark:text-white">
                          {shift.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5" dir="ltr">
                          {shift.startTime} — {shift.endTime}
                        </div>
                      </div>
                      <div className="text-left">
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          حاضر دون تأخير حتى
                        </div>
                        <div className="text-sm font-black font-mono text-emerald-600 dark:text-emerald-400" dir="ltr">
                          {liveCutoff}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="pt-2 border-t border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>آخر اعتماد: {policy.updatedBy}</span>
              </span>
              <span className="font-mono" dir="ltr">
                {policy.updatedAt ? policy.updatedAt.slice(0, 16).replace("T", " ") : ""}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
