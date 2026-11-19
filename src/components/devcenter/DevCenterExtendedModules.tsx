import React, { useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Eye,
  HeartPulse,
  Layers,
  Monitor,
  Play,
  Plus,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
  Terminal,
  TestTubes,
  Trash2,
  Workflow,
} from "lucide-react";
import type {
  DevCenterAction,
  DevCenterCommandLog,
  DevCenterExperiment,
  DevCenterModuleId,
  DevCenterNoCodeBlueprint,
  DevCenterNoCodeField,
  DevCenterNoCodeRuleStep,
  DevCenterPredictiveScan,
  DevCenterVisualInspection,
} from "../../types";
import { extractApiErrorMessage, safeReadJson } from "../../utils/fetchSessionInterceptor";

export type ExtendedDevCenterModuleId =
  | "smart_command_center"
  | "nocode_builder"
  | "visual_assistant"
  | "safe_experiment_lab"
  | "predictive_maintenance";

export function isExtendedDevCenterModule(id: DevCenterModuleId): id is ExtendedDevCenterModuleId {
  return (
    id === "smart_command_center" ||
    id === "nocode_builder" ||
    id === "visual_assistant" ||
    id === "safe_experiment_lab" ||
    id === "predictive_maintenance"
  );
}

interface DevCenterExtendedModulesProps {
  moduleId: ExtendedDevCenterModuleId;
  data: any;
  busy: boolean;
  setBusy: (b: boolean) => void;
  effectiveCan: (action: DevCenterAction) => boolean;
  orgQuery: string;
  loadModule: () => Promise<void>;
  showToast: (type: "success" | "error", text: string) => void;
}

