import React, { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRightLeft,
  BarChart2,
  Battery,
  Bell,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Compass,
  FileClock,
  FileText,
  FileWarning,
  Fingerprint,
  FireExtinguisher,
  Flame,
  Headphones,
  HeartPulse,
  Home,
  KeyRound,
  LogOut,
  Maximize2,
  Menu,
  MessageSquare,
  MoreHorizontal,
  Radar,
  Settings,
  Shield,
  ShieldAlert,
  Signal,
  Smartphone,
  User as UserIcon,
  Users,
  Wifi,
  Wrench,
  X,
} from "lucide-react";
import { ExecutiveTab } from "../ExecutiveSidebar";
import { useAuth } from "../../context/AuthContext";
import { useSettings } from "../../context/SettingsContext";
import { useEmployeeChat } from "../../context/EmployeeChatContext";
import { useSyncRefresh } from "../../utils/syncBus";
import { canAccessTab } from "../../utils/permissions";
import { safeReadJson } from "../../utils/fetchSessionInterceptor";
import {
  DevCenterModuleId,
  DynamicModuleDefinition,
  RaseenAddonId,
  VisibleDevCenterModuleDTO,
  VisibleRaseenAddonDTO,
} from "../../types";
import { getDynamicModuleLucideIcon } from "../DynamicModuleView";
import { getRaseenAddonIcon, RASEEN_ADDON_TITLES } from "../addons/addonIcons";
import { DEV_CENTER_TITLES, getDevCenterModuleIcon } from "../devcenter/devCenterIcons";
import { EmployeeSplashLoginPreview } from "./EmployeeSplashLoginPreview";

interface EmployeeMobileShellProps {
  activeTab: ExecutiveTab;
  onNavigate: (tab: ExecutiveTab) => void;
  dynamicModules: DynamicModuleDefinition[];
  visibleAddons?: VisibleRaseenAddonDTO[];
  visibleDevModules?: VisibleDevCenterModuleDTO[];
  isPreviewAsEmployee?: boolean;
  onExitEmployeePreview?: () => void;
  children: React.ReactNode;
}

const TAB_TITLES: Record<string, string> = {
  dashboard: "وزارة التجارة",
  employee_directory: "إدارة الموظفين",
  employee_reports: "التقارير والإحصائيات",
  employee_notifications: "الإشعارات",
  employee_settings: "الإعدادات",
  key_management: "إدارة المفاتيح",
  maintenance: "إدارة الصيانة",
  employee_chat: "شات الموظفين",
  violations: "إدارة المخالفات",
  violation_monitoring: "سجل مخالفاتي",
  incidents: "إدارة البلاغات",
  completed_tours: "الجولات المنجزة",
  attendance: "نسب الحضور",
  radar: "رادار الحضور GPS",
  site_handover: "استلام وتسليم الموقع",
  fire_extinguishers: "معدات إطفاء الحريق",
  circulars: "التعاميم الرسمية",
  equipment: "معدات السلامة",
  risks: "المخاطر",
  shifts: "الورديات",
  leave_permissions: "استئذانات الأفراد",
  fingerprint_corrections: "طلبات تعديل البصمة",
  ministry_geofence: "التحقق من نطاق المنشأة",
  fire_training: "دليل طفايات الحريق",
  first_aid_center: "مركز الإسعافات الأولية",
  ai_intelligence_center: "مركز الذكاء الاصطناعي",
  control_center: "مهامي (القيادة والسيطرة)",
  warnings: "الإنذارات",
  evaluations: "التقييمات الشهرية",
  achievements: "الإنجازات",
  support: "الدعم والمساعدة",
};

