import React, { useEffect, useMemo, useState } from "react";
import {
  Home,
  Users,
  Clock,
  ClipboardCheck,
  Radar,
  AlertTriangle,
  Flame,
  ShieldAlert,
  BarChart3,
  Settings,
  Headphones,
  LogOut,
  AlertOctagon,
  FileText,
  ArrowRightLeft,
  FireExtinguisher,
  FileWarning,
  CalendarDays,
  BookOpen,
  FileClock,
  Fingerprint,
  HeartPulse,
  BrainCircuit,
  Shield,
  ShieldCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Sun,
  Moon,
  X,
  Compass,
  Lock,
  UserPlus,
  LogIn,
  FolderPlus,
  MessageSquare,
  KeyRound,
  Wrench,
  Layers,
  Code2,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useEmployeeChat } from "../context/EmployeeChatContext";
import { canAccessTab, isPrimaryManagerUser } from "../utils/permissions";
import { BrandEmblem } from "./MinistryEmblem";
import { useSyncRefresh } from "../utils/syncBus";
import {
  DevCenterModuleId,
  DynamicModuleDefinition,
  RaseenAddonId,
  VisibleDevCenterModuleDTO,
  VisibleRaseenAddonDTO,
} from "../types";
import { getDynamicModuleLucideIcon } from "./DynamicModuleView";
import { getRaseenAddonIcon } from "./addons/addonIcons";
import { getDevCenterModuleIcon } from "./devcenter/devCenterIcons";

export type ExecutiveTab =
  | "control_center"
  | "dashboard"
  | "circulars"
  | "employees"
  | "violations"
  | "violation_monitoring"
  | "warnings"
  | "evaluations"
  | "achievements"
  | "attendance"
  | "ministry_geofence"
  | "leave_permissions"
  | "fingerprint_corrections"
  | "completed_tours"
  | "shifts"
  | "radar"
  | "site_handover"
  | "fire_extinguishers"
  | "fire_training"
  | "drills_center"
  | "first_aid_center"
  | "ai_intelligence_center"
  | "incidents"
  | "equipment"
  | "risks"
  | "reports"
  | "ai_assistant"
  | "settings"
  | "managers_permissions"
  | "manager_review"
  | "owner_center"
  | "employee_chat"
  | "key_management"
  | "employee_reports"
  | "employee_notifications"
  | "employee_settings"
  | "employee_directory"
  | "maintenance"
  | "support"
  | `dynamic:${string}`
  | `addon:${RaseenAddonId}`
  | `dev:${DevCenterModuleId}`;

type SidebarGroupId = "owner" | "addons" | "dev_center" | "custom" | "leadership" | "operations" | "safety" | "intelligence";

interface SidebarNavItem {
  id: ExecutiveTab;
  label: string;
  icon: React.ElementType;
  managerOnly?: boolean;
  primaryManagerOnly?: boolean;
  ownerOnly?: boolean;
}

interface SidebarGroupConfig {
  id: SidebarGroupId;
  title: string;
  icon: React.ElementType;
  headerClasses: string;
  iconClasses: string;
  borderClasses: string;
  items: SidebarNavItem[];
}

interface ExecutiveSidebarProps {
  activeTab: ExecutiveTab;
  onTabChange: (tab: ExecutiveTab) => void;
  isMobileDrawer?: boolean;
  onCloseMobileDrawer?: () => void;
  forceEmployeePreview?: boolean;
  dynamicModules?: DynamicModuleDefinition[];
  visibleAddons?: VisibleRaseenAddonDTO[];
  visibleDevModules?: VisibleDevCenterModuleDTO[];
}

const COLLAPSED_STORAGE_KEY = "raseen_sidebar_collapsed_v1";
const GROUPS_STORAGE_KEY = "raseen_sidebar_groups_v1";

const DEFAULT_OPEN_GROUPS: Record<SidebarGroupId, boolean> = {
  owner: true,
  addons: true,
  dev_center: true,
  custom: true,
  leadership: true,
  operations: true,
  safety: true,
  intelligence: true,
};

