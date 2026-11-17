import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowUp,
  CalendarClock,
  CheckCircle2,
  Clock,
  Code2,
  Database,
  Download,
  FileCode2,
  FileJson,
  FolderPlus,
  GitBranch,
  Globe,
  HardDrive,
  History,
  KeyRound,
  Layers,
  Lock,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import {
  AppVersionChannel,
  AppVersionRecord,
  AppVersionStatus,
  AutoBackupConfig,
  DatabaseBackupRecord,
  DynamicFieldDefinition,
  DynamicFieldType,
  DynamicModuleDefinition,
  DynamicModuleIcon,
  DynamicModulePermissions,
  DynamicRole,
  DynamicSidebarPlacement,
  OwnerChangeCategory,
  OwnerChangeLogEntry,
  OwnerDashboardOverview,
  OwnerSecurityLogRecord,
  OwnerUnifiedActivityItem,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { useSyncRefresh } from "../utils/syncBus";

type OwnerSubTab =
  | "overview"
  | "builder"
  | "changelogs"
  | "versions"
  | "backups"
  | "activities"
  | "security";

const DYNAMIC_FIELD_TYPE_LABELS: Record<DynamicFieldType, string> = {
  text: "نص قصير",
  textarea: "نص متعدد الأسطر",
  number: "رقم",
  date: "تاريخ",
  time: "وقت",
  select: "قائمة خيارات محددة",
  boolean: "نعم / لا (خيار ثنائي)",
  employee_select: "اختيار موظف من النظام",
};

const DYNAMIC_PLACEMENT_LABELS: Record<DynamicSidebarPlacement, string> = {
  custom: "أقسام النظام المخصصة (مجموعة مستقلة)",
  operations: "التشغيل والحضور",
  safety: "الأمن والسلامة",
  leadership: "القيادة والإدارة",
  intelligence: "التطوير والذكاء",
};

const DYNAMIC_ICON_OPTIONS: { value: DynamicModuleIcon; label: string }[] = [
  { value: "Layers", label: "طبقات / مخصص" },
  { value: "ClipboardList", label: "قائمة فحص" },
  { value: "FileText", label: "نموذج / سجل" },
  { value: "Shield", label: "أمن وحماية" },
  { value: "CheckSquare", label: "مهام واعتماد" },
  { value: "Database", label: "بيانات وأرشيف" },
  { value: "AlertTriangle", label: "تنبيهات وملاحظات" },
  { value: "Users", label: "شؤون الأفراد" },
  { value: "Clock", label: "أوقات ومناوبات" },
  { value: "FolderPlus", label: "مجلد إضافة" },
];

const DYNAMIC_ROLE_LABELS: Record<DynamicRole, string> = {
  owner: "المالك",
  manager: "المدراء والمشرفون",
  employee: "الموظفون",
};

function createEmptyField(order: number): DynamicFieldDefinition {
  return {
    id: `fld-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    key: `field_${order + 1}`,
    label: "",
    type: "text",
    required: false,
    placeholder: "",
    options: [],
    showInTable: true,
    order,
  };
}

const CATEGORY_LABELS: Record<OwnerChangeCategory, string> = {
  feature: "إضافة ميزة جديدة",
  enhancement: "تحسين وظيفي",
  bugfix: "إصلاح خطأ برمجي",
  security: "تحديث أمني",
  database: "قاعدة البيانات",
  ui: "واجهة المستخدم",
  api: "واجهات البرمجة API",
};

const CHANNEL_LABELS: Record<AppVersionChannel, string> = {
  production: "تشغيلي معتمد (Production)",
  staging: "اختباري (Staging)",
  hotfix: "تصحيح عاجل (Hotfix)",
  beta: "تجريبي (Beta)",
};

const VERSION_STATUS_LABELS: Record<AppVersionStatus, string> = {
  active: "نشط حالياً",
  archived: "مؤرشف",
  planned: "مجدول",
};

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function getSeverityBadgeClasses(sev: "info" | "success" | "warning" | "critical"): string {
  switch (sev) {
    case "success":
      return "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30";
    case "warning":
      return "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30";
    case "critical":
      return "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-500/30";
    default:
      return "bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 border-cyan-200 dark:border-cyan-500/30";
  }
}

export const OwnerCenterView: React.FC = () => {
  const { user, syncOwnerSession } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState<OwnerSubTab>("overview");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Data states
  const [overview, setOverview] = useState<OwnerDashboardOverview | null>(null);
  const [changelogs, setChangelogs] = useState<OwnerChangeLogEntry[]>([]);
  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [backups, setBackups] = useState<DatabaseBackupRecord[]>([]);
  const [dynamicModules, setDynamicModules] = useState<DynamicModuleDefinition[]>([]);
  const [activities, setActivities] = useState<OwnerUnifiedActivityItem[]>([]);
  const [securityLogs, setSecurityLogs] = useState<OwnerSecurityLogRecord[]>([]);

  // Feedback
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Automated Daily Backup Config State
  const [autoBackupCfg, setAutoBackupCfg] = useState<AutoBackupConfig>({
    enabled: true,
    intervalHours: 24,
    preferredTime: "03:00",
    retentionCount: 14,
    lastRunDate: null,
    lastRunAt: null,
    lastBackupCode: null,
    nextDueAt: null,
  });
  const [savingAutoBackup, setSavingAutoBackup] = useState(false);
  const [runningDailyNow, setRunningDailyNow] = useState(false);

  // Instant Rollback & Live Publish State
  const [publishingVersionId, setPublishingVersionId] = useState<string | null>(null);
  const [confirmRollbackTarget, setConfirmRollbackTarget] = useState<{
    id: string;
    version: string;
    title: string;
    isPreviousShortcut?: boolean;
  } | null>(null);
  const [rollbackIncludeDb, setRollbackIncludeDb] = useState(false);
  const [rollingBack, setRollingBack] = useState(false);

  // No-Code Dynamic App Builder State
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [modTitle, setModTitle] = useState("");
  const [modDescription, setModDescription] = useState("");
  const [modIcon, setModIcon] = useState<DynamicModuleIcon>("Layers");
  const [modPlacement, setModPlacement] = useState<DynamicSidebarPlacement>("custom");
  const [modOrder, setModOrder] = useState<number>(0);
  const [modEnabled, setModEnabled] = useState<boolean>(true);
  const [modPermissions, setModPermissions] = useState<DynamicModulePermissions>({
    visibleToRoles: ["owner", "manager", "employee"],
    primaryManagerOnly: false,
    allowCreateRoles: ["owner", "manager"],
    allowEditRoles: ["owner", "manager"],
    allowDeleteRoles: ["owner"],
    employeeScope: "all_records",
  });
  const [modFields, setModFields] = useState<DynamicFieldDefinition[]>([createEmptyField(0)]);
  const [savingModule, setSavingModule] = useState(false);
  const [confirmDeleteModule, setConfirmDeleteModule] = useState<DynamicModuleDefinition | null>(null);
  const [deletingModule, setDeletingModule] = useState(false);

  // Changelog Modal & Filter State
  const [changelogSearch, setChangelogSearch] = useState("");
  const [changelogCategoryFilter, setChangelogCategoryFilter] = useState<string>("all");
  const [isChangelogModalOpen, setIsChangelogModalOpen] = useState(false);
  const [editingChangelog, setEditingChangelog] = useState<OwnerChangeLogEntry | null>(null);
  const [chgTitle, setChgTitle] = useState("");
  const [chgCategory, setChgCategory] = useState<OwnerChangeCategory>("feature");
  const [chgDescription, setChgDescription] = useState("");
  const [chgModules, setChgModules] = useState("");
  const [chgVersionTag, setChgVersionTag] = useState("");
  const [chgExecutor, setChgExecutor] = useState(user?.name || "مالك المنظومة");
  const [savingChangelog, setSavingChangelog] = useState(false);

  // Version Modal State
  const [isVersionModalOpen, setIsVersionModalOpen] = useState(false);
  const [verNumber, setVerNumber] = useState("");
  const [verTitle, setVerTitle] = useState("");
  const [verChannel, setVerChannel] = useState<AppVersionChannel>("production");
  const [verStatus, setVerStatus] = useState<AppVersionStatus>("active");
  const [verNotes, setVerNotes] = useState("");
  const [verExecutor, setVerExecutor] = useState(user?.name || "مالك المنظومة");
  const [savingVersion, setSavingVersion] = useState(false);

  // Backup Create & Restore Confirmation State
  const [backupLabel, setBackupLabel] = useState("");
  const [backupNote, setBackupNote] = useState("");
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [confirmRestoreBackup, setConfirmRestoreBackup] = useState<DatabaseBackupRecord | null>(null);
  const [confirmDeleteBackup, setConfirmDeleteBackup] = useState<DatabaseBackupRecord | null>(null);
  const [confirmUploadRestore, setConfirmUploadRestore] = useState<{
    fileName: string;
    snapshot: any;
    usersCount: number;
    attendanceCount: number;
  } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  // Unified Activities Filters
  const [actSearch, setActSearch] = useState("");
  const [actCategory, setActCategory] = useState("all");
  const [actSeverity, setActSeverity] = useState("all");
  const [actFromDate, setActFromDate] = useState("");
  const [actToDate, setActToDate] = useState("");

  // Owner Security & Profile State
  const [ownerName, setOwnerName] = useState(user?.name || "");
  const [ownerPhone, setOwnerPhone] = useState(user?.phone || "");
  const [ownerEmail, setOwnerEmail] = useState(user?.email || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingSecurity, setSavingSecurity] = useState(false);

  useEffect(() => {
    if (user) {
      setOwnerName(user.name || "");
      setOwnerPhone(user.phone || "");
      setOwnerEmail(user.email || "");
      setChgExecutor((prev) => prev || user.name || "مالك المنظومة");
      setVerExecutor((prev) => prev || user.name || "مالك المنظومة");
    }
  }, [user]);

  const showToast = useCallback((type: "success" | "error", text: string) => {
    setFeedback({ type, text });
  }, []);

  const loadAllOwnerData = useCallback(async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const [dashRes, chgRes, verRes, bkpRes, dynRes, actRes, secRes] = await Promise.all([
        fetch("/api/owner/dashboard", { cache: "no-store" }),
        fetch("/api/owner/changelogs", { cache: "no-store" }),
        fetch("/api/owner/versions", { cache: "no-store" }),
        fetch("/api/owner/backups", { cache: "no-store" }),
        fetch("/api/owner/dynamic-modules", { cache: "no-store" }),
        fetch("/api/owner/activities?limit=350", { cache: "no-store" }),
        fetch("/api/owner/security", { cache: "no-store" }),
      ]);

      if (dashRes.ok) {
        const d = await safeReadJson<any>(dashRes, {});
        setOverview(d);
        if (d.autoBackupConfig) {
          setAutoBackupCfg(d.autoBackupConfig);
        }
      }
      if (chgRes.ok) {
        const c = await safeReadJson<any>(chgRes, {});
        setChangelogs(Array.isArray(c.changelogs) ? c.changelogs : []);
      }
      if (verRes.ok) {
        const v = await safeReadJson<any>(verRes, {});
        setVersions(Array.isArray(v.versions) ? v.versions : []);
      }
      if (bkpRes.ok) {
        const b = await safeReadJson<any>(bkpRes, {});
        setBackups(Array.isArray(b.backups) ? b.backups : []);
        if (b.autoBackupConfig) {
          setAutoBackupCfg(b.autoBackupConfig);
        }
      }
      if (dynRes.ok) {
        const dyn = await safeReadJson<any>(dynRes, {});
        setDynamicModules(Array.isArray(dyn.modules) ? dyn.modules : []);
      }
      if (actRes.ok) {
        const a = await safeReadJson<any>(actRes, {});
        setActivities(Array.isArray(a.activities) ? a.activities : []);
      }
      if (secRes.ok) {
        const s = await safeReadJson<any>(secRes, {});
        setSecurityLogs(Array.isArray(s.securityLogs) ? s.securityLogs : []);
      }
    } catch {
      showToast("error", "تعذر تحميل بيانات مركز المالك من الخادم.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadAllOwnerData(false);
  }, [loadAllOwnerData]);

  useSyncRefresh(
    ["dynamic_modules", "settings", "*"],
    () => {
      void loadAllOwnerData(true);
    },
    true
  );

  // Filtered Changelogs
  const filteredChangelogs = useMemo(() => {
    const q = changelogSearch.trim().toLowerCase();
    return changelogs.filter((c) => {
      if (changelogCategoryFilter !== "all" && c.category !== changelogCategoryFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.executedByName.toLowerCase().includes(q) ||
        (c.versionTag || "").toLowerCase().includes(q) ||
        c.affectedModules.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [changelogs, changelogSearch, changelogCategoryFilter]);

  // Filtered Unified Activities
  const filteredActivities = useMemo(() => {
    const q = actSearch.trim().toLowerCase();
    return activities.filter((a) => {
      if (actCategory !== "all" && a.sourceCategory !== actCategory) return false;
      if (actSeverity !== "all" && a.severity !== actSeverity) return false;
      if (actFromDate && a.date < actFromDate) return false;
      if (actToDate && a.date > actToDate) return false;
      if (!q) return true;
      return (
        a.summary.toLowerCase().includes(q) ||
        a.actorName.toLowerCase().includes(q) ||
        a.sourceLabel.toLowerCase().includes(q) ||
        a.actionType.toLowerCase().includes(q)
      );
    });
  }, [activities, actSearch, actCategory, actSeverity, actFromDate, actToDate]);

  // Changelog Handlers
  const openAddChangelog = () => {
    setEditingChangelog(null);
    setChgTitle("");
    setChgCategory("feature");
    setChgDescription("");
    setChgModules("");
    setChgVersionTag(overview?.activeVersion?.version || "v1.0.0");
    setChgExecutor(user?.name || "مالك المنظومة");
    setIsChangelogModalOpen(true);
  };

  const openEditChangelog = (entry: OwnerChangeLogEntry) => {
    setEditingChangelog(entry);
    setChgTitle(entry.title);
    setChgCategory(entry.category);
    setChgDescription(entry.description);
    setChgModules(entry.affectedModules.join(", "));
    setChgVersionTag(entry.versionTag || "");
    setChgExecutor(entry.executedByName);
    setIsChangelogModalOpen(true);
  };

  const handleSaveChangelog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingChangelog(true);
    setFeedback(null);
    try {
      const endpoint = editingChangelog
        ? `/api/owner/changelogs/${encodeURIComponent(editingChangelog.id)}`
        : "/api/owner/changelogs";
      const method = editingChangelog ? "PUT" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: chgTitle,
          category: chgCategory,
          description: chgDescription,
          affectedModules: chgModules,
          versionTag: chgVersionTag || null,
          executedByName: chgExecutor,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حفظ التعديل البرمجي.");
        return;
      }
      setIsChangelogModalOpen(false);
      showToast("success", data.message || "تم حفظ التعديل البرمجي بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم.");
    } finally {
      setSavingChangelog(false);
    }
  };

  const handleDeleteChangelog = async (id: string) => {
    try {
      const res = await fetch(`/api/owner/changelogs/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حذف السجل.");
        return;
      }
      showToast("success", data.message || "تم حذف السجل.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  // Version Handlers
  const openNewVersionModal = () => {
    setVerNumber("");
    setVerTitle("");
    setVerChannel("production");
    setVerStatus("active");
    setVerNotes("");
    setVerExecutor(user?.name || "مالك المنظومة");
    setIsVersionModalOpen(true);
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVersion(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          version: verNumber,
          title: verTitle,
          channel: verChannel,
          status: verStatus,
          releaseNotes: verNotes,
          releasedByName: verExecutor,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر إصدار النسخة.");
        return;
      }
      setIsVersionModalOpen(false);
      showToast("success", data.message || "تم إصدار النسخة الجديدة بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء الاتصال بالخادم.");
    } finally {
      setSavingVersion(false);
    }
  };

  const handleChangeVersionStatus = async (id: string, status: AppVersionStatus) => {
    try {
      const res = await fetch(`/api/owner/versions/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تحديث حالة الإصدار."));
        return;
      }
      showToast("success", data.message || "تم تحديث حالة الإصدار.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handlePublishVersionLive = async (verId: string) => {
    setPublishingVersionId(verId);
    setFeedback(null);
    try {
      const res = await fetch(`/api/owner/versions/${encodeURIComponent(verId)}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ applySnapshot: true }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر نشر الإصدار على نفس الرابط."));
        return;
      }
      showToast(
        "success",
        data.message || "تم نشر وتحديث التطبيق لجميع المستخدمين مع بقاء الرابط ثابتاً."
      );
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setPublishingVersionId(null);
    }
  };

  const handleConfirmRollback = async () => {
    if (!confirmRollbackTarget) return;
    setRollingBack(true);
    setFeedback(null);
    try {
      const endpoint = confirmRollbackTarget.isPreviousShortcut
        ? "/api/owner/versions/rollback-previous"
        : `/api/owner/versions/${encodeURIComponent(confirmRollbackTarget.id)}/rollback`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ restoreDatabaseBackup: rollbackIncludeDb }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تنفيذ الاستعادة الفورية."));
        return;
      }
      setConfirmRollbackTarget(null);
      setRollbackIncludeDb(false);
      showToast("success", data.message || "تمت الاستعادة الفورية للإصدار بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الاستعادة الفورية.");
    } finally {
      setRollingBack(false);
    }
  };

  // Auto-Backup Handlers
  const handleSaveAutoBackupSchedule = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingAutoBackup(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups/schedule", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: autoBackupCfg.enabled,
          retentionCount: autoBackupCfg.retentionCount,
          intervalHours: autoBackupCfg.intervalHours,
          preferredTime: autoBackupCfg.preferredTime,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حفظ جدولة النسخ اليومي."));
        return;
      }
      if (data.autoBackupConfig) setAutoBackupCfg(data.autoBackupConfig);
      showToast("success", data.message || "تم حفظ إعدادات النسخ الاحتياطي التلقائي اليومي.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingAutoBackup(false);
    }
  };

  const handleRunDailyBackupNow = async () => {
    setRunningDailyNow(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups/run-daily-now", { method: "POST" });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تنفيذ النسخ اليومي الآن."));
        return;
      }
      if (data.autoBackupConfig) setAutoBackupCfg(data.autoBackupConfig);
      showToast("success", data.message || "تم تنفيذ وحفظ النسخة الاحتياطية اليومية.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setRunningDailyNow(false);
    }
  };

  // No-Code Dynamic App Builder Handlers
  const resetBuilderForm = () => {
    setEditingModuleId(null);
    setModTitle("");
    setModDescription("");
    setModIcon("Layers");
    setModPlacement("custom");
    setModOrder(dynamicModules.length);
    setModEnabled(true);
    setModPermissions({
      visibleToRoles: ["owner", "manager", "employee"],
      primaryManagerOnly: false,
      allowCreateRoles: ["owner", "manager"],
      allowEditRoles: ["owner", "manager"],
      allowDeleteRoles: ["owner"],
      employeeScope: "all_records",
    });
    setModFields([createEmptyField(0)]);
  };

  const loadModuleIntoBuilder = (mod: DynamicModuleDefinition) => {
    setEditingModuleId(mod.id);
    setModTitle(mod.title);
    setModDescription(mod.description || "");
    setModIcon(mod.icon || "Layers");
    setModPlacement(mod.sidebarPlacement || "custom");
    setModOrder(mod.order ?? 0);
    setModEnabled(Boolean(mod.enabled));
    setModPermissions({
      visibleToRoles: [...(mod.permissions?.visibleToRoles || ["owner"])],
      primaryManagerOnly: Boolean(mod.permissions?.primaryManagerOnly),
      allowCreateRoles: [...(mod.permissions?.allowCreateRoles || ["owner"])],
      allowEditRoles: [...(mod.permissions?.allowEditRoles || ["owner"])],
      allowDeleteRoles: [...(mod.permissions?.allowDeleteRoles || ["owner"])],
      employeeScope: mod.permissions?.employeeScope || "all_records",
    });
    setModFields(
      (mod.fields || []).length > 0
        ? mod.fields.map((f, idx) => ({ ...f, order: idx, options: [...(f.options || [])] }))
        : [createEmptyField(0)]
    );
  };

  const togglePermissionRole = (
    permKey: "visibleToRoles" | "allowCreateRoles" | "allowEditRoles" | "allowDeleteRoles",
    role: DynamicRole
  ) => {
    setModPermissions((prev) => {
      const current = new Set(prev[permKey] || []);
      if (current.has(role)) {
        current.delete(role);
      } else {
        current.add(role);
      }
      const next = { ...prev, [permKey]: Array.from(current) as DynamicRole[] };
      // If unchecking visibleToRoles, also remove from create/edit/delete for clarity
      if (permKey === "visibleToRoles" && !current.has(role)) {
        next.allowCreateRoles = next.allowCreateRoles.filter((r) => r !== role);
        next.allowEditRoles = next.allowEditRoles.filter((r) => r !== role);
        next.allowDeleteRoles = next.allowDeleteRoles.filter((r) => r !== role);
      }
      // If granting create/edit/delete, automatically make visible
      if (permKey !== "visibleToRoles" && current.has(role)) {
        const vis = new Set(next.visibleToRoles || []);
        vis.add(role);
        next.visibleToRoles = Array.from(vis) as DynamicRole[];
      }
      return next;
    });
  };

  const applyPermissionPreset = (preset: "owner_only" | "primary_mgr" | "managers" | "all") => {
    if (preset === "owner_only") {
      setModPermissions({
        visibleToRoles: ["owner"],
        primaryManagerOnly: false,
        allowCreateRoles: ["owner"],
        allowEditRoles: ["owner"],
        allowDeleteRoles: ["owner"],
        employeeScope: "all_records",
      });
    } else if (preset === "primary_mgr") {
      setModPermissions({
        visibleToRoles: ["owner", "manager"],
        primaryManagerOnly: true,
        allowCreateRoles: ["owner", "manager"],
        allowEditRoles: ["owner", "manager"],
        allowDeleteRoles: ["owner"],
        employeeScope: "all_records",
      });
    } else if (preset === "managers") {
      setModPermissions({
        visibleToRoles: ["owner", "manager"],
        primaryManagerOnly: false,
        allowCreateRoles: ["owner", "manager"],
        allowEditRoles: ["owner", "manager"],
        allowDeleteRoles: ["owner", "manager"],
        employeeScope: "all_records",
      });
    } else {
      setModPermissions({
        visibleToRoles: ["owner", "manager", "employee"],
        primaryManagerOnly: false,
        allowCreateRoles: ["owner", "manager", "employee"],
        allowEditRoles: ["owner", "manager"],
        allowDeleteRoles: ["owner"],
        employeeScope: "all_records",
      });
    }
  };

  const handleSaveDynamicModule = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingModule(true);
    setFeedback(null);
    try {
      const endpoint = editingModuleId
        ? `/api/owner/dynamic-modules/${encodeURIComponent(editingModuleId)}`
        : "/api/owner/dynamic-modules";
      const method = editingModuleId ? "PUT" : "POST";

      const payload = {
        title: modTitle,
        description: modDescription,
        icon: modIcon,
        sidebarPlacement: modPlacement,
        order: modOrder,
        enabled: modEnabled,
        permissions: modPermissions,
        fields: modFields.map((f, idx) => ({ ...f, order: idx })),
      };

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حفظ القسم الديناميكي."));
        return;
      }

      showToast(
        "success",
        data.message || "تم حفظ القسم الديناميكي ومزامنته للمستخدمين المصرح لهم على نفس الرابط."
      );
      resetBuilderForm();
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء حفظ القسم.");
    } finally {
      setSavingModule(false);
    }
  };

  const handleToggleModuleEnabled = async (mod: DynamicModuleDefinition) => {
    try {
      const res = await fetch(`/api/owner/dynamic-modules/${encodeURIComponent(mod.id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...mod, enabled: !mod.enabled }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر تغيير حالة القسم."));
        return;
      }
      showToast("success", `تم ${!mod.enabled ? "تفعيل" : "إيقاف"} القسم "${mod.title}" ومزامنته فوراً.`);
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleConfirmDeleteModule = async () => {
    if (!confirmDeleteModule) return;
    setDeletingModule(true);
    try {
      const res = await fetch(
        `/api/owner/dynamic-modules/${encodeURIComponent(confirmDeleteModule.id)}`,
        { method: "DELETE" }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        showToast("error", extractApiErrorMessage(res, data, "تعذر حذف القسم."));
        return;
      }
      if (editingModuleId === confirmDeleteModule.id) {
        resetBuilderForm();
      }
      setConfirmDeleteModule(null);
      showToast("success", data.message || "تم حذف القسم المخصص وسجلاته.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setDeletingModule(false);
    }
  };

  // Backup Handlers
  const handleCreateBackup = async (customLabel?: string) => {
    setCreatingBackup(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: customLabel || backupLabel || undefined,
          note: backupNote || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر إنشاء النسخة الاحتياطية.");
        return;
      }
      setBackupLabel("");
      setBackupNote("");
      showToast("success", data.message || "تم إنشاء النسخة الاحتياطية بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء النسخ الاحتياطي.");
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackup = async (bkp: DatabaseBackupRecord) => {
    try {
      const res = await fetch(`/api/owner/backups/${encodeURIComponent(bkp.id)}/download`);
      if (!res.ok) {
        showToast("error", "تعذر تنزيل ملف النسخة الاحتياطية.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `raseen-${bkp.code}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("success", `تم تنزيل النسخة الاحتياطية [${bkp.code}].`);
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء تنزيل الملف.");
    }
  };

  const handleConfirmRestoreServerBackup = async () => {
    if (!confirmRestoreBackup) return;
    setRestoring(true);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/owner/backups/${encodeURIComponent(confirmRestoreBackup.id)}/restore`,
        { method: "POST" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "فشلت عملية الاستعادة.");
        return;
      }
      setConfirmRestoreBackup(null);
      showToast("success", data.message || "تمت استعادة النسخة الاحتياطية بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم أثناء الاستعادة.");
    } finally {
      setRestoring(false);
    }
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.users) || !parsed.settings) {
        showToast("error", "الملف المختار لا يطابق بنية قاعدة بيانات رَصِين المعتمدة.");
        return;
      }
      setConfirmUploadRestore({
        fileName: file.name,
        snapshot: parsed,
        usersCount: parsed.users.filter((u: any) => u.role !== "owner").length,
        attendanceCount: Array.isArray(parsed.attendance) ? parsed.attendance.length : 0,
      });
    } catch {
      showToast("error", "تعذر قراءة الملف. يرجى اختيار ملف JSON صالح للنسخة الاحتياطية.");
    }
  };

  const handleExecuteUploadRestore = async () => {
    if (!confirmUploadRestore) return;
    setRestoring(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/owner/backups/import-restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: confirmUploadRestore.fileName,
          snapshot: confirmUploadRestore.snapshot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر استيراد النسخة الاحتياطية.");
        return;
      }
      setConfirmUploadRestore(null);
      showToast("success", data.message || "تمت استعادة قاعدة البيانات من الملف بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "حدث خطأ أثناء رفع النسخة الاحتياطية.");
    } finally {
      setRestoring(false);
    }
  };

  const handleConfirmDeleteBackup = async () => {
    if (!confirmDeleteBackup) return;
    try {
      const res = await fetch(
        `/api/owner/backups/${encodeURIComponent(confirmDeleteBackup.id)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حذف النسخة الاحتياطية.");
        return;
      }
      setConfirmDeleteBackup(null);
      showToast("success", data.message || "تم حذف النسخة الاحتياطية.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    }
  };

  // Export Unified Activities CSV
  const handleExportActivitiesCsv = () => {
    const header = ["التاريخ", "الوقت", "القسم", "نوع الحدث", "المنفذ", "الدور", "الخطورة", "التفاصيل"];
    const rows = filteredActivities.map((a) => [
      a.date,
      a.time,
      a.sourceLabel,
      a.actionType,
      a.actorName,
      a.actorRole,
      a.severity,
      a.summary.replace(/"/g, '""'),
    ]);
    const csv =
      "\uFEFF" +
      [header.join(","), ...rows.map((r) => r.map((v) => `"${v}"`).join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `raseen-owner-activities-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  // Update Owner Security & Profile
  const handleSaveOwnerSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword && newPassword !== confirmNewPassword) {
      showToast("error", "كلمة المرور الجديدة وتأكيدها غير متطابقتين.");
      return;
    }
    setSavingSecurity(true);
    try {
      const res = await fetch("/api/owner/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: ownerName,
          phone: ownerPhone,
          email: ownerEmail,
          currentPassword: newPassword ? currentPassword : undefined,
          newPassword: newPassword || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast("error", data.error || "تعذر حفظ إعدادات حساب المالك.");
        return;
      }
      if (data.user) {
        syncOwnerSession(data.user, data.ownerToken);
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      showToast("success", data.message || "تم تحديث بيانات وأمان المالك بنجاح.");
      await loadAllOwnerData(true);
    } catch {
      showToast("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingSecurity(false);
    }
  };

  const navTabs: { id: OwnerSubTab; label: string; icon: React.ElementType; badge?: number }[] = [
    { id: "overview", label: "لوحة المالك", icon: ShieldCheck },
    { id: "builder", label: "منشئ خانات التطبيق", icon: FolderPlus, badge: dynamicModules.length },
    { id: "versions", label: "التحديث والاستعادة", icon: GitBranch, badge: versions.length },
    { id: "backups", label: "النسخ الاحتياطي التلقائي", icon: Database, badge: backups.length },
    { id: "changelogs", label: "التعديلات البرمجية", icon: Code2, badge: changelogs.length },
    { id: "activities", label: "السجل الشامل للأنشطة", icon: Activity, badge: activities.length },
    { id: "security", label: "حماية وأمان المالك", icon: KeyRound },
  ];

  return (
    <div dir="rtl" className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Top Executive Bar */}
      <header className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#0891b2] dark:text-cyan-300">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0a2540] text-white border border-cyan-500/40">
              <Lock className="w-3 h-3 text-cyan-300" />
              <span>مركز المالك الحصري</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
              <Globe className="w-3 h-3" />
              <span>رابط ثابت وموحد لجميع المستخدمين</span>
            </span>
            <span className="font-mono tabular-nums">
              {overview?.activeVersion?.version || "v1.0.0"}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-black text-[#0a2540] dark:text-white tracking-tight">
            مركز المالك — التحديث الفوري، النسخ التلقائي، ومنشئ التطبيق الديناميكي
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            تحديث ونشر مباشر دون تغيير الرابط، استعادة فورية للإصدار السابق، نسخ احتياطي يومي آلي، وبناء أقسام وخانات مرتبطة بقاعدة البيانات.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => loadAllOwnerData(true)}
            disabled={refreshing}
            className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-slate-200 flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#0891b2] ${refreshing ? "animate-spin" : ""}`} />
            <span>تحديث</span>
          </button>

          {overview?.previousRollbackCandidate && (
            <button
              type="button"
              onClick={() => {
                setRollbackIncludeDb(false);
                setConfirmRollbackTarget({
                  id: overview.previousRollbackCandidate!.id,
                  version: overview.previousRollbackCandidate!.version,
                  title: overview.previousRollbackCandidate!.title,
                  isPreviousShortcut: true,
                });
              }}
              className="h-9 px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة فورية ({overview.previousRollbackCandidate.version})</span>
            </button>
          )}

          {overview?.activeVersion && (
            <button
              type="button"
              onClick={() => handlePublishVersionLive(overview.activeVersion!.id)}
              disabled={publishingVersionId === overview.activeVersion.id}
              className="h-9 px-3.5 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/35 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-60"
            >
              <Rocket className="w-3.5 h-3.5 text-cyan-300" />
              <span>
                {publishingVersionId === overview.activeVersion.id
                  ? "جاري البث..."
                  : "تحديث دون تغيير الرابط"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveSubTab("builder")}
            className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>منشئ الخانات</span>
          </button>
        </div>
      </header>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center justify-between gap-3 ${
            feedback.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Horizontal Sub-Navigation */}
      <nav className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-1.5 flex items-center gap-1.5 overflow-x-auto">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? "bg-[#0a2540] text-white border border-cyan-400/40"
                  : "text-slate-700 dark:text-slate-300 hover:bg-[#e4f3fa] dark:hover:bg-[#0e3254]"
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? "text-cyan-300" : "text-[#0891b2] dark:text-cyan-300"}`} />
              <span>{tab.label}</span>
              {typeof tab.badge === "number" && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono tabular-nums ${
                    active
                      ? "bg-cyan-500/25 text-cyan-200"
                      : "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Loading Skeleton */}
      {loading && !overview ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-24 rounded-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] animate-pulse"
            />
          ))}
        </div>
      ) : null}

      {/* ================================================================= */}
      {/* TAB 1: OWNER DASHBOARD OVERVIEW                                   */}
      {/* ================================================================= */}
      {activeSubTab === "overview" && overview && (
        <div className="space-y-5">
          {/* Primary Metrics Strip */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>الإصدار النشط</span>
                <GitBranch className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.activeVersion?.version || "v1.0.0"}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                {overview.activeVersion?.channel || "production"}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>التعديلات البرمجية</span>
                <Code2 className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalChangelogs}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                تحديث وإضافة موثقة
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>النسخ الاحتياطية</span>
                <Database className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalBackups}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5 truncate">
                DB: {formatBytes(overview.databaseFileSizeBytes)}
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>حسابات المنظومة</span>
                <Users className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalEmployees + overview.counts.totalManagers}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums mt-0.5">
                {overview.counts.totalManagers} مدير • {overview.counts.totalEmployees} موظف
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>سجل الأنشطة الشامل</span>
                <Activity className="w-4 h-4 text-[#0891b2]" />
              </div>
              <div className="mt-2 text-lg font-black font-mono tabular-nums text-[#0a2540] dark:text-white">
                {overview.counts.totalUnifiedActivities}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                حدث وتغيير مرصود
              </div>
            </div>

            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3.5">
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-bold">
                <span>تنبيهات الحماية</span>
                <ShieldAlert
                  className={`w-4 h-4 ${
                    overview.counts.unauthorizedAttemptsCount > 0
                      ? "text-rose-600"
                      : "text-emerald-600"
                  }`}
                />
              </div>
              <div
                className={`mt-2 text-lg font-black font-mono tabular-nums ${
                  overview.counts.unauthorizedAttemptsCount > 0
                    ? "text-rose-600 dark:text-rose-400"
                    : "text-emerald-700 dark:text-emerald-400"
                }`}
              >
                {overview.counts.unauthorizedAttemptsCount}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                محاولات مرفوضة / فاشلة
              </div>
            </div>
          </div>

          {/* Operational Snapshot + Latest Backup */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#0891b2]" />
                  <span>أحدث الأنشطة والتغييرات عبر المنظومة</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveSubTab("activities")}
                  className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                >
                  عرض السجل الكامل ←
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-[#143554] max-h-96 overflow-y-auto">
                {overview.recentActivities.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">لا توجد أنشطة مسجلة بعد.</div>
                ) : (
                  overview.recentActivities.slice(0, 10).map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 flex items-start justify-between gap-3 hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getSeverityBadgeClasses(
                              item.severity
                            )}`}
                          >
                            {item.sourceLabel}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white">
                            {item.actorName}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            ({item.actorRole})
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                          {item.summary}
                        </p>
                      </div>
                      <span
                        className="text-[10.5px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0"
                        dir="ltr"
                      >
                        {item.date} {item.time}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-4">
              {/* Latest Changelogs Summary */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
                <div className="px-4 py-3 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Code2 className="w-4 h-4 text-[#0891b2]" />
                    <span>آخر التعديلات البرمجية</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("changelogs")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    الكل
                  </button>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {overview.recentChangelogs.slice(0, 4).map((chg) => (
                    <div key={chg.id} className="p-3 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono font-bold text-[#0891b2] dark:text-cyan-300">
                          {chg.code}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400" dir="ltr">
                          {chg.date} · {chg.time}
                        </span>
                      </div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">
                        {chg.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        المنفذ: {chg.executedByName}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Latest Backup & Auto-Daily Status */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#0891b2]" />
                    <span>النسخ الاحتياطي التلقائي اليومي</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("backups")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    إدارة الجدولة
                  </button>
                </div>
                <div className="flex items-center justify-between text-[11px] bg-[#f7fbfe] dark:bg-[#06182c] px-2.5 py-1.5 rounded-xl border border-[#cadce9] dark:border-[#184468]">
                  <span className="font-bold text-slate-700 dark:text-slate-200">الحالة التلقائية:</span>
                  <span
                    className={`font-bold ${
                      autoBackupCfg.enabled
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {autoBackupCfg.enabled
                      ? `مفعّل يومياً (${autoBackupCfg.retentionCount} نسخة محفوظة)`
                      : "متوقف"}
                  </span>
                </div>
                {overview.latestBackup ? (
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">
                      {overview.latestBackup.label}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{overview.latestBackup.code}</span>
                      <span>{formatBytes(overview.latestBackup.sizeBytes)}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums" dir="ltr">
                      {overview.latestBackup.createdDate} {overview.latestBackup.createdTime}
                    </div>
                  </div>
                ) : (
                  <div className="text-xs text-slate-500 dark:text-slate-400 space-y-2">
                    <p>لم يتم إنشاء نسخة احتياطية يدوية بعد.</p>
                    <button
                      type="button"
                      onClick={handleRunDailyBackupNow}
                      className="w-full py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
                    >
                      تشغيل النسخة اليومية الأولى الآن
                    </button>
                  </div>
                )}
              </div>

              {/* Dynamic System Quick Card */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0891b2]" />
                    <span>منشئ خانات النظام الديناميكي</span>
                  </h2>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab("builder")}
                    className="text-xs font-bold text-[#0891b2] dark:text-cyan-300 hover:underline cursor-pointer"
                  >
                    فتح المنشئ
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 text-center text-xs">
                  <div className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                    <div className="text-base font-black font-mono text-[#0a2540] dark:text-white">
                      {overview.counts.enabledDynamicModules ?? dynamicModules.filter((m) => m.enabled).length}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">أقسام نشطة</div>
                  </div>
                  <div className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                    <div className="text-base font-black font-mono text-[#0891b2] dark:text-cyan-300">
                      {overview.counts.totalDynamicRecords ?? 0}
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">سجل مرتبط بالقاعدة</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1B: NO-CODE APP FIELDS & SECTIONS BUILDER                     */}
      {/* ================================================================= */}
      {activeSubTab === "builder" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Existing Dynamic Modules List */}
          <div className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0891b2]" />
                  <span>الأقسام الديناميكية المحفوظة ({dynamicModules.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تظهر تلقائياً في القائمة الجانبية للمستخدمين المصرح لهم.
                </p>
              </div>
              <button
                type="button"
                onClick={resetBuilderForm}
                className="h-8 px-2.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>قسم جديد</span>
              </button>
            </div>

            {dynamicModules.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>لم تقم بإنشاء أي أقسام ديناميكية بعد.</p>
                <p className="text-[11px]">
                  استخدم نموذج «منشئ خانات التطبيق» المجاور لإنشاء قسم وحقوله وصلاحياته دون برمجة.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-[#143554]">
                {dynamicModules.map((mod) => {
                  const isSelected = editingModuleId === mod.id;
                  return (
                    <div
                      key={mod.id}
                      className={`p-3.5 space-y-2 transition-colors ${
                        isSelected ? "bg-cyan-50/70 dark:bg-[#0c2d4d]" : "hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-black text-xs text-[#0a2540] dark:text-white">
                              {mod.title}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                mod.enabled
                                  ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                                  : "bg-slate-100 dark:bg-[#06182c] text-slate-500 border-slate-200 dark:border-[#184468]"
                              }`}
                            >
                              {mod.enabled ? "مفعّل" : "موقف"}
                            </span>
                          </div>
                          {mod.description && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                              {mod.description}
                            </p>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-mono font-bold text-[#0891b2] dark:text-cyan-300 shrink-0">
                          {mod.recordsCount ?? 0} سجل
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1 text-[10.5px] text-slate-600 dark:text-slate-300">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#06182c]">
                          {mod.fields.length} حقل
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300">
                          الظهور:{" "}
                          {(mod.permissions?.visibleToRoles || [])
                            .map((r) => DYNAMIC_ROLE_LABELS[r])
                            .join("، ")}
                        </span>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => handleToggleModuleEnabled(mod)}
                          className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Power className="w-3 h-3 text-[#0891b2]" />
                          <span>{mod.enabled ? "إيقاف" : "تفعيل"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => loadModuleIntoBuilder(mod)}
                          className="px-2 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/60 hover:bg-cyan-100 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteModule(mod)}
                          className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                          title="حذف القسم"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Visual Schema & Permissions Builder Form */}
          <form
            onSubmit={handleSaveDynamicModule}
            className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#cadce9] dark:border-[#184468] pb-3">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-[#0891b2]" />
                  <span>
                    {editingModuleId
                      ? "تعديل القسم الديناميكي والحقول"
                      : "إنشاء قسم وخانات جديدة دون برمجة"}
                  </span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تُحفظ الإضافات مباشرة في قاعدة البيانات وتظهر للمستخدمين المصرح لهم عبر نفس الرابط.
                </p>
              </div>
              {editingModuleId && (
                <button
                  type="button"
                  onClick={resetBuilderForm}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 font-bold cursor-pointer"
                >
                  إلغاء التعديل
                </button>
              )}
            </div>

            {/* Section Basic Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم القسم / الخانة الجديدة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={modTitle}
                  onChange={(e) => setModTitle(e.target.value)}
                  placeholder="مثال: سجل التفتيش الميداني، عهد المركبات..."
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الأيقونة
                </label>
                <select
                  value={modIcon}
                  onChange={(e) => setModIcon(e.target.value as DynamicModuleIcon)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                >
                  {DYNAMIC_ICON_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  موضع الظهور في القائمة الجانبية
                </label>
                <select
                  value={modPlacement}
                  onChange={(e) => setModPlacement(e.target.value as DynamicSidebarPlacement)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                >
                  {Object.entries(DYNAMIC_PLACEMENT_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-end">
                <label className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer">
                  <span className="font-bold text-slate-700 dark:text-slate-200">تفعيل القسم</span>
                  <input
                    type="checkbox"
                    checked={modEnabled}
                    onChange={(e) => setModEnabled(e.target.checked)}
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                </label>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                وصف مختصر للقسم (اختياري)
              </label>
              <input
                type="text"
                value={modDescription}
                onChange={(e) => setModDescription(e.target.value)}
                placeholder="توضيح الغرض من القسم للمستخدمين المصرح لهم..."
                className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              />
            </div>

            {/* Granular Permissions Matrix */}
            <div className="rounded-2xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-black text-[#0a2540] dark:text-white">
                  تحديد الصلاحيات والأدوار المسموح لها
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("owner_only")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    المالك فقط
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("primary_mgr")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    المدير الأساسي والمالك
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("managers")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    المدراء والمالك
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPermissionPreset("all")}
                    className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold cursor-pointer hover:border-[#0891b2]"
                  >
                    الجميع
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-right text-[11px] border-collapse">
                  <thead>
                    <tr className="border-b border-[#cadce9] dark:border-[#184468] text-slate-500 dark:text-slate-400">
                      <th className="py-1.5 px-2 font-bold">الدور</th>
                      <th className="py-1.5 px-2 font-bold text-center">الظهور والعرض</th>
                      <th className="py-1.5 px-2 font-bold text-center">إضافة سجلات</th>
                      <th className="py-1.5 px-2 font-bold text-center">تعديل</th>
                      <th className="py-1.5 px-2 font-bold text-center">حذف</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/70 dark:divide-[#143554]">
                    {(["owner", "manager", "employee"] as DynamicRole[]).map((role) => (
                      <tr key={role}>
                        <td className="py-2 px-2 font-bold text-slate-800 dark:text-slate-100">
                          {DYNAMIC_ROLE_LABELS[role]}
                        </td>
                        {(
                          [
                            "visibleToRoles",
                            "allowCreateRoles",
                            "allowEditRoles",
                            "allowDeleteRoles",
                          ] as const
                        ).map((permKey) => (
                          <td key={permKey} className="py-2 px-2 text-center">
                            <input
                              type="checkbox"
                              checked={(modPermissions[permKey] || []).includes(role)}
                              onChange={() => togglePermissionRole(permKey, role)}
                              className="w-4 h-4 accent-[#0891b2] cursor-pointer"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <label className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(modPermissions.primaryManagerOnly)}
                    onChange={(e) =>
                      setModPermissions((prev) => ({
                        ...prev,
                        primaryManagerOnly: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    قصر صلاحية المدراء على المدير الأساسي فقط
                  </span>
                </label>

                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    نطاق الموظف:
                  </span>
                  <select
                    value={modPermissions.employeeScope || "all_records"}
                    onChange={(e) =>
                      setModPermissions((prev) => ({
                        ...prev,
                        employeeScope:
                          e.target.value === "own_records" ? "own_records" : "all_records",
                      }))
                    }
                    className="w-full bg-transparent text-[11px] font-bold text-slate-900 dark:text-white focus:outline-none"
                  >
                    <option value="all_records">جميع سجلات القسم</option>
                    <option value="own_records">سجلات الموظف الشخصية فقط</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Fields Builder */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-black text-[#0a2540] dark:text-white">
                  حقول وخانات الإدخال ({modFields.length})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setModFields((prev) => [...prev, createEmptyField(prev.length)])
                  }
                  className="h-8 px-3 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-cyan-300" />
                  <span>إضافة حقل جديد</span>
                </button>
              </div>

              <div className="space-y-2.5">
                {modFields.map((field, idx) => (
                  <div
                    key={field.id}
                    className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-black text-[#0891b2] dark:text-cyan-300">
                        حقل #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setModFields((prev) => {
                              const copy = [...prev];
                              const [item] = copy.splice(idx, 1);
                              copy.splice(idx - 1, 0, item);
                              return copy;
                            })
                          }
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#103050] disabled:opacity-40 cursor-pointer"
                          title="تحريك للأعلى"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === modFields.length - 1}
                          onClick={() =>
                            setModFields((prev) => {
                              const copy = [...prev];
                              const [item] = copy.splice(idx, 1);
                              copy.splice(idx + 1, 0, item);
                              return copy;
                            })
                          }
                          className="p-1 rounded hover:bg-slate-200 dark:hover:bg-[#103050] disabled:opacity-40 cursor-pointer"
                          title="تحريك للأسفل"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={modFields.length <= 1}
                          onClick={() =>
                            setModFields((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 rounded hover:bg-rose-50 dark:hover:bg-rose-950/60 text-rose-600 disabled:opacity-40 cursor-pointer"
                          title="حذف الحقل"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        required
                        value={field.label}
                        onChange={(e) =>
                          setModFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            )
                          )
                        }
                        placeholder="اسم الحقل الظاهر (مثال: رقم اللوحة، الحالة...)"
                        className="h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                      />
                      <select
                        value={field.type}
                        onChange={(e) =>
                          setModFields((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, type: e.target.value as DynamicFieldType }
                                : item
                            )
                          )
                        }
                        className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        {Object.entries(DYNAMIC_FIELD_TYPE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>

                    {field.type === "select" && (
                      <div>
                        <input
                          type="text"
                          value={(field.options || []).join("، ")}
                          onChange={(e) =>
                            setModFields((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      options: e.target.value
                                        .split(/[,،\n]/)
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    }
                                  : item
                              )
                            )
                          }
                          placeholder="خيارات القائمة مفصولة بفاصلة (مثال: سليم، يحتاج صيانة، مرفوض)"
                          className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={field.placeholder || ""}
                        onChange={(e) =>
                          setModFields((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, placeholder: e.target.value } : item
                            )
                          )
                        }
                        placeholder="نص تلميحي داخل الحقل (اختياري)"
                        className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                      />
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) =>
                              setModFields((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, required: e.target.checked } : item
                                )
                              )
                            }
                            className="w-3.5 h-3.5 accent-[#0891b2]"
                          />
                          <span>حقل إلزامي</span>
                        </label>
                        <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.showInTable !== false}
                            onChange={(e) =>
                              setModFields((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, showInTable: e.target.checked } : item
                                )
                              )
                            }
                            className="w-3.5 h-3.5 accent-[#0891b2]"
                          />
                          <span>عرض بالجدول</span>
                        </label>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
              <button
                type="submit"
                disabled={savingModule}
                className="h-10 px-5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  {savingModule
                    ? "جاري الحفظ والمزامنة..."
                    : editingModuleId
                    ? "حفظ التعديلات وبثها للمصرح لهم"
                    : "حفظ وإظهار القسم لجميع المصرح لهم"}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: SOFTWARE MODIFICATIONS & NEW ADDITIONS REGISTRY            */}
      {/* ================================================================= */}
      {activeSubTab === "changelogs" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <FileCode2 className="w-4 h-4 text-[#0891b2]" />
                <span>سجل التعديلات البرمجية والإضافات الجديدة</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                توثيق دائم لكل تعديل برمجي أو ميزة جديدة مع التاريخ والوقت واسم المنفذ والوحدات المتأثرة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={changelogSearch}
                  onChange={(e) => setChangelogSearch(e.target.value)}
                  placeholder="بحث بالعنوان، المنفذ، الملف..."
                  className="h-9 pr-8 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <select
                value={changelogCategoryFilter}
                onChange={(e) => setChangelogCategoryFilter(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              >
                <option value="all">كل التصنيفات</option>
                {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={openAddChangelog}
                className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة سجل جديد</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            {filteredChangelogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-3">
                <p>لا توجد تعديلات برمجية مطابقة لخيارات البحث الحالية.</p>
                <button
                  type="button"
                  onClick={openAddChangelog}
                  className="px-4 py-2 rounded-xl bg-[#0891b2] text-white font-bold cursor-pointer"
                >
                  تسجيل تعديل برمجي جديد
                </button>
              </div>
            ) : (
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 font-bold">الرمز</th>
                    <th className="py-2.5 px-3 font-bold">العنوان والتفاصيل</th>
                    <th className="py-2.5 px-3 font-bold">التصنيف</th>
                    <th className="py-2.5 px-3 font-bold">الملفات / الوحدات</th>
                    <th className="py-2.5 px-3 font-bold">الإصدار</th>
                    <th className="py-2.5 px-3 font-bold">المنفذ</th>
                    <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                    <th className="py-2.5 px-3 font-bold text-center">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {filteredChangelogs.map((chg) => (
                    <tr
                      key={chg.id}
                      className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] align-top"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                        {chg.code}
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <div className="font-bold text-slate-900 dark:text-white">{chg.title}</div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {chg.description}
                        </p>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] text-[10.5px] font-bold text-slate-700 dark:text-slate-200">
                          {CATEGORY_LABELS[chg.category] || chg.category}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap gap-1 max-w-[200px]">
                          {chg.affectedModules.length === 0 ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            chg.affectedModules.map((mod, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 font-mono text-[10px]"
                              >
                                {mod}
                              </span>
                            ))
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {chg.versionTag || "—"}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                        {chg.executedByName}
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400"
                        dir="ltr"
                      >
                        {chg.date} {chg.time}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditChangelog(chg)}
                            title="تعديل"
                            className="p-1.5 rounded-lg hover:bg-cyan-50 dark:hover:bg-cyan-950/50 text-[#0891b2] dark:text-cyan-300 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteChangelog(chg.id)}
                            title="حذف"
                            className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: APP VERSION MANAGEMENT & SAME-URL LIVE PUBLISH / ROLLBACK  */}
      {/* ================================================================= */}
      {activeSubTab === "versions" && (
        <div className="space-y-4">
          {overview?.activeVersion && (
            <div className="bg-[#0a2540] text-white border border-cyan-500/40 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-cyan-300 font-bold">
                  <Tag className="w-4 h-4" />
                  <span>الإصدار النشط حالياً على الرابط الثابت</span>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 font-mono">
                    {overview.activeVersion.version}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 border border-cyan-400/30 text-[10.5px]">
                    دورة البث #{overview.ownerPublishEpoch || 1}
                  </span>
                </div>
                <h3 className="text-base font-black">{overview.activeVersion.title}</h3>
                <p className="text-xs text-cyan-100/90 leading-relaxed">
                  {overview.activeVersion.releaseNotes}
                </p>
                <div className="text-[11px] text-cyan-200/80 font-mono tabular-nums pt-1">
                  المنفذ: {overview.activeVersion.releasedByName} • تاريخ الإصدار:{" "}
                  {overview.activeVersion.releaseDate} ({overview.activeVersion.releaseTime})
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {overview.previousRollbackCandidate && (
                  <button
                    type="button"
                    onClick={() => {
                      setRollbackIncludeDb(false);
                      setConfirmRollbackTarget({
                        id: overview.previousRollbackCandidate!.id,
                        version: overview.previousRollbackCandidate!.version,
                        title: overview.previousRollbackCandidate!.title,
                        isPreviousShortcut: true,
                      });
                    }}
                    className="h-10 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>استعادة فورية إلى {overview.previousRollbackCandidate.version}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handlePublishVersionLive(overview.activeVersion!.id)}
                  disabled={publishingVersionId === overview.activeVersion.id}
                  className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Rocket className="w-4 h-4" />
                  <span>
                    {publishingVersionId === overview.activeVersion.id
                      ? "جاري البث..."
                      : "بث وتحديث على نفس الرابط"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={openNewVersionModal}
                  className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>إصدار جديد</span>
                </button>
              </div>
            </div>
          )}

          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white">
                  سجل الإصدارات والنشر المباشر والاستعادة الفورية ({versions.length})
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  يحمل كل إصدار لقطة إعدادات وأقسام قابلة للنشر أو التراجع الفوري دون تغيير رابط التطبيق.
                </p>
              </div>
              <button
                type="button"
                onClick={openNewVersionModal}
                className="h-8 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إصدار جديد</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 font-bold">رقم الإصدار</th>
                    <th className="py-2.5 px-3 font-bold">العنوان والملاحظات</th>
                    <th className="py-2.5 px-3 font-bold">القناة</th>
                    <th className="py-2.5 px-3 font-bold">الحالة</th>
                    <th className="py-2.5 px-3 font-bold">المنفذ</th>
                    <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                    <th className="py-2.5 px-3 font-bold text-center">النشر والاستعادة الفورية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {versions.map((ver) => (
                    <tr key={ver.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] align-top">
                      <td className="py-2.5 px-3 font-mono font-black text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                        <div>{ver.version}</div>
                        {ver.hasSnapshot && (
                          <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 text-[9.5px] font-sans font-bold text-[#0891b2] dark:text-cyan-300">
                            لقطة محفوظة
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-md">
                        <div className="font-bold text-slate-900 dark:text-white">{ver.title}</div>
                        {ver.releaseNotes && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                            {ver.releaseNotes}
                          </p>
                        )}
                        {(ver.rollbackCount || 0) > 0 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-300 mt-0.5 font-semibold">
                            تمت الاستعادة إليه {ver.rollbackCount} مرة
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px] text-slate-700 dark:text-slate-200">
                        {CHANNEL_LABELS[ver.channel] || ver.channel}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${
                            ver.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                              : ver.status === "planned"
                              ? "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                              : "bg-slate-100 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-[#184468]"
                          }`}
                        >
                          {VERSION_STATUS_LABELS[ver.status]}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                        {ver.releasedByName}
                      </td>
                      <td
                        className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400"
                        dir="ltr"
                      >
                        {ver.releaseDate} {ver.releaseTime}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-center">
                        <div className="inline-flex items-center gap-1.5">
                          {ver.status !== "active" ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handlePublishVersionLive(ver.id)}
                                disabled={publishingVersionId === ver.id}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Rocket className="w-3 h-3" />
                                <span>نشر وتحديث مباشر</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setRollbackIncludeDb(false);
                                  setConfirmRollbackTarget({
                                    id: ver.id,
                                    version: ver.version,
                                    title: ver.title,
                                  });
                                }}
                                className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-800 dark:text-amber-200 border border-amber-200 dark:border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>استعادة فورية</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePublishVersionLive(ver.id)}
                              disabled={publishingVersionId === ver.id}
                              className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-950/50 hover:bg-cyan-100 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Rocket className="w-3 h-3" />
                              <span>إعادة بث اللقطة</span>
                            </button>
                          )}
                          {ver.status !== "archived" && ver.status !== "active" && (
                            <button
                              type="button"
                              onClick={() => handleChangeVersionStatus(ver.id, "archived")}
                              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-[#06182c] hover:bg-slate-200 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-[#184468] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="w-3 h-3" />
                              <span>أرشفة</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: BACKUP & RESTORE SYSTEM + DAILY AUTO-BACKUP SCHEDULER      */}
      {/* ================================================================= */}
      {activeSubTab === "backups" && (
        <div className="space-y-4">
          {/* Automated Daily Backup Scheduler Card */}
          <form
            onSubmit={handleSaveAutoBackupSchedule}
            className="bg-[#0a2540] text-white border border-cyan-500/40 rounded-2xl p-4 sm:p-5 space-y-3.5 text-xs"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black flex items-center gap-2 text-white">
                  <CalendarClock className="w-4 h-4 text-cyan-300" />
                  <span>نظام النسخ الاحتياطي التلقائي اليومي</span>
                </h2>
                <p className="text-[11px] text-cyan-100/85 mt-0.5">
                  يحفظ الخادم نسخة يومية كاملة لقاعدة البيانات تلقائياً في مسار مؤمّن مع إدارة الاحتفاظ بالنسخ السابقة.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunDailyBackupNow}
                  disabled={runningDailyNow}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{runningDailyNow ? "جاري التنفيذ..." : "تشغيل النسخ اليومي الآن"}</span>
                </button>
                <button
                  type="submit"
                  disabled={savingAutoBackup}
                  className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingAutoBackup ? "جاري الحفظ..." : "حفظ إعدادات الجدولة"}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
              <label className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/10 border border-white/15 cursor-pointer">
                <span className="font-bold">تفعيل النسخ اليومي الآلي</span>
                <input
                  type="checkbox"
                  checked={autoBackupCfg.enabled}
                  onChange={(e) =>
                    setAutoBackupCfg((prev) => ({ ...prev, enabled: e.target.checked }))
                  }
                  className="w-4 h-4 accent-cyan-400"
                />
              </label>

              <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
                <span className="font-bold">الاحتفاظ بعدد:</span>
                <select
                  value={autoBackupCfg.retentionCount}
                  onChange={(e) =>
                    setAutoBackupCfg((prev) => ({
                      ...prev,
                      retentionCount: Number(e.target.value) || 14,
                    }))
                  }
                  className="bg-[#06182c] text-white px-2.5 py-1 rounded-lg border border-cyan-400/30 font-mono"
                >
                  <option value={7}>7 نسخ يومية</option>
                  <option value={14}>14 نسخة يومية</option>
                  <option value={30}>30 نسخة يومية</option>
                  <option value={60}>60 نسخة يومية</option>
                </select>
              </div>

              <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 flex items-center justify-between gap-2">
                <span className="font-bold">وقت التنفيذ المفضل:</span>
                <input
                  type="time"
                  dir="ltr"
                  value={autoBackupCfg.preferredTime || "03:00"}
                  onChange={(e) =>
                    setAutoBackupCfg((prev) => ({ ...prev, preferredTime: e.target.value }))
                  }
                  className="bg-[#06182c] text-white px-2 py-1 rounded-lg border border-cyan-400/30 font-mono"
                />
              </div>

              <div className="px-3 py-2 rounded-xl bg-white/10 border border-white/15 flex flex-col justify-center text-[11px]">
                <div className="text-cyan-200 font-bold">
                  آخر نسخة يومية: {autoBackupCfg.lastBackupCode || "لم تُنفذ بعد"}
                </div>
                <div className="text-cyan-100/75 font-mono" dir="ltr">
                  {autoBackupCfg.lastRunAt ? autoBackupCfg.lastRunAt.slice(0, 16).replace("T", " ") : "—"}
                </div>
              </div>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Create Backup Card */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0891b2]" />
                <span>إنشاء نسخة احتياطية يدوية فورية</span>
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="تسمية النسخة (مثال: قبل تحديث الورديات)"
                  className="h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
                <input
                  type="text"
                  value={backupNote}
                  onChange={(e) => setBackupNote(e.target.value)}
                  placeholder="ملاحظة اختيارية عن حالة النظام..."
                  className="h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <button
                type="button"
                onClick={() => handleCreateBackup()}
                disabled={creatingBackup}
                className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Server className="w-4 h-4" />
                <span>{creatingBackup ? "جاري حفظ اللقطة..." : "إنشاء وحفظ النسخة الاحتياطية"}</span>
              </button>
            </div>

            {/* Import & Restore Card */}
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Upload className="w-4 h-4 text-[#0891b2]" />
                  <span>استعادة من ملف نسخة احتياطية خارجي (JSON)</span>
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  يتم أخذ نسخة أمان تلقائية من قاعدة البيانات الحالية قبل تنفيذ أي استعادة، مع الحفاظ على بيانات حساب المالك وسجل النسخ الاحتياطية.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={uploadInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleBackupFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="h-10 px-4 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/35 text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <FileJson className="w-4 h-4 text-cyan-300" />
                  <span>اختيار ملف نسخة احتياطية (.json)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Backups Table */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white">
                سجل النسخ الاحتياطية المحفوظة ({backups.length})
              </h2>
            </div>

            {backups.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <p>لا توجد نسخ احتياطية محفوظة بعد. يمكنك إنشاء نسخة فورية في أي وقت.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                      <th className="py-2.5 px-3 font-bold">الرمز</th>
                      <th className="py-2.5 px-3 font-bold">التسمية والنوع</th>
                      <th className="py-2.5 px-3 font-bold">محتوى اللقطة</th>
                      <th className="py-2.5 px-3 font-bold">الحجم وبصمة التحقق</th>
                      <th className="py-2.5 px-3 font-bold">المنفذ</th>
                      <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                      <th className="py-2.5 px-3 font-bold text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                    {backups.map((b) => (
                      <tr key={b.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540] align-top">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0891b2] dark:text-cyan-300 whitespace-nowrap">
                          {b.code}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{b.label}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {b.triggerType === "daily_auto"
                              ? "نسخة احتياطية يومية تلقائية"
                              : b.triggerType === "pre_publish"
                              ? "لقطة أمان قبل التحديث والنشر"
                              : b.triggerType === "auto_pre_restore"
                              ? "لقطة أمان تلقائية قبل الاستعادة"
                              : "نسخة احتياطية يدوية"}
                            {b.note ? ` — ${b.note}` : ""}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
                          {b.counts.users} مستخدم • {b.counts.shifts} وردية • {b.counts.attendance} حضور •{" "}
                          {b.counts.incidents} بلاغ
                          {typeof b.counts.dynamicModules === "number" && b.counts.dynamicModules > 0
                            ? ` • ${b.counts.dynamicModules} قسم مخصص`
                            : ""}
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          <div>{formatBytes(b.sizeBytes)}</div>
                          <div className="text-[10px] text-slate-400">
                            SHA256: {b.checksumSha256.slice(0, 12)}...
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap font-semibold text-slate-800 dark:text-slate-100">
                          {b.createdByName}
                        </td>
                        <td
                          className="py-2.5 px-3 font-mono tabular-nums whitespace-nowrap text-[11px] text-slate-500 dark:text-slate-400"
                          dir="ltr"
                        >
                          {b.createdDate} {b.createdTime}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap text-center">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDownloadBackup(b)}
                              title="تنزيل JSON"
                              className="px-2 py-1 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[#0891b2] dark:text-cyan-300 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>تنزيل</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmRestoreBackup(b)}
                              className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>استعادة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteBackup(b)}
                              title="حذف"
                              className="p-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-rose-600 dark:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: COMPREHENSIVE USER ACTIVITIES & CHANGES MONITOR            */}
      {/* ================================================================= */}
      {activeSubTab === "activities" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#0891b2]" />
                  <span>السجل الشامل لأنشطة المستخدمين والتغييرات ({filteredActivities.length})</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  مراقبة موحدة لحظية لجميع الإجراءات والتغييرات الأمنية والبرمجية والإدارية عبر قاعدة البيانات.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportActivitiesCsv}
                className="h-9 px-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-cyan-200 inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
              >
                <Download className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>تصدير CSV</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="relative lg:col-span-2">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={actSearch}
                  onChange={(e) => setActSearch(e.target.value)}
                  placeholder="بحث باسم المستخدم أو التفاصيل أو الحدث..."
                  className="w-full h-9 pr-8 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <select
                value={actCategory}
                onChange={(e) => setActCategory(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              >
                <option value="all">جميع المصادر والأقسام</option>
                <option value="owner_security">أمان حساب المالك</option>
                <option value="dynamic_modules">منشئ خانات التطبيق</option>
                <option value="code_changes">التعديلات البرمجية</option>
                <option value="versions">إدارة الإصدارات</option>
                <option value="backups">النسخ الاحتياطي</option>
                <option value="managers_permissions">إدارة المدراء والصلاحيات</option>
                <option value="profile_changes">الملف الشخصي</option>
                <option value="location_radar">الموقع الجغرافي والرادار</option>
                <option value="branding">هوية الجهة</option>
                <option value="requests_approvals">الاستئذان وتعديل البصمة</option>
                <option value="control_operations">القيادة والسيطرة</option>
                <option value="attendance">الحضور والانصراف</option>
                <option value="incidents">بلاغات الحوادث</option>
                <option value="violations">المخالفات</option>
              </select>

              <select
                value={actSeverity}
                onChange={(e) => setActSeverity(e.target.value)}
                className="h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
              >
                <option value="all">كل مستويات الأهمية</option>
                <option value="critical">حرج / أمني</option>
                <option value="warning">تنبيه / تعديل حساس</option>
                <option value="success">اعتماد / نجاح</option>
                <option value="info">معلوماتي</option>
              </select>

              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={actFromDate}
                  onChange={(e) => setActFromDate(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] font-mono text-slate-900 dark:text-white"
                  title="من تاريخ"
                />
                <input
                  type="date"
                  value={actToDate}
                  onChange={(e) => setActToDate(e.target.value)}
                  className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] font-mono text-slate-900 dark:text-white"
                  title="إلى تاريخ"
                />
              </div>
            </div>
          </div>

          <div className="overflow-x-auto max-h-[600px] overflow-y-auto">
            {filteredActivities.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                لا توجد سجلات مطابقة لمعايير التصفية المحددة.
              </div>
            ) : (
              <table className="w-full text-right border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#f7fbfe] dark:bg-[#06182c] border-b border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300">
                  <tr>
                    <th className="py-2.5 px-3 font-bold">التاريخ والوقت</th>
                    <th className="py-2.5 px-3 font-bold">المصدر</th>
                    <th className="py-2.5 px-3 font-bold">المنفذ / المستخدم</th>
                    <th className="py-2.5 px-3 font-bold">التفاصيل والحدث</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#143554]">
                  {filteredActivities.map((act) => (
                    <tr key={act.id} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]">
                      <td
                        className="py-2 px-3 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap"
                        dir="ltr"
                      >
                        {act.date} {act.time}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10.5px] font-bold ${getSeverityBadgeClasses(
                            act.severity
                          )}`}
                        >
                          {act.sourceLabel}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <div className="font-bold text-slate-900 dark:text-white">{act.actorName}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">{act.actorRole}</div>
                      </td>
                      <td className="py-2 px-3 text-slate-700 dark:text-slate-200 leading-relaxed">
                        {act.summary}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: OWNER ACCOUNT & SECURITY                                   */}
      {/* ================================================================= */}
      {activeSubTab === "security" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Owner Profile & Password Rotation */}
          <form
            onSubmit={handleSaveOwnerSecurity}
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-3.5 text-xs"
          >
            <div className="flex items-center justify-between border-b border-[#cadce9] dark:border-[#184468] pb-3">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-[#0891b2]" />
                  <span>بيانات وأمان حساب المالك الخاص</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  معرف المالك: <span className="font-mono font-bold">{user?.employeeId}</span> — معزول ومخفي عن بقية الحسابات.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-[10.5px]">
                جلسة موثقة HMAC
              </span>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم المالك
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    رقم جوال المالك للدخول
                  </label>
                  <input
                    type="tel"
                    dir="ltr"
                    required
                    value={ownerPhone}
                    onChange={(e) => setOwnerPhone(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    البريد الإلكتروني (اختياري للدخول)
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="owner@domain.com"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-[#cadce9] dark:border-[#184468] space-y-2.5">
                <div className="font-bold text-[#0a2540] dark:text-cyan-200">
                  تغيير كلمة مرور المالك (اختياري — يُبطل جميع الجلسات القديمة تلقائياً)
                </div>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="كلمة المرور الحالية (مطلوبة عند التغيير)"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة المرور الجديدة (8+ خانات)"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                  <input
                    type="password"
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="تأكيد كلمة المرور الجديدة"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSecurity}
              className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>{savingSecurity ? "جاري الحفظ..." : "حفظ إعدادات حساب المالك"}</span>
            </button>
          </form>

          {/* Owner Security & Access Audit Trail */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden flex flex-col">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468]">
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#0891b2]" />
                <span>سجل الأمان ومحاولات الوصول إلى مركز المالك</span>
              </h2>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-[#143554] max-h-[430px] overflow-y-auto">
              {securityLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">لا توجد سجلات أمنية بعد.</div>
              ) : (
                securityLogs.map((log) => (
                  <div key={log.id} className="p-3 space-y-1 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${getSeverityBadgeClasses(
                          log.severity
                        )}`}
                      >
                        {log.actionType}
                      </span>
                      <span
                        className="font-mono tabular-nums text-[10.5px] text-slate-500 dark:text-slate-400"
                        dir="ltr"
                      >
                        {log.date} {log.time}
                      </span>
                    </div>
                    <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{log.details}</p>
                    <div className="text-[10.5px] text-slate-400">
                      الفاعل: {log.actorName} ({log.actorRole})
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: ADD / EDIT CODE MODIFICATION ENTRY                         */}
      {/* ================================================================= */}
      {isChangelogModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsChangelogModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between">
              <div className="font-black flex items-center gap-2 text-sm">
                <Code2 className="w-4 h-4 text-cyan-300" />
                <span>{editingChangelog ? "تعديل سجل التحديث البرمجي" : "تسجيل تعديل برمجي أو إضافة جديدة"}</span>
              </div>
              <button
                type="button"
                onClick={() => setIsChangelogModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveChangelog} className="p-4 space-y-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  عنوان التعديل / الإضافة <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={chgTitle}
                  onChange={(e) => setChgTitle(e.target.value)}
                  placeholder="مثال: تحسين أمان واجهة برمجة الإشعارات..."
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    التصنيف
                  </label>
                  <select
                    value={chgCategory}
                    onChange={(e) => setChgCategory(e.target.value as OwnerChangeCategory)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    رقم الإصدار المرتبط
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={chgVersionTag}
                    onChange={(e) => setChgVersionTag(e.target.value)}
                    placeholder="v1.0.0"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  اسم منفذ التحديث <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={chgExecutor}
                  onChange={(e) => setChgExecutor(e.target.value)}
                  placeholder="اسم المطور أو المالك المنفذ"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  الملفات / الوحدات البرمجية المتأثرة (مفصولة بفاصلة)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={chgModules}
                  onChange={(e) => setChgModules(e.target.value)}
                  placeholder="server.ts, OwnerCenterView.tsx, permissions.ts"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  وصف تفصيلي للتعديل <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={3}
                  required
                  value={chgDescription}
                  onChange={(e) => setChgDescription(e.target.value)}
                  placeholder="اشرح ما تم إضافته أو تعديله ولماذا..."
                  className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsChangelogModalOpen(false)}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingChangelog}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingChangelog ? "جاري الحفظ..." : "حفظ وتوثيق التعديل"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: NEW APP VERSION RELEASE                                    */}
      {/* ================================================================= */}
      {isVersionModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsVersionModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#0a2540] text-white flex items-center justify-between">
              <div className="font-black flex items-center gap-2 text-sm">
                <GitBranch className="w-4 h-4 text-cyan-300" />
                <span>إصدار نسخة جديدة للتطبيق</span>
              </div>
              <button
                type="button"
                onClick={() => setIsVersionModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateVersion} className="p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    رقم الإصدار <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={verNumber}
                    onChange={(e) => setVerNumber(e.target.value)}
                    placeholder="v1.1.0"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    اسم المنفذ <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={verExecutor}
                    onChange={(e) => setVerExecutor(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  عنوان الإصدار <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={verTitle}
                  onChange={(e) => setVerTitle(e.target.value)}
                  placeholder="مثال: تحديث مركز المالك وتحسينات الأمان"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    قناة الإطلاق
                  </label>
                  <select
                    value={verChannel}
                    onChange={(e) => setVerChannel(e.target.value as AppVersionChannel)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  >
                    {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    الحالة
                  </label>
                  <select
                    value={verStatus}
                    onChange={(e) => setVerStatus(e.target.value as AppVersionStatus)}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  >
                    <option value="active">تفعيل مباشرة كإصدار حالي</option>
                    <option value="planned">مجدول</option>
                    <option value="archived">مؤرشف</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  ملاحظات الإصدار (Release Notes)
                </label>
                <textarea
                  rows={3}
                  value={verNotes}
                  onChange={(e) => setVerNotes(e.target.value)}
                  placeholder="أبرز المزايا والتحسينات المتضمنة في هذا الإصدار..."
                  className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsVersionModalOpen(false)}
                  className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingVersion}
                  className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{savingVersion ? "جاري الإصدار..." : "اعتماد وإصدار النسخة"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* CONFIRM MODALS (NO window.confirm)                                */}
      {/* ================================================================= */}
      {confirmRestoreBackup && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !restoring && setConfirmRestoreBackup(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <AlertTriangle className="w-5 h-5" />
              <span>تأكيد استعادة النسخة الاحتياطية [{confirmRestoreBackup.code}]</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              سيتم استبدال بيانات التشغيل الحالية بمحتوى اللقطة <strong>"{confirmRestoreBackup.label}"</strong> المؤرخة في{" "}
              <span className="font-mono">{confirmRestoreBackup.createdDate}</span>. سيقوم الخادم تلقائياً بحفظ نسخة أمان احتياطية للحالة الحالية قبل تنفيذ الاستعادة.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setConfirmRestoreBackup(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={handleConfirmRestoreServerBackup}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{restoring ? "جاري الاستعادة..." : "تأكيد الاستعادة الآن"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmUploadRestore && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !restoring && setConfirmUploadRestore(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <Upload className="w-5 h-5" />
              <span>تأكيد استيراد واستعادة من ملف خارجي</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              الملف: <span className="font-mono font-bold">{confirmUploadRestore.fileName}</span> — يحتوي على{" "}
              <span className="font-mono font-bold">{confirmUploadRestore.usersCount}</span> مستخدم و{" "}
              <span className="font-mono font-bold">{confirmUploadRestore.attendanceCount}</span> سجل حضور. سيتم إنشاء نسخة أمان تلقائية للوضع الحالي أولاً.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setConfirmUploadRestore(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={restoring}
                onClick={handleExecuteUploadRestore}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{restoring ? "جاري الاستعادة..." : "استعادة قاعدة البيانات"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteBackup && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setConfirmDeleteBackup(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <Trash2 className="w-5 h-5" />
              <span>تأكيد حذف النسخة الاحتياطية [{confirmDeleteBackup.code}]</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل أنت متأكد من حذف اللقطة <strong>"{confirmDeleteBackup.label}"</strong> بشكل نهائي من الخادم؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteBackup(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteBackup}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
              >
                تأكيد الحذف
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRollbackTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !rollingBack && setConfirmRollbackTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <RotateCcw className="w-5 h-5" />
              <span>تأكيد الاستعادة الفورية إلى {confirmRollbackTarget.version}</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              سيتم الرجوع فوراً على نفس رابط التطبيق إلى الإصدار{" "}
              <strong>"{confirmRollbackTarget.title}"</strong>، واستعادة إعدادات النظام والأقسام الديناميكية الخاصة به مع أخذ نسخة أمان تلقائية للوضع الحالي أولاً.
            </p>
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
              <input
                type="checkbox"
                checked={rollbackIncludeDb}
                onChange={(e) => setRollbackIncludeDb(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-amber-600"
              />
              <span className="text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
                استعادة سجلات قاعدة البيانات المرتبطة بلقطة أمان هذا الإصدار أيضاً (إن وجدت)
              </span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => setConfirmRollbackTarget(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={rollingBack}
                onClick={handleConfirmRollback}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{rollingBack ? "جاري الاستعادة..." : "تأكيد الاستعادة الفورية"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteModule && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deletingModule && setConfirmDeleteModule(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <Trash2 className="w-5 h-5" />
              <span>تأكيد حذف القسم الديناميكي</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل أنت متأكد من حذف قسم <strong>"{confirmDeleteModule.title}"</strong> نهائياً مع كافة سجلاته المحفوظة ({confirmDeleteModule.recordsCount ?? 0} سجل)؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deletingModule}
                onClick={() => setConfirmDeleteModule(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={deletingModule}
                onClick={handleConfirmDeleteModule}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {deletingModule ? "جاري الحذف..." : "تأكيد الحذف النهائي"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
