import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  History,
  Layers,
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
  RaseenAddonAction,
  RaseenAddonAudience,
  RaseenAddonGroup,
  RaseenAddonId,
  RaseenAddonItemConfig,
  RaseenAddonUserOverride,
  RaseenOrgAddonsConfig,
} from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { getRaseenAddonIcon } from "./addons/addonIcons";
import { RaseenAddonsWorkspace } from "./addons/RaseenAddonsWorkspace";

interface OrgOption {
  id: string;
  name: string;
  slug: string;
}

interface OrgUserOption {
  id: string;
  name: string;
  employeeId: string;
  role: string;
  department: string;
}

interface OwnerAddonsCenterPanelProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

const ACTION_LABELS: Record<RaseenAddonAction, string> = {
  view: "عرض",
  create: "إنشاء / تسجيل",
  edit: "تعديل",
  approve: "اعتماد / تشغيل",
  sign: "توقيع إلكتروني",
  export: "تصدير / طباعة",
};

const ALL_MANAGER_ACTIONS: RaseenAddonAction[] = ["view", "create", "edit", "approve", "sign", "export"];
const ALL_EMPLOYEE_ACTIONS: RaseenAddonAction[] = ["view", "create", "sign", "export"];

const AUDIENCE_LABELS: Record<RaseenAddonAudience, string> = {
  managers: "المدراء فقط",
  employees: "الموظفون فقط",
  both: "المدراء والموظفون",
};

