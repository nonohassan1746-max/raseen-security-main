import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Eye,
  EyeOff,
  GitBranch,
  History,
  Power,
  RefreshCw,
  Rocket,
  Save,
  ShieldCheck,
  Sliders,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import type {
  DevCenterAction,
  DevCenterAudience,
  DevCenterModuleCategory,
  DevCenterModuleConfig,
  DevCenterModuleId,
  DevCenterOrgConfig,
  DevCenterUserOverride,
} from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { getDevCenterModuleIcon } from "./devcenter/devCenterIcons";
import { DevCenterWorkspace } from "./devcenter/DevCenterWorkspace";

interface OwnerDevCenterPanelProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

const AUDIENCE_LABELS: Record<DevCenterAudience, string> = {
  owner_only: "مركز المالك فقط",
  managers: "المدراء حسب الصلاحيات",
  employees: "الموظفون فقط",
  both: "المدراء والموظفون",
};

const NON_OWNER_ACTIONS: DevCenterAction[] = ["view", "propose", "test", "request_approval"];
const ACTION_LABELS: Record<DevCenterAction, string> = {
  view: "عرض ومتابعة",
  propose: "رفع مقترحات معزولة",
  test: "تشغيل فحوصات واختبارات",
  request_approval: "طلب موافقة المالك",
  approve_publish: "اعتماد ونشر نهائي",
  rollback: "تراجع عن التحديث",
  manage_backups: "إدارة النسخ الاحتياطي",
};

