import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Bell,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  Crown,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderPlus,
  GitCompare,
  Globe,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Lock,
  Monitor,
  Palette,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  AppDesignBackgroundStyle,
  AppDesignButtonRadius,
  AppDesignButtonStyle,
  AppDesignConfig,
  AppDesignFontFamily,
  AppDesignIconStyle,
  AppDesignsStore,
  DynamicFieldType,
  DynamicModuleDefinition,
  DynamicModuleIcon,
  DynamicSidebarPlacement,
  OrganizationIdentityConfig,
  OrganizationLoginDesignConfig,
  OrganizationOperationMode,
  OwnerCenterThemeConfig,
  PublicOrganizationInfo,
  StudioMediaCategory,
  UltimateSectionAttachment,
  UltimateStudioAiProposal,
  UltimateStudioState,
  UltimateSubSectionItem,
  UltimateWelcomeScreenConfig,
  WelcomeAnimationPreset,
} from "../types";
import { extractApiErrorMessage, safeReadJson } from "../utils/fetchSessionInterceptor";
import { BrandEmblem } from "./MinistryEmblem";
import { WelcomeSplashOverlay } from "./WelcomeSplashOverlay";

interface StudioOrgSummaryItem {
  id: string;
  code: string;
  slug: string;
  name: string;
  englishName: string;
  category: string;
  status: string;
  operationMode: OrganizationOperationMode;
  isDefaultRaseen: boolean;
  logoDataUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  publishedVersion: number;
  hasUnpublishedChanges: boolean;
}

interface RaseenUltimateDesignStudioProps {
  initialOrgId?: string;
  onNotify: (type: "success" | "error", text: string) => void;
  onChanged?: () => void;
}

type StudioWorkspaceTab =
  | "ai_assistant"
  | "appearance_templates"
  | "media_library"
  | "smart_sections"
  | "welcome_screen"
  | "versions_compare";

type TargetInterfaceTab = "employee" | "manager" | "owner";

interface StudioTemplatePreset {
  id: string;
  name: string;
  tagline: string;
  swatch: [string, string, string];
  designPatch: Partial<AppDesignConfig>;
  ownerPatch: Partial<OwnerCenterThemeConfig>;
}

const PRO_TEMPLATES: StudioTemplatePreset[] = [
  {
    id: "raseen_navy_cyan",
    name: "رَصِين الكحلي والفيروزي",
    tagline: "الهوية الأمنية القيادية المعتمدة",
    swatch: ["#0a2540", "#0891b2", "#22d3ee"],
    designPatch: {
      presetName: "رَصِين الكحلي والفيروزي",
      primaryColor: "#0a2540",
      secondaryColor: "#0891b2",
      accentColor: "#22d3ee",
      canvasBgLight: "#eef6fa",
      canvasBgDark: "#051424",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#09213a",
      sidebarBgLight: "#e7f3f9",
      sidebarBgDark: "#06182c",
      buttonBgColor: "#0891b2",
      buttonTextColor: "#ffffff",
      iconColor: "#0891b2",
      fontFamily: "Tajawal",
      buttonRadius: "lg",
      buttonStyle: "gradient",
      iconStyle: "duotone",
      backgroundStyle: "soft_gradient",
    },
    ownerPatch: {
      primaryColor: "#0a2540",
      secondaryColor: "#0891b2",
      accentColor: "#f59e0b",
      fontFamily: "Tajawal",
      cardStyle: "elevated",
    },
  },
  {
    id: "gov_emerald_gold",
    name: "الزمردي الحكومي والذهبي",
    tagline: "واجهة وزارية رسمية عالية الهيبة",
    swatch: ["#0b3b2e", "#0f766e", "#d97706"],
    designPatch: {
      presetName: "الزمردي الحكومي والذهبي",
      primaryColor: "#0b3b2e",
      secondaryColor: "#0f766e",
      accentColor: "#d97706",
      canvasBgLight: "#eef7f4",
      canvasBgDark: "#041c16",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#082c22",
      sidebarBgLight: "#e4f2ed",
      sidebarBgDark: "#06231b",
      buttonBgColor: "#0f766e",
      buttonTextColor: "#ffffff",
      iconColor: "#0f766e",
      fontFamily: "Cairo",
      buttonRadius: "lg",
      buttonStyle: "solid",
      iconStyle: "badge_rounded",
      backgroundStyle: "soft_gradient",
    },
    ownerPatch: {
      primaryColor: "#0b3b2e",
      secondaryColor: "#0f766e",
      accentColor: "#f59e0b",
      fontFamily: "Cairo",
      cardStyle: "bordered",
    },
  },
  {
    id: "royal_command",
    name: "الأزرق الملكي التنفيذي",
    tagline: "تباين عالٍ لغرف العمليات والمراقبة",
    swatch: ["#102a5c", "#2563eb", "#38bdf8"],
    designPatch: {
      presetName: "الأزرق الملكي التنفيذي",
      primaryColor: "#102a5c",
      secondaryColor: "#2563eb",
      accentColor: "#38bdf8",
      canvasBgLight: "#eff5ff",
      canvasBgDark: "#07132b",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#0d2044",
      sidebarBgLight: "#e6f0ff",
      sidebarBgDark: "#091836",
      buttonBgColor: "#2563eb",
      buttonTextColor: "#ffffff",
      iconColor: "#2563eb",
      fontFamily: "IBM Plex Sans Arabic",
      buttonRadius: "md",
      buttonStyle: "gradient",
      iconStyle: "duotone",
      backgroundStyle: "mesh",
    },
    ownerPatch: {
      primaryColor: "#102a5c",
      secondaryColor: "#2563eb",
      accentColor: "#38bdf8",
      fontFamily: "IBM Plex Sans Arabic",
      cardStyle: "elevated",
    },
  },
  {
    id: "obsidian_night",
    name: "الليلي الداكن العصري",
    tagline: "مصمم للورديات الليلية والشاشات الذكية",
    swatch: ["#0f172a", "#0284c7", "#f59e0b"],
    designPatch: {
      presetName: "الليلي الداكن العصري",
      primaryColor: "#0f172a",
      secondaryColor: "#0284c7",
      accentColor: "#f59e0b",
      canvasBgLight: "#f1f5f9",
      canvasBgDark: "#020617",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#0f172a",
      sidebarBgLight: "#e2e8f0",
      sidebarBgDark: "#0b1120",
      buttonBgColor: "#0284c7",
      buttonTextColor: "#ffffff",
      iconColor: "#38bdf8",
      fontFamily: "Readex Pro",
      defaultThemeMode: "dark",
      buttonRadius: "lg",
      buttonStyle: "gradient",
      iconStyle: "duotone",
      backgroundStyle: "solid",
    },
    ownerPatch: {
      primaryColor: "#0f172a",
      secondaryColor: "#0284c7",
      accentColor: "#f59e0b",
      fontFamily: "Readex Pro",
      cardStyle: "glass",
    },
  },
  {
    id: "burgundy_prestige",
    name: "العنابي والذهبي الفاخر",
    tagline: "طابع قيادي مميز للمؤسسات والشركات",
    swatch: ["#4c0f1f", "#9f1239", "#f59e0b"],
    designPatch: {
      presetName: "العنابي والذهبي الفاخر",
      primaryColor: "#4c0f1f",
      secondaryColor: "#9f1239",
      accentColor: "#f59e0b",
      canvasBgLight: "#fdf4f6",
      canvasBgDark: "#1d060c",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#2d0b14",
      sidebarBgLight: "#f9eaee",
      sidebarBgDark: "#240810",
      buttonBgColor: "#9f1239",
      buttonTextColor: "#ffffff",
      iconColor: "#9f1239",
      fontFamily: "Noto Kufi Arabic",
      buttonRadius: "md",
      buttonStyle: "solid",
      iconStyle: "badge_circle",
      backgroundStyle: "soft_gradient",
    },
    ownerPatch: {
      primaryColor: "#4c0f1f",
      secondaryColor: "#9f1239",
      accentColor: "#f59e0b",
      fontFamily: "Noto Kufi Arabic",
      cardStyle: "elevated",
    },
  },
  {
    id: "clean_scratch",
    name: "تصميم نظيف من الصفر",
    tagline: "نقطة بداية هادئة لتخصيص كل تفصيل بنفسك",
    swatch: ["#1e293b", "#0ea5e9", "#14b8a6"],
    designPatch: {
      presetName: "تصميم مخصص من الصفر",
      primaryColor: "#1e293b",
      secondaryColor: "#0ea5e9",
      accentColor: "#14b8a6",
      canvasBgLight: "#f8fafc",
      canvasBgDark: "#090f1a",
      surfaceBgLight: "#ffffff",
      surfaceBgDark: "#111c2d",
      sidebarBgLight: "#f1f5f9",
      sidebarBgDark: "#0c1422",
      buttonBgColor: "#0ea5e9",
      buttonTextColor: "#ffffff",
      iconColor: "#0ea5e9",
      fontFamily: "Almarai",
      buttonRadius: "md",
      buttonStyle: "soft",
      iconStyle: "outlined",
      backgroundStyle: "minimal",
    },
    ownerPatch: {
      primaryColor: "#1e293b",
      secondaryColor: "#0ea5e9",
      accentColor: "#14b8a6",
      fontFamily: "Almarai",
      cardStyle: "flat",
    },
  },
];

const AI_QUICK_COMMANDS: string[] = [
  "صمم لي واجهة موظفين جديدة واحترافية",
  "غير ألوان التطبيق إلى الكحلي والفيروزي",
  "أضف صورة ترحيبية",
  "أنشئ قسماً جديداً باسم الصيانة",
  "اجعل قسم البلاغات في أعلى الصفحة",
  "صمم لي أيقونات جديدة",
  "حسّن شكل جميع الأقسام",
  "أنشئ واجهة جديدة بالكامل للجوال",
];

const CORE_SECTION_CATALOG: Array<{ key: string; label: string; group: string }> = [
  { key: "dashboard", label: "الرئيسية (لوحة المؤشرات)", group: "القيادة" },
  { key: "control_center", label: "مركز القيادة والسيطرة", group: "القيادة" },
  { key: "incidents", label: "الحوادث والبلاغات", group: "السلامة" },
  { key: "attendance", label: "الحضور والبصمة", group: "التشغيل" },
  { key: "employees", label: "إدارة الموظفين", group: "التشغيل" },
  { key: "violations", label: "المخالفات", group: "السلامة" },
  { key: "site_handover", label: "استلام وتسليم الموقع", group: "التشغيل" },
  { key: "radar", label: "الرادار واستلام الورديات", group: "التشغيل" },
  { key: "equipment", label: "معدات السلامة", group: "السلامة" },
  { key: "reports", label: "التقارير والإحصائيات", group: "القيادة" },
  { key: "settings", label: "الإعدادات", group: "النظام" },
  { key: "support", label: "الدعم والمساعدة", group: "النظام" },
];

const FONT_FAMILIES: AppDesignFontFamily[] = [
  "Tajawal",
  "Cairo",
  "IBM Plex Sans Arabic",
  "Almarai",
  "Noto Kufi Arabic",
  "Readex Pro",
];

const SECTION_ICONS: DynamicModuleIcon[] = [
  "Layers",
  "Wrench",
  "Shield",
  "AlertTriangle",
  "ClipboardList",
  "FileText",
  "Briefcase",
  "Users",
  "CheckSquare",
  "Paperclip",
];