export const EmployeeMobileShell: React.FC<EmployeeMobileShellProps> = ({
  activeTab,
  onNavigate,
  dynamicModules,
  visibleAddons = [],
  visibleDevModules = [],
  isPreviewAsEmployee = false,
  onExitEmployeePreview,
  children,
}) => {
  const { user, logout } = useAuth();
  const { branding } = useSettings();
  const { chatEnabled, unreadCount: chatUnreadCount } = useEmployeeChat();

  const [moreOpen, setMoreOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [phonePreviewMode, setPhonePreviewMode] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.innerWidth >= 1024;
  });
  const [loginSplashPreviewScreen, setLoginSplashPreviewScreen] = useState<"splash" | "login" | null>(null);

  const fetchUnread = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(
        `/api/radar/notifications?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
        {
          cache: "no-store",
          headers: { "x-user-id": user.id, "x-user-role": user.role },
        }
      );
      if (res.ok) {
        const d = await safeReadJson<any>(res, {});
        if (typeof d.unreadCount === "number") {
          setUnreadNotifications(d.unreadCount);
        }
      }
    } catch {
      // ignore
    }
  }, [user?.id, user?.role]);

  const [maintenanceAccess, setMaintenanceAccess] = useState<{
    visible: boolean;
    title: string;
  }>({ visible: false, title: "إدارة الصيانة" });

  const fetchMaintenanceStatus = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch("/api/maintenance/summary", {
        cache: "no-store",
        headers: { "x-user-id": user.id, "x-user-role": user.role },
      });
      if (res.ok) {
        const d = await safeReadJson<any>(res, null);
        setMaintenanceAccess({
          visible: Boolean(d?.canAccessSection),
          title: d?.config?.sectionTitle || "إدارة الصيانة",
        });
      }
    } catch {
      // ignore
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void fetchUnread();
    void fetchMaintenanceStatus();
  }, [fetchUnread, fetchMaintenanceStatus]);

  useSyncRefresh(
    ["notifications", "violations", "permissions", "circulars", "control_center", "maintenance"],
    () => {
      void fetchUnread();
      void fetchMaintenanceStatus();
    }
  );

  const isHome = activeTab === "dashboard";
  const resolvedTitle = (() => {
    if (typeof activeTab === "string" && activeTab.startsWith("dev:")) {
      const devId = activeTab.slice("dev:".length) as DevCenterModuleId;
      return DEV_CENTER_TITLES[devId] || "مركز الهندسة والبرمجة";
    }
    if (typeof activeTab === "string" && activeTab.startsWith("addon:")) {
      const addonId = activeTab.slice("addon:".length) as RaseenAddonId;
      return RASEEN_ADDON_TITLES[addonId] || "وحدة معتمدة";
    }
    if (typeof activeTab === "string" && activeTab.startsWith("dynamic:")) {
      const modId = activeTab.slice("dynamic:".length);
      const found = dynamicModules.find((m) => m.id === modId);
      return found?.title || "قسم مخصص";
    }
    return TAB_TITLES[activeTab] || "تطبيق الموظفين";
  })();

  const totalMoreBadge = chatEnabled ? chatUnreadCount : 0;

  const directoryGroups: Array<{
    title: string;
    items: Array<{ id: ExecutiveTab; label: string; icon: React.ElementType; badge?: number }>;
  }> = [
    {
      title: "العمليات اليومية والمفاتيح",
      items: [
        { id: "key_management", label: "إدارة المفاتيح (24 مفتاح)", icon: KeyRound },
        ...(maintenanceAccess.visible
          ? [{ id: "maintenance" as ExecutiveTab, label: maintenanceAccess.title, icon: Wrench }]
          : []),
        { id: "employee_directory", label: "إدارة الموظفين", icon: Users },
        ...(chatEnabled
          ? [{ id: "employee_chat" as ExecutiveTab, label: "شات الموظفين", icon: MessageSquare, badge: chatUnreadCount }]
          : []),
        { id: "control_center", label: "مهامي (القيادة والسيطرة)", icon: Shield },
        { id: "site_handover", label: "استلام وتسليم الموقع", icon: ArrowRightLeft },
        { id: "radar", label: "رادار الحضور GPS", icon: Radar },
        { id: "attendance", label: "نسب الحضور", icon: Clock },
        { id: "shifts", label: "الورديات", icon: CalendarDays },
        { id: "completed_tours", label: "الجولات المنجزة", icon: ClipboardCheck },
      ],
    },
    {
      title: "الطلبات والتعاميم",
      items: [
        { id: "circulars", label: "التعاميم الرسمية", icon: FileText },
        { id: "leave_permissions", label: "استئذانات الأفراد", icon: FileClock },
        { id: "fingerprint_corrections", label: "طلبات تعديل البصمة", icon: Fingerprint },
        { id: "ministry_geofence", label: "نطاق المنشأة", icon: Compass },
      ],
    },
    {
      title: "الأمن والسلامة والمخالفات",
      items: [
        { id: "equipment", label: "معدات السلامة", icon: FireExtinguisher },
        { id: "fire_extinguishers", label: "معدات إطفاء الحريق", icon: Flame },
        { id: "violations", label: "إدارة المخالفات", icon: AlertOctagon },
        { id: "violation_monitoring", label: "سجل مخالفاتي", icon: FileWarning },
        { id: "incidents", label: "إدارة البلاغات", icon: ShieldAlert },
        { id: "risks", label: "المخاطر", icon: AlertTriangle },
        { id: "fire_training", label: "دليل طفايات الحريق والتدريب", icon: BookOpen },
        { id: "first_aid_center", label: "مركز الإسعافات الأولية", icon: HeartPulse },
        { id: "ai_intelligence_center", label: "مركز الذكاء الاصطناعي", icon: BrainCircuit },
      ],
    },
    {
      title: "الحساب والإعدادات والدعم",
      items: [
        { id: "employee_reports", label: "التقارير والإحصائيات", icon: BarChart2 },
        { id: "employee_settings", label: "الإعدادات", icon: Settings },
        { id: "support", label: "الدعم والمساعدة", icon: Headphones },
      ],
    },
  ];

  const publishedDynamic = dynamicModules.filter(
    (m) =>
      m.enabled &&
      m.published !== false &&
      !m.hiddenFromMenu &&
      (m.permissions?.visibleToRoles || []).includes("employee") &&
      m.targetApps !== "manager"
  );

  if (publishedDynamic.length > 0) {
    directoryGroups.unshift({
      title: "الأقسام المخصصة",
      items: publishedDynamic.map((m) => ({
        id: `dynamic:${m.id}` as ExecutiveTab,
        label: m.title,
        icon: getDynamicModuleLucideIcon(m.icon),
      })),
    });
  }

  if (visibleDevModules.length > 0) {
    directoryGroups.unshift({
      title: "مركز الهندسة والبرمجة",
      items: visibleDevModules.map((mod) => ({
        id: `dev:${mod.id}` as ExecutiveTab,
        label: mod.shortTitle || mod.title,
        icon: getDevCenterModuleIcon(mod.id),
      })),
    });
  }

  if (visibleAddons.length > 0) {
    directoryGroups.unshift({
      title: "الإضافات والوحدات المعتمدة",
      items: visibleAddons.map((addon) => ({
        id: `addon:${addon.id}` as ExecutiveTab,
        label: addon.title,
        icon: getRaseenAddonIcon(addon.id),
      })),
    });
  }

  const handleSelectNav = (tab: ExecutiveTab) => {
    setMoreOpen(false);
    onNavigate(tab);
  };

  const renderInnerAppFrame = (insidePhoneMockup: boolean) => (
    <div
      dir="rtl"
      data-employee-theme="ministry-green"
      className={`flex flex-col bg-[#edf4f3] text-slate-900 relative overflow-hidden ${
        insidePhoneMockup ? "h-full w-full" : "min-h-screen w-full"
      }`}
    >
      {/* iPhone Status Bar inside Mobile Preview Frame */}
      {insidePhoneMockup && (
        <div className="h-9 bg-[#0b5345] text-white flex items-center justify-between px-5 shrink-0 select-none">
          <span className="text-[11px] font-bold font-sans" dir="ltr">
            9:41
          </span>
          <div className="w-20 h-4 bg-black rounded-full" />
          <div className="flex items-center gap-1.5" dir="ltr">
            <Signal className="w-3 h-3" />
            <Wifi className="w-3 h-3" />
            <Battery className="w-3.5 h-3.5" />
          </div>
        </div>
      )}

      {/* Top Deep Teal App Bar (#0b5345) — Exact Match to Uploaded Reference Image 2 */}
      <header className="h-14 bg-[#0b5345] text-white px-3.5 flex items-center justify-between gap-2 shrink-0 z-30 shadow-sm">
        {isHome ? (
          <>
            {/* Right side (RTL): User Circular Avatar */}
            <button
              type="button"
              onClick={() => handleSelectNav("employee_settings")}
              className="w-9 h-9 rounded-full overflow-hidden border-2 border-white/60 bg-[#126b59] flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="الملف الشخصي والإعدادات"
            >
              {user?.avatarUrl ? (
                <img src={user.avatarUrl} alt={user.name} className="w-full h-full object-cover" />
              ) : (
                <UserIcon className="w-4 h-4 text-white" />
              )}
            </button>

            {/* Center: وزارة التجارة / فرع منطقة مكة المكرمة (Exact Match to Reference Image 2 Screen 3) */}
            <div className="flex-1 text-center min-w-0">
              <div className="text-sm font-black leading-tight truncate">
                {branding.organizationName || "وزارة التجارة"}
              </div>
              <div className="text-[10.5px] text-emerald-100/95 font-semibold truncate">
                {branding.departmentName || "فرع منطقة مكة المكرمة"}
              </div>
            </div>

            {/* Left side (RTL): Bell Notification Button with Red Badge */}
            <button
              type="button"
              onClick={() => handleSelectNav("employee_notifications")}
              className="relative w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              aria-label="الإشعارات"
            >
              <Bell className="w-5 h-5 text-white" />
              {unreadNotifications > 0 && (
                <span className="absolute top-1 left-1 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center border border-[#0b5345]">
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </button>
          </>
        ) : (
          <>
            {/* Right side (RTL): Hamburger Menu */}
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              aria-label="القائمة"
            >
              <Menu className="w-5 h-5 text-white" />
            </button>

            {/* Center: Current Screen Title */}
            <div className="flex-1 text-center min-w-0">
              <div className="text-sm font-black truncate">{resolvedTitle}</div>
            </div>

            {/* Left side (RTL): Back Arrow */}
            <button
              type="button"
              onClick={() => handleSelectNav("dashboard")}
              className="w-9 h-9 rounded-xl hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
              aria-label="رجوع إلى الرئيسية"
            >
              <ChevronRight className="w-5 h-5 text-white rotate-180" />
            </button>
          </>
        )}
      </header>

      {/* Main Scrollable Screen Body */}
      <main
        className={`flex-1 overflow-y-auto bg-[#edf4f3] ${
          insidePhoneMockup ? "pb-0" : "pb-16"
        }`}
      >
        {children}
      </main>

      {/* Exact Deep Teal Bottom Navigation Bar (#0b5345) — Matching Uploaded Reference Image 2 */}
      <nav
        className={`bg-[#0b5345] text-white border-t border-white/10 flex items-center justify-around py-2 px-2 shrink-0 z-30 ${
          insidePhoneMockup ? "" : "fixed bottom-0 left-0 right-0 shadow-xl"
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelectNav("dashboard")}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors cursor-pointer ${
            activeTab === "dashboard" ? "text-white font-black" : "text-white/65 hover:text-white"
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px]">الرئيسية</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectNav("employee_reports")}
          className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors cursor-pointer ${
            activeTab === "employee_reports" || activeTab === "attendance"
              ? "text-white font-black"
              : "text-white/65 hover:text-white"
          }`}
        >
          <BarChart2 className="w-5 h-5" />
          <span className="text-[10px]">التقارير</span>
        </button>

        <button
          type="button"
          onClick={() => handleSelectNav("employee_notifications")}
          className={`relative flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors cursor-pointer ${
            activeTab === "employee_notifications"
              ? "text-white font-black"
              : "text-white/65 hover:text-white"
          }`}
        >
          <span className="relative inline-flex">
            <Bell className="w-5 h-5" />
            {unreadNotifications > 0 && (
              <span className="absolute -top-1.5 -left-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center">
                {unreadNotifications > 99 ? "99+" : unreadNotifications}
              </span>
            )}
          </span>
          <span className="text-[10px]">الإشعارات</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`relative flex flex-col items-center gap-0.5 px-3 py-1 rounded-xl transition-colors cursor-pointer ${
            moreOpen ? "text-[#e5a93c] font-black" : "text-white/65 hover:text-white"
          }`}
        >
          <span className="relative inline-flex">
            <MoreHorizontal className="w-5 h-5" />
            {totalMoreBadge > 0 && (
              <span className="absolute -top-1.5 -left-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center">
                {totalMoreBadge > 99 ? "99+" : totalMoreBadge}
              </span>
            )}
          </span>
          <span className="text-[10px]">المزيد</span>
        </button>
      </nav>

      {/* Home Indicator inside iPhone Frame */}
      {insidePhoneMockup && (
        <div className="h-4 bg-[#0b5345] flex items-center justify-center pb-1 shrink-0">
          <div className="w-28 h-1 rounded-full bg-white/40" />
        </div>
      )}

      {/* Full Employee Directory Sheet ("المزيد") */}
      {moreOpen && (
        <div
          className={`${insidePhoneMockup ? "absolute" : "fixed"} inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-end justify-center`}
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-lg max-h-[84%] bg-[#f4f8f7] rounded-t-3xl shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 bg-[#08453a] text-white flex items-center justify-between shrink-0">
              <div>
                <div className="text-sm font-black">جميع خدمات تطبيق الموظفين</div>
                <div className="text-[10.5px] text-emerald-100/85">
                  {user?.name} · {user?.employeeId}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
                aria-label="إغلاق القائمة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {directoryGroups.map((group) => {
                const allowed = group.items.filter(
                  (it) => isPreviewAsEmployee || !user || canAccessTab(user, it.id)
                );
                if (allowed.length === 0) return null;
                return (
                  <div key={group.title} className="space-y-2">
                    <div className="text-[11px] font-black text-[#08453a] px-1">{group.title}</div>
                    <div className="grid grid-cols-2 gap-2">
                      {allowed.map((it) => {
                        const Icon = it.icon;
                        const active = activeTab === it.id;
                        return (
                          <button
                            key={it.id}
                            type="button"
                            onClick={() => handleSelectNav(it.id)}
                            className={`rounded-xl border px-3 py-2.5 flex items-center gap-2.5 text-right transition-colors cursor-pointer ${
                              active
                                ? "bg-[#08453a] text-white border-[#08453a]"
                                : "bg-white text-slate-800 border-[#dce8e4] hover:border-[#08453a]/40"
                            }`}
                          >
                            <Icon
                              className={`w-4 h-4 shrink-0 ${active ? "text-[#e5a93c]" : "text-[#08453a]"}`}
                            />
                            <span className="text-[11px] font-bold truncate flex-1">{it.label}</span>
                            {it.badge && it.badge > 0 ? (
                              <span className="min-w-[18px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center">
                                {it.badge}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setLoginSplashPreviewScreen("splash");
                }}
                className="w-full h-10 rounded-xl bg-white border border-[#0b5345]/25 text-[#0b5345] text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-4 h-4" />
                <span>معاينة شاشة البداية وتسجيل الدخول</span>
              </button>

              {!isPreviewAsEmployee && (
                <button
                  type="button"
                  onClick={logout}
                  className="w-full h-11 rounded-xl bg-[#fbe9e9] border border-rose-200 text-[#b91c1c] text-xs font-black flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>تسجيل الخروج</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Interactive Splash & Login Preview Modal (Matching Uploaded Reference Image 2 Screen 1 & 2) */}
      {loginSplashPreviewScreen && (
        <div
          className={`${insidePhoneMockup ? "absolute" : "fixed"} inset-0 z-50 bg-black/70 flex items-center justify-center overflow-y-auto`}
          onClick={() => setLoginSplashPreviewScreen(null)}
        >
          <div
            className="w-full max-w-[390px] h-full sm:h-auto sm:max-h-[92%] sm:rounded-3xl overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <EmployeeSplashLoginPreview
              mode="preview"
              initialScreen={loginSplashPreviewScreen}
              onClose={() => setLoginSplashPreviewScreen(null)}
            />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div dir="rtl" className="min-h-screen w-full bg-[#e6f0ee] flex flex-col">
      {/* Desktop-Only Compact Preview Toolbar with Quick Access to All 9 Reference Screens */}
      <div className="hidden lg:flex flex-col gap-2 px-5 py-2.5 bg-[#07382f] text-white border-b border-white/10 shrink-0">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs">
            <span className="font-black">تطبيق الموظفين — وزارة التجارة (فرع منطقة مكة المكرمة)</span>
            <span className="text-emerald-200/70">·</span>
            <span className="text-emerald-100/90">
              {isPreviewAsEmployee ? "معاينة تطبيق الموظفين" : `مرحباً ${user?.name || ""}`}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center p-0.5 rounded-lg bg-black/25 border border-white/10">
              <button
                type="button"
                onClick={() => setPhonePreviewMode(true)}
                className={`h-7 px-3 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  phonePreviewMode ? "bg-[#e5a93c] text-[#062922]" : "text-white/80 hover:text-white"
                }`}
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>معاينة الجوال</span>
              </button>
              <button
                type="button"
                onClick={() => setPhonePreviewMode(false)}
                className={`h-7 px-3 rounded-md text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  !phonePreviewMode ? "bg-[#e5a93c] text-[#062922]" : "text-white/80 hover:text-white"
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>ملء الشاشة</span>
              </button>
            </div>

            {isPreviewAsEmployee && onExitEmployeePreview && (
              <button
                type="button"
                onClick={onExitEmployeePreview}
                className="h-8 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                العودة لتطبيق المدير
              </button>
            )}
          </div>
        </div>

        {/* 1-Click Preview Strip for All Reference Screens inside iPhone Frame */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setLoginSplashPreviewScreen("splash")}
            className={`px-2.5 py-1 rounded-lg font-bold shrink-0 cursor-pointer transition-colors ${
              loginSplashPreviewScreen === "splash" ? "bg-[#e5a93c] text-[#062922]" : "bg-white/10 hover:bg-white/20 text-white"
            }`}
          >
            1. شاشة البداية
          </button>
          <button
            type="button"
            onClick={() => setLoginSplashPreviewScreen("login")}
            className={`px-2.5 py-1 rounded-lg font-bold shrink-0 cursor-pointer transition-colors ${
              loginSplashPreviewScreen === "login" ? "bg-[#e5a93c] text-[#062922]" : "bg-white/10 hover:bg-white/20 text-white"
            }`}
          >
            2. تسجيل الدخول
          </button>
          {(
            [
              { id: "dashboard", label: "3. الرئيسية" },
              { id: "employee_directory", label: "4. إدارة الموظفين" },
              { id: "violations", label: "5. إدارة المخالفات" },
              { id: "employee_reports", label: "6. التقارير والإحصائيات" },
              { id: "equipment", label: "7. معدات السلامة" },
              { id: "employee_settings", label: "8. الإعدادات" },
              { id: "support", label: "9. الدعم والمساعدة" },
              { id: "key_management", label: "إدارة المفاتيح (24)" },
            ] as Array<{ id: ExecutiveTab; label: string }>
          ).map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => {
                setLoginSplashPreviewScreen(null);
                handleSelectNav(sc.id);
              }}
              className={`px-2.5 py-1 rounded-lg font-bold shrink-0 cursor-pointer transition-colors ${
                !loginSplashPreviewScreen && activeTab === sc.id
                  ? "bg-white text-[#0b5345]"
                  : "bg-white/10 hover:bg-white/20 text-white"
              }`}
            >
              {sc.label}
            </button>
          ))}
        </div>
      </div>

      {/* Desktop iPhone Interactive Frame OR Full Responsive Mobile Viewport */}
      {phonePreviewMode ? (
        <>
          {/* On actual mobile/tablet (<lg), always full-screen native app */}
          <div className="lg:hidden flex-1 flex flex-col">
            {renderInnerAppFrame(false)}
          </div>

          {/* On desktop (>=lg), interactive iPhone mobile frame */}
          <div className="hidden lg:flex flex-1 items-center justify-center p-5 bg-gradient-to-b from-[#072f28] to-[#0c453a]">
            <div className="relative w-[396px] h-[820px] max-h-[88vh] bg-[#111615] rounded-[48px] p-[11px] shadow-2xl border-[3px] border-white/15 flex flex-col overflow-hidden">
              <div className="flex-1 rounded-[38px] overflow-hidden flex flex-col bg-[#f4f8f7]">
                {renderInnerAppFrame(true)}
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="flex-1 flex flex-col">
          {renderInnerAppFrame(false)}
        </div>
      )}
    </div>
  );
};