function formatDateTimeAr(iso?: string | null): string {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("ar-SA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export const DevCenterExtendedModules: React.FC<DevCenterExtendedModulesProps> = ({
  moduleId,
  data,
  busy,
  setBusy,
  effectiveCan,
  orgQuery,
  loadModule,
  showToast,
}) => {
  // --- MODULE 12: SMART COMMAND CENTER ---
  const [commandInput, setCommandInput] = useState("");
  const [lastCommandResult, setLastCommandResult] = useState<DevCenterCommandLog | null>(null);

  // --- MODULE 13: NO-CODE BUILDER ---
  const [ncName, setNcName] = useState("نموذج فحص جاهزية بوابة ميدانية");
  const [ncType, setNcType] = useState<DevCenterNoCodeBlueprint["blueprintType"]>("smart_form");
  const [ncAudience, setNcAudience] = useState<DevCenterNoCodeBlueprint["targetAudience"]>("managers");
  const [ncDesc, setNcDesc] = useState("نموذج تشغيلي بدون كود لتوثيق الجاهزية الميدانية ورفع التنبيه الفوري.");
  const [ncFields, setNcFields] = useState<DevCenterNoCodeField[]>([
    { id: "f1", key: "gate_name", label: "اسم البوابة أو الموقع", type: "text", required: true },
    {
      id: "f2",
      key: "readiness_level",
      label: "مستوى الجاهزية",
      type: "select",
      required: true,
      options: ["ممتاز", "متوسط", "يحتاج متابعة"],
    },
    { id: "f3", key: "notes", label: "ملاحظات المشرف", type: "textarea", required: false },
  ]);
  const [ncSteps, setNcSteps] = useState<DevCenterNoCodeRuleStep[]>([
    { id: "s1", stepType: "trigger", title: "عند إرسال النموذج", detail: "توثيق التوقيت واسم المستخدم تلقائياً" },
    { id: "s2", stepType: "notification", title: "إشعار المدير المباشر", detail: "إرسال تنبيه عند اختيار يحتاج متابعة" },
  ]);
  const [newFieldLabel, setNewFieldLabel] = useState("");
  const [newFieldType, setNewFieldType] = useState<DevCenterNoCodeField["type"]>("text");
  const [newStepTitle, setNewStepTitle] = useState("");
  const [newStepType, setNewStepType] = useState<DevCenterNoCodeRuleStep["stepType"]>("action");

  // --- MODULE 14: VISUAL ASSISTANT ---
  const [fgHex, setFgHex] = useState("#0b5345");
  const [bgHex, setBgHex] = useState("#ffffff");
  const [customContrast, setCustomContrast] = useState<{
    fgHex: string;
    bgHex: string;
    ratio: number;
    wcagAA: boolean;
    wcagAAA: boolean;
  } | null>(null);
  const [visScreen, setVisScreen] = useState("شاشة الرئيسية للجوال");
  const [visViewport, setVisViewport] = useState<"mobile" | "tablet" | "desktop">("mobile");
  const [visSeverity, setVisSeverity] = useState<"info" | "warning" | "improvement">("improvement");
  const [visNote, setVisNote] = useState("");
  const [visCreateProposal, setVisCreateProposal] = useState(true);

  // --- MODULE 15: SAFE EXPERIMENT LAB ---
  const [expTitle, setExpTitle] = useState("محاكاة تعديل مهلة سماح التأخير إلى 15 دقيقة");
  const [expType, setExpType] = useState<DevCenterExperiment["experimentType"]>("policy_simulation");
  const [expDesc, setExpDesc] = useState("قياس أثر تعديل المهلة على سجلات الحضور الفعلية في الذاكرة دون تعديل الإنتاج.");
  const [expGraceMinutes, setExpGraceMinutes] = useState(15);
  const [expRolloutPct, setExpRolloutPct] = useState(25);
  const [expConcurrentUsers, setExpConcurrentUsers] = useState(60);
  const [expVariantName, setExpVariantName] = useState("بطاقات تنفيذية مضغوطة");

  // =========================================================================
  // MODULE 12: SMART COMMAND CENTER
  // =========================================================================
  if (moduleId === "smart_command_center") {
    const logs: DevCenterCommandLog[] = data?.logs || [];
    const presets: { label: string; command: string; sensitive: boolean }[] = data?.quickPresets || [];

    const executeCommand = async (cmdOverride?: string) => {
      const cmd = (cmdOverride ?? commandInput).trim();
      if (!cmd) {
        showToast("error", "يرجى كتابة أمر للتنفيذ أو اختيار أحد الأوامر الجاهزة.");
        return;
      }
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/commands/execute${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ commandText: cmd }),
        });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تنفيذ الأمر."));
        setLastCommandResult(out.log);
        if (!cmdOverride) setCommandInput("");
        showToast(
          out.requiresOwnerProposal ? "error" : "success",
          out.requiresOwnerProposal
            ? `تم إيقاف التنفيذ المباشر للأمر الحساس وتحويله إلى مقترح معزول (${out.proposal?.code}) بانتظار الاختبار وموافقة المالك.`
            : "تم تنفيذ أمر الفحص الآمن بنجاح دون تعديل أي بيانات إنتاجية."
        );
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "فشل تنفيذ الأمر.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Terminal className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
                وحدة تنفيذ الأوامر الذكية باللغة العربية
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تُنفَّذ أوامر الفحص والاستعلام القرائية فوراً. أي أمر برمجي حساس (حذف، نشر، تعديل، استعادة، أمان) يُعزل تلقائياً كمقترح يتطلب الاختبار وموافقة المالك.
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              بوابة حماية الأوامر الحساسة: مفعّلة
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !busy) void executeCommand();
              }}
              placeholder="اكتب أمراً بالعربية... مثال: افحص أداء الخادم والذاكرة، أو نفذ تدقيق أمان"
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs sm:text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => void executeCommand()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              تنفيذ الأمر
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {presets.map((p, idx) => (
              <button
                key={idx}
                type="button"
                disabled={busy}
                onClick={() => void executeCommand(p.command)}
                className={`px-3 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                  p.sensitive
                    ? "bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                    : "bg-slate-50 dark:bg-[#06182c] border-slate-200 dark:border-[#1a4369] text-slate-700 dark:text-slate-200 hover:border-[#0b5345]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {lastCommandResult && (
          <div
            className={`rounded-xl border p-4 space-y-3 ${
              lastCommandResult.sensitivity === "sensitive_mutation"
                ? "bg-amber-50/70 dark:bg-amber-950/20 border-amber-300 dark:border-amber-800"
                : "bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {lastCommandResult.sensitivity === "sensitive_mutation" ? (
                  <ShieldAlert className="w-4 h-4 text-amber-700 dark:text-amber-300" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />
                )}
                <span className="text-xs font-black text-slate-900 dark:text-white">
                  {lastCommandResult.sensitivity === "sensitive_mutation"
                    ? "تم حجب التنفيذ المباشر وتحويله لموافقة المالك"
                    : "نتيجة تنفيذ الأمر الفوري"}
                </span>
              </div>
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                {lastCommandResult.durationMs}ms · {lastCommandResult.linkedProposalCode || lastCommandResult.intent}
              </span>
            </div>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-relaxed">
              {lastCommandResult.summary}
            </p>
            {lastCommandResult.resultData && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Object.entries(lastCommandResult.resultData).map(([k, v]) => (
                  <div
                    key={k}
                    className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-lg px-3 py-2"
                  >
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{k}</div>
                    <div className="text-xs font-black text-slate-900 dark:text-white tabular-nums truncate">
                      {Array.isArray(v) ? v.join("، ") || "—" : String(v)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-black text-slate-900 dark:text-white">
            سجل الأوامر المنفذة والمحجوبة ({logs.length})
          </h4>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">لم يتم تنفيذ أي أوامر بعد. اختر أمراً جاهزاً أو اكتب أمرك أعلاه.</p>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#163d60]">
              {logs.map((item) => (
                <div key={item.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          item.sensitivity === "sensitive_mutation"
                            ? "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                            : "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300"
                        }`}
                      >
                        {item.sensitivity === "sensitive_mutation" ? "معزول لموافقة المالك" : "فحص آمن"}
                      </span>
                      <span className="text-xs font-black text-slate-900 dark:text-white">{item.commandText}</span>
                      {item.linkedProposalCode && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0d2a49] text-slate-700 dark:text-cyan-300 tabular-nums">
                          {item.linkedProposalCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.summary}</p>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {item.actorName} · {formatDateTimeAr(item.at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 13: NO-CODE BUILDER
  // =========================================================================
  if (moduleId === "nocode_builder") {
    const blueprints: DevCenterNoCodeBlueprint[] = data?.blueprints || [];

    const addField = () => {
      const label = newFieldLabel.trim();
      if (!label) return;
      const key = `field_${Date.now().toString(36).slice(-4)}`;
      setNcFields((prev) => [
        ...prev,
        {
          id: `f-${Date.now()}`,
          key,
          label,
          type: newFieldType,
          required: false,
          options: newFieldType === "select" ? ["خيار 1", "خيار 2"] : undefined,
        },
      ]);
      setNewFieldLabel("");
    };

    const addStep = () => {
      const title = newStepTitle.trim();
      if (!title) return;
      setNcSteps((prev) => [
        ...prev,
        { id: `s-${Date.now()}`, stepType: newStepType, title, detail: "إجراء آلي معزول لحين الاعتماد" },
      ]);
      setNewStepTitle("");
    };

    const saveBlueprint = async () => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/nocode${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: ncName,
            blueprintType: ncType,
            targetAudience: ncAudience,
            description: ncDesc,
            fields: ncFields,
            steps: ncSteps,
          }),
        });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر حفظ المخطط."));
        showToast("success", `تم حفظ المخطط (${out.blueprint?.code}) كمسودة — قم باختباره الآن قبل رفعه للمالك.`);
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "فشل حفظ المخطط.");
      } finally {
        setBusy(false);
      }
    };

    const testBlueprint = async (id: string) => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/nocode/${id}/test${orgQuery}`, { method: "POST" });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل الاختبار."));
        showToast(out.validation?.passed ? "success" : "error", out.validation?.report || "اكتمل الاختبار.");
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "تعذر تشغيل الاختبار.");
      } finally {
        setBusy(false);
      }
    };

    const submitBlueprintForApproval = async (id: string) => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/nocode/${id}/submit-approval${orgQuery}`, { method: "POST" });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل الرفع للمالك."));
        showToast("success", `تم رفع المخطط إلى بوابة موافقة المالك بنجاح (${out.proposal?.code}).`);
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "تعذر رفع المخطط.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Builder Editor */}
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Workflow className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
              منشئ النماذج والتدفقات بدون كود
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">اسم المخطط</label>
                <input
                  type="text"
                  value={ncName}
                  onChange={(e) => setNcName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">النوع</label>
                <select
                  value={ncType}
                  onChange={(e) => setNcType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                >
                  <option value="smart_form">نموذج ذكي</option>
                  <option value="workflow_rule">تدفق أتمتة</option>
                  <option value="kpi_widget">بطاقة مؤشر KPI</option>
                  <option value="approval_flow">مسار اعتماد إداري</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">الفئة المستهدفة</label>
                <select
                  value={ncAudience}
                  onChange={(e) => setNcAudience(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                >
                  <option value="managers">المدراء فقط</option>
                  <option value="employees">الموظفون (بعد موافقة المالك)</option>
                  <option value="both">المدراء والموظفون</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">الوصف</label>
                <input
                  type="text"
                  value={ncDesc}
                  onChange={(e) => setNcDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Fields */}
            <div className="pt-2 border-t border-slate-200 dark:border-[#163d60] space-y-2">
              <div className="text-xs font-black text-slate-800 dark:text-slate-100">الحقول ({ncFields.length})</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newFieldLabel}
                  onChange={(e) => setNewFieldLabel(e.target.value)}
                  placeholder="اسم الحقل الجديد..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
                <select
                  value={newFieldType}
                  onChange={(e) => setNewFieldType(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                >
                  <option value="text">نص</option>
                  <option value="number">رقم</option>
                  <option value="select">قائمة</option>
                  <option value="date">تاريخ</option>
                  <option value="textarea">ملاحظات</option>
                </select>
                <button
                  type="button"
                  onClick={addField}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-cyan-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  إضافة
                </button>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {ncFields.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-[#051426] border border-slate-200 dark:border-[#184468] text-xs"
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {f.label} <span className="text-[10px] text-slate-500">({f.type})</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setNcFields((prev) => prev.filter((x) => x.id !== f.id))}
                      className="text-rose-600 hover:text-rose-700 cursor-pointer"
                      aria-label="حذف الحقل"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Steps */}
            <div className="pt-2 border-t border-slate-200 dark:border-[#163d60] space-y-2">
              <div className="text-xs font-black text-slate-800 dark:text-slate-100">خطوات الأتمتة ({ncSteps.length})</div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newStepTitle}
                  onChange={(e) => setNewStepTitle(e.target.value)}
                  placeholder="عنوان الخطوة التلقائية..."
                  className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
                <select
                  value={newStepType}
                  onChange={(e) => setNewStepType(e.target.value as any)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                >
                  <option value="trigger">مشغّل</option>
                  <option value="condition">شرط</option>
                  <option value="action">إجراء</option>
                  <option value="notification">تنبيه</option>
                </select>
                <button
                  type="button"
                  onClick={addStep}
                  className="px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-cyan-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  إضافة
                </button>
              </div>
            </div>

            {effectiveCan("propose") && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveBlueprint()}
                className="w-full py-2.5 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
              >
                حفظ المخطط كمسودة معزولة (قبل الاختبار والنشر)
              </button>
            )}
          </div>

          {/* Live Interactive Preview */}
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                <Eye className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
                معاينة حية قبل الاختبار والنشر
              </h3>
              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 dark:bg-[#0d2a49] text-slate-600 dark:text-slate-300">
                وضع معاينة آمن
              </span>
            </div>
            <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#245985] bg-slate-50 dark:bg-[#051426] p-4 space-y-3">
              <div>
                <div className="text-sm font-black text-slate-900 dark:text-white">{ncName || "بدون عنوان"}</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">{ncDesc}</div>
              </div>
              <div className="space-y-2">
                {ncFields.map((f) => (
                  <div key={f.id} className="space-y-1">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
                      {f.label} {f.required && <span className="text-rose-500">*</span>}
                    </label>
                    {f.type === "textarea" ? (
                      <textarea
                        disabled
                        rows={2}
                        placeholder="معاينة حقل نصي متعدد الأسطر"
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs"
                      />
                    ) : f.type === "select" ? (
                      <select
                        disabled
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs"
                      >
                        {(f.options || ["خيار 1", "خيار 2"]).map((o, i) => (
                          <option key={i}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        disabled
                        type={f.type === "date" ? "date" : f.type === "number" ? "number" : "text"}
                        placeholder={`معاينة (${f.label})`}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-white dark:bg-[#081d33] text-xs"
                      />
                    )}
                  </div>
                ))}
              </div>
              {ncSteps.length > 0 && (
                <div className="pt-2 border-t border-slate-200 dark:border-[#184468] space-y-1">
                  <div className="text-[11px] font-black text-slate-700 dark:text-cyan-300">سير التنفيذ الآلي:</div>
                  {ncSteps.map((s, idx) => (
                    <div key={s.id} className="text-[11px] text-slate-600 dark:text-slate-300">
                      {idx + 1}. <strong>{s.title}</strong> — {s.detail}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Saved Blueprints */}
        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-black text-slate-900 dark:text-white">
            المخططات المحفوظة ({blueprints.length}) — الاختبار إلزامي قبل الرفع للمالك
          </h4>
          {blueprints.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">لا توجد مخططات محفوظة بعد.</p>
          ) : (
            <div className="space-y-2.5">
              {blueprints.map((bp) => (
                <div
                  key={bp.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50/70 dark:bg-[#06182c] flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-slate-200 dark:bg-[#0f3154] text-slate-800 dark:text-cyan-300 tabular-nums">
                        {bp.code}
                      </span>
                      <span className="text-xs font-black text-slate-900 dark:text-white">{bp.name}</span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          bp.status === "submitted_for_approval"
                            ? "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                            : bp.testPassed
                            ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300"
                            : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {bp.status === "submitted_for_approval"
                          ? `مرفوع للمالك (${bp.linkedProposalCode})`
                          : bp.testPassed
                          ? "اجتاز الاختبار"
                          : "مسودة غير مختبرة"}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      {bp.fields.length} حقول · {bp.steps.length} خطوات · بواسطة {bp.createdByName}
                    </p>
                    {bp.testReport && (
                      <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">{bp.testReport}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {effectiveCan("test") && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void testBlueprint(bp.id)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-white dark:bg-[#081d33] text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                      >
                        اختبار المخطط
                      </button>
                    )}
                    {effectiveCan("request_approval") && bp.status !== "submitted_for_approval" && (
                      <button
                        type="button"
                        disabled={busy || !bp.testPassed}
                        onClick={() => void submitBlueprintForApproval(bp.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                      >
                        <Send className="w-3.5 h-3.5" />
                        رفع لموافقة المالك
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 14: VISUAL ASSISTANT
  // =========================================================================
  if (moduleId === "visual_assistant") {
    const analysis = data?.analysis;
    const inspections: DevCenterVisualInspection[] = data?.inspections || [];

    const runContrastCheck = async () => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/visual-assistant/contrast${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ fgHex, bgHex }),
        });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل حساب التباين."));
        setCustomContrast(out);
      } catch (err: any) {
        showToast("error", err?.message || "تعذر فحص التباين.");
      } finally {
        setBusy(false);
      }
    };

    const saveInspection = async () => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/visual-assistant/inspections${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            screenName: visScreen,
            viewport: visViewport,
            severity: visSeverity,
            note: visNote,
            contrastRatio: customContrast?.ratio ?? null,
            createProposal: visCreateProposal,
          }),
        });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر حفظ ملاحظة الفحص."));
        setVisNote("");
        showToast(
          "success",
          out.proposal
            ? `تم حفظ ملاحظة الفحص وتحويلها لمقترح معزول (${out.proposal.code}) للاختبار وموافقة المالك.`
            : "تم توثيق ملاحظة الفحص المرئي بنجاح."
        );
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "فشل حفظ الملاحظة.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {/* Live System Topology */}
        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
              خريطة بنية منظومة رَصِين الحية — {analysis?.organizationName || "رَصِين"}
            </h3>
            <span className="text-[11px] font-bold text-slate-500 tabular-nums">
              آخر تحليل: {formatDateTimeAr(analysis?.analyzedAt)}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(analysis?.topologyNodes || []).map((node: any) => (
              <div
                key={node.id}
                className="p-3.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">{node.layer}</span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                      node.status === "healthy"
                        ? "bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300"
                        : "bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300"
                    }`}
                  >
                    {node.status === "healthy" ? "سليم" : "مراقبة"}
                  </span>
                </div>
                <div className="text-xs font-black text-slate-900 dark:text-white">{node.title}</div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">{node.metrics}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Contrast Checker + Responsive Readiness */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-black text-slate-900 dark:text-white">
              فاحص تباين الألوان الحقيقي (WCAG AA / AAA)
            </h4>
            <div className="space-y-2">
              {(analysis?.designTokens?.contrastChecks || []).map((c: any, idx: number) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] text-xs"
                >
                  <span className="font-bold text-slate-800 dark:text-slate-200">{c.pair}</span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="font-black text-slate-900 dark:text-white">{c.ratio}:1</span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                        c.wcagAA ? "bg-emerald-100 text-emerald-800" : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {c.wcagAAA ? "AAA" : c.wcagAA ? "AA" : "ضعيف"}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-[#163d60] flex flex-wrap items-end gap-2">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">لون النص</label>
                <input type="color" value={fgHex} onChange={(e) => setFgHex(e.target.value)} className="w-12 h-8 rounded cursor-pointer" />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">لون الخلفية</label>
                <input type="color" value={bgHex} onChange={(e) => setBgHex(e.target.value)} className="w-12 h-8 rounded cursor-pointer" />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void runContrastCheck()}
                className="px-3.5 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer"
              >
                فحص التباين
              </button>
              {customContrast && (
                <div className="text-xs font-black tabular-nums text-slate-900 dark:text-white">
                  النتيجة: {customContrast.ratio}:1 ({customContrast.wcagAAA ? "AAA ممتاز" : customContrast.wcagAA ? "AA مقبول" : "غير مطابق"})
                </div>
              )}
            </div>
          </div>

          {/* Responsive Matrix + Inspection Form */}
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-black text-slate-900 dark:text-white">فحص توافق الشاشات وتسجيل الملاحظات</h4>
            <div className="grid grid-cols-3 gap-2">
              {(analysis?.responsiveChecklist || []).map((r: any, idx: number) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-[#184468] bg-slate-50 dark:bg-[#06182c] text-center space-y-1"
                >
                  {idx === 0 ? (
                    <Smartphone className="w-4 h-4 mx-auto text-[#0b5345] dark:text-cyan-300" />
                  ) : idx === 1 ? (
                    <Tablet className="w-4 h-4 mx-auto text-[#0b5345] dark:text-cyan-300" />
                  ) : (
                    <Monitor className="w-4 h-4 mx-auto text-[#0b5345] dark:text-cyan-300" />
                  )}
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200">{r.screen}</div>
                  <div className="text-xs font-black text-emerald-700 dark:text-emerald-300 tabular-nums">{r.score}%</div>
                </div>
              ))}
            </div>

            {effectiveCan("propose") && (
              <div className="pt-2 border-t border-slate-200 dark:border-[#163d60] space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={visScreen}
                    onChange={(e) => setVisScreen(e.target.value)}
                    placeholder="اسم الشاشة"
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={visViewport}
                    onChange={(e) => setVisViewport(e.target.value as any)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="mobile">الجوال</option>
                    <option value="tablet">اللوحي</option>
                    <option value="desktop">الكمبيوتر</option>
                  </select>
                  <select
                    value={visSeverity}
                    onChange={(e) => setVisSeverity(e.target.value as any)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                  >
                    <option value="improvement">تحسين بصري</option>
                    <option value="warning">ملاحظة تباين/تخطيط</option>
                    <option value="info">توثيق عام</option>
                  </select>
                </div>
                <textarea
                  rows={2}
                  value={visNote}
                  onChange={(e) => setVisNote(e.target.value)}
                  placeholder="اكتب ملاحظة الفحص المرئي أو التعديل المطلوب..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={visCreateProposal}
                      onChange={(e) => setVisCreateProposal(e.target.checked)}
                    />
                    إنشاء مقترح معزول تلقائياً للاختبار وموافقة المالك
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveInspection()}
                    className="px-4 py-1.5 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
                  >
                    حفظ الفحص المرئي
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {inspections.length > 0 && (
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-2">
            <h4 className="text-xs font-black text-slate-900 dark:text-white">
              سجل الفحوصات المرئية ({inspections.length})
            </h4>
            <div className="divide-y divide-slate-200 dark:divide-[#163d60]">
              {inspections.map((item) => (
                <div key={item.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-black text-slate-900 dark:text-white">
                      {item.screenName} ({item.viewport}){" "}
                      {item.linkedProposalCode && (
                        <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#0d2a49] text-cyan-700 dark:text-cyan-300">
                          {item.linkedProposalCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{item.note}</p>
                  </div>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {item.createdByName} · {formatDateTimeAr(item.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MODULE 15: SAFE EXPERIMENT LAB
  // =========================================================================
  if (moduleId === "safe_experiment_lab") {
    const experiments: DevCenterExperiment[] = data?.experiments || [];

    const createExperiment = async () => {
      try {
        setBusy(true);
        const parameters =
          expType === "policy_simulation"
            ? { graceMinutes: expGraceMinutes }
            : expType === "feature_rollout"
            ? { rolloutPercent: expRolloutPct }
            : expType === "sla_stress_check"
            ? { concurrentUsers: expConcurrentUsers }
            : { variantName: expVariantName };

        const res = await fetch(`/api/dev-center/experiments${orgQuery}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: expTitle,
            experimentType: expType,
            description: expDesc,
            parameters,
          }),
        });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل إنشاء التجربة."));
        showToast("success", `تم إنشاء التجربة الآمنة (${out.experiment?.code}) — قم بتشغيل المحاكاة لقياس الأثر.`);
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "تعذر إنشاء التجربة.");
      } finally {
        setBusy(false);
      }
    };

    const simulateExperiment = async (id: string) => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/experiments/${id}/simulate${orgQuery}`, { method: "POST" });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشلت المحاكاة."));
        showToast("success", "اكتملت المحاكاة في الذاكرة دون تعديل أي سجل إنتاجي.");
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "تعذر تشغيل المحاكاة.");
      } finally {
        setBusy(false);
      }
    };

    const promoteExperiment = async (id: string) => {
      try {
        setBusy(true);
        const res = await fetch(`/api/dev-center/experiments/${id}/promote${orgQuery}`, { method: "POST" });
        const out = await safeReadJson<any>(res);
        if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل ترقية التجربة."));
        showToast("success", `تم رفع التجربة إلى بوابة موافقة المالك (${out.proposal?.code}).`);
        await loadModule();
      } catch (err: any) {
        showToast("error", err?.message || "تعذر ترقية التجربة.");
      } finally {
        setBusy(false);
      }
    };

    return (
      <div className="space-y-4">
        {effectiveCan("propose") && (
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
              <TestTubes className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
              إعداد تجربة محاكاة معزولة (صفر تعديل على الإنتاج)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">عنوان التجربة</label>
                <input
                  type="text"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">نوع التجربة</label>
                <select
                  value={expType}
                  onChange={(e) => setExpType(e.target.value as any)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                >
                  <option value="policy_simulation">محاكاة سياسة الحضور ومهلة السماح</option>
                  <option value="feature_rollout">محاكاة إطلاق تدريجي لشريحة مستخدمين</option>
                  <option value="sla_stress_check">محاكاة ضغط الجلسات المتزامنة</option>
                  <option value="ui_variant">تجربة نموذج واجهة بديل</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">الوصف</label>
                <input
                  type="text"
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                {expType === "policy_simulation" && (
                  <>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      مهلة السماح التجريبية (بالدقائق): <span className="tabular-nums">{expGraceMinutes}</span>
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={60}
                      value={expGraceMinutes}
                      onChange={(e) => setExpGraceMinutes(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                  </>
                )}
                {expType === "feature_rollout" && (
                  <>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      نسبة الشريحة التجريبية (%): <span className="tabular-nums">{expRolloutPct}%</span>
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={100}
                      value={expRolloutPct}
                      onChange={(e) => setExpRolloutPct(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                  </>
                )}
                {expType === "sla_stress_check" && (
                  <>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      عدد المستخدمين المتزامنين (محاكاة)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={500}
                      value={expConcurrentUsers}
                      onChange={(e) => setExpConcurrentUsers(Number(e.target.value))}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                  </>
                )}
                {expType === "ui_variant" && (
                  <>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      اسم النموذج البصري التجريبي
                    </label>
                    <input
                      type="text"
                      value={expVariantName}
                      onChange={(e) => setExpVariantName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void createExperiment()}
              className="px-5 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
            >
              إنشاء تجربة معزولة
            </button>
          </div>
        )}

        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
          <h4 className="text-xs font-black text-slate-900 dark:text-white">
            سجل التجارب والمحاكاة ({experiments.length})
          </h4>
          {experiments.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">لا توجد تجارب مسجلة بعد.</p>
          ) : (
            <div className="space-y-3">
              {experiments.map((exp) => (
                <div
                  key={exp.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50/70 dark:bg-[#06182c] space-y-3"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-slate-200 dark:bg-[#0f3154] text-slate-800 dark:text-cyan-300 tabular-nums">
                          {exp.code}
                        </span>
                        <span className="text-xs font-black text-slate-900 dark:text-white">{exp.title}</span>
                        {typeof exp.riskScore === "number" && (
                          <span
                            className={`text-[10px] font-black px-2 py-0.5 rounded-md tabular-nums ${
                              exp.riskScore <= 30
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            مؤشر المخاطرة: {exp.riskScore}/100
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">{exp.description}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {effectiveCan("test") && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void simulateExperiment(exp.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-white dark:bg-[#081d33] text-xs font-bold text-slate-800 dark:text-white cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          تشغيل المحاكاة
                        </button>
                      )}
                      {effectiveCan("request_approval") && exp.status !== "promoted_to_approval" && (
                        <button
                          type="button"
                          disabled={busy || !exp.lastRunAt}
                          onClick={() => void promoteExperiment(exp.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0b5345] text-white text-xs font-bold cursor-pointer disabled:opacity-40"
                        >
                          <Send className="w-3.5 h-3.5" />
                          ترقية لموافقة المالك
                        </button>
                      )}
                    </div>
                  </div>

                  {exp.simulatedMetrics && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-[#163d60]">
                      <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-lg p-3 space-y-1">
                        <div className="text-[11px] font-black text-slate-500">خط الأساس الحي (قبل التجربة)</div>
                        {Object.entries(exp.baselineMetrics || {}).map(([k, v]) => (
                          <div key={k} className="flex justify-between text-xs">
                            <span className="text-slate-600 dark:text-slate-300">{k}</span>
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                      <div className="bg-white dark:bg-[#081d33] border border-emerald-200 dark:border-emerald-800 rounded-lg p-3 space-y-1">
                        <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">نتائج المحاكاة المعزولة</div>
                        {Object.entries(exp.simulatedMetrics).map(([k, v]) => (
                          <div key={k} className="flex justify-between text-xs">
                            <span className="text-slate-600 dark:text-slate-300">{k}</span>
                            <span className="font-bold text-slate-900 dark:text-white tabular-nums">{String(v)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {exp.recommendation && (
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-lg px-3 py-2">
                      {exp.recommendation}
                      {exp.linkedProposalCode && (
                        <span className="mr-2 font-black text-[#0b5345] dark:text-cyan-300">
                          (مرفوع بالمقترح {exp.linkedProposalCode})
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // =========================================================================
  // MODULE 16: PREDICTIVE MAINTENANCE
  // =========================================================================
  const liveScan: DevCenterPredictiveScan | null = data?.liveScan || null;
  const history: DevCenterPredictiveScan[] = data?.history || [];

  const runPredictiveScan = async () => {
    try {
      setBusy(true);
      const res = await fetch(`/api/dev-center/predictive-maintenance/scan${orgQuery}`, { method: "POST" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر تشغيل الفحص التنبؤي."));
      showToast("success", `تم توثيق فحص الصيانة التنبؤية — مؤشر الاستقرار ${out.scan?.healthScore}/100.`);
      await loadModule();
    } catch (err: any) {
      showToast("error", err?.message || "فشل الفحص التنبؤي.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {liveScan && (
        <>
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-14 h-14 rounded-xl flex flex-col items-center justify-center font-black tabular-nums ${
                    liveScan.riskLevel === "low"
                      ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
                      : liveScan.riskLevel === "medium"
                      ? "bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800"
                      : "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800"
                  }`}
                >
                  <span className="text-xl leading-none">{liveScan.healthScore}</span>
                  <span className="text-[10px]">/100</span>
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                    <HeartPulse className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
                    مؤشر الصحة والاستقرار التنبؤي
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{liveScan.summary}</p>
                </div>
              </div>
              {effectiveCan("test") && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void runPredictiveScan()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
                >
                  <Activity className="w-3.5 h-3.5" />
                  توثيق فحص تنبؤي جديد
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                <div className="text-[10px] text-slate-500">استهلاك الذاكرة RSS</div>
                <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{liveScan.metrics.memoryRssMb} MB</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                <div className="text-[10px] text-slate-500">متوسط زمن الاستجابة</div>
                <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{liveScan.metrics.avgLatencyMs} ms</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                <div className="text-[10px] text-slate-500">حجم قاعدة البيانات</div>
                <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{liveScan.metrics.dbSizeKb} KB</div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                <div className="text-[10px] text-slate-500">آخر نسخة احتياطية</div>
                <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                  {liveScan.metrics.hoursSinceLastBackup === null
                    ? "لا توجد نسخة"
                    : `منذ ${liveScan.metrics.hoursSinceLastBackup} س`}
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-3">
            <h4 className="text-xs font-black text-slate-900 dark:text-white">
              التنبيهات والتوصيات الاستباقية ({liveScan.alerts.length})
            </h4>
            <div className="space-y-2.5">
              {liveScan.alerts.map((al) => (
                <div
                  key={al.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-[#184468] bg-slate-50/70 dark:bg-[#06182c] flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {al.severity === "high" ? (
                        <AlertTriangle className="w-4 h-4 text-rose-600" />
                      ) : (
                        <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      )}
                      <span className="text-xs font-black text-slate-900 dark:text-white">{al.title}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-200 dark:bg-[#0f3154] text-slate-700 dark:text-cyan-300 tabular-nums">
                        {al.metricValue} · {al.forecastWindow}
                      </span>
                      {al.requiresOwnerApproval && (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300">
                          يتطلب موافقة المالك
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">{al.recommendedAction}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {history.length > 0 && (
        <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 space-y-2">
          <h4 className="text-xs font-black text-slate-900 dark:text-white">
            سجل الفحوصات التنبؤية الموثقة ({history.length})
          </h4>
          <div className="divide-y divide-slate-200 dark:divide-[#163d60]">
            {history.map((s) => (
              <div key={s.id} className="py-2 flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  مؤشر الصحة: <strong className="tabular-nums">{s.healthScore}/100</strong> · {s.alerts.length} تنبيهات
                </span>
                <span className="text-[11px] text-slate-500 tabular-nums">
                  {s.triggeredByName} · {formatDateTimeAr(s.at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
