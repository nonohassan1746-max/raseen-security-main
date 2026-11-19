import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileJson,
  FileSpreadsheet,
  FolderPlus,
  Globe,
  History,
  Image as ImageIcon,
  KeyRound,
  Layers,
  Lock,
  Monitor,
  Palette,
  Plus,
  Power,
  Printer,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  AppDesignConfig,
  AppDesignFontFamily,
  AuthUser,
  DynamicFieldDefinition,
  DynamicFieldType,
  DynamicModuleDefinition,
  ManagerPermissionKey,
  OrganizationAnalyticsReport,
  OrganizationCategory,
  OrganizationConfigPayload,
  OrganizationOperationMode,
  OrganizationRecord,
  OrganizationReportPeriod,
  OrganizationSectionRule,
  OrganizationSubscriptionPlan,
  OrganizationTargetApps,
  SavedOrganizationReportRecord,
} from "../types";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";

type HubSubTab = "monitor" | "design" | "sections" | "users" | "reports";
type DesignEditorPanel = "identity" | "login" | "manager" | "employee";
type PreviewMode = "login" | "manager" | "employee";

interface OwnerOrganizationsHubProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
  onOpenInDesignStudio?: (orgId: string) => void;
}

const OPERATION_MODE_LABELS: Record<OrganizationOperationMode, string> = {
  both: "تطبيق موحد + تطبيق مستقل",
  unified: "تطبيق موحد فقط",
  standalone: "تطبيق مستقل فقط",
};

const CATEGORY_LABELS: Record<OrganizationCategory, string> = {
  government: "جهة حكومية / وزارة",
  company: "شركة خاصة",
  authority: "هيئة / مؤسسة عامة",
  institution: "مؤسسة / قطاع",
};

const PLAN_LABELS: Record<OrganizationSubscriptionPlan, string> = {
  trial: "تجريبي",
  standard: "قياسي",
  enterprise: "مؤسسي (Enterprise)",
  government: "حكومي شامل",
  custom: "مخصص",
};

const TARGET_APP_LABELS: Record<OrganizationTargetApps, string> = {
  both: "التطبيقان معاً (المدير والموظفين)",
  employee: "تطبيق الموظفين فقط",
  manager: "تطبيق المدير فقط",
};

const FONT_OPTIONS: AppDesignFontFamily[] = [
  "Tajawal",
  "Cairo",
  "IBM Plex Sans Arabic",
  "Almarai",
  "Noto Kufi Arabic",
  "Readex Pro",
];

const MANAGER_PERMISSION_LABELS: { key: ManagerPermissionKey; label: string }[] = [
  { key: "control_center", label: "مركز التحكم والقيادة" },
  { key: "dashboard", label: "لوحة المؤشرات" },
  { key: "employees", label: "إدارة الموظفين" },
  { key: "attendance", label: "الحضور والانصراف" },
  { key: "shifts", label: "الورديات والمناوبات" },
  { key: "incidents", label: "البلاغات والحوادث" },
  { key: "risks", label: "إدارة المخاطر" },
  { key: "violations", label: "المخالفات والجزاءات" },
  { key: "equipment", label: "معدات السلامة" },
  { key: "circulars", label: "التعاميم الرسمية" },
  { key: "site_handover", label: "استلام وتسليم المواقع" },
  { key: "leave_permissions", label: "الاستئذان والإجازات" },
  { key: "fingerprint_corrections", label: "تعديل البصمة" },
  { key: "radar", label: "الرادار والتتبع" },
  { key: "ministry_geofence", label: "النطاق الجغرافي" },
  { key: "training_first_aid", label: "التدريب والإسعافات" },
  { key: "ai_center", label: "المركز الذكي" },
  { key: "reports", label: "التقارير" },
  { key: "settings", label: "إعدادات الجهة" },
  { key: "branding", label: "هوية الجهة" },
];

