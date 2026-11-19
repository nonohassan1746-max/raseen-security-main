import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bell,
  Check,
  CheckCircle2,
  Compass,
  Crown,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Megaphone,
  Monitor,
  Palette,
  Plus,
  Radar,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Moon,
  Trash2,
  Type,
  Upload,
  Users,
  X,
} from "lucide-react";
import {
  AppCustomFeatureItem,
  AppDesignBackgroundStyle,
  AppDesignButtonRadius,
  AppDesignButtonStyle,
  AppDesignConfig,
  AppDesignFontFamily,
  AppDesignIconStyle,
  AppDesignLogoPreset,
  AppDesignSidebarStyle,
  AppDesignStateForTarget,
  AppDesignsStore,
  AppSpecificFeaturesConfig,
  AppSpecificSettingsConfig,
  DesignTargetApp,
  DynamicModuleDefinition,
  DynamicSidebarPlacement,
  SharedAppSettingsState,
} from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { useAuth } from "../context/AuthContext";
import { RaseenDefaultLogo } from "./MinistryEmblem";
import { OwnerSharedSettingsPanel } from "./OwnerSharedSettingsPanel";

interface OwnerAppDesignStudioProps {
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
  dynamicModules?: DynamicModuleDefinition[];
  onDynamicModulesChanged?: () => void;
}

type AppManagementScope = DesignTargetApp | "shared";

type StudioSectionTab =
  | "colors_bg"
  | "logo_icons"
  | "fonts_buttons"
  | "menus_order"
  | "features_settings"
  | "history";

const DEFAULT_FEATURES_CONFIG: AppSpecificFeaturesConfig = {
  enableQuickActionsBar: true,
  enableThemeSwitcher: true,
  enableMobilePreviewToggle: true,
  enableNotificationsBell: true,
  enableAiAssistant: true,
  enableBiometricLogin: true,
  compactCardsMode: false,
  hideFooter: false,
  appNoticeBannerEnabled: false,
  appNoticeBannerTitle: "",
  appNoticeBannerMessage: "",
  appNoticeBannerTone: "info",
  customFeatures: [],
};

function getDefaultAppSettings(targetApp: DesignTargetApp): AppSpecificSettingsConfig {
  return {
    sessionSyncIntervalSec: targetApp === "manager" ? 15 : 30,
    operationalDirectiveTitle:
      targetApp === "manager" ? "توجيهات القيادة والمراجعة" : "توجيهات التشغيل الميداني",
    operationalDirectiveBody: "",
    showDirectiveOnDashboard: false,
    strictOrderedSidebar: true,
  };
}

function ensureDraftExtras(
  raw: AppDesignConfig,
  targetApp: DesignTargetApp
): AppDesignConfig {
  return {
    ...raw,
    hiddenTabs: Array.isArray(raw.hiddenTabs) ? [...raw.hiddenTabs] : [],
    tabLabels: raw.tabLabels && typeof raw.tabLabels === "object" ? { ...raw.tabLabels } : {},
    features: {
      ...DEFAULT_FEATURES_CONFIG,
      ...(raw.features || {}),
      customFeatures: Array.isArray(raw.features?.customFeatures)
        ? raw.features.customFeatures.map((item) => ({ ...item }))
        : [],
    },
    appSettings: {
      ...getDefaultAppSettings(targetApp),
      ...(raw.appSettings || {}),
    },
  };
}

function buildFallbackSharedState(): SharedAppSettingsState {
  const base = {
    systemName: "منظومة رَصِين للأمن والسلامة",
    organizationName: "منظومة رَصِين",
    organizationSubtitle: "RASEEN SECURITY & SAFETY",
    departmentName: "إدارة الأمن والسلامة",
    slogan: "معاً .. لبيئة عمل آمنة ومستدامة",
    operationalInstructions:
      "الالتزام الكامل بالزي الرسمي، تفقد نقاط التفتيش في موعدها، ورفع البلاغات والمخالفات فور رصدها.",
    notificationsEnabled: true,
    geofenceRadiusMeters: 50,
    allowSelfRegistration: true,
    requireManagerApprovalForNewUsers: true,
    biometricPolicyEnabled: true,
    supportTitle: "مركز الدعم والمساعدة الموحد",
    supportPhone: "920000911",
    supportEmail: "support@raseen.local",
    footerText: "النظام يعمل بشكل طبيعي",
    selectedModel: "gemini-3.8-flash" as const,
    responseTone: "balanced" as const,
    updatedAt: new Date().toISOString(),
  };
  return {
    draft: base,
    published: { ...base },
    hasUnpublishedDraft: false,
    publishedVersionNumber: 1,
    lastSavedAt: null,
    lastPublishedAt: null,
    lastPublishedBy: null,
    history: [],
  };
}

const FONT_OPTIONS: { value: AppDesignFontFamily; label: string; sample: string }[] = [
  { value: "Tajawal", label: "تجول (Tajawal) — الافتراضي الرسمي", sample: "منظومة رَصِين للأمن والسلامة" },
  { value: "Cairo", label: "القاهرة (Cairo) — هندسي عصري", sample: "منظومة رَصِين للأمن والسلامة" },
  { value: "IBM Plex Sans Arabic", label: "آي بي إم بلكس (IBM Plex Arabic)", sample: "منظومة رَصِين للأمن والسلامة" },
  { value: "Almarai", label: "المراعي (Almarai) — واضح ومقروء", sample: "منظومة رَصِين للأمن والسلامة" },
  { value: "Noto Kufi Arabic", label: "نوتو كوفي (Noto Kufi) — قيادي رسمي", sample: "منظومة رَصِين للأمن والسلامة" },
  { value: "Readex Pro", label: "ريديكس برو (Readex Pro) — تقني مرن", sample: "منظومة رَصِين للأمن والسلامة" },
];

const VIEW_LABELS: Record<string, string> = {
  control_center: "مركز القيادة والسيطرة",
  dashboard: "الرئيسية (لوحة المؤشرات)",
  employees: "إدارة الموظفين",
  attendance: "نسب الحضور والبصمة",
  ministry_geofence: "نطاق المنشأة",
  site_handover: "استلام وتسليم الموقع",
  radar: "استلام الورديات بالكاميرا والرادار",
  leave_permissions: "استئذانات الأفراد",
  fingerprint_corrections: "طلبات تعديل البصمة",
  circulars: "التعاميم الرسمية",
  violations: "المخالفات",
  violation_monitoring: "رصد ومتابعة المخالفات",
  incidents: "الحوادث والبلاغات",
  risks: "إدارة المخاطر",
  equipment: "معدات السلامة",
  fire_extinguishers: "معدات إطفاء الحريق",
  fire_training: "دليل وتدريب الطفايات",
  first_aid_center: "مركز الإسعافات الأولية",
  ai_intelligence_center: "مركز الذكاء الاصطناعي",
  shifts: "الورديات والجدول",
  completed_tours: "الجولات المنجزة",
  reports: "التقارير والإحصائيات",
  managers_permissions: "إدارة المدراء والصلاحيات",
  manager_review: "وضع المراجعة والاعتماد",
  settings: "الإعدادات",
  support: "الدعم والمساعدة",
};

const GROUP_LABELS: Record<string, string> = {
  leadership: "القيادة والإدارة",
  operations: "التشغيل والحضور",
  safety: "الأمن والسلامة",
  intelligence: "التطوير والذكاء",
  custom: "أقسام النظام المخصصة",
};

const DASHBOARD_SECTION_LABELS: Record<string, { title: string; hint: string }> = {
  hero: { title: "شريط حالة الأمن الآن", hint: "الحالة الفورية للنظام واسم المنشأة" },
  kpis: { title: "بطاقات مؤشرات القوة والحضور", hint: "إجمالي الأفراد · على رأس العمل · الغائبون · المتأخرون" },
  sites: { title: "حالة المواقع والتصوير المباشر", hint: "المواقع الثلاثة + مركز استلام وتسليم المواقع + الدوائر" },
  alerts: { title: "الورديات والتنبيهات ومؤشرات KPI", hint: "جدول ورديات اليوم + البلاغات + الأداء" },
  quick_actions: { title: "شريط الاختصارات السريعة", hint: "انتقال مباشر للأقسام الأساسية" },
};

const BOTTOM_NAV_CANDIDATES = [
  "dashboard",
  "control_center",
  "site_handover",
  "attendance",
  "employees",
  "fire_extinguishers",
  "circulars",
  "radar",
  "incidents",
  "leave_permissions",
  "fingerprint_corrections",
  "violations",
  "shifts",
  "support",
];

interface DesignPreset {
  id: string;
  name: string;
  swatch: [string, string, string];
  patch: Partial<AppDesignConfig>;
}

const DESIGN_PRESETS: DesignPreset[] = [
  {
    id: "raseen_navy",
    name: "رَصِين الكحلي الرسمي",
    swatch: ["#0a2540", "#0891b2", "#22d3ee"],
    patch: {
      presetName: "رَصِين الكحلي الرسمي",
      primaryColor: "#0a2540",
      secondaryColor: "#0891b2",
      accentColor: "#22d3ee",
      canvasBgLight: "#eef5fa",
      canvasBgDark: "#051424",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#09213a",
      sidebarBgLight: "#eef5fa",
      sidebarBgDark: "#06182c",
      buttonBgColor: "#0891b2",
      buttonTextColor: "#ffffff",
      iconColor: "#0891b2",
      backgroundStyle: "solid",
      fontFamily: "Tajawal",
    },
  },
  {
    id: "field_emerald",
    name: "الميداني الزمردي",
    swatch: ["#064e3b", "#0d9488", "#2dd4bf"],
    patch: {
      presetName: "الميداني الزمردي",
      primaryColor: "#064e3b",
      secondaryColor: "#0d9488",
      accentColor: "#2dd4bf",
      canvasBgLight: "#effaf6",
      canvasBgDark: "#041c18",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#082924",
      sidebarBgLight: "#e8f6f2",
      sidebarBgDark: "#05211d",
      buttonBgColor: "#0d9488",
      buttonTextColor: "#ffffff",
      iconColor: "#0d9488",
      backgroundStyle: "soft_gradient",
      fontFamily: "Cairo",
    },
  },
  {
    id: "exec_slate",
    name: "التنفيذي الفولاذي",
    swatch: ["#0f172a", "#0284c7", "#38bdf8"],
    patch: {
      presetName: "التنفيذي الفولاذي",
      primaryColor: "#0f172a",
      secondaryColor: "#0284c7",
      accentColor: "#38bdf8",
      canvasBgLight: "#f1f5f9",
      canvasBgDark: "#090f1c",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#111b2e",
      sidebarBgLight: "#f8fafc",
      sidebarBgDark: "#0c1424",
      buttonBgColor: "#0284c7",
      buttonTextColor: "#ffffff",
      iconColor: "#0284c7",
      backgroundStyle: "mesh",
      fontFamily: "IBM Plex Sans Arabic",
    },
  },
  {
    id: "command_indigo",
    name: "القيادي النيلي",
    swatch: ["#1e1b4b", "#4f46e5", "#818cf8"],
    patch: {
      presetName: "القيادي النيلي",
      primaryColor: "#1e1b4b",
      secondaryColor: "#4f46e5",
      accentColor: "#818cf8",
      canvasBgLight: "#f3f4fc",
      canvasBgDark: "#0b0a24",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#151438",
      sidebarBgLight: "#eef0fb",
      sidebarBgDark: "#100f2e",
      buttonBgColor: "#4f46e5",
      buttonTextColor: "#ffffff",
      iconColor: "#4f46e5",
      backgroundStyle: "soft_gradient",
      fontFamily: "Almarai",
    },
  },
  {
    id: "alert_amber",
    name: "الطوارئ الوقائي",
    swatch: ["#451a03", "#d97706", "#fbbf24"],
    patch: {
      presetName: "الطوارئ الوقائي",
      primaryColor: "#451a03",
      secondaryColor: "#d97706",
      accentColor: "#fbbf24",
      canvasBgLight: "#fef9ef",
      canvasBgDark: "#1c0e04",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#2a1608",
      sidebarBgLight: "#fdf4e3",
      sidebarBgDark: "#221106",
      buttonBgColor: "#d97706",
      buttonTextColor: "#ffffff",
      iconColor: "#d97706",
      backgroundStyle: "mesh",
      fontFamily: "Readex Pro",
    },
  },
];