function formatArTime(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  try {
    return d.toLocaleString("ar-SA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso.slice(0, 16).replace("T", " ");
  }
}

export const RaseenUltimateDesignStudio: React.FC<RaseenUltimateDesignStudioProps> = ({
  initialOrgId,
  onNotify,
  onChanged,
}) => {
  const [selectedOrgId, setSelectedOrgId] = useState<string>(initialOrgId || "raseen-default");
  const [organizationsSummary, setOrganizationsSummary] = useState<StudioOrgSummaryItem[]>([]);
  const [selectedOrgInfo, setSelectedOrgInfo] = useState<PublicOrganizationInfo | null>(null);
  const [operationMode, setOperationMode] = useState<OrganizationOperationMode>("both");
  const [savingOpMode, setSavingOpMode] = useState(false);
  const [copiedStandalone, setCopiedStandalone] = useState(false);

  const [loading, setLoading] = useState(true);
  const [studio, setStudio] = useState<UltimateStudioState | null>(null);
  const [appDesigns, setAppDesigns] = useState<AppDesignsStore | null>(null);
  const [dynamicModules, setDynamicModules] = useState<DynamicModuleDefinition[]>([]);
  const [usersSummary, setUsersSummary] = useState<
    Array<{ id: string; name: string; employeeId: string; role: string; title: string }>
  >([]);
  const [protectedCoreKeys, setProtectedCoreKeys] = useState<string[]>([]);

  // Local editable drafts (synced strictly to the selected organization on Save Draft or Publish)
  const [identityDraft, setIdentityDraft] = useState<OrganizationIdentityConfig | null>(null);
  const [identityPublished, setIdentityPublished] = useState<OrganizationIdentityConfig | null>(null);
  const [loginDraft, setLoginDraft] = useState<OrganizationLoginDesignConfig | null>(null);
  const [loginPublished, setLoginPublished] = useState<OrganizationLoginDesignConfig | null>(null);
  const [empDraft, setEmpDraft] = useState<AppDesignConfig | null>(null);
  const [mgrDraft, setMgrDraft] = useState<AppDesignConfig | null>(null);
  const [ownerDraft, setOwnerDraft] = useState<OwnerCenterThemeConfig | null>(null);
  const [welcomeDraft, setWelcomeDraft] = useState<UltimateWelcomeScreenConfig | null>(null);

  // Workspace navigation & preview state
  const [workspaceTab, setWorkspaceTab] = useState<StudioWorkspaceTab>("ai_assistant");
  const [targetTab, setTargetTab] = useState<TargetInterfaceTab>("employee");
  const [previewDevice, setPreviewDevice] = useState<"mobile" | "desktop">("mobile");
  const [previewTarget, setPreviewTarget] = useState<"login" | "employee" | "manager" | "owner" | "welcome">("employee");
  const [compareMode, setCompareMode] = useState(false);
  const [liveWelcomeTestOpen, setLiveWelcomeTestOpen] = useState(false);

  // Operation states
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishNote, setPublishNote] = useState("");

  // AI Assistant state
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [activeProposal, setActiveProposal] = useState<UltimateStudioAiProposal | null>(null);
  const [applyingAiId, setApplyingAiId] = useState<string | null>(null);

  // Media upload state
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const [mediaCategory, setMediaCategory] = useState<StudioMediaCategory>("background");
  const [mediaName, setMediaName] = useState("");
  const [uploadingMedia, setUploadingMedia] = useState(false);

  // Version save state
  const [versionLabel, setVersionLabel] = useState("");
  const [versionNote, setVersionNote] = useState("");
  const [savingVersion, setSavingVersion] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Smart Section Builder state
  const [editingModuleId, setEditingModuleId] = useState<string | null>(null);
  const [secTitle, setSecTitle] = useState("");
  const [secDesc, setSecDesc] = useState("");
  const [secIcon, setSecIcon] = useState<DynamicModuleIcon>("Wrench");
  const [secColor, setSecColor] = useState("#0891b2");
  const [secTargetApps, setSecTargetApps] = useState<"both" | "employee" | "manager">("both");
  const [secPlacement, setSecPlacement] = useState<DynamicSidebarPlacement>("operations");
  const [secLinkNotif, setSecLinkNotif] = useState(true);
  const [secLinkApprovals, setSecLinkApprovals] = useState(true);
  const [secLinkReports, setSecLinkReports] = useState(true);
  const [secAllowedUsers, setSecAllowedUsers] = useState<string[]>([]);
  const [secFields, setSecFields] = useState<
    Array<{ id: string; key: string; label: string; type: DynamicFieldType; required: boolean }>
  >([
    { id: "f1", key: "subject", label: "عنوان الطلب / البلاغ", type: "text", required: true },
    { id: "f2", key: "details", label: "التفاصيل والوصف", type: "textarea", required: true },
    { id: "f3", key: "attachment", label: "إرفاق صورة", type: "image", required: false },
  ]);
  const [secSubSections, setSecSubSections] = useState<UltimateSubSectionItem[]>([]);
  const [newSubTitle, setNewSubTitle] = useState("");
  const [secAttachments, setSecAttachments] = useState<UltimateSectionAttachment[]>([]);
  const [savingSection, setSavingSection] = useState(false);

  useEffect(() => {
    if (initialOrgId && initialOrgId !== selectedOrgId) {
      setSelectedOrgId(initialOrgId);
    }
  }, [initialOrgId]);

  const loadStudioData = useCallback(async (orgIdToLoad: string, silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(
        `/api/owner/ultimate-studio?orgId=${encodeURIComponent(orgIdToLoad || "raseen-default")}`,
        { cache: "no-store" }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحميل استديو رَصِين الشامل."));
        return;
      }
      if (Array.isArray(data.organizationsSummary)) {
        setOrganizationsSummary(data.organizationsSummary);
      }
      if (data.organization) {
        setSelectedOrgInfo(data.organization);
        setOperationMode(data.organization.operationMode || data.operationMode || "both");
      } else if (data.operationMode) {
        setOperationMode(data.operationMode);
      }
      if (data.identityDraft) setIdentityDraft(data.identityDraft);
      if (data.identityPublished) setIdentityPublished(data.identityPublished);
      if (data.loginDesignDraft) setLoginDraft(data.loginDesignDraft);
      if (data.loginDesignPublished) setLoginPublished(data.loginDesignPublished);
      if (data.ultimateStudio) {
        setStudio(data.ultimateStudio);
        setOwnerDraft(data.ultimateStudio.ownerInterfaceDesignDraft);
        setWelcomeDraft(data.ultimateStudio.welcomeScreenDraft);
        const pending = Array.isArray(data.ultimateStudio.aiProposals)
          ? data.ultimateStudio.aiProposals.find((p: UltimateStudioAiProposal) => p.status === "pending") || null
          : null;
        setActiveProposal(pending);
      }
      if (data.appDesigns) {
        setAppDesigns(data.appDesigns);
        setEmpDraft(data.appDesigns.employee.draft);
        setMgrDraft(data.appDesigns.manager.draft);
      }
      if (Array.isArray(data.dynamicModules)) setDynamicModules(data.dynamicModules);
      if (Array.isArray(data.usersSummary)) setUsersSummary(data.usersSummary);
      if (Array.isArray(data.protectedCoreKeys)) setProtectedCoreKeys(data.protectedCoreKeys);
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم لتحميل الاستديو.");
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadStudioData(selectedOrgId);
  }, [loadStudioData, selectedOrgId]);

  const handleSwitchOrgOperationMode = async (nextMode: OrganizationOperationMode) => {
    setOperationMode(nextMode);
    setSavingOpMode(true);
    try {
      const res = await fetch(`/api/owner/organizations/${encodeURIComponent(selectedOrgId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operationMode: nextMode }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحديث طريقة تشغيل الجهة."));
        return;
      }
      setOrganizationsSummary((prev) =>
        prev.map((o) => (o.id === selectedOrgId ? { ...o, operationMode: nextMode } : o))
      );
      onNotify("success", `تم تحديث طريقة تشغيل "${selectedOrgInfo?.name || "الجهة"}" بنجاح.`);
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingOpMode(false);
    }
  };

  const standaloneOrgUrl = useMemo(() => {
    const slug = selectedOrgInfo?.slug || studio?.organizationSlug || "raseen";
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    return `${origin}/?org=${encodeURIComponent(slug)}&mode=standalone`;
  }, [selectedOrgInfo?.slug, studio?.organizationSlug]);

  const handleCopyStandaloneUrl = async () => {
    try {
      await navigator.clipboard.writeText(standaloneOrgUrl);
      setCopiedStandalone(true);
      onNotify("success", `تم نسخ رابط التطبيق المستقل: ${standaloneOrgUrl}`);
      setTimeout(() => setCopiedStandalone(false), 2000);
    } catch {
      onNotify("error", "تعذر النسخ التلقائي.");
    }
  };

  // Save draft across all targets strictly for selectedOrgId
  const handleSaveDraft = async (customNote?: string) => {
    if (!empDraft || !mgrDraft || !ownerDraft || !welcomeDraft) return;
    setSavingDraft(true);
    try {
      const res = await fetch("/api/owner/ultimate-studio/draft", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          operationMode,
          identity: identityDraft || undefined,
          loginDesign: loginDraft || undefined,
          employeeDesign: empDraft,
          managerDesign: mgrDraft,
          ownerInterfaceDesign: ownerDraft,
          welcomeScreen: welcomeDraft,
          note: customNote,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ المسودة."));
        return;
      }
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      if (data.appDesigns) setAppDesigns(data.appDesigns);
      if (Array.isArray(data.organizationsSummary)) setOrganizationsSummary(data.organizationsSummary);
      onNotify("success", data.message || "تم حفظ المسودة للمعاينة بنجاح.");
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingDraft(false);
    }
  };

  // One-click publish strictly for selectedOrgId with automatic pre-publish backup & live push
  const handlePublishAll = async () => {
    if (!empDraft || !mgrDraft || !ownerDraft || !welcomeDraft) return;
    setPublishing(true);
    try {
      const res = await fetch("/api/owner/ultimate-studio/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          operationMode,
          identity: identityDraft || undefined,
          loginDesign: loginDraft || undefined,
          employeeDesign: empDraft,
          managerDesign: mgrDraft,
          ownerInterfaceDesign: ownerDraft,
          welcomeScreen: welcomeDraft,
          note: publishNote.trim() || undefined,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر نشر التحديث."));
        return;
      }
      if (data.organization) setSelectedOrgInfo(data.organization);
      if (Array.isArray(data.organizationsSummary)) setOrganizationsSummary(data.organizationsSummary);
      if (data.identityDraft) setIdentityDraft(data.identityDraft);
      if (data.identityPublished) setIdentityPublished(data.identityPublished);
      if (data.loginDesignDraft) setLoginDraft(data.loginDesignDraft);
      if (data.loginDesignPublished) setLoginPublished(data.loginDesignPublished);
      if (data.ultimateStudio) {
        setStudio(data.ultimateStudio);
        setOwnerDraft(data.ultimateStudio.ownerInterfaceDesignDraft);
        setWelcomeDraft(data.ultimateStudio.welcomeScreenDraft);
      }
      if (data.appDesigns) {
        setAppDesigns(data.appDesigns);
        setEmpDraft(data.appDesigns.employee.draft);
        setMgrDraft(data.appDesigns.manager.draft);
      }
      setPublishNote("");
      onNotify("success", data.message || "تم النشر بنجاح مع نسخة احتياطية دون التأثير على باقي الجهات.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setPublishing(false);
    }
  };

  // Free Local Arabic AI Proposal (strictly scoped to selectedOrgId)
  const handleAiPropose = async (promptOverride?: string) => {
    const cleanPrompt = (promptOverride ?? aiPrompt).trim();
    if (cleanPrompt.length < 2) {
      onNotify("error", "اكتب أمر التصميم باللغة العربية أولاً.");
      return;
    }
    setAiLoading(true);
    try {
      const res = await fetch("/api/owner/ultimate-studio/ai-propose", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: selectedOrgId, prompt: cleanPrompt }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تحليل الأمر التصميمي."));
        return;
      }
      if (data.proposal) setActiveProposal(data.proposal);
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      setAiPrompt("");
      onNotify("success", "تم تجهيز خطة التعديلات المقترحة للمعاينة — لن يُنشر أي تغيير قبل موافقتك.");
    } catch {
      onNotify("error", "تعذر الاتصال بالمساعد المحلي.");
    } finally {
      setAiLoading(false);
    }
  };

  // Approve (draft / publish) or Reject AI proposal (strictly scoped to selectedOrgId)
  const handleAiDecision = async (proposalId: string, decision: "draft" | "publish" | "reject") => {
    setApplyingAiId(proposalId);
    try {
      const res = await fetch("/api/owner/ultimate-studio/ai-apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: selectedOrgId, proposalId, decision }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر تنفيذ القرار."));
        return;
      }
      if (data.organization) setSelectedOrgInfo(data.organization);
      if (Array.isArray(data.organizationsSummary)) setOrganizationsSummary(data.organizationsSummary);
      if (data.identityDraft) setIdentityDraft(data.identityDraft);
      if (data.loginDesignDraft) setLoginDraft(data.loginDesignDraft);
      if (data.ultimateStudio) {
        setStudio(data.ultimateStudio);
        setOwnerDraft(data.ultimateStudio.ownerInterfaceDesignDraft);
        setWelcomeDraft(data.ultimateStudio.welcomeScreenDraft);
      }
      if (data.appDesigns) {
        setAppDesigns(data.appDesigns);
        setEmpDraft(data.appDesigns.employee.draft);
        setMgrDraft(data.appDesigns.manager.draft);
      }
      if (Array.isArray(data.dynamicModules)) setDynamicModules(data.dynamicModules);
      setActiveProposal(null);
      onNotify("success", data.message || "تم تنفيذ قرار المالك بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setApplyingAiId(null);
    }
  };

  // Upload media file into persistent library strictly for selectedOrgId
  const handleMediaFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      onNotify("error", "الحد الأقصى لحجم الملف هو 3 ميجابايت.");
      return;
    }
    setUploadingMedia(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ""));
        reader.onerror = () => reject(new Error("تعذر قراءة الملف"));
        reader.readAsDataURL(file);
      });
      const res = await fetch("/api/owner/ultimate-studio/media", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          name: mediaName.trim() || file.name,
          category: mediaCategory,
          dataUrl,
          mimeType: file.type || "image/png",
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر رفع الملف."));
        return;
      }
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      setMediaName("");
      onNotify("success", data.message || "تم رفع الملف إلى مكتبة الجهة.");
    } catch {
      onNotify("error", "تعذر قراءة أو رفع الملف.");
    } finally {
      setUploadingMedia(false);
      if (mediaInputRef.current) mediaInputRef.current.value = "";
    }
  };

  const handleDeleteMedia = async (assetId: string) => {
    try {
      const res = await fetch(
        `/api/owner/ultimate-studio/media/${assetId}?orgId=${encodeURIComponent(selectedOrgId)}`,
        { method: "DELETE" }
      );
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حذف الملف."));
        return;
      }
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      onNotify("success", data.message || "تم حذف الملف.");
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleAssignMedia = (
    dataUrl: string,
    slot:
      | "org_logo"
      | "login_bg"
      | "emp_logo"
      | "mgr_logo"
      | "welcome_logo"
      | "welcome_bg"
      | "owner_logo"
      | "owner_banner"
  ) => {
    if (slot === "org_logo") {
      if (identityDraft) setIdentityDraft({ ...identityDraft, logoDataUrl: dataUrl });
      if (empDraft) setEmpDraft({ ...empDraft, logoDataUrl: dataUrl, logoPreset: "custom_image" });
      if (mgrDraft) setMgrDraft({ ...mgrDraft, logoDataUrl: dataUrl, logoPreset: "custom_image" });
      if (welcomeDraft) setWelcomeDraft({ ...welcomeDraft, logoDataUrl: dataUrl });
      setPreviewTarget("login");
      onNotify("success", "تم تعيين الشعار الرسمي للجهة بالكامل (الدخول + الترحيب + الموظف + المدير) في المسودة.");
    } else if (slot === "login_bg" && loginDraft) {
      setLoginDraft({ ...loginDraft, loginBgImageUrl: dataUrl });
      setPreviewTarget("login");
      onNotify("success", "تم تعيين الصورة كخلفية لشاشة تسجيل الدخول في المسودة.");
    } else if (slot === "emp_logo" && empDraft) {
      setEmpDraft({ ...empDraft, logoDataUrl: dataUrl, logoPreset: "custom_image" });
      onNotify("success", "تم تعيين الصورة كشعار لتطبيق الموظفين في المسودة.");
    } else if (slot === "mgr_logo" && mgrDraft) {
      setMgrDraft({ ...mgrDraft, logoDataUrl: dataUrl, logoPreset: "custom_image" });
      onNotify("success", "تم تعيين الصورة كشعار لتطبيق المدير في المسودة.");
    } else if (slot === "welcome_logo" && welcomeDraft) {
      setWelcomeDraft({ ...welcomeDraft, logoDataUrl: dataUrl });
      onNotify("success", "تم تعيين الصورة كشعار لشاشة الترحيب في المسودة.");
    } else if (slot === "welcome_bg" && welcomeDraft) {
      setWelcomeDraft({ ...welcomeDraft, backgroundImageUrl: dataUrl, enabled: true });
      onNotify("success", "تم تعيين الصورة كخلفية لشاشة الترحيب وتفعيلها في المسودة.");
    } else if (slot === "owner_logo" && ownerDraft) {
      setOwnerDraft({ ...ownerDraft, customLogoDataUrl: dataUrl });
      onNotify("success", "تم تعيين الصورة كشعار لمركز المالك في المسودة.");
    } else if (slot === "owner_banner" && ownerDraft) {
      setOwnerDraft({ ...ownerDraft, bannerImageUrl: dataUrl });
      onNotify("success", "تم تعيين الصورة كخلفية ترويسة مركز المالك في المسودة.");
    }
  };

  // Save named design version strictly for selectedOrgId
  const handleSaveVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVersion(true);
    try {
      await handleSaveDraft("حفظ تلقائي قبل أرشفة نسخة التصميم");
      const res = await fetch("/api/owner/ultimate-studio/versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          label: versionLabel.trim() || undefined,
          note: versionNote.trim(),
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ نسخة التصميم."));
        return;
      }
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      setVersionLabel("");
      setVersionNote("");
      onNotify("success", data.message || "تم حفظ نسخة التصميم بنجاح.");
    } finally {
      setSavingVersion(false);
    }
  };

  // Restore saved version strictly for selectedOrgId
  const handleRestoreVersion = async (versionId: string, publishNow: boolean) => {
    setRestoringId(versionId);
    try {
      const res = await fetch(`/api/owner/ultimate-studio/versions/${versionId}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orgId: selectedOrgId, publishNow }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر استعادة النسخة."));
        return;
      }
      if (data.organization) setSelectedOrgInfo(data.organization);
      if (Array.isArray(data.organizationsSummary)) setOrganizationsSummary(data.organizationsSummary);
      if (data.identityDraft) setIdentityDraft(data.identityDraft);
      if (data.identityPublished) setIdentityPublished(data.identityPublished);
      if (data.loginDesignDraft) setLoginDraft(data.loginDesignDraft);
      if (data.loginDesignPublished) setLoginPublished(data.loginDesignPublished);
      if (data.ultimateStudio) {
        setStudio(data.ultimateStudio);
        setOwnerDraft(data.ultimateStudio.ownerInterfaceDesignDraft);
        setWelcomeDraft(data.ultimateStudio.welcomeScreenDraft);
      }
      if (data.appDesigns) {
        setAppDesigns(data.appDesigns);
        setEmpDraft(data.appDesigns.employee.draft);
        setMgrDraft(data.appDesigns.manager.draft);
      }
      onNotify("success", data.message || "تمت استعادة نسخة التصميم بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setRestoringId(null);
    }
  };

  // Create or update Smart Section strictly for selectedOrgId
  const handleSaveSmartSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (secTitle.trim().length < 2) {
      onNotify("error", "يرجى إدخال اسم القسم.");
      return;
    }
    setSavingSection(true);
    try {
      const res = await fetch("/api/owner/ultimate-studio/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          mode: "upsert_custom",
          moduleId: editingModuleId || undefined,
          title: secTitle.trim(),
          description: secDesc.trim(),
          icon: secIcon,
          accentColor: secColor,
          targetApps: secTargetApps,
          placement: secPlacement,
          enabled: true,
          fields: secFields,
          subSections: secSubSections,
          attachments: secAttachments,
          allowedUserIds: secAllowedUsers,
          linkNotifications: secLinkNotif,
          linkApprovals: secLinkApprovals,
          linkReports: secLinkReports,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حفظ القسم الذكي."));
        return;
      }
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      if (Array.isArray(data.dynamicModules)) setDynamicModules(data.dynamicModules);
      setEditingModuleId(null);
      setSecTitle("");
      setSecDesc("");
      setSecSubSections([]);
      setSecAttachments([]);
      setSecAllowedUsers([]);
      onNotify("success", data.message || "تم حفظ القسم الذكي ونشره بنجاح.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    } finally {
      setSavingSection(false);
    }
  };

  const handleDeleteCustomSection = async (mod: DynamicModuleDefinition) => {
    try {
      const res = await fetch("/api/owner/ultimate-studio/sections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId: selectedOrgId,
          mode: "delete_custom",
          moduleId: mod.id,
          sectionKey: mod.slug,
        }),
      });
      const data = await safeReadJson<any>(res, {});
      if (!res.ok) {
        onNotify("error", extractApiErrorMessage(res, data, "تعذر حذف القسم."));
        return;
      }
      if (data.ultimateStudio) setStudio(data.ultimateStudio);
      if (Array.isArray(data.dynamicModules)) setDynamicModules(data.dynamicModules);
      onNotify("success", data.message || "تم حذف القسم المخصص.");
      onChanged?.();
    } catch {
      onNotify("error", "تعذر الاتصال بالخادم.");
    }
  };

  const handleSectionAttachmentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      onNotify("error", "الحد الأقصى لحجم المرفق هو 3 ميجابايت.");
      return;
    }
    const kind: "pdf" | "image" | "video" = file.type.includes("pdf")
      ? "pdf"
      : file.type.startsWith("video/")
      ? "video"
      : "image";
    const dataUrl = await new Promise<string>((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ""));
      r.readAsDataURL(file);
    });
    setSecAttachments((prev) => [
      ...prev,
      { id: `att-${Date.now()}`, name: file.name, kind, dataUrl, sizeBytes: file.size },
    ]);
    e.target.value = "";
  };

  const toggleCoreHiddenInTarget = (sectionKey: string) => {
    const active = targetTab === "manager" ? mgrDraft : empDraft;
    if (!active) return;
    const hidden = new Set(active.hiddenTabs || []);
    if (hidden.has(sectionKey)) hidden.delete(sectionKey);
    else hidden.add(sectionKey);
    const updated = { ...active, hiddenTabs: Array.from(hidden) };
    if (targetTab === "manager") setMgrDraft(updated);
    else setEmpDraft(updated);
  };

  const moveCoreOrderInTarget = (sectionKey: string, dir: -1 | 1) => {
    const active = targetTab === "manager" ? mgrDraft : empDraft;
    if (!active) return;
    const base =
      Array.isArray(active.viewOrder) && active.viewOrder.length > 0
        ? [...active.viewOrder]
        : CORE_SECTION_CATALOG.map((c) => c.key);
    if (!base.includes(sectionKey)) base.push(sectionKey);
    const idx = base.indexOf(sectionKey);
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= base.length) return;
    const tmp = base[idx];
    base[idx] = base[nextIdx];
    base[nextIdx] = tmp;
    const updated = { ...active, viewOrder: base };
    if (targetTab === "manager") setMgrDraft(updated);
    else setEmpDraft(updated);
  };

  const applyTemplateToActiveTarget = (tpl: StudioTemplatePreset) => {
    if (targetTab === "employee" && empDraft) {
      setEmpDraft({ ...empDraft, ...tpl.designPatch });
    } else if (targetTab === "manager" && mgrDraft) {
      setMgrDraft({ ...mgrDraft, ...tpl.designPatch });
    } else if (targetTab === "owner" && ownerDraft) {
      setOwnerDraft({ ...ownerDraft, ...tpl.ownerPatch });
    }
    onNotify("success", `تم تطبيق قالب «${tpl.name}» في المسودة للمعاينة.`);
  };

  // Compute Old vs New Diff Summary
  const diffRows = useMemo(() => {
    if (!appDesigns || !empDraft || !mgrDraft || !studio || !ownerDraft || !welcomeDraft) return [];
    const rows: Array<{ area: string; label: string; oldVal: string; newVal: string }> = [];
    const empPub = appDesigns.employee.published;
    const mgrPub = appDesigns.manager.published;
    const ownPub = studio.ownerInterfaceDesignPublished;
    const welPub = studio.welcomeScreenPublished;

    if (empPub.primaryColor !== empDraft.primaryColor || empPub.secondaryColor !== empDraft.secondaryColor) {
      rows.push({
        area: "تطبيق الموظفين",
        label: "الألوان الرئيسية",
        oldVal: `${empPub.primaryColor} / ${empPub.secondaryColor}`,
        newVal: `${empDraft.primaryColor} / ${empDraft.secondaryColor}`,
      });
    }
    if (empPub.fontFamily !== empDraft.fontFamily) {
      rows.push({
        area: "تطبيق الموظفين",
        label: "الخط العربي",
        oldVal: empPub.fontFamily,
        newVal: empDraft.fontFamily,
      });
    }
    if (empPub.buttonStyle !== empDraft.buttonStyle || empPub.buttonRadius !== empDraft.buttonRadius) {
      rows.push({
        area: "تطبيق الموظفين",
        label: "الأزرار والانحناء",
        oldVal: `${empPub.buttonStyle} (${empPub.buttonRadius})`,
        newVal: `${empDraft.buttonStyle} (${empDraft.buttonRadius})`,
      });
    }
    if (mgrPub.primaryColor !== mgrDraft.primaryColor || mgrPub.secondaryColor !== mgrDraft.secondaryColor) {
      rows.push({
        area: "تطبيق المدير",
        label: "الألوان الرئيسية",
        oldVal: `${mgrPub.primaryColor} / ${mgrPub.secondaryColor}`,
        newVal: `${mgrDraft.primaryColor} / ${mgrDraft.secondaryColor}`,
      });
    }
    if (mgrPub.fontFamily !== mgrDraft.fontFamily) {
      rows.push({
        area: "تطبيق المدير",
        label: "الخط العربي",
        oldVal: mgrPub.fontFamily,
        newVal: mgrDraft.fontFamily,
      });
    }
    if (ownPub.primaryColor !== ownerDraft.primaryColor || ownPub.cardStyle !== ownerDraft.cardStyle) {
      rows.push({
        area: "مركز المالك",
        label: "هوية وأسلوب البطاقات",
        oldVal: `${ownPub.primaryColor} • ${ownPub.cardStyle}`,
        newVal: `${ownerDraft.primaryColor} • ${ownerDraft.cardStyle}`,
      });
    }
    if (
      welPub.enabled !== welcomeDraft.enabled ||
      welPub.title !== welcomeDraft.title ||
      welPub.durationSeconds !== welcomeDraft.durationSeconds
    ) {
      rows.push({
        area: "شاشة الترحيب",
        label: "الحالة والمدة والعنوان",
        oldVal: welPub.enabled ? `مفعّلة (${welPub.durationSeconds}ث)` : "معطّلة",
        newVal: welcomeDraft.enabled
          ? `مفعّلة (${welcomeDraft.durationSeconds}ث) — ${welcomeDraft.title}`
          : "معطّلة",
      });
    }
    if (identityPublished && identityDraft && identityPublished.organizationName !== identityDraft.organizationName) {
      rows.push({
        area: "هوية الجهة",
        label: "اسم الجهة",
        oldVal: identityPublished.organizationName,
        newVal: identityDraft.organizationName,
      });
    }
    if (
      loginPublished &&
      loginDraft &&
      (loginPublished.loginWelcomeTitle !== loginDraft.loginWelcomeTitle ||
        loginPublished.primaryColor !== loginDraft.primaryColor ||
        loginPublished.secondaryColor !== loginDraft.secondaryColor)
    ) {
      rows.push({
        area: "شاشة الدخول",
        label: "العنوان والألوان",
        oldVal: `${loginPublished.loginWelcomeTitle || "الافتراضي"} (${loginPublished.primaryColor})`,
        newVal: `${loginDraft.loginWelcomeTitle || "الافتراضي"} (${loginDraft.primaryColor})`,
      });
    }
    return rows;
  }, [appDesigns, empDraft, mgrDraft, studio, ownerDraft, welcomeDraft, identityDraft, identityPublished, loginDraft, loginPublished]);

  const activeEditableAppDesign = targetTab === "manager" ? mgrDraft : empDraft;
  const updateActiveAppDesign = (patch: Partial<AppDesignConfig>) => {
    if (targetTab === "manager" && mgrDraft) setMgrDraft({ ...mgrDraft, ...patch });
    else if (targetTab === "employee" && empDraft) setEmpDraft({ ...empDraft, ...patch });
  };

  // Render Mini Interactive Preview Screen (supports Published "Old" OR Draft "New")
  const renderInteractiveMockup = (variant: "draft" | "published") => {
    const dId = variant === "published" ? identityPublished : identityDraft;
    const dLog = variant === "published" ? loginPublished : loginDraft;
    const dEmp = variant === "published" ? appDesigns?.employee.published : empDraft;
    const dMgr = variant === "published" ? appDesigns?.manager.published : mgrDraft;
    const dOwn = variant === "published" ? studio?.ownerInterfaceDesignPublished : ownerDraft;
    const dWel = variant === "published" ? studio?.welcomeScreenPublished : welcomeDraft;

    if (previewTarget === "login" && dLog) {
      const pColor = dLog.primaryColor || "#0a2540";
      const sColor = dLog.secondaryColor || "#0891b2";
      const overlay = Math.min(90, Math.max(15, Number(dLog.loginOverlayOpacity ?? 62))) / 100;
      return (
        <div
          className="relative rounded-2xl overflow-hidden text-white p-4 min-h-[340px] flex flex-col items-center justify-center text-center space-y-3 border border-white/15"
          style={{ background: `linear-gradient(155deg, ${pColor}, #04101f)` }}
        >
          {dLog.loginBgImageUrl && (
            <>
              <img src={dLog.loginBgImageUrl} alt="" className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0" style={{ backgroundColor: `rgba(4, 16, 31, ${overlay})` }} />
            </>
          )}
          <div className="relative z-10 w-full max-w-[235px] p-3.5 rounded-2xl bg-white/95 text-slate-900 shadow-lg space-y-2.5">
            <div className="w-11 h-11 mx-auto rounded-xl bg-slate-100 border border-slate-200 p-1.5 flex items-center justify-center">
              {dId?.logoDataUrl ? (
                <img src={dId.logoDataUrl} alt="" className="w-full h-full object-contain" />
              ) : (
                <BrandEmblem className="w-8 h-8" sizeClass="w-8 h-8" />
              )}
            </div>
            <div>
              <div className="text-[11px] font-black" style={{ color: pColor }}>
                {dLog.loginWelcomeTitle || dId?.systemName || selectedOrgInfo?.name || "منظومة رَصِين"}
              </div>
              <div className="text-[9.5px] font-bold" style={{ color: sColor }}>
                {dId?.organizationName || selectedOrgInfo?.name}
              </div>
              {dLog.loginWelcomeSubtitle && (
                <div className="text-[9px] text-slate-500 mt-0.5 line-clamp-2">{dLog.loginWelcomeSubtitle}</div>
              )}
            </div>
            <div className="space-y-1.5 text-right">
              <div className="h-7 rounded-lg bg-slate-100 border border-slate-200 px-2 flex items-center text-[9px] text-slate-400">
                اسم المستخدم أو الجوال
              </div>
              <div className="h-7 rounded-lg bg-slate-100 border border-slate-200 px-2 flex items-center text-[9px] text-slate-400">
                ••••••••
              </div>
              <div
                className="h-7 rounded-lg text-white font-black text-[10px] flex items-center justify-center"
                style={{ background: `linear-gradient(135deg, ${pColor}, ${sColor})` }}
              >
                تسجيل الدخول
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (previewTarget === "welcome" && dWel) {
      return (
        <div
          className="relative rounded-2xl overflow-hidden text-white p-4 min-h-[340px] flex flex-col items-center justify-center text-center space-y-3 border border-white/15"
          style={{ background: `linear-gradient(155deg, ${dWel.primaryColor}, #04101f)` }}
        >
          {dWel.backgroundImageUrl && (
            <>
              <img
                src={dWel.backgroundImageUrl}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-50"
              />
              <div className="absolute inset-0 bg-[#04101f]/55" />
            </>
          )}
          <div className="relative z-10 space-y-2.5 max-w-[240px]">
            <div
              className="w-14 h-14 mx-auto rounded-2xl bg-white/15 border p-2 flex items-center justify-center"
              style={{ borderColor: dWel.accentColor }}
            >
              {dWel.logoDataUrl ? (
                <img src={dWel.logoDataUrl} alt="" className="w-full h-full object-contain" />
              ) : (
                <BrandEmblem className="w-10 h-10" sizeClass="w-10 h-10" />
              )}
            </div>
            <span
              className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black"
              style={{ backgroundColor: `${dWel.accentColor}30`, color: dWel.accentColor }}
            >
              {dWel.employeeGreeting}
            </span>
            <h4 className="text-sm font-black">{dWel.title}</h4>
            <p className="text-[10.5px] text-slate-200 leading-relaxed">{dWel.personalMessage}</p>
            <div className="text-[10px] text-slate-300 font-mono">
              {dWel.enabled ? `المدة: ${dWel.durationSeconds} ثوانٍ` : "معطّلة حالياً"}
            </div>
          </div>
        </div>
      );
    }

    const isOwnerView = previewTarget === "owner";
    const activeD = previewTarget === "manager" ? dMgr : dEmp;
    const primary = isOwnerView ? dOwn?.primaryColor || "#0a2540" : activeD?.primaryColor || "#0a2540";
    const secondary = isOwnerView ? dOwn?.secondaryColor || "#0891b2" : activeD?.secondaryColor || "#0891b2";
    const accent = isOwnerView ? dOwn?.accentColor || "#f59e0b" : activeD?.accentColor || "#22d3ee";
    const canvasBg = isOwnerView
      ? dOwn?.canvasBgLight || "#eef5fa"
      : activeD?.defaultThemeMode === "dark"
      ? activeD?.canvasBgDark || "#051424"
      : activeD?.canvasBgLight || "#eef5fa";
    const isDark = !isOwnerView && activeD?.defaultThemeMode === "dark";
    const btnRad =
      (isOwnerView ? dOwn?.buttonRadius : activeD?.buttonRadius) === "full"
        ? "9999px"
        : (isOwnerView ? dOwn?.buttonRadius : activeD?.buttonRadius) === "sm"
        ? "6px"
        : "12px";
    const logoUrl = isOwnerView ? dOwn?.customLogoDataUrl : activeD?.logoDataUrl;
    const fontFamily = isOwnerView ? dOwn?.fontFamily || "Tajawal" : activeD?.fontFamily || "Tajawal";

    const hiddenSet = new Set(activeD?.hiddenTabs || []);
    const orderedKeys: string[] =
      activeD?.viewOrder && activeD.viewOrder.length > 0
        ? activeD.viewOrder
        : ["dashboard", "incidents", "attendance", "site_handover"];
    const visibleCards: string[] = orderedKeys
      .filter((k: string) => !hiddenSet.has(k))
      .slice(0, 4)
      .map((k: string) => CORE_SECTION_CATALOG.find((c) => c.key === k)?.label || k);

    return (
      <div
        className="rounded-2xl overflow-hidden border border-slate-300/60 dark:border-slate-700 shadow-inner transition-all"
        style={{ backgroundColor: canvasBg, fontFamily }}
      >
        {/* Top App Bar */}
        <div
          className="px-3.5 py-3 text-white flex items-center justify-between gap-2"
          style={{
            background: `linear-gradient(135deg, ${primary}, ${secondary})`,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/15 p-1 flex items-center justify-center shrink-0">
              {logoUrl ? (
                <img src={logoUrl} alt="" className="w-full h-full object-contain" />
              ) : (
                <BrandEmblem className="w-6 h-6" sizeClass="w-6 h-6" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-black truncate">
                {isOwnerView
                  ? dOwn?.customHeaderTitle || "مركز المالك الرئيسي"
                  : activeD?.appName || "منظومة رَصِين"}
              </div>
              <div className="text-[9.5px] text-white/80 truncate">
                {previewTarget === "employee"
                  ? "تطبيق الموظفين"
                  : previewTarget === "manager"
                  ? "تطبيق المدير"
                  : "مركز المالك"}
              </div>
            </div>
          </div>
          <span
            className="px-2 py-0.5 rounded-full text-[9px] font-black shrink-0"
            style={{ backgroundColor: `${accent}30`, color: "#ffffff" }}
          >
            {variant === "published" ? "المنشور" : "المسودة"}
          </span>
        </div>

        {/* Body */}
        <div className="p-3 space-y-2.5">
          {/* KPI Strip */}
          <div className={`grid ${previewDevice === "desktop" ? "grid-cols-4" : "grid-cols-2"} gap-2`}>
            {[
              { label: "الالتزام", val: "98%" },
              { label: "البلاغات", val: "3" },
              ...(previewDevice === "desktop"
                ? [
                    { label: "الموظفون", val: "12" },
                    { label: "الأقسام", val: String(dynamicModules.length + 12) },
                  ]
                : []),
            ].map((k) => (
              <div
                key={k.label}
                className="p-2 rounded-xl border"
                style={{
                  backgroundColor: isDark ? "#0d2238" : "#ffffff",
                  borderColor: isDark ? "#1c3c5c" : "#dbe7f0",
                }}
              >
                <div className="text-[9px] text-slate-400">{k.label}</div>
                <div className="text-sm font-black mt-0.5" style={{ color: isDark ? "#ffffff" : primary }}>
                  {k.val}
                </div>
              </div>
            ))}
          </div>

          {/* Visible Sections Preview */}
          <div className={`grid ${previewDevice === "desktop" ? "grid-cols-2" : "grid-cols-1"} gap-1.5`}>
            {visibleCards.map((label, idx) => (
              <div
                key={label + idx}
                className="px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2"
                style={{
                  backgroundColor: isDark ? "#0b1f34" : "#ffffff",
                  borderColor: isDark ? "#1a3958" : "#e2ecf4",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-6 h-6 rounded-lg flex items-center justify-center text-white text-[10px] font-black shrink-0"
                    style={{ backgroundColor: idx === 0 ? accent : secondary }}
                  >
                    {idx + 1}
                  </span>
                  <span
                    className="text-[10.5px] font-bold truncate"
                    style={{ color: isDark ? "#f1f5f9" : "#0f172a" }}
                  >
                    {label}
                  </span>
                </div>
                <span className="text-[9px] font-bold" style={{ color: secondary }}>
                  فتح
                </span>
              </div>
            ))}
          </div>

          {/* Primary CTA Preview */}
          <button
            type="button"
            className="w-full py-2 text-[11px] font-black shadow-sm transition-all"
            style={{
              background:
                activeD?.buttonStyle === "gradient"
                  ? `linear-gradient(135deg, ${primary}, ${secondary})`
                  : secondary,
              color: activeD?.buttonTextColor || "#ffffff",
              borderRadius: btnRad,
            }}
          >
            زر الإجراء الرئيسي — معاينة فورية
          </button>
        </div>

        {/* Mobile Bottom Nav Bar */}
        {previewDevice === "mobile" && !isOwnerView && (
          <div
            className="px-3 py-2 flex items-center justify-around text-[9px] text-white/90"
            style={{ backgroundColor: primary }}
          >
            <span className="font-black" style={{ color: accent }}>
              الرئيسية
            </span>
            <span>البلاغات</span>
            <span>الحضور</span>
            <span>الأقسام</span>
          </div>
        )}
      </div>
    );
  };

  if (loading || !studio || !appDesigns || !empDraft || !mgrDraft || !ownerDraft || !welcomeDraft) {
    return (
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-8 text-center space-y-3">
        <RefreshCw className="w-6 h-6 text-[#0891b2] animate-spin mx-auto" />
        <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
          جارٍ تجهيز استديو رَصِين الشامل للتصميم والتحكم بالذكاء الاصطناعي...
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="space-y-4">
      {/* ================================================================= */}
      {/* TOP EXECUTIVE STUDIO CONTROL BAR                                  */}
      {/* ================================================================= */}
      <section className="bg-gradient-to-l from-[#0a2540] via-[#0b2a47] to-[#06182c] border border-cyan-400/35 rounded-2xl p-4 sm:p-5 text-white shadow-lg space-y-3.5">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-bold">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-amber-400 text-slate-950 font-black">
                <Crown className="w-3 h-3" />
                <span>للمالك فقط</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-emerald-200">
                <Bot className="w-3 h-3" />
                <span>ذكاء اصطناعي عربي محلي مجاني 100%</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 font-mono">
                الإصدار المنشور #{studio.publishedVersionNumber}
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-slate-200">
                <ShieldCheck className="w-3 h-3 text-cyan-300" />
                <span>الرابط ثابت لا يتغير + نسخة احتياطية قبل كل نشر</span>
              </span>
            </div>
            <h2 className="text-base sm:text-lg font-black tracking-tight flex items-center gap-2">
              <Wand2 className="w-5 h-5 text-amber-300" />
              <span>RASEEN ULTIMATE DESIGN STUDIO — استديو رَصِين الشامل</span>
            </h2>
            <p className="text-xs text-cyan-100/85">
              تحكم كامل بمظهر التطبيق والصور والخطوط والأقسام وشاشة الترحيب لثلاث واجهات مستقلة (الموظفين · المدير · المالك) دون الحاجة لمبرمج.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCompareMode((v) => !v)}
              className={`h-9 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-colors ${
                compareMode
                  ? "bg-cyan-400 text-slate-950 border-cyan-300"
                  : "bg-white/10 hover:bg-white/15 text-white border-white/20"
              }`}
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>{compareMode ? "إغلاق المقارنة" : "مقارنة القديم بالجديد"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleSaveDraft()}
              disabled={savingDraft}
              className="h-9 px-3.5 rounded-xl bg-white/15 hover:bg-white/20 border border-white/25 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5 text-cyan-300" />
              <span>{savingDraft ? "جارٍ الحفظ..." : "حفظ المسودة"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePublishAll()}
              disabled={publishing}
              className="h-9 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer shadow-md disabled:opacity-60"
            >
              <Rocket className="w-3.5 h-3.5" />
              <span>{publishing ? "جارٍ النشر والنسخ الاحتياطي..." : "اعتماد ونشر بضغطة واحدة"}</span>
            </button>
          </div>
        </div>

        {/* Multi-Tenant Organization Binding & Operation Mode Control Bar */}
        <div className="p-3 rounded-xl bg-white/10 border border-cyan-300/30 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-black text-amber-300 shrink-0">
              <Building2 className="w-4 h-4" />
              <span>الجهة المختارة للتصميم:</span>
            </div>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(e.target.value)}
              className="h-9 px-3 rounded-xl bg-[#06182c] border border-cyan-400/40 text-white text-xs font-black min-w-[210px] cursor-pointer"
            >
              {(organizationsSummary.length > 0
                ? organizationsSummary
                : [
                    {
                      id: selectedOrgId,
                      code: "ORG-001",
                      slug: studio.organizationSlug || "raseen",
                      name: studio.organizationName || "منظومة رَصِين",
                      operationMode,
                      isDefaultRaseen: true,
                    },
                  ]
              ).map((orgItem) => (
                <option key={orgItem.id} value={orgItem.id}>
                  {orgItem.name} ({orgItem.code}) {orgItem.isDefaultRaseen ? "— الأساسية" : ""}
                </option>
              ))}
            </select>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 text-[10.5px] font-bold">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>عزل كامل: التعديل يخص هذه الجهة فقط ولا يؤثر على غيرها</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#06182c]/90 border border-white/15">
              {(
                [
                  { id: "unified" as const, label: "موحد فقط" },
                  { id: "standalone" as const, label: "مستقل فقط" },
                  { id: "both" as const, label: "موحد + مستقل" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={savingOpMode}
                  onClick={() => void handleSwitchOrgOperationMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black cursor-pointer transition-colors ${
                    operationMode === m.id
                      ? "bg-cyan-400 text-slate-950"
                      : "text-cyan-100 hover:bg-white/10"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {(operationMode === "standalone" || operationMode === "both") && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopyStandaloneUrl()}
                  className="h-8 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                  title="نسخ رابط التطبيق المستقل للجهة"
                >
                  {copiedStandalone ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>رابط مستقل</span>
                </button>
                <a
                  href={standaloneOrgUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="h-8 w-8 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center"
                  title="فتح تطبيق الجهة المستقل في نافذة جديدة"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>
        </div>

        {/* Workspace Navigation Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-white/10">
          {[
            { id: "ai_assistant" as const, label: "مساعد التصميم الذكي AI (مجاني)", icon: Sparkles },
            { id: "appearance_templates" as const, label: "المظهر والقوالب والواجهات", icon: Palette },
            { id: "media_library" as const, label: `مكتبة الصور والخلفيات (${studio.mediaAssets.length})`, icon: ImageIcon },
            { id: "smart_sections" as const, label: `استديو الأقسام الذكي (${dynamicModules.length})`, icon: LayoutGrid },
            { id: "welcome_screen" as const, label: "شاشة الترحيب والدخول", icon: Play },
            { id: "versions_compare" as const, label: `النسخ والاستعادة (${studio.savedVersions.length})`, icon: History },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = workspaceTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setWorkspaceTab(tab.id)}
                className={`h-9 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? "bg-white text-[#0a2540] shadow-sm"
                    : "bg-white/10 text-cyan-100 hover:bg-white/15"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? "text-[#0891b2]" : "text-amber-300"}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* MAIN 2-COLUMN WORKSPACE: CONTROLS (LEFT) + LIVE PREVIEW (RIGHT)   */}
      {/* ================================================================= */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Controls Column */}
        <div className="xl:col-span-7 space-y-4">
          {/* TAB 1: FREE LOCAL ARABIC AI DESIGN ASSISTANT */}
          {workspaceTab === "ai_assistant" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cadce9] dark:border-[#184468] pb-3">
                <div>
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Bot className="w-4 h-4 text-[#0891b2]" />
                    <span>مساعد التصميم الذكي باللغة العربية (مجاني ومحلي بالكامل)</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    اكتب أمرك بالعربية ليعرض لك المساعد خطة التعديلات المقترحة قبل الاعتماد — لا يُنشر أي تغيير إلا بموافقتك.
                  </p>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 font-bold text-[10.5px]">
                  مجاني 0$ · بدون API مدفوع
                </span>
              </div>

              {/* Arabic Prompt Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleAiPropose();
                }}
                className="space-y-2.5"
              >
                <textarea
                  rows={3}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="مثال: غير ألوان تطبيق الموظفين إلى الكحلي والفيروزي وأضف صورة ترحيبية واجعل قسم البلاغات في أعلى الصفحة..."
                  className="w-full p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-[#0891b2] leading-relaxed"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                    يدعم الأوامر المركبة: الألوان + الواجهات + شاشة الترحيب + إنشاء الأقسام + الترتيب + الأيقونات.
                  </span>
                  <button
                    type="submit"
                    disabled={aiLoading}
                    className="h-10 px-5 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white border border-cyan-400/35 font-black flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <Send className="w-3.5 h-3.5 text-amber-300" />
                    <span>{aiLoading ? "جارٍ تحليل الأمر..." : "توليد خطة التعديل للمعاينة"}</span>
                  </button>
                </div>
              </form>

              {/* Quick Arabic Command Chips */}
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">أوامر سريعة جاهزة للتجربة:</div>
                <div className="flex flex-wrap gap-1.5">
                  {AI_QUICK_COMMANDS.map((cmd) => (
                    <button
                      key={cmd}
                      type="button"
                      onClick={() => void handleAiPropose(cmd)}
                      disabled={aiLoading}
                      className="px-2.5 py-1.5 rounded-xl bg-[#f1f8fc] hover:bg-[#dff1fa] dark:bg-[#06182c] dark:hover:bg-[#0d2d4d] border border-[#cadce9] dark:border-[#184468] text-[#0a2540] dark:text-cyan-200 text-[11px] font-bold cursor-pointer transition-colors"
                    >
                      {cmd}
                    </button>
                  ))}
                </div>
              </div>

              {/* Pending Proposal Review & Owner Approval Gate */}
              {activeProposal && (
                <div className="p-4 rounded-2xl bg-gradient-to-l from-[#0a2540] to-[#06182c] border-2 border-amber-400/70 text-white space-y-3 shadow-md">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="text-[10.5px] font-bold text-amber-300">{activeProposal.engineLabel}</div>
                      <h4 className="text-sm font-black">معاينة التعديلات المقترحة قبل الاعتماد</h4>
                      <p className="text-[11px] text-cyan-100/90">الأمر: «{activeProposal.prompt}»</p>
                    </div>
                    <span className="px-2 py-0.5 rounded-md bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[10px] font-bold shrink-0">
                      بانتظار موافقة المالك
                    </span>
                  </div>

                  <div className="space-y-2">
                    {activeProposal.changes.map((chg) => (
                      <div
                        key={chg.id}
                        className="p-2.5 rounded-xl bg-white/10 border border-white/15 space-y-1 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-black text-white">{chg.title}</span>
                          <span className="px-2 py-0.5 rounded bg-cyan-500/25 text-cyan-200 text-[10px] font-bold">
                            {chg.targetLabel}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10.5px]">
                          <div className="text-slate-300">السابق: {chg.beforeValue}</div>
                          <div className="text-emerald-300 font-bold">المقترح: {chg.afterValue}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      disabled={applyingAiId === activeProposal.id}
                      onClick={() => void handleAiDecision(activeProposal.id, "draft")}
                      className="h-9 px-3.5 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>تطبيق كمسودة للمعاينة</span>
                    </button>
                    <button
                      type="button"
                      disabled={applyingAiId === activeProposal.id}
                      onClick={() => void handleAiDecision(activeProposal.id, "publish")}
                      className="h-9 px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      <Rocket className="w-3.5 h-3.5" />
                      <span>اعتماد ونشر مباشر (مع نسخة احتياطية)</span>
                    </button>
                    <button
                      type="button"
                      disabled={applyingAiId === activeProposal.id}
                      onClick={() => void handleAiDecision(activeProposal.id, "reject")}
                      className="h-9 px-3 rounded-xl bg-white/10 hover:bg-rose-500/30 border border-white/20 text-white font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Recent AI Proposals Log */}
              {studio.aiProposals.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                  <div className="font-bold text-slate-700 dark:text-slate-200">سجل أوامر المساعد الذكي الأخيرة</div>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {studio.aiProposals.slice(0, 6).map((p) => (
                      <div
                        key={p.id}
                        className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-[#0a2540] dark:text-white truncate">{p.prompt}</div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400">
                            {p.changes.length} تعديل • {formatArTime(p.createdAt)}
                          </div>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                            p.status === "published"
                              ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                              : p.status === "applied_draft"
                              ? "bg-cyan-100 text-cyan-800 dark:bg-cyan-950 dark:text-cyan-300"
                              : p.status === "rejected"
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          }`}
                        >
                          {p.status === "published"
                            ? "منشور"
                            : p.status === "applied_draft"
                            ? "في المسودة"
                            : p.status === "rejected"
                            ? "مرفوض"
                            : "بانتظار القرار"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: FULL APPEARANCE, TEMPLATES & 3 INDEPENDENT USER INTERFACES */}
          {workspaceTab === "appearance_templates" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
              {/* Target Interface Selector */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cadce9] dark:border-[#184468] pb-3">
                <div className="font-black text-sm text-[#0a2540] dark:text-white flex items-center gap-2">
                  <Palette className="w-4 h-4 text-[#0891b2]" />
                  <span>استديو واجهات المستخدمين المستقلة</span>
                </div>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#eef6fa] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                  {[
                    { id: "employee" as const, label: "تطبيق الموظفين" },
                    { id: "manager" as const, label: "تطبيق المدير" },
                    { id: "owner" as const, label: "مركز المالك" },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setTargetTab(t.id);
                        setPreviewTarget(t.id);
                      }}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer transition-colors ${
                        targetTab === t.id
                          ? "bg-[#0a2540] text-white"
                          : "text-slate-600 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-[#0c2947]"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ready Professional Templates */}
              <div className="space-y-2">
                <div className="font-bold text-slate-700 dark:text-slate-200">قوالب احترافية جاهزة للتعديل (أو البناء من الصفر):</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {PRO_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplateToActiveTarget(tpl)}
                      className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-right space-y-1.5 cursor-pointer transition-all"
                    >
                      <div className="flex items-center gap-1.5">
                        {tpl.swatch.map((hex) => (
                          <span
                            key={hex}
                            className="w-4 h-4 rounded-full border border-white/40 shadow-xs"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div className="font-black text-[#0a2540] dark:text-white text-[11.5px]">{tpl.name}</div>
                      <div className="text-[10px] text-slate-500 dark:text-slate-400">{tpl.tagline}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Independent Controls for Owner Center OR Employee/Manager */}
              {targetTab === "owner" ? (
                <div className="space-y-3 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      { label: "اللون الأساسي", key: "primaryColor" as const },
                      { label: "اللون الثانوي", key: "secondaryColor" as const },
                      { label: "لون التمييز", key: "accentColor" as const },
                    ].map((c) => (
                      <label
                        key={c.key}
                        className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-slate-700 dark:text-slate-200">{c.label}</span>
                        <input
                          type="color"
                          value={ownerDraft[c.key]}
                          onChange={(e) => setOwnerDraft({ ...ownerDraft, [c.key]: e.target.value })}
                          className="w-8 h-8 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </label>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">عنوان ترويسة مركز المالك</label>
                      <input
                        type="text"
                        value={ownerDraft.customHeaderTitle}
                        onChange={(e) => setOwnerDraft({ ...ownerDraft, customHeaderTitle: e.target.value })}
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">الخط العربي</label>
                      <select
                        value={ownerDraft.fontFamily}
                        onChange={(e) => setOwnerDraft({ ...ownerDraft, fontFamily: e.target.value as AppDesignFontFamily })}
                        className="w-full h-10 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        {FONT_FAMILIES.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">أسلوب البطاقات</label>
                      <select
                        value={ownerDraft.cardStyle}
                        onChange={(e) =>
                          setOwnerDraft({ ...ownerDraft, cardStyle: e.target.value as OwnerCenterThemeConfig["cardStyle"] })
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="elevated">بارز (Elevated)</option>
                        <option value="bordered">محدد (Bordered)</option>
                        <option value="flat">مسطح (Flat)</option>
                        <option value="glass">زجاجي (Glass)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">حجم الخط</label>
                      <select
                        value={ownerDraft.fontScale}
                        onChange={(e) =>
                          setOwnerDraft({ ...ownerDraft, fontScale: e.target.value as OwnerCenterThemeConfig["fontScale"] })
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="compact">مضغوط</option>
                        <option value="normal">قياسي</option>
                        <option value="large">كبير وواضح</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">حواف الأزرار</label>
                      <select
                        value={ownerDraft.buttonRadius}
                        onChange={(e) =>
                          setOwnerDraft({ ...ownerDraft, buttonRadius: e.target.value as AppDesignButtonRadius })
                        }
                        className="w-full h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="sm">حادة</option>
                        <option value="md">متوسطة</option>
                        <option value="lg">مرنة</option>
                        <option value="full">دائرية كاملة</option>
                      </select>
                    </div>
                  </div>
                </div>
              ) : activeEditableAppDesign ? (
                <div className="space-y-4 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                  {/* Colors */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {[
                      { label: "الأساسي", key: "primaryColor" as const },
                      { label: "الثانوي", key: "secondaryColor" as const },
                      { label: "التمييز", key: "accentColor" as const },
                      { label: "خلفية فاتحة", key: "canvasBgLight" as const },
                      { label: "خلفية داكنة", key: "canvasBgDark" as const },
                      { label: "لون الأزرار", key: "buttonBgColor" as const },
                    ].map((c) => (
                      <label
                        key={c.key}
                        className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-slate-700 dark:text-slate-200 text-[11px]">{c.label}</span>
                        <input
                          type="color"
                          value={activeEditableAppDesign[c.key] || "#0a2540"}
                          onChange={(e) => updateActiveAppDesign({ [c.key]: e.target.value })}
                          className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                        />
                      </label>
                    ))}
                  </div>

                  {/* App Name, Fonts, Icons & Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">اسم التطبيق الظاهر</label>
                      <input
                        type="text"
                        value={activeEditableAppDesign.appName || ""}
                        onChange={(e) => updateActiveAppDesign({ appName: e.target.value })}
                        className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">الخط العربي</label>
                      <select
                        value={activeEditableAppDesign.fontFamily}
                        onChange={(e) => updateActiveAppDesign({ fontFamily: e.target.value as AppDesignFontFamily })}
                        className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        {FONT_FAMILIES.map((f) => (
                          <option key={f} value={f}>{f}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">نمط الأزرار</label>
                      <select
                        value={activeEditableAppDesign.buttonStyle}
                        onChange={(e) => updateActiveAppDesign({ buttonStyle: e.target.value as AppDesignButtonStyle })}
                        className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="solid">ثابت</option>
                        <option value="gradient">متدرج</option>
                        <option value="soft">ناعم</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">حواف الأزرار</label>
                      <select
                        value={activeEditableAppDesign.buttonRadius}
                        onChange={(e) => updateActiveAppDesign({ buttonRadius: e.target.value as AppDesignButtonRadius })}
                        className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="sm">حادة</option>
                        <option value="md">متوسطة</option>
                        <option value="lg">مرنة</option>
                        <option value="full">دائرية</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">نمط الأيقونات</label>
                      <select
                        value={activeEditableAppDesign.iconStyle}
                        onChange={(e) => updateActiveAppDesign({ iconStyle: e.target.value as AppDesignIconStyle })}
                        className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="duotone">ثنائي اللون</option>
                        <option value="filled">ممتلئ</option>
                        <option value="outline">خطي</option>
                        <option value="rounded">دائري</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">أسلوب الخلفية</label>
                      <select
                        value={activeEditableAppDesign.backgroundStyle}
                        onChange={(e) => updateActiveAppDesign({ backgroundStyle: e.target.value as AppDesignBackgroundStyle })}
                        className="w-full h-9 px-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        <option value="solid">موحد</option>
                        <option value="soft_gradient">تدرج ناعم</option>
                        <option value="mesh">شبكي عصري</option>
                        <option value="minimal">هادئ</option>
                      </select>
                    </div>
                  </div>

                  {/* Section Order & Visibility for this target */}
                  <div className="space-y-2 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                    <div className="font-bold text-[#0a2540] dark:text-cyan-200">
                      ترتيب وإظهار/إخفاء أقسام {targetTab === "manager" ? "تطبيق المدير" : "تطبيق الموظفين"} (محمية من الحذف)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto">
                      {CORE_SECTION_CATALOG.map((sec) => {
                        const isHidden = (activeEditableAppDesign.hiddenTabs || []).includes(sec.key);
                        return (
                          <div
                            key={sec.key}
                            className="px-2.5 py-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                              <span className={`truncate font-bold ${isHidden ? "line-through text-slate-400" : "text-slate-800 dark:text-slate-100"}`}>
                                {sec.label}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => moveCoreOrderInTarget(sec.key, -1)}
                                title="رفع للأعلى"
                                className="p-1 rounded bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] cursor-pointer"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveCoreOrderInTarget(sec.key, 1)}
                                title="إنزال للأسفل"
                                className="p-1 rounded bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] cursor-pointer"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleCoreHiddenInTarget(sec.key)}
                                title={isHidden ? "إظهار" : "إخفاء"}
                                className={`p-1 rounded border cursor-pointer ${
                                  isHidden
                                    ? "bg-rose-50 border-rose-200 text-rose-600"
                                    : "bg-emerald-50 border-emerald-200 text-emerald-700"
                                }`}
                              >
                                {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* TAB 3: MEDIA LIBRARY (IMAGES, LOGOS, BACKGROUNDS, PDFs) */}
          {workspaceTab === "media_library" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
              <div className="border-b border-[#cadce9] dark:border-[#184468] pb-3">
                <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#0891b2]" />
                  <span>مكتبة الصور والشعارات والخلفيات والملفات</span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  ارفع صور التطبيق والشعارات والخلفيات واستبدلها أو عيّنها مباشرة لأي واجهة بضغطة واحدة.
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#f7fbfe] dark:bg-[#06182c] border border-dashed border-[#0891b2]/50 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">اسم الصورة / الملف</label>
                  <input
                    type="text"
                    value={mediaName}
                    onChange={(e) => setMediaName(e.target.value)}
                    placeholder="مثال: شعار الإدارة الجديد"
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">التصنيف</label>
                  <select
                    value={mediaCategory}
                    onChange={(e) => setMediaCategory(e.target.value as StudioMediaCategory)}
                    className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  >
                    <option value="logo">شعار رسمي</option>
                    <option value="background">خلفية تطبيق</option>
                    <option value="welcome">صورة شاشة ترحيب</option>
                    <option value="hero">صورة مبنى / رئيسية</option>
                    <option value="section_icon">أيقونة / رسمة قسم</option>
                    <option value="document">مستند PDF</option>
                  </select>
                </div>
                <div>
                  <input
                    ref={mediaInputRef}
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleMediaFileSelected}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={uploadingMedia}
                    onClick={() => mediaInputRef.current?.click()}
                    className="w-full h-9 px-3 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingMedia ? "جارٍ الرفع..." : "اختيار ورفع ملف"}</span>
                  </button>
                </div>
              </div>

              {studio.mediaAssets.length === 0 ? (
                <div className="p-6 text-center text-slate-500 dark:text-slate-400">
                  لم تُرفع صور بعد — ارفع شعارك أو خلفية شاشة الترحيب للبدء.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto">
                  {studio.mediaAssets.map((asset) => (
                    <div
                      key={asset.id}
                      className="rounded-xl border border-[#cadce9] dark:border-[#184468] bg-[#f7fbfe] dark:bg-[#06182c] overflow-hidden flex flex-col"
                    >
                      <div className="h-28 bg-slate-900/10 dark:bg-black/30 flex items-center justify-center overflow-hidden">
                        {asset.mimeType.startsWith("image/") ? (
                          <img src={asset.dataUrl} alt={asset.name} className="w-full h-full object-cover" />
                        ) : (
                          <FileText className="w-8 h-8 text-[#0891b2]" />
                        )}
                      </div>
                      <div className="p-2.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#0a2540] dark:text-white truncate">{asset.name}</span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteMedia(asset.id)}
                            className="p-1 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {asset.mimeType.startsWith("image/") && (
                          <div className="flex flex-wrap gap-1">
                            {[
                              { slot: "org_logo" as const, label: "شعار الجهة بالكامل" },
                              { slot: "login_bg" as const, label: "خلفية الدخول" },
                              { slot: "emp_logo" as const, label: "شعار الموظف" },
                              { slot: "mgr_logo" as const, label: "شعار المدير" },
                              { slot: "welcome_bg" as const, label: "خلفية الترحيب" },
                              { slot: "welcome_logo" as const, label: "شعار الترحيب" },
                              { slot: "owner_logo" as const, label: "شعار المالك" },
                            ].map((btn) => (
                              <button
                                key={btn.slot}
                                type="button"
                                onClick={() => handleAssignMedia(asset.dataUrl, btn.slot)}
                                className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] hover:border-[#0891b2] text-[10px] font-bold text-[#0a2540] dark:text-cyan-200 cursor-pointer"
                              >
                                {btn.label}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: SMART SECTION STUDIO */}
          {workspaceTab === "smart_sections" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-2 border-b border-[#cadce9] dark:border-[#184468] pb-3">
                <div>
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <FolderPlus className="w-4 h-4 text-[#0891b2]" />
                    <span>استديو الأقسام الذكي — إنشاء وإدارة الأقسام والنماذج والوسائط</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    أنشئ أي قسم أو إدارة جديدة مع الحقول والقوائم الفرعية والملفات وربطها بالإشعارات والموافقات والتقارير.
                  </p>
                </div>
                <span className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 font-bold text-[10px]">
                  الأقسام الأساسية محمية من الحذف ({protectedCoreKeys.length})
                </span>
              </div>

              <form onSubmit={handleSaveSmartSection} className="space-y-3 p-3.5 rounded-2xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                <div className="font-black text-[#0a2540] dark:text-white">
                  {editingModuleId ? "تعديل قسم مخصص" : "إنشاء قسم / إدارة جديدة بالكامل"}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold mb-1">اسم القسم الجديد *</label>
                    <input
                      type="text"
                      required
                      value={secTitle}
                      onChange={(e) => setSecTitle(e.target.value)}
                      placeholder="مثال: إدارة الصيانة والتشغيل"
                      className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block font-bold mb-1">الأيقونة</label>
                      <select
                        value={secIcon}
                        onChange={(e) => setSecIcon(e.target.value as DynamicModuleIcon)}
                        className="w-full h-9 px-2 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                      >
                        {SECTION_ICONS.map((ic) => (
                          <option key={ic} value={ic}>{ic}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold mb-1">لون القسم</label>
                      <input
                        type="color"
                        value={secColor}
                        onChange={(e) => setSecColor(e.target.value)}
                        className="w-full h-9 rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#081d33] cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block font-bold mb-1">وصف القسم ومهامه</label>
                  <textarea
                    rows={2}
                    value={secDesc}
                    onChange={(e) => setSecDesc(e.target.value)}
                    placeholder="وصف واضح يظهر للمستخدمين داخل القسم..."
                    className="w-full p-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold mb-1">نطاق النشر والظهور</label>
                    <select
                      value={secTargetApps}
                      onChange={(e) => setSecTargetApps(e.target.value as "both" | "employee" | "manager")}
                      className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="both">تطبيق الموظفين + تطبيق المدير</option>
                      <option value="employee">تطبيق الموظفين فقط</option>
                      <option value="manager">تطبيق المدير فقط</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold mb-1">المجموعة في القائمة</label>
                    <select
                      value={secPlacement}
                      onChange={(e) => setSecPlacement(e.target.value as DynamicSidebarPlacement)}
                      className="w-full h-9 px-2.5 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
                    >
                      <option value="operations">التشغيل والحضور</option>
                      <option value="safety">الأمن والسلامة</option>
                      <option value="leadership">القيادة والإدارة</option>
                      <option value="intelligence">التطوير والذكاء</option>
                      <option value="custom">الأقسام المخصصة</option>
                    </select>
                  </div>
                </div>

                {/* System Links */}
                <div className="flex flex-wrap gap-3 pt-1">
                  {[
                    { label: "ربط بالإشعارات الفورية", val: secLinkNotif, set: setSecLinkNotif },
                    { label: "ربط بالطلبات والموافقات", val: secLinkApprovals, set: setSecLinkApprovals },
                    { label: "ربط بالتقارير والتصدير", val: secLinkReports, set: setSecLinkReports },
                  ].map((item) => (
                    <label key={item.label} className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={item.val}
                        onChange={(e) => item.set(e.target.checked)}
                        className="accent-[#0891b2]"
                      />
                      <span>{item.label}</span>
                    </label>
                  ))}
                </div>

                {/* Fields Builder */}
                <div className="space-y-1.5 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">حقول النموذج داخل القسم ({secFields.length})</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSecFields((prev) => [
                          ...prev,
                          {
                            id: `f-${Date.now()}`,
                            key: `field_${prev.length + 1}`,
                            label: `حقل جديد ${prev.length + 1}`,
                            type: "text",
                            required: false,
                          },
                        ])
                      }
                      className="px-2 py-1 rounded-lg bg-[#0891b2] text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>إضافة حقل</span>
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {secFields.map((fld, idx) => (
                      <div key={fld.id} className="grid grid-cols-12 gap-1.5 items-center">
                        <input
                          type="text"
                          value={fld.label}
                          onChange={(e) =>
                            setSecFields((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                            )
                          }
                          className="col-span-6 h-8 px-2 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]"
                        />
                        <select
                          value={fld.type}
                          onChange={(e) =>
                            setSecFields((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, type: e.target.value as DynamicFieldType } : x))
                            )
                          }
                          className="col-span-4 h-8 px-1.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]"
                        >
                          <option value="text">نص قصير</option>
                          <option value="textarea">نص طويل</option>
                          <option value="number">رقم</option>
                          <option value="date">تاريخ</option>
                          <option value="select">قائمة اختيار</option>
                          <option value="checkbox">خيار تحقق</option>
                          <option value="image">صورة / ملف</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setSecFields((prev) => prev.filter((_, i) => i !== idx))}
                          className="col-span-2 h-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sub-Sections & Attachments */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                  <div className="space-y-1.5">
                    <div className="font-bold">الأقسام الفرعية داخل القسم ({secSubSections.length})</div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newSubTitle}
                        onChange={(e) => setNewSubTitle(e.target.value)}
                        placeholder="اسم القسم الفرعي..."
                        className="flex-1 h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newSubTitle.trim()) return;
                          setSecSubSections((prev) => [
                            ...prev,
                            {
                              id: `sub-${Date.now()}`,
                              title: newSubTitle.trim(),
                              description: "",
                              targetRole: "both",
                              enabled: true,
                            },
                          ]);
                          setNewSubTitle("");
                        }}
                        className="h-8 px-2.5 rounded-lg bg-[#0a2540] text-white font-bold cursor-pointer"
                      >
                        إضافة
                      </button>
                    </div>
                    {secSubSections.map((sub) => (
                      <div
                        key={sub.id}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between text-[11px]"
                      >
                        <span>{sub.title}</span>
                        <button
                          type="button"
                          onClick={() => setSecSubSections((p) => p.filter((x) => x.id !== sub.id))}
                          className="text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5">
                    <div className="font-bold">مرفقات القسم (PDF / صور / فيديو) ({secAttachments.length})</div>
                    <label className="h-8 px-3 rounded-lg bg-white dark:bg-[#081d33] border border-dashed border-[#0891b2] text-[#0891b2] font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>إرفاق PDF أو صورة أو فيديو</span>
                      <input
                        type="file"
                        accept="image/*,application/pdf,video/*"
                        onChange={handleSectionAttachmentUpload}
                        className="hidden"
                      />
                    </label>
                    {secAttachments.map((att) => (
                      <div
                        key={att.id}
                        className="px-2 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between text-[11px]"
                      >
                        <span className="truncate">{att.name} ({att.kind.toUpperCase()})</span>
                        <button
                          type="button"
                          onClick={() => setSecAttachments((p) => p.filter((x) => x.id !== att.id))}
                          className="text-rose-500 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Specific Users Access Selector */}
                {usersSummary.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                    <div className="font-bold">
                      تحديد مستخدمين معينين لمشاهدة القسم (اتركه فارغاً للسماح للجميع ضمن نطاق النشر):
                    </div>
                    <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                      {usersSummary
                        .filter((u) => u.role !== "owner")
                        .map((u) => {
                          const selected = secAllowedUsers.includes(u.id);
                          return (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() =>
                                setSecAllowedUsers((prev) =>
                                  selected ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                )
                              }
                              className={`px-2 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                                selected
                                  ? "bg-[#0891b2] text-white border-[#0891b2]"
                                  : "bg-white dark:bg-[#081d33] border-[#cadce9] dark:border-[#184468]"
                              }`}
                            >
                              {u.name} ({u.role === "manager" ? "مدير" : "موظف"})
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingSection}
                    className="h-10 px-4 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white font-black flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {savingSection
                        ? "جارٍ الحفظ والنشر..."
                        : editingModuleId
                        ? "حفظ تعديلات القسم"
                        : "إنشاء ونشر القسم الجديد"}
                    </span>
                  </button>
                  {editingModuleId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingModuleId(null);
                        setSecTitle("");
                        setSecDesc("");
                      }}
                      className="h-10 px-3 rounded-xl border border-[#cadce9] dark:border-[#184468] font-bold cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>
              </form>

              {/* Existing Custom Sections List */}
              <div className="space-y-2">
                <div className="font-bold text-[#0a2540] dark:text-white">
                  الأقسام المخصصة المُنشأة ({dynamicModules.length})
                </div>
                {dynamicModules.length === 0 ? (
                  <div className="p-4 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] text-center text-slate-500">
                    لا توجد أقسام مخصصة بعد — يمكنك إنشاؤها من النموذج أعلاه أو بأمر مباشر للمساعد الذكي.
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-56 overflow-y-auto">
                    {dynamicModules.map((mod) => (
                      <div
                        key={mod.id}
                        className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-black text-[#0a2540] dark:text-white truncate">{mod.title}</div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                            {mod.targetApps === "both"
                              ? "الموظفون + المدير"
                              : mod.targetApps === "employee"
                              ? "تطبيق الموظفين"
                              : "تطبيق المدير"}{" "}
                            • {mod.fields?.length || 0} حقول • {mod.enabled ? "منشور" : "متوقف"}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingModuleId(mod.id);
                              setSecTitle(mod.title);
                              setSecDesc(mod.description || "");
                              setSecIcon(mod.icon || "Layers");
                              setSecTargetApps(mod.targetApps || "both");
                              setSecPlacement(mod.sidebarPlacement || "operations");
                            }}
                            className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-bold text-[10.5px] cursor-pointer"
                          >
                            تعديل
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomSection(mod)}
                            className="p-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 cursor-pointer"
                            title="حذف القسم المخصص"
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
          )}

          {/* TAB 5: WELCOME & SPLASH SCREEN STUDIO */}
          {workspaceTab === "welcome_screen" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cadce9] dark:border-[#184468] pb-3">
                <div>
                  <h3 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-2">
                    <Play className="w-4 h-4 text-[#0891b2]" />
                    <span>استديو شاشة الترحيب والدخول التفاعلية</span>
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    شاشة ترحيب احترافية تظهر عند فتح التطبيق برسالة شخصية وترحيب مخصص للموظف والمدير ومدة ظهور قابلة للتحكم.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveWelcomeTestOpen(true)}
                  className="h-9 px-3.5 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-black flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-amber-300" />
                  <span>تجربة شاشة الترحيب الآن</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                <label className="inline-flex items-center gap-2 font-black text-[#0a2540] dark:text-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={welcomeDraft.enabled}
                    onChange={(e) => {
                      setWelcomeDraft({ ...welcomeDraft, enabled: e.target.checked });
                      setPreviewTarget("welcome");
                    }}
                    className="w-4 h-4 accent-[#0891b2]"
                  />
                  <span>تفعيل شاشة الترحيب عند فتح التطبيق</span>
                </label>

                <label className="inline-flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={welcomeDraft.showSkipButton}
                    onChange={(e) => setWelcomeDraft({ ...welcomeDraft, showSkipButton: e.target.checked })}
                    className="accent-[#0891b2]"
                  />
                  <span>إظهار زر تخطي</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">العنوان الترحيبي الرئيسي</label>
                  <input
                    type="text"
                    value={welcomeDraft.title}
                    onChange={(e) => {
                      setWelcomeDraft({ ...welcomeDraft, title: e.target.value });
                      setPreviewTarget("welcome");
                    }}
                    className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">العنوان الفرعي / الشعار النصي</label>
                  <input
                    type="text"
                    value={welcomeDraft.subtitle}
                    onChange={(e) => setWelcomeDraft({ ...welcomeDraft, subtitle: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">رسالة الترحيب الشخصية</label>
                <textarea
                  rows={2}
                  value={welcomeDraft.personalMessage}
                  onChange={(e) => {
                    setWelcomeDraft({ ...welcomeDraft, personalMessage: e.target.value });
                    setPreviewTarget("welcome");
                  }}
                  className="w-full p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold mb-1">عبارة الترحيب للموظف</label>
                  <input
                    type="text"
                    value={welcomeDraft.employeeGreeting}
                    onChange={(e) => setWelcomeDraft({ ...welcomeDraft, employeeGreeting: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">عبارة الترحيب للمدير</label>
                  <input
                    type="text"
                    value={welcomeDraft.managerGreeting}
                    onChange={(e) => setWelcomeDraft({ ...welcomeDraft, managerGreeting: e.target.value })}
                    className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold mb-1">مدة الظهور: {welcomeDraft.durationSeconds} ثوانٍ</label>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    value={welcomeDraft.durationSeconds}
                    onChange={(e) => setWelcomeDraft({ ...welcomeDraft, durationSeconds: Number(e.target.value) })}
                    className="w-full accent-[#0891b2]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">الحركة والرسوم</label>
                  <select
                    value={welcomeDraft.animationPreset}
                    onChange={(e) =>
                      setWelcomeDraft({ ...welcomeDraft, animationPreset: e.target.value as WelcomeAnimationPreset })
                    }
                    className="w-full h-9 px-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                  >
                    <option value="zoom_glow">توهج وتكبير ناعم</option>
                    <option value="slide_up">انزلاق للأعلى</option>
                    <option value="pulse_shield">نبض الدرع الرسمي</option>
                    <option value="fade">تلاشي هادئ</option>
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <label className="flex-1">
                    <span className="block font-bold mb-1">الأساسي</span>
                    <input
                      type="color"
                      value={welcomeDraft.primaryColor}
                      onChange={(e) => setWelcomeDraft({ ...welcomeDraft, primaryColor: e.target.value })}
                      className="w-full h-9 rounded-lg cursor-pointer"
                    />
                  </label>
                  <label className="flex-1">
                    <span className="block font-bold mb-1">التمييز</span>
                    <input
                      type="color"
                      value={welcomeDraft.accentColor}
                      onChange={(e) => setWelcomeDraft({ ...welcomeDraft, accentColor: e.target.value })}
                      className="w-full h-9 rounded-lg cursor-pointer"
                    />
                  </label>
                </div>
              </div>

              {/* Organization Identity & Login Screen Studio (Per-Org Isolated) */}
              {identityDraft && loginDraft && (
                <div className="pt-4 mt-2 border-t-2 border-[#cadce9] dark:border-[#184468] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                        <Globe className="w-4 h-4 text-[#0891b2]" />
                        <span>هوية الجهة وشاشة تسجيل الدخول ({selectedOrgInfo?.name || studio.organizationName})</span>
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        تظهر هذه الهوية وشاشة الدخول في كلٍ من التطبيق الموحد والتطبيق المستقل الخاص بهذه الجهة فقط.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewTarget("login")}
                      className="h-8 px-3 rounded-lg bg-[#0891b2] text-white text-[11px] font-bold cursor-pointer"
                    >
                      معاينة شاشة الدخول
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-bold mb-1">اسم الجهة الرسمي</label>
                      <input
                        type="text"
                        value={identityDraft.organizationName || ""}
                        onChange={(e) => {
                          setIdentityDraft({ ...identityDraft, organizationName: e.target.value });
                          setPreviewTarget("login");
                        }}
                        className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">الاسم الفرعي / الإنجليزي</label>
                      <input
                        type="text"
                        value={identityDraft.organizationSubtitle || ""}
                        onChange={(e) => {
                          setIdentityDraft({ ...identityDraft, organizationSubtitle: e.target.value });
                          setPreviewTarget("login");
                        }}
                        className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">عنوان الترحيب في شاشة تسجيل الدخول</label>
                      <input
                        type="text"
                        value={loginDraft.loginWelcomeTitle || ""}
                        onChange={(e) => {
                          setLoginDraft({ ...loginDraft, loginWelcomeTitle: e.target.value });
                          setPreviewTarget("login");
                        }}
                        placeholder="مثال: بوابة الأمن والسلامة"
                        className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                      />
                    </div>
                    <div>
                      <label className="block font-bold mb-1">العبارة التعريفية بشاشة الدخول</label>
                      <input
                        type="text"
                        value={loginDraft.loginWelcomeSubtitle || ""}
                        onChange={(e) => {
                          setLoginDraft({ ...loginDraft, loginWelcomeSubtitle: e.target.value });
                          setPreviewTarget("login");
                        }}
                        placeholder="مثال: أهلاً بك في البوابة الذكية"
                        className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <label className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px]">أساسي الدخول</span>
                      <input
                        type="color"
                        value={loginDraft.primaryColor || "#0a2540"}
                        onChange={(e) => {
                          setLoginDraft({ ...loginDraft, primaryColor: e.target.value });
                          setPreviewTarget("login");
                        }}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </label>
                    <label className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px]">ثانوي الدخول</span>
                      <input
                        type="color"
                        value={loginDraft.secondaryColor || "#0891b2"}
                        onChange={(e) => {
                          setLoginDraft({ ...loginDraft, secondaryColor: e.target.value });
                          setPreviewTarget("login");
                        }}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </label>
                    <label className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex items-center justify-between gap-2">
                      <span className="font-bold text-[11px]">تمييز الدخول</span>
                      <input
                        type="color"
                        value={loginDraft.accentColor || "#22d3ee"}
                        onChange={(e) => {
                          setLoginDraft({ ...loginDraft, accentColor: e.target.value });
                          setPreviewTarget("login");
                        }}
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent"
                      />
                    </label>
                    <div className="p-2 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                      <div className="font-bold text-[10.5px] mb-0.5">تعتيم الخلفية: {loginDraft.loginOverlayOpacity ?? 62}%</div>
                      <input
                        type="range"
                        min={15}
                        max={90}
                        value={loginDraft.loginOverlayOpacity ?? 62}
                        onChange={(e) => {
                          setLoginDraft({ ...loginDraft, loginOverlayOpacity: Number(e.target.value) });
                          setPreviewTarget("login");
                        }}
                        className="w-full accent-[#0891b2]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 6: VERSIONS, BEFORE/AFTER DIFF, ROLLBACK & AUDIT LOG */}
          {workspaceTab === "versions_compare" && (
            <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 sm:p-5 space-y-4 text-xs">
              {/* Save New Design Version */}
              <form
                onSubmit={handleSaveVersion}
                className="p-3.5 rounded-2xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] grid grid-cols-1 sm:grid-cols-3 gap-2 items-end"
              >
                <div>
                  <label className="block font-bold mb-1">اسم نسخة التصميم الجديدة</label>
                  <input
                    type="text"
                    value={versionLabel}
                    onChange={(e) => setVersionLabel(e.target.value)}
                    placeholder="مثال: تصميم رمضان 2026"
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]"
                  />
                </div>
                <div>
                  <label className="block font-bold mb-1">ملاحظة</label>
                  <input
                    type="text"
                    value={versionNote}
                    onChange={(e) => setVersionNote(e.target.value)}
                    placeholder="وصف مختصر للتعديلات..."
                    className="w-full h-9 px-3 rounded-xl bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingVersion}
                  className="h-9 px-3.5 rounded-xl bg-[#0a2540] hover:bg-[#0d3154] text-white font-black flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-3.5 h-3.5 text-amber-300" />
                  <span>{savingVersion ? "جارٍ الحفظ..." : "حفظ نسخة تصميم"}</span>
                </button>
              </form>

              {/* Diff Summary Table */}
              <div className="space-y-2">
                <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                  <GitCompare className="w-4 h-4 text-[#0891b2]" />
                  <span>مقارنة الفروقات بين التصميم المنشور والمسودة الحالية ({diffRows.length})</span>
                </div>
                {diffRows.length === 0 ? (
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-500/30 text-emerald-800 dark:text-emerald-200 font-semibold">
                    المسودة مطابقة تماماً للإصدار المنشور حالياً.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {diffRows.map((row, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] grid grid-cols-1 sm:grid-cols-3 gap-2"
                      >
                        <div className="font-black text-[#0a2540] dark:text-white">
                          {row.area} — {row.label}
                        </div>
                        <div className="text-slate-500">القديم: {row.oldVal}</div>
                        <div className="text-emerald-700 dark:text-emerald-300 font-bold">الجديد: {row.newVal}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Saved Versions & Rollback */}
              <div className="space-y-2 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                <div className="font-black text-[#0a2540] dark:text-white">
                  النسخ المحفوظة والنسخ الاحتياطية التلقائية ({studio.savedVersions.length})
                </div>
                {studio.savedVersions.length === 0 ? (
                  <div className="p-4 text-center text-slate-500">
                    لم تُحفظ نسخ بعد — سيتم إنشاء نسخة احتياطية تلقائياً عند كل نشر.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {studio.savedVersions.map((ver) => (
                      <div
                        key={ver.id}
                        className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-black text-[#0a2540] dark:text-white flex items-center gap-1.5">
                            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950 text-[#0891b2] dark:text-cyan-300">
                              {ver.versionCode}
                            </span>
                            <span>{ver.label}</span>
                          </div>
                          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {ver.note || "نسخة محفوظة"} • {formatArTime(ver.createdAt)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={restoringId === ver.id}
                            onClick={() => void handleRestoreVersion(ver.id, false)}
                            className="h-8 px-2.5 rounded-lg bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>للمسودة</span>
                          </button>
                          <button
                            type="button"
                            disabled={restoringId === ver.id}
                            onClick={() => void handleRestoreVersion(ver.id, true)}
                            className="h-8 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-[11px] cursor-pointer"
                          >
                            استعادة ونشر
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Studio Audit Log */}
              <div className="space-y-1.5 pt-2 border-t border-[#cadce9] dark:border-[#184468]">
                <div className="font-bold text-slate-700 dark:text-slate-200">سجل تعديلات الاستديو (حماية وتدقيق)</div>
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {studio.auditLogs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="px-2.5 py-1.5 rounded-lg bg-[#f7fbfe] dark:bg-[#06182c] flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="text-slate-700 dark:text-slate-200 truncate">{log.details}</span>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0">{formatArTime(log.timestamp)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* =============================================================== */}
        {/* LIVE INTERACTIVE PREVIEW DOCK (MOBILE / DESKTOP / COMPARE)      */}
        {/* =============================================================== */}
        <aside className="xl:col-span-5 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-2xl p-4 space-y-3.5 xl:sticky xl:top-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cadce9] dark:border-[#184468] pb-3">
            <div className="font-black text-xs text-[#0a2540] dark:text-white flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-[#0891b2]" />
              <span>المعاينة الحية قبل النشر</span>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-xl bg-[#eef6fa] dark:bg-[#06182c]">
              <button
                type="button"
                onClick={() => setPreviewDevice("mobile")}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer ${
                  previewDevice === "mobile" ? "bg-[#0a2540] text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span>جوال</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewDevice("desktop")}
                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer ${
                  previewDevice === "desktop" ? "bg-[#0a2540] text-white" : "text-slate-600 dark:text-slate-300"
                }`}
              >
                <Monitor className="w-3 h-3" />
                <span>كمبيوتر</span>
              </button>
            </div>
          </div>

          {/* Preview Target Selector */}
          <div className="grid grid-cols-5 gap-1 text-[10.5px]">
            {[
              { id: "login" as const, label: "الدخول" },
              { id: "welcome" as const, label: "الترحيب" },
              { id: "employee" as const, label: "الموظف" },
              { id: "manager" as const, label: "المدير" },
              { id: "owner" as const, label: "المالك" },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPreviewTarget(p.id)}
                className={`py-1.5 rounded-lg font-bold border cursor-pointer transition-colors ${
                  previewTarget === p.id
                    ? "bg-[#0891b2] text-white border-[#0891b2]"
                    : "bg-[#f7fbfe] dark:bg-[#06182c] text-slate-700 dark:text-slate-300 border-[#cadce9] dark:border-[#184468]"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Interactive Mockup Canvas (Single OR Side-by-Side Comparison) */}
          {compareMode ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <div className="text-[10.5px] font-bold text-slate-500 text-center">التصميم القديم (المنشور)</div>
                {renderInteractiveMockup("published")}
              </div>
              <div className="space-y-1">
                <div className="text-[10.5px] font-black text-emerald-700 dark:text-emerald-300 text-center">
                  التصميم الجديد (المسودة)
                </div>
                {renderInteractiveMockup("draft")}
              </div>
            </div>
          ) : (
            <div className={previewDevice === "mobile" ? "max-w-[290px] mx-auto" : "w-full"}>
              <div
                className={
                  previewDevice === "mobile"
                    ? "p-2 rounded-[28px] bg-slate-900 border-[4px] border-slate-700 shadow-xl"
                    : ""
                }
              >
                {renderInteractiveMockup("draft")}
              </div>
            </div>
          )}

          {/* Quick Publish Note Input */}
          <div className="pt-2 border-t border-[#cadce9] dark:border-[#184468] space-y-2 text-xs">
            <input
              type="text"
              value={publishNote}
              onChange={(e) => setPublishNote(e.target.value)}
              placeholder="ملاحظة اختيارية للإصدار عند النشر..."
              className="w-full h-9 px-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-white"
            />
            <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400">
              <span>تعديلات غير منشورة: {diffRows.length}</span>
              <span>آخر نشر: {formatArTime(studio.lastPublishedAt)}</span>
            </div>
          </div>
        </aside>
      </div>

      {/* Live Full-Screen Welcome Screen Interactive Preview */}
      {liveWelcomeTestOpen && (
        <WelcomeSplashOverlay
          config={welcomeDraft}
          userRole={previewTarget === "manager" ? "manager" : previewTarget === "owner" ? "owner" : "employee"}
          userName="معاينة المالك"
          isPreview
          onFinish={() => setLiveWelcomeTestOpen(false)}
        />
      )}
    </div>
  );
};
