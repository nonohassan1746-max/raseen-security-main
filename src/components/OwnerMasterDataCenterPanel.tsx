import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Archive,
  Building2,
  CheckCircle2,
  Database,
  Download,
  FileText,
  FolderArchive,
  HardDrive,
  History,
  KeyRound,
  Lock,
  Radio,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
} from "lucide-react";
import type { MasterDataCenterSectionId } from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";

interface OwnerMasterDataCenterPanelProps {
  onNotify?: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

const SECTIONS: {
  id: MasterDataCenterSectionId;
  num: string;
  label: string;
  icon: React.ElementType;
}[] = [
  { id: "databases", num: "01", label: "قواعد البيانات المركزية", icon: Database },
  { id: "media_storage", num: "02", label: "الوسائط والمستندات", icon: FolderArchive },
  { id: "auto_backup", num: "03", label: "النسخ الاحتياطي التلقائي", icon: HardDrive },
  { id: "restore_center", num: "04", label: "الاستعادة واختبارها", icon: RotateCcw },
  { id: "long_term_archive", num: "05", label: "الأرشيف طويل الأمد", icon: Archive },
  { id: "resource_monitor", num: "06", label: "مراقبة التخزين والموارد", icon: Server },
  { id: "db_integrity", num: "07", label: "سلامة قواعد البيانات", icon: ShieldCheck },
  { id: "global_search", num: "08", label: "البحث واسترجاع المعلومات", icon: Search },
  { id: "sync_monitor", num: "09", label: "مزامنة بيانات التطبيقات", icon: Radio },
  { id: "operations_audit", num: "10", label: "سجل العمليات الشامل", icon: History },
  { id: "encryption_security", num: "11", label: "الحماية والتشفير", icon: Lock },
  { id: "capacity_scaling", num: "12", label: "السعة والتوسع المستقبلي", icon: Scale },
];

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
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

export const OwnerMasterDataCenterPanel: React.FC<OwnerMasterDataCenterPanelProps> = ({
  onNotify,
  onChanged,
}) => {
  const [activeSection, setActiveSection] = useState<MasterDataCenterSectionId>("databases");
  const [selectedOrgId, setSelectedOrgId] = useState<string>("all");
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Section 2: Media upload / Owner-confirmed delete
  const [mediaFileName, setMediaFileName] = useState("تقرير-وثيقة-مركزية.txt");
  const [mediaTextContent, setMediaTextContent] = useState("");
  const [pendingDeleteMedia, setPendingDeleteMedia] = useState<{ source: string; relativePath: string } | null>(null);

  // Section 3: Auto-Backup policy & manual create
  const [backupLabel, setBackupLabel] = useState("");
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [intervalHours, setIntervalHours] = useState(24);
  const [retentionCount, setRetentionCount] = useState(30);
  const [independentVaultEnabled, setIndependentVaultEnabled] = useState(true);
  const [encryptVaultCopies, setEncryptVaultCopies] = useState(true);

  // Section 4: Restore confirmation modal state
  const [restoreTarget, setRestoreTarget] = useState<{ id: string; code: string; label: string } | null>(null);
  const [restoreConfirmCode, setRestoreConfirmCode] = useState("");

  // Section 5: Long-term Archive
  const [archiveTitle, setArchiveTitle] = useState("أرشيف المنظومة السنوي الموثق");
  const [archiveScope, setArchiveScope] = useState<"full_org" | "attendance" | "incidents_drills" | "custody_signatures">("full_org");
  const [archiveYears, setArchiveYears] = useState(7);

  // Section 8: Global Search
  const [searchQuery, setSearchQuery] = useState("");
  const [searchCategory, setSearchCategory] = useState("all");
  const [searchResults, setSearchResults] = useState<any>(null);
  const [inspectedRecord, setInspectedRecord] = useState<any>(null);

  // Section 10: Audit filter
  const [auditFilter, setAuditFilter] = useState("");

  // Section 11: Encryption self-test & key rotation
  const [cryptoTestResult, setCryptoTestResult] = useState<any>(null);
  const [confirmRotateOpen, setConfirmRotateOpen] = useState(false);

  // Section 12: Capacity settings
  const [quotaGb, setQuotaGb] = useState(50);
  const [warningPct, setWarningPct] = useState(80);
  const [restoreTestDays, setRestoreTestDays] = useState(7);

  const notify = useCallback(
    (type: "success" | "error", text: string) => {
      onNotify?.(type, text);
    },
    [onNotify]
  );

  const loadOverview = useCallback(
    async (orgFilter = selectedOrgId) => {
      try {
        setLoading(true);
        setError(null);
        const res = await fetch(
          `/api/owner/data-center/overview?orgId=${encodeURIComponent(orgFilter)}`,
          { cache: "no-store" }
        );
        const payload = await safeReadJson<any>(res);
        if (!res.ok) {
          throw new Error(extractApiErrorMessage(res, payload, "تعذر تحميل بيانات مركز البيانات المركزي."));
        }
        setOverview(payload);
        if (payload.autoBackupConfig) {
          setAutoEnabled(Boolean(payload.autoBackupConfig.enabled));
          setIntervalHours(Number(payload.autoBackupConfig.intervalHours) || 24);
          setRetentionCount(Number(payload.autoBackupConfig.retentionCount) || 30);
        }
        if (payload.policy) {
          setIndependentVaultEnabled(Boolean(payload.policy.independentVaultEnabled));
          setEncryptVaultCopies(Boolean(payload.policy.encryptVaultCopies));
          setQuotaGb(Number(payload.policy.storageQuotaGb) || 50);
          setWarningPct(Number(payload.policy.warningThresholdPercent) || 80);
          setRestoreTestDays(Number(payload.policy.periodicRestoreTestDays) || 7);
        }
      } catch (err: any) {
        setError(err?.message || "تعذر الاتصال بمركز البيانات المركزي.");
      } finally {
        setLoading(false);
      }
    },
    [selectedOrgId]
  );

  useEffect(() => {
    void loadOverview(selectedOrgId);
  }, [selectedOrgId]);

  const organizations: { id: string; name: string; slug: string }[] = overview?.organizations || [];

  // --- Handlers ---
  const handleDownloadUrl = async (url: string, fallbackName: string) => {
    try {
      setBusy(true);
      const res = await fetch(url);
      if (!res.ok) {
        const errPayload = await safeReadJson<any>(res);
        throw new Error(extractApiErrorMessage(res, errPayload, "تعذر تنزيل الملف."));
      }
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = fallbackName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      notify("success", "تم تجهيز وتنزيل النسخة المستقلة بنجاح.");
    } catch (err: any) {
      notify("error", err?.message || "فشل التنزيل.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegisterMedia = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/media/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: mediaFileName,
          textContent: mediaTextContent || `مستند محفوظ عبر مركز البيانات المركزي (${new Date().toISOString()})`,
          organizationId: selectedOrgId === "all" ? undefined : selectedOrgId,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل حفظ المستند."));
      setMediaTextContent("");
      notify("success", `تم حفظ الملف في الخزينة المركزية: ${out.fileName}`);
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر حفظ الملف.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteMedia = async () => {
    if (!pendingDeleteMedia) return;
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/media", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...pendingDeleteMedia, ownerConfirmed: true }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل حذف الملف."));
      setPendingDeleteMedia(null);
      notify("success", "تم حذف الملف بموافقة المالك الصريحة وتوثيق العملية.");
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر حذف الملف.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveBackupPolicy = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/auto-backup/policy", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled: autoEnabled,
          intervalHours,
          retentionCount,
          independentVaultEnabled,
          encryptVaultCopies,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل حفظ سياسة النسخ."));
      notify("success", "تم حفظ سياسة النسخ الاحتياطي التلقائي والخزينة المستقلة بنجاح.");
      await loadOverview();
      onChanged?.();
    } catch (err: any) {
      notify("error", err?.message || "تعذر تحديث السياسة.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBackupNow = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/backups/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: backupLabel.trim() || undefined,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "تعذر إنشاء النسخة الاحتياطية."));
      setBackupLabel("");
      notify(
        "success",
        `تم إنشاء النسخة [${out.backup?.code}]${out.vaultReplica ? " مع نسخة مستقلة مشفرة في الخزينة المنفصلة" : ""}.`
      );
      await loadOverview();
      onChanged?.();
    } catch (err: any) {
      notify("error", err?.message || "فشل إنشاء النسخة.");
    } finally {
      setBusy(false);
    }
  };

  const handleTestRestore = async (backupId: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/data-center/backups/${backupId}/test-restore`, { method: "POST" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل اختبار الاستعادة."));
      notify(out.testResult?.passed ? "success" : "error", out.testResult?.summary || "اكتمل اختبار الاستعادة.");
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر اختبار الاستعادة.");
    } finally {
      setBusy(false);
    }
  };

  const handleExecuteRestore = async () => {
    if (!restoreTarget) return;
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/data-center/backups/${restoreTarget.id}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerConfirmed: true,
          confirmCode: restoreConfirmCode.trim(),
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشلت الاستعادة."));
      setRestoreTarget(null);
      setRestoreConfirmCode("");
      notify("success", `تمت الاستعادة بنجاح من [${out.restoredFrom}] بعد حفظ لقطة أمان [${out.safetyBackupCode}].`);
      await loadOverview();
      onChanged?.();
    } catch (err: any) {
      notify("error", err?.message || "تعذر تنفيذ الاستعادة.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateArchive = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/archives", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: archiveTitle,
          organizationId: selectedOrgId,
          scope: archiveScope,
          retentionYears: archiveYears,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل إنشاء الأرشيف."));
      notify("success", `تم ختم الأرشيف الإلكتروني [${out.archive?.code}] ببصمة SHA-256.`);
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر إنشاء الأرشيف.");
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyArchive = async (archiveId: string) => {
    try {
      setBusy(true);
      const res = await fetch(`/api/owner/data-center/archives/${archiveId}/verify`, { method: "POST" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل التحقق."));
      notify(out.verification?.ok ? "success" : "error", out.verification?.detail || "اكتمل التحقق.");
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر التحقق.");
    } finally {
      setBusy(false);
    }
  };

  const handleRunIntegrityCheck = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/integrity/run", { method: "POST" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل فحص السلامة."));
      notify(
        out.run?.passed ? "success" : "error",
        `اكتمل فحص سلامة قواعد البيانات: ${out.run?.passedChecks}/${out.run?.totalChecks} معايير سليمة.`
      );
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر تشغيل فحص السلامة.");
    } finally {
      setBusy(false);
    }
  };

  const handleGlobalSearch = async () => {
    try {
      setBusy(true);
      const q = new URLSearchParams({
        q: searchQuery,
        orgId: selectedOrgId,
        category: searchCategory,
      });
      const res = await fetch(`/api/owner/data-center/search?${q.toString()}`, { cache: "no-store" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل البحث."));
      setSearchResults(out);
    } catch (err: any) {
      notify("error", err?.message || "تعذر إجراء البحث.");
    } finally {
      setBusy(false);
    }
  };

  const handleSyncBroadcast = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/sync/broadcast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resources: ["*", "settings", "attendance", "organizations"] }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل بث المزامنة."));
      notify("success", "تم بث تحديث مزامنة فوري لجميع تطبيقات المدراء والموظفين المتصلة.");
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر بث المزامنة.");
    } finally {
      setBusy(false);
    }
  };

  const handleCryptoSelfTest = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/encryption/self-test", { method: "POST" });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل اختبار التشفير."));
      setCryptoTestResult(out.result);
      notify("success", out.result?.detail || "نجح اختبار التشفير.");
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر اختبار التشفير.");
    } finally {
      setBusy(false);
    }
  };

  const handleRotateKey = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/encryption/rotate-key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerConfirmed: true }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل تدوير المفتاح."));
      setConfirmRotateOpen(false);
      notify("success", `تم تدوير مفتاح التشفير بنجاح إلى الإصدار v${out.policy?.keyVersion}.`);
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر تدوير المفتاح.");
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCapacity = async () => {
    try {
      setBusy(true);
      const res = await fetch("/api/owner/data-center/capacity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storageQuotaGb: quotaGb,
          warningThresholdPercent: warningPct,
          periodicRestoreTestDays: restoreTestDays,
          strictTenantIsolation: true,
        }),
      });
      const out = await safeReadJson<any>(res);
      if (!res.ok) throw new Error(extractApiErrorMessage(res, out, "فشل تحديث إعدادات السعة."));
      notify("success", "تم حفظ خطة السعة والتوسع مع إبقاء قفل منع الحذف التلقائي مفعلاً.");
      await loadOverview();
    } catch (err: any) {
      notify("error", err?.message || "تعذر حفظ الإعدادات.");
    } finally {
      setBusy(false);
    }
  };

  const dbOverview = overview?.databaseOverview;
  const mediaOverview = overview?.mediaOverview;
  const storageCap = overview?.storageAndCapacity;
  const latestIntegrity = overview?.integrityRuns?.[0];
  const syncSnap = overview?.syncSnapshot;
  const policy = overview?.policy;

  return (
    <div dir="rtl" className="space-y-5">
      {/* Top Executive Header — Clean 3-zone structure, zero pills */}
      <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0b5345] dark:text-cyan-300">
            <Lock className="w-3.5 h-3.5" />
            <span>حصري لحساب المالك فقط · غير متاح للمدراء أو الموظفين · منع الحذف التلقائي مقفل</span>
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white">
            مركز البيانات والتحكم المركزي — RASEEN MASTER DATA CENTER
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            إدارة قواعد البيانات المركزية، الخزينة المستقلة، التشفير AES-256-GCM، الأرشيف طويل الأمد، وعزل بيانات الجهات على نفس الرابط الأساسي.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-[#051426] border border-slate-200 dark:border-[#1b476e] rounded-lg px-3 py-2">
            <Building2 className="w-4 h-4 text-[#0b5345] dark:text-cyan-300" />
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-900 dark:text-white focus:outline-none"
            >
              <option value="all" className="text-slate-900">
                جميع الجهات (منفصلة ومعزولة)
              </option>
              {organizations.map((o) => (
                <option key={o.id} value={o.id} className="text-slate-900">
                  الجهة: {o.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={loading || busy}
            onClick={() => void loadOverview(selectedOrgId)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 dark:border-[#1e4d75] text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            تحديث البيانات
          </button>
        </div>
      </div>

      {/* Executive Summary Strip — Flat single-elevation tabular metrics */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي السجلات المركزية</div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              {(dbOverview?.totalRecords || 0).toLocaleString("ar-SA")}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {dbOverview?.totalCollections || 0} جدول · {dbOverview?.organizationsCount || 0} جهات معزولة
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">إجمالي مساحة التخزين</div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              {formatBytes(storageCap?.storageBreakdown?.totalUsedBytes || 0)}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              الحد التنبيهي {policy?.storageQuotaGb || 50} GB · بلا حذف تلقائي
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">النسخ والخزينة المستقلة</div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              {(overview.backups || []).length} / {(overview.vaultReplicas || []).length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              نسخة أساسية / نسخة خزينة مشفرة
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">الأرشيف طويل الأمد</div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              {(overview.archives || []).length}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              حزمة غير قابلة للتعديل (SHA-256)
            </div>
          </div>

          <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-4 col-span-2 lg:col-span-1">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">المزامنة الحية للتطبيقات</div>
            <div className="text-xl font-black text-slate-900 dark:text-white tabular-nums mt-1">
              v{syncSnap?.currentVersion || 0}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {syncSnap?.activeWsClients || 0} WS · {syncSnap?.activeSseClients || 0} SSE متصل
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 rounded-xl p-4 text-xs font-bold text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* Main Layout: 12-Section Sidebar + Active Section Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* 12 Sections Navigation */}
        <aside className="lg:col-span-3 bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-2.5">
          <div className="px-2.5 py-2 text-[11px] font-black text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-[#163d60] mb-1.5">
            أقسام مركز البيانات المركزي (12 قسماً)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1">
            {SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const active = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-right text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0b5345] text-white"
                      : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0d2a49]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {sec.num}. {sec.label}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Section Workspace */}
        <div className="lg:col-span-9 space-y-4">
          {loading && !overview ? (
            <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-8 text-center text-xs font-bold text-slate-500">
              جاري تحميل بيانات مركز البيانات والتحكم المركزي...
            </div>
          ) : (
            <>
              {/* ========================================================= */}
              {/* SECTION 01: CENTRAL DATABASES & TENANT ISOLATION          */}
              {/* ========================================================= */}
              {activeSection === "databases" && dbOverview && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        01. إدارة قواعد البيانات المركزية وعزل الجهات
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        عرض مباشر لجميع الجداول الحية مع فصل تام لبيانات كل جهة عن الجهات الأخرى.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void handleDownloadUrl(
                          `/api/owner/data-center/export-org?orgId=${encodeURIComponent(selectedOrgId)}`,
                          `raseen-data-${selectedOrgId}.json`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      تصدير بيانات {selectedOrgId === "all" ? "كامل المنظومة" : "الجهة المحددة"} (JSON)
                    </button>
                  </div>

                  {/* Per-Organization Isolation Breakdown */}
                  <div className="space-y-2">
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                      مصفوفة عزل الجهات ({dbOverview.perOrganizationBreakdown.length} جهة)
                    </div>
                    <div className="overflow-x-auto border border-slate-200 dark:border-[#184468] rounded-lg">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-[#184468]">
                          <tr>
                            <th className="px-3 py-2.5 font-black">الجهة</th>
                            <th className="px-3 py-2.5 font-black">المستخدمون</th>
                            <th className="px-3 py-2.5 font-black">الحضور</th>
                            <th className="px-3 py-2.5 font-black">البلاغات</th>
                            <th className="px-3 py-2.5 font-black">الصيانة</th>
                            <th className="px-3 py-2.5 font-black">الفرضيات</th>
                            <th className="px-3 py-2.5 font-black">العهد</th>
                            <th className="px-3 py-2.5 font-black">الإجمالي المعزول</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#163d60]">
                          {dbOverview.perOrganizationBreakdown.map((org: any) => (
                            <tr key={org.organizationId} className="hover:bg-slate-50/70 dark:hover:bg-[#0a233d]">
                              <td className="px-3 py-2.5 font-black text-slate-900 dark:text-white">{org.name}</td>
                              <td className="px-3 py-2.5 tabular-nums">{org.usersCount}</td>
                              <td className="px-3 py-2.5 tabular-nums">{org.attendanceCount}</td>
                              <td className="px-3 py-2.5 tabular-nums">{org.incidentsCount}</td>
                              <td className="px-3 py-2.5 tabular-nums">{org.maintenanceCount}</td>
                              <td className="px-3 py-2.5 tabular-nums">{org.drillsCount}</td>
                              <td className="px-3 py-2.5 tabular-nums">{org.custodyCount}</td>
                              <td className="px-3 py-2.5 font-black text-[#0b5345] dark:text-cyan-300 tabular-nums">
                                {org.totalScopedRecords}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Collections Table */}
                  <div className="space-y-2">
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                      الجداول والمجموعات المركزية ({dbOverview.collections.length})
                    </div>
                    <div className="overflow-x-auto border border-slate-200 dark:border-[#184468] rounded-lg">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-[#184468]">
                          <tr>
                            <th className="px-3 py-2.5 font-black">الجدول / القسم</th>
                            <th className="px-3 py-2.5 font-black">السجلات بالنطاق</th>
                            <th className="px-3 py-2.5 font-black">الإجمالي العام</th>
                            <th className="px-3 py-2.5 font-black">الحجم التقريبي</th>
                            <th className="px-3 py-2.5 font-black">عزل الجهات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#163d60]">
                          {dbOverview.collections.map((c: any) => (
                            <tr key={c.key} className="hover:bg-slate-50/70 dark:hover:bg-[#0a233d]">
                              <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">{c.label}</td>
                              <td className="px-3 py-2 font-black tabular-nums text-slate-900 dark:text-white">{c.scopedRecords}</td>
                              <td className="px-3 py-2 tabular-nums text-slate-500">{c.totalRecords}</td>
                              <td className="px-3 py-2 tabular-nums">{c.sizeKb} KB</td>
                              <td className="px-3 py-2 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                                {c.tenantIsolated ? "معزول حسب الجهة" : "مركزي للمالك"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 02: MEDIA & DOCUMENTS STORAGE                     */}
              {/* ========================================================= */}
              {activeSection === "media_storage" && mediaOverview && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      02. إدارة تخزين الصور والفيديوهات والمستندات
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      جرد مركزي لملفات المرفقات والوسائط والمستندات مع صلاحية الإضافة والحذف بموافقة المالك الصريحة فقط.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">إجمالي الملفات</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {mediaOverview.summary.totalFiles} · {formatBytes(mediaOverview.summary.totalBytes)}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">الصور</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {mediaOverview.summary.imagesCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">الفيديوهات</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {mediaOverview.summary.videosCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">المستندات</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums mt-0.5">
                        {mediaOverview.summary.documentsCount}
                      </div>
                    </div>
                  </div>

                  {/* Save new document to Master Vault */}
                  <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] space-y-3">
                    <div className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-[#0b5345] dark:text-cyan-300" />
                      حفظ مستند أو سجل جديد في خزينة الوسائط المركزية
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="text"
                        value={mediaFileName}
                        onChange={(e) => setMediaFileName(e.target.value)}
                        placeholder="اسم الملف مع الامتداد (مثال: سياسة-الأمن.txt)"
                        className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-white dark:bg-[#081d33] text-xs text-slate-900 dark:text-white"
                      />
                      <input
                        type="text"
                        value={mediaTextContent}
                        onChange={(e) => setMediaTextContent(e.target.value)}
                        placeholder="محتوى المستند أو الملاحظة الموثقة..."
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-white dark:bg-[#081d33] text-xs text-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRegisterMedia()}
                      className="px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
                    >
                      حفظ في الخزينة المركزية
                    </button>
                  </div>

                  {pendingDeleteMedia && (
                    <div className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs font-bold text-rose-900 dark:text-rose-200">
                        تأكيد موافقة المالك الصريحة لحذف الملف: {pendingDeleteMedia.relativePath}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteMedia(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDeleteMedia()}
                          className="px-3 py-1.5 rounded-lg bg-rose-700 text-white text-xs font-black cursor-pointer"
                        >
                          تأكيد الحذف النهائي
                        </button>
                      </div>
                    </div>
                  )}

                  {mediaOverview.items.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      لا توجد ملفات مخزنة حالياً. يمكنك حفظ أول مستند عبر النموذج أعلاه.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 dark:border-[#184468] rounded-lg">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-[#184468]">
                          <tr>
                            <th className="px-3 py-2.5 font-black">اسم الملف</th>
                            <th className="px-3 py-2.5 font-black">النوع</th>
                            <th className="px-3 py-2.5 font-black">المصدر</th>
                            <th className="px-3 py-2.5 font-black">الحجم</th>
                            <th className="px-3 py-2.5 font-black">آخر تحديث</th>
                            <th className="px-3 py-2.5 font-black">إجراء</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#163d60]">
                          {mediaOverview.items.map((item: any) => (
                            <tr key={item.id}>
                              <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">{item.fileName}</td>
                              <td className="px-3 py-2 text-slate-600 dark:text-slate-300">{item.mediaType}</td>
                              <td className="px-3 py-2 text-slate-500">{item.source}</td>
                              <td className="px-3 py-2 tabular-nums">{formatBytes(item.sizeBytes)}</td>
                              <td className="px-3 py-2 tabular-nums text-slate-500">{formatDateTimeAr(item.modifiedAt)}</td>
                              <td className="px-3 py-2">
                                {item.source !== "studio_assets" && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPendingDeleteMedia({ source: item.source, relativePath: item.relativePath })
                                    }
                                    className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400 font-bold cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    حذف
                                  </button>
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

              {/* ========================================================= */}
              {/* SECTION 03: AUTOMATIC BACKUPS & INDEPENDENT VAULT         */}
              {/* ========================================================= */}
              {activeSection === "auto_backup" && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      03. النسخ الاحتياطي التلقائي والخزينة المستقلة
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      يعمل في الخلفية لحماية جميع تطبيقات رَصِين مع نسخ مستقل مشفر بـ AES-256-GCM وإمكانية تحميل نسخة محمولة خارج الخادم.
                    </p>
                  </div>

                  {/* Policy Form */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                    <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] cursor-pointer">
                      <input type="checkbox" checked={autoEnabled} onChange={(e) => setAutoEnabled(e.target.checked)} />
                      <span className="font-bold text-slate-800 dark:text-slate-200">تفعيل النسخ التلقائي المجدول</span>
                    </label>
                    <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={independentVaultEnabled}
                        onChange={(e) => setIndependentVaultEnabled(e.target.checked)}
                      />
                      <span className="font-bold text-slate-800 dark:text-slate-200">تفعيل الخزينة المستقلة المنفصلة</span>
                    </label>
                    <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={encryptVaultCopies}
                        onChange={(e) => setEncryptVaultCopies(e.target.checked)}
                      />
                      <span className="font-bold text-slate-800 dark:text-slate-200">تشفير النسخ المستقلة AES-256-GCM</span>
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                        الفاصل الزمني للنسخ (بالساعات)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={168}
                        value={intervalHours}
                        onChange={(e) => setIntervalHours(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                        الحد الأدنى للنسخ المحتفظ بها
                      </label>
                      <input
                        type="number"
                        min={7}
                        max={365}
                        value={retentionCount}
                        onChange={(e) => setRetentionCount(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveBackupPolicy()}
                        className="w-full py-2 rounded-lg border border-[#0b5345] text-[#0b5345] dark:text-cyan-300 dark:border-cyan-500 font-black cursor-pointer"
                      >
                        حفظ سياسة النسخ التلقائي
                      </button>
                    </div>
                  </div>

                  {/* Create Immediate Backup + Independent Replica */}
                  <div className="pt-4 border-t border-slate-200 dark:border-[#163d60] flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={backupLabel}
                      onChange={(e) => setBackupLabel(e.target.value)}
                      placeholder="وصف النسخة الفورية (اختياري)..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCreateBackupNow()}
                      className="px-5 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      إنشاء نسخة احتياطية + نسخة خزينة مستقلة الآن
                    </button>
                  </div>

                  {/* Independent Vault Replicas List */}
                  <div className="space-y-2">
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                      نسخ الخزينة المستقلة المنفصلة ({(overview?.vaultReplicas || []).length})
                    </div>
                    {(overview?.vaultReplicas || []).length === 0 ? (
                      <p className="text-xs text-slate-500 py-3">
                        لم تُنشأ نسخة في الخزينة المستقلة بعد. اضغط الزر أعلاه لتوليد أول نسخة مشفرة مستقلة.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                        {(overview.vaultReplicas || []).map((v: any) => (
                          <div key={v.fileName} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{v.fileName}</div>
                              <div className="text-[11px] text-slate-500 tabular-nums">
                                {v.encrypted ? "مشفر AES-256-GCM" : "غير مشفر"} · {v.sizeKb} KB · {formatDateTimeAr(v.createdAt)}
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleDownloadUrl(
                                  `/api/owner/data-center/backups/${encodeURIComponent(v.fileName)}/download`,
                                  v.fileName
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              تحميل خارج الخادم
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 04: RESTORE CENTER & PERIODIC DRY-RUN TESTING     */}
              {/* ========================================================= */}
              {activeSection === "restore_center" && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      04. استعادة البيانات والنسخ السابقة واختبار الاستعادة الدوري
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      اختبر أي نسخة تجريبياً في الذاكرة دون مساس بالإنتاج، وأي استعادة فعلية تتطلب موافقة المالك وتُنشئ لقطة أمان تلقائية مسبقاً.
                    </p>
                  </div>

                  {restoreTarget && (
                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 space-y-3">
                      <div className="text-xs font-black text-amber-900 dark:text-amber-200 flex items-center gap-2">
                        <ShieldAlert className="w-4 h-4" />
                        تأكيد موافقة المالك الصريحة لاستعادة النسخة: {restoreTarget.code} ({restoreTarget.label})
                      </div>
                      <p className="text-[11px] text-amber-800 dark:text-amber-300">
                        سيقوم النظام تلقائياً بحفظ لقطة أمان كاملة للوضع الحالي قبل الاستعادة. أدخل رمز النسخة <strong>{restoreTarget.code}</strong> للتأكيد:
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={restoreConfirmCode}
                          onChange={(e) => setRestoreConfirmCode(e.target.value)}
                          placeholder={restoreTarget.code}
                          className="px-3 py-2 rounded-lg border border-amber-400 bg-white dark:bg-[#081d33] text-xs font-mono text-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleExecuteRestore()}
                          className="px-4 py-2 rounded-lg bg-amber-700 text-white text-xs font-black cursor-pointer"
                        >
                          تأكيد وتنفيذ الاستعادة
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(null);
                            setRestoreConfirmCode("");
                          }}
                          className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                      </div>
                    </div>
                  )}

                  {(overview?.backups || []).length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6">
                      لا توجد نسخ احتياطية مسجلة بعد. انتقل إلى قسم «03. النسخ الاحتياطي التلقائي» لإنشاء أول نسخة.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                      {(overview.backups || []).map((b: any) => (
                        <div key={b.id} className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                          <div className="space-y-0.5">
                            <div className="font-black text-slate-900 dark:text-white">
                              {b.code} — {b.label}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {formatBytes(b.sizeBytes)} · {formatDateTimeAr(b.createdAt)} · SHA-256: {String(b.checksumSha256 || "").slice(0, 14)}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleTestRestore(b.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] font-bold text-slate-800 dark:text-white cursor-pointer"
                            >
                              اختبار الاستعادة (آمن)
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setRestoreTarget({ id: b.id, code: b.code, label: b.label });
                                setRestoreConfirmCode("");
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#0b5345] text-white font-bold cursor-pointer"
                            >
                              استعادة بموافقة المالك
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Periodic Restore Test History */}
                  <div className="space-y-2 pt-2">
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100">
                      سجل اختبارات الاستعادة الدورية ({(overview?.restoreTests || []).length})
                    </div>
                    {(overview?.restoreTests || []).length === 0 ? (
                      <p className="text-xs text-slate-500">لم يتم تشغيل اختبار استعادة بعد.</p>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                        {(overview.restoreTests || []).map((t: any) => (
                          <div key={t.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div>
                              <div className={`font-black ${t.passed ? "text-emerald-700 dark:text-emerald-300" : "text-rose-700 dark:text-rose-300"}`}>
                                {t.backupCode} · {t.passed ? "نجح الاختبار" : "فشل الاختبار"} ({t.recordsVerified} سجل)
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300">{t.summary}</div>
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums shrink-0">
                              {t.durationMs}ms · {formatDateTimeAr(t.testedAt)}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 05: IMMUTABLE LONG-TERM ARCHIVE                   */}
              {/* ========================================================= */}
              {activeSection === "long_term_archive" && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      05. الأرشيف الإلكتروني طويل الأمد (غير قابل للتعديل أو الحذف التلقائي)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ختم حزم أرشيفية مستقلة لكل جهة أو لكامل المنظومة ببصمة رقمية SHA-256 وتشفير AES-256-GCM لسنوات طويلة.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div className="sm:col-span-2">
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">عنوان الحزمة الأرشيفية</label>
                      <input
                        type="text"
                        value={archiveTitle}
                        onChange={(e) => setArchiveTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">النطاق</label>
                      <select
                        value={archiveScope}
                        onChange={(e) => setArchiveScope(e.target.value as any)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white"
                      >
                        <option value="full_org">أرشيف شامل للجهة / المنظومة</option>
                        <option value="attendance">سجلات الحضور والتأخير</option>
                        <option value="incidents_drills">البلاغات والفرضيات الأمنية</option>
                        <option value="custody_signatures">العهد والتواقيع الإلكترونية</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">مدة الحفظ (سنوات)</label>
                      <input
                        type="number"
                        min={1}
                        max={25}
                        value={archiveYears}
                        onChange={(e) => setArchiveYears(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleCreateArchive()}
                    className="px-5 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer disabled:opacity-50"
                  >
                    ختم وحفظ حزمة أرشيف طويل الأمد الآن
                  </button>

                  {(overview?.archives || []).length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-6">لا توجد حزم أرشيفية مختومة بعد.</p>
                  ) : (
                    <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                      {(overview.archives || []).map((arc: any) => (
                        <div key={arc.id} className="p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
                          <div className="space-y-0.5">
                            <div className="font-black text-slate-900 dark:text-white">
                              {arc.code} — {arc.title}
                            </div>
                            <div className="text-[11px] text-slate-500 tabular-nums">
                              {arc.organizationName} · {arc.recordCount} سجل · احتفاظ {arc.retentionYears} سنوات · {formatBytes(arc.sizeBytes)} ·{" "}
                              {arc.lastVerifiedOk ? "مطابق SHA-256" : "بانتظار فحص"}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleVerifyArchive(arc.id)}
                              className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] font-bold text-slate-800 dark:text-white cursor-pointer"
                            >
                              التحقق من البصمة
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                void handleDownloadUrl(
                                  `/api/owner/data-center/archives/${arc.id}/download`,
                                  arc.fileName
                                )
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0b5345] text-white font-bold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              تحميل
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 06: STORAGE & SERVER RESOURCES MONITOR            */}
              {/* ========================================================= */}
              {activeSection === "resource_monitor" && storageCap && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      06. مراقبة مساحة التخزين واستهلاك الموارد
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      قياس حي لتوزيع التخزين والذاكرة والمعالج. قفل منع الحذف التلقائي عند الامتلاء نشط دائماً.
                    </p>
                  </div>

                  {/* Quota Bar */}
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs font-bold">
                      <span className="text-slate-700 dark:text-slate-200">
                        الاستخدام الفعلي: <span className="tabular-nums">{formatBytes(storageCap.storageBreakdown.totalUsedBytes)}</span> من {storageCap.storageBreakdown.quotaGb} GB
                      </span>
                      <span className="tabular-nums text-[#0b5345] dark:text-cyan-300">
                        {storageCap.storageBreakdown.usagePercent}%
                      </span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 dark:bg-[#051426] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#0b5345] dark:bg-cyan-400"
                        style={{ width: `${Math.max(1, Math.min(100, storageCap.storageBreakdown.usagePercent))}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    {[
                      { label: "قاعدة البيانات المركزية", val: formatBytes(storageCap.storageBreakdown.dbBytes) },
                      { label: "النسخ الاحتياطية الأساسية", val: formatBytes(storageCap.storageBreakdown.primaryBackupsBytes) },
                      { label: "الخزينة المستقلة المشفرة", val: formatBytes(storageCap.storageBreakdown.offsiteVaultBytes) },
                      { label: "الأرشيف طويل الأمد", val: formatBytes(storageCap.storageBreakdown.archivesBytes) },
                      { label: "الصور والفيديوهات والمستندات", val: formatBytes(storageCap.storageBreakdown.mediaBytes) },
                      { label: "سياسة الامتلاء", val: "عدم الحذف التلقائي نهائياً" },
                    ].map((row, idx) => (
                      <div key={idx} className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                        <div className="text-slate-500">{row.label}</div>
                        <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums mt-0.5">{row.val}</div>
                      </div>
                    ))}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-[#163d60]">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">ذاكرة الخادم RSS</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{storageCap.serverResources.rssMb} MB</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">الذاكرة النشطة Heap</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">{storageCap.serverResources.heapUsedMb} MB</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">أنوية المعالج / الحمل</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                        {storageCap.serverResources.cpuCores} Cores · {storageCap.serverResources.cpuLoad1m}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">وقت التشغيل المستمر</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white tabular-nums">
                        {storageCap.serverResources.uptimeSeconds} ثانية
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 07: DEEP DATABASE INTEGRITY MONITOR               */}
              {/* ========================================================= */}
              {activeSection === "db_integrity" && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        07. مراقبة سلامة قواعد البيانات (7 معايير هندسية حقيقية)
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        فحص عميق لحساب المالك، عدم تكرار المعرفات، عزل الجهات، سلامة القرص، الخزينة المستقلة، الأرشيف، وقفل منع الحذف.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRunIntegrityCheck()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer"
                    >
                      <Activity className="w-3.5 h-3.5" />
                      تشغيل فحص السلامة الآن
                    </button>
                  </div>

                  {!latestIntegrity ? (
                    <p className="text-xs text-slate-500 text-center py-6">
                      اضغط على «تشغيل فحص السلامة الآن» لتنفيذ أول فحص شامل لقواعد البيانات المركزية.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-xs font-black text-slate-900 dark:text-white tabular-nums">
                        نتيجة آخر فحص: {latestIntegrity.passedChecks}/{latestIntegrity.totalChecks} معايير سليمة ({latestIntegrity.score}%) ·{" "}
                        {formatDateTimeAr(latestIntegrity.at)}
                      </div>
                      <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                        {latestIntegrity.checks.map((c: any) => (
                          <div key={c.id} className="p-3.5 flex items-start justify-between gap-3 text-xs">
                            <div className="space-y-0.5">
                              <div className="font-black text-slate-900 dark:text-white flex items-center gap-2">
                                {c.passed ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                                ) : (
                                  <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
                                )}
                                <span>{c.label}</span>
                              </div>
                              <div className="text-[11px] text-slate-600 dark:text-slate-300 pr-6">{c.detail}</div>
                            </div>
                            <span className={`text-[11px] font-black shrink-0 ${c.passed ? "text-emerald-700 dark:text-emerald-300" : "text-amber-700 dark:text-amber-300"}`}>
                              {c.passed ? "سليم" : "تنبيه"}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 08: GLOBAL SEARCH & INFORMATION RETRIEVAL         */}
              {/* ========================================================= */}
              {activeSection === "global_search" && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-4">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      08. البحث المركزي واسترجاع المعلومات
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      ابحث عبر جميع جداول منظومة رَصِين مع تصفية حسب الجهة والفئة ومعاينة السجل الكامل فوراً.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleGlobalSearch();
                      }}
                      placeholder="ابحث بالاسم، الرقم الوظيفي، البلاغ، العهدة، الجهة، أو رمز الأرشيف..."
                      className="flex-1 px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={searchCategory}
                      onChange={(e) => setSearchCategory(e.target.value)}
                      className="px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    >
                      <option value="all">جميع الأقسام</option>
                      <option value="users">المستخدمون</option>
                      <option value="organizations">الجهات</option>
                      <option value="attendance">الحضور</option>
                      <option value="incidents">البلاغات</option>
                      <option value="maintenance">الصيانة</option>
                      <option value="drills">الفرضيات</option>
                      <option value="custody">العهد</option>
                      <option value="archives">الأرشيف</option>
                    </select>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleGlobalSearch()}
                      className="px-5 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer whitespace-nowrap"
                    >
                      بحث واسترجاع
                    </button>
                  </div>

                  {searchResults && (
                    <div className="space-y-3">
                      <div className="text-xs font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                        النتائج المطابقة: {searchResults.totalHits}
                      </div>
                      <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg max-h-80 overflow-y-auto">
                        {searchResults.hits.map((h: any) => (
                          <div key={`${h.category}-${h.id}`} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                            <div>
                              <div className="font-black text-slate-900 dark:text-white">{h.title}</div>
                              <div className="text-[11px] text-slate-500">
                                {h.categoryLabel} · {h.subtitle}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setInspectedRecord(h)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-[#1d4a72] text-[11px] font-bold cursor-pointer shrink-0"
                            >
                              <FileText className="w-3 h-3" />
                              استرجاع السجل
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {inspectedRecord && (
                    <div className="p-4 rounded-lg bg-slate-50 dark:bg-[#051426] border border-slate-200 dark:border-[#184468] space-y-2">
                      <div className="flex items-center justify-between text-xs font-black text-slate-900 dark:text-white">
                        <span>تفاصيل السجل المسترجع: {inspectedRecord.title}</span>
                        <button
                          type="button"
                          onClick={() => setInspectedRecord(null)}
                          className="text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        >
                          إغلاق
                        </button>
                      </div>
                      <pre dir="ltr" className="text-[11px] font-mono text-slate-700 dark:text-cyan-200 overflow-x-auto max-h-60">
                        {JSON.stringify(inspectedRecord.record, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 09: LIVE APP SYNC MONITOR                         */}
              {/* ========================================================= */}
              {activeSection === "sync_monitor" && syncSnap && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        09. مراقبة مزامنة بيانات التطبيقات الحية
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        متابعة قنوات WebSocket و SSE الفورية التي تربط مركز المالك بتطبيقات المدراء والموظفين في الخلفية.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSyncBroadcast()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      بث مزامنة فورية لكل التطبيقات
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">إصدار المزامنة الحالي</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">v{syncSnap.currentVersion}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">عملاء WebSocket المتصلون</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{syncSnap.activeWsClients}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">عملاء SSE والرادار</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{syncSnap.activeSseClients}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">إجمالي عمليات البث</div>
                      <div className="text-base font-black text-slate-900 dark:text-white tabular-nums">{syncSnap.totalBroadcasts}</div>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                    {(syncSnap.recentEvents || []).length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        لم تُسجل أحداث مزامنة بعد منذ بدء الخادم.
                      </div>
                    ) : (
                      syncSnap.recentEvents.map((ev: any) => (
                        <div key={ev.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="font-mono font-bold text-[#0b5345] dark:text-cyan-300">v{ev.version}</span>{" "}
                            · <span className="font-bold text-slate-900 dark:text-white">{ev.method}</span>{" "}
                            <span className="font-mono text-[11px] text-slate-500">{ev.sourcePath}</span>
                            <div className="text-[11px] text-slate-500">الموارد: {(ev.resources || []).join("، ")}</div>
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">{formatDateTimeAr(ev.at)}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 10: OPERATIONS AUDIT LOG                          */}
              {/* ========================================================= */}
              {activeSection === "operations_audit" && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <div>
                      <h3 className="text-sm font-black text-slate-900 dark:text-white">
                        10. سجل عمليات الحفظ والتعديل والحذف والاستعادة
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        توثيق دائم لجميع العمليات الحساسة ومحاولات الوصول المصدودة.
                      </p>
                    </div>
                    <input
                      type="text"
                      value={auditFilter}
                      onChange={(e) => setAuditFilter(e.target.value)}
                      placeholder="تصفية السجل..."
                      className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg max-h-[460px] overflow-y-auto">
                    {(overview?.auditLogs || [])
                      .filter(
                        (l: any) =>
                          !auditFilter.trim() ||
                          `${l.summary} ${l.operation} ${l.actorName}`.toLowerCase().includes(auditFilter.toLowerCase())
                      )
                      .map((l: any) => (
                        <div key={l.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">{l.summary}</div>
                            <div className="text-[11px] text-slate-500">
                              {l.operation} · المنفّذ: {l.actorName} ({l.actorRole}) · {l.ownerApproved ? "بموافقة المالك" : "مصدود أمنياً"}
                            </div>
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums shrink-0">{formatDateTimeAr(l.at)}</div>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 11: DATA PROTECTION & AES-256-GCM ENCRYPTION      */}
              {/* ========================================================= */}
              {activeSection === "encryption_security" && policy && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      11. حماية البيانات وتشفيرها (AES-256-GCM)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      مفتاح التشفير الرئيسي محفوظ على الخادم بصلاحيات 0600 ولا يُكشف للواجهة الأمامية إطلاقاً.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">خوارزمية التشفير المعتمدة</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white font-mono mt-1">{policy.encryptionAlgorithm}</div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">إصدار وبصمة المفتاح النشط</div>
                      <div className="text-sm font-black text-slate-900 dark:text-white font-mono mt-1 tabular-nums">
                        v{policy.keyVersion} · {policy.keyFingerprint}
                      </div>
                    </div>
                    <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468]">
                      <div className="text-slate-500">عزل الصلاحيات</div>
                      <div className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-1">
                        حصري للمالك · HTTP 403 لغير المالك
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleCryptoSelfTest()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0b5345] text-white text-xs font-black cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      تشغيل اختبار التشفير الفعلي الآن
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmRotateOpen(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-amber-500 text-amber-800 dark:text-amber-300 text-xs font-black cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      تدوير مفتاح التشفير الرئيسي
                    </button>
                  </div>

                  {cryptoTestResult && (
                    <div className="p-3.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200">
                      {cryptoTestResult.detail} ({cryptoTestResult.durationMs}ms · البصمة: {cryptoTestResult.fingerprint})
                    </div>
                  )}

                  {confirmRotateOpen && (
                    <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        تأكيد موافقة المالك الصريحة لتدوير مفتاح التشفير الرئيسي للنسخ المستقبلية؟
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmRotateOpen(false)}
                          className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleRotateKey()}
                          className="px-4 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-black cursor-pointer"
                        >
                          تأكيد تدوير المفتاح
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* ========================================================= */}
              {/* SECTION 12: CAPACITY MANAGEMENT & MILLIONS-SCALE PLANNER  */}
              {/* ========================================================= */}
              {activeSection === "capacity_scaling" && storageCap && (
                <div className="bg-white dark:bg-[#081d33] border border-slate-200 dark:border-[#184468] rounded-xl p-5 space-y-5">
                  <div className="border-b border-slate-200 dark:border-[#163d60] pb-3">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">
                      12. إدارة سعة التخزين والتوسع المستقبلي لملايين السجلات
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      تخطيط السعة التنبؤي مع قفل صارم يمنع حذف أي بيانات تلقائياً عند الامتلاء، ومسار ترقية سلس دون توقف عند التوسع لملايين السجلات.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">السعة المخصصة للتنبيه (GB)</label>
                      <input
                        type="number"
                        min={5}
                        max={100000}
                        value={quotaGb}
                        onChange={(e) => setQuotaGb(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">نسبة التنبيه المبكر (%)</label>
                      <input
                        type="number"
                        min={50}
                        max={95}
                        value={warningPct}
                        onChange={(e) => setWarningPct(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">دورة اختبار الاستعادة (أيام)</label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={restoreTestDays}
                        onChange={(e) => setRestoreTestDays(Number(e.target.value))}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-[#1d4a72] bg-slate-50 dark:bg-[#051426] text-slate-900 dark:text-white tabular-nums"
                      />
                    </div>
                    <div className="flex items-end">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleSaveCapacity()}
                        className="w-full py-2 rounded-lg bg-[#0b5345] text-white font-black cursor-pointer"
                      >
                        حفظ خطة السعة
                      </button>
                    </div>
                  </div>

                  {/* Millions-of-Records Projection Matrix */}
                  <div className="space-y-2">
                    <div className="text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums">
                      توقعات التخزين التوسعي (متوسط حجم السجل الحالي: {storageCap.capacityPlanning.avgBytesPerRecord} بايت)
                    </div>
                    <div className="overflow-x-auto border border-slate-200 dark:border-[#184468] rounded-lg">
                      <table className="w-full text-xs text-right">
                        <thead className="bg-slate-50 dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-[#184468]">
                          <tr>
                            <th className="px-3 py-2.5 font-black">حجم النمو المستقبلي</th>
                            <th className="px-3 py-2.5 font-black">الحجم التقديري</th>
                            <th className="px-3 py-2.5 font-black">البنية التحتية الموصى بها</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 dark:divide-[#163d60]">
                          {storageCap.capacityPlanning.projections.map((p: any, i: number) => (
                            <tr key={i}>
                              <td className="px-3 py-2.5 font-black text-slate-900 dark:text-white">{p.scaleLabel}</td>
                              <td className="px-3 py-2.5 font-mono tabular-nums">{p.estimatedDbGb} GB</td>
                              <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{p.recommendedTier}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-200 dark:divide-[#163d60] border border-slate-200 dark:border-[#184468] rounded-lg">
                    {storageCap.capacityPlanning.scalingArchitectureOptions.map((opt: any, i: number) => (
                      <div key={i} className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                        <div>
                          <div className="font-black text-slate-900 dark:text-white">{opt.tier}</div>
                          <div className="text-[11px] text-slate-500">{opt.capacity}</div>
                        </div>
                        <span className="text-[11px] font-black text-[#0b5345] dark:text-cyan-300 shrink-0">{opt.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