const RaseenCrestLogo: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={compact ? "w-8 h-8 shrink-0" : "w-10 h-10 shrink-0"}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="raseenShieldBorder" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#22d3ee" />
        <stop offset="50%" stopColor="#06b6d4" />
        <stop offset="100%" stopColor="#0284c7" />
      </linearGradient>
      <linearGradient id="raseenShieldFill" x1="32" y1="8" x2="32" y2="56" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#0e3a5c" />
        <stop offset="100%" stopColor="#05182b" />
      </linearGradient>
    </defs>
    <path
      d="M32 5L54 13.5V30.5C54 44.2 44.4 54.6 32 59C19.6 54.6 10 44.2 10 30.5V13.5L32 5Z"
      fill="url(#raseenShieldFill)"
      stroke="url(#raseenShieldBorder)"
      strokeWidth="2.8"
    />
    <path
      d="M42.5 22.5C37 22.2 31.8 24.4 27.6 28.4C24.8 31.1 22.7 34.4 21.4 38.1C24.9 35.8 28.8 34.6 33 34.8C30.4 36.7 28.3 39.2 27 42.1C31.2 40 35.9 38.9 40.7 39.2C38.4 40.7 36.6 42.6 35.4 44.8C39.9 42.2 43.3 37.8 44.4 32.5C45.1 29.2 44.5 25.5 42.5 22.5Z"
      fill="#e0f7fa"
    />
    <path
      d="M20.5 25.2C23.5 22 27.8 19.8 32.6 19.3C29.4 21.2 26.8 23.8 25 27C23.4 26.1 21.9 25.5 20.5 25.2Z"
      fill="#22d3ee"
    />
  </svg>
);

