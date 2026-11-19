import React, { useCallback, useEffect, useState } from "react";
import {
  BrainCircuit,
  Building2,
  CheckCircle2,
  Gauge,
  Lock,
  RefreshCw,
  Save,
  ShieldCheck,
  Sliders,
  Sparkles,
} from "lucide-react";
import { safeReadJson } from "../utils/fetchSessionInterceptor";
import type { DepartmentReadinessReport, DrillsAiSystemConfig } from "../types";

interface OrgDrillsSummaryItem {
  id: string;
  slug: string;
  name: string;
  enabled: boolean;
  drillsCount: number;
  evaluationsCount: number;
  pendingReviewsCount: number;
  readinessScore: number;
  readinessLabelAr: string;
}

interface OwnerDrillsOverviewPayload {
  selectedOrgId: string;
  config: DrillsAiSystemConfig;
  readinessReport: DepartmentReadinessReport;
  organizationsOverview: OrgDrillsSummaryItem[];
  engineVersion: string;
  governanceNotice: string;
}

export const OwnerDrillsAiPanel: React.FC<{
  onNotify?: (type: "success" | "error", msg: string) => void;
  onChanged?: () => void;
}> = ({ onNotify, onChanged }) => {
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [data, setData] = useState<OwnerDrillsOverviewPayload | null>(null);
  const [draft, setDraft] = useState<DrillsAiSystemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(
    async (orgIdOverride?: string) => {
      setLoading(true);
      try {
        const target = orgIdOverride !== undefined ? orgIdOverride : selectedOrgId;
        const url = target
          ? `/api/owner/drills-ai/overview?orgId=${encodeURIComponent(target)}`
          : "/api/owner/drills-ai/overview";
        const res = await fetch(url, { cache: "no-store" });
        const json = await safeReadJson<any>(res, {});
        if (!res.ok) throw new Error(json?.error || "تعذر تحميل إعدادات محلل الفرضيات.");
        setData(json as OwnerDrillsOverviewPayload);
        setSelectedOrgId(json.selectedOrgId);
        setDraft(json.config);
      } catch (err: any) {
        onNotify?.("error", err?.message || "تعذر تحميل بيانات محلل الفرضيات.");
      } finally {
        setLoading(false);
      }
    },
    [selectedOrgId, onNotify]
  );

  useEffect(() => {
    void loadData("");
  }, []);

  const weightSum = draft
    ? draft.weights.responseSpeed +
      draft.weights.discipline +
      draft.weights.communication +
      draft.weights.instructionExecution
    : 100;

  const handleSaveConfig = async () => {
    if (!draft || !selectedOrgId) return;
    if (weightSum !== 100) {
      onNotify?.("error", `يجب أن يساوي مجموع أوزان التقييم 100% (المجموع الحالي: ${weightSum}%).`);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/owner/drills-ai/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          ...draft,
          governanceLockNoPenalties: true,
        }),
      });
      const json = await safeReadJson<any>(res, {});
      if (!res.ok) throw new Error(json?.error || "تعذر حفظ الإعدادات.");
      onNotify?.("success", json.message || "تم حفظ إعدادات محلل الأداء الأمني RASEEN AI.");
      await loadData(selectedOrgId);
      onChanged?.();
    } catch (err: any) {
      onNotify?.("error", err?.message || "تعذر الحفظ.");
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-8 text-center text-xs font-bold text-slate-500">
        جاري تحميل لوحة إدارة وتطوير محلل الأداء الأمني RASEEN AI...
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-5">
      {/* Header Banner */}
      <div className="bg-gradient-to-l from-[#0a2540] via-[#0e3459] to-[#0a2540] text-white rounded-2xl p-5 border border-cyan-500/30 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-[11px] font-black text-cyan-200 mb-1">
              <BrainCircuit className="w-3.5 h-3.5" />
              <span>إدارة وتطوير الإضافة من مركز المالك</span>
            </div>
            <h2 className="text-lg font-black">محلل الأداء الأمني للفرضيات — RASEEN AI</h2>
            <p className="text-xs text-cyan-100/85 mt-0.5">
              تحكّم مركزي كامل في أوزان التقييم، عتبات الجاهزية، ضوابط مراجعة المدير، وتقارير الجاهزية الأمنية عبر جميع الجهات دون التأثير على وظائف رَصِين أو الرابط الأساسي.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(selectedOrgId)}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              disabled={saving || !draft || weightSum !== 100}
              onClick={() => void handleSaveConfig()}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#06b6d4] disabled:opacity-50 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "جاري الحفظ..." : "حفظ إعدادات الجهة"}</span>
            </button>
          </div>
        </div>

        {/* Immutable Governance Lock Notice */}
        <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/40 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 text-emerald-100 font-bold">
            <Lock className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{data?.governanceNotice}</span>
          </div>
          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-mono text-[10px]">
            {data?.engineVersion}
          </span>
        </div>
      </div>

      {/* Multi-Tenant Organizations Selector & Readiness Grid */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
        <div className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#0891b2]" />
          <span>اختر الجهة لإدارة إعدادات RASEEN AI واستعراض جاهزيتها</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {(data?.organizationsOverview || []).map((org) => {
            const active = org.id === selectedOrgId;
            return (
              <button
                key={org.id}
                type="button"
                onClick={() => void loadData(org.id)}
                className={`text-right p-3.5 rounded-xl border transition cursor-pointer space-y-1.5 ${
                  active
                    ? "bg-cyan-50 dark:bg-cyan-950/40 border-[#0891b2] shadow-xs"
                    : "bg-slate-50 dark:bg-[#06182c] border-slate-200 dark:border-[#184468]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-slate-900 dark:text-white truncate">{org.name}</span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                      org.enabled
                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300"
                        : "bg-rose-100 text-rose-700"
                    }`}
                  >
                    {org.enabled ? "مفعّل" : "معطّل"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{org.drillsCount} فرضيات · {org.evaluationsCount} تقييم</span>
                  <span className="font-mono font-black text-[#0891b2]">
                    {org.evaluationsCount > 0 ? `${org.readinessScore}%` : "—"}
                  </span>
                </div>
                <div className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">{org.readinessLabelAr}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Configuration Controls */}
      {draft && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Operational Toggles + Weights */}
          <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-5">
            <div className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[#0891b2]" />
              <span>ضوابط التشغيل وأوزان التقييم (من 100 درجة)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  key: "enabled" as const,
                  label: "تفعيل محلل الأداء الأمني RASEEN AI",
                  desc: "إتاحة التحليل الذكي للفرضيات داخل هذه الجهة",
                },
                {
                  key: "autoAnalyzeOnComplete" as const,
                  label: "تحليل تلقائي فور إتمام كل فرضية",
                  desc: "حساب درجات المشاركين والتوصيات تلقائياً عند الإغلاق",
                },
                {
                  key: "requireManagerApprovalBeforeEmployeeView" as const,
                  label: "إلزام مراجعة واعتماد المدير",
                  desc: "تخضع النتائج لمراجعة المدير قبل عرضها للموظف",
                },
                {
                  key: "allowEmployeeSelfCheckIn" as const,
                  label: "تأكيد الاستجابة الميدانية للموظف",
                  desc: "السماح للمشارك بتوثيق استجابته في الفرضية النشطة",
                },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={Boolean(draft[item.key])}
                    onChange={(e) => setDraft({ ...draft, [item.key]: e.target.checked })}
                  />
                  <div>
                    <div className="text-xs font-black text-slate-900 dark:text-white">{item.label}</div>
                    <div className="text-[10.5px] text-slate-500 mt-0.5">{item.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            {/* 4 Axis Weights */}
            <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-black text-slate-800 dark:text-white">
                  توزيع أوزان المحاور الأربعة (المجموع الإلزامي = 100%)
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-black ${
                    weightSum === 100
                      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  المجموع: {weightSum}%
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: "قياسي متوازن (30/25/20/25)", w: { responseSpeed: 30, discipline: 25, communication: 20, instructionExecution: 25 } },
                  { label: "تركيز سرعة استجابة (40/20/15/25)", w: { responseSpeed: 40, discipline: 20, communication: 15, instructionExecution: 25 } },
                  { label: "تركيز تعليمات وانضباط (20/30/20/30)", w: { responseSpeed: 20, discipline: 30, communication: 20, instructionExecution: 30 } },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setDraft({ ...draft, weights: preset.w })}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-[10.5px] font-bold cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { key: "responseSpeed" as const, label: "سرعة الاستجابة" },
                  { key: "discipline" as const, label: "الانضباط والالتزام" },
                  { key: "communication" as const, label: "التواصل والتنسيق" },
                  { key: "instructionExecution" as const, label: "تنفيذ التعليمات" },
                ].map((w) => (
                  <div key={w.key} className="p-3 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                    <label className="text-[10.5px] font-bold text-slate-600 dark:text-slate-300">{w.label} (%)</label>
                    <input
                      type="number"
                      min={5}
                      max={70}
                      value={draft.weights[w.key]}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          weights: { ...draft.weights, [w.key]: Number(e.target.value || 0) },
                        })
                      }
                      className="w-full mt-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-sm font-mono font-black"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Custom Organizational Training Directive */}
            <div>
              <label className="text-xs font-black text-slate-800 dark:text-white">
                توجيه تدريبي مخصص للجهة (يُدمج في توصيات RASEEN AI)
              </label>
              <textarea
                rows={2}
                value={draft.customTrainingNotes || ""}
                onChange={(e) => setDraft({ ...draft, customTrainingNotes: e.target.value })}
                placeholder="مثال: التأكيد على الالتزام بقناة الاتصال الموحدة رقم 2 ونقاط التجمع المعتمدة..."
                className="w-full mt-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-xs"
              />
            </div>
          </div>

          {/* Owner Executive Readiness Card */}
          <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-4">
            <div className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <Gauge className="w-4 h-4 text-[#0891b2]" />
              <span>التقرير الذكي للمالك — الجاهزية الأمنية</span>
            </div>

            {data?.readinessReport && (
              <>
                <div className="rounded-2xl bg-gradient-to-l from-[#0a2540] to-[#103960] text-white p-4 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] text-cyan-200 font-bold">{data.readinessReport.organizationName}</div>
                    <div className="text-3xl font-black font-mono mt-1">
                      {data.readinessReport.totalEvaluationsCount > 0
                        ? `${data.readinessReport.overallReadinessScore}%`
                        : "—"}
                    </div>
                    <div className="text-xs font-bold text-cyan-100 mt-0.5">
                      {data.readinessReport.totalEvaluationsCount > 0
                        ? data.readinessReport.readinessLabelAr
                        : "لا توجد فرضيات محلّلة بعد"}
                    </div>
                  </div>
                  <ShieldCheck className="w-12 h-12 text-cyan-300 opacity-90" />
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed bg-slate-50 dark:bg-[#06182c] p-3.5 rounded-xl border border-slate-200 dark:border-[#184468]">
                  {data.readinessReport.executiveReportAr}
                </p>

                <div className="grid grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                    <div className="text-[10.5px] text-slate-500">إجمالي الفرضيات</div>
                    <div className="text-lg font-black font-mono text-slate-900 dark:text-white">
                      {data.readinessReport.totalDrillsCount}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                    <div className="text-[10.5px] text-slate-500">بانتظار مراجعة المدير</div>
                    <div className="text-lg font-black font-mono text-amber-600">
                      {data.readinessReport.pendingReviewsCount}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 flex items-center gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-200">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>حوكمة RASEEN AI: قفل منع العقوبات والقرارات الإدارية التلقائية مفعّل ولا يمكن تجاوزه.</span>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
