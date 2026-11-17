import React, { useState, useEffect, useMemo } from "react";
import {
  ShieldCheck,
  UserPlus,
  Search,
  CheckCircle2,
  Ban,
  Trash2,
  Edit3,
  History,
  Lock,
  Unlock,
  X,
  RefreshCw,
  ArrowRight,
  KeyRound,
  AlertCircle,
  Check,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  AuthUser,
  ManagerAuditLogRecord,
  ManagerPermissionKey,
} from "../types";
import {
  PERMISSION_CATALOG,
  PERMISSION_PRESETS,
  ALL_MANAGER_PERMISSIONS,
  isPrimaryManagerUser,
  getPermissionLabel,
} from "../utils/permissions";
import { useSyncRefresh } from "../utils/syncBus";

interface ManagersPermissionsViewProps {
  onBack?: () => void;
}

type SubTab = "accounts" | "audit_log";

export const ManagersPermissionsView: React.FC<ManagersPermissionsViewProps> = ({
  onBack,
}) => {
  const { user, refreshProfile } = useAuth();
  const isPrimary = isPrimaryManagerUser(user);

  const [activeSubTab, setActiveSubTab] = useState<SubTab>("accounts");
  const [managers, setManagers] = useState<AuthUser[]>([]);
  const [auditLogs, setAuditLogs] = useState<ManagerAuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [auditActionFilter, setAuditActionFilter] = useState<string>("all");

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Add / Edit Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingManager, setEditingManager] = useState<AuthUser | null>(null);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formEmployeeId, setFormEmployeeId] = useState("");
  const [formPermissions, setFormPermissions] = useState<ManagerPermissionKey[]>([]);

  // Delete confirmation modal
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<AuthUser | null>(null);

  const fetchManagersData = async (silent = false) => {
    if (!user || !isPrimary) {
      if (!silent) setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/managers", {
        cache: "no-store",
        headers: {
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        if (!silent) setFeedback({ type: "error", text: data.error || "تعذر تحميل بيانات المدراء." });
      } else {
        setManagers(Array.isArray(data.managers) ? data.managers : []);
        setAuditLogs(Array.isArray(data.auditLogs) ? data.auditLogs : []);
      }
    } catch {
      if (!silent) setFeedback({ type: "error", text: "فشل الاتصال بالخادم أثناء تحميل المدراء." });
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    fetchManagersData(false);
  }, [user?.id, isPrimary]);

  useSyncRefresh(
    ["managers", "employees"],
    () => {
      fetchManagersData(true);
    },
    Boolean(user?.id && isPrimary)
  );

  const primaryManager = useMemo(
    () => managers.find((m) => m.isPrimaryManager || m.id === "mgr-001"),
    [managers]
  );

  const secondaryManagers = useMemo(
    () => managers.filter((m) => !m.isPrimaryManager && m.id !== "mgr-001"),
    [managers]
  );

  const filteredSecondaryManagers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return secondaryManagers.filter((m) => {
      const matchesSearch =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q) ||
        m.employeeId.toLowerCase().includes(q) ||
        (m.title || "").toLowerCase().includes(q);
      const matchesStatus = statusFilter === "all" || m.status === statusFilter;
      return matchesSearch && matchesStatus;
    });
  }, [secondaryManagers, searchQuery, statusFilter]);

  const filteredAuditLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const matchesAction =
        auditActionFilter === "all" || log.actionType === auditActionFilter;
      const matchesQuery =
        !q ||
        log.targetManagerName.toLowerCase().includes(q) ||
        log.actorName.toLowerCase().includes(q) ||
        log.details.toLowerCase().includes(q) ||
        log.targetManagerPhone.toLowerCase().includes(q);
      return matchesAction && matchesQuery;
    });
  }, [auditLogs, auditActionFilter, searchQuery]);

  const groupedCatalog = useMemo(() => {
    const categories: {
      name: string;
      items: typeof PERMISSION_CATALOG;
    }[] = [];
    for (const item of PERMISSION_CATALOG) {
      let group = categories.find((c) => c.name === item.category);
      if (!group) {
        group = { name: item.category, items: [] };
        categories.push(group);
      }
      group.items.push(item);
    }
    return categories;
  }, []);

  const openCreateModal = () => {
    setEditingManager(null);
    setFormName("");
    setFormPhone("");
    setFormPassword("");
    setFormTitle("مدير مساعد للأمن والسلامة");
    setFormEmployeeId("");
    setFormPermissions(["dashboard", "incidents", "attendance"]);
    setIsModalOpen(true);
    setFeedback(null);
  };

  const openEditModal = (mgr: AuthUser) => {
    if (mgr.isPrimaryManager || mgr.id === "mgr-001") return;
    setEditingManager(mgr);
    setFormName(mgr.name);
    setFormPhone(mgr.phone);
    setFormPassword("");
    setFormTitle(mgr.title || "مدير مساعد للأمن والسلامة");
    setFormEmployeeId(mgr.employeeId);
    setFormPermissions(Array.isArray(mgr.permissions) ? [...mgr.permissions] : []);
    setIsModalOpen(true);
    setFeedback(null);
  };

  const togglePermission = (key: ManagerPermissionKey) => {
    setFormPermissions((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSaveManager = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isPrimary) return;

    if (!formName.trim() || !formPhone.trim()) {
      setFeedback({ type: "error", text: "يرجى إدخال اسم المدير ورقم الجوال." });
      return;
    }
    if (!editingManager && formPassword.trim().length < 6) {
      setFeedback({ type: "error", text: "يجب إدخال كلمة مرور لا تقل عن 6 خانات للمدير الجديد." });
      return;
    }
    if (editingManager && formPassword.trim().length > 0 && formPassword.trim().length < 6) {
      setFeedback({ type: "error", text: "كلمة المرور الجديدة يجب ألا تقل عن 6 خانات." });
      return;
    }

    setSubmitting(true);
    setFeedback(null);
    try {
      const url = editingManager
        ? `/api/managers/${editingManager.id}`
        : "/api/managers";
      const method = editingManager ? "PUT" : "POST";
      const payload: Record<string, unknown> = {
        name: formName.trim(),
        phone: formPhone.trim(),
        title: formTitle.trim() || "مدير مساعد للأمن والسلامة",
        permissions: formPermissions,
      };
      if (!editingManager && formEmployeeId.trim()) {
        payload.employeeId = formEmployeeId.trim();
      }
      if (formPassword.trim()) {
        payload.password = formPassword.trim();
      }

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "تعذر حفظ بيانات المدير." });
      } else {
        setFeedback({ type: "success", text: data.message || "تم حفظ التعديلات بنجاح." });
        setIsModalOpen(false);
        await fetchManagersData();
        refreshProfile();
      }
    } catch {
      setFeedback({ type: "error", text: "حدث خطأ أثناء الاتصال بالخادم." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (mgr: AuthUser) => {
    if (!user || !isPrimary || mgr.isPrimaryManager || mgr.id === "mgr-001") return;
    const nextStatus = mgr.status === "active" ? "suspended" : "active";
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/managers/${mgr.id}/status`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "فشل تحديث حالة الحساب." });
      } else {
        setFeedback({ type: "success", text: data.message });
        await fetchManagersData();
      }
    } catch {
      setFeedback({ type: "error", text: "فشل الاتصال بالخادم." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!user || !isPrimary || !confirmDeleteTarget) return;
    if (confirmDeleteTarget.isPrimaryManager || confirmDeleteTarget.id === "mgr-001") return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/managers/${confirmDeleteTarget.id}`, {
        method: "DELETE",
        headers: {
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "فشل حذف حساب المدير." });
      } else {
        setFeedback({ type: "success", text: data.message });
        setConfirmDeleteTarget(null);
        await fetchManagersData();
      }
    } catch {
      setFeedback({ type: "error", text: "فشل الاتصال بالخادم أثناء الحذف." });
    } finally {
      setSubmitting(false);
    }
  };

  const formatActionLabel = (action: ManagerAuditLogRecord["actionType"]) => {
    switch (action) {
      case "manager_created":
        return "إضافة مدير جديد";
      case "manager_permissions_updated":
        return "تعديل الصلاحيات والبيانات";
      case "manager_activated":
        return "تفعيل الحساب";
      case "manager_suspended":
        return "إيقاف الحساب";
      case "manager_deleted":
        return "حذف حساب مدير";
      case "profile_updated":
        return "تعديل الملف الشخصي للمدير";
      case "unauthorized_profile_attempt":
        return "محاولة تعديل ملف شخصي مرفوضة";
      default:
        return action;
    }
  };

  // Hard Frontend Gate: Only Primary Manager can view or operate this section
  if (!isPrimary) {
    return (
      <div className="p-6 max-w-2xl mx-auto mt-10" dir="rtl">
        <div className="bg-white dark:bg-[#081d33] border border-rose-200 dark:border-rose-500/35 rounded-2xl p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 flex items-center justify-center mx-auto border border-rose-200 dark:border-rose-500/30">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            قسم محمي — مخصص للمدير الأساسي فقط
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            لا تملك صلاحية الدخول إلى «إدارة المدراء والصلاحيات». هذا القسم متاح حصرياً لحساب المدير الأساسي للمنظومة ولا يمكن للمدراء الإضافيين أو الموظفين استخدامه.
          </p>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
            >
              العودة إلى الأقسام المتاحة
            </button>
          )}
        </div>
      </div>
    );
  }

  const activeSecondaryCount = secondaryManagers.filter((m) => m.status === "active").length;
  const suspendedSecondaryCount = secondaryManagers.filter((m) => m.status === "suspended").length;

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 transition-colors pb-20" dir="rtl">
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white rounded-2xl p-5 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="رجوع"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
            <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">
                إدارة المدراء والصلاحيات
              </h1>
              <p className="text-xs text-cyan-200/90">
                إنشاء مدراء إضافيين وتخصيص صلاحياتهم المستقلة على صفحات المنظومة وبياناتها مع حماية كاملة لحساب المدير الأساسي
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => fetchManagersData(false)}
            className="px-3.5 py-2 rounded-xl border border-white/20 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-cyan-300 ${loading ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 whitespace-nowrap cursor-pointer shadow-xs"
          >
            <UserPlus className="w-4 h-4 text-cyan-100" />
            <span>إضافة مدير جديد</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "bg-cyan-50 dark:bg-cyan-500/15 border-cyan-200 dark:border-cyan-500/40 text-[#0a2540] dark:text-cyan-200"
              : "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-700 dark:text-rose-300 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 4-Column Metric Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">المدراء الإضافيون</div>
          <div className="text-2xl font-bold text-[#0a2540] dark:text-white mt-1 font-mono tabular-nums">
            {secondaryManagers.length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">حسابات معينة من المدير الأساسي</div>
        </div>
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">الحسابات النشطة</div>
          <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-300 mt-1 font-mono tabular-nums">
            {activeSecondaryCount}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">تعمل وفق الصلاحيات المحددة</div>
        </div>
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">الحسابات الموقوفة</div>
          <div className="text-2xl font-bold text-amber-700 dark:text-amber-300 mt-1 font-mono tabular-nums">
            {suspendedSecondaryCount}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">ممنوعة مؤقتاً من الدخول</div>
        </div>
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-xl p-4 shadow-xs">
          <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">سجل الصلاحيات</div>
          <div className="text-2xl font-bold text-[#0891b2] dark:text-cyan-300 mt-1 font-mono tabular-nums">
            {auditLogs.length}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">عملية إضافة وتعديل موثقة</div>
        </div>
      </div>

      {/* Sub-Tabs & Filter Bar */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
        <div className="flex items-center gap-1 p-1 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#163d61] rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setActiveSubTab("accounts")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              activeSubTab === "accounts"
                ? "bg-[#0891b2] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            المدراء والصلاحيات
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab("audit_log")}
            className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
              activeSubTab === "audit_log"
                ? "bg-[#0891b2] text-white shadow-xs"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>سجل من أضاف ومن عدّل ({auditLogs.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالاسم أو الجوال أو التفاصيل..."
              className="pr-8 pl-3 py-2 text-xs bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 placeholder-slate-400 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 w-60"
            />
          </div>

          {activeSubTab === "accounts" ? (
            <div className="flex items-center gap-1 p-1 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#163d61] rounded-xl">
              {(["all", "active", "suspended"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    statusFilter === st
                      ? "bg-[#0891b2] text-white shadow-xs"
                      : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                  }`}
                >
                  {st === "all" ? "الكل" : st === "active" ? "النشطون" : "الموقوفون"}
                </button>
              ))}
            </div>
          ) : (
            <select
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            >
              <option value="all">جميع الإجراءات</option>
              <option value="manager_created">إضافة مدير</option>
              <option value="manager_permissions_updated">تعديل صلاحيات</option>
              <option value="manager_activated">تفعيل حساب</option>
              <option value="manager_suspended">إيقاف حساب</option>
              <option value="manager_deleted">حذف حساب</option>
            </select>
          )}
        </div>
      </div>

      {/* Sub-Tab 1: Managers Accounts & Permissions */}
      {activeSubTab === "accounts" && (
        <div className="space-y-4">
          {/* Primary Manager Protected Account Card */}
          {primaryManager && (
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] text-white border border-cyan-400/40 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300 font-bold">
                  <Lock className="w-3.5 h-3.5" />
                  <span>حساب المدير الأساسي المحمي</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{primaryManager.employeeId}</span>
                </div>
                <h2 className="text-lg font-bold text-white">{primaryManager.name}</h2>
                <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-100/85">
                  <span>{primaryManager.title}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums" dir="ltr">
                    {primaryManager.phone}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>يمتلك جميع الصلاحيات ({ALL_MANAGER_PERMISSIONS.length} من {ALL_MANAGER_PERMISSIONS.length})</span>
                </div>
              </div>
              <div className="text-xs text-cyan-100 bg-cyan-500/15 border border-cyan-400/35 rounded-xl px-4 py-2.5 shrink-0">
                محمي من الحذف أو التعديل أو الإيقاف من أي مدير إضافي
              </div>
            </div>
          )}

          {/* Secondary Managers Table / List */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#163d61] flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                قائمة المدراء الإضافيين ({filteredSecondaryManagers.length})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                تُطبق الصلاحيات على الواجهة وبيانات الخادم API معاً
              </span>
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                جاري تحميل حسابات المدراء...
              </div>
            ) : filteredSecondaryManagers.length === 0 ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                  لا يوجد مدراء إضافيون مطابقون للبحث حالياً.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  يمكنك إنشاء حساب مدير مساعد وتحديد صلاحياته المستقلة لكل قسم في المنظومة.
                </p>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5 text-cyan-100" />
                  <span>إضافة أول مدير مساعد</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-[#163d61]">
                {filteredSecondaryManagers.map((mgr) => {
                  const mgrPerms = Array.isArray(mgr.permissions) ? mgr.permissions : [];
                  const isActive = mgr.status === "active";

                  return (
                    <div
                      key={mgr.id}
                      className="p-5 hover:bg-cyan-50/30 dark:hover:bg-[#0b2540] transition-colors flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-2 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">{mgr.name}</h4>
                          <span className="text-xs text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums font-bold">
                            {mgr.employeeId}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span
                            className={`text-xs font-bold flex items-center gap-1 ${
                              isActive ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"
                            }`}
                          >
                            {isActive ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              <Ban className="w-3.5 h-3.5" />
                            )}
                            <span>{isActive ? "نشط" : "موقوف"}</span>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                          <span>{mgr.title || "مدير مساعد للأمن والسلامة"}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums" dir="ltr">
                            {mgr.phone}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            أضيف بواسطة:{" "}
                            <strong className="text-slate-800 dark:text-white">
                              {mgr.addedByName || "المدير الأساسي"}
                            </strong>
                          </span>
                          {mgr.lastModifiedByName && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                آخر تعديل صلاحيات بواسطة:{" "}
                                <strong className="text-slate-800 dark:text-white">
                                  {mgr.lastModifiedByName}
                                </strong>
                                {mgr.lastModifiedAt && (
                                  <span className="text-slate-400 font-mono tabular-nums mr-1">
                                    ({mgr.lastModifiedAt.slice(0, 10)})
                                  </span>
                                )}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                          <span className="font-semibold text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums">
                            الصلاحيات الممنوحة ({mgrPerms.length}/{ALL_MANAGER_PERMISSIONS.length}):{" "}
                          </span>
                          {mgrPerms.length === 0 ? (
                            <span className="text-rose-700 dark:text-rose-300 font-medium">
                              لا توجد صلاحيات ممنوحة (عرض مقيد بالكامل)
                            </span>
                          ) : (
                            <span>
                              {mgrPerms.map((p) => getPermissionLabel(p)).join(" / ")}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditModal(mgr)}
                          className="px-3 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] text-slate-800 dark:text-slate-100 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                          <span>تعديل الصلاحيات</span>
                        </button>

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleToggleStatus(mgr)}
                          className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            isActive
                              ? "border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100 dark:hover:bg-amber-500/25 text-amber-900 dark:text-amber-300"
                              : "border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/15 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 text-emerald-900 dark:text-emerald-300"
                          }`}
                        >
                          {isActive ? (
                            <>
                              <Ban className="w-3.5 h-3.5" />
                              <span>إيقاف الحساب</span>
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" />
                              <span>تفعيل الحساب</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmDeleteTarget(mgr)}
                          className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-800 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Sub-Tab 2: Permissions & Manager Creation Audit Log */}
      {activeSubTab === "audit_log" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-[#163d61] flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              سجل الإجراءات: من أضاف المدير ومن عدّل صلاحياته ({filteredAuditLogs.length})
            </h3>
          </div>

          {filteredAuditLogs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500 dark:text-slate-400">
              لا توجد عمليات مسجلة في سجل الصلاحيات حتى الآن.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0a2540] dark:bg-[#06182c] border-b border-cyan-500/30 text-white">
                    <th className="py-3 px-4 font-bold whitespace-nowrap">التاريخ والوقت</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">نوع الإجراء</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">المدير المستهدف</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">من أضافه</th>
                    <th className="py-3 px-4 font-bold whitespace-nowrap">من نفّذ / عدّل</th>
                    <th className="py-3 px-4 font-bold">التفاصيل والصلاحيات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-[#163d61]">
                  {filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors">
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {log.date} · {log.time}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatActionLabel(log.actionType)}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-900 dark:text-white">{log.targetManagerName}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                          {log.targetManagerEmployeeId} · {log.targetManagerPhone}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {log.addedByName || "—"}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                        {log.actorName}
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300 leading-relaxed min-w-[260px]">
                        <div>{log.details}</div>
                        {Array.isArray(log.newPermissions) && log.actionType !== "manager_deleted" && (
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                            الصلاحيات ({log.newPermissions.length}):{" "}
                            {log.newPermissions.length > 0
                              ? log.newPermissions.map((p) => getPermissionLabel(p)).join(" / ")
                              : "بدون صلاحيات"}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Modal: Create / Edit Manager & Permissions */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !submitting && setIsModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 brand-header-bg border-b-2 border-cyan-400/50 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-cyan-300" />
                <div>
                  <h3 className="text-sm font-bold">
                    {editingManager
                      ? `تعديل صلاحيات وبيانات المدير: ${editingManager.name}`
                      : "إضافة مدير إضافي وتحديد صلاحياته"}
                  </h3>
                  <p className="text-[11px] text-cyan-200/90">
                    حدد البيانات الأساسية ومصفوفة الصلاحيات المسموح بها لهذا الحساب
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveManager} className="overflow-y-auto p-6 space-y-6">
              {/* Basic Account Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    اسم المدير الكامل *
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="مثال: عبد الله السبيعي"
                    className="w-full px-3 py-2 text-xs bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    رقم الجوال للدخول *
                  </label>
                  <input
                    type="tel"
                    required
                    dir="ltr"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="05XXXXXXXX"
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 text-right"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    {editingManager ? "كلمة مرور جديدة (اختياري)" : "كلمة المرور * (6 خانات فأكثر)"}
                  </label>
                  <input
                    type="password"
                    required={!editingManager}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={editingManager ? "اتركه فارغاً للإبقاء على الحالية" : "••••••"}
                    className="w-full px-3 py-2 text-xs bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                    المسمى الوظيفي
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="مدير مساعد للأمن والسلامة"
                    className="w-full px-3 py-2 text-xs bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>

                {!editingManager && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      الرقم الوظيفي (اختياري)
                    </label>
                    <input
                      type="text"
                      value={formEmployeeId}
                      onChange={(e) => setFormEmployeeId(e.target.value)}
                      placeholder="يُنشأ تلقائياً مثل MGR-102"
                      className="w-full px-3 py-2 text-xs font-mono bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                    />
                  </div>
                )}
              </div>

              {/* Presets & Bulk Selection */}
              <div className="border-t border-slate-200 dark:border-[#163d61] pt-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      تحديد الصلاحيات المستقلة ({formPermissions.length} من {ALL_MANAGER_PERMISSIONS.length})
                    </h4>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      يمنع الخادم والنظام وصول المدير إلى أي صفحة أو بيانات غير محددة أدناه
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setFormPermissions([...ALL_MANAGER_PERMISSIONS])}
                      className="px-3 py-1.5 rounded-lg bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer"
                    >
                      تحديد الكل
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormPermissions([])}
                      className="px-3 py-1.5 rounded-lg bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 text-xs font-semibold cursor-pointer"
                    >
                      إلغاء الكل
                    </button>
                  </div>
                </div>

                {/* Preset Templates */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {PERMISSION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setFormPermissions([...preset.permissions])}
                      className="p-2.5 rounded-xl border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] dark:hover:border-cyan-400 bg-[#f7fbfe] dark:bg-[#0b2540] hover:bg-cyan-50/60 dark:hover:bg-[#123960] text-right transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-bold text-slate-900 dark:text-white">{preset.label}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {preset.description}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Grouped Permissions Matrix */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {groupedCatalog.map((group) => (
                  <div key={group.name} className="space-y-2.5">
                    <h5 className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 border-b border-slate-200 dark:border-[#163d61] pb-1.5">
                      {group.name}
                    </h5>
                    <div className="space-y-2">
                      {group.items.map((perm) => {
                        const checked = formPermissions.includes(perm.key);
                        return (
                          <button
                            key={perm.key}
                            type="button"
                            onClick={() => togglePermission(perm.key)}
                            className={`w-full text-right p-2.5 rounded-xl border transition-colors flex items-start gap-2.5 cursor-pointer ${
                              checked
                                ? "bg-cyan-50/70 dark:bg-cyan-500/15 border-[#0891b2] dark:border-cyan-400 text-slate-900 dark:text-white"
                                : "bg-white dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468] hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            <div
                              className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 mt-0.5 ${
                                checked
                                  ? "bg-[#0891b2] border-[#0891b2] text-white"
                                  : "bg-white dark:bg-[#0b2540] border-slate-300 dark:border-[#184468]"
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </div>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
                                <span>{perm.label}</span>
                                {perm.key === "branding" && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[10px] font-bold">
                                    صلاحية حساسة
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                                {perm.description}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {/* Footer Actions */}
              <div className="pt-4 border-t border-slate-200 dark:border-[#163d61] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#0b2540] hover:bg-slate-50 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-xl brand-primary-btn text-xs font-bold disabled:opacity-60 cursor-pointer shadow-xs"
                >
                  {submitting
                    ? "جاري الحفظ..."
                    : editingManager
                    ? "حفظ الصلاحيات والتعديلات"
                    : "إنشاء الحساب وتفعيل الصلاحيات"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Confirm Permanent Delete */}
      {confirmDeleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !submitting && setConfirmDeleteTarget(null)}
        >
          <div
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-rose-500/40 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
            dir="rtl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  تأكيد حذف حساب المدير الإضافي
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  سيتم إلغاء وصول الحساب وتسجيل الحذف في سجل الصلاحيات
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
              هل أنت متأكد من حذف حساب المدير{" "}
              <strong>{confirmDeleteTarget.name}</strong> ({confirmDeleteTarget.phone}) بشكل نهائي؟
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#0b2540] hover:bg-slate-50 dark:hover:bg-[#123960] text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                {submitting ? "جاري الحذف..." : "تأكيد الحذف النهائي"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