function formatDateAr(iso?: string | null): string {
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

export const OwnerAddonsCenterPanel: React.FC<OwnerAddonsCenterPanelProps> = ({
  onNotify,
  onChanged,
}) => {
  const [organizations, setOrganizations] = useState<OrgOption[]>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("");
  const [config, setConfig] = useState<RaseenOrgAddonsConfig | null>(null);
  const [orgUsers, setOrgUsers] = useState<OrgUserOption[]>([]);
  const [departments, setDepartments] = useState<string[]>([]);
  const [groupFilter, setGroupFilter] = useState<"all" | RaseenAddonGroup>("all");
  const [expandedId, setExpandedId] = useState<RaseenAddonId | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<RaseenAddonId, RaseenAddonItemConfig>>>({});
  const [newOverrideUser, setNewOverrideUser] = useState<string>("");
  const [newOverrideAllow, setNewOverrideAllow] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingId, setSavingId] = useState<RaseenAddonId | null>(null);
  const [previewAddonId, setPreviewAddonId] = useState<RaseenAddonId | null>(null);
  const [previewRole, setPreviewRole] = useState<"manager" | "employee">("manager");

  const loadConfig = useCallback(
    async (orgId?: string) => {
      try {
        setLoading(true);
        const query = orgId ? `?orgId=${encodeURIComponent(orgId)}` : "";
        const res = await fetch(`/api/owner/addons/config${query}`, { cache: "no-store" });
        const data = await safeReadJson<any>(res);
        if (!res.ok || !data?.config) {
          throw new Error(extractApiErrorMessage(res, data, "تعذر تحميل مركز الإضافات والوحدات."));
        }
        setOrganizations(Array.isArray(data.organizations) ? data.organizations : []);
        setSelectedOrgId(data.organizationId || data.config.organizationId || "");
        setConfig(data.config);
        setDrafts(data.config.items || {});
        setOrgUsers(Array.isArray(data.users) ? data.users : []);
        setDepartments(Array.isArray(data.departments) ? data.departments : []);
        if (Array.isArray(data.users) && data.users[0] && !newOverrideUser) {
          setNewOverrideUser(data.users[0].id);
        }
      } catch (err: any) {
        onNotify("error", err?.message || "فشل تحميل إعدادات الإضافات والوحدات.");
      } finally {
        setLoading(false);
      }
    },
    [onNotify, newOverrideUser]
  );

  useEffect(() => {
    void loadConfig();
  }, []);

  const orderedItems = useMemo(() => {
    if (!config?.items) return [];
    const list = Object.values(config.items) as RaseenAddonItemConfig[];
    if (groupFilter === "all") return list;
    return list.filter((item) => item.group === groupFilter);
  }, [config, groupFilter]);

  const stats = useMemo(() => {
    const all = config?.items ? (Object.values(config.items) as RaseenAddonItemConfig[]) : [];
    return {
      total: all.length,
      enabled: all.filter((i) => i.enabled).length,
      published: all.filter((i) => i.enabled && i.published).length,
      visibleToEmployees: all.filter(
        (i) =>
          i.enabled &&
          i.published &&
          !i.hiddenFromEmployees &&
          (i.audience === "employees" || i.audience === "both")
      ).length,
    };
  }, [config]);

  const updateAddonConfig = async (
    addonId: RaseenAddonId,
    patch: Partial<RaseenAddonItemConfig>
  ) => {
    try {
      setSavingId(addonId);
      const res = await fetch(`/api/owner/addons/config/${addonId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId || config?.organizationId,
          ...patch,
        }),
      });
      const data = await safeReadJson<any>(res);
      if (!res.ok) {
        throw new Error(extractApiErrorMessage(res, data, "تعذر حفظ تعديلات الإضافة."));
      }
      if (data?.config) {
        setConfig(data.config);
        setDrafts(data.config.items || {});
      }
      onNotify("success", data?.message || "تم حفظ التعديلات وانعكاسها على الرابط الأساسي.");
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "فشل حفظ التعديلات.");
    } finally {
      setSavingId(null);
    }
  };

  const patchDraft = (addonId: RaseenAddonId, patch: Partial<RaseenAddonItemConfig>) => {
    setDrafts((prev) => {
      const base = prev[addonId] || config?.items?.[addonId];
      if (!base) return prev;
      return { ...prev, [addonId]: { ...base, ...patch } };
    });
  };

  const toggleDraftAction = (
    addonId: RaseenAddonId,
    field: "managerActions" | "employeeActions",
    action: RaseenAddonAction
  ) => {
    const current = drafts[addonId] || config?.items?.[addonId];
    if (!current) return;
    if (action === "view") return; // view is always baseline
    const list = current[field] || ["view"];
    const next = list.includes(action) ? list.filter((a) => a !== action) : [...list, action];
    patchDraft(addonId, { [field]: next });
  };

  const toggleDraftDepartment = (addonId: RaseenAddonId, dept: string) => {
    const current = drafts[addonId] || config?.items?.[addonId];
    if (!current) return;
    const list = current.allowedDepartments || [];
    const next = list.includes(dept) ? list.filter((d) => d !== dept) : [...list, dept];
    patchDraft(addonId, { allowedDepartments: next });
  };

  const addUserOverrideToDraft = (addonId: RaseenAddonId) => {
    const current = drafts[addonId] || config?.items?.[addonId];
    const target = orgUsers.find((u) => u.id === newOverrideUser);
    if (!current || !target) return;
    const existing = (current.userOverrides || []).filter((o) => o.userId !== target.id);
    const next: RaseenAddonUserOverride[] = [
      ...existing,
      {
        userId: target.id,
        userName: `${target.name} (${target.employeeId})`,
        allow: newOverrideAllow,
      },
    ];
    patchDraft(addonId, { userOverrides: next });
  };

  const removeUserOverrideFromDraft = (addonId: RaseenAddonId, userId: string) => {
    const current = drafts[addonId] || config?.items?.[addonId];
    if (!current) return;
    patchDraft(addonId, {
      userOverrides: (current.userOverrides || []).filter((o) => o.userId !== userId),
    });
  };

  return (
    <div dir="rtl" className="space-y-5">
      {/* Header & Organization Selector */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0b5345] dark:text-cyan-300" />
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              إدارة الإضافات الذكية والوحدات التشغيلية المعتمدة (9 وحدات)
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            تحكم مركزي كامل بالتفعيل والنشر والمعاينة والصلاحيات على الرابط الأساسي لرَصِين. لا تظهر أي وحدة للموظفين قبل الاعتماد والنشر الرسمي.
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
                {organizations.map((org) => (
                  <option key={org.id} value={org.id} className="text-slate-900">
                    {org.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            onClick={() => void loadConfig(selectedOrgId)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0c2945] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            تحديث
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "إجمالي الوحدات المعتمدة", value: stats.total },
          { label: "وحدات مفعّلة", value: stats.enabled },
          { label: "منشورة رسمياً على الرابط الأساسي", value: stats.published },
          { label: "متاحة حالياً للموظفين", value: stats.visibleToEmployees },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl p-4"
          >
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">{kpi.label}</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Group Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: "all", label: "الكل (9)" },
            { id: "smart_addons", label: "الإضافات الذكية الخمس (5)" },
            { id: "operational_units", label: "الوحدات التشغيلية الأربع (4)" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setGroupFilter(tab.id)}
            className={`px-4 py-2 rounded-xl text-xs font-black transition-colors cursor-pointer ${
              groupFilter === tab.id
                ? "bg-[#0a2540] text-white dark:bg-cyan-600"
                : "bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0c2945]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Modules List */}
      {loading && !config ? (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-10 text-center text-sm text-slate-500">
          جارٍ تحميل قائمة الإضافات والوحدات المعتمدة...
        </div>
      ) : (
        <div className="space-y-3">
          {orderedItems.map((item) => {
            const Icon = getRaseenAddonIcon(item.id);
            const draft = drafts[item.id] || item;
            const isExpanded = expandedId === item.id;
            const isSaving = savingId === item.id;
            const employeeCanSee =
              item.enabled &&
              item.published &&
              !item.hiddenFromEmployees &&
              (item.audience === "employees" || item.audience === "both");

            return (
              <div
                key={item.id}
                className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden"
              >
                <div className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
                          {item.title}
                        </h3>
                        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                          {item.group === "smart_addons" ? "إضافة ذكية" : "وحدة تشغيلية"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.description}
                      </p>
                      <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 pt-0.5">
                        <span className={item.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"}>
                          {item.enabled ? "مفعّلة" : "معطّلة"}
                        </span>
                        {" · "}
                        <span className={item.published ? "text-cyan-700 dark:text-cyan-300" : "text-amber-600 dark:text-amber-400"}>
                          {item.published ? "منشورة رسمياً" : "مسودة (غير منشورة)"}
                        </span>
                        {" · "}
                        <span>الجمهور: {AUDIENCE_LABELS[item.audience]}</span>
                        {" · "}
                        <span className={employeeCanSee ? "text-emerald-600 dark:text-emerald-400" : "text-slate-500"}>
                          {employeeCanSee ? "ظاهرة للموظفين" : "مخفية عن الموظفين"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Quick Control Actions */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void updateAddonConfig(item.id, { enabled: !item.enabled })}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border cursor-pointer disabled:opacity-60 ${
                        item.enabled
                          ? "border-slate-300 dark:border-[#1e4d75] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0d2d4a]"
                          : "border-emerald-400 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {item.enabled ? "تعطيل" : "تفعيل"}
                    </button>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        void updateAddonConfig(item.id, {
                          published: !item.published,
                          enabled: !item.published ? true : item.enabled,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer disabled:opacity-60 ${
                        item.published
                          ? "bg-rose-600 hover:bg-rose-700 text-white"
                          : "bg-[#0b5345] hover:bg-[#084237] text-white"
                      }`}
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      {item.published ? "سحب النشر" : "اعتماد ونشر"}
                    </button>

                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() =>
                        void updateAddonConfig(item.id, {
                          hiddenFromEmployees: !item.hiddenFromEmployees,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0d2d4a] cursor-pointer disabled:opacity-60"
                    >
                      {item.hiddenFromEmployees ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {item.hiddenFromEmployees ? "إتاحة للموظفين" : "إخفاء عن الموظفين"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setPreviewRole("manager");
                        setPreviewAddonId(item.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cyan-500/60 text-cyan-800 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-cyan-950/30 text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      معاينة
                    </button>

                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : item.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <Sliders className="w-3.5 h-3.5" />
                      الصلاحيات
                      {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                {/* Expandable Governance & Granular Permissions Drawer */}
                {isExpanded && (
                  <div className="border-t border-[#cadce9] dark:border-[#184468] bg-slate-50/70 dark:bg-[#06182c] p-5 space-y-5">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Audience */}
                      <div className="space-y-2">
                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                          الجمهور المستهدف للظهور
                        </div>
                        <div className="space-y-1.5">
                          {(["managers", "employees", "both"] as RaseenAddonAudience[]).map((aud) => (
                            <label
                              key={aud}
                              className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <input
                                type="radio"
                                name={`aud-${item.id}`}
                                checked={draft.audience === aud}
                                onChange={() => patchDraft(item.id, { audience: aud })}
                              />
                              {AUDIENCE_LABELS[aud]}
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Manager Actions */}
                      <div className="space-y-2">
                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                          صلاحيات فئة المدراء
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {ALL_MANAGER_ACTIONS.map((act) => (
                            <label
                              key={act}
                              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={(draft.managerActions || []).includes(act)}
                                disabled={act === "view"}
                                onChange={() => toggleDraftAction(item.id, "managerActions", act)}
                              />
                              {ACTION_LABELS[act]}
                            </label>
                          ))}
                        </div>
                      </div>

                      {/* Employee Actions */}
                      <div className="space-y-2">
                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                          صلاحيات فئة الموظفين
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {ALL_EMPLOYEE_ACTIONS.map((act) => (
                            <label
                              key={act}
                              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={(draft.employeeActions || []).includes(act)}
                                disabled={act === "view"}
                                onChange={() => toggleDraftAction(item.id, "employeeActions", act)}
                              />
                              {ACTION_LABELS[act]}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Department Restrictions */}
                    {departments.length > 0 && (
                      <div className="space-y-2">
                        <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                          حصر الصلاحية على إدارات محددة (اتركه فارغاً للسماح لجميع الإدارات)
                        </div>
                        <div className="flex flex-wrap gap-3">
                          {departments.map((dept) => (
                            <label
                              key={dept}
                              className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={(draft.allowedDepartments || []).includes(dept)}
                                onChange={() => toggleDraftDepartment(item.id, dept)}
                              />
                              {dept}
                            </label>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Per-User Overrides */}
                    <div className="space-y-2.5">
                      <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                        استثناءات الصلاحيات لمستخدمين محددين (سماح / منع فردي)
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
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
                          <option value="deny">منع وإخفاء فردي</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => addUserOverrideToDraft(item.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0a2540] text-white text-xs font-bold cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          إضافة استثناء
                        </button>
                      </div>

                      {(draft.userOverrides || []).length > 0 && (
                        <div className="divide-y divide-slate-200 dark:divide-[#15395b] bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-lg">
                          {(draft.userOverrides || []).map((ov) => (
                            <div
                              key={ov.userId}
                              className="px-3 py-2 flex items-center justify-between text-xs"
                            >
                              <div>
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {ov.userName || ov.userId}
                                </span>
                                {" · "}
                                <span className={ov.allow ? "text-emerald-600 font-bold" : "text-rose-600 font-bold"}>
                                  {ov.allow ? "مسموح له بالوصول" : "ممنوع من الوصول"}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeUserOverrideFromDraft(item.id, ov.userId)}
                                className="text-rose-600 hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-[#184468]">
                      <button
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void updateAddonConfig(item.id, {
                            audience: draft.audience,
                            managerActions: draft.managerActions,
                            employeeActions: draft.employeeActions,
                            allowedDepartments: draft.allowedDepartments,
                            userOverrides: draft.userOverrides,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0b5345] hover:bg-[#084237] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        <Save className="w-4 h-4" />
                        {isSaving ? "جارٍ الحفظ..." : "حفظ وتطبيق الصلاحيات على الرابط الأساسي"}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Governance & Operational Audit Trail */}
      {config && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[#cadce9] dark:border-[#184468] flex items-center gap-2 text-sm font-black text-slate-900 dark:text-white">
            <History className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
            سجل العمليات والاعتمادات والتعديلات ({config.auditLogs?.length || 0})
          </div>
          {!config.auditLogs || config.auditLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              لم تُسجّل عمليات نشر أو تعديل بعد لهذه الجهة.
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-[#15395b] max-h-80 overflow-y-auto">
              {config.auditLogs.slice(0, 40).map((entry) => (
                <div
                  key={entry.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white">{entry.addonTitle}</span>
                    {" · "}
                    <span className="text-slate-600 dark:text-slate-300">{entry.details}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {entry.actorName} · {formatDateAr(entry.at)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Owner Live Preview Modal Before Publishing */}
      {previewAddonId && config?.items?.[previewAddonId] && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setPreviewAddonId(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[90vh] bg-[#f4f8fb] dark:bg-[#051526] border border-[#1a4971] rounded-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 sm:px-5 py-3.5 bg-[#0a2540] text-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-cyan-300" />
                <div>
                  <div className="text-sm font-black">
                    معاينة مركز المالك قبل النشر — {config.items[previewAddonId].title}
                  </div>
                  <div className="text-[11px] text-cyan-200">
                    الحالة الحالية: {config.items[previewAddonId].published ? "منشورة رسمياً" : "مسودة داخلية غير ظاهرة للمستخدمين"}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg overflow-hidden border border-white/20 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setPreviewRole("manager")}
                    className={`px-3 py-1.5 cursor-pointer ${
                      previewRole === "manager" ? "bg-cyan-500 text-slate-950" : "bg-transparent text-white"
                    }`}
                  >
                    منظور المدير
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewRole("employee")}
                    className={`px-3 py-1.5 cursor-pointer ${
                      previewRole === "employee" ? "bg-cyan-500 text-slate-950" : "bg-transparent text-white"
                    }`}
                  >
                    منظور الموظف
                  </button>
                </div>

                {!config.items[previewAddonId].published && (
                  <button
                    type="button"
                    onClick={async () => {
                      await updateAddonConfig(previewAddonId, { enabled: true, published: true });
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    اعتماد ونشر الآن
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setPreviewAddonId(null)}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                  aria-label="إغلاق المعاينة"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              <RaseenAddonsWorkspace
                addonId={previewAddonId}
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