async function compressImageFileToDataUrl(
  file: File,
  maxDim: number,
  quality = 0.86
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("تعذر قراءة ملف الصورة."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("ملف الصورة غير صالح."));
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const mime = file.type === "image/png" ? "image/png" : "image/jpeg";
        resolve(canvas.toDataURL(mime, quality));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

function getPreviewRadiusPx(r: AppDesignButtonRadius): string {
  switch (r) {
    case "sm":
      return "6px";
    case "md":
      return "10px";
    case "full":
      return "9999px";
    default:
      return "14px";
  }
}

export const OwnerAppDesignStudio: React.FC<OwnerAppDesignStudioProps> = ({
  onNotify,
  onChanged,
  dynamicModules = [],
  onDynamicModulesChanged,
}) => {
  const { user } = useAuth();
  const [store, setStore] = useState<AppDesignsStore | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [scope, setScope] = useState<AppManagementScope>("manager");
  const targetApp: DesignTargetApp = scope === "employee" ? "employee" : "manager";
  const [activeSection, setActiveSection] = useState<StudioSectionTab>("colors_bg");
  const [draft, setDraft] = useState<AppDesignConfig | null>(null);
  const [isDirtyLocal, setIsDirtyLocal] = useState<boolean>(false);

  // Scoped section & custom feature inline creators
  const [newSectionTitle, setNewSectionTitle] = useState<string>("");
  const [newSectionDesc, setNewSectionDesc] = useState<string>("");
  const [newSectionPlacement, setNewSectionPlacement] = useState<DynamicSidebarPlacement>("custom");
  const [savingScopedModule, setSavingScopedModule] = useState<boolean>(false);
  const [togglingModuleId, setTogglingModuleId] = useState<string | null>(null);
  const [sectionSearch, setSectionSearch] = useState<string>("");

  const [newFeatureTitle, setNewFeatureTitle] = useState<string>("");
  const [newFeatureBadge, setNewFeatureBadge] = useState<string>("");
  const [newFeatureDesc, setNewFeatureDesc] = useState<string>("");
  const [newFeatureTargetTab, setNewFeatureTargetTab] = useState<string>("");

  // Preview settings (independent of Owner's global screen)
  const [previewDevice, setPreviewDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">("dark");

  // Action states
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [publishing, setPublishing] = useState<boolean>(false);
  const [rollingBack, setRollingBack] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);

  // Modals (no window.confirm / window.alert)
  const [publishModalOpen, setPublishModalOpen] = useState<boolean>(false);
  const [publishNote, setPublishNote] = useState<string>("");
  const [rollbackConfirmTarget, setRollbackConfirmTarget] = useState<{
    snapshotId?: string;
    label: string;
  } | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState<boolean>(false);

  const authHeaders = useMemo(() => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (user?.id) h["x-user-id"] = user.id;
    if (user?.role) h["x-user-role"] = user.role;
    return h;
  }, [user?.id, user?.role]);

  const scopeRef = useRef<DesignTargetApp>("manager");
  scopeRef.current = targetApp;

  const loadStore = useCallback(
    async (preserveLocalDraft = false) => {
      try {
        const res = await fetch("/api/owner/app-designs", {
          cache: "no-store",
          headers: authHeaders,
        });
        const data = await safeReadJson<any>(res, {});
        if (!res.ok) {
          onNotify("error", extractApiErrorMessage(res, data, "تعذر تحميل إعدادات إدارة التطبيقات."));
          return;
        }
        const incomingStore = data?.appDesigns || data?.designs;
        if (incomingStore) {
          const nextStore = incomingStore as AppDesignsStore;
          setStore(nextStore);
          if (!preserveLocalDraft) {
            const activeApp = scopeRef.current;
            setDraft(
              ensureDraftExtras(JSON.parse(JSON.stringify(nextStore[activeApp].draft)), activeApp)
            );
            setIsDirtyLocal(false);
          }
        }
      } catch {
        onNotify("error", "تعذر الاتصال بالخادم أثناء تحميل إدارة التطبيقات.");
      } finally {
        setLoading(false);
      }
    },
    [authHeaders, onNotify]
  );

  useEffect(() => {
    void loadStore(false);
  }, [loadStore]);

  const handleSelectScope = (nextScope: AppManagementScope) => {
    if (nextScope === scope) return;
    setScope(nextScope);
    if (nextScope !== "shared" && store?.[nextScope]?.draft) {
      setDraft(ensureDraftExtras(JSON.parse(JSON.stringify(store[nextScope].draft)), nextScope));
      setIsDirtyLocal(false);
    }
  };

  const targetState: AppDesignStateForTarget | null = store ? store[targetApp] : null;

  const updateDraft = (patch: Partial<AppDesignConfig>) => {
    setDraft((prev) => (prev ? ensureDraftExtras({ ...prev, ...patch }, targetApp) : prev));
    setIsDirtyLocal(true);
  };

  const updateFeatures = (patch: Partial<AppSpecificFeaturesConfig>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const clean = ensureDraftExtras(prev, targetApp);
      return {
        ...clean,
        features: { ...clean.features!, ...patch },
      };
    });
    setIsDirtyLocal(true);
  };

  const updateAppSettings = (patch: Partial<AppSpecificSettingsConfig>) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const clean = ensureDraftExtras(prev, targetApp);
      return {
        ...clean,
        appSettings: { ...clean.appSettings!, ...patch },
      };
    });
    setIsDirtyLocal(true);
  };

  const handleToggleDynamicModuleForApp = async (mod: DynamicModuleDefinition) => {
    setTogglingModuleId(mod.id);
    try {
      const currentRoles = mod.permissions?.visibleToRoles || ["owner"];
      const hasRole = currentRoles.includes(targetApp);
      let nextVisible = hasRole
        ? currentRoles.filter((r) => r !== targetApp)
        : Array.from(new Set([...currentRoles, targetApp]));
      if (!nextVisible.includes("owner")) {
        nextVisible = ["owner", ...nextVisible];
      }
      const currentCreate = mod.permissions?.allowCreateRoles || ["owner"];
      const nextCreate = hasRole
        ? currentCreate
        : Array.from(new Set([...currentCreate, targetApp]));

      const res = await fetch(`/api/owner/dynamic-modules/${mod.id}`, {
        method: "PUT",
        headers: authHeaders,
        body: JSON.stringify({
          title: mod.title,
          description: mod.description || "",
          icon: mod.icon || "Layers",
          sidebarPlacement: mod.sidebarPlacement || "custom",
          enabled: mod.enabled !== false,
          allowAttachments: mod.allowAttachments !== false,
          allowedAttachmentKinds: mod.allowedAttachmentKinds || ["image", "video", "file"],
          maxAttachments: mod.maxAttachments || 6,
          enableStatusWorkflow: mod.enableStatusWorkflow !== false,
          fields: mod.fields || [],
          requestTypes: mod.requestTypes || [],
          permissions: {
            visibleToRoles: nextVisible,
            allowCreateRoles: nextCreate,
            allowEditRoles: mod.permissions?.allowEditRoles || ["owner"],
            allowDeleteRoles: mod.permissions?.allowDeleteRoles || ["owner"],
            allowStatusChangeRoles: mod.permissions?.allowStatusChangeRoles || ["owner", "manager"],
          },
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحديث ظهور القسم لهذا التطبيق."));
        return;
      }
      onNotify(
        "success",
        hasRole
          ? `تم إخفاء «${mod.title}» من ${targetApp === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"} فقط.`
          : `تم إظهار «${mod.title}» في ${targetApp === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"} فقط.`
      );
      onDynamicModulesChanged?.();
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء تحديث صلاحية القسم.");
    } finally {
      setTogglingModuleId(null);
    }
  };

  const handleCreateScopedDynamicModule = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newSectionTitle.trim();
    if (title.length < 2) {
      onNotify("error", "يرجى كتابة اسم القسم الجديد (حرفان على الأقل).");
      return;
    }
    setSavingScopedModule(true);
    try {
      const res = await fetch("/api/owner/dynamic-modules", {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          title,
          description: newSectionDesc.trim() || `قسم خاص بـ ${targetApp === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"}`,
          icon: "Layers",
          sidebarPlacement: newSectionPlacement,
          enabled: true,
          allowAttachments: true,
          allowedAttachmentKinds: ["image", "video", "file"],
          maxAttachments: 6,
          enableStatusWorkflow: true,
          fields: [
            {
              key: "subject",
              label: "العنوان / البيان",
              type: "text",
              required: true,
              showInTable: true,
            },
            {
              key: "details",
              label: "التفاصيل والملاحظات",
              type: "textarea",
              required: false,
              showInTable: true,
            },
          ],
          requestTypes: [],
          permissions: {
            visibleToRoles: ["owner", targetApp],
            allowCreateRoles: ["owner", targetApp],
            allowEditRoles: ["owner", targetApp],
            allowDeleteRoles: ["owner"],
            allowStatusChangeRoles: ["owner", targetApp],
          },
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر إنشاء القسم المخصص."));
        return;
      }
      setNewSectionTitle("");
      setNewSectionDesc("");
      onNotify(
        "success",
        `تم إنشاء القسم «${title}» وتخصيصه لـ ${
          targetApp === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"
        } فقط دون التأثير على التطبيق الآخر.`
      );
      onDynamicModulesChanged?.();
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء إنشاء القسم.");
    } finally {
      setSavingScopedModule(false);
    }
  };

  const handleAddCustomFeature = () => {
    const title = newFeatureTitle.trim();
    if (!title) {
      onNotify("error", "يرجى إدخال عنوان الخاصية المخصصة أولاً.");
      return;
    }
    const existing = draft?.features?.customFeatures || [];
    const nextItem: AppCustomFeatureItem = {
      id: `cf-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      key: `custom_${existing.length + 1}`,
      title,
      value: newFeatureBadge.trim(),
      badgeText: newFeatureBadge.trim() || undefined,
      description: newFeatureDesc.trim() || undefined,
      targetTab: newFeatureTargetTab || undefined,
      enabled: true,
      showOnDashboard: true,
    };
    updateFeatures({ customFeatures: [...existing, nextItem] });
    setNewFeatureTitle("");
    setNewFeatureBadge("");
    setNewFeatureDesc("");
    setNewFeatureTargetTab("");
  };

  const moveArrayItem = (arr: string[], idx: number, dir: -1 | 1): string[] => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= arr.length) return arr;
    const copy = [...arr];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    return copy;
  };

  const handleToggleBottomTab = (tabId: string) => {
    if (!draft) return;
    const current = draft.bottomNavTabs || [];
    if (current.includes(tabId)) {
      if (current.length <= 1) return;
      updateDraft({ bottomNavTabs: current.filter((t) => t !== tabId) });
    } else {
      if (current.length >= 4) {
        updateDraft({ bottomNavTabs: [...current.slice(1), tabId] });
      } else {
        updateDraft({ bottomNavTabs: [...current, tabId] });
      }
    }
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 360, 0.88);
      updateDraft({ logoDataUrl: dataUrl, logoPreset: "custom_image" });
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر معالجة صورة الشعار.");
    }
  };

  const handleBackgroundFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1280, 0.82);
      updateDraft({ backgroundImageUrl: dataUrl });
    } catch (err: any) {
      onNotify("error", err?.message || "تعذر معالجة صورة الخلفية.");
    }
  };

  const handleSaveDraft = async () => {
    if (!draft) return;
    setSavingDraft(true);
    try {
      const res = await fetch(`/api/owner/app-designs/${targetApp}/draft`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ design: draft }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ مسودة التصميم."));
        return;
      }
      if (data?.state) {
        setStore((prev) => (prev ? { ...prev, [targetApp]: data.state } : prev));
        setDraft(JSON.parse(JSON.stringify(data.state.draft)));
      }
      setIsDirtyLocal(false);
      onNotify("success", data?.message || "تم حفظ مسودة التصميم بنجاح (دون نشرها للمستخدمين بعد).");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء حفظ التصميم.");
    } finally {
      setSavingDraft(false);
    }
  };

  const handleConfirmPublish = async () => {
    if (!draft) return;
    setPublishing(true);
    try {
      const res = await fetch(`/api/owner/app-designs/${targetApp}/publish`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          design: draft,
          note: publishNote.trim() || undefined,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر اعتماد ونشر التصميم."));
        return;
      }
      if (data?.state) {
        setStore((prev) => (prev ? { ...prev, [targetApp]: data.state } : prev));
        setDraft(JSON.parse(JSON.stringify(data.state.draft)));
      }
      setIsDirtyLocal(false);
      setPublishModalOpen(false);
      setPublishNote("");
      onNotify(
        "success",
        data?.message ||
          `تم اعتماد ونشر التصميم الجديد على ${
            targetApp === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"
          } فقط دون التأثير على التطبيق الآخر.`
      );
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء نشر التصميم.");
    } finally {
      setPublishing(false);
    }
  };

  const handleConfirmRollback = async () => {
    if (!rollbackConfirmTarget) return;
    setRollingBack(true);
    try {
      const res = await fetch(`/api/owner/app-designs/${targetApp}/rollback`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({
          snapshotId: rollbackConfirmTarget.snapshotId || undefined,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر الرجوع للتصميم السابق."));
        return;
      }
      if (data?.state) {
        setStore((prev) => (prev ? { ...prev, [targetApp]: data.state } : prev));
        setDraft(JSON.parse(JSON.stringify(data.state.draft)));
      }
      setIsDirtyLocal(false);
      setRollbackConfirmTarget(null);
      onNotify("success", data?.message || "تمت استعادة التصميم السابق ونشره بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم أثناء استعادة التصميم السابق.");
    } finally {
      setRollingBack(false);
    }
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await fetch(`/api/owner/app-designs/${targetApp}/reset`, {
        method: "POST",
        headers: authHeaders,
        body: JSON.stringify({ publishImmediately: true }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر استعادة التصميم الافتراضي."));
        return;
      }
      if (data?.state) {
        setStore((prev) => (prev ? { ...prev, [targetApp]: data.state } : prev));
        setDraft(JSON.parse(JSON.stringify(data.state.draft)));
      }
      setIsDirtyLocal(false);
      setResetConfirmOpen(false);
      onNotify("success", data?.message || "تمت استعادة التصميم الافتراضي لـ رَصِين بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setResetting(false);
    }
  };

  if (loading || !draft || !store) {
    return (
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-8 text-center text-xs text-slate-600 dark:text-slate-300 space-y-2">
        <RefreshCw className="w-6 h-6 mx-auto text-[#0891b2] animate-spin" />
        <p className="font-bold">جاري تحميل استوديو تصميم التطبيقات المستقل...</p>
      </div>
    );
  }

  const targetLabel = targetApp === "manager" ? "تطبيق المدير" : "تطبيق الموظفين";
  const otherTargetLabel = targetApp === "manager" ? "تطبيق الموظفين" : "تطبيق المدير";
  const historyList = targetState?.history || [];

  const renderColorInput = (
    label: string,
    value: string,
    onChange: (hex: string) => void
  ) => (
    <div className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
      <div className="min-w-0">
        <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
          {label}
        </div>
        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase" dir="ltr">
          {value}
        </div>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(value) ? value : "#0891b2"}
          onChange={(e) => onChange(e.target.value)}
          className="w-8 h-8 rounded-lg border border-slate-300 dark:border-[#184468] cursor-pointer bg-transparent p-0"
          aria-label={label}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9a-fA-F]{0,6}$/.test(v)) onChange(v);
          }}
          dir="ltr"
          className="w-20 h-8 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-mono text-slate-800 dark:text-slate-100 text-center"
        />
      </div>
    </div>
  );

  // Render Live Interactive Preview using current draft
  const renderLivePreview = () => {
    const safeDraft = ensureDraftExtras(draft, targetApp);
    const hiddenSet = new Set(safeDraft.hiddenTabs || []);
    const feat = safeDraft.features!;
    const appCfg = safeDraft.appSettings!;

    const isPrevDark =
      draft.defaultThemeMode === "dark"
        ? true
        : draft.defaultThemeMode === "light"
        ? false
        : previewTheme === "dark";

    const canvasColor = isPrevDark ? draft.canvasBgDark : draft.canvasBgLight;
    const surfaceColor = isPrevDark ? draft.surfaceBgDark : draft.surfaceBgLight;
    const sidebarColor = isPrevDark ? draft.sidebarBgDark : draft.sidebarBgLight;
    const textPrimary = isPrevDark ? "#f1f5f9" : "#0f172a";
    const textMuted = isPrevDark ? "#94a3b8" : "#475569";
    const borderCol = isPrevDark ? "rgba(255,255,255,0.12)" : "#cbd5e1";
    const btnRadius = getPreviewRadiusPx(draft.buttonRadius);
    const fontScalePx =
      draft.fontScale === "compact" ? 11.5 : draft.fontScale === "large" ? 14 : 12.5;
    const headingWeightNum =
      draft.headingWeight === "black" ? 900 : draft.headingWeight === "extrabold" ? 800 : 700;

    let canvasBgImage: string | undefined;
    if (draft.backgroundImageUrl) {
      canvasBgImage = `url(${draft.backgroundImageUrl})`;
    } else if (draft.backgroundStyle === "soft_gradient") {
      canvasBgImage = `linear-gradient(135deg, ${canvasColor} 0%, ${draft.primaryColor}22 50%, ${draft.secondaryColor}26 100%)`;
    } else if (draft.backgroundStyle === "mesh") {
      canvasBgImage = `radial-gradient(at 18% 20%, ${draft.secondaryColor}28 0px, transparent 55%), radial-gradient(at 85% 80%, ${draft.accentColor}22 0px, transparent 55%)`;
    }

    const previewBtnStyle: React.CSSProperties =
      draft.buttonStyle === "gradient"
        ? {
            backgroundImage: `linear-gradient(to left, ${draft.buttonBgColor}, ${draft.accentColor})`,
            color: draft.buttonTextColor,
            borderRadius: btnRadius,
          }
        : draft.buttonStyle === "soft"
        ? {
            backgroundColor: `${draft.buttonBgColor}24`,
            color: isPrevDark ? draft.accentColor : draft.buttonBgColor,
            border: `1px solid ${draft.buttonBgColor}55`,
            borderRadius: btnRadius,
          }
        : {
            backgroundColor: draft.buttonBgColor,
            color: draft.buttonTextColor,
            borderRadius: btnRadius,
          };

    const renderPreviewLogo = (size = 28) => {
      if (draft.logoPreset === "custom_image" && draft.logoDataUrl) {
        return (
          <img
            src={draft.logoDataUrl}
            alt={draft.appName}
            style={{ width: size, height: size }}
            className="rounded-lg object-contain bg-white p-0.5 shrink-0"
          />
        );
      }
      if (draft.logoPreset === "crown") {
        return (
          <div
            style={{
              width: size,
              height: size,
              backgroundImage: `linear-gradient(135deg, ${draft.primaryColor}, ${draft.secondaryColor})`,
            }}
            className="rounded-lg flex items-center justify-center text-white shrink-0 border border-white/25"
          >
            <Crown className="w-4 h-4" />
          </div>
        );
      }
      if (draft.logoPreset === "compass") {
        return (
          <div
            style={{
              width: size,
              height: size,
              backgroundImage: `linear-gradient(135deg, ${draft.primaryColor}, ${draft.secondaryColor})`,
            }}
            className="rounded-lg flex items-center justify-center text-white shrink-0 border border-white/25"
          >
            <Compass className="w-4 h-4" />
          </div>
        );
      }
      if (draft.logoPreset === "radar") {
        return (
          <div
            style={{
              width: size,
              height: size,
              backgroundImage: `linear-gradient(135deg, ${draft.primaryColor}, ${draft.secondaryColor})`,
            }}
            className="rounded-lg flex items-center justify-center text-white shrink-0 border border-white/25"
          >
            <Radar className="w-4 h-4" />
          </div>
        );
      }
      return (
        <RaseenDefaultLogo
          className="shrink-0"
          primaryColor={draft.primaryColor}
          secondaryColor={draft.secondaryColor}
        />
      );
    };

    const activeScopedModules = dynamicModules.filter(
      (m) => m.enabled !== false && (m.permissions?.visibleToRoles || []).includes(targetApp)
    );
    const activeCustomFeatures = (feat.customFeatures || []).filter(
      (c) => c.enabled && c.showOnDashboard !== false
    );

    const topGroups = safeDraft.groupOrder.slice(0, 3);
    const topSections = safeDraft.dashboardSectionOrder.filter((sec) =>
      sec === "quick_actions" ? feat.enableQuickActionsBar !== false : true
    );

    return (
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden flex flex-col">
        {/* Preview Toolbar */}
        <div className="px-4 py-3 border-b border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2 bg-[#f7fbfe] dark:bg-[#06182c]">
          <div className="flex items-center gap-2">
            <Eye className="w-4 h-4 text-[#0891b2]" />
            <div>
              <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                معاينة مباشرة قبل النشر — {targetLabel}
              </h3>
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                تعكس التصميم والأقسام والخصائص والإعدادات لـ {targetLabel} فقط
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  previewDevice === "desktop"
                    ? "bg-[#0a2540] text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>سطح المكتب</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                  previewDevice === "mobile"
                    ? "bg-[#0a2540] text-white"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>الجوال</span>
              </button>
            </div>

            {draft.defaultThemeMode === "inherit" && (
              <button
                type="button"
                onClick={() => setPreviewTheme((p) => (p === "dark" ? "light" : "dark"))}
                title="تبديل وضع المعاينة النهاري/الليلي"
                className="w-8 h-8 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-slate-700 dark:text-cyan-300 cursor-pointer"
              >
                {previewTheme === "dark" ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>
        </div>

        {/* Preview Stage */}
        <div className="p-3 sm:p-4 bg-slate-100/70 dark:bg-[#040f1c] flex justify-center">
          <div
            style={{
              fontFamily: `'${draft.fontFamily}', 'Tajawal', sans-serif`,
              fontSize: `${fontScalePx}px`,
              backgroundColor: canvasColor,
              backgroundImage: canvasBgImage,
              backgroundSize: "cover",
              backgroundPosition: "center",
              color: textPrimary,
            }}
            className={`transition-all duration-200 overflow-hidden shadow-xl border ${
              previewDevice === "mobile"
                ? "w-[310px] rounded-[34px] border-4 border-slate-800"
                : "w-full rounded-2xl border-[#cadce9] dark:border-[#184468]"
            }`}
          >
            {/* Preview Top Bar */}
            <div
              style={{
                backgroundImage: `linear-gradient(to left, ${draft.primaryColor}, ${draft.primaryColor}ee)`,
                borderBottom: `2px solid ${draft.accentColor}66`,
              }}
              className="px-3 py-2.5 text-white flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 shrink-0 flex items-center justify-center">
                  {renderPreviewLogo(28)}
                </div>
                <div className="min-w-0">
                  <div
                    style={{ fontWeight: headingWeightNum }}
                    className="text-[12px] leading-tight truncate text-white"
                  >
                    {draft.appName}
                  </div>
                  <div
                    style={{ color: draft.accentColor }}
                    className="text-[9.5px] font-semibold truncate"
                  >
                    {draft.appSubtitle}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {feat.enableNotificationsBell && (
                  <span className="w-5 h-5 rounded-md bg-white/10 flex items-center justify-center">
                    <Bell className="w-3 h-3 text-cyan-200" />
                  </span>
                )}
                {feat.enableThemeSwitcher && (
                  <span className="w-5 h-5 rounded-md bg-white/10 flex items-center justify-center">
                    <Sun className="w-3 h-3 text-amber-200" />
                  </span>
                )}
                <span style={previewBtnStyle} className="px-2 py-0.5 text-[9.5px] font-bold">
                  {targetApp === "manager" ? "المدير" : "الموظف"}
                </span>
              </div>
            </div>

            {/* Preview Body */}
            <div className={`flex ${previewDevice === "mobile" ? "flex-col" : "flex-row min-h-[370px]"}`}>
              {/* Mini Sidebar on Desktop */}
              {previewDevice === "desktop" && (
                <div
                  style={{
                    backgroundColor: sidebarColor,
                    borderLeft: `1px solid ${borderCol}`,
                  }}
                  className="w-44 shrink-0 p-2 space-y-2"
                >
                  {topGroups.map((gId, gIdx) => {
                    const gTitle = safeDraft.groupTitles[gId] || GROUP_LABELS[gId] || gId;
                    const groupItems =
                      gId === "leadership"
                        ? ["control_center", "dashboard", "circulars"]
                        : gId === "operations"
                        ? [targetApp === "manager" ? "employees" : "site_handover", "attendance"]
                        : ["incidents", "fire_extinguishers"];
                    const viewRank = new Map(safeDraft.viewOrder.map((v, idx) => [v, idx]));
                    const sortedItems = groupItems
                      .filter((v) => !hiddenSet.has(v))
                      .sort((a, b) => (viewRank.get(a) ?? 99) - (viewRank.get(b) ?? 99));

                    if (sortedItems.length === 0) return null;

                    return (
                      <div
                        key={gId}
                        style={{
                          backgroundColor:
                            draft.sidebarStyle === "open_clean" ? "transparent" : surfaceColor,
                          border:
                            draft.sidebarStyle === "open_clean"
                              ? "none"
                              : `1px solid ${borderCol}`,
                          borderRadius:
                            draft.sidebarStyle === "compact_cards" ? "10px" : "12px",
                        }}
                        className="overflow-hidden"
                      >
                        <div
                          style={{
                            color:
                              draft.sidebarStyle === "open_clean" ? draft.accentColor : textPrimary,
                            borderBottom:
                              draft.sidebarStyle === "open_clean"
                                ? "none"
                                : `1px solid ${borderCol}`,
                          }}
                          className="px-2 py-1 text-[9.5px] font-black truncate"
                        >
                          {gTitle}
                        </div>
                        <div className="p-1 space-y-0.5">
                          {sortedItems.map((itemKey, iIdx) => {
                            const isActive = gIdx === 0 && iIdx === 0;
                            const label =
                              safeDraft.tabLabels?.[itemKey] || VIEW_LABELS[itemKey] || itemKey;
                            return (
                              <div
                                key={itemKey}
                                style={
                                  isActive
                                    ? {
                                        backgroundImage: `linear-gradient(to left, ${draft.buttonBgColor}, ${draft.accentColor})`,
                                        color: draft.buttonTextColor,
                                        borderRadius: btnRadius,
                                      }
                                    : { borderRadius: btnRadius }
                                }
                                className="px-2 py-1 text-[9.5px] font-bold flex items-center gap-1.5 truncate"
                              >
                                <span
                                  style={
                                    isActive
                                      ? { color: draft.buttonTextColor }
                                      : {
                                          color: draft.iconColor,
                                          backgroundColor:
                                            draft.iconStyle === "badge_rounded" ||
                                            draft.iconStyle === "badge_circle"
                                              ? `${draft.iconColor}20`
                                              : "transparent",
                                          borderRadius:
                                            draft.iconStyle === "badge_circle"
                                              ? "9999px"
                                              : "6px",
                                        }
                                  }
                                  className="w-4 h-4 flex items-center justify-center shrink-0"
                                >
                                  <Shield className="w-3 h-3" />
                                </span>
                                <span className="truncate">{label}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {activeScopedModules.length > 0 && (
                    <div
                      style={{
                        backgroundColor:
                          draft.sidebarStyle === "open_clean" ? "transparent" : surfaceColor,
                        border:
                          draft.sidebarStyle === "open_clean" ? "none" : `1px solid ${borderCol}`,
                        borderRadius: "10px",
                      }}
                      className="overflow-hidden"
                    >
                      <div
                        style={{
                          color: draft.accentColor,
                          borderBottom:
                            draft.sidebarStyle === "open_clean"
                              ? "none"
                              : `1px solid ${borderCol}`,
                        }}
                        className="px-2 py-1 text-[9px] font-black truncate"
                      >
                        أقسام {targetLabel} المخصصة
                      </div>
                      <div className="p-1 space-y-0.5">
                        {activeScopedModules.slice(0, 3).map((m) => (
                          <div
                            key={m.id}
                            className="px-2 py-0.5 text-[9px] font-bold flex items-center gap-1 truncate"
                          >
                            <Layers className="w-2.5 h-2.5 shrink-0" style={{ color: draft.iconColor }} />
                            <span className="truncate">{m.title}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Main Preview Canvas (Ordered Dashboard Sections + Independent Features) */}
              <div className={`flex-1 ${feat.compactCardsMode ? "p-2 space-y-1.5" : "p-2.5 space-y-2"} overflow-hidden`}>
                {feat.appNoticeBannerEnabled && (feat.appNoticeBannerTitle || feat.appNoticeBannerMessage) && (
                  <div
                    style={{
                      backgroundColor:
                        feat.appNoticeBannerTone === "warning"
                          ? "rgba(245,158,11,0.16)"
                          : feat.appNoticeBannerTone === "emerald"
                          ? "rgba(16,185,129,0.16)"
                          : `${draft.secondaryColor}22`,
                      border: `1px solid ${
                        feat.appNoticeBannerTone === "warning"
                          ? "#f59e0b"
                          : feat.appNoticeBannerTone === "emerald"
                          ? "#10b981"
                          : draft.accentColor
                      }`,
                    }}
                    className="rounded-xl px-2.5 py-1.5 text-[9.5px]"
                  >
                    <div className="font-black truncate">
                      {feat.appNoticeBannerTitle || "إعلان خاص بالتطبيق"}
                    </div>
                    {feat.appNoticeBannerMessage && (
                      <div className="opacity-90 truncate">{feat.appNoticeBannerMessage}</div>
                    )}
                  </div>
                )}

                {appCfg.showDirectiveOnDashboard && appCfg.operationalDirectiveBody && (
                  <div
                    style={{
                      backgroundColor: `${draft.secondaryColor}16`,
                      border: `1px solid ${draft.accentColor}66`,
                    }}
                    className="rounded-xl px-2.5 py-1.5 text-[9.5px]"
                  >
                    <div className="font-black truncate">{appCfg.operationalDirectiveTitle}</div>
                    <div className="opacity-85 truncate">{appCfg.operationalDirectiveBody}</div>
                  </div>
                )}

                {topSections.map((sec) => {
                  if (sec === "hero") {
                    return (
                      <div
                        key="hero"
                        style={{
                          backgroundColor: surfaceColor,
                          border: `1px solid ${borderCol}`,
                        }}
                        className="rounded-xl p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div
                            style={{ fontWeight: headingWeightNum }}
                            className="text-[11px] truncate"
                          >
                            {draft.appSlogan}
                          </div>
                          <div style={{ color: textMuted }} className="text-[9.5px] truncate">
                            ترتيب الواجهات · {targetLabel}
                          </div>
                        </div>
                        <button
                          type="button"
                          style={previewBtnStyle}
                          className="px-2.5 py-1 text-[9.5px] font-bold shrink-0"
                        >
                          إجراء سريع
                        </button>
                      </div>
                    );
                  }
                  if (sec === "kpis") {
                    return (
                      <div key="kpis" className="grid grid-cols-2 gap-1.5">
                        <div
                          style={{
                            backgroundColor: surfaceColor,
                            border: `1px solid ${borderCol}`,
                          }}
                          className="rounded-xl p-2"
                        >
                          <div style={{ color: textMuted }} className="text-[9px]">
                            نسبة الالتزام
                          </div>
                          <div
                            style={{ color: draft.iconColor, fontWeight: headingWeightNum }}
                            className="text-sm font-mono tabular-nums"
                          >
                            98%
                          </div>
                        </div>
                        <div
                          style={{
                            backgroundColor: surfaceColor,
                            border: `1px solid ${borderCol}`,
                          }}
                          className="rounded-xl p-2"
                        >
                          <div style={{ color: textMuted }} className="text-[9px]">
                            على رأس العمل
                          </div>
                          <div
                            style={{ color: draft.accentColor, fontWeight: headingWeightNum }}
                            className="text-sm font-mono tabular-nums"
                          >
                            10 أفراد
                          </div>
                        </div>
                      </div>
                    );
                  }
                  if (sec === "quick_actions") {
                    return (
                      <div
                        key="quick_actions"
                        style={{
                          backgroundColor: surfaceColor,
                          border: `1px solid ${borderCol}`,
                        }}
                        className="rounded-xl p-2 flex items-center justify-between gap-1.5"
                      >
                        <span className="text-[9.5px] font-bold">اختصارات سريعة</span>
                        <div className="flex items-center gap-1">
                          <span style={previewBtnStyle} className="px-2 py-0.5 text-[9px] font-bold">
                            الحضور
                          </span>
                          <span style={previewBtnStyle} className="px-2 py-0.5 text-[9px] font-bold">
                            التعاميم
                          </span>
                        </div>
                      </div>
                    );
                  }
                  if (sec === "alerts") {
                    return (
                      <div
                        key="alerts"
                        style={{
                          backgroundColor: surfaceColor,
                          border: `1px solid ${borderCol}`,
                        }}
                        className="rounded-xl p-2 flex items-center justify-between"
                      >
                        <span className="text-[9.5px] font-bold">التنبيهات والورديات</span>
                        <span style={{ color: draft.iconColor }} className="text-[9px] font-bold">
                          مستقر
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div
                      key="sites"
                      style={{
                        backgroundColor: surfaceColor,
                        border: `1px solid ${borderCol}`,
                      }}
                      className="rounded-xl p-2 flex items-center justify-between"
                    >
                      <span className="text-[9.5px] font-bold">حالة المواقع والكاميرا</span>
                      <span style={{ color: textMuted }} className="text-[9px]">
                        3 مواقع نشطة
                      </span>
                    </div>
                  );
                })}

                {activeCustomFeatures.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {activeCustomFeatures.slice(0, 4).map((cf) => (
                      <div
                        key={cf.id}
                        style={{
                          backgroundColor: surfaceColor,
                          border: `1px solid ${borderCol}`,
                        }}
                        className="rounded-xl p-1.5 text-[9px]"
                      >
                        <div className="font-black truncate">{cf.title}</div>
                        {cf.badgeText && (
                          <div style={{ color: draft.accentColor }} className="truncate font-bold">
                            {cf.badgeText}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {!feat.hideFooter && (
                  <div
                    style={{ borderTop: `1px solid ${borderCol}`, color: textMuted }}
                    className="pt-1 text-[8.5px] flex items-center justify-between"
                  >
                    <span>رَصِين · {targetLabel}</span>
                    <span>تزامن {appCfg.sessionSyncIntervalSec}ث</span>
                  </div>
                )}
              </div>
            </div>

            {/* Mobile Bottom Bar Preview */}
            {previewDevice === "mobile" && (
              <div
                style={{
                  backgroundColor: draft.primaryColor,
                  borderTop: `1px solid ${draft.accentColor}40`,
                }}
                className="px-2 py-2 flex items-center justify-around text-white text-[8.5px]"
              >
                {(draft.bottomNavTabs || []).slice(0, 4).map((tId, idx) => {
                  const lbl = safeDraft.tabLabels?.[tId] || VIEW_LABELS[tId] || tId;
                  return (
                    <div
                      key={tId}
                      style={{ color: idx === 0 ? draft.accentColor : "#cbd5e1" }}
                      className="flex flex-col items-center gap-0.5 font-bold truncate max-w-[56px]"
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span className="truncate">{lbl.split(" ")[0]}</span>
                    </div>
                  );
                })}
                <div className="flex flex-col items-center gap-0.5 text-slate-300">
                  <Layers className="w-3.5 h-3.5" />
                  <span>القوائم</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const sharedState: SharedAppSettingsState = store.shared || buildFallbackSharedState();
  const safeDraftNow = ensureDraftExtras(draft, targetApp);
  const currentFeatures = safeDraftNow.features!;
  const currentAppSettings = safeDraftNow.appSettings!;
  const hiddenTabSet = new Set(safeDraftNow.hiddenTabs || []);

  return (
    <div dir="rtl" className="space-y-4">
      {/* Top Hub Selector: 1) Manager App  2) Employee App  3) Shared Settings */}
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-black text-[#0a2540] dark:text-white">
              <Palette className="w-4 h-4 text-[#0891b2]" />
              <span>إدارة التطبيقات المستقلة — (مركز المالك الحصري)</span>
            </div>
            <p className="text-[11.5px] text-slate-600 dark:text-slate-300">
              اختر التطبيق لإدارة تصميمه وأقسامه وخصائصه وإعداداته بشكل مستقل تماماً، أو افتح «الإعدادات المشتركة» لتطبيقها على التطبيقين معاً.
            </p>
          </div>

          {scope !== "shared" && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {historyList.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setRollbackConfirmTarget({
                      label: historyList[0].label,
                    })
                  }
                  className="h-9 px-3 rounded-xl bg-amber-50 dark:bg-amber-950/60 hover:bg-amber-100 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>الرجوع للسابق</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleSaveDraft}
                disabled={savingDraft}
                className="h-9 px-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:bg-cyan-50 dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-[#0a2540] dark:text-white flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5 text-[#0891b2]" />
                <span>{savingDraft ? "جاري الحفظ..." : "حفظ التعديلات"}</span>
              </button>

              <button
                type="button"
                onClick={() => setPublishModalOpen(true)}
                disabled={publishing}
                className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-60 whitespace-nowrap"
              >
                <Rocket className="w-3.5 h-3.5" />
                <span>اعتماد ونشر التحديثات</span>
              </button>
            </div>
          )}
        </div>

        {/* 3 Independent Target Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: "manager" as AppManagementScope,
                title: "١. تطبيق المدير",
                desc: "تصميم، أقسام، واجهات، وخصائص المدير باستقلالية تامة",
                icon: Crown,
                version: `v${store.manager.publishedVersionNumber}`,
                hasDraft: store.manager.hasUnpublishedDraft || (scope === "manager" && isDirtyLocal),
                dotColor: store.manager.published.secondaryColor,
              },
              {
                id: "employee" as AppManagementScope,
                title: "٢. تطبيق الموظفين",
                desc: "تصميم، أقسام، واجهات، وخصائص الموظفين باستقلالية تامة",
                icon: Users,
                version: `v${store.employee.publishedVersionNumber}`,
                hasDraft: store.employee.hasUnpublishedDraft || (scope === "employee" && isDirtyLocal),
                dotColor: store.employee.published.secondaryColor,
              },
              {
                id: "shared" as AppManagementScope,
                title: "٣. الإعدادات المشتركة",
                desc: "الهوية والسياسات الأمنية والنطاق الجغرافي والدعم للتطبيقين معاً",
                icon: Sliders,
                version: `v${sharedState.publishedVersionNumber}`,
                hasDraft: sharedState.hasUnpublishedDraft,
                dotColor: "#0891b2",
              },
            ]
          ).map((card) => {
            const Icon = card.icon;
            const active = scope === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => handleSelectScope(card.id)}
                className={`p-3 rounded-xl border text-right transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  active
                    ? "bg-[#0a2540] text-white border-cyan-400 shadow-sm"
                    : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-800 dark:text-slate-100 border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-black text-xs">
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-white/40 shrink-0"
                      style={{ backgroundColor: card.dotColor }}
                    />
                    <Icon className={`w-4 h-4 ${active ? "text-cyan-300" : "text-[#0891b2]"}`} />
                    <span>{card.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10.5px] font-mono tabular-nums">
                    <span className={active ? "text-cyan-200" : "text-[#0891b2] dark:text-cyan-300"}>
                      {card.version}
                    </span>
                    {card.hasDraft && (
                      <span className={active ? "text-amber-300 font-sans font-bold" : "text-amber-600 dark:text-amber-300 font-sans font-bold"}>
                        · مسودة
                      </span>
                    )}
                  </div>
                </div>
                <p className={`text-[11px] leading-snug ${active ? "text-slate-200" : "text-slate-500 dark:text-slate-400"}`}>
                  {card.desc}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* SCOPE 3: SHARED SETTINGS */}
      {scope === "shared" ? (
        <OwnerSharedSettingsPanel
          sharedState={sharedState}
          onNotify={onNotify}
          onStoreUpdated={(nextStore) => setStore(nextStore)}
          onChanged={onChanged}
        />
      ) : (
        <>
          {/* Curated Quick Presets Bar for Selected App Only */}
          <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#0a2540] dark:text-white">
              <Sparkles className="w-4 h-4 text-[#0891b2]" />
              <span>قوالب تصميم سريعة لـ ({targetLabel} فقط):</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {DESIGN_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => updateDraft(preset.patch)}
                  className="px-2.5 py-1.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] hover:border-[#0891b2] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <span className="flex items-center -space-x-1 space-x-reverse">
                    {preset.swatch.map((col, idx) => (
                      <span
                        key={idx}
                        className="w-3 h-3 rounded-full border border-white dark:border-slate-900"
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </span>
                  <span>{preset.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Main Split Layout: Controls + Live Preview */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl overflow-hidden">
              <div className="p-2 border-b border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] flex items-center gap-1 overflow-x-auto">
                {[
                  { id: "colors_bg" as StudioSectionTab, label: "الألوان والخلفيات", icon: Palette },
                  { id: "logo_icons" as StudioSectionTab, label: "الشعار والأيقونات", icon: ImageIcon },
                  { id: "fonts_buttons" as StudioSectionTab, label: "الخطوط والأزرار", icon: Type },
                  { id: "menus_order" as StudioSectionTab, label: "الأقسام والواجهات", icon: LayoutGrid },
                  { id: "features_settings" as StudioSectionTab, label: "الخصائص والإعدادات", icon: Sliders },
                  { id: "history" as StudioSectionTab, label: `السجل والاستعادة (${historyList.length})`, icon: History },
                ].map((t) => {
                  const Icon = t.icon;
                  const active = activeSection === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveSection(t.id)}
                      className={`h-8 px-3 rounded-xl text-[11.5px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? "bg-[#0a2540] text-white"
                          : "text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-[#081d33]"
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 ${active ? "text-cyan-300" : "text-[#0891b2]"}`} />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="p-4 space-y-4 text-xs">
            {/* SECTION 1: COLORS & BACKGROUNDS */}
            {activeSection === "colors_bg" && (
              <div className="space-y-4">
                <div>
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white mb-2">
                    الألوان الأساسية والهوية البصرية ({targetLabel})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {renderColorInput("اللون الرئيسي (الهيدر)", draft.primaryColor, (v) =>
                      updateDraft({ primaryColor: v })
                    )}
                    {renderColorInput("اللون الثانوي", draft.secondaryColor, (v) =>
                      updateDraft({ secondaryColor: v })
                    )}
                    {renderColorInput("لون التمييز (Accent)", draft.accentColor, (v) =>
                      updateDraft({ accentColor: v })
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white mb-2">
                    ألوان الخلفية والبطاقات والقائمة الجانبية
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {renderColorInput("خلفية التطبيق (النهاري)", draft.canvasBgLight, (v) =>
                      updateDraft({ canvasBgLight: v })
                    )}
                    {renderColorInput("خلفية التطبيق (الليلي)", draft.canvasBgDark, (v) =>
                      updateDraft({ canvasBgDark: v })
                    )}
                    {renderColorInput("لون البطاقات (النهاري)", draft.surfaceBgLight, (v) =>
                      updateDraft({ surfaceBgLight: v })
                    )}
                    {renderColorInput("لون البطاقات (الليلي)", draft.surfaceBgDark, (v) =>
                      updateDraft({ surfaceBgDark: v })
                    )}
                    {renderColorInput("خلفية القائمة (النهاري)", draft.sidebarBgLight, (v) =>
                      updateDraft({ sidebarBgLight: v })
                    )}
                    {renderColorInput("خلفية القائمة (الليلي)", draft.sidebarBgDark, (v) =>
                      updateDraft({ sidebarBgDark: v })
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      نمط خلفية التطبيق
                    </label>
                    <select
                      value={draft.backgroundStyle}
                      onChange={(e) =>
                        updateDraft({
                          backgroundStyle: e.target.value as AppDesignBackgroundStyle,
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="solid">لون ثابت موحد</option>
                      <option value="soft_gradient">تدرج لوني ناعم</option>
                      <option value="mesh">خلفية ضوئية متداخلة (Mesh)</option>
                      <option value="minimal">نمط مبسط نظيف</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      الوضع الافتراضي للثيم
                    </label>
                    <select
                      value={draft.defaultThemeMode}
                      onChange={(e) =>
                        updateDraft({
                          defaultThemeMode: e.target.value as "inherit" | "light" | "dark",
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="inherit">حسب اختيار المستخدم</option>
                      <option value="light">فرض الوضع النهاري (فاتح)</option>
                      <option value="dark">فرض الوضع الليلي (داكن)</option>
                    </select>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-800 dark:text-white">
                      صورة خلفية مخصصة (اختياري)
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      يتم ضغطها تلقائياً لتطبيق {targetLabel} فقط
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {draft.backgroundImageUrl && (
                      <button
                        type="button"
                        onClick={() => updateDraft({ backgroundImageUrl: null })}
                        className="h-8 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>إزالة</span>
                      </button>
                    )}
                    <label className="h-8 px-3 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>رفع خلفية</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleBackgroundFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Built-in Sections Visibility & Custom Renaming for Target App Only */}
                <div className="space-y-2 pt-3 border-t border-[#cadce9] dark:border-[#184468]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                        التحكم في إظهار وإخفاء وتسمية الواجهات الأساسية ({targetLabel})
                      </h3>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        إخفاء واجهة أو تغيير اسمها هنا ينعكس على {targetLabel} فقط ولا يمس {otherTargetLabel}.
                      </p>
                    </div>
                    <input
                      type="text"
                      value={sectionSearch}
                      onChange={(e) => setSectionSearch(e.target.value)}
                      placeholder="بحث في الواجهات..."
                      className="h-8 w-44 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pl-1">
                    {Object.entries(VIEW_LABELS)
                      .filter(
                        ([vId, lbl]) =>
                          !sectionSearch.trim() ||
                          lbl.includes(sectionSearch.trim()) ||
                          vId.includes(sectionSearch.trim())
                      )
                      .map(([viewId, defaultLabel]) => {
                        const isProtected = viewId === "owner_center" || viewId === "support";
                        const isHidden = !isProtected && hiddenTabSet.has(viewId);
                        const customLabel = safeDraftNow.tabLabels?.[viewId] || "";
                        return (
                          <div
                            key={viewId}
                            className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <button
                                type="button"
                                disabled={isProtected}
                                onClick={() => {
                                  const nextHidden = isHidden
                                    ? (safeDraftNow.hiddenTabs || []).filter((x) => x !== viewId)
                                    : [...(safeDraftNow.hiddenTabs || []), viewId];
                                  updateDraft({ hiddenTabs: nextHidden });
                                }}
                                title={
                                  isProtected
                                    ? "واجهة نظام محمية"
                                    : isHidden
                                    ? "إظهار الواجهة في هذا التطبيق"
                                    : "إخفاء الواجهة من هذا التطبيق"
                                }
                                className={`h-7 px-2 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                  isProtected
                                    ? "bg-slate-200/70 dark:bg-[#081d33] text-slate-400 cursor-not-allowed"
                                    : isHidden
                                    ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 cursor-pointer"
                                    : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 cursor-pointer"
                                }`}
                              >
                                {isHidden ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>مخفية</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>ظاهرة</span>
                                  </>
                                )}
                              </button>
                              <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                                {defaultLabel}
                              </span>
                            </div>

                            <input
                              type="text"
                              value={customLabel}
                              onChange={(e) => {
                                const nextLabels = { ...(safeDraftNow.tabLabels || {}) };
                                if (e.target.value) {
                                  nextLabels[viewId] = e.target.value;
                                } else {
                                  delete nextLabels[viewId];
                                }
                                updateDraft({ tabLabels: nextLabels });
                              }}
                              placeholder={`تسمية مخصصة (${defaultLabel})`}
                              className="h-7 sm:w-48 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                            />
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* App-Scoped Dynamic Sections Manager */}
                <div className="space-y-2.5 pt-3 border-t border-[#cadce9] dark:border-[#184468]">
                  <div>
                    <h3 className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#0891b2]" />
                      <span>الأقسام المخصصة المرتبطة بـ ({targetLabel})</span>
                    </h3>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      فعّل أو أضف أقساماً خاصة بـ {targetLabel} فقط مع ربطها مباشرة بقاعدة البيانات دون المساس بـ {otherTargetLabel}.
                    </p>
                  </div>

                  {dynamicModules.length > 0 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pl-1">
                      {dynamicModules.map((mod) => {
                        const isVisibleInThisApp = (mod.permissions?.visibleToRoles || []).includes(
                          targetApp
                        );
                        const otherAppKey: DesignTargetApp =
                          targetApp === "manager" ? "employee" : "manager";
                        const isVisibleInOther = (mod.permissions?.visibleToRoles || []).includes(
                          otherAppKey
                        );
                        return (
                          <div
                            key={mod.id}
                            className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {mod.title}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                                <span>{isVisibleInThisApp ? `ظاهر في ${targetLabel}` : `غير ظاهر في ${targetLabel}`}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {isVisibleInOther
                                    ? `نشط أيضاً في ${otherTargetLabel}`
                                    : `غير ظاهر في ${otherTargetLabel}`}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={togglingModuleId === mod.id}
                              onClick={() => void handleToggleDynamicModuleForApp(mod)}
                              className={`h-8 px-3 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60 ${
                                isVisibleInThisApp
                                  ? "bg-[#0a2540] text-white"
                                  : "bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 hover:border-[#0891b2]"
                              }`}
                            >
                              {togglingModuleId === mod.id
                                ? "جاري التحديث..."
                                : isVisibleInThisApp
                                ? "إخفاء من التطبيق"
                                : "إظهار في التطبيق"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Create Scoped Dynamic Module */}
                  <form
                    onSubmit={handleCreateScopedDynamicModule}
                    className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-dashed border-[#0891b2]/50 space-y-2.5"
                  >
                    <div className="font-black text-[11.5px] text-[#0a2540] dark:text-white flex items-center gap-1.5">
                      <FolderPlus className="w-4 h-4 text-[#0891b2]" />
                      <span>إضافة قسم / واجهة جديدة لـ {targetLabel} فقط</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newSectionTitle}
                        onChange={(e) => setNewSectionTitle(e.target.value)}
                        placeholder={`اسم القسم الجديد في ${targetLabel}...`}
                        className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                      />
                      <select
                        value={newSectionPlacement}
                        onChange={(e) =>
                          setNewSectionPlacement(e.target.value as DynamicSidebarPlacement)
                        }
                        className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="custom">ضمن مجموعة أقسام النظام المخصصة</option>
                        <option value="operations">ضمن التشغيل والحضور</option>
                        <option value="safety">ضمن الأمن والسلامة</option>
                        <option value="leadership">ضمن القيادة والإدارة</option>
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newSectionDesc}
                        onChange={(e) => setNewSectionDesc(e.target.value)}
                        placeholder="وصف مختصر لوظيفة القسم (اختياري)..."
                        className="flex-1 h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={savingScopedModule}
                        className="h-9 px-3.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {savingScopedModule ? "جاري الإضافة..." : `إضافة لـ ${targetLabel}`}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* SECTION 5: INDEPENDENT FEATURES & APP SETTINGS */}
            {activeSection === "features_settings" && (
              <div className="space-y-4">
                {/* Per-App Features Toggles */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    الخصائص والمزايا المستقلة لـ ({targetLabel}) فقط
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { key: "enableQuickActionsBar", label: "شريط الاختصارات السريعة بالرئيسية" },
                        { key: "enableThemeSwitcher", label: "زر التبديل بين النهاري والليلي" },
                        { key: "enableMobilePreviewToggle", label: "أداة معاينة الجوال بالشريط العلوي" },
                        { key: "enableNotificationsBell", label: "أيقونة جرس الإشعارات الفورية" },
                        { key: "enableAiAssistant", label: "أقسام ومساعد الذكاء الاصطناعي" },
                        { key: "enableBiometricLogin", label: "تفعيل الدخول بالبصمة والوجه للتطبيق" },
                        { key: "compactCardsMode", label: "الوضع المدمج للبطاقات والمسافات" },
                        { key: "hideFooter", label: "إخفاء التذييل السفلي (Footer)" },
                      ] as { key: keyof AppSpecificFeaturesConfig; label: string }[]
                    ).map((item) => (
                      <label
                        key={item.key}
                        className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-bold text-[11.5px] text-slate-800 dark:text-slate-100">
                          {item.label}
                        </span>
                        <input
                          type="checkbox"
                          checked={Boolean(currentFeatures[item.key])}
                          onChange={(e) => updateFeatures({ [item.key]: e.target.checked })}
                          className="w-4 h-4 accent-[#0891b2] shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Per-App Announcement Banner */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-black text-xs text-[#0a2540] dark:text-white">
                      <Megaphone className="w-4 h-4 text-[#0891b2]" />
                      <span>شريط إعلان / تنبيه أعلى واجهة ({targetLabel})</span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={currentFeatures.appNoticeBannerEnabled}
                        onChange={(e) =>
                          updateFeatures({ appNoticeBannerEnabled: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#0891b2]"
                      />
                      <span>تفعيل</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={currentFeatures.appNoticeBannerTitle}
                      onChange={(e) => updateFeatures({ appNoticeBannerTitle: e.target.value })}
                      placeholder="عنوان التنبيه..."
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <select
                      value={currentFeatures.appNoticeBannerTone}
                      onChange={(e) =>
                        updateFeatures({
                          appNoticeBannerTone: e.target.value as "info" | "warning" | "emerald",
                        })
                      }
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="info">معلوماتي (سماوي)</option>
                      <option value="warning">تنبيه (كهرماني)</option>
                      <option value="emerald">اعتماد / نجاح (أخضر)</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={currentFeatures.appNoticeBannerMessage}
                    onChange={(e) => updateFeatures({ appNoticeBannerMessage: e.target.value })}
                    placeholder={`نص الرسالة الموجهة لمستخدمي ${targetLabel} فقط...`}
                    className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>

                {/* Custom Properties / Interactive Dashboard Cards */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="font-black text-xs text-[#0a2540] dark:text-white">
                    إضافة خصائص وبطاقات إجراءات مخصصة لـ ({targetLabel})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newFeatureTitle}
                      onChange={(e) => setNewFeatureTitle(e.target.value)}
                      placeholder="عنوان الخاصية أو الاختصار..."
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={newFeatureBadge}
                      onChange={(e) => setNewFeatureBadge(e.target.value)}
                      placeholder="وسم قصير (مثال: أولوية / جديد)"
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newFeatureDesc}
                      onChange={(e) => setNewFeatureDesc(e.target.value)}
                      placeholder="وصف مختصر..."
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <select
                      value={newFeatureTargetTab}
                      onChange={(e) => setNewFeatureTargetTab(e.target.value)}
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="">بدون ربط بصفحة</option>
                      {Object.entries(VIEW_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          انتقال إلى: {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddCustomFeature}
                      className="h-8 px-3 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة الخاصية للقائمة</span>
                    </button>
                  </div>

                  {currentFeatures.customFeatures.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#143554]">
                      {currentFeatures.customFeatures.map((cf) => (
                        <div
                          key={cf.id}
                          className="p-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {cf.title}
                              {cf.badgeText ? ` · ${cf.badgeText}` : ""}
                            </div>
                            {cf.description && (
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                                {cf.description}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cf.enabled}
                                onChange={(e) => {
                                  const next = currentFeatures.customFeatures.map((x) =>
                                    x.id === cf.id ? { ...x, enabled: e.target.checked } : x
                                  );
                                  updateFeatures({ customFeatures: next });
                                }}
                                className="accent-[#0891b2]"
                              />
                              <span>مفعّلة</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const next = currentFeatures.customFeatures.filter(
                                  (x) => x.id !== cf.id
                                );
                                updateFeatures({ customFeatures: next });
                              }}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              title="حذف الخاصية"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Operational & Sync Settings Independent to Selected App */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="flex items-center gap-1.5 font-black text-xs text-[#0a2540] dark:text-white">
                    <FileText className="w-4 h-4 text-[#0891b2]" />
                    <span>الإعدادات التشغيلية المستقلة لـ ({targetLabel})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        فترة التحديث والمزامنة (بالثانية)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={currentAppSettings.sessionSyncIntervalSec}
                        onChange={(e) =>
                          updateAppSettings({
                            sessionSyncIntervalSec: Math.min(
                              300,
                              Math.max(10, Number(e.target.value) || 15)
                            ),
                          })
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer">
                        <span className="font-bold">إظهار التوجيه التشغيلي بالرئيسية</span>
                        <input
                          type="checkbox"
                          checked={currentAppSettings.showDirectiveOnDashboard}
                          onChange={(e) =>
                            updateAppSettings({ showDirectiveOnDashboard: e.target.checked })
                          }
                          className="w-4 h-4 accent-[#0891b2]"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      عنوان التوجيه التشغيلي
                    </label>
                    <input
                      type="text"
                      value={currentAppSettings.operationalDirectiveTitle}
                      onChange={(e) =>
                        updateAppSettings({ operationalDirectiveTitle: e.target.value })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      نص التوجيه المعتمد لمستخدمي ({targetLabel}) فقط
                    </label>
                    <textarea
                      rows={2}
                      value={currentAppSettings.operationalDirectiveBody}
                      onChange={(e) =>
                        updateAppSettings({ operationalDirectiveBody: e.target.value })
                      }
                      placeholder={`اكتب التعليمات التشغيلية الخاصة بـ ${targetLabel}...`}
                      className="w-full p-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Built-in Sections Visibility & Custom Renaming for Target App Only */}
                <div className="space-y-2 pt-3 border-t border-[#cadce9] dark:border-[#184468]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                        التحكم في إظهار وإخفاء وتسمية الواجهات الأساسية ({targetLabel})
                      </h3>
                      <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                        إخفاء واجهة أو تغيير اسمها هنا ينعكس على {targetLabel} فقط ولا يمس {otherTargetLabel}.
                      </p>
                    </div>
                    <input
                      type="text"
                      value={sectionSearch}
                      onChange={(e) => setSectionSearch(e.target.value)}
                      placeholder="بحث في الواجهات..."
                      className="h-8 w-44 px-2.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-1.5 pl-1">
                    {Object.entries(VIEW_LABELS)
                      .filter(
                        ([vId, lbl]) =>
                          !sectionSearch.trim() ||
                          lbl.includes(sectionSearch.trim()) ||
                          vId.includes(sectionSearch.trim())
                      )
                      .map(([viewId, defaultLabel]) => {
                        const isProtected = viewId === "owner_center" || viewId === "support";
                        const isHidden = !isProtected && hiddenTabSet.has(viewId);
                        const customLabel = safeDraftNow.tabLabels?.[viewId] || "";
                        return (
                          <div
                            key={viewId}
                            className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <button
                                type="button"
                                disabled={isProtected}
                                onClick={() => {
                                  const nextHidden = isHidden
                                    ? (safeDraftNow.hiddenTabs || []).filter((x) => x !== viewId)
                                    : [...(safeDraftNow.hiddenTabs || []), viewId];
                                  updateDraft({ hiddenTabs: nextHidden });
                                }}
                                title={
                                  isProtected
                                    ? "واجهة نظام محمية"
                                    : isHidden
                                    ? "إظهار الواجهة في هذا التطبيق"
                                    : "إخفاء الواجهة من هذا التطبيق"
                                }
                                className={`h-7 px-2 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 ${
                                  isProtected
                                    ? "bg-slate-200/70 dark:bg-[#081d33] text-slate-400 cursor-not-allowed"
                                    : isHidden
                                    ? "bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 cursor-pointer"
                                    : "bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30 cursor-pointer"
                                }`}
                              >
                                {isHidden ? (
                                  <>
                                    <EyeOff className="w-3 h-3" />
                                    <span>مخفية</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3 h-3" />
                                    <span>ظاهرة</span>
                                  </>
                                )}
                              </button>
                              <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                                {defaultLabel}
                              </span>
                            </div>

                            <input
                              type="text"
                              value={customLabel}
                              onChange={(e) => {
                                const nextLabels = { ...(safeDraftNow.tabLabels || {}) };
                                if (e.target.value) {
                                  nextLabels[viewId] = e.target.value;
                                } else {
                                  delete nextLabels[viewId];
                                }
                                updateDraft({ tabLabels: nextLabels });
                              }}
                              placeholder={`تسمية مخصصة (${defaultLabel})`}
                              className="h-7 sm:w-48 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] text-slate-900 dark:text-white"
                            />
                          </div>
                        );
                      })}
                  </div>
                </div>

                {/* App-Scoped Dynamic Sections Manager */}
                <div className="space-y-2.5 pt-3 border-t border-[#cadce9] dark:border-[#184468]">
                  <div>
                    <h3 className="text-xs font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#0891b2]" />
                      <span>الأقسام المخصصة المرتبطة بـ ({targetLabel})</span>
                    </h3>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      فعّل أو أضف أقساماً خاصة بـ {targetLabel} فقط مع ربطها مباشرة بقاعدة البيانات دون المساس بـ {otherTargetLabel}.
                    </p>
                  </div>

                  {dynamicModules.length > 0 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pl-1">
                      {dynamicModules.map((mod) => {
                        const isVisibleInThisApp = (mod.permissions?.visibleToRoles || []).includes(
                          targetApp
                        );
                        const otherAppKey: DesignTargetApp =
                          targetApp === "manager" ? "employee" : "manager";
                        const isVisibleInOther = (mod.permissions?.visibleToRoles || []).includes(
                          otherAppKey
                        );
                        return (
                          <div
                            key={mod.id}
                            className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">
                                {mod.title}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                                <span>{isVisibleInThisApp ? `ظاهر في ${targetLabel}` : `غير ظاهر في ${targetLabel}`}</span>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {isVisibleInOther
                                    ? `نشط أيضاً في ${otherTargetLabel}`
                                    : `غير ظاهر في ${otherTargetLabel}`}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={togglingModuleId === mod.id}
                              onClick={() => void handleToggleDynamicModuleForApp(mod)}
                              className={`h-8 px-3 rounded-lg text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-60 ${
                                isVisibleInThisApp
                                  ? "bg-[#0a2540] text-white"
                                  : "bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200 hover:border-[#0891b2]"
                              }`}
                            >
                              {togglingModuleId === mod.id
                                ? "جاري التحديث..."
                                : isVisibleInThisApp
                                ? "إخفاء من التطبيق"
                                : "إظهار في التطبيق"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Quick Create Scoped Dynamic Module */}
                  <form
                    onSubmit={handleCreateScopedDynamicModule}
                    className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-dashed border-[#0891b2]/50 space-y-2.5"
                  >
                    <div className="font-black text-[11.5px] text-[#0a2540] dark:text-white flex items-center gap-1.5">
                      <FolderPlus className="w-4 h-4 text-[#0891b2]" />
                      <span>إضافة قسم / واجهة جديدة لـ {targetLabel} فقط</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newSectionTitle}
                        onChange={(e) => setNewSectionTitle(e.target.value)}
                        placeholder={`اسم القسم الجديد في ${targetLabel}...`}
                        className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                      />
                      <select
                        value={newSectionPlacement}
                        onChange={(e) =>
                          setNewSectionPlacement(e.target.value as DynamicSidebarPlacement)
                        }
                        className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                      >
                        <option value="custom">ضمن مجموعة أقسام النظام المخصصة</option>
                        <option value="operations">ضمن التشغيل والحضور</option>
                        <option value="safety">ضمن الأمن والسلامة</option>
                        <option value="leadership">ضمن القيادة والإدارة</option>
                      </select>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newSectionDesc}
                        onChange={(e) => setNewSectionDesc(e.target.value)}
                        placeholder="وصف مختصر لوظيفة القسم (اختياري)..."
                        className="flex-1 h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="submit"
                        disabled={savingScopedModule}
                        className="h-9 px-3.5 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {savingScopedModule ? "جاري الإضافة..." : `إضافة لـ ${targetLabel}`}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {/* SECTION 5: INDEPENDENT FEATURES & APP SETTINGS */}
            {activeSection === "features_settings" && (
              <div className="space-y-4">
                {/* Per-App Features Toggles */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    الخصائص والمزايا المستقلة لـ ({targetLabel}) فقط
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { key: "enableQuickActionsBar", label: "شريط الاختصارات السريعة بالرئيسية" },
                        { key: "enableThemeSwitcher", label: "زر التبديل بين النهاري والليلي" },
                        { key: "enableMobilePreviewToggle", label: "أداة معاينة الجوال بالشريط العلوي" },
                        { key: "enableNotificationsBell", label: "أيقونة جرس الإشعارات الفورية" },
                        { key: "enableAiAssistant", label: "أقسام ومساعد الذكاء الاصطناعي" },
                        { key: "enableBiometricLogin", label: "تفعيل الدخول بالبصمة والوجه للتطبيق" },
                        { key: "compactCardsMode", label: "الوضع المدمج للبطاقات والمسافات" },
                        { key: "hideFooter", label: "إخفاء التذييل السفلي (Footer)" },
                      ] as { key: keyof AppSpecificFeaturesConfig; label: string }[]
                    ).map((item) => (
                      <label
                        key={item.key}
                        className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="font-bold text-[11.5px] text-slate-800 dark:text-slate-100">
                          {item.label}
                        </span>
                        <input
                          type="checkbox"
                          checked={Boolean(currentFeatures[item.key])}
                          onChange={(e) => updateFeatures({ [item.key]: e.target.checked })}
                          className="w-4 h-4 accent-[#0891b2] shrink-0"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                {/* Per-App Announcement Banner */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-black text-xs text-[#0a2540] dark:text-white">
                      <Megaphone className="w-4 h-4 text-[#0891b2]" />
                      <span>شريط إعلان / تنبيه أعلى واجهة ({targetLabel})</span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-bold">
                      <input
                        type="checkbox"
                        checked={currentFeatures.appNoticeBannerEnabled}
                        onChange={(e) =>
                          updateFeatures({ appNoticeBannerEnabled: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#0891b2]"
                      />
                      <span>تفعيل</span>
                    </label>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={currentFeatures.appNoticeBannerTitle}
                      onChange={(e) => updateFeatures({ appNoticeBannerTitle: e.target.value })}
                      placeholder="عنوان التنبيه..."
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <select
                      value={currentFeatures.appNoticeBannerTone}
                      onChange={(e) =>
                        updateFeatures({
                          appNoticeBannerTone: e.target.value as "info" | "warning" | "emerald",
                        })
                      }
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="info">معلوماتي (سماوي)</option>
                      <option value="warning">تنبيه (كهرماني)</option>
                      <option value="emerald">اعتماد / نجاح (أخضر)</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={currentFeatures.appNoticeBannerMessage}
                    onChange={(e) => updateFeatures({ appNoticeBannerMessage: e.target.value })}
                    placeholder={`نص الرسالة الموجهة لمستخدمي ${targetLabel} فقط...`}
                    className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>

                {/* Custom Properties / Interactive Dashboard Cards */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="font-black text-xs text-[#0a2540] dark:text-white">
                    إضافة خصائص وبطاقات إجراءات مخصصة لـ ({targetLabel})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newFeatureTitle}
                      onChange={(e) => setNewFeatureTitle(e.target.value)}
                      placeholder="عنوان الخاصية أو الاختصار..."
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      value={newFeatureBadge}
                      onChange={(e) => setNewFeatureBadge(e.target.value)}
                      placeholder="وسم قصير (مثال: أولوية / جديد)"
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newFeatureDesc}
                      onChange={(e) => setNewFeatureDesc(e.target.value)}
                      placeholder="وصف مختصر..."
                      className="sm:col-span-2 h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                    <select
                      value={newFeatureTargetTab}
                      onChange={(e) => setNewFeatureTargetTab(e.target.value)}
                      className="h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="">بدون ربط بصفحة</option>
                      {Object.entries(VIEW_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          انتقال إلى: {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleAddCustomFeature}
                      className="h-8 px-3 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إضافة الخاصية للقائمة</span>
                    </button>
                  </div>

                  {currentFeatures.customFeatures.length > 0 && (
                    <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-[#143554]">
                      {currentFeatures.customFeatures.map((cf) => (
                        <div
                          key={cf.id}
                          className="p-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-slate-900 dark:text-white truncate">
                              {cf.title}
                              {cf.badgeText ? ` · ${cf.badgeText}` : ""}
                            </div>
                            {cf.description && (
                              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                                {cf.description}
                              </div>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={cf.enabled}
                                onChange={(e) => {
                                  const next = currentFeatures.customFeatures.map((x) =>
                                    x.id === cf.id ? { ...x, enabled: e.target.checked } : x
                                  );
                                  updateFeatures({ customFeatures: next });
                                }}
                                className="accent-[#0891b2]"
                              />
                              <span>مفعّلة</span>
                            </label>
                            <button
                              type="button"
                              onClick={() => {
                                const next = currentFeatures.customFeatures.filter(
                                  (x) => x.id !== cf.id
                                );
                                updateFeatures({ customFeatures: next });
                              }}
                              className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                              title="حذف الخاصية"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Operational & Sync Settings Independent to Selected App */}
                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2.5">
                  <div className="flex items-center gap-1.5 font-black text-xs text-[#0a2540] dark:text-white">
                    <FileText className="w-4 h-4 text-[#0891b2]" />
                    <span>الإعدادات التشغيلية المستقلة لـ ({targetLabel})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                        فترة التحديث والمزامنة (بالثانية)
                      </label>
                      <input
                        type="number"
                        min={10}
                        max={300}
                        value={currentAppSettings.sessionSyncIntervalSec}
                        onChange={(e) =>
                          updateAppSettings({
                            sessionSyncIntervalSec: Math.min(
                              300,
                              Math.max(10, Number(e.target.value) || 15)
                            ),
                          })
                        }
                        className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="flex items-end">
                      <label className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between cursor-pointer">
                        <span className="font-bold">إظهار التوجيه التشغيلي بالرئيسية</span>
                        <input
                          type="checkbox"
                          checked={currentAppSettings.showDirectiveOnDashboard}
                          onChange={(e) =>
                            updateAppSettings({ showDirectiveOnDashboard: e.target.checked })
                          }
                          className="w-4 h-4 accent-[#0891b2]"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      عنوان التوجيه التشغيلي
                    </label>
                    <input
                      type="text"
                      value={currentAppSettings.operationalDirectiveTitle}
                      onChange={(e) =>
                        updateAppSettings({ operationalDirectiveTitle: e.target.value })
                      }
                      className="w-full h-9 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      نص التوجيه المعتمد لمستخدمي ({targetLabel}) فقط
                    </label>
                    <textarea
                      rows={2}
                      value={currentAppSettings.operationalDirectiveBody}
                      onChange={(e) =>
                        updateAppSettings({ operationalDirectiveBody: e.target.value })
                      }
                      placeholder={`اكتب التعليمات التشغيلية الخاصة بـ ${targetLabel}...`}
                      className="w-full p-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 2: LOGO, IDENTITY & ICONS */}
            {activeSection === "logo_icons" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      اسم التطبيق في الهيدر
                    </label>
                    <input
                      type="text"
                      value={draft.appName}
                      onChange={(e) => updateDraft({ appName: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      العنوان الفرعي للتطبيق
                    </label>
                    <input
                      type="text"
                      value={draft.appSubtitle}
                      onChange={(e) => updateDraft({ appSubtitle: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    الشعار النصي / العبارة الترحيبية
                  </label>
                  <input
                    type="text"
                    value={draft.appSlogan}
                    onChange={(e) => updateDraft({ appSlogan: e.target.value })}
                    className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-2">
                    اختيار أيقونة الشعار أو رفع شعار مخصص
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {(
                      [
                        { id: "shield", label: "درع رَصِين", icon: Shield },
                        { id: "crown", label: "التاج القيادي", icon: Crown },
                        { id: "compass", label: "البوصلة", icon: Compass },
                        { id: "radar", label: "الرادار", icon: Radar },
                        { id: "custom_image", label: "صورة مخصصة", icon: ImageIcon },
                      ] as { id: AppDesignLogoPreset; label: string; icon: React.ElementType }[]
                    ).map((opt) => {
                      const Icon = opt.icon;
                      const active = draft.logoPreset === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => updateDraft({ logoPreset: opt.id })}
                          className={`p-2.5 rounded-xl border text-center flex flex-col items-center gap-1.5 cursor-pointer transition-all ${
                            active
                              ? "bg-[#0a2540] text-white border-cyan-400"
                              : "bg-[#f7fbfe] dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          <Icon className={`w-5 h-5 ${active ? "text-cyan-300" : "text-[#0891b2]"}`} />
                          <span className="text-[11px] font-bold">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {draft.logoDataUrl ? (
                      <img
                        src={draft.logoDataUrl}
                        alt="شعار مخصص"
                        className="w-10 h-10 rounded-xl object-contain bg-white p-1 border border-[#cadce9]"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-center text-[#0891b2]">
                        <ImageIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-slate-800 dark:text-white">
                        رفع شعار خاص بـ ({targetLabel})
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        PNG / JPG بخلفية شفافة أو مربعة
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {draft.logoDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateDraft({ logoDataUrl: null, logoPreset: "shield" })}
                        className="h-8 px-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 font-bold cursor-pointer"
                      >
                        حذف الشعار
                      </button>
                    )}
                    <label className="h-8 px-3 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>رفع شعار</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      نمط الأيقونات في القوائم
                    </label>
                    <select
                      value={draft.iconStyle}
                      onChange={(e) =>
                        updateDraft({ iconStyle: e.target.value as AppDesignIconStyle })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="duotone">قياسي واضح (Duotone)</option>
                      <option value="outlined">محدد رفيع (Outlined)</option>
                      <option value="badge_rounded">داخل مربع ناعم (Rounded Badge)</option>
                      <option value="badge_circle">داخل دائرة (Circle Badge)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      لون الأيقونات
                    </label>
                    {renderColorInput("لون الأيقونة", draft.iconColor, (v) =>
                      updateDraft({ iconColor: v })
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 3: FONTS & BUTTONS */}
            {activeSection === "fonts_buttons" && (
              <div className="space-y-4">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-2">
                    نوع الخط العربي ({targetLabel})
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {FONT_OPTIONS.map((font) => {
                      const active = draft.fontFamily === font.value;
                      return (
                        <button
                          key={font.value}
                          type="button"
                          onClick={() => updateDraft({ fontFamily: font.value })}
                          style={{ fontFamily: `'${font.value}', 'Tajawal', sans-serif` }}
                          className={`p-3 rounded-xl border text-right transition-all cursor-pointer ${
                            active
                              ? "bg-[#0a2540] text-white border-cyan-400"
                              : "bg-[#f7fbfe] dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468] text-slate-800 dark:text-slate-100 hover:border-[#0891b2]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-xs">{font.label}</span>
                            {active && <Check className="w-4 h-4 text-cyan-300 shrink-0" />}
                          </div>
                          <div
                            className={`text-sm font-bold mt-1 ${
                              active ? "text-cyan-200" : "text-slate-600 dark:text-slate-300"
                            }`}
                          >
                            {font.sample}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      مقياس حجم الخط
                    </label>
                    <select
                      value={draft.fontScale}
                      onChange={(e) =>
                        updateDraft({ fontScale: e.target.value as "compact" | "normal" | "large" })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="compact">مضغوط (Compact)</option>
                      <option value="normal">قياسي متوازن (Normal)</option>
                      <option value="large">مكبر للوضوح (Large)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      سماكة العناوين
                    </label>
                    <select
                      value={draft.headingWeight}
                      onChange={(e) =>
                        updateDraft({
                          headingWeight: e.target.value as "bold" | "extrabold" | "black",
                        })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="bold">عريض (Bold)</option>
                      <option value="extrabold">عريض جداً (Extra Bold)</option>
                      <option value="black">ثقيل بارز (Black)</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 border-t border-[#cadce9] dark:border-[#184468] space-y-3">
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    تخصيص الأزرار والأشرطة التفاعلية
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {renderColorInput("لون خلفية الأزرار", draft.buttonBgColor, (v) =>
                      updateDraft({ buttonBgColor: v })
                    )}
                    {renderColorInput("لون نص الأزرار", draft.buttonTextColor, (v) =>
                      updateDraft({ buttonTextColor: v })
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        استدارة الحواف (Radius)
                      </label>
                      <select
                        value={draft.buttonRadius}
                        onChange={(e) =>
                          updateDraft({ buttonRadius: e.target.value as AppDesignButtonRadius })
                        }
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="sm">حواف حادة خفيفة (SM)</option>
                        <option value="md">متوسطة (MD)</option>
                        <option value="lg">دائرية ناعمة (LG)</option>
                        <option value="full">دائرية كاملة (Full)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                        نمط الأزرار
                      </label>
                      <select
                        value={draft.buttonStyle}
                        onChange={(e) =>
                          updateDraft({ buttonStyle: e.target.value as AppDesignButtonStyle })
                        }
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="solid">لون صلب قياسي (Solid)</option>
                        <option value="gradient">تدرج تنفيذي (Gradient)</option>
                        <option value="soft">شفاف ناعم بإطار (Soft)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 4: MENUS & VIEW ORDERING */}
            {activeSection === "menus_order" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      نمط القائمة الجانبية
                    </label>
                    <select
                      value={draft.sidebarStyle}
                      onChange={(e) =>
                        updateDraft({ sidebarStyle: e.target.value as AppDesignSidebarStyle })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="grouped">بطاقات مجموعات مؤطرة (Grouped)</option>
                      <option value="open_clean">قائمة مفتوحة نظيفة (Open Clean)</option>
                      <option value="compact_cards">بطاقات مدمجة مضغوطة (Compact)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1.5">
                      الواجهة الافتراضية عند الدخول
                    </label>
                    <select
                      value={draft.defaultLandingTab || "dashboard"}
                      onChange={(e) => updateDraft({ defaultLandingTab: e.target.value })}
                      className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      {Object.entries(VIEW_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Group Ordering & Custom Renaming */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    ترتيب وتسمية مجموعات القائمة الجانبية
                  </h3>
                  <div className="space-y-1.5">
                    {draft.groupOrder.map((gId, idx) => (
                      <div
                        key={gId}
                        className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center gap-2"
                      >
                        <span className="w-6 h-6 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-mono text-[10.5px] font-bold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <input
                          type="text"
                          value={draft.groupTitles[gId] || GROUP_LABELS[gId] || gId}
                          onChange={(e) =>
                            updateDraft({
                              groupTitles: { ...draft.groupTitles, [gId]: e.target.value },
                            })
                          }
                          className="flex-1 h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-xs font-bold text-slate-800 dark:text-white"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              updateDraft({ groupOrder: moveArrayItem(draft.groupOrder, idx, -1) })
                            }
                            className="p-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] disabled:opacity-40 cursor-pointer"
                            title="أعلى"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.groupOrder.length - 1}
                            onClick={() =>
                              updateDraft({ groupOrder: moveArrayItem(draft.groupOrder, idx, 1) })
                            }
                            className="p-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] disabled:opacity-40 cursor-pointer"
                            title="أسفل"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Dashboard Home Section Ordering */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    ترتيب أقسام الشاشة الرئيسية
                  </h3>
                  <div className="space-y-1.5">
                    {draft.dashboardSectionOrder.map((secKey, idx) => {
                      const info = DASHBOARD_SECTION_LABELS[secKey] || {
                        title: secKey,
                        hint: "",
                      };
                      return (
                        <div
                          key={secKey}
                          className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-6 h-6 rounded-lg bg-[#0891b2]/15 text-[#0891b2] dark:text-cyan-300 font-mono text-[11px] font-bold flex items-center justify-center shrink-0">
                              {idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {info.title}
                              </div>
                              {info.hint && (
                                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">
                                  {info.hint}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() =>
                                updateDraft({
                                  dashboardSectionOrder: moveArrayItem(
                                    draft.dashboardSectionOrder,
                                    idx,
                                    -1
                                  ),
                                })
                              }
                              className="p-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === draft.dashboardSectionOrder.length - 1}
                              onClick={() =>
                                updateDraft({
                                  dashboardSectionOrder: moveArrayItem(
                                    draft.dashboardSectionOrder,
                                    idx,
                                    1
                                  ),
                                })
                              }
                              className="p-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] disabled:opacity-40 cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Mobile Bottom Bar 4 Tabs */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                      أزرار الشريط السفلي للجوال (اختر حتى 4 اختصارات)
                    </h3>
                    <span className="text-[11px] font-mono font-bold text-[#0891b2]">
                      {draft.bottomNavTabs.length} / 4
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BOTTOM_NAV_CANDIDATES.map((tabId) => {
                      const active = draft.bottomNavTabs.includes(tabId);
                      return (
                        <button
                          key={tabId}
                          type="button"
                          onClick={() => handleToggleBottomTab(tabId)}
                          className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                            active
                              ? "bg-[#0891b2] text-white border-[#0891b2]"
                              : "bg-[#f7fbfe] dark:bg-[#06182c] border-[#cadce9] dark:border-[#184468] text-slate-700 dark:text-slate-200"
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                          <span>{VIEW_LABELS[tabId] || tabId}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* View Order List */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black text-[#0a2540] dark:text-white">
                    ترتيب الصفحات داخل المجموعات ({draft.viewOrder.length} واجهة)
                  </h3>
                  <div className="max-h-56 overflow-y-auto space-y-1 pl-1">
                    {draft.viewOrder.map((viewId, idx) => (
                      <div
                        key={viewId}
                        className="px-2.5 py-1.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono text-[10px] text-slate-500 w-5 text-center shrink-0">
                            {idx + 1}
                          </span>
                          <span className="text-[11.5px] font-bold text-slate-800 dark:text-slate-100 truncate">
                            {VIEW_LABELS[viewId] || viewId}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              updateDraft({ viewOrder: moveArrayItem(draft.viewOrder, idx, -1) })
                            }
                            className="p-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.viewOrder.length - 1}
                            onClick={() =>
                              updateDraft({ viewOrder: moveArrayItem(draft.viewOrder, idx, 1) })
                            }
                            className="p-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] disabled:opacity-40 cursor-pointer"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION 5: HISTORY & ROLLBACK */}
            {activeSection === "history" && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-black text-xs text-[#0a2540] dark:text-white">
                      الرجوع الفوري للتصميم السابق — ({targetLabel})
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      يعيد هذا الإجراء تصميم {targetLabel} فقط إلى النسخة المنشورة السابقة دون المساس بـ {otherTargetLabel}.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setResetConfirmOpen(true)}
                      className="h-8 px-3 rounded-xl bg-white dark:bg-[#081d33] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-[#cadce9] dark:border-[#184468] text-rose-700 dark:text-rose-300 font-bold cursor-pointer"
                    >
                      استعادة الافتراضي
                    </button>
                    {historyList.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setRollbackConfirmTarget({
                            label: historyList[0].label,
                          })
                        }
                        className="h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>رجوع فوري للسابق</span>
                      </button>
                    )}
                  </div>
                </div>

                {historyList.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-[#cadce9] dark:border-[#184468] rounded-xl">
                    لا توجد لقطات تصميم سابقة محفوظة لهذا التطبيق بعد. سيتم حفظ لقطة تلقائياً عند كل عملية «اعتماد ونشر التصميم».
                  </div>
                ) : (
                  <div className="space-y-2">
                    {historyList.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex items-center -space-x-1 space-x-reverse">
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white"
                                style={{ backgroundColor: snap.design.primaryColor }}
                              />
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white"
                                style={{ backgroundColor: snap.design.secondaryColor }}
                              />
                              <span
                                className="w-3.5 h-3.5 rounded-full border border-white"
                                style={{ backgroundColor: snap.design.accentColor }}
                              />
                            </span>
                            <span className="font-black text-xs text-[#0a2540] dark:text-white">
                              {snap.label}
                            </span>
                            <span className="text-[10.5px] font-bold text-[#0891b2] dark:text-cyan-300">
                              {snap.design.fontFamily}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                            <span>بواسطة: {snap.publishedByName}</span>
                            <span>·</span>
                            <span className="font-mono" dir="ltr">
                              {new Date(snap.publishedAt).toLocaleString("ar-SA")}
                            </span>
                            {snap.note && (
                              <>
                                <span>·</span>
                                <span>{snap.note}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setDraft(
                                ensureDraftExtras(
                                  JSON.parse(JSON.stringify(snap.design)),
                                  targetApp
                                )
                              );
                              setIsDirtyLocal(true);
                              onNotify("success", `تم تحميل «${snap.label}» في المعاينة.`);
                            }}
                            className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            معاينة
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setRollbackConfirmTarget({
                                snapshotId: snap.id,
                                label: snap.label,
                              })
                            }
                            className="h-8 px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>استعادة ونشر</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Live Preview Column */}
        <div className="xl:col-span-5 xl:sticky xl:top-4">{renderLivePreview()}</div>
      </div>
        </>
      )}

      {/* Publish Confirmation Modal */}
      {publishModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !publishing && setPublishModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-cyan-400/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#0a2540] dark:text-white font-black text-sm">
                <Rocket className="w-5 h-5 text-[#0891b2]" />
                <span>اعتماد ونشر التصميم على {targetLabel}</span>
              </div>
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-[#0b2540] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              سيظهر التصميم الجديد فوراً في <strong>{targetLabel}</strong> فقط دون أي تأثير على{" "}
              <strong>{otherTargetLabel}</strong> أو البيانات أو الصلاحيات، وسيتم حفظ التصميم الحالي تلقائياً في السجل لإمكانية الرجوع إليه في أي وقت.
            </p>
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                ملاحظة التحديث (اختياري)
              </label>
              <input
                type="text"
                value={publishNote}
                onChange={(e) => setPublishNote(e.target.value)}
                placeholder="مثال: تحديث ألوان وخطوط واجهة..."
                className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={publishing}
                onClick={() => setPublishModalOpen(false)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={publishing}
                onClick={handleConfirmPublish}
                className="h-9 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{publishing ? "جاري النشر..." : `اعتماد ونشر لـ ${targetLabel}`}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rollback Confirmation Modal */}
      {rollbackConfirmTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !rollingBack && setRollbackConfirmTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-amber-300 dark:border-amber-500/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300 font-black text-sm">
              <RotateCcw className="w-5 h-5" />
              <span>تأكيد الرجوع للتصميم السابق</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              هل تريد استعادة تصميم <strong>«{rollbackConfirmTarget.label}»</strong> ونشره فوراً على{" "}
              <strong>{targetLabel}</strong> فقط؟
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => setRollbackConfirmTarget(null)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={rollingBack}
                onClick={handleConfirmRollback}
                className="h-9 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{rollingBack ? "جاري الاستعادة..." : "تأكيد الرجوع الآن"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      {resetConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !resetting && setResetConfirmOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white dark:bg-[#081d33] border border-rose-300 dark:border-rose-500/40 rounded-2xl p-5 space-y-3.5 text-xs shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-black text-sm">
              <RotateCcw className="w-5 h-5" />
              <span>استعادة التصميم الافتراضي لـ {targetLabel}</span>
            </div>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              سيتم إرجاع {targetLabel} إلى ألوان وخطوط وقوائم رَصِين الأساسية مع حفظ نسخة من تصميمك الحالي في السجل.
            </p>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={resetting}
                onClick={() => setResetConfirmOpen(false)}
                className="h-9 px-4 rounded-xl bg-slate-100 dark:bg-[#06182c] text-slate-700 dark:text-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleConfirmReset}
                className="h-9 px-4 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {resetting ? "جاري الاستعادة..." : "تأكيد استعادة الافتراضي"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
