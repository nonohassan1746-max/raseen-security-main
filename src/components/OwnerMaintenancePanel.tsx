import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Lock,
  Plus,
  Power,
  Printer,
  RefreshCw,
  Rocket,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wrench,
} from "lucide-react";
import {
  MaintenanceReportPeriod,
  MaintenanceSummaryPayload,
  MaintenanceSystemConfig,
  MaintenanceTicket,
  MaintenanceUserPermissions,
} from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { syncBus, useSyncRefresh } from "../utils/syncBus";
import { MaintenanceView } from "./MaintenanceView";

interface OwnerMaintenancePanelProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

type PanelSubTab = "settings" | "officers_permissions" | "tickets" | "reports";

const PERMISSION_LABELS: Array<{ key: keyof MaintenanceUserPermissions; label: string; desc: string }> = [
  { key: "canViewOwnTickets", label: "مشاهدة بلاغاته", desc: "متابعة حالة البلاغات التي قدمها" },
  { key: "canViewAllTickets", label: "مشاهدة جميع البلاغات", desc: "الاطلاع على كافة بلاغات ومشاريع المنشأة" },
  { key: "canSubmitTickets", label: "تقديم بلاغ عطل", desc: "إرسال بلاغات الصيانة مع الصور والموقع" },
  { key: "canEditTickets", label: "تعديل وتحديث البلاغات", desc: "تغيير حالة البلاغ وإضافة ملاحظات التنفيذ" },
  { key: "canConvertToProject", label: "تحويل لمشروع طويل المدة", desc: "تحويل البلاغ إلى مشروع بتاريخ بداية ونهاية" },
  { key: "canAddProjectUpdates", label: "إضافة تقارير وصور المشروع", desc: "إرفاق تقارير وصور المتابعة الدورية للمشاريع" },
  { key: "canCloseTickets", label: "إغلاق البلاغات", desc: "توثيق الإنجاز بالصور النهائية وإغلاق البلاغ" },
  { key: "canApproveCompletion", label: "اعتماد الإنجاز رسمياً", desc: "اعتماد البلاغات المغلقة والموثّقة" },
];

const DEFAULT_EMP_PERMS: MaintenanceUserPermissions = {
  canViewOwnTickets: true,
  canViewAllTickets: false,
  canSubmitTickets: true,
  canEditTickets: false,
  canConvertToProject: false,
  canAddProjectUpdates: false,
  canCloseTickets: false,
  canApproveCompletion: false,
};

const DEFAULT_OFF_PERMS: MaintenanceUserPermissions = {
  canViewOwnTickets: true,
  canViewAllTickets: true,
  canSubmitTickets: true,
  canEditTickets: true,
  canConvertToProject: true,
  canAddProjectUpdates: true,
  canCloseTickets: true,
  canApproveCompletion: false,
};

interface MaintenanceReportPayload {
  period: MaintenanceReportPeriod;
  periodLabel: string;
  generatedAt: string;
  total: number;
  newCount: number;
  inProgressCount: number;
  projectsCount: number;
  closedCount: number;
  completionRate: number;
  byCategory: Record<string, number>;
  tickets: MaintenanceTicket[];
}