function formatDateTimeAr(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("ar-SA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function readImageAsDataUrl(file: File, maxDimension = 1400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
    reader.onload = () => {
      const src = String(reader.result || "");
      const img = new Image();
      img.onerror = () => resolve(src);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height, 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(src);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const isPng = file.type === "image/png" && maxDimension <= 512;
        resolve(canvas.toDataURL(isPng ? "image/png" : "image/jpeg", quality));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function downloadTextFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const OwnerOrganizationsHub: React.FC<OwnerOrganizationsHubProps> = ({
  onNotify,
  onChanged,
  onOpenInDesignStudio,
}) => {
  const { user } = useAuth();
  const { refreshBranding, refreshAppDesign, refreshUnifiedOrganizations } = useSettings();

  const [subTab, setSubTab] = useState<HubSubTab>("monitor");
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrgId, setSelectedOrgId] = useState<string>("raseen-default");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "suspended">("all");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [updatingModeOrgId, setUpdatingModeOrgId] = useState<string | null>(null);

  // Create Organization Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creatingOrg, setCreatingOrg] = useState(false);
  const [newOrgForm, setNewOrgForm] = useState({
    name: "",
    englishName: "",
    slug: "",
    category: "company" as OrganizationCategory,
    operationMode: "both" as OrganizationOperationMode,
    departmentName: "إدارة الأمن والسلامة",
    primaryColor: "#0a2540",
    secondaryColor: "#0891b2",
    accentColor: "#22d3ee",
    contactName: "",
    contactPhone: "",
    contactEmail: "",
    plan: "standard" as OrganizationSubscriptionPlan,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: `${new Date().getFullYear() + 1}-${new Date().toISOString().slice(5, 10)}`,
    maxUsers: 100,
    priceLabel: "",
    createManagerNow: true,
    managerName: "",
    managerUsername: "",
    managerPhone: "",
    managerPassword: "",
    managerTitle: "",
  });

  // Design Studio State (cloned from selected org draft)
  const [designPanel, setDesignPanel] = useState<DesignEditorPanel>("identity");
  const [previewMode, setPreviewMode] = useState<PreviewMode>("login");
  const [draftConfig, setDraftConfig] = useState<OrganizationConfigPayload | null>(null);
  const [draftDirty, setDraftDirty] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishingDraft, setPublishingDraft] = useState(false);
  const [publishNote, setPublishNote] = useState("");
  const [rollingBackId, setRollingBackId] = useState<string | null>(null);

  // Sections State
  const [customSections, setCustomSections] = useState<DynamicModuleDefinition[]>([]);
  const [loadingSections, setLoadingSections] = useState(false);
  const [creatingSection, setCreatingSection] = useState(false);
  const [newSectionForm, setNewSectionForm] = useState({
    title: "",
    description: "",
    instructions: "",
    targetApps: "both" as OrganizationTargetApps,
    published: false,
    fields: [
      { id: "f1", key: "subject", label: "عنوان الطلب / البلاغ", type: "text" as DynamicFieldType, required: true, order: 0 },
      { id: "f2", key: "details", label: "التفاصيل والملاحظات", type: "textarea" as DynamicFieldType, required: false, order: 1 },
    ] as DynamicFieldDefinition[],
  });

  // Org Users & Subscription State
  const [orgUsers, setOrgUsers] = useState<AuthUser[]>([]);
  const [loadingOrgUsers, setLoadingOrgUsers] = useState(false);
  const [savingUser, setSavingUser] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    name: "",
    username: "",
    phone: "",
    employeeId: "",
    password: "",
    role: "employee" as "manager" | "employee",
    title: "",
    isPrimaryManager: false,
    permissions: MANAGER_PERMISSION_LABELS.map((p) => p.key) as ManagerPermissionKey[],
  });
  const [editingPermsUser, setEditingPermsUser] = useState<AuthUser | null>(null);
  const [editingPermsList, setEditingPermsList] = useState<ManagerPermissionKey[]>([]);
  const [subForm, setSubForm] = useState({
    name: "",
    englishName: "",
    slug: "",
    category: "company" as OrganizationCategory,
    contactName: "",
    contactPhone: "",
    contactEmail: "",
    plan: "standard" as OrganizationSubscriptionPlan,
    startDate: "",
    endDate: "",
    maxUsers: 100,
    priceLabel: "",
    notes: "",
  });
  const [savingSub, setSavingSub] = useState(false);

  // Analytics & Reports State
  const [reportPeriod, setReportPeriod] = useState<OrganizationReportPeriod>("monthly");
  const [reportDate, setReportDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [reportData, setReportData] = useState<OrganizationAnalyticsReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [savedReports, setSavedReports] = useState<SavedOrganizationReportRecord[]>([]);

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const loginBgInputRef = useRef<HTMLInputElement | null>(null);

  const authHeaders = useCallback((): Record<string, string> => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (user?.id) h["x-user-id"] = user.id;
    if (user?.role) h["x-user-role"] = user.role;
    return h;
  }, [user?.id, user?.role]);

  const loadOrganizations = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/owner/organizations", {
        cache: "no-store",
        headers: authHeaders(),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحميل قائمة الجهات والشركات."));
        return;
      }
      const list = Array.isArray(data.organizations) ? (data.organizations as OrganizationRecord[]) : [];
      setOrganizations(list);
      setSelectedOrgId((prev) => (list.some((o) => o.id === prev) ? prev : list[0]?.id || "raseen-default"));
    } catch (err: any) {
      onNotify("error", err?.message || "خطأ في الاتصال بالخادم.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [authHeaders, onNotify]);

  useEffect(() => {
    void loadOrganizations();
  }, [loadOrganizations]);

  const selectedOrg = useMemo(
    () => organizations.find((o) => o.id === selectedOrgId) || organizations[0] || null,
    [organizations, selectedOrgId]
  );

  // Sync draft editor & subscription form when selected org changes
  useEffect(() => {
    if (!selectedOrg) return;
    setDraftConfig(JSON.parse(JSON.stringify(selectedOrg.configState.draft)));
    setDraftDirty(false);
    setSubForm({
      name: selectedOrg.name || "",
      englishName: selectedOrg.englishName || "",
      slug: selectedOrg.slug || "",
      category: selectedOrg.category || "company",
      contactName: selectedOrg.contactName || "",
      contactPhone: selectedOrg.contactPhone || "",
      contactEmail: selectedOrg.contactEmail || "",
      plan: selectedOrg.subscription.plan,
      startDate: selectedOrg.subscription.startDate,
      endDate: selectedOrg.subscription.endDate,
      maxUsers: selectedOrg.subscription.maxUsers,
      priceLabel: selectedOrg.subscription.priceLabel || "",
      notes: selectedOrg.subscription.notes || "",
    });
  }, [selectedOrg?.id, selectedOrg?.updatedAt]);

  const loadOrgSections = useCallback(
    async (orgId: string) => {
      if (!orgId) return;
      setLoadingSections(true);
      try {
        const res = await fetch(`/api/owner/organizations/${encodeURIComponent(orgId)}/sections`, {
          cache: "no-store",
          headers: authHeaders(),
        });
        const data = await safeReadJson<any>(res, {});
        if (res.ok) {
          setCustomSections(Array.isArray(data.customSections) ? data.customSections : []);
        }
      } finally {
        setLoadingSections(false);
      }
    },
    [authHeaders]
  );

  const loadOrgUsers = useCallback(
    async (orgId: string) => {
      if (!orgId) return;
      setLoadingOrgUsers(true);
      try {
        const res = await fetch(`/api/owner/organizations/${encodeURIComponent(orgId)}/users`, {
          cache: "no-store",
          headers: authHeaders(),
        });
        const data = await safeReadJson<any>(res, {});
        if (res.ok) {
          setOrgUsers(Array.isArray(data.users) ? data.users : []);
        }
      } finally {
        setLoadingOrgUsers(false);
      }
    },
    [authHeaders]
  );

  const loadAnalyticsReport = useCallback(
    async (period: OrganizationReportPeriod, dateStr: string) => {
      setLoadingReport(true);
      try {
        const [repRes, savedRes] = await Promise.all([
          fetch(
            `/api/owner/organizations/analytics/reports?period=${encodeURIComponent(period)}&date=${encodeURIComponent(dateStr)}`,
            { cache: "no-store", headers: authHeaders() }
          ),
          fetch("/api/owner/organizations/analytics/reports/saved", {
            cache: "no-store",
            headers: authHeaders(),
          }),
        ]);
        const repData = await safeReadJson<any>(repRes, {});
        if (repRes.ok && repData.report) {
          setReportData(repData.report as OrganizationAnalyticsReport);
        }
        const savedData = await safeReadJson<any>(savedRes, {});
        if (savedRes.ok && Array.isArray(savedData.reports)) {
          setSavedReports(savedData.reports);
        }
      } finally {
        setLoadingReport(false);
      }
    },
    [authHeaders]
  );

  useEffect(() => {
    if (subTab === "sections" && selectedOrg?.id) {
      void loadOrgSections(selectedOrg.id);
    } else if (subTab === "users" && selectedOrg?.id) {
      void loadOrgUsers(selectedOrg.id);
    } else if (subTab === "reports") {
      void loadAnalyticsReport(reportPeriod, reportDate);
    }
  }, [subTab, selectedOrg?.id, reportPeriod, reportDate, loadOrgSections, loadOrgUsers, loadAnalyticsReport]);

  // Computed KPI totals
  const kpis = useMemo(() => {
    const total = organizations.length;
    const active = organizations.filter((o) => o.status === "active").length;
    const suspended = total - active;
    const totalUsers = organizations.reduce((acc, o) => acc + (o.stats?.totalUsers || 0), 0);
    const totalManagers = organizations.reduce((acc, o) => acc + (o.stats?.managersCount || 0), 0);
    const totalEmployees = organizations.reduce((acc, o) => acc + (o.stats?.employeesCount || 0), 0);
    return { total, active, suspended, totalUsers, totalManagers, totalEmployees };
  }, [organizations]);

  const filteredOrganizations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return organizations.filter((org) => {
      if (statusFilter !== "all" && org.status !== statusFilter) return false;
      if (!q) return true;
      return (
        org.name.toLowerCase().includes(q) ||
        (org.englishName || "").toLowerCase().includes(q) ||
        org.slug.toLowerCase().includes(q) ||
        org.code.toLowerCase().includes(q)
      );
    });
  }, [organizations, searchQuery, statusFilter]);

  const buildOrgUrl = (slug: string, standalone = false) => {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    if (standalone) {
      return `${origin}/?org=${encodeURIComponent(slug)}&mode=standalone`;
    }
    return slug === "raseen" ? `${origin}/` : `${origin}/?org=${encodeURIComponent(slug)}`;
  };

  const handleCopyOrgUrl = async (slug: string, standalone = false) => {
    const url = buildOrgUrl(slug, standalone);
    const key = standalone ? `${slug}:standalone` : slug;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedSlug(key);
      onNotify("success", `تم نسخ ${standalone ? "رابط التطبيق المستقل" : "رابط الجهة"}: ${url}`);
      setTimeout(() => setCopiedSlug((prev) => (prev === key ? null : prev)), 2200);
    } catch {
      onNotify("error", "تعذر النسخ التلقائي — يمكنك نسخ الرابط يدوياً.");
    }
  };

  const handleUpdateOperationMode = async (
    org: OrganizationRecord,
    nextMode: OrganizationOperationMode
  ) => {
    setUpdatingModeOrgId(org.id);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(org.id)}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ operationMode: nextMode }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحديث طريقة تشغيل الجهة."));
        return;
      }
      onNotify(
        "success",
        `تم تحديث طريقة تشغيل "${org.name}" إلى: ${OPERATION_MODE_LABELS[nextMode]}.`
      );
      await loadOrganizations(true);
      await refreshUnifiedOrganizations();
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    } finally {
      setUpdatingModeOrgId(null);
    }
  };

  const handleCreateOrganization = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOrgForm.name.trim()) {
      onNotify("error", "يرجى إدخال اسم الجهة أو الشركة.");
      return;
    }
    setCreatingOrg(true);
    try {
      const res = await fetch("/api/owner/organizations", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          name: newOrgForm.name.trim(),
          englishName: newOrgForm.englishName.trim(),
          slug: newOrgForm.slug.trim(),
          category: newOrgForm.category,
          operationMode: newOrgForm.operationMode,
          departmentName: newOrgForm.departmentName.trim(),
          primaryColor: newOrgForm.primaryColor,
          secondaryColor: newOrgForm.secondaryColor,
          accentColor: newOrgForm.accentColor,
          contactName: newOrgForm.contactName.trim(),
          contactPhone: newOrgForm.contactPhone.trim(),
          contactEmail: newOrgForm.contactEmail.trim(),
          subscription: {
            plan: newOrgForm.plan,
            startDate: newOrgForm.startDate,
            endDate: newOrgForm.endDate,
            maxUsers: Number(newOrgForm.maxUsers) || 100,
            priceLabel: newOrgForm.priceLabel.trim(),
          },
          initialManager: newOrgForm.createManagerNow
            ? {
                enabled: true,
                name: newOrgForm.managerName.trim(),
                username: newOrgForm.managerUsername.trim(),
                phone: newOrgForm.managerPhone.trim(),
                password: newOrgForm.managerPassword,
                title: newOrgForm.managerTitle.trim(),
              }
            : { enabled: false },
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر إنشاء الجهة الجديدة."));
        return;
      }
      onNotify("success", data.message || "تم إنشاء الجهة بنجاح.");
      setShowCreateModal(false);
      setNewOrgForm((prev) => ({
        ...prev,
        name: "",
        englishName: "",
        slug: "",
        contactName: "",
        contactPhone: "",
        contactEmail: "",
        priceLabel: "",
        managerName: "",
        managerUsername: "",
        managerPhone: "",
        managerPassword: "",
        managerTitle: "",
      }));
      await loadOrganizations(true);
      if (data.organization?.id) {
        setSelectedOrgId(data.organization.id);
      }
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "خطأ في الاتصال بالخادم.");
    } finally {
      setCreatingOrg(false);
    }
  };

  const handleToggleOrgStatus = async (org: OrganizationRecord) => {
    const nextStatus = org.status === "active" ? "suspended" : "active";
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(org.id)}/toggle-status`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تغيير حالة الجهة."));
        return;
      }
      onNotify("success", data.message || "تم تحديث حالة الجهة.");
      await loadOrganizations(true);
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  const handleDeleteOrg = async (org: OrganizationRecord) => {
    if (org.isDefaultRaseen) {
      onNotify("error", "لا يمكن حذف منظومة رَصِين الافتراضية الأساسية.");
      return;
    }
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(org.id)}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حذف الجهة."));
        return;
      }
      onNotify("success", data.message || "تم حذف الجهة بنجاح.");
      await loadOrganizations(true);
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  // Draft Config Mutation Helpers
  const updateDraft = (updater: (prev: OrganizationConfigPayload) => OrganizationConfigPayload) => {
    setDraftConfig((prev) => {
      if (!prev) return prev;
      setDraftDirty(true);
      return updater(prev);
    });
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file, 420, 0.88);
      updateDraft((prev) => ({
        ...prev,
        identity: { ...prev.identity, logoDataUrl: dataUrl },
      }));
      onNotify("success", "تم تحميل الشعار في المسودة — يمكنك معاينته الآن قبل النشر.");
    } catch {
      onNotify("error", "تعذر معالجة ملف الشعار.");
    } finally {
      e.target.value = "";
    }
  };

  const handleLoginBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await readImageAsDataUrl(file, 1440, 0.8);
      updateDraft((prev) => ({
        ...prev,
        loginDesign: { ...prev.loginDesign, loginBgImageUrl: dataUrl },
      }));
      setPreviewMode("login");
      onNotify("success", "تم تحميل خلفية شاشة تسجيل الدخول في المسودة للمعاينة.");
    } catch {
      onNotify("error", "تعذر معالجة صورة الخلفية.");
    } finally {
      e.target.value = "";
    }
  };

  const handleSaveDraft = async (): Promise<boolean> => {
    if (!selectedOrg || !draftConfig) return false;
    setSavingDraft(true);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/design/draft`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ config: draftConfig }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ المسودة."));
        return false;
      }
      setDraftDirty(false);
      onNotify("success", data.message || "تم حفظ المسودة للمعاينة.");
      await loadOrganizations(true);
      return true;
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
      return false;
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublishDraft = async () => {
    if (!selectedOrg || !draftConfig) return;
    if (draftDirty) {
      const saved = await handleSaveDraft();
      if (!saved) return;
    }
    setPublishingDraft(true);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/design/publish`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ note: publishNote.trim() || undefined }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر نشر التحديث."));
        return;
      }
      setPublishNote("");
      setDraftDirty(false);
      onNotify("success", data.message || "تم اعتماد ونشر تحديث الجهة بنجاح.");
      await loadOrganizations(true);
      await Promise.all([refreshBranding(user), refreshAppDesign(user)]);
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    } finally {
      setPublishingDraft(false);
    }
  };

  const handleRollbackDesign = async (snapshotId: string) => {
    if (!selectedOrg) return;
    setRollingBackId(snapshotId);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/design/rollback`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ snapshotId }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر استرجاع الإصدار."));
        return;
      }
      onNotify("success", data.message || "تم استرجاع الإصدار السابق بنجاح.");
      await loadOrganizations(true);
      await Promise.all([refreshBranding(user), refreshAppDesign(user)]);
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    } finally {
      setRollingBackId(null);
    }
  };

  // Sections Handlers
  const handleCreateCustomSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    if (newSectionForm.title.trim().length < 2) {
      onNotify("error", "يرجى إدخال اسم القسم المخصص.");
      return;
    }
    setCreatingSection(true);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/sections`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          title: newSectionForm.title.trim(),
          description: newSectionForm.description.trim(),
          instructions: newSectionForm.instructions.trim(),
          targetApps: newSectionForm.targetApps,
          published: newSectionForm.published,
          fields: newSectionForm.fields,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر إنشاء القسم المخصص."));
        return;
      }
      onNotify("success", data.message || "تم إنشاء القسم بنجاح.");
      setNewSectionForm({
        title: "",
        description: "",
        instructions: "",
        targetApps: "both",
        published: false,
        fields: [
          { id: `f-${Date.now()}-1`, key: "subject", label: "عنوان الطلب / البلاغ", type: "text", required: true, order: 0 },
          { id: `f-${Date.now()}-2`, key: "details", label: "التفاصيل والملاحظات", type: "textarea", required: false, order: 1 },
        ],
      });
      await loadOrgSections(selectedOrg.id);
      await loadOrganizations(true);
      onChanged?.();
    } finally {
      setCreatingSection(false);
    }
  };

  const handleUpdateCustomSection = async (
    mod: DynamicModuleDefinition,
    patch: Partial<{ enabled: boolean; published: boolean; targetApps: OrganizationTargetApps }>
  ) => {
    if (!selectedOrg) return;
    try {
      const res = await fetch(
        `/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/sections/${encodeURIComponent(mod.id)}`,
        {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify(patch),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحديث القسم."));
        return;
      }
      onNotify("success", data.message || "تم تحديث القسم.");
      await loadOrgSections(selectedOrg.id);
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  const handleDeleteCustomSection = async (mod: DynamicModuleDefinition) => {
    if (!selectedOrg) return;
    try {
      const res = await fetch(
        `/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/sections/${encodeURIComponent(mod.id)}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حذف القسم."));
        return;
      }
      onNotify("success", data.message || "تم حذف القسم.");
      await loadOrgSections(selectedOrg.id);
      await loadOrganizations(true);
      onChanged?.();
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  // Users & Subscription Handlers
  const handleCreateOrgUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    setSavingUser(true);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/users`, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({
          name: newUserForm.name.trim(),
          username: newUserForm.username.trim() || undefined,
          phone: newUserForm.phone.trim() || undefined,
          employeeId: newUserForm.employeeId.trim() || undefined,
          password: newUserForm.password,
          role: newUserForm.role,
          title: newUserForm.title.trim() || undefined,
          isPrimaryManager: newUserForm.role === "manager" ? newUserForm.isPrimaryManager : false,
          permissions: newUserForm.role === "manager" ? newUserForm.permissions : undefined,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر إنشاء الحساب داخل الجهة."));
        return;
      }
      onNotify("success", data.message || "تم إنشاء الحساب بنجاح.");
      setNewUserForm({
        name: "",
        username: "",
        phone: "",
        employeeId: "",
        password: "",
        role: "employee",
        title: "",
        isPrimaryManager: false,
        permissions: MANAGER_PERMISSION_LABELS.map((p) => p.key),
      });
      await loadOrgUsers(selectedOrg.id);
      await loadOrganizations(true);
    } finally {
      setSavingUser(false);
    }
  };

  const handleToggleOrgUserStatus = async (u: AuthUser) => {
    if (!selectedOrg) return;
    const nextStatus = u.status === "active" ? "suspended" : "active";
    try {
      const res = await fetch(
        `/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/users/${encodeURIComponent(u.id)}`,
        {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحديث حالة الحساب."));
        return;
      }
      onNotify("success", data.message || "تم تحديث حالة الحساب.");
      await loadOrgUsers(selectedOrg.id);
      await loadOrganizations(true);
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  const handleSaveManagerPermissions = async () => {
    if (!selectedOrg || !editingPermsUser) return;
    try {
      const res = await fetch(
        `/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/users/${encodeURIComponent(editingPermsUser.id)}`,
        {
          method: "PUT",
          headers: authHeaders(),
          body: JSON.stringify({ permissions: editingPermsList }),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ صلاحيات المدير."));
        return;
      }
      onNotify("success", data.message || "تم تحديث صلاحيات المدير بنجاح.");
      setEditingPermsUser(null);
      await loadOrgUsers(selectedOrg.id);
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  const handleArchiveOrgUser = async (u: AuthUser) => {
    if (!selectedOrg) return;
    try {
      const res = await fetch(
        `/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}/users/${encodeURIComponent(u.id)}`,
        {
          method: "DELETE",
          headers: authHeaders(),
        }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر أرشفة الحساب."));
        return;
      }
      onNotify("success", data.message || "تم إيقاف وأرشفة الحساب.");
      await loadOrgUsers(selectedOrg.id);
      await loadOrganizations(true);
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر الاتصال بالخادم.");
    }
  };

  const handleSaveSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    setSavingSub(true);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrg.id)}`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({
          name: subForm.name.trim(),
          englishName: subForm.englishName.trim(),
          slug: selectedOrg.isDefaultRaseen ? undefined : subForm.slug.trim(),
          category: subForm.category,
          contactName: subForm.contactName.trim(),
          contactPhone: subForm.contactPhone.trim(),
          contactEmail: subForm.contactEmail.trim(),
          subscription: {
            plan: subForm.plan,
            startDate: subForm.startDate,
            endDate: subForm.endDate,
            maxUsers: Number(subForm.maxUsers) || 100,
            priceLabel: subForm.priceLabel.trim(),
            notes: subForm.notes.trim(),
          },
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ بيانات الجهة والاشتراك."));
        return;
      }
      onNotify("success", data.message || "تم حفظ بيانات الجهة والاشتراك بنجاح.");
      await loadOrganizations(true);
      onChanged?.();
    } finally {
      setSavingSub(false);
    }
  };

  // Reports Export & Save
  const handleExportCsv = () => {
    if (!reportData) return;
    const headers = [
      "الرمز",
      "اسم الجهة",
      "الرابط",
      "التصنيف",
      "الحالة",
      "باقة الاشتراك",
      "تاريخ انتهاء الاشتراك",
      "إجمالي المستخدمين",
      "المدراء",
      "الموظفون",
      "الحد الأقصى",
      "نسبة الاستهلاك %",
      "عمليات الفترة",
      "السجلات التشغيلية",
      "آخر نشاط",
    ];
    const rows = reportData.organizations.map((r) => [
      r.code,
      r.name,
      `/?org=${r.slug}`,
      CATEGORY_LABELS[r.category] || r.category,
      r.status === "active" ? "نشطة" : "موقوفة",
      PLAN_LABELS[r.subscriptionPlan] || r.subscriptionPlan,
      r.endDate,
      String(r.totalUsers),
      String(r.managersCount),
      String(r.employeesCount),
      String(r.maxUsers),
      `${r.seatUsagePercent}%`,
      String(r.periodEventsCount),
      String(r.recordsCount),
      r.lastActivityAt ? formatDateTimeAr(r.lastActivityAt) : "—",
    ]);
    const csvLines = [headers, ...rows]
      .map((cols) => cols.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(","))
      .join("\n");
    downloadTextFile(
      `raseen-orgs-report-${reportData.period}-${reportData.referenceDate}.csv`,
      `\uFEFF${csvLines}`,
      "text/csv;charset=utf-8;"
    );
    onNotify("success", "تم تصدير التقرير بصيغة CSV (متوافق مع Excel العربي).");
  };

  const handleExportJson = () => {
    if (!reportData) return;
    downloadTextFile(
      `raseen-orgs-report-${reportData.period}-${reportData.referenceDate}.json`,
      JSON.stringify(reportData, null, 2),
      "application/json;charset=utf-8;"
    );
    onNotify("success", "تم تصدير بيانات التقرير بصيغة JSON.");
  };

  const handleSaveReportSnapshot = async () => {
    setSavingReport(true);
    try {
      const res = await fetch("/api/owner/organizations/analytics/reports/save", {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify({ period: reportPeriod, date: reportDate }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ التقرير."));
        return;
      }
      onNotify("success", data.message || "تم حفظ التقرير في أرشيف المالك.");
      await loadAnalyticsReport(reportPeriod, reportDate);
    } finally {
      setSavingReport(false);
    }
  };

  const updateAppDesignField = (
    target: "manager" | "employee",
    patch: Partial<AppDesignConfig>
  ) => {
    updateDraft((prev) => ({
      ...prev,
      managerDesign: target === "manager" ? { ...prev.managerDesign, ...patch } : prev.managerDesign,
      employeeDesign: target === "employee" ? { ...prev.employeeDesign, ...patch } : prev.employeeDesign,
    }));
  };

  const updateSectionRule = (tabId: string, patch: Partial<OrganizationSectionRule>) => {
    updateDraft((prev) => ({
      ...prev,
      sectionRules: prev.sectionRules.map((r) => (r.tabId === tabId ? { ...r, ...patch } : r)),
    }));
  };

  const previewEnabledSections = useMemo(() => {
    if (!draftConfig) return [];
    const target = previewMode === "manager" ? "manager" : "employee";
    return draftConfig.sectionRules.filter(
      (r) => r.enabled && (r.targetApps === "both" || r.targetApps === target)
    );
  }, [draftConfig, previewMode]);

  return (
    <div dir="rtl" className="space-y-5">
      {/* Top Executive KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold">
            <span>إجمالي الجهات والشركات</span>
            <Building2 className="w-4 h-4 text-[#0891b2]" />
          </div>
          <div className="mt-2 text-2xl font-black text-[#0a2540] dark:text-white tabular-nums">
            {kpis.total}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            جهات مستقلة بعزل بيانات كامل
          </div>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold">
            <span>الجهات النشطة حالياً</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
            {kpis.active}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            تعمل مباشرة على نفس الرابط
          </div>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold">
            <span>الجهات الموقوفة</span>
            <ShieldAlert className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-amber-700 dark:text-amber-400 tabular-nums">
            {kpis.suspended}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            ممنوع الدخول لحساباتها مؤقتاً
          </div>
        </div>

        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-bold">
            <span>إجمالي مستخدمي الجهات</span>
            <Users className="w-4 h-4 text-[#0891b2]" />
          </div>
          <div className="mt-2 text-2xl font-black text-[#0a2540] dark:text-white tabular-nums">
            {kpis.totalUsers}
          </div>
          <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            {kpis.totalManagers} مدير • {kpis.totalEmployees} موظف
          </div>
        </div>
      </div>

      {/* Sub-Navigation + Active Org Context Selector */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: "monitor" as HubSubTab, label: "مراقبة وإدارة الجهات", icon: Building2 },
            { id: "design" as HubSubTab, label: "الهوية وشاشة الدخول والمعاينة", icon: Palette },
            { id: "sections" as HubSubTab, label: "الأقسام والصلاحيات", icon: Layers },
            { id: "users" as HubSubTab, label: "الحسابات والاشتراك", icon: Users },
            { id: "reports" as HubSubTab, label: "التقارير والإحصائيات", icon: BarChart3 },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubTab(tab.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? "bg-[#0a2540] text-white dark:bg-cyan-600"
                    : "bg-[#f4f9fd] dark:bg-[#06182c] text-slate-700 dark:text-slate-300 hover:bg-cyan-50 dark:hover:bg-[#0d2d4d]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subTab !== "monitor" && subTab !== "reports" && organizations.length > 0 && (
            <div className="flex items-center gap-2 bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-2.5 h-9">
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">الجهة المحددة:</span>
              <select
                value={selectedOrg?.id || ""}
                onChange={(e) => setSelectedOrgId(e.target.value)}
                className="bg-transparent text-xs font-black text-[#0a2540] dark:text-white focus:outline-none cursor-pointer"
              >
                {organizations.map((org) => (
                  <option key={org.id} value={org.id} className="bg-white dark:bg-[#081d33]">
                    {org.name} ({org.code})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="h-9 px-3.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء جهة / شركة جديدة</span>
          </button>

          <button
            type="button"
            onClick={() => void loadOrganizations(false)}
            className="h-9 w-9 rounded-xl bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-600 dark:text-slate-300 hover:text-[#0891b2] flex items-center justify-center cursor-pointer"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SUB-TAB 1: ORGANIZATIONS MONITOR & DIRECTORY                      */}
      {/* ================================================================= */}
      {subTab === "monitor" && (
        <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#0891b2]" />
                <span>دليل ومراقبة الجهات والشركات المسجلة</span>
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                إدارة غير محدودة للجهات بعزل تام للبيانات والموظفين والتصميم، مع رابط مخصص لكل جهة على نفس رابط رَصِين.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث باسم الجهة أو الرابط..."
                  className="h-9 pr-8 pl-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#0891b2]"
                />
              </div>
              <div className="flex items-center bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-0.5">
                {(["all", "active", "suspended"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      statusFilter === st
                        ? "bg-[#0a2540] text-white dark:bg-cyan-600"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {st === "all" ? "الكل" : st === "active" ? "النشطة" : "الموقوفة"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#f4f9fd] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-[#cadce9] dark:border-[#184468]">
                <tr>
                  <th className="py-3 px-4 font-bold">الجهة / الشركة</th>
                  <th className="py-3 px-3 font-bold">الرابط المخصص</th>
                  <th className="py-3 px-3 font-bold">الحالة</th>
                  <th className="py-3 px-3 font-bold">المستخدمون والمقاعد</th>
                  <th className="py-3 px-3 font-bold">الاشتراك</th>
                  <th className="py-3 px-3 font-bold">آخر نشاط</th>
                  <th className="py-3 px-4 font-bold text-left">إدارة سريعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2edf5] dark:divide-[#133554]">
                {filteredOrganizations.map((org) => {
                  const st = org.stats;
                  const subStatus = st?.computedSubscriptionStatus || org.subscription.status;
                  return (
                    <tr
                      key={org.id}
                      className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]/60 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <div
                            className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-black/10 overflow-hidden"
                            style={{
                              backgroundColor: org.configState.published.loginDesign.primaryColor || "#0a2540",
                            }}
                          >
                            {org.configState.published.identity.logoDataUrl ? (
                              <img
                                src={org.configState.published.identity.logoDataUrl}
                                alt={org.name}
                                className="w-full h-full object-contain p-1 bg-white"
                              />
                            ) : (
                              <Building2 className="w-4 h-4 text-white" />
                            )}
                          </div>
                          <div>
                            <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                              <span>{org.name}</span>
                              {org.isDefaultRaseen && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300 border border-cyan-200 dark:border-cyan-500/30">
                                  الأساسية
                                </span>
                              )}
                              {org.configState.hasUnpublishedDraft && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                                  مسودة غير منشورة
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-mono">{org.code}</span> • {CATEGORY_LABELS[org.category]} • v{org.configState.publishedVersion}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        {(() => {
                          const opMode: OrganizationOperationMode =
                            org.operationMode === "unified" ||
                            org.operationMode === "standalone" ||
                            org.operationMode === "both"
                              ? org.operationMode
                              : "both";
                          const supportsStandalone = opMode === "standalone" || opMode === "both";
                          return (
                            <div className="space-y-1.5 min-w-[195px]">
                              <select
                                value={opMode}
                                disabled={updatingModeOrgId === org.id}
                                onChange={(e) =>
                                  void handleUpdateOperationMode(
                                    org,
                                    e.target.value as OrganizationOperationMode
                                  )
                                }
                                className="w-full h-7 px-2 rounded-lg bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[10.5px] font-bold text-[#0a2540] dark:text-cyan-200 cursor-pointer"
                                title="تحديد طريقة تشغيل الجهة"
                              >
                                <option value="both">موحد + مستقل معاً</option>
                                <option value="unified">تطبيق موحد فقط</option>
                                <option value="standalone">تطبيق مستقل فقط</option>
                              </select>
                              <div className="flex items-center gap-1">
                                <code
                                  dir="ltr"
                                  className="text-[10.5px] font-mono text-[#0891b2] dark:text-cyan-300 bg-[#f4f9fd] dark:bg-[#06182c] px-2 py-0.5 rounded border border-[#cadce9] dark:border-[#184468] truncate max-w-[155px]"
                                >
                                  {supportsStandalone
                                    ? `/?org=${org.slug}&mode=standalone`
                                    : org.isDefaultRaseen
                                    ? "/"
                                    : `/?org=${org.slug}`}
                                </code>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyOrgUrl(org.slug, supportsStandalone)}
                                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#103050] text-slate-500 dark:text-slate-300 cursor-pointer"
                                  title={supportsStandalone ? "نسخ رابط التطبيق المستقل" : "نسخ رابط الجهة"}
                                >
                                  {copiedSlug === (supportsStandalone ? `${org.slug}:standalone` : org.slug) ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                                  ) : (
                                    <Copy className="w-3.5 h-3.5" />
                                  )}
                                </button>
                                <a
                                  href={buildOrgUrl(org.slug, supportsStandalone)}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#103050] text-slate-500 dark:text-slate-300"
                                  title={supportsStandalone ? "تشغيل كتطبيق مستقل" : "فتح بوابة الجهة"}
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                              </div>
                            </div>
                          );
                        })()}
                      </td>

                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold ${
                            org.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30"
                              : "bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30"
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              org.status === "active" ? "bg-emerald-500" : "bg-rose-500"
                            }`}
                          />
                          <span>{org.status === "active" ? "نشطة" : "موقوفة"}</span>
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        <div className="space-y-1 min-w-[130px]">
                          <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                            <span className="text-[#0a2540] dark:text-white">
                              {st?.totalUsers || 0} / {org.subscription.maxUsers}
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {st?.seatUsagePercent || 0}%
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#06182c] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0891b2]"
                              style={{ width: `${Math.min(100, st?.seatUsagePercent || 0)}%` }}
                            />
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                            {st?.managersCount || 0} مدير • {st?.employeesCount || 0} موظف
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-bold text-[#0a2540] dark:text-white">
                          {PLAN_LABELS[org.subscription.plan]}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums">
                          حتى {org.subscription.endDate}
                        </div>
                        {subStatus === "expiring_soon" && (
                          <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                            قارب على الانتهاء
                          </span>
                        )}
                        {subStatus === "expired" && (
                          <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                            منتهي الصلاحية
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 max-w-[180px]">
                        <div className="text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                          {formatDateTimeAr(org.lastActivityAt)}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                          {org.lastActivitySummary || "لا يوجد نشاط مسجل بعد"}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {onOpenInDesignStudio && (
                            <button
                              type="button"
                              onClick={() => onOpenInDesignStudio(org.id)}
                              className="h-8 px-2.5 rounded-lg bg-[#0a2540] hover:bg-[#0d3154] border border-cyan-400/40 text-[11px] font-black text-white flex items-center gap-1 cursor-pointer shadow-xs"
                              title="تخصيص كامل الهوية والواجهات والشعارات في استديو التصميم الشامل AI"
                            >
                              <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                              <span>استديو التصميم AI</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrgId(org.id);
                              setSubTab("design");
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#f4f9fd] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0a2540] dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                            title="تخصيص الهوية والتصميم"
                          >
                            <Palette className="w-3.5 h-3.5 text-[#0891b2]" />
                            <span>التصميم</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrgId(org.id);
                              setSubTab("sections");
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#f4f9fd] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0a2540] dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                            title="إدارة الأقسام"
                          >
                            <Layers className="w-3.5 h-3.5 text-[#0891b2]" />
                            <span>الأقسام</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedOrgId(org.id);
                              setSubTab("users");
                            }}
                            className="h-8 px-2.5 rounded-lg bg-[#f4f9fd] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0a2540] dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                            title="الحسابات والاشتراك"
                          >
                            <Users className="w-3.5 h-3.5 text-[#0891b2]" />
                            <span>الحسابات</span>
                          </button>

                          {!org.isDefaultRaseen && (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleToggleOrgStatus(org)}
                                className={`h-8 px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer border ${
                                  org.status === "active"
                                    ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-500/30"
                                    : "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
                                }`}
                              >
                                <Power className="w-3.5 h-3.5" />
                                <span>{org.status === "active" ? "إيقاف" : "تفعيل"}</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => void handleDeleteOrg(org)}
                                className="h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center cursor-pointer"
                                title="حذف الجهة"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {!loading && filteredOrganizations.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                      لا توجد جهات مطابقة لمعايير البحث الحالية.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 2: IDENTITY, LOGIN SCREEN, APP DESIGN & LIVE PREVIEW      */}
      {/* ================================================================= */}
      {subTab === "design" && selectedOrg && draftConfig && (
        <div className="space-y-4">
          {/* Publish Control Bar */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white">
                  استوديو تخصيص الهوية والتصميم: {selectedOrg.name}
                </h2>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[#0891b2]">
                  الإصدار المنشور v{selectedOrg.configState.publishedVersion}
                </span>
                {(draftDirty || selectedOrg.configState.hasUnpublishedDraft) ? (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                    مسودة غير منشورة (لا تظهر للمستخدمين حتى الاعتماد)
                  </span>
                ) : (
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                    متطابق مع النسخة المنشورة
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                كل تعديل هنا يُحفظ كمسودة للمعاينة الفورية فقط ولا يظهر للمدير أو الموظفين حتى تضغط «اعتماد ونشر التحديث» (مع أخذ نسخة احتياطية آلية).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="ملاحظة النشر (اختياري)..."
                className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white w-48 focus:outline-none focus:border-[#0891b2]"
              />
              <button
                type="button"
                onClick={() => void handleSaveDraft()}
                disabled={savingDraft}
                className="h-9 px-3.5 rounded-xl bg-[#f4f9fd] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#103050] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>{savingDraft ? "جاري الحفظ..." : "حفظ المسودة للمعاينة"}</span>
              </button>
              <button
                type="button"
                onClick={() => void handlePublishDraft()}
                disabled={publishingDraft}
                className="h-9 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>{publishingDraft ? "جاري النشر..." : "اعتماد ونشر التحديث"}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* Left/Right Editor Column (7 cols) */}
            <div className="xl:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
              <div className="p-3 border-b border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center gap-1.5 bg-[#f7fbfe] dark:bg-[#06182c]">
                {[
                  { id: "identity" as DesignEditorPanel, label: "الهوية والشعار", icon: Building2 },
                  { id: "login" as DesignEditorPanel, label: "شاشة تسجيل الدخول", icon: ImageIcon },
                  { id: "manager" as DesignEditorPanel, label: "تصميم تطبيق المدير", icon: Monitor },
                  { id: "employee" as DesignEditorPanel, label: "تصميم تطبيق الموظفين", icon: Smartphone },
                ].map((p) => {
                  const Icon = p.icon;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setDesignPanel(p.id);
                        if (p.id === "login" || p.id === "identity") setPreviewMode("login");
                        else if (p.id === "manager") setPreviewMode("manager");
                        else setPreviewMode("employee");
                      }}
                      className={`h-8 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        designPanel === p.id
                          ? "bg-[#0a2540] text-white dark:bg-cyan-600"
                          : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#0c2744]"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{p.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 space-y-4">
                {designPanel === "identity" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">اسم الجهة / الشركة</span>
                        <input
                          type="text"
                          value={draftConfig.identity.organizationName}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              identity: { ...prev.identity, organizationName: e.target.value },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">اسم النظام الظاهر</span>
                        <input
                          type="text"
                          value={draftConfig.identity.systemName}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              identity: { ...prev.identity, systemName: e.target.value },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">اسم الإدارة</span>
                        <input
                          type="text"
                          value={draftConfig.identity.departmentName}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              identity: { ...prev.identity, departmentName: e.target.value },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">العنوان الفرعي (Subtitle)</span>
                        <input
                          type="text"
                          value={draftConfig.identity.organizationSubtitle}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              identity: { ...prev.identity, organizationSubtitle: e.target.value },
                            }))
                          }
                          className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        />
                      </label>
                    </div>

                    <label className="block space-y-1 text-xs">
                      <span className="font-bold text-slate-700 dark:text-slate-300">الشعار اللفظي (Slogan)</span>
                      <input
                        type="text"
                        value={draftConfig.identity.slogan}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            identity: { ...prev.identity, slogan: e.target.value },
                          }))
                        }
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      />
                    </label>

                    {/* Logo Upload */}
                    <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-14 h-14 rounded-xl bg-white dark:bg-[#0a2540] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center overflow-hidden">
                          {draftConfig.identity.logoDataUrl ? (
                            <img
                              src={draftConfig.identity.logoDataUrl}
                              alt="شعار الجهة"
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <Shield className="w-6 h-6 text-[#0891b2]" />
                          )}
                        </div>
                        <div>
                          <div className="text-xs font-black text-[#0a2540] dark:text-white">شعار الجهة الرسمي</div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            يظهر في شاشة الدخول والواجهة الداخلية والتقارير المطبوعة
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          ref={logoInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleLogoUpload}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="h-9 px-3 rounded-xl bg-[#0a2540] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>رفع شعار</span>
                        </button>
                        {draftConfig.identity.logoDataUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((prev) => ({
                                ...prev,
                                identity: { ...prev.identity, logoDataUrl: null },
                              }))
                            }
                            className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold cursor-pointer"
                          >
                            إزالة
                          </button>
                        )}
                      </div>
                    </div>

                    <label className="flex items-center justify-between p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer">
                      <div>
                        <div className="text-xs font-bold text-[#0a2540] dark:text-white">
                          السماح للموظفين الجدد بطلب إنشاء حساب عبر رابط الجهة
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          عند التفعيل، تصل طلبات التسجيل الجديدة لمدير هذه الجهة فقط لاعتمادها.
                        </div>
                      </div>
                      <input
                        type="checkbox"
                        checked={draftConfig.identity.allowSelfRegistration !== false}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            identity: { ...prev.identity, allowSelfRegistration: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-[#0891b2]"
                      />
                    </label>
                  </div>
                )}

                {designPanel === "login" && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">عنوان الترحيب بشاشة الدخول</span>
                        <input
                          type="text"
                          value={draftConfig.loginDesign.loginWelcomeTitle}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              loginDesign: { ...prev.loginDesign, loginWelcomeTitle: e.target.value },
                            }))
                          }
                          placeholder="مثال: بوابة الأمن والسلامة الإلكترونية"
                          className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        />
                      </label>
                      <label className="space-y-1 text-xs">
                        <span className="font-bold text-slate-700 dark:text-slate-300">الوصف الترحيبي أسفل العنوان</span>
                        <input
                          type="text"
                          value={draftConfig.loginDesign.loginWelcomeSubtitle}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              loginDesign: { ...prev.loginDesign, loginWelcomeSubtitle: e.target.value },
                            }))
                          }
                          placeholder="مثال: مرحباً بك في البوابة المعتمدة للموظفين والمديرين"
                          className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                        />
                      </label>
                    </div>

                    {/* Login Screen Background Upload */}
                    <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-[#0a2540] dark:text-white">
                            صورة خلفية شاشة تسجيل الدخول
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            ارفع صورة مبنى الجهة أو خلفية مخصصة لتظهر خلف بطاقة الدخول
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            ref={loginBgInputRef}
                            type="file"
                            accept="image/*"
                            onChange={handleLoginBgUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            onClick={() => loginBgInputRef.current?.click()}
                            className="h-9 px-3 rounded-xl bg-[#0891b2] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            <span>رفع صورة خلفية</span>
                          </button>
                          {draftConfig.loginDesign.loginBgImageUrl && (
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((prev) => ({
                                  ...prev,
                                  loginDesign: { ...prev.loginDesign, loginBgImageUrl: null },
                                }))
                              }
                              className="h-9 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-bold cursor-pointer"
                            >
                              إزالة الخلفية
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                          <span>شفافية طبقة التعتيم فوق الخلفية (لضمان وضوح النص)</span>
                          <span className="font-mono tabular-nums">{draftConfig.loginDesign.loginOverlayOpacity}%</span>
                        </div>
                        <input
                          type="range"
                          min={20}
                          max={90}
                          value={draftConfig.loginDesign.loginOverlayOpacity}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              loginDesign: { ...prev.loginDesign, loginOverlayOpacity: Number(e.target.value) },
                            }))
                          }
                          className="w-full accent-[#0891b2]"
                        />
                      </div>
                    </div>

                    {/* Login Colors */}
                    <div className="grid grid-cols-3 gap-3">
                      {[
                        { key: "primaryColor" as const, label: "اللون الأساسي" },
                        { key: "secondaryColor" as const, label: "اللون الثانوي" },
                        { key: "accentColor" as const, label: "لون التمييز" },
                      ].map((c) => (
                        <label
                          key={c.key}
                          className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2 text-xs cursor-pointer"
                        >
                          <div>
                            <div className="font-bold text-slate-700 dark:text-slate-200">{c.label}</div>
                            <div className="font-mono text-[10.5px] text-slate-500">
                              {draftConfig.loginDesign[c.key]}
                            </div>
                          </div>
                          <input
                            type="color"
                            value={draftConfig.loginDesign[c.key]}
                            onChange={(e) =>
                              updateDraft((prev) => ({
                                ...prev,
                                loginDesign: { ...prev.loginDesign, [c.key]: e.target.value },
                              }))
                            }
                            className="w-8 h-8 rounded-lg border-0 bg-transparent cursor-pointer"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {(designPanel === "manager" || designPanel === "employee") && (() => {
                  const target = designPanel;
                  const cfg = target === "manager" ? draftConfig.managerDesign : draftConfig.employeeDesign;
                  return (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            اسم {target === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"}
                          </span>
                          <input
                            type="text"
                            value={cfg.appName}
                            onChange={(e) => updateAppDesignField(target, { appName: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                          />
                        </label>
                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-300">العنوان الفرعي</span>
                          <input
                            type="text"
                            value={cfg.appSubtitle}
                            onChange={(e) => updateAppDesignField(target, { appSubtitle: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {[
                          { key: "primaryColor" as const, label: "الأساسي" },
                          { key: "secondaryColor" as const, label: "الثانوي" },
                          { key: "accentColor" as const, label: "التمييز" },
                          { key: "buttonBgColor" as const, label: "لون الأزرار" },
                          { key: "canvasBgLight" as const, label: "خلفية (نهاري)" },
                          { key: "canvasBgDark" as const, label: "خلفية (ليلي)" },
                          { key: "sidebarBgLight" as const, label: "القائمة (نهاري)" },
                          { key: "iconColor" as const, label: "لون الأيقونات" },
                        ].map((item) => (
                          <label
                            key={item.key}
                            className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-1.5 text-[11px] cursor-pointer"
                          >
                            <span className="font-bold text-slate-700 dark:text-slate-200 truncate">
                              {item.label}
                            </span>
                            <input
                              type="color"
                              value={cfg[item.key] || "#0891b2"}
                              onChange={(e) => updateAppDesignField(target, { [item.key]: e.target.value })}
                              className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent shrink-0"
                            />
                          </label>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-300">الخط العربي</span>
                          <select
                            value={cfg.fontFamily}
                            onChange={(e) =>
                              updateAppDesignField(target, { fontFamily: e.target.value as AppDesignFontFamily })
                            }
                            className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                          >
                            {FONT_OPTIONS.map((f) => (
                              <option key={f} value={f}>{f}</option>
                            ))}
                          </select>
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-300">استدارة الأزرار</span>
                          <select
                            value={cfg.buttonRadius}
                            onChange={(e) =>
                              updateAppDesignField(target, {
                                buttonRadius: e.target.value as AppDesignConfig["buttonRadius"],
                              })
                            }
                            className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                          >
                            <option value="sm">حواف رسمية حادة</option>
                            <option value="md">متوسطة (افتراضي)</option>
                            <option value="lg">دائرية ناعمة</option>
                            <option value="full">دائرية كاملة</option>
                          </select>
                        </label>

                        <label className="space-y-1 text-xs">
                          <span className="font-bold text-slate-700 dark:text-slate-300">نمط القائمة الجانبية</span>
                          <select
                            value={cfg.sidebarStyle}
                            onChange={(e) =>
                              updateAppDesignField(target, {
                                sidebarStyle: e.target.value as AppDesignConfig["sidebarStyle"],
                              })
                            }
                            className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                          >
                            <option value="grouped">مجموعات منظمة</option>
                            <option value="open_clean">قائمة مفتوحة نظيفة</option>
                            <option value="compact_cards">بطاقات مدمجة</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Version History & Rollback */}
              {(selectedOrg.configState.history || []).length > 0 && (
                <div className="p-4 border-t border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c]/60">
                  <div className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-1.5 mb-2.5">
                    <History className="w-3.5 h-3.5 text-[#0891b2]" />
                    <span>سجل إصدارات التصميم والاسترجاع السريع</span>
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {selectedOrg.configState.history.slice(0, 6).map((snap) => (
                      <div
                        key={snap.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px]"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#0891b2]">v{snap.version}</span>
                          <span className="mx-1.5 font-bold text-[#0a2540] dark:text-white">{snap.label}</span>
                          <span className="text-slate-500 dark:text-slate-400">
                            • {formatDateTimeAr(snap.publishedAt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={rollingBackId === snap.id}
                          onClick={() => void handleRollbackDesign(snap.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#f4f9fd] dark:bg-[#06182c] hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>استرجاع</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Live Interactive Preview Column (5 cols) */}
            <div className="xl:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden sticky top-4">
              <div className="p-3 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2 bg-[#f7fbfe] dark:bg-[#06182c]">
                <div className="flex items-center gap-1.5 text-xs font-black text-[#0a2540] dark:text-white">
                  <Eye className="w-4 h-4 text-[#0891b2]" />
                  <span>معاينة حية قبل النشر</span>
                </div>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { id: "login" as PreviewMode, label: "الدخول" },
                      { id: "manager" as PreviewMode, label: "المدير" },
                      { id: "employee" as PreviewMode, label: "الموظفين" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPreviewMode(m.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        previewMode === m.id
                          ? "bg-[#0891b2] text-white"
                          : "bg-white dark:bg-[#081d33] text-slate-600 dark:text-slate-300 border border-[#cadce9] dark:border-[#184468]"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="p-4">
                {previewMode === "login" && (
                  <div
                    className="relative rounded-2xl overflow-hidden border border-[#cadce9] dark:border-[#184468] min-h-[360px] flex items-center justify-center p-5"
                    style={{
                      background: `linear-gradient(135deg, ${draftConfig.loginDesign.primaryColor}, ${draftConfig.loginDesign.secondaryColor})`,
                    }}
                  >
                    {draftConfig.loginDesign.loginBgImageUrl && (
                      <>
                        <img
                          src={draftConfig.loginDesign.loginBgImageUrl}
                          alt="خلفية المعاينة"
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        <div
                          className="absolute inset-0"
                          style={{
                            backgroundColor: `rgba(4, 16, 31, ${(draftConfig.loginDesign.loginOverlayOpacity / 100).toFixed(2)})`,
                          }}
                        />
                      </>
                    )}
                    <div className="relative z-10 w-full max-w-[290px] rounded-2xl bg-white/95 dark:bg-[#071a2e]/95 p-4 shadow-xl border border-white/40 text-center space-y-3">
                      <div className="w-12 h-12 mx-auto rounded-xl bg-[#f4f9fd] dark:bg-[#0a2540] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center overflow-hidden">
                        {draftConfig.identity.logoDataUrl ? (
                          <img
                            src={draftConfig.identity.logoDataUrl}
                            alt="Logo"
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <ShieldCheck
                            className="w-6 h-6"
                            style={{ color: draftConfig.loginDesign.secondaryColor }}
                          />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-black text-[#0a2540] dark:text-white">
                          {draftConfig.loginDesign.loginWelcomeTitle || draftConfig.identity.systemName}
                        </div>
                        <div
                          className="text-[11px] font-bold mt-0.5"
                          style={{ color: draftConfig.loginDesign.secondaryColor }}
                        >
                          {draftConfig.identity.organizationName}
                        </div>
                        {draftConfig.loginDesign.loginWelcomeSubtitle && (
                          <div className="text-[10px] text-slate-500 dark:text-slate-300 mt-1">
                            {draftConfig.loginDesign.loginWelcomeSubtitle}
                          </div>
                        )}
                      </div>
                      <div className="space-y-2 text-right">
                        <div className="h-8 rounded-lg bg-slate-100 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] px-2.5 flex items-center text-[10px] text-slate-400">
                          اسم المستخدم أو رقم الجوال
                        </div>
                        <div className="h-8 rounded-lg bg-slate-100 dark:bg-[#06182c] border border-slate-200 dark:border-[#184468] px-2.5 flex items-center text-[10px] text-slate-400">
                          ••••••••
                        </div>
                        <div
                          className="h-8 rounded-lg text-white text-[11px] font-bold flex items-center justify-center"
                          style={{ backgroundColor: draftConfig.loginDesign.primaryColor }}
                        >
                          تسجيل الدخول
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {(previewMode === "manager" || previewMode === "employee") && (() => {
                  const cfg =
                    previewMode === "manager" ? draftConfig.managerDesign : draftConfig.employeeDesign;
                  const radiusClass =
                    cfg.buttonRadius === "full"
                      ? "rounded-full"
                      : cfg.buttonRadius === "lg"
                      ? "rounded-xl"
                      : cfg.buttonRadius === "sm"
                      ? "rounded"
                      : "rounded-lg";
                  return (
                    <div
                      className="rounded-2xl overflow-hidden border border-[#cadce9] dark:border-[#184468] min-h-[360px] flex flex-col"
                      style={{
                        backgroundColor: cfg.canvasBgLight,
                        fontFamily: cfg.fontFamily,
                      }}
                    >
                      {/* Mini App Header */}
                      <div
                        className="px-3.5 py-2.5 text-white flex items-center justify-between"
                        style={{ backgroundColor: cfg.primaryColor }}
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-white/15 flex items-center justify-center overflow-hidden">
                            {draftConfig.identity.logoDataUrl ? (
                              <img
                                src={draftConfig.identity.logoDataUrl}
                                alt="logo"
                                className="w-full h-full object-contain bg-white p-0.5"
                              />
                            ) : (
                              <Shield className="w-4 h-4 text-white" />
                            )}
                          </div>
                          <div>
                            <div className="text-[11px] font-black leading-tight">{cfg.appName}</div>
                            <div className="text-[9.5px] opacity-85">
                              {draftConfig.identity.organizationName} •{" "}
                              {previewMode === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[10px] font-bold ${radiusClass}`}
                          style={{ backgroundColor: cfg.buttonBgColor, color: cfg.buttonTextColor }}
                        >
                          إجراء سريع
                        </span>
                      </div>

                      {/* Mini App Body */}
                      <div className="flex-1 grid grid-cols-12">
                        <div
                          className="col-span-4 p-2 border-l border-slate-200/80 space-y-1"
                          style={{ backgroundColor: cfg.sidebarBgLight }}
                        >
                          <div className="text-[9.5px] font-bold text-slate-500 px-1.5 pb-1">
                            الأقسام المفعّلة ({previewEnabledSections.length})
                          </div>
                          {previewEnabledSections.slice(0, 8).map((sec, i) => (
                            <div
                              key={sec.tabId}
                              className={`px-2 py-1 text-[10px] font-bold truncate ${radiusClass} ${
                                i === 0 ? "text-white" : "text-slate-700"
                              }`}
                              style={i === 0 ? { backgroundColor: cfg.secondaryColor } : undefined}
                            >
                              {sec.customLabel || sec.label}
                            </div>
                          ))}
                        </div>
                        <div className="col-span-8 p-3 space-y-2.5">
                          <div className="grid grid-cols-2 gap-2">
                            <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                              <div className="text-[9.5px] text-slate-500">الحضور اليوم</div>
                              <div
                                className="text-sm font-black mt-0.5 tabular-nums"
                                style={{ color: cfg.primaryColor }}
                              >
                                98%
                              </div>
                            </div>
                            <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                              <div className="text-[9.5px] text-slate-500">البلاغات المفتوحة</div>
                              <div
                                className="text-sm font-black mt-0.5 tabular-nums"
                                style={{ color: cfg.secondaryColor }}
                              >
                                2
                              </div>
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                            <div className="text-[10.5px] font-black text-slate-800">
                              معاينة الأزرار والألوان
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <span
                                className={`px-2.5 py-1 text-[10px] font-bold ${radiusClass}`}
                                style={{ backgroundColor: cfg.buttonBgColor, color: cfg.buttonTextColor }}
                              >
                                زر أساسي
                              </span>
                              <span
                                className={`px-2.5 py-1 text-[10px] font-bold border ${radiusClass}`}
                                style={{ borderColor: cfg.secondaryColor, color: cfg.secondaryColor }}
                              >
                                زر ثانوي
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 3: PER-ORG SECTIONS & PERMISSIONS                         */}
      {/* ================================================================= */}
      {subTab === "sections" && selectedOrg && draftConfig && (
        <div className="space-y-4">
          {/* Built-in Sections Matrix */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[#0891b2]" />
                  <span>إدارة الأقسام الأساسية ونطاق ظهورها — {selectedOrg.name}</span>
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تحكم في تفعيل/إيقاف كل قسم، إعادة تسميته، وتحديد ظهوره في تطبيق الموظفين أو المدير أو كليهما، ثم اضغط اعتماد ونشر.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveDraft()}
                  disabled={savingDraft}
                  className="h-9 px-3 rounded-xl bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-white flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#0891b2]" />
                  <span>حفظ المسودة</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handlePublishDraft()}
                  disabled={publishingDraft}
                  className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>اعتماد ونشر الأقسام</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#f4f9fd] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-[#cadce9] dark:border-[#184468]">
                  <tr>
                    <th className="py-2.5 px-4 font-bold">الحالة</th>
                    <th className="py-2.5 px-3 font-bold">القسم الأساسي</th>
                    <th className="py-2.5 px-3 font-bold">الاسم المخصص للجهة (اختياري)</th>
                    <th className="py-2.5 px-4 font-bold">يظهر في التطبيق</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e2edf5] dark:divide-[#133554]">
                  {draftConfig.sectionRules.map((rule) => (
                    <tr key={rule.tabId} className="hover:bg-[#f7fbfe] dark:hover:bg-[#0b2540]/50">
                      <td className="py-2.5 px-4">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={rule.enabled}
                            onChange={(e) => updateSectionRule(rule.tabId, { enabled: e.target.checked })}
                            className="w-4 h-4 accent-[#0891b2]"
                          />
                          <span
                            className={`text-[11px] font-bold ${
                              rule.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-slate-400"
                            }`}
                          >
                            {rule.enabled ? "مفعّل" : "موقوف"}
                          </span>
                        </label>
                      </td>
                      <td className="py-2.5 px-3 font-bold text-[#0a2540] dark:text-white">
                        {rule.label}
                        <span className="mr-1.5 text-[10px] font-mono text-slate-400">({rule.tabId})</span>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={rule.customLabel || ""}
                          onChange={(e) =>
                            updateSectionRule(rule.tabId, { customLabel: e.target.value })
                          }
                          placeholder={rule.label}
                          className="h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white w-48"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <select
                          value={rule.targetApps}
                          disabled={!rule.enabled}
                          onChange={(e) =>
                            updateSectionRule(rule.tabId, {
                              targetApps: e.target.value as OrganizationTargetApps,
                            })
                          }
                          className="h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-white disabled:opacity-50"
                        >
                          <option value="both">{TARGET_APP_LABELS.both}</option>
                          <option value="employee">{TARGET_APP_LABELS.employee}</option>
                          <option value="manager">{TARGET_APP_LABELS.manager}</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-Org Custom Dynamic Sections */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleCreateCustomSection}
              className="lg:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-black text-[#0a2540] dark:text-white">
                <FolderPlus className="w-4 h-4 text-[#0891b2]" />
                <span>إضافة قسم مخصص حصري للجهة</span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                يظهر هذا القسم لمستخدمي «{selectedOrg.name}» فقط ولا يظهر لأي جهة أخرى.
              </p>

              <input
                type="text"
                required
                value={newSectionForm.title}
                onChange={(e) => setNewSectionForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="اسم القسم الجديد (مثال: تصاريح الزوار / بلاغات الصيانة)"
                className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
              />

              <textarea
                rows={2}
                value={newSectionForm.description}
                onChange={(e) => setNewSectionForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="وصف مختصر للقسم..."
                className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
              />

              <label className="block space-y-1 text-xs">
                <span className="font-bold text-slate-700 dark:text-slate-300">يظهر القسم في:</span>
                <select
                  value={newSectionForm.targetApps}
                  onChange={(e) =>
                    setNewSectionForm((p) => ({
                      ...p,
                      targetApps: e.target.value as OrganizationTargetApps,
                    }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-white"
                >
                  <option value="both">{TARGET_APP_LABELS.both}</option>
                  <option value="employee">{TARGET_APP_LABELS.employee}</option>
                  <option value="manager">{TARGET_APP_LABELS.manager}</option>
                </select>
              </label>

              {/* Fields Builder */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                  <span>حقول النموذج داخل القسم</span>
                  <button
                    type="button"
                    onClick={() =>
                      setNewSectionForm((p) => ({
                        ...p,
                        fields: [
                          ...p.fields,
                          {
                            id: `f-${Date.now()}`,
                            key: `field_${p.fields.length + 1}`,
                            label: "",
                            type: "text",
                            required: false,
                            order: p.fields.length,
                          },
                        ],
                      }))
                    }
                    className="text-[#0891b2] hover:underline text-[11px] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة حقل</span>
                  </button>
                </div>
                {newSectionForm.fields.map((fld, idx) => (
                  <div key={fld.id} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={fld.label}
                      onChange={(e) =>
                        setNewSectionForm((p) => ({
                          ...p,
                          fields: p.fields.map((item, i) =>
                            i === idx ? { ...item, label: e.target.value } : item
                          ),
                        }))
                      }
                      placeholder="اسم الحقل"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                    />
                    <select
                      value={fld.type}
                      onChange={(e) =>
                        setNewSectionForm((p) => ({
                          ...p,
                          fields: p.fields.map((item, i) =>
                            i === idx ? { ...item, type: e.target.value as DynamicFieldType } : item
                          ),
                        }))
                      }
                      className="h-8 px-2 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                    >
                      <option value="text">نص</option>
                      <option value="textarea">ملاحظات</option>
                      <option value="number">رقم</option>
                      <option value="date">تاريخ</option>
                      <option value="image">صورة</option>
                    </select>
                    {newSectionForm.fields.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setNewSectionForm((p) => ({
                            ...p,
                            fields: p.fields.filter((_, i) => i !== idx),
                          }))
                        }
                        className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={newSectionForm.published}
                  onChange={(e) => setNewSectionForm((p) => ({ ...p, published: e.target.checked }))}
                  className="w-4 h-4 accent-[#0891b2]"
                />
                <span>نشر القسم فوراً للمستخدمين (إلغاء التحديد يحفظه كمسودة أولاً)</span>
              </label>

              <button
                type="submit"
                disabled={creatingSection}
                className="w-full h-10 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white text-xs font-black cursor-pointer"
              >
                {creatingSection ? "جاري الإنشاء..." : "حفظ القسم المخصص للجهة"}
              </button>
            </form>

            <div className="lg:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                  الأقسام المخصصة لجهة «{selectedOrg.name}» ({customSections.length})
                </h3>
                {loadingSections && <RefreshCw className="w-4 h-4 animate-spin text-[#0891b2]" />}
              </div>

              {customSections.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-[#cadce9] dark:border-[#184468] rounded-xl">
                  لا توجد أقسام مخصصة حصرية لهذه الجهة بعد. يمكنك إنشاء أول قسم من النموذج المجاور.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {customSections.map((mod) => (
                    <div
                      key={mod.id}
                      className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-black text-[#0a2540] dark:text-white">{mod.title}</span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              mod.published
                                ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                                : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {mod.published ? "منشور" : "مسودة"}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {mod.fields?.length || 0} حقول • {mod.recordsCount || 0} سجل
                          </span>
                        </div>
                        {mod.description && (
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">{mod.description}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={mod.targetApps || "both"}
                          onChange={(e) =>
                            void handleUpdateCustomSection(mod, {
                              targetApps: e.target.value as OrganizationTargetApps,
                            })
                          }
                          className="h-8 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0a2540] dark:text-white"
                        >
                          <option value="both">التطبيقان</option>
                          <option value="employee">الموظفين فقط</option>
                          <option value="manager">المدير فقط</option>
                        </select>

                        <button
                          type="button"
                          onClick={() =>
                            void handleUpdateCustomSection(mod, { published: !mod.published })
                          }
                          className={`h-8 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                            mod.published
                              ? "bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30"
                              : "bg-emerald-600 text-white"
                          }`}
                        >
                          {mod.published ? "إلغاء النشر" : "نشر الآن"}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleUpdateCustomSection(mod, { enabled: !mod.enabled })}
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          {mod.enabled ? "إيقاف" : "تفعيل"}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleDeleteCustomSection(mod)}
                          className="h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 4: ORG USERS, MANAGERS & SUBSCRIPTION                     */}
      {/* ================================================================= */}
      {subTab === "users" && selectedOrg && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            {/* Add User/Manager Form */}
            <form
              onSubmit={handleCreateOrgUser}
              className="xl:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-sm font-black text-[#0a2540] dark:text-white">
                <UserPlus className="w-4 h-4 text-[#0891b2]" />
                <span>إضافة مدير أو موظف داخل «{selectedOrg.name}»</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setNewUserForm((p) => ({ ...p, role: "manager" }))}
                  className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
                    newUserForm.role === "manager"
                      ? "bg-[#0a2540] text-white border-[#0a2540]"
                      : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-[#cadce9] dark:border-[#184468]"
                  }`}
                >
                  <Crown className="w-3.5 h-3.5" />
                  <span>مدير جهة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setNewUserForm((p) => ({ ...p, role: "employee" }))}
                  className={`h-9 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer border ${
                    newUserForm.role === "employee"
                      ? "bg-[#0891b2] text-white border-[#0891b2]"
                      : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-[#cadce9] dark:border-[#184468]"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>موظف</span>
                </button>
              </div>

              <input
                type="text"
                required
                value={newUserForm.name}
                onChange={(e) => setNewUserForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="الاسم الكامل"
                className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
              />

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={newUserForm.username}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, username: e.target.value }))}
                  placeholder="اسم المستخدم"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono text-slate-900 dark:text-white"
                />
                <input
                  type="tel"
                  dir="ltr"
                  value={newUserForm.phone}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="رقم الجوال"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newUserForm.title}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="المسمى الوظيفي"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="password"
                  required
                  value={newUserForm.password}
                  onChange={(e) => setNewUserForm((p) => ({ ...p, password: e.target.value }))}
                  placeholder="كلمة المرور (6 خانات+)"
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                />
              </div>

              {newUserForm.role === "manager" && (
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2">
                  <div className="text-[11px] font-black text-[#0a2540] dark:text-white">
                    صلاحيات مدير الجهة (داخل جهته فقط):
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
                    {MANAGER_PERMISSION_LABELS.map((perm) => (
                      <label key={perm.key} className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newUserForm.permissions.includes(perm.key)}
                          onChange={(e) =>
                            setNewUserForm((p) => ({
                              ...p,
                              permissions: e.target.checked
                                ? [...p.permissions, perm.key]
                                : p.permissions.filter((k) => k !== perm.key),
                            }))
                          }
                          className="accent-[#0891b2]"
                        />
                        <span className="truncate text-slate-700 dark:text-slate-300">{perm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={savingUser}
                className="w-full h-10 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black cursor-pointer"
              >
                {savingUser ? "جاري الإنشاء..." : "إضافة الحساب للجهة"}
              </button>
            </form>

            {/* Org Users List */}
            <div className="xl:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                    حسابات الجهة المعزولة ({orgUsers.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    لا يرى أي مدير أو موظف بيانات خارج هذه الجهة نهائياً.
                  </p>
                </div>
                {loadingOrgUsers && <RefreshCw className="w-4 h-4 animate-spin text-[#0891b2]" />}
              </div>

              <div className="space-y-2 max-h-[380px] overflow-y-auto">
                {orgUsers.map((u) => (
                  <div
                    key={u.id}
                    className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-black text-[#0a2540] dark:text-white">
                        <span>{u.name}</span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            u.role === "manager"
                              ? "bg-[#0a2540] text-white"
                              : "bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300"
                          }`}
                        >
                          {u.role === "manager" ? "مدير جهة" : "موظف"}
                        </span>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                            u.status === "active"
                              ? "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                              : "bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                          }`}
                        >
                          {u.status === "active" ? "نشط" : "موقوف"}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {u.employeeId} {u.username ? `• @${u.username}` : ""} {u.phone ? `• ${u.phone}` : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {u.role === "manager" && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPermsUser(u);
                            setEditingPermsList(u.permissions || []);
                          }}
                          className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0a2540] dark:text-white flex items-center gap-1 cursor-pointer"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#0891b2]" />
                          <span>الصلاحيات</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleToggleOrgUserStatus(u)}
                        className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        {u.status === "active" ? "إيقاف" : "تفعيل"}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleArchiveOrgUser(u)}
                        className="h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                {!loadingOrgUsers && orgUsers.length === 0 && (
                  <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                    لا يوجد مستخدمون مسجلون في هذه الجهة بعد.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Subscription & Metadata Editor */}
          <form
            onSubmit={handleSaveSubscription}
            className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#0891b2]" />
                  <span>بيانات الاشتراك والرابط والحدود — {selectedOrg.name}</span>
                </h3>
              </div>
              <button
                type="submit"
                disabled={savingSub}
                className="h-9 px-4 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingSub ? "جاري الحفظ..." : "حفظ بيانات الاشتراك"}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">اسم الجهة</span>
                <input
                  type="text"
                  value={subForm.name}
                  onChange={(e) => setSubForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">معرف الرابط (Slug)</span>
                <input
                  type="text"
                  dir="ltr"
                  disabled={selectedOrg.isDefaultRaseen}
                  value={subForm.slug}
                  onChange={(e) => setSubForm((p) => ({ ...p, slug: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white disabled:opacity-60"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">باقة الاشتراك</span>
                <select
                  value={subForm.plan}
                  onChange={(e) =>
                    setSubForm((p) => ({ ...p, plan: e.target.value as OrganizationSubscriptionPlan }))
                  }
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                >
                  {Object.entries(PLAN_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">الحد الأقصى للمستخدمين</span>
                <input
                  type="number"
                  min={5}
                  max={50000}
                  value={subForm.maxUsers}
                  onChange={(e) => setSubForm((p) => ({ ...p, maxUsers: Number(e.target.value) }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">تاريخ البداية</span>
                <input
                  type="date"
                  value={subForm.startDate}
                  onChange={(e) => setSubForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">تاريخ الانتهاء</span>
                <input
                  type="date"
                  value={subForm.endDate}
                  onChange={(e) => setSubForm((p) => ({ ...p, endDate: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">مسؤول التواصل بالجهة</span>
                <input
                  type="text"
                  value={subForm.contactName}
                  onChange={(e) => setSubForm((p) => ({ ...p, contactName: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">جوال التواصل</span>
                <input
                  type="tel"
                  dir="ltr"
                  value={subForm.contactPhone}
                  onChange={(e) => setSubForm((p) => ({ ...p, contactPhone: e.target.value }))}
                  className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                />
              </label>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* SUB-TAB 5: DAILY / MONTHLY / YEARLY REPORTS & ANALYTICS           */}
      {/* ================================================================= */}
      {subTab === "reports" && (
        <div className="space-y-4">
          {/* Period Controls & Export Actions */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl p-1">
                {(
                  [
                    { id: "daily" as OrganizationReportPeriod, label: "تقرير يومي" },
                    { id: "monthly" as OrganizationReportPeriod, label: "تقرير شهري" },
                    { id: "yearly" as OrganizationReportPeriod, label: "تقرير سنوي" },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setReportPeriod(p.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      reportPeriod === p.id
                        ? "bg-[#0a2540] text-white dark:bg-cyan-600"
                        : "text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-xs font-mono text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={!reportData}
                className="h-9 px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>تصدير Excel (CSV)</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                disabled={!reportData}
                className="h-9 px-3 rounded-xl bg-[#f4f9fd] dark:bg-[#06182c] text-[#0a2540] dark:text-white border border-[#cadce9] dark:border-[#184468] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>تصدير JSON</span>
              </button>
              <button
                type="button"
                onClick={() => void handleSaveReportSnapshot()}
                disabled={savingReport}
                className="h-9 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{savingReport ? "جاري الحفظ..." : "حفظ بالأرشيف"}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="h-9 px-3 rounded-xl bg-[#0a2540] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>طباعة رسمية</span>
              </button>
            </div>
          </div>

          {loadingReport || !reportData ? (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-10 text-center text-xs text-slate-500">
              جاري إعداد التقرير والإحصائيات...
            </div>
          ) : (
            <div className="space-y-4">
              {/* Summary Strip */}
              <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                      {reportData.periodLabel}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      تاريخ الإصدار: {formatDateTimeAr(reportData.generatedAt)}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-center">
                  {[
                    { label: "الجهات المسجلة", val: reportData.summary.totalOrganizations },
                    { label: "الجهات النشطة", val: reportData.summary.activeOrganizations },
                    { label: "الجهات الموقوفة", val: reportData.summary.suspendedOrganizations },
                    { label: "إجمالي المستخدمين", val: reportData.summary.totalUsers },
                    { label: "عمليات الفترة", val: reportData.summary.totalPeriodActions },
                    { label: "السجلات التشغيلية", val: reportData.summary.totalOperationalRecords },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                    >
                      <div className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                        {item.label}
                      </div>
                      <div className="text-lg font-black text-[#0a2540] dark:text-white mt-1 tabular-nums">
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                {/* Organizations Usage Table */}
                <div className="xl:col-span-8 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
                  <div className="p-3.5 border-b border-[#cadce9] dark:border-[#184468] font-black text-xs text-[#0a2540] dark:text-white">
                    إحصائيات الاستخدام التفصيلية لكل جهة
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#f4f9fd] dark:bg-[#06182c] text-slate-600 dark:text-slate-300 border-b border-[#cadce9] dark:border-[#184468]">
                        <tr>
                          <th className="py-2.5 px-3">الجهة</th>
                          <th className="py-2.5 px-3">الحالة</th>
                          <th className="py-2.5 px-3">المستخدمون</th>
                          <th className="py-2.5 px-3">عمليات الفترة</th>
                          <th className="py-2.5 px-3">السجلات</th>
                          <th className="py-2.5 px-3">الأقسام المخصصة</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#e2edf5] dark:divide-[#133554]">
                        {reportData.organizations.map((row) => (
                          <tr key={row.organizationId}>
                            <td className="py-2.5 px-3 font-bold text-[#0a2540] dark:text-white">
                              {row.name}
                              <span className="block text-[10px] font-mono text-slate-400">{row.code}</span>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`text-[10.5px] font-bold ${
                                  row.status === "active" ? "text-emerald-600" : "text-rose-600"
                                }`}
                              >
                                {row.status === "active" ? "نشطة" : "موقوفة"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">
                              {row.totalUsers} ({row.managersCount}م / {row.employeesCount}ع)
                            </td>
                            <td className="py-2.5 px-3 font-black text-[#0891b2] tabular-nums">
                              {row.periodEventsCount}
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">{row.recordsCount}</td>
                            <td className="py-2.5 px-3 tabular-nums">{row.customSectionsCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Section Usage Breakdown */}
                <div className="xl:col-span-4 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
                  <div className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-[#0891b2]" />
                    <span>استخدام الأقسام خلال الفترة</span>
                  </div>
                  {reportData.sectionUsage.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      لا توجد أحداث مسجلة ضمن هذه الفترة بعد.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {reportData.sectionUsage.slice(0, 10).map((sec) => (
                        <div key={sec.moduleKey} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span className="text-[#0a2540] dark:text-white">{sec.label}</span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {sec.count} ({sec.sharePercent}%)
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-[#06182c] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#0891b2]"
                              style={{ width: `${Math.max(4, sec.sharePercent)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Saved Reports Archive */}
              {savedReports.length > 0 && (
                <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-2.5">
                  <div className="text-xs font-black text-[#0a2540] dark:text-white">
                    أرشيف التقارير المحفوظة ({savedReports.length})
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {savedReports.slice(0, 6).map((sr) => (
                      <div
                        key={sr.id}
                        className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-[#0a2540] dark:text-white">{sr.periodLabel}</div>
                          <div className="text-[10.5px] text-slate-500">
                            بواسطة {sr.generatedByName} • {formatDateTimeAr(sr.generatedAt)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setReportData(sr.report)}
                          className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-[#0891b2] cursor-pointer"
                        >
                          عرض
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: CREATE NEW ORGANIZATION + INITIAL MANAGER                  */}
      {/* ================================================================= */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateOrganization}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden my-auto"
          >
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between bg-[#f7fbfe] dark:bg-[#06182c]">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#0891b2]" />
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white">
                  إنشاء جهة أو شركة جديدة مستقلة
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-200/60 dark:hover:bg-[#103050] flex items-center justify-center text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-4 max-h-[76vh] overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">اسم الجهة / الشركة *</span>
                  <input
                    type="text"
                    required
                    value={newOrgForm.name}
                    onChange={(e) => setNewOrgForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="مثال: شركة النخبة للأمن والسلامة"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">معرف الرابط الفريد (Slug) *</span>
                  <input
                    type="text"
                    dir="ltr"
                    required
                    value={newOrgForm.slug}
                    onChange={(e) =>
                      setNewOrgForm((p) => ({
                        ...p,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"),
                      }))
                    }
                    placeholder="elite-sec"
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">التصنيف</span>
                  <select
                    value={newOrgForm.category}
                    onChange={(e) =>
                      setNewOrgForm((p) => ({ ...p, category: e.target.value as OrganizationCategory }))
                    }
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">الباقة والحد الأقصى للمستخدمين</span>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newOrgForm.plan}
                      onChange={(e) =>
                        setNewOrgForm((p) => ({
                          ...p,
                          plan: e.target.value as OrganizationSubscriptionPlan,
                        }))
                      }
                      className="h-10 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      {Object.entries(PLAN_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={5}
                      value={newOrgForm.maxUsers}
                      onChange={(e) => setNewOrgForm((p) => ({ ...p, maxUsers: Number(e.target.value) }))}
                      className="h-10 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                    />
                  </div>
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">بداية الاشتراك</span>
                  <input
                    type="date"
                    value={newOrgForm.startDate}
                    onChange={(e) => setNewOrgForm((p) => ({ ...p, startDate: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-bold text-slate-700 dark:text-slate-300">انتهاء الاشتراك</span>
                  <input
                    type="date"
                    value={newOrgForm.endDate}
                    onChange={(e) => setNewOrgForm((p) => ({ ...p, endDate: e.target.value }))}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              {/* Operation Mode Selection */}
              <div className="p-3 rounded-xl bg-[#f4f9fd] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2">
                <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#0891b2]" />
                  <span>طريقة تشغيل الجهة في منظومة رَصِين</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(
                    [
                      {
                        value: "both" as const,
                        title: "موحد + مستقل معاً",
                        desc: "تظهر في التطبيق الموحد ولها رابط مستقل خاص بها",
                      },
                      {
                        value: "unified" as const,
                        title: "تطبيق موحد فقط",
                        desc: "تعمل ضمن تطبيق رَصِين الموحد بهويتها الخاصة",
                      },
                      {
                        value: "standalone" as const,
                        title: "تطبيق مستقل فقط",
                        desc: "تعمل عبر رابطها المستقل فقط ولا تظهر للجهات الأخرى",
                      },
                    ] as const
                  ).map((opt) => {
                    const active = newOrgForm.operationMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setNewOrgForm((p) => ({ ...p, operationMode: opt.value }))}
                        className={`p-2.5 rounded-xl border text-right cursor-pointer transition-all ${
                          active
                            ? "bg-[#0a2540] text-white border-[#0891b2] shadow-xs"
                            : "bg-white dark:bg-[#081d33] text-slate-700 dark:text-slate-200 border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2]"
                        }`}
                      >
                        <div className="font-black text-[11.5px]">{opt.title}</div>
                        <div className={`text-[10px] mt-0.5 ${active ? "text-cyan-200" : "text-slate-500 dark:text-slate-400"}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: "primaryColor" as const, label: "اللون الأساسي" },
                  { key: "secondaryColor" as const, label: "اللون الثانوي" },
                  { key: "accentColor" as const, label: "لون التمييز" },
                ].map((c) => (
                  <label
                    key={c.key}
                    className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer"
                  >
                    <span className="font-bold text-slate-700 dark:text-slate-300">{c.label}</span>
                    <input
                      type="color"
                      value={newOrgForm[c.key]}
                      onChange={(e) => setNewOrgForm((p) => ({ ...p, [c.key]: e.target.value }))}
                      className="w-7 h-7 bg-transparent border-0 cursor-pointer"
                    />
                  </label>
                ))}
              </div>

              {/* Optional Primary Manager */}
              <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-3">
                <label className="flex items-center gap-2 font-black text-[#0a2540] dark:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newOrgForm.createManagerNow}
                    onChange={(e) =>
                      setNewOrgForm((p) => ({ ...p, createManagerNow: e.target.checked }))
                    }
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span>إنشاء حساب مدير الجهة الرئيسي مباشرة</span>
                </label>

                {newOrgForm.createManagerNow && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={newOrgForm.managerName}
                      onChange={(e) => setNewOrgForm((p) => ({ ...p, managerName: e.target.value }))}
                      placeholder="اسم مدير الجهة"
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={newOrgForm.managerUsername}
                      onChange={(e) => setNewOrgForm((p) => ({ ...p, managerUsername: e.target.value }))}
                      placeholder="اسم المستخدم (مثال: mgr_elite)"
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                    />
                    <input
                      type="tel"
                      dir="ltr"
                      value={newOrgForm.managerPhone}
                      onChange={(e) => setNewOrgForm((p) => ({ ...p, managerPhone: e.target.value }))}
                      placeholder="رقم الجوال"
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono text-slate-900 dark:text-white"
                    />
                    <input
                      type="password"
                      required
                      value={newOrgForm.managerPassword}
                      onChange={(e) => setNewOrgForm((p) => ({ ...p, managerPassword: e.target.value }))}
                      placeholder="كلمة المرور (6 خانات+)"
                      className="h-9 px-3 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 border-t border-[#cadce9] dark:border-[#184468] flex items-center justify-end gap-2 bg-[#f7fbfe] dark:bg-[#06182c]">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="h-9 px-4 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={creatingOrg}
                className="h-9 px-5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black cursor-pointer"
              >
                {creatingOrg ? "جاري الإنشاء..." : "إنشاء الجهة وتخصيص رابطها"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODAL: EDIT MANAGER GRANULAR PERMISSIONS                          */}
      {/* ================================================================= */}
      {editingPermsUser && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditingPermsUser(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="p-4 border-b border-[#cadce9] dark:border-[#184468] flex items-center justify-between">
              <div className="text-sm font-black text-[#0a2540] dark:text-white">
                تعديل صلاحيات المدير: {editingPermsUser.name}
              </div>
              <button
                type="button"
                onClick={() => setEditingPermsUser(null)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 grid grid-cols-2 gap-2 max-h-[60vh] overflow-y-auto text-xs">
              {MANAGER_PERMISSION_LABELS.map((perm) => (
                <label
                  key={perm.key}
                  className="flex items-center gap-2 p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={editingPermsList.includes(perm.key)}
                    onChange={(e) =>
                      setEditingPermsList((prev) =>
                        e.target.checked
                          ? [...prev, perm.key]
                          : prev.filter((k) => k !== perm.key)
                      )
                    }
                    className="accent-[#0891b2]"
                  />
                  <span className="font-bold text-slate-700 dark:text-slate-200">{perm.label}</span>
                </label>
              ))}
            </div>
            <div className="p-4 border-t border-[#cadce9] dark:border-[#184468] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingPermsUser(null)}
                className="h-9 px-4 rounded-xl bg-[#f4f9fd] dark:bg-[#06182c] text-xs font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={() => void handleSaveManagerPermissions()}
                className="h-9 px-4 rounded-xl bg-[#0891b2] text-white text-xs font-black cursor-pointer"
              >
                حفظ الصلاحيات
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