export const OwnerDevCenterPanel: React.FC<OwnerDevCenterPanelProps> = ({
  onNotify,
  onChanged,
}) => {
  const [organizations, setOrganizations] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [config, setConfig] = useState<DevCenterOrgConfig | null>(null);
  const [orgUsers, setOrgUsers] = useState<{ id: string; name: string; employeeId: string; role: string }[]>([]);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState<number>(0);
  const [costStudy, setCostStudy] = useState<any>(null);

  const [sectionView, setSectionView] = useState<"modules" | "approvals" | "cost_study">("modules");
  const [categoryFilter, setCategoryFilter] = useState<"all" | DevCenterModuleCategory>("all");
  const [expandedId, setExpandedId] = useState<DevCenterModuleId | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<DevCenterModuleId, DevCenterModuleConfig>>>({});
  const [newOverrideUser, setNewOverrideUser] = useState<string>("");
  const [newOverrideAllow, setNewOverrideAllow] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingId, setSavingId] = useState<DevCenterModuleId | null>(null);
  const [activeToolId, setActiveToolId] = useState<DevCenterModuleId | null>(null);
  const [previewRole, setPreviewRole] = useState<"owner" | "manager" | "employee">("owner");

  const loadConfig = useCallback(
    async (orgId?: string) => {
      try {
        setLoading(true);
        const query = orgId ? `?orgId=${encodeURIComponent(orgId)}` : "";
        const res = await fetch(`/api/owner/dev-center/config${query}`, { cache: "no-store" });
        const data = await safeReadJson<any>(res);
        if (!res.ok || !data?.config) {
          throw new Error(extractApiErrorMessage(res, data, "تعذر تحميل مركز هندسة وبرمجة رَصِين."));
        }
        setOrganizations(Array.isArray(data.organizations) ? data.organizations : []);
        setSelectedOrgId(data.organizationId || data.config.organizationId || "");
        setConfig(data.config);
        setDrafts(data.config.modules || {});
        setOrgUsers(Array.isArray(data.users) ? data.users : []);
        setPendingApprovalsCount(Number(data.pendingApprovalsCount) || 0);
        setCostStudy(data.costStudy || null);
        if (Array.isArray(data.users) && data.users[0] && !newOverrideUser) {
          setNewOverrideUser(data.users[0].id);
        }
      } catch (err: any) {
        onNotify("error", err?.message || "فشل تحميل إعدادات مركز الهندسة والبرمجة.");
      } finally {
        setLoading(false);
      }
    },
    [onNotify, newOverrideUser]
  );

  useEffect(() => {
    void loadConfig();
  }, []);

  const orderedModules = useMemo(() => {
    if (!config?.modules) return [];
    const list = (Object.values(config.modules) as DevCenterModuleConfig[]).sort(
      (a, b) => a.order - b.order
    );
    if (categoryFilter === "all") return list;
    return list.filter((m) => m.category === categoryFilter);
  }, [config, categoryFilter]);

  const stats = useMemo(() => {
    const all = config?.modules ? (Object.values(config.modules) as DevCenterModuleConfig[]) : [];
    return {
      total: all.length,
      enabled: all.filter((m) => m.enabled).length,
      published: all.filter((m) => m.enabled && m.published).length,
      employeeVisible: all.filter(
        (m) =>
          m.enabled &&
          m.published &&
          !m.hiddenFromEmployees &&
          (m.audience === "employees" || m.audience === "both")
      ).length,
    };
  }, [config]);

  const updateModuleConfig = async (
    moduleId: DevCenterModuleId,
    patch: Partial<DevCenterModuleConfig>
  ) => {
    try {
      setSavingId(moduleId);
      const res = await fetch(`/api/owner/dev-center/config/${moduleId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId || config?.organizationId,
          ...patch,
        }),
      });
      const data = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, data, "تعذر حفظ تعديلات الوحدة."));
      if (data?.config) {
        setConfig(data.config);
        setDrafts(data.config.modules || {});
      }
      onNotify("success", data?.message || "تم حفظ وتطبيق الإعدادات على الرابط الأساسي.");
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "فشل حفظ التعديلات.");
    } finally {
      setSavingId(null);
    }
  };

  const patchDraft = (moduleId: DevCenterModuleId, patch: Partial<DevCenterModuleConfig>) => {
    setDrafts((prev) => {
      const base = prev[moduleId] || config?.modules?.[moduleId];
      if (!base) return prev;
      return { ...prev, [moduleId]: { ...base, ...patch } };
    });
  };

  const toggleDraftAction = (
    moduleId: DevCenterModuleId,
    field: "managerActions" | "employeeActions",
    action: DevCenterAction
  ) => {
    if (action === "view") return;
    const cur = drafts[moduleId] || config?.modules?.[moduleId];
    if (!cur) return;
    const list = cur[field] || ["view"];
    const next = list.includes(action) ? list.filter((a) => a !== action) : [...list, action];
    patchDraft(moduleId, { [field]: next });
  };

  const addUserOverride = (moduleId: DevCenterModuleId) => {
    const cur = drafts[moduleId] || config?.modules?.[moduleId];
    const target = orgUsers.find((u) => u.id === newOverrideUser);
    if (!cur || !target) return;
    const next: DevCenterUserOverride[] = [
      ...(cur.userOverrides || []).filter((o) => o.userId !== target.id),
      {
        userId: target.id,
        userName: `${target.name} (${target.employeeId})`,
        allow: newOverrideAllow,
      },
    ];
    patchDraft(moduleId, { userOverrides: next });
  };

  const removeUserOverride = (moduleId: DevCenterModuleId, userId: string) => {
    const cur = drafts[moduleId] || config?.modules?.[moduleId];
    if (!cur) return;
    patchDraft(moduleId, {
      userOverrides: (cur.userOverrides || []).filter((o) => o.userId !== userId),
    });
  };

  return (
    <div dir="rtl" className="space-y-5">
      {/* Executive Header */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Code2 className="w-5 h-5 text-[#0b5345] dark:text-cyan-300" />
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              مركز هندسة وبرمجة رَصِين — RASEEN AI DEVELOPMENT CENTER ({stats.total || 16} وحدة)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            تحكم هندسي مركزي بالكامل مع عزل بيئة الاختبار، معاينة قبل النشر، موافقة المالك الإلزامية، تراجع فوري، وحماية قواعد البيانات والمفاتيح على نفس الرابط الأساسي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {organizations.length > 0 && (
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#1b476e] rounded-xl px-3 py-2">
              <Building2 className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
              <select
                value={selectedOrgId}
                onChange={(e) => void loadConfig(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
              >
                {organizations.map((o) => (
                  <option key={o.id} value={o.id} className="text-slate-900">
                    {o.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadConfig(selectedOrgId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "الوحدات البرمجية المعتمدة", value: stats.total },
          { label: "منشورة للمدراء / الموظفين", value: stats.published },
          { label: "طلبات نشر بانتظار موافقة المالك", value: pendingApprovalsCount },
          { label: "أدوات متاحة للموظفين حالياً", value: stats.employeeVisible },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl p-4"
          >
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Primary Section Switcher */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: "modules" as const, label: "إدارة الوحدات الـ 11 والتشغيل المباشر" },
          { id: "approvals" as const, label: `بوابة موافقات المالك والتراجع (${pendingApprovalsCount})` },
          { id: "cost_study" as const, label: "دراسة المتطلبات والتكلفة والخدمات الخارجية" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionView(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-black cursor-pointer ${
              sectionView === tab.id
                ? "bg-[#0a2540] text-white dark:bg-cyan-600"
                : "bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {sectionView === "approvals" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4">
          <DevCenterWorkspace
            moduleId="release_governance"
            previewMode
            previewOrgId={selectedOrgId}
            previewRole="owner"
          />
        </div>
      )}

      {sectionView === "cost_study" && costStudy && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 space-y-5">
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              الدراسة التقنية والمالية — ما يعمل مجاناً داخل رَصِين مقابل الخدمات الخارجية الاختيارية
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              {costStudy.summary}
            </p>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-black text-emerald-700 dark:text-emerald-300">
              قدرات مدمجة بالكامل وتعمل الآن بتكلفة 0 ريال:
            </h4>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-200">
              {(costStudy.zeroCostBuiltInCapabilities || []).map((c: string, idx: number) => (
                <li
                  key={idx}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]"
                >
                  {c}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-black text-amber-700 dark:text-amber-300">
              وظائف توسعية اختيارية مستقبلاً تتطلب خدمات أو خوادم خارجية:
            </h4>
            <div className="divide-y divide-slate-200 dark:divide-[#15395b] border border-slate-200 dark:border-[#184468] rounded-xl">
              {(costStudy.optionalExternalServices || []).map((svc: any, idx: number) => (
                <div key={idx} className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-bold text-slate-900 dark:text-white">{svc.capability}</div>
                    <div className="text-slate-500 text-[11px]">{svc.providerExample}</div>
                  </div>
                  <div className="text-slate-600 dark:text-slate-300 shrink-0">
                    {svc.costModel} · <span className="font-bold text-cyan-700 dark:text-cyan-300">غير مطلوب للتشغيل الحالي</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {sectionView === "modules" && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "all", label: "الكل (11)" },
                { id: "engineering_ai", label: "الهندسة والذكاء (3)" },
                { id: "staging_release", label: "الاختبار والنشر والتراجع (2)" },
                { id: "protection_ops", label: "الحماية والأداء والنسخ (4)" },
                { id: "governance_registry", label: "الحوكمة والسجل (2)" },
              ] as const
            ).map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  categoryFilter === cat.id
                    ? "bg-[#0b5345] text-white"
                    : "bg-slate-100 dark:bg-[#0c2945] text-slate-700 dark:text-slate-200"
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="space-y-3">
            {orderedModules.map((mod) => {
              const Icon = getDevCenterModuleIcon(mod.id);
              const draft = drafts[mod.id] || mod;
              const isExpanded = expandedId === mod.id;
              const isSaving = savingId === mod.id;

              return (
                <div
                  key={mod.id}
                  className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden"
                >
                  <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="space-y-1 min-w-0">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                          {mod.order}. {mod.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {mod.description}
                        </p>
                        <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          <span className={mod.enabled ? "text-emerald-600" : "text-slate-400"}>
                            {mod.enabled ? "مفعّلة" : "معطّلة"}
                          </span>
                          {" · "}
                          <span className={mod.published ? "text-cyan-700 dark:text-cyan-300" : "text-amber-600"}>
                            {mod.published ? "منشورة" : "حصرية للمالك (غير منشورة)"}
                          </span>
                          {" · "}
                          <span>{AUDIENCE_LABELS[mod.audience]}</span>
                          {" · "}
                          <span className="text-slate-500 font-normal">{mod.externalServiceNote}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewRole("owner");
                          setActiveToolId(mod.id);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-bold cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        فتح ومعاينة
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() => void updateModuleConfig(mod.id, { enabled: !mod.enabled })}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Power className="w-3.5 h-3.5" />
                        {mod.enabled ? "تعطيل" : "تفعيل"}
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void updateModuleConfig(mod.id, {
                            published: !mod.published,
                            enabled: !mod.published ? true : mod.enabled,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold cursor-pointer ${
                          mod.published ? "bg-rose-600 text-white" : "bg-[#0b5345] text-white"
                        }`}
                      >
                        <Rocket className="w-3.5 h-3.5" />
                        {mod.published ? "سحب النشر" : "اعتماد ونشر"}
                      </button>

                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void updateModuleConfig(mod.id, {
                            hiddenFromEmployees: !mod.hiddenFromEmployees,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {mod.hiddenFromEmployees ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                        {mod.hiddenFromEmployees ? "إتاحة للموظفين" : "إخفاء عن الموظفين"}
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : mod.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        الصلاحيات
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[#cadce9] dark:border-[#184468] bg-slate-50/70 dark:bg-[#06182c] p-5 space-y-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <div className="text-xs font-black text-slate-800 dark:text-slate-100">نطاق الظهور</div>
                          {(["owner_only", "managers", "employees", "both"] as DevCenterAudience[]).map((aud) => (
                            <label key={aud} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="radio"
                                name={`dc-aud-${mod.id}`}
                                checked={draft.audience === aud}
                                onChange={() => patchDraft(mod.id, { audience: aud })}
                              />
                              {AUDIENCE_LABELS[aud]}
                            </label>
                          ))}
                        </div>

                        <div className="space-y-2">
                          <div className="text-xs font-black text-slate-800 dark:text-slate-100">صلاحيات المدراء</div>
                          {NON_OWNER_ACTIONS.map((act) => (
                            <label key={act} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={(draft.managerActions || []).includes(act)}
                                disabled={act === "view"}
                                onChange={() => toggleDraftAction(mod.id, "managerActions", act)}
                              />
                              {ACTION_LABELS[act]}
                            </label>
                          ))}
                        </div>

                        <div className="space-y-2">
                          <div className="text-xs font-black text-slate-800 dark:text-slate-100">صلاحيات الموظفين</div>
                          {NON_OWNER_ACTIONS.map((act) => (
                            <label key={act} className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={(draft.employeeActions || []).includes(act)}
                                disabled={act === "view"}
                                onChange={() => toggleDraftAction(mod.id, "employeeActions", act)}
                              />
                              {ACTION_LABELS[act]}
                            </label>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                          تحديد المستخدمين المسموح لهم أو الممنوعين بشكل فردي
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <select
                            value={newOverrideUser}
                            onChange={(e) => setNewOverrideUser(e.target.value)}
                            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#081d33] text-slate-900 dark:text-white"
                          >
                            {orgUsers.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.name} ({u.employeeId}) — {u.role === "manager" ? "مدير" : "موظف"}
                              </option>
                            ))}
                          </select>
                          <select
                            value={newOverrideAllow ? "allow" : "deny"}
                            onChange={(e) => setNewOverrideAllow(e.target.value === "allow")}
                            className="px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-[#1e4d75] bg-white dark:bg-[#081d33] text-slate-900 dark:text-white"
                          >
                            <option value="allow">سماح مباشر</option>
                            <option value="deny">منع فردي</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => addUserOverride(mod.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0a2540] text-white text-xs font-bold cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            إضافة
                          </button>
                        </div>
                        {(draft.userOverrides || []).length > 0 && (
                          <div className="divide-y divide-slate-200 dark:divide-[#15395b] bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-lg">
                            {(draft.userOverrides || []).map((ov) => (
                              <div key={ov.userId} className="px-3 py-2 flex items-center justify-between text-xs">
                                <span>
                                  <strong>{ov.userName || ov.userId}</strong> ·{" "}
                                  <span className={ov.allow ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                                    {ov.allow ? "مسموح" : "ممنوع"}
                                  </span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeUserOverride(mod.id, ov.userId)}
                                  className="text-rose-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex justify-end pt-2 border-t border-slate-200 dark:border-[#184468]">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() =>
                            void updateModuleConfig(mod.id, {
                              audience: draft.audience,
                              managerActions: draft.managerActions,
                              employeeActions: draft.employeeActions,
                              userOverrides: draft.userOverrides,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0b5345] text-white text-xs font-bold cursor-pointer"
                        >
                          <Save className="w-4 h-4" />
                          حفظ الصلاحيات وتطبيقها مركزياً
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Interactive Owner Tool & Pre-Publish Preview Modal */}
      {activeToolId && config?.modules?.[activeToolId] && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setActiveToolId(null)}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] bg-[#f4f8fb] dark:bg-[#051526] border border-[#1a4971] rounded-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 bg-[#0a2540] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-cyan-300" />
                <div>
                  <div className="text-sm font-black">
                    {config.modules[activeToolId].order}. {config.modules[activeToolId].title}
                  </div>
                  <div className="text-[11px] text-cyan-200">
                    التشغيل والمعاينة المباشرة من مركز المالك · الحالة:{" "}
                    {config.modules[activeToolId].published ? "منشورة" : "حصرية للمالك قبل النشر"}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg overflow-hidden border border-white/20 text-xs font-bold">
                  {(
                    [
                      { id: "owner", label: "المالك" },
                      { id: "manager", label: "منظور المدير" },
                      { id: "employee", label: "منظور الموظف" },
                    ] as const
                  ).map((roleTab) => (
                    <button
                      key={roleTab.id}
                      type="button"
                      onClick={() => setPreviewRole(roleTab.id)}
                      className={`px-3 py-1.5 cursor-pointer ${
                        previewRole === roleTab.id ? "bg-cyan-500 text-slate-950" : "bg-transparent text-white"
                      }`}
                    >
                      {roleTab.label}
                    </button>
                  ))}
                </div>

                {!config.modules[activeToolId].published && (
                  <button
                    type="button"
                    onClick={() => void updateModuleConfig(activeToolId, { enabled: true, published: true })}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    اعتماد ونشر الآن
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setActiveToolId(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <DevCenterWorkspace
                moduleId={activeToolId}
                previewMode
                previewOrgId={selectedOrgId}
                previewRole={previewRole}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