export const OwnerMaintenancePanel: React.FC<OwnerMaintenancePanelProps> = ({
  onNotify,
  onChanged,
}) => {
  const [subTab, setSubTab] = useState<PanelSubTab>("settings");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [summary, setSummary] = useState<MaintenanceSummaryPayload | null>(null);
  const [draftConfig, setDraftConfig] = useState<MaintenanceSystemConfig | null>(null);
  const [newCategoryInput, setNewCategoryInput] = useState("");

  // Create dedicated Maintenance Officer form
  const [offName, setOffName] = useState("");
  const [offUsername, setOffUsername] = useState("");
  const [offPhone, setOffPhone] = useState("");
  const [offPassword, setOffPassword] = useState("");
  const [offIsolateOnly, setOffIsolateOnly] = useState(true);
  const [offInitialPerms, setOffInitialPerms] = useState<MaintenanceUserPermissions>({ ...DEFAULT_OFF_PERMS });
  const [creatingOfficer, setCreatingOfficer] = useState(false);
  const [createdCredentials, setCreatedCredentials] = useState<{
    name: string;
    username: string;
    password: string;
    isolated: boolean;
  } | null>(null);

  // Per-user permission matrix UI
  const [userSearch, setUserSearch] = useState("");
  const [expandedUserId, setExpandedUserId] = useState<string | null>(null);

  // Reports tab
  const [reportPeriod, setReportPeriod] = useState<MaintenanceReportPeriod>("monthly");
  const [reportLoading, setReportLoading] = useState(false);
  const [reportData, setReportData] = useState<MaintenanceReportPayload | null>(null);

  const loadData = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await fetch("/api/maintenance/summary", { cache: "no-store" });
        if (!res.ok) {
          if (!silent) onNotify("error", await extractApiErrorMessage(res, "تعذر تحميل إعدادات الصيانة."));
          return;
        }
        const data = await safeReadJson<MaintenanceSummaryPayload | null>(res, null);
        if (data) {
          setSummary(data);
          setDraftConfig(data.config);
        }
      } catch {
        if (!silent) onNotify("error", "تعذر الاتصال بالخادم.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [onNotify]
  );

  const loadReport = useCallback(
    async (period: MaintenanceReportPeriod) => {
      setReportLoading(true);
      try {
        const res = await fetch(`/api/maintenance/reports?period=${encodeURIComponent(period)}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          onNotify("error", await extractApiErrorMessage(res, "تعذر تحميل تقرير الصيانة."));
          return;
        }
        const d = await safeReadJson<MaintenanceReportPayload | null>(res, null);
        if (d) setReportData(d);
      } catch {
        onNotify("error", "تعذر الاتصال بالخادم.");
      } finally {
        setReportLoading(false);
      }
    },
    [onNotify]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useEffect(() => {
    if (subTab === "reports") {
      void loadReport(reportPeriod);
    }
  }, [subTab, reportPeriod, loadReport]);

  useSyncRefresh(["maintenance", "employees"], () => {
    void loadData(true);
  });

  const saveConfig = async (cfgToSave: MaintenanceSystemConfig, successMsg?: string) => {
    setSaving(true);
    try {
      const res = await fetch("/api/maintenance/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: cfgToSave.enabled,
          publishedToEmployees: cfgToSave.publishedToEmployees,
          publishedToManagers: cfgToSave.publishedToManagers,
          requireClosingPhotos: cfgToSave.requireClosingPhotos,
          sectionTitle: cfgToSave.sectionTitle,
          sectionDescription: cfgToSave.sectionDescription,
          categories: cfgToSave.categories,
          officerUserIds: cfgToSave.officerUserIds,
          isolatedOfficerUserIds: cfgToSave.isolatedOfficerUserIds,
          defaultEmployeePermissions: cfgToSave.defaultEmployeePermissions,
          defaultOfficerPermissions: cfgToSave.defaultOfficerPermissions,
          userPermissions: cfgToSave.userPermissions,
        }),
      });
      if (!res.ok) {
        onNotify("error", await extractApiErrorMessage(res, "تعذر حفظ إعدادات الصيانة."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      if (d.config) setDraftConfig(d.config);
      onNotify("success", successMsg || d.message || "تم حفظ ونشر إعدادات قسم الصيانة بنجاح.");
      syncBus.emitLocalAll(["maintenance", "employees", "settings", "notifications"]);
      onChanged?.();
      await loadData(true);
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offName.trim() || !offUsername.trim() || offPassword.trim().length < 6) {
      onNotify("error", "يرجى إدخال الاسم واسم المستخدم وكلمة المرور (6 خانات على الأقل).");
      return;
    }
    setCreatingOfficer(true);
    try {
      const res = await fetch("/api/maintenance/officers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: offName.trim(),
          username: offUsername.trim(),
          phone: offPhone.trim(),
          password: offPassword.trim(),
          maintenanceOnlyAccess: offIsolateOnly,
          permissions: offInitialPerms,
        }),
      });
      if (!res.ok) {
        onNotify("error", await extractApiErrorMessage(res, "تعذر إنشاء حساب مسؤول الصيانة."));
        return;
      }
      const d = await safeReadJson<any>(res, {});
      onNotify("success", d.message || "تم إنشاء حساب مسؤول الصيانة بنجاح.");
      setCreatedCredentials({
        name: offName.trim(),
        username: offUsername.trim().toLowerCase(),
        password: offPassword.trim(),
        isolated: offIsolateOnly,
      });
      setOffName("");
      setOffUsername("");
      setOffPhone("");
      setOffPassword("");
      setOffIsolateOnly(true);
      syncBus.emitLocalAll(["maintenance", "employees"]);
      onChanged?.();
      await loadData(true);
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setCreatingOfficer(false);
    }
  };

  const orgUsers = summary?.users || [];
  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return orgUsers;
    return orgUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        (u.username || "").toLowerCase().includes(q) ||
        u.employeeId.toLowerCase().includes(q) ||
        (u.phone || "").includes(q)
    );
  }, [orgUsers, userSearch]);

  const getEffectivePermsForUser = (userId: string): MaintenanceUserPermissions => {
    if (!draftConfig) return DEFAULT_EMP_PERMS;
    if (draftConfig.userPermissions?.[userId]) {
      return { ...DEFAULT_EMP_PERMS, ...draftConfig.userPermissions[userId] };
    }
    const isOff = draftConfig.officerUserIds.includes(userId);
    return isOff
      ? { ...DEFAULT_OFF_PERMS, ...(draftConfig.defaultOfficerPermissions || {}) }
      : { ...DEFAULT_EMP_PERMS, ...(draftConfig.defaultEmployeePermissions || {}) };
  };

  const toggleUserOfficer = (userId: string) => {
    if (!draftConfig) return;
    const isOfficer = draftConfig.officerUserIds.includes(userId);
    const nextOfficers = isOfficer
      ? draftConfig.officerUserIds.filter((id) => id !== userId)
      : [...draftConfig.officerUserIds, userId];
    const nextIsolated = isOfficer
      ? draftConfig.isolatedOfficerUserIds.filter((id) => id !== userId)
      : draftConfig.isolatedOfficerUserIds;
    const nextUserPerms = { ...(draftConfig.userPermissions || {}) };
    if (!isOfficer && !nextUserPerms[userId]) {
      nextUserPerms[userId] = { ...draftConfig.defaultOfficerPermissions };
    }
    setDraftConfig({
      ...draftConfig,
      officerUserIds: nextOfficers,
      isolatedOfficerUserIds: nextIsolated,
      userPermissions: nextUserPerms,
    });
  };

  const toggleUserIsolation = (userId: string) => {
    if (!draftConfig) return;
    const isIsolated = draftConfig.isolatedOfficerUserIds.includes(userId);
    const nextIsolated = isIsolated
      ? draftConfig.isolatedOfficerUserIds.filter((id) => id !== userId)
      : [...draftConfig.isolatedOfficerUserIds, userId];
    const nextOfficers =
      !isIsolated && !draftConfig.officerUserIds.includes(userId)
        ? [...draftConfig.officerUserIds, userId]
        : draftConfig.officerUserIds;
    setDraftConfig({
      ...draftConfig,
      officerUserIds: nextOfficers,
      isolatedOfficerUserIds: nextIsolated,
    });
  };

  const toggleSingleUserPerm = (userId: string, key: keyof MaintenanceUserPermissions) => {
    if (!draftConfig) return;
    const current = getEffectivePermsForUser(userId);
    setDraftConfig({
      ...draftConfig,
      userPermissions: {
        ...(draftConfig.userPermissions || {}),
        [userId]: {
          ...current,
          [key]: !current[key],
        },
      },
    });
  };

  const resetUserPermsToDefault = (userId: string) => {
    if (!draftConfig) return;
    const nextMap = { ...(draftConfig.userPermissions || {}) };
    delete nextMap[userId];
    setDraftConfig({
      ...draftConfig,
      userPermissions: nextMap,
    });
  };

  if (loading || !draftConfig) {
    return (
      <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-10 text-center text-xs font-bold text-slate-500">
        جارٍ تحميل لوحة التحكم الشاملة لنظام إدارة الصيانة...
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      {/* Top Status & Quick Sub-Tab Navigation */}
      <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#0a2540] text-cyan-300 flex items-center justify-center shrink-0">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-[#0a2540] dark:text-white">
                  نظام إدارة الصيانة والمشاريع — تحكم المالك الكامل
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-md text-[10.5px] font-black border ${
                    draftConfig.enabled
                      ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                      : "bg-rose-50 text-rose-800 border-rose-200"
                  }`}
                >
                  {draftConfig.enabled ? "القسم مفعّل" : "القسم موقوف"}
                </span>
                {draftConfig.enabled && draftConfig.publishedToEmployees && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                    منشور في تطبيق الموظفين
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
                تحكم كامل في النشر والإيقاف، تعيين وعزل مسؤولي الصيانة، صلاحيات كل مستخدم بشكل فردي، متابعة المشاريع طويلة المدة، والتقارير الدورية.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadData(true)}
              className="h-9 px-3 rounded-xl bg-slate-50 dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#0891b2]" />
              <span>تحديث</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveConfig({ ...draftConfig, enabled: !draftConfig.enabled })}
              className={`h-9 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 cursor-pointer ${
                draftConfig.enabled
                  ? "bg-rose-600 hover:bg-rose-700 text-white"
                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{draftConfig.enabled ? "إيقاف قسم الصيانة" : "تفعيل قسم الصيانة"}</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pt-2 border-t border-[#e2edf5] dark:border-[#184468]">
          {(
            [
              { id: "settings", label: "النشر والإعدادات", icon: Rocket },
              {
                id: "officers_permissions",
                label: `مسؤول الصيانة والصلاحيات (${draftConfig.officerUserIds.length})`,
                icon: ShieldCheck,
              },
              {
                id: "tickets",
                label: `البلاغات والمشاريع وسجل المراحل (${summary?.stats.total || 0})`,
                icon: ClipboardList,
              },
              { id: "reports", label: "التقارير الدورية", icon: BarChart3 },
            ] as Array<{ id: PanelSubTab; label: string; icon: React.ElementType }>
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-black flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0a2540] text-white dark:bg-[#0891b2]"
                    : "bg-[#f4f9fc] dark:bg-[#06182c] text-slate-700 dark:text-slate-200 border border-[#cadce9] dark:border-[#184468]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: PUBLISH & SETTINGS                                     */}
      {/* ================================================================= */}
      {subTab === "settings" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Publish & Policy Controls */}
          <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-4">
            <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
              <Rocket className="w-4 h-4 text-[#0891b2]" />
              <span>إعدادات النشر والسياسات</span>
            </h3>

            <div className="space-y-2.5">
              {[
                {
                  key: "enabled" as const,
                  title: "تفعيل نظام إدارة الصيانة",
                  desc: "عند الإيقاف يُحجب القسم عن جميع المستخدمين باستثناء مركز المالك.",
                },
                {
                  key: "publishedToEmployees" as const,
                  title: "نشر قسم الصيانة في تطبيق الموظفين",
                  desc: "يظهر القسم للموظفين لتقديم بلاغات الأعطال ومتابعتها فقط دون إغلاقها.",
                },
                {
                  key: "publishedToManagers" as const,
                  title: "نشر قسم الصيانة في تطبيق المدير",
                  desc: "يتيح للمدير متابعة بلاغات الصيانة وفق الصلاحيات المحددة له.",
                },
                {
                  key: "requireClosingPhotos" as const,
                  title: "إلزام إرفاق صور نهائية عند إغلاق البلاغ",
                  desc: "يمنع إغلاق أي بلاغ أو مشروع إلا بعد كتابة تقرير الإنجاز وإرفاق صورة نهائية واحدة على الأقل.",
                },
              ].map((item) => {
                const checked = Boolean(draftConfig[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#dce8f2] dark:border-[#184468] cursor-pointer"
                  >
                    <div>
                      <div className="text-xs font-black text-slate-900 dark:text-white">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-300 mt-0.5">
                        {item.desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, [item.key]: e.target.checked })
                      }
                      className="w-4 h-4 mt-0.5 accent-[#0891b2] shrink-0"
                    />
                  </label>
                );
              })}
            </div>

            <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-[#184468]">
              <div>
                <label className="block text-xs font-bold mb-1">اسم القسم الظاهر في التطبيق</label>
                <input
                  type="text"
                  value={draftConfig.sectionTitle}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, sectionTitle: e.target.value })
                  }
                  className="w-full h-9 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">وصف القسم</label>
                <textarea
                  rows={2}
                  value={draftConfig.sectionDescription}
                  onChange={(e) =>
                    setDraftConfig({ ...draftConfig, sectionDescription: e.target.value })
                  }
                  className="w-full p-2.5 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={saving}
              onClick={() => void saveConfig(draftConfig)}
              className="w-full h-10 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{saving ? "جارٍ الحفظ والنشر..." : "حفظ الإعدادات ونشر التعديلات فوراً"}</span>
            </button>
          </div>

          {/* Categories & Default Permissions */}
          <div className="space-y-4">
            <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-3">
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                تصنيفات أعطال الصيانة ({draftConfig.categories.length})
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCategoryInput}
                  onChange={(e) => setNewCategoryInput(e.target.value)}
                  placeholder="أضف تصنيفاً جديداً (مثال: مصاعد، كاميرات)..."
                  className="flex-1 h-9 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = newCategoryInput.trim();
                    if (!v || draftConfig.categories.includes(v)) return;
                    setDraftConfig({
                      ...draftConfig,
                      categories: [...draftConfig.categories, v],
                    });
                    setNewCategoryInput("");
                  }}
                  className="h-9 px-3 rounded-xl bg-[#0a2540] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {draftConfig.categories.map((cat) => (
                  <span
                    key={cat}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#f4f9fc] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold"
                  >
                    <span>{cat}</span>
                    {draftConfig.categories.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftConfig({
                            ...draftConfig,
                            categories: draftConfig.categories.filter((c) => c !== cat),
                          })
                        }
                        className="text-rose-600 hover:text-rose-800 cursor-pointer"
                        aria-label={`حذف ${cat}`}
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-3">
              <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                الصلاحيات الافتراضية للموظفين (قابلة للتخصيص لكل شخص)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {PERMISSION_LABELS.map((p) => (
                  <label
                    key={p.key}
                    className="flex items-center gap-2 p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#dce8f2] dark:border-[#184468] text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(draftConfig.defaultEmployeePermissions?.[p.key])}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          defaultEmployeePermissions: {
                            ...DEFAULT_EMP_PERMS,
                            ...draftConfig.defaultEmployeePermissions,
                            [p.key]: e.target.checked,
                          },
                        })
                      }
                      className="accent-[#0891b2]"
                    />
                    <span className="font-bold">{p.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: MAINTENANCE OFFICER CREATION & PER-USER PERMISSIONS    */}
      {/* ================================================================= */}
      {subTab === "officers_permissions" && (
        <div className="space-y-4">
          {/* Create Dedicated Maintenance Officer Account */}
          <form
            onSubmit={handleCreateOfficer}
            className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#0891b2]" />
                  <span>إنشاء حساب مسؤول صيانة جديد (معزول لقسم الصيانة فقط)</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-300">
                  عند تفعيل خيار العزل، لا يظهر لمسؤول الصيانة إلا واجهة الصيانة فقط ولا يستطيع فتح أو الوصول لأي قسم آخر في التطبيق.
                </p>
              </div>
            </div>

            {createdCredentials && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950 space-y-1">
                <div className="font-black flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>تم إنشاء حساب مسؤول الصيانة بنجاح — بيانات الدخول:</span>
                </div>
                <div className="flex flex-wrap gap-4 font-mono text-[11.5px]">
                  <span>الاسم: {createdCredentials.name}</span>
                  <span>اسم المستخدم: {createdCredentials.username}</span>
                  <span>كلمة المرور: {createdCredentials.password}</span>
                  <span>العزل: {createdCredentials.isolated ? "قسم الصيانة فقط" : "عادي"}</span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">اسم مسؤول الصيانة *</label>
                <input
                  type="text"
                  required
                  value={offName}
                  onChange={(e) => setOffName(e.target.value)}
                  placeholder="مثال: م. خالد العتيبي"
                  className="w-full h-9 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">اسم المستخدم للدخول *</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={offUsername}
                  onChange={(e) => setOffUsername(e.target.value)}
                  placeholder="maint_officer"
                  className="w-full h-9 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">رقم الجوال</label>
                <input
                  type="tel"
                  dir="ltr"
                  value={offPhone}
                  onChange={(e) => setOffPhone(e.target.value)}
                  placeholder="05XXXXXXXX"
                  className="w-full h-9 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs text-left"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">كلمة المرور (6+ خانات) *</label>
                <input
                  type="text"
                  required
                  minLength={6}
                  dir="ltr"
                  value={offPassword}
                  onChange={(e) => setOffPassword(e.target.value)}
                  placeholder="******"
                  className="w-full h-9 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs text-left"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={offIsolateOnly}
                onChange={(e) => setOffIsolateOnly(e.target.checked)}
                className="w-4 h-4 accent-amber-600"
              />
              <Lock className="w-4 h-4 text-amber-700 shrink-0" />
              <div className="text-xs">
                <strong className="text-amber-950 dark:text-amber-100">
                  عزل الحساب لقسم الصيانة فقط (موصى به)
                </strong>
                <span className="text-amber-800 dark:text-amber-200 mr-1">
                  — لا يظهر له أي قسم آخر في التطبيق وتُحظر عنه جميع واجهات النظام الأخرى على مستوى الخادم أيضاً.
                </span>
              </div>
            </label>

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                صلاحيات الحساب الجديد داخل قسم الصيانة:
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {PERMISSION_LABELS.map((p) => (
                  <label
                    key={p.key}
                    className="flex items-center gap-1.5 p-2 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#dce8f2] dark:border-[#184468] text-[11px] font-bold cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(offInitialPerms[p.key])}
                      onChange={(e) =>
                        setOffInitialPerms((prev) => ({ ...prev, [p.key]: e.target.checked }))
                      }
                      className="accent-[#0891b2]"
                    />
                    <span>{p.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creatingOfficer}
                className="h-9 px-4 rounded-xl bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <UserPlus className="w-4 h-4" />
                <span>{creatingOfficer ? "جارٍ الإنشاء..." : "إنشاء حساب مسؤول الصيانة"}</span>
              </button>
            </div>
          </form>

          {/* Per-User Granular Permissions Matrix */}
          <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0891b2]" />
                  <span>التحكم الفردي في صلاحيات مسؤولي الصيانة والموظفين ({orgUsers.length})</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-300">
                  حدد لكل شخص ما يستطيع مشاهدته أو تعديله أو تحويله لمشروع أو إغلاقه أو اعتماده، مع إمكانية تعيينه أو سحب صلاحيته فوراً.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="بحث باسم الموظف..."
                    className="h-9 pr-8 pl-3 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] text-xs"
                  />
                </div>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void saveConfig(draftConfig, "تم حفظ وتطبيق صلاحيات جميع المستخدمين فوراً.")}
                  className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? "جارٍ الحفظ..." : "حفظ الصلاحيات"}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              {filteredUsers.map((u) => {
                const isOff = draftConfig.officerUserIds.includes(u.id);
                const isIso = draftConfig.isolatedOfficerUserIds.includes(u.id);
                const hasCustomPerms = Boolean(draftConfig.userPermissions?.[u.id]);
                const effPerms = getEffectivePermsForUser(u.id);
                const expanded = expandedUserId === u.id;

                return (
                  <div
                    key={u.id}
                    className={`rounded-xl border transition-colors ${
                      isOff
                        ? "border-cyan-300 dark:border-cyan-500/40 bg-cyan-50/30 dark:bg-cyan-950/20"
                        : "border-[#dce8f2] dark:border-[#184468] bg-[#f9fcfe] dark:bg-[#06182c]"
                    }`}
                  >
                    <div className="p-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black text-slate-900 dark:text-white">
                            {u.name}
                          </span>
                          <span className="text-[10.5px] font-mono text-slate-500">
                            {u.employeeId} {u.username ? `· @${u.username}` : ""}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-200/70 dark:bg-[#081d33] text-[10px] font-bold">
                            {u.role === "manager" ? "مدير" : "موظف"}
                          </span>
                          {isOff && (
                            <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[10px] font-black">
                              مسؤول صيانة
                            </span>
                          )}
                          {isIso && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-900 text-cyan-300 text-[10px] font-bold">
                              معزول لقسم الصيانة فقط
                            </span>
                          )}
                          {hasCustomPerms && (
                            <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-bold">
                              صلاحيات مخصصة
                            </span>
                          )}
                        </div>
                        <div className="text-[10.5px] text-slate-500">
                          الصلاحيات الفعالة:{" "}
                          {PERMISSION_LABELS.filter((p) => effPerms[p.key])
                            .map((p) => p.label)
                            .join(" · ") || "لا توجد صلاحيات"}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => toggleUserOfficer(u.id)}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            isOff
                              ? "bg-emerald-600 text-white border-emerald-600"
                              : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-200 border-slate-200"
                          }`}
                        >
                          {isOff ? "✓ مسؤول صيانة" : "تعيين كمسؤول صيانة"}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleUserIsolation(u.id)}
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold border flex items-center gap-1 cursor-pointer ${
                            isIso
                              ? "bg-slate-900 text-cyan-300 border-slate-900"
                              : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-200 border-slate-200"
                          }`}
                        >
                          <Lock className="w-3 h-3" />
                          <span>{isIso ? "معزول للصيانة فقط" : "عزل للصيانة فقط"}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setExpandedUserId(expanded ? null : u.id)}
                          className="h-8 px-2.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Shield className="w-3 h-3" />
                          <span>{expanded ? "إخفاء الصلاحيات" : "تخصيص الصلاحيات"}</span>
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="p-3 pt-2 border-t border-[#dce8f2] dark:border-[#184468] space-y-2.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          {PERMISSION_LABELS.map((p) => (
                            <label
                              key={p.key}
                              className="flex items-start gap-2 p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={Boolean(effPerms[p.key])}
                                onChange={() => toggleSingleUserPerm(u.id, p.key)}
                                className="mt-0.5 accent-[#0891b2]"
                              />
                              <div>
                                <div className="text-[11px] font-black text-slate-900 dark:text-white">
                                  {p.label}
                                </div>
                                <div className="text-[10px] text-slate-500">{p.desc}</div>
                              </div>
                            </label>
                          ))}
                        </div>
                        {hasCustomPerms && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => resetUserPermsToDefault(u.id)}
                              className="text-[11px] font-bold text-rose-600 hover:underline cursor-pointer"
                            >
                              إعادة صلاحيات هذا المستخدم للافتراضي
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: LIVE TICKETS, PROJECTS & STAGE AUDIT                   */}
      {/* ================================================================= */}
      {subTab === "tickets" && <MaintenanceView embeddedInOwnerCenter />}

      {/* ================================================================= */}
      {/* SUB-TAB 4: PERIOD REPORTS (DAILY/MONTHLY/SEMIANNUAL/ANNUAL)       */}
      {/* ================================================================= */}
      {subTab === "reports" && (
        <div className="rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "daily", label: "تقرير يومي" },
                  { id: "monthly", label: "تقرير شهري" },
                  { id: "semiannual", label: "تقرير نصف سنوي" },
                  { id: "annual", label: "تقرير سنوي" },
                ] as Array<{ id: MaintenanceReportPeriod; label: string }>
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setReportPeriod(p.id)}
                  className={`h-9 px-3.5 rounded-xl text-xs font-black cursor-pointer ${
                    reportPeriod === p.id
                      ? "bg-[#0891b2] text-white"
                      : "bg-[#f4f9fc] dark:bg-[#06182c] text-slate-700 dark:text-slate-200 border border-[#cadce9]"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-9 px-3.5 rounded-xl bg-[#0a2540] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة التقرير</span>
            </button>
          </div>

          {reportLoading || !reportData ? (
            <div className="py-10 text-center text-xs text-slate-500">جارٍ إعداد التقرير...</div>
          ) : (
            <div className="space-y-4">
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
                {reportData.periodLabel} · تاريخ الإنشاء:{" "}
                <span className="font-mono">{new Date(reportData.generatedAt).toLocaleString("ar-SA")}</span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {[
                  { label: "إجمالي البلاغات", val: reportData.total, cls: "text-slate-900 dark:text-white" },
                  { label: "جديدة", val: reportData.newCount, cls: "text-sky-700" },
                  { label: "قيد المعالجة", val: reportData.inProgressCount, cls: "text-amber-700" },
                  { label: "مشاريع طويلة المدة", val: reportData.projectsCount, cls: "text-indigo-700" },
                  { label: "مغلقة ومنجزة", val: reportData.closedCount, cls: "text-emerald-700" },
                  { label: "نسبة الإنجاز", val: `${reportData.completionRate}%`, cls: "text-[#0891b2]" },
                ].map((s) => (
                  <div
                    key={s.label}
                    className="rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#dce8f2] dark:border-[#184468] p-3"
                  >
                    <div className="text-[10.5px] font-bold text-slate-500">{s.label}</div>
                    <div className={`text-xl font-black font-mono tabular-nums mt-1 ${s.cls}`}>
                      {s.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Category Breakdown */}
              {Object.keys(reportData.byCategory || {}).length > 0 && (
                <div className="rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#dce8f2] dark:border-[#184468] p-3.5 space-y-2">
                  <div className="text-xs font-black text-slate-800 dark:text-white">
                    توزيع البلاغات حسب التصنيف
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {Object.entries(reportData.byCategory).map(([cat, count]) => (
                      <div
                        key={cat}
                        className="rounded-lg bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] px-3 py-2 flex items-center justify-between text-xs"
                      >
                        <span className="font-bold">{cat}</span>
                        <span className="font-mono font-black text-[#0891b2]">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Report Tickets Table */}
              <div className="overflow-x-auto rounded-xl border border-[#dce8f2] dark:border-[#184468]">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#f4f9fc] dark:bg-[#06182c] text-slate-700 dark:text-slate-200">
                    <tr>
                      <th className="p-2.5 font-black">الكود</th>
                      <th className="p-2.5 font-black">العطل / المشروع</th>
                      <th className="p-2.5 font-black">التصنيف</th>
                      <th className="p-2.5 font-black">الموقع</th>
                      <th className="p-2.5 font-black">المبلّغ</th>
                      <th className="p-2.5 font-black">الحالة</th>
                      <th className="p-2.5 font-black">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#184468]">
                    {reportData.tickets.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-6 text-center text-slate-400">
                          لا توجد بلاغات مسجلة خلال هذه الفترة.
                        </td>
                      </tr>
                    ) : (
                      reportData.tickets.map((t) => (
                        <tr key={t.id} className="hover:bg-slate-50/70 dark:hover:bg-[#0b2744]">
                          <td className="p-2.5 font-mono font-bold">{t.code}</td>
                          <td className="p-2.5 font-bold">
                            {t.title}
                            {t.isProject && t.project ? (
                              <span className="mr-1.5 text-[10px] text-indigo-700 font-black">
                                (مشروع {t.project.progressPercent}%)
                              </span>
                            ) : null}
                          </td>
                          <td className="p-2.5">{t.category}</td>
                          <td className="p-2.5">{t.location}</td>
                          <td className="p-2.5">{t.reporterName}</td>
                          <td className="p-2.5 font-bold">
                            {t.status === "closed"
                              ? "مغلق وموثّق"
                              : t.isProject
                              ? "مشروع صيانة"
                              : t.status === "in_progress"
                              ? "قيد المعالجة"
                              : "جديد"}
                          </td>
                          <td className="p-2.5 font-mono tabular-nums">
                            {new Date(t.createdAt).toLocaleDateString("ar-SA")}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