export const ExecutiveSidebar: React.FC<ExecutiveSidebarProps> = ({
  activeTab,
  onTabChange,
  isMobileDrawer = false,
  onCloseMobileDrawer,
  forceEmployeePreview = false,
  dynamicModules = [],
  visibleAddons = [],
  visibleDevModules = [],
}) => {
  const { logout, user, openAuthModal } = useAuth();
  const { settings, updateSettings, branding, activeAppDesign, sharedSettings } = useSettings();
  const { summary: chatSummary, chatEnabled, unreadCount: chatUnreadCount } = useEmployeeChat();
  const isDark = settings.theme === "dark";
  const isApprovedActiveUser = Boolean(user && user.status === "active" && !user.isArchived);
  const isManager = isApprovedActiveUser && !forceEmployeePreview && user?.role === "manager";
  const isPrimaryManager = isApprovedActiveUser && !forceEmployeePreview && isPrimaryManagerUser(user);
  const isOwner = isApprovedActiveUser && user?.role === "owner";
  const effectiveDesign = isOwner ? null : activeAppDesign;

  const [isMinistryTrialOnly, setIsMinistryTrialOnly] = useState<boolean>(true);
  const [maintenanceAccess, setMaintenanceAccess] = useState<{
    visible: boolean;
    title: string;
  }>({ visible: false, title: "إدارة الصيانة" });

  const fetchMinistryTrialStatus = React.useCallback(async () => {
    try {
      const res = await fetch("/api/ministry-geofence/status", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setIsMinistryTrialOnly(Boolean(data?.isTrialOnly));
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchMaintenanceAccess = React.useCallback(async () => {
    if (!isApprovedActiveUser || isOwner) {
      setMaintenanceAccess({ visible: false, title: "إدارة الصيانة" });
      return;
    }
    try {
      const res = await fetch("/api/maintenance/summary", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMaintenanceAccess({
          visible: Boolean(data?.canAccessSection),
          title: data?.config?.sectionTitle || "إدارة الصيانة",
        });
      }
    } catch {
      // ignore
    }
  }, [isApprovedActiveUser, isOwner]);

  useEffect(() => {
    void fetchMinistryTrialStatus();
    void fetchMaintenanceAccess();
  }, [fetchMinistryTrialStatus, fetchMaintenanceAccess]);

  useSyncRefresh(
    ["ministry_geofence", "maintenance", "settings"],
    () => {
      void fetchMinistryTrialStatus();
      void fetchMaintenanceAccess();
    },
    isApprovedActiveUser
  );

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (isMobileDrawer) return false;
    try {
      return localStorage.getItem(COLLAPSED_STORAGE_KEY) === "true";
    } catch {
      return false;
    }
  });

  const [openGroups, setOpenGroups] = useState<Record<SidebarGroupId, boolean>>(() => {
    try {
      const saved = localStorage.getItem(GROUPS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return { ...DEFAULT_OPEN_GROUPS, ...parsed };
        }
      }
    } catch {
      //
    }
    return DEFAULT_OPEN_GROUPS;
  });

  useEffect(() => {
    if (isMobileDrawer) return;
    try {
      localStorage.setItem(COLLAPSED_STORAGE_KEY, String(isCollapsed));
    } catch {
      //
    }
  }, [isCollapsed, isMobileDrawer]);

  useEffect(() => {
    try {
      localStorage.setItem(GROUPS_STORAGE_KEY, JSON.stringify(openGroups));
    } catch {
      //
    }
  }, [openGroups]);

  const visibleDynamicByPlacement = useMemo(() => {
    const map: Record<string, SidebarNavItem[]> = {
      custom: [],
      leadership: [],
      operations: [],
      safety: [],
      intelligence: [],
    };
    if (!isApprovedActiveUser) return map;
    const effectiveRole = forceEmployeePreview
      ? "employee"
      : isOwner
      ? "owner"
      : isManager
      ? "manager"
      : "employee";
    [...(dynamicModules || [])]
      .filter((mod) => {
        if (!mod.enabled || mod.published === false || mod.hiddenFromMenu) return false;
        if (!(mod.permissions?.visibleToRoles || []).includes(effectiveRole)) return false;
        if (effectiveRole === "employee" && mod.targetApps === "manager") return false;
        if (effectiveRole === "manager" && mod.targetApps === "employee") return false;
        return true;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .forEach((mod) => {
        const placement = map[mod.sidebarPlacement] ? mod.sidebarPlacement : "custom";
        map[placement].push({
          id: `dynamic:${mod.id}`,
          label: mod.title,
          icon: getDynamicModuleLucideIcon(mod.icon),
        });
      });
    return map;
  }, [dynamicModules, isApprovedActiveUser, forceEmployeePreview, isOwner, isManager]);

  const groups: SidebarGroupConfig[] = useMemo(
    () => [
      {
        id: "owner",
        title: "إدارة المالك",
        icon: ShieldCheck,
        headerClasses:
          "bg-[#0a2540] text-white border-b border-cyan-500/35 dark:bg-[#041426] dark:text-cyan-100 dark:border-cyan-400/25",
        iconClasses: "text-cyan-300",
        borderClasses: "border-cyan-300/80 dark:border-cyan-500/40",
        items: [
          {
            id: "owner_center",
            label: "مركز المالك",
            icon: ShieldCheck,
            ownerOnly: true,
          },
        ],
      },
      {
        id: "addons",
        title: "الإضافات والوحدات المعتمدة",
        icon: Layers,
        headerClasses:
          "bg-[#e6f5f1] text-[#0b5345] border-b border-emerald-200/90 dark:bg-[#082e3b] dark:text-emerald-200 dark:border-emerald-500/25",
        iconClasses: "text-[#0b5345] dark:text-emerald-300",
        borderClasses: "border-emerald-200/80 dark:border-[#144a57]",
        items:
          !isOwner && isApprovedActiveUser && !user?.maintenanceOnlyAccess
            ? (visibleAddons || []).map((addon) => ({
                id: `addon:${addon.id}` as ExecutiveTab,
                label: addon.title,
                icon: getRaseenAddonIcon(addon.id),
              }))
            : [],
      },
      {
        id: "dev_center",
        title: "مركز الهندسة والبرمجة",
        icon: Code2,
        headerClasses:
          "bg-[#e8f0fe] text-[#1e3a8a] border-b border-indigo-200/90 dark:bg-[#0c2345] dark:text-indigo-200 dark:border-indigo-500/25",
        iconClasses: "text-[#1d4ed8] dark:text-indigo-300",
        borderClasses: "border-indigo-200/80 dark:border-[#1c3a6e]",
        items:
          !isOwner && isApprovedActiveUser && !user?.maintenanceOnlyAccess
            ? (visibleDevModules || []).map((mod) => ({
                id: `dev:${mod.id}` as ExecutiveTab,
                label: mod.shortTitle || mod.title,
                icon: getDevCenterModuleIcon(mod.id),
              }))
            : [],
      },
      {
        id: "custom",
        title: "أقسام النظام المخصصة",
        icon: FolderPlus,
        headerClasses:
          "bg-[#e0f2fe] text-[#075985] border-b border-sky-200/90 dark:bg-[#0a2d4c] dark:text-sky-100 dark:border-sky-500/25",
        iconClasses: "text-[#0284c7] dark:text-sky-300",
        borderClasses: "border-sky-200/80 dark:border-[#164269]",
        items: visibleDynamicByPlacement.custom,
      },
      {
        id: "leadership",
        title: "القيادة والإدارة",
        icon: ShieldCheck,
        headerClasses:
          "bg-[#dff3fa] text-[#082c47] border-b border-cyan-200/90 dark:bg-[#0c3654] dark:text-cyan-100 dark:border-cyan-500/25",
        iconClasses: "text-[#0891b2] dark:text-cyan-300",
        borderClasses: "border-cyan-200/80 dark:border-[#184b73]",
        items: [
          {
            id: "control_center",
            label: isManager ? "مركز القيادة والسيطرة الذكي" : "مهامي (القيادة والسيطرة)",
            icon: Shield,
          },
          {
            id: "dashboard",
            label: "الرئيسية",
            icon: Home,
          },
          {
            id: "managers_permissions",
            label: "إدارة المدراء والصلاحيات",
            icon: ShieldCheck,
            primaryManagerOnly: true,
          },
          {
            id: "manager_review",
            label: "وضع المراجعة والاعتماد",
            icon: ClipboardCheck,
            primaryManagerOnly: true,
          },
          {
            id: "circulars",
            label: "التعاميم الرسمية",
            icon: FileText,
          },
          ...visibleDynamicByPlacement.leadership,
        ],
      },
      {
        id: "operations",
        title: "التشغيل والحضور",
        icon: Users,
        headerClasses:
          "bg-[#ddf4ee] text-[#083830] border-b border-teal-200/90 dark:bg-[#0b3e3b] dark:text-teal-100 dark:border-teal-500/25",
        iconClasses: "text-[#0d9488] dark:text-teal-300",
        borderClasses: "border-teal-200/80 dark:border-[#154d4a]",
        items: [
          {
            id: "employee_chat",
            label: chatSummary?.chatTitle || "شات الموظفين",
            icon: MessageSquare,
          },
          {
            id: "employees",
            label: "إدارة الموظفين",
            icon: Users,
            managerOnly: true,
          },
          {
            id: "attendance",
            label: "نسب الحضور",
            icon: Clock,
          },
          {
            id: "leave_permissions",
            label: "استئذانات الأفراد",
            icon: FileClock,
          },
          {
            id: "fingerprint_corrections",
            label: "طلبات تعديل البصمة",
            icon: Fingerprint,
          },
          {
            id: "site_handover",
            label: "استلام وتسليم الموقع",
            icon: ArrowRightLeft,
          },
          {
            id: "key_management",
            label: "إدارة المفاتيح",
            icon: KeyRound,
          },
          {
            id: "maintenance",
            label: maintenanceAccess.title,
            icon: Wrench,
          },
          {
            id: "ministry_geofence",
            label: isMinistryTrialOnly
              ? "نطاق المنشأة التجريبي"
              : "التحقق من نطاق المنشأة",
            icon: Compass,
          },
          {
            id: "fire_extinguishers",
            label: "معدات إطفاء الحريق",
            icon: Flame,
          },
          ...visibleDynamicByPlacement.operations,
        ],
      },
      {
        id: "safety",
        title: "الأمن والسلامة",
        icon: ShieldAlert,
        headerClasses:
          "bg-[#fdf1d6] text-[#4d3408] border-b border-amber-200/90 dark:bg-[#3f3117] dark:text-amber-100 dark:border-amber-500/25",
        iconClasses: "text-[#b45309] dark:text-amber-300",
        borderClasses: "border-amber-200/80 dark:border-[#53421e]",
        items: [
          {
            id: "fire_training",
            label: "دليل طفايات الحريق والتوعية والتدريب",
            icon: BookOpen,
          },
          {
            id: "drills_center",
            label: "مركز الفرضيات وتحليل الأداء AI",
            icon: ShieldCheck,
          },
          {
            id: "first_aid_center",
            label: "مركز الإسعافات الأولية",
            icon: HeartPulse,
          },
          {
            id: "ai_intelligence_center",
            label: "مركز الذكاء الاصطناعي للأمن والسلامة",
            icon: BrainCircuit,
          },
          {
            id: "violations",
            label: "المخالفات",
            icon: AlertOctagon,
          },
          {
            id: "violation_monitoring",
            label: isManager ? "رصد المخالفات" : "سجل مخالفاتي",
            icon: FileWarning,
          },
          {
            id: "incidents",
            label: "الحوادث",
            icon: ShieldAlert,
          },
          {
            id: "risks",
            label: "المخاطر",
            icon: AlertTriangle,
          },
          {
            id: "equipment",
            label: "معدات السلامة",
            icon: FireExtinguisher,
          },
          ...visibleDynamicByPlacement.safety,
        ],
      },
      {
        id: "intelligence",
        title: "التطوير والذكاء",
        icon: BarChart3,
        headerClasses:
          "bg-[#e8e7fb] text-[#231f5c] border-b border-indigo-200/90 dark:bg-[#232654] dark:text-indigo-100 dark:border-indigo-400/25",
        iconClasses: "text-[#4f46e5] dark:text-indigo-300",
        borderClasses: "border-indigo-200/80 dark:border-[#30356b]",
        items: [
          {
            id: "completed_tours",
            label: "الجولات المنجزة",
            icon: ClipboardCheck,
          },
          {
            id: "shifts",
            label: "الورديات",
            icon: CalendarDays,
          },
          {
            id: "radar",
            label: "استلام الورديات بالكاميرا",
            icon: Radar,
          },
          {
            id: "reports",
            label: "التقارير والإحصائيات",
            icon: BarChart3,
            managerOnly: true,
          },
          ...visibleDynamicByPlacement.intelligence,
        ],
      },
    ],
    [
      isOwner,
      isApprovedActiveUser,
      user?.maintenanceOnlyAccess,
      isManager,
      isMinistryTrialOnly,
      visibleDynamicByPlacement,
      visibleAddons,
      visibleDevModules,
      chatSummary?.chatTitle,
      maintenanceAccess.title,
    ]
  );

  const systemItems: SidebarNavItem[] = useMemo(
    () => [
      {
        id: "settings",
        label: "الإعدادات",
        icon: Settings,
        managerOnly: true,
      },
      {
        id: "support",
        label: "الدعم والمساعدة",
        icon: Headphones,
      },
    ],
    []
  );

  const isItemVisible = (item: SidebarNavItem): boolean => {
    if (item.ownerOnly) return isOwner;
    if (isOwner) {
      if (typeof item.id === "string" && item.id.startsWith("dynamic:")) {
        return true;
      }
      return item.id === "support";
    }
    const hiddenSet = new Set(effectiveDesign?.hiddenTabs || []);
    if (item.id !== "owner_center" && item.id !== "support" && hiddenSet.has(item.id)) {
      return false;
    }
    if (
      effectiveDesign?.features?.enableAiAssistant === false &&
      (item.id === "ai_intelligence_center" || item.id === "ai_assistant")
    ) {
      return false;
    }
    if (item.id === "employee_chat") {
      return isApprovedActiveUser && !isOwner && chatEnabled && canAccessTab(user, "employee_chat");
    }
    if (item.id === "maintenance") {
      return isApprovedActiveUser && !isOwner && maintenanceAccess.visible && canAccessTab(user, "maintenance");
    }
    if (typeof item.id === "string" && item.id.startsWith("dynamic:")) {
      return isApprovedActiveUser;
    }
    if (item.primaryManagerOnly && !isPrimaryManager) return false;
    if (item.managerOnly && !isManager) return false;
    if (item.id === "ministry_geofence" && !isManager && isMinistryTrialOnly) {
      return false;
    }
    if (!isApprovedActiveUser) {
      return true;
    }
    if (forceEmployeePreview) {
      return item.id !== "employees" && item.id !== "reports" && item.id !== "settings";
    }
    return canAccessTab(user, item.id);
  };

  // Auto-expand the group containing activeTab so active navigation is never hidden
  useEffect(() => {
    const activeGroup = groups.find((g) =>
      g.items.some((item) => item.id === activeTab && isItemVisible(item))
    );
    if (activeGroup && !openGroups[activeGroup.id]) {
      setOpenGroups((prev) => ({ ...prev, [activeGroup.id]: true }));
    }
  }, [activeTab]);

  const toggleGroup = (groupId: SidebarGroupId) => {
    setOpenGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const handleSelectItem = (tabId: ExecutiveTab) => {
    onTabChange(tabId);
    if (isMobileDrawer && onCloseMobileDrawer) {
      onCloseMobileDrawer();
    }
  };

  const toggleTheme = () => {
    updateSettings({ theme: isDark ? "light" : "dark" });
  };

  const compactMode = !isMobileDrawer && isCollapsed;
  const customTabLabels = effectiveDesign?.tabLabels || {};
  const visibleSystemItems = systemItems
    .filter(isItemVisible)
    .map((item) => ({
      ...item,
      label: customTabLabels[item.id]?.trim() ? customTabLabels[item.id] : item.label,
    }));

  const orderedGroups = useMemo(() => {
    const viewOrderList = effectiveDesign?.viewOrder || [];
    const viewRank = new Map<string, number>();
    viewOrderList.forEach((v, idx) => viewRank.set(v, idx));

    const sortItems = (items: SidebarNavItem[]) => {
      if (viewRank.size === 0) return items;
      return [...items].sort((a, b) => {
        const ra = viewRank.has(a.id) ? viewRank.get(a.id)! : 9999;
        const rb = viewRank.has(b.id) ? viewRank.get(b.id)! : 9999;
        return ra - rb;
      });
    };

    const groupOrderList = effectiveDesign?.groupOrder || [];
    const groupRank = new Map<string, number>();
    groupOrderList.forEach((g, idx) => groupRank.set(g, idx));

    const customTitles = effectiveDesign?.groupTitles || {};
    const tabLabelsMap = effectiveDesign?.tabLabels || {};

    return [...groups]
      .sort((a, b) => {
        if (a.id === "owner") return -1;
        if (b.id === "owner") return 1;
        const ra = groupRank.has(a.id) ? groupRank.get(a.id)! : 9999;
        const rb = groupRank.has(b.id) ? groupRank.get(b.id)! : 9999;
        return ra - rb;
      })
      .map((g) => ({
        ...g,
        title: customTitles[g.id]?.trim() ? customTitles[g.id] : g.title,
        items: sortItems(g.items).map((item) => ({
          ...item,
          label: tabLabelsMap[item.id]?.trim() ? tabLabelsMap[item.id] : item.label,
        })),
      }));
  }, [
    groups,
    effectiveDesign?.groupOrder,
    effectiveDesign?.groupTitles,
    effectiveDesign?.viewOrder,
    effectiveDesign?.tabLabels,
  ]);

  const sidebarStyleMode = effectiveDesign?.sidebarStyle || "grouped";
  const iconStyleMode = effectiveDesign?.iconStyle || "duotone";
  const customIconColor = effectiveDesign?.iconColor;
  const navBtnRadiusClass =
    effectiveDesign?.buttonRadius === "sm"
      ? "rounded-md"
      : effectiveDesign?.buttonRadius === "md"
      ? "rounded-lg"
      : effectiveDesign?.buttonRadius === "full"
      ? "rounded-full"
      : "rounded-xl";

  return (
    <aside
      dir="rtl"
      aria-label="القائمة الجانبية لمنظومة رَصِين للأمن والسلامة"
      className={`${
        isMobileDrawer
          ? "w-full h-full flex flex-col"
          : `${
              compactMode ? "w-[78px]" : "w-72"
            } shrink-0 sticky top-0 h-[calc(100vh-65px)] flex flex-col transition-all duration-200`
      } app-sidebar-bg text-[#0b2545] dark:text-slate-100 border-l border-[#cadce9] dark:border-[#143554] shadow-xl select-none overflow-hidden`}
    >
      {/* Top Brand Header + Desktop Collapse Toggle + Theme Switcher */}
      <div
        className={`shrink-0 px-3 py-3 border-b border-[#cadce9] dark:border-[#143554] brand-header-bg text-white flex items-center ${
          compactMode ? "flex-col gap-2" : "justify-between gap-2"
        }`}
      >
        <div className={`flex items-center gap-2.5 min-w-0 ${compactMode ? "justify-center" : ""}`}>
          <BrandEmblem
            className="shrink-0"
            sizeClass={compactMode ? "w-8 h-8" : "w-10 h-10"}
          />
          {!compactMode && (
            <div className="min-w-0 text-right">
              <div className="text-[13px] font-black text-white leading-tight truncate">
                {(effectiveDesign?.appName && effectiveDesign.appName !== "منظومة رَصِين للأمن والسلامة"
                  ? effectiveDesign.appName
                  : undefined) ||
                  sharedSettings?.systemName ||
                  branding.systemName ||
                  "منظومة رَصِين للأمن والسلامة"}
              </div>
              <div className="text-[10.5px] font-semibold text-cyan-300 truncate mt-0.5">
                {effectiveDesign?.appSlogan ||
                  sharedSettings?.organizationName ||
                  branding.organizationName ||
                  sharedSettings?.slogan ||
                  branding.slogan ||
                  "معاً .. لبيئة عمل آمنة ومستدامة"}
              </div>
            </div>
          )}
        </div>

        <div className={`flex items-center gap-1.5 shrink-0 ${compactMode ? "w-full justify-center" : ""}`}>
          {/* Light / Dark Mode Switch */}
          {effectiveDesign?.features?.enableThemeSwitcher !== false && (
            <button
              type="button"
              onClick={toggleTheme}
              title={isDark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
              aria-label={isDark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-200 flex items-center justify-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-cyan-200" />}
            </button>
          )}

          {/* Collapse/Expand on Desktop OR Close on Mobile Drawer */}
          {isMobileDrawer ? (
            <button
              type="button"
              onClick={onCloseMobileDrawer}
              title="إغلاق القائمة"
              aria-label="إغلاق القائمة"
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsCollapsed((prev) => !prev)}
              title={compactMode ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
              aria-label={compactMode ? "توسيع القائمة الجانبية" : "طي القائمة الجانبية"}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-cyan-500/25 border border-cyan-400/35 text-cyan-100 flex items-center justify-center transition-colors cursor-pointer"
            >
              {compactMode ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Grouped Navigation List */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-2.5">
        {orderedGroups.map((group) => {
          const visibleItems = group.items.filter(isItemVisible);
          if (visibleItems.length === 0) return null;

          const GroupIcon = group.icon;
          const isOpen = compactMode ? true : openGroups[group.id];
          const hasActiveItem = visibleItems.some((item) => item.id === activeTab);

          const renderNavIcon = (Icon: React.ElementType, isActive: boolean) => {
            if (iconStyleMode === "badge_rounded" || iconStyleMode === "badge_circle") {
              const badgeShape = iconStyleMode === "badge_circle" ? "rounded-full" : "rounded-lg";
              return (
                <span
                  className={`w-6 h-6 ${badgeShape} flex items-center justify-center shrink-0 transition-colors ${
                    isActive ? "bg-white/20 text-white" : "bg-cyan-500/12 dark:bg-cyan-400/15"
                  }`}
                  style={!isActive && customIconColor ? { color: customIconColor } : undefined}
                >
                  <Icon className="w-3.5 h-3.5" strokeWidth={2} />
                </span>
              );
            }
            return (
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? "text-white" : "text-[#0891b2] dark:text-cyan-300"
                }`}
                style={!isActive && customIconColor ? { color: customIconColor } : undefined}
                strokeWidth={iconStyleMode === "outlined" ? 1.65 : 2.15}
              />
            );
          };

          const sectionShellClass =
            sidebarStyleMode === "open_clean"
              ? "bg-transparent border-0 shadow-none"
              : sidebarStyleMode === "compact_cards"
              ? `rounded-xl border overflow-hidden transition-colors app-surface-card shadow-xs ${
                  hasActiveItem && !isOpen
                    ? "ring-1 ring-cyan-500/60 border-cyan-400 dark:border-cyan-400/60"
                    : group.borderClasses
                }`
              : `rounded-2xl border overflow-hidden transition-colors app-surface-card shadow-xs ${
                  hasActiveItem && !isOpen
                    ? "ring-1 ring-cyan-500/60 border-cyan-400 dark:border-cyan-400/60"
                    : group.borderClasses
                }`;

          return (
            <section key={group.id} className={sectionShellClass}>
              {/* Collapsible Group Header */}
              {!compactMode ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                  className={`w-full px-3 ${
                    sidebarStyleMode === "compact_cards" ? "py-1.5 text-[11px]" : "py-2 text-xs"
                  } flex items-center justify-between gap-2 font-black transition-colors cursor-pointer ${
                    sidebarStyleMode === "open_clean"
                      ? "text-[#0a2540] dark:text-cyan-200 hover:bg-white/40 dark:hover:bg-white/5 rounded-lg"
                      : group.headerClasses
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <GroupIcon
                      className={`w-4 h-4 shrink-0 ${
                        sidebarStyleMode === "open_clean" ? "text-[#0891b2] dark:text-cyan-300" : group.iconClasses
                      }`}
                    />
                    <span className="truncate">{group.title}</span>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 shrink-0 opacity-80 transition-transform duration-200 ${
                      isOpen ? "rotate-0" : "rotate-90"
                    }`}
                  />
                </button>
              ) : (
                <div
                  title={group.title}
                  className={`w-full py-1.5 flex items-center justify-center ${group.headerClasses}`}
                >
                  <GroupIcon className={`w-3.5 h-3.5 ${group.iconClasses}`} />
                </div>
              )}

              {/* Group Items */}
              {isOpen && (
                <div className={sidebarStyleMode === "compact_cards" ? "p-1 space-y-0.5" : "p-1.5 space-y-1"}>
                  {visibleItems.map((item) => {
                    const isActive = activeTab === item.id;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectItem(item.id)}
                        title={item.label}
                        className={`w-full flex items-center ${
                          compactMode
                            ? "justify-center px-2 py-2.5"
                            : sidebarStyleMode === "compact_cards"
                            ? "justify-start gap-2 px-2.5 py-1.5"
                            : "justify-start gap-2.5 px-3 py-2"
                        } ${sidebarStyleMode === "compact_cards" ? "min-h-[34px] text-[12px]" : "min-h-[40px] text-[12.5px]"} ${navBtnRadiusClass} transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                          isActive
                            ? "brand-active-nav text-white font-bold"
                            : "text-[#0f2942] dark:text-slate-200 font-semibold hover:bg-[#e4f3fa] dark:hover:bg-[#0e3254] hover:text-[#0369a1] dark:hover:text-cyan-200"
                        }`}
                      >
                        {renderNavIcon(item.icon, isActive)}
                        {!compactMode && (
                          <span className="text-right leading-snug flex-1">{item.label}</span>
                        )}
                        {item.id === "employee_chat" && chatUnreadCount > 0 && (
                          <span
                            className={`min-w-[20px] h-5 px-1.5 rounded-full text-[10px] font-mono tabular-nums font-black flex items-center justify-center shrink-0 ${
                              isActive
                                ? "bg-white text-[#0891b2]"
                                : "bg-rose-600 text-white"
                            }`}
                          >
                            {chatUnreadCount > 99 ? "99+" : chatUnreadCount}
                          </span>
                        )}
                        {!compactMode && !isApprovedActiveUser && item.id !== "dashboard" && (
                          <Lock className="w-3.5 h-3.5 opacity-55 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}

        {/* System Utility Group (Settings + Support) matching reference layout */}
        {visibleSystemItems.length > 0 && (
          <section className="rounded-2xl border border-[#cadce9] dark:border-[#184468] app-surface-card p-1.5 space-y-1 shadow-xs">
            {visibleSystemItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectItem(item.id)}
                  title={item.label}
                  className={`w-full flex items-center ${
                    compactMode ? "justify-center px-2 py-2.5" : "justify-start gap-2.5 px-3 py-2"
                  } min-h-[40px] ${navBtnRadiusClass} text-[12.5px] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? "brand-active-nav text-white font-bold"
                      : "text-[#0f2942] dark:text-slate-200 font-semibold hover:bg-[#e4f3fa] dark:hover:bg-[#0e3254] hover:text-[#0369a1] dark:hover:text-cyan-200"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-white" : "text-[#0891b2] dark:text-cyan-300"
                    }`}
                    style={!isActive && customIconColor ? { color: customIconColor } : undefined}
                  />
                  {!compactMode && (
                    <span className="text-right leading-snug flex-1">{item.label}</span>
                  )}
                </button>
              );
            })}
          </section>
        )}
      </nav>

      {/* Bottom Sticky Auth / Logout Card */}
      <div className="shrink-0 p-2.5 border-t border-[#cadce9] dark:border-[#143554] bg-[#e5f0f7] dark:bg-[#051526] space-y-1.5">
        {!isApprovedActiveUser ? (
          <>
            {sharedSettings?.allowSelfRegistration !== false && (
              <button
                type="button"
                onClick={() => {
                  if (isMobileDrawer && onCloseMobileDrawer) {
                    onCloseMobileDrawer();
                  }
                  openAuthModal("register");
                }}
                title="إنشاء حساب جديد"
                className={`w-full flex items-center ${
                  compactMode ? "justify-center px-2 py-2.5" : "justify-start gap-2.5 px-3 py-2"
                } min-h-[40px] rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-[12.5px] font-bold transition-colors cursor-pointer`}
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                {!compactMode && <span>إنشاء حساب جديد</span>}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (isMobileDrawer && onCloseMobileDrawer) {
                  onCloseMobileDrawer();
                }
                openAuthModal("login");
              }}
              title="تسجيل الدخول"
              className={`w-full flex items-center ${
                compactMode ? "justify-center px-2 py-2.5" : "justify-start gap-2.5 px-3 py-2"
              } min-h-[40px] rounded-xl border border-[#cadce9] dark:border-[#184468] bg-white dark:bg-[#09213a] text-[#0a2540] dark:text-cyan-200 hover:bg-cyan-50 dark:hover:bg-[#0e3254] text-[12.5px] font-bold transition-colors cursor-pointer`}
            >
              <LogIn className="w-4 h-4 shrink-0" />
              {!compactMode && <span>تسجيل الدخول</span>}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              if (isMobileDrawer && onCloseMobileDrawer) {
                onCloseMobileDrawer();
              }
              logout();
            }}
            title="تسجيل الخروج"
            className={`w-full flex items-center ${
              compactMode ? "justify-center px-2 py-2.5" : "justify-start gap-2.5 px-3 py-2"
            } min-h-[40px] rounded-xl border border-rose-200 dark:border-rose-500/25 bg-white dark:bg-[#09213a] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-[12.5px] font-bold transition-colors cursor-pointer`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!compactMode && <span>تسجيل الخروج</span>}
          </button>
        )}
      </div>
    </aside>
  );
};
