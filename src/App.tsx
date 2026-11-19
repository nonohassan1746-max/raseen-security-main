import React, { Suspense, lazy, useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SettingsProvider, useSettings } from "./context/SettingsContext";
import { SplashScreen } from "./components/SplashScreen";
import { AuthScreen } from "./components/AuthScreen";
import { ExecutiveHeader } from "./components/ExecutiveHeader";
import { ExecutiveSidebar, ExecutiveTab } from "./components/ExecutiveSidebar";
import { ExecutiveFooter } from "./components/ExecutiveFooter";
import { CommandCenterDashboard } from "./components/CommandCenterDashboard";
import { PWAInstallModal } from "./components/PWAInstallModal";
import { WelcomeSplashOverlay } from "./components/WelcomeSplashOverlay";
import { EmployeeChatProvider, useEmployeeChat } from "./context/EmployeeChatContext";
import { canAccessTab, getDefaultLandingTabForUser, isOwnerUser, isPrimaryManagerUser } from "./utils/permissions";
import { useWebPush } from "./hooks/useWebPush";
import { useRadarExitMonitor } from "./hooks/useRadarExitMonitor";
import { useMinistryGeofenceMonitor } from "./hooks/useMinistryGeofenceMonitor";
import { useSyncRefresh } from "./utils/syncBus";
import { safeReadJson } from "./utils/fetchSessionInterceptor";
import {
  DevCenterModuleId,
  DynamicModuleDefinition,
  RadarNotification,
  RaseenAddonId,
  VisibleDevCenterModuleDTO,
  VisibleRaseenAddonDTO,
} from "./types";

const ShiftsView = lazy(() => import("./components/ShiftsView").then((m) => ({ default: m.ShiftsView })));
const LocationRadarView = lazy(() => import("./components/LocationRadarView").then((m) => ({ default: m.LocationRadarView })));
const EmployeesView = lazy(() => import("./components/EmployeesView").then((m) => ({ default: m.EmployeesView })));
const AttendanceView = lazy(() => import("./components/AttendanceView").then((m) => ({ default: m.AttendanceView })));
const ViolationsView = lazy(() => import("./components/ViolationsView").then((m) => ({ default: m.ViolationsView })));
const WarningsView = lazy(() => import("./components/WarningsView").then((m) => ({ default: m.WarningsView })));
const AchievementsView = lazy(() => import("./components/AchievementsView").then((m) => ({ default: m.AchievementsView })));
const MonthlyEvaluationView = lazy(() => import("./components/MonthlyEvaluationView").then((m) => ({ default: m.MonthlyEvaluationView })));
const ManagerAiAssistant = lazy(() => import("./components/ManagerAiAssistant").then((m) => ({ default: m.ManagerAiAssistant })));
const SystemSettingsView = lazy(() => import("./components/SystemSettingsView").then((m) => ({ default: m.SystemSettingsView })));
const IncidentsView = lazy(() => import("./components/IncidentsView").then((m) => ({ default: m.IncidentsView })));
const EquipmentView = lazy(() => import("./components/EquipmentView").then((m) => ({ default: m.EquipmentView })));
const RiskManagementView = lazy(() => import("./components/RiskManagementView").then((m) => ({ default: m.RiskManagementView })));
const ReportsView = lazy(() => import("./components/ReportsView").then((m) => ({ default: m.ReportsView })));
const SupportView = lazy(() => import("./components/SupportView").then((m) => ({ default: m.SupportView })));
const OfficialCircularsView = lazy(() => import("./components/OfficialCircularsView").then((m) => ({ default: m.OfficialCircularsView })));
const SiteHandoverView = lazy(() => import("./components/SiteHandoverView").then((m) => ({ default: m.SiteHandoverView })));
const FireExtinguishersView = lazy(() => import("./components/FireExtinguishersView").then((m) => ({ default: m.FireExtinguishersView })));
const FireSafetyTrainingView = lazy(() => import("./components/FireSafetyTrainingView").then((m) => ({ default: m.FireSafetyTrainingView })));
const DrillsPerformanceCenterView = lazy(() => import("./components/DrillsPerformanceCenterView").then((m) => ({ default: m.DrillsPerformanceCenterView })));
const ViolationMonitoringView = lazy(() => import("./components/ViolationMonitoringView").then((m) => ({ default: m.ViolationMonitoringView })));
const LeavePermissionsView = lazy(() => import("./components/LeavePermissionsView").then((m) => ({ default: m.LeavePermissionsView })));
const FingerprintCorrectionsView = lazy(() => import("./components/FingerprintCorrectionsView").then((m) => ({ default: m.FingerprintCorrectionsView })));
const FirstAidCenterView = lazy(() => import("./components/FirstAidCenterView").then((m) => ({ default: m.FirstAidCenterView })));
const AiIntelligenceCenterView = lazy(() => import("./components/AiIntelligenceCenterView").then((m) => ({ default: m.AiIntelligenceCenterView })));
const ControlCenterView = lazy(() => import("./components/ControlCenterView").then((m) => ({ default: m.ControlCenterView })));
const ManagersPermissionsView = lazy(() => import("./components/ManagersPermissionsView").then((m) => ({ default: m.ManagersPermissionsView })));
const ManagerReviewView = lazy(() => import("./components/ManagerReviewView").then((m) => ({ default: m.ManagerReviewView })));
const OwnerCenterView = lazy(() => import("./components/OwnerCenterView").then((m) => ({ default: m.OwnerCenterView })));
const MinistryGeofenceView = lazy(() => import("./components/MinistryGeofenceView").then((m) => ({ default: m.MinistryGeofenceView })));
const DynamicModuleView = lazy(() => import("./components/DynamicModuleView").then((m) => ({ default: m.DynamicModuleView })));
const RaseenAddonsWorkspace = lazy(() => import("./components/addons/RaseenAddonsWorkspace").then((m) => ({ default: m.RaseenAddonsWorkspace })));
const DevCenterWorkspace = lazy(() => import("./components/devcenter/DevCenterWorkspace").then((m) => ({ default: m.DevCenterWorkspace })));
const EmployeeChatView = lazy(() => import("./components/EmployeeChatView").then((m) => ({ default: m.EmployeeChatView })));
const KeyManagementView = lazy(() => import("./components/KeyManagementView").then((m) => ({ default: m.KeyManagementView })));
const MaintenanceView = lazy(() => import("./components/MaintenanceView").then((m) => ({ default: m.MaintenanceView })));
const EmployeeMobileShell = lazy(() => import("./components/employee/EmployeeMobileShell").then((m) => ({ default: m.EmployeeMobileShell })));
const EmployeeHomeScreen = lazy(() => import("./components/employee/EmployeeHomeScreen").then((m) => ({ default: m.EmployeeHomeScreen })));
const EmployeeReportsScreen = lazy(() => import("./components/employee/EmployeeReportsScreen").then((m) => ({ default: m.EmployeeReportsScreen })));
const EmployeeNotificationsScreen = lazy(() => import("./components/employee/EmployeeNotificationsScreen").then((m) => ({ default: m.EmployeeNotificationsScreen })));
const EmployeeSettingsSupportScreen = lazy(() => import("./components/employee/EmployeeSettingsSupportScreen").then((m) => ({ default: m.EmployeeSettingsSupportScreen })));
const EmployeeDirectoryScreen = lazy(() => import("./components/employee/EmployeeDirectoryScreen").then((m) => ({ default: m.EmployeeDirectoryScreen })));
const EmployeeViolationsScreen = lazy(() => import("./components/employee/EmployeeViolationsScreen").then((m) => ({ default: m.EmployeeViolationsScreen })));
const EmployeeSafetyEquipmentScreen = lazy(() => import("./components/employee/EmployeeSafetyEquipmentScreen").then((m) => ({ default: m.EmployeeSafetyEquipmentScreen })));
const EmployeeSupportHelpScreen = lazy(() => import("./components/employee/EmployeeSupportHelpScreen").then((m) => ({ default: m.EmployeeSupportHelpScreen })));
import {
  Home,
  MoreHorizontal,
  Wifi,
  Battery,
  Signal,
  FileText,
  ArrowRightLeft,
  Flame,
  AlertOctagon,
  AlertTriangle,
  Lock,
  ClipboardCheck,
  Eye,
  X,
  Shield,
  Users,
  Clock,
  Radar,
  ShieldAlert,
  FileClock,
  Fingerprint,
  CalendarDays,
  Headphones,
  Settings,
  MessageSquare,
  KeyRound,
  Wrench,
  Bell,
  LogOut,
} from "lucide-react";

const BOTTOM_TAB_META: Record<
  string,
  { label: string; shortLabel: string; icon: React.ElementType }
> = {
  dashboard: { label: "الرئيسية", shortLabel: "الرئيسية", icon: Home },
  control_center: { label: "القيادة", shortLabel: "القيادة", icon: Shield },
  employee_chat: { label: "شات الموظفين", shortLabel: "الشات", icon: MessageSquare },
  employees: { label: "الموظفون", shortLabel: "الموظفون", icon: Users },
  attendance: { label: "الحضور", shortLabel: "الحضور", icon: Clock },
  site_handover: { label: "استلام الموقع", shortLabel: "الموقع", icon: ArrowRightLeft },
  fire_extinguishers: { label: "الطفايات", shortLabel: "الطفايات", icon: Flame },
  circulars: { label: "التعاميم", shortLabel: "التعاميم", icon: FileText },
  radar: { label: "الرادار", shortLabel: "الرادار", icon: Radar },
  incidents: { label: "الحوادث", shortLabel: "الحوادث", icon: ShieldAlert },
  leave_permissions: { label: "الاستئذانات", shortLabel: "الاستئذان", icon: FileClock },
  fingerprint_corrections: { label: "البصمة", shortLabel: "البصمة", icon: Fingerprint },
  violations: { label: "المخالفات", shortLabel: "المخالفات", icon: AlertOctagon },
  shifts: { label: "الورديات", shortLabel: "الورديات", icon: CalendarDays },
  support: { label: "الدعم", shortLabel: "الدعم", icon: Headphones },
  settings: { label: "الإعدادات", shortLabel: "الإعدادات", icon: Settings },
  key_management: { label: "المفاتيح", shortLabel: "المفاتيح", icon: KeyRound },
  maintenance: { label: "الصيانة", shortLabel: "الصيانة", icon: Wrench },
  drills_center: { label: "مركز الفرضيات AI", shortLabel: "الفرضيات", icon: Shield },
};

const IsolatedMaintenanceOfficerShell: React.FC = () => {
  const { user, logout } = useAuth();
  const { branding } = useSettings();
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<RadarNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifs = React.useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await fetch(
        `/api/radar/notifications?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
        { cache: "no-store", headers: { "x-user-id": user.id, "x-user-role": user.role } }
      );
      if (res.ok) {
        const d = await safeReadJson<any>(res, {});
        const list: RadarNotification[] = Array.isArray(d.notifications) ? d.notifications : [];
        const maintOnly = list.filter((n) => String(n.type || "").startsWith("maintenance_"));
        setNotifications(maintOnly);
        setUnreadCount(maintOnly.filter((n) => !n.read).length);
      }
    } catch {
      // ignore
    }
  }, [user?.id, user?.role]);

  useEffect(() => {
    void loadNotifs();
  }, [loadNotifs]);

  useSyncRefresh(["maintenance", "notifications"], () => {
    void loadNotifs();
  });

  const markAllRead = async () => {
    if (!user?.id) return;
    await fetch("/api/radar/notifications/mark-read", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": user.id, "x-user-role": user.role },
      body: JSON.stringify({ role: user.role, userId: user.id }),
    }).catch(() => {});
    void loadNotifs();
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#f2f7fb] dark:bg-[#041221] flex flex-col">
      <header className="h-16 bg-[#0a2540] text-white border-b border-cyan-500/30 px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-40 shadow-md">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#0891b2] text-white flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-black truncate">
              قسم إدارة الصيانة — {branding.organizationName || "منظومة رَصِين"}
            </div>
            <div className="text-[11px] text-cyan-200 truncate">
              {user?.name} · حساب مسؤول الصيانة المخصص (معزول لقسم الصيانة فقط)
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 relative">
          <button
            type="button"
            onClick={() => setNotifOpen((o) => !o)}
            className="relative w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
            aria-label="إشعارات الصيانة"
          >
            <Bell className="w-5 h-5 text-cyan-200" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9.5px] font-mono font-black flex items-center justify-center">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={logout}
            className="h-10 px-3.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">تسجيل الخروج</span>
          </button>

          {notifOpen && (
            <div className="absolute top-12 left-0 w-80 sm:w-96 max-h-96 overflow-y-auto rounded-2xl bg-white dark:bg-[#081d33] text-slate-900 dark:text-white border border-slate-200 dark:border-[#184468] shadow-2xl p-3 space-y-2 z-50">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-[#184468]">
                <span className="text-xs font-black">إشعارات الصيانة ({notifications.length})</span>
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="text-[11px] font-bold text-[#0891b2] hover:underline cursor-pointer"
                >
                  تحديد الكل كمقروء
                </button>
              </div>
              {notifications.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">لا توجد إشعارات صيانة حالياً.</div>
              ) : (
                notifications.slice(0, 20).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-xl p-2.5 border text-right space-y-0.5 ${
                      n.read ? "bg-slate-50 dark:bg-[#06182c] border-slate-200" : "bg-cyan-50 border-cyan-200"
                    }`}
                  >
                    <div className="text-xs font-black text-slate-900 dark:text-white">{n.title}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{n.message}</div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-y-auto">
        <Suspense fallback={<TabLoadingFallback />}>
          <MaintenanceView isIsolatedOfficer />
        </Suspense>
      </main>
    </div>
  );
};

const TabLoadingFallback: React.FC = () => (
  <div dir="rtl" className="flex-1 flex items-center justify-center p-10 text-xs text-slate-500 dark:text-slate-300">
    <div className="flex items-center gap-2.5 bg-white/90 dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] px-4 py-2.5 rounded-2xl shadow-xs">
      <div className="w-4 h-4 rounded-full border-2 border-[#0891b2] border-t-transparent animate-spin" />
      <span className="font-bold">جاري تحميل القسم...</span>
    </div>
  </div>
);

const ChatToastNotificationBanner: React.FC<{ onOpenChat: (dmPeerId?: string | null) => void }> = ({
  onOpenChat,
}) => {
  const { latestToast, dismissToast } = useEmployeeChat();
  if (!latestToast) return null;
  return (
    <div
      dir="rtl"
      className="fixed top-20 left-4 right-4 sm:left-6 sm:right-auto sm:w-96 z-50 animate-fade-in"
    >
      <div className="rounded-2xl bg-[#0a2540] text-white border border-cyan-400/50 shadow-2xl p-3.5 flex items-start gap-3">
        <button
          type="button"
          onClick={() => {
            const peerId = latestToast.kind === "private" ? latestToast.peerUserId || null : null;
            dismissToast();
            onOpenChat(peerId);
          }}
          className="flex-1 flex items-start gap-2.5 text-right min-w-0 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-[#0891b2] text-white flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-300">
              <span>
                {latestToast.kind === "private"
                  ? "رسالة خاصة جديدة"
                  : "رسالة جديدة في شات الموظفين"}
              </span>
            </div>
            <div className="text-xs font-black text-white truncate">
              {latestToast.senderName}
            </div>
            <p className="text-[11px] text-slate-200 line-clamp-2 leading-snug">
              {latestToast.previewText}
            </p>
          </div>
        </button>
        <button
          type="button"
          onClick={dismissToast}
          className="p-1 text-slate-300 hover:text-white cursor-pointer shrink-0"
          aria-label="إغلاق التنبيه"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const ManagerKeyNotificationToast: React.FC<{ onOpenKeyManagement: () => void }> = ({
  onOpenKeyManagement,
}) => {
  const { user } = useAuth();
  const isManager = Boolean(user && user.role === "manager" && user.status === "active" && !user.isArchived);
  const [toastNotif, setToastNotif] = useState<RadarNotification | null>(null);
  const seenIdsRef = React.useRef<Set<string>>(new Set());
  const initializedRef = React.useRef(false);

  const checkLatestKeyNotification = React.useCallback(async () => {
    if (!isManager || !user?.id) return;
    try {
      const res = await fetch(
        `/api/radar/notifications?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`,
        {
          cache: "no-store",
          headers: { "x-user-id": user.id, "x-user-role": user.role },
        }
      );
      if (!res.ok) return;
      const d = await safeReadJson<any>(res, {});
      const list: RadarNotification[] = Array.isArray(d.notifications) ? d.notifications : [];
      const keyNotifs = list.filter(
        (n) => n.type === "key_handover_complete" || n.type === "key_handover_missing"
      );
      if (!initializedRef.current) {
        keyNotifs.forEach((n) => seenIdsRef.current.add(n.id));
        initializedRef.current = true;
        return;
      }
      const fresh = keyNotifs.find((n) => !n.read && !seenIdsRef.current.has(n.id));
      if (fresh) {
        seenIdsRef.current.add(fresh.id);
        setToastNotif(fresh);
      }
    } catch {
      // ignore
    }
  }, [isManager, user?.id, user?.role]);

  useEffect(() => {
    void checkLatestKeyNotification();
  }, [checkLatestKeyNotification]);

  useSyncRefresh(
    ["key_management", "notifications"],
    () => {
      void checkLatestKeyNotification();
    },
    isManager
  );

  useEffect(() => {
    if (!toastNotif) return;
    const timer = window.setTimeout(() => setToastNotif(null), 12000);
    return () => window.clearTimeout(timer);
  }, [toastNotif]);

  if (!isManager || !toastNotif) return null;
  const isSuccess = toastNotif.type === "key_handover_complete";

  return (
    <div
      dir="rtl"
      className="fixed top-20 left-4 right-4 sm:left-6 sm:right-auto sm:w-[420px] z-50"
    >
      <div
        className={`rounded-2xl border shadow-2xl p-4 flex items-start gap-3 text-white ${
          isSuccess
            ? "bg-emerald-700 border-emerald-400/60"
            : "bg-rose-700 border-rose-300/70"
        }`}
      >
        <button
          type="button"
          onClick={() => {
            setToastNotif(null);
            onOpenKeyManagement();
          }}
          className="flex-1 flex items-start gap-3 text-right min-w-0 cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-xs font-black text-white">{toastNotif.title}</div>
            <p className="text-[11px] text-white/95 leading-relaxed line-clamp-3">
              {toastNotif.message}
            </p>
            <div className="text-[10.5px] font-bold text-white/90 underline">
              اضغط لفتح لوحة حالة المفاتيح والتفاصيل
            </div>
          </div>
        </button>
        <button
          type="button"
          onClick={() => setToastNotif(null)}
          className="p-1 text-white/80 hover:text-white cursor-pointer shrink-0"
          aria-label="إغلاق الإشعار"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

const MobileMenuBadgeIcon: React.FC = () => {
  const { unreadCount, chatEnabled } = useEmployeeChat();
  const { user } = useAuth();
  const showBadge =
    Boolean(user && user.status === "active" && !user.isArchived && user.role !== "owner" && chatEnabled) &&
    unreadCount > 0;
  return (
    <span className="relative inline-flex">
      <MoreHorizontal className="w-5 h-5" />
      {showBadge && (
        <span className="absolute -top-1.5 -left-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </span>
  );
};

const BottomTabIconWithBadge: React.FC<{ tabId: string; icon: React.ElementType; compact?: boolean }> = ({
  tabId,
  icon: Icon,
  compact = false,
}) => {
  const { unreadCount, chatEnabled } = useEmployeeChat();
  const showBadge = tabId === "employee_chat" && chatEnabled && unreadCount > 0;
  return (
    <span className="relative inline-flex">
      <Icon className={compact ? "w-4 h-4" : "w-5 h-5"} />
      {showBadge && (
        <span className="absolute -top-1.5 -left-2 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-mono font-black flex items-center justify-center">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </span>
  );
};

function MainDashboard() {
  const {
    user,
    authModalOpen,
    authModalMode,
    pendingRegistration,
    openAuthModal,
    closeAuthModal,
  } = useAuth();
  const {
    refreshBranding,
    refreshSettings,
    activeAppDesign,
    sharedSettings,
    refreshAppDesign,
    ultimateRuntime,
    refreshUltimateRuntime,
  } = useSettings();
  const [dismissedWelcomeKey, setDismissedWelcomeKey] = useState<string | null>(null);
  useWebPush();
  const radarExitMonitor = useRadarExitMonitor();
  const ministryGeofenceMonitor = useMinistryGeofenceMonitor();
  const [activeTab, setActiveTab] = useState<ExecutiveTab>("dashboard");
  const [focusedViolationId, setFocusedViolationId] = useState<string | null>(null);
  const [focusedDmPeerId, setFocusedDmPeerId] = useState<string | null>(null);
  const [radarExitFocusSignal, setRadarExitFocusSignal] = useState<number>(0);
  const [authBannerNotice, setAuthBannerNotice] = useState<string | null>(null);

  const isApprovedActiveUser = Boolean(user && user.status === "active" && !user.isArchived);
  const [dynamicModules, setDynamicModules] = useState<DynamicModuleDefinition[]>([]);
  const [dynamicModulesLoaded, setDynamicModulesLoaded] = useState(false);
  const [visibleAddons, setVisibleAddons] = useState<VisibleRaseenAddonDTO[]>([]);
  const [visibleAddonsLoaded, setVisibleAddonsLoaded] = useState(false);
  const [visibleDevModules, setVisibleDevModules] = useState<VisibleDevCenterModuleDTO[]>([]);
  const [visibleDevModulesLoaded, setVisibleDevModulesLoaded] = useState(false);

  const fetchDynamicModules = React.useCallback(async () => {
    if (!isApprovedActiveUser || !user?.id) {
      setDynamicModules([]);
      setDynamicModulesLoaded(false);
      return;
    }
    try {
      const res = await fetch("/api/dynamic-modules", { cache: "no-store" });
      if (res.ok) {
        const data = await safeReadJson<any>(res, {});
        setDynamicModules(Array.isArray(data.modules) ? data.modules : []);
        setDynamicModulesLoaded(true);
      }
    } catch {
      // ignore transient error
    }
  }, [isApprovedActiveUser, user?.id]);

  const fetchVisibleAddons = React.useCallback(async () => {
    if (!isApprovedActiveUser || !user?.id) {
      setVisibleAddons([]);
      setVisibleAddonsLoaded(false);
      return;
    }
    try {
      const res = await fetch("/api/addons/visible", { cache: "no-store" });
      if (res.ok) {
        const data = await safeReadJson<any>(res, {});
        setVisibleAddons(Array.isArray(data.addons) ? data.addons : []);
        setVisibleAddonsLoaded(true);
      }
    } catch {
      // ignore transient error
    }
  }, [isApprovedActiveUser, user?.id]);

  const fetchVisibleDevModules = React.useCallback(async () => {
    if (!isApprovedActiveUser || !user?.id) {
      setVisibleDevModules([]);
      setVisibleDevModulesLoaded(false);
      return;
    }
    try {
      const res = await fetch("/api/dev-center/visible", { cache: "no-store" });
      if (res.ok) {
        const data = await safeReadJson<any>(res, {});
        setVisibleDevModules(Array.isArray(data.modules) ? data.modules : []);
        setVisibleDevModulesLoaded(true);
      }
    } catch {
      // ignore transient error
    }
  }, [isApprovedActiveUser, user?.id]);

  useEffect(() => {
    if (isApprovedActiveUser && user?.id) {
      void refreshBranding(user);
      void refreshAppDesign(user);
      void refreshUltimateRuntime(user);
      void fetchDynamicModules();
      void fetchVisibleAddons();
      void fetchVisibleDevModules();
    } else {
      void refreshBranding(null);
      void refreshAppDesign(null);
      void refreshUltimateRuntime(null);
      setDynamicModules([]);
      setDynamicModulesLoaded(false);
      setVisibleAddons([]);
      setVisibleAddonsLoaded(false);
      setVisibleDevModules([]);
      setVisibleDevModulesLoaded(false);
    }
  }, [
    isApprovedActiveUser,
    user?.id,
    user?.role,
    refreshBranding,
    refreshAppDesign,
    refreshUltimateRuntime,
    fetchDynamicModules,
    fetchVisibleAddons,
    fetchVisibleDevModules,
  ]);

  useSyncRefresh(
    ["dev_center", "addons", "dynamic_modules", "settings", "branding", "app_design", "employees", "*"],
    () => {
      if (isApprovedActiveUser && user?.id) {
        void fetchDynamicModules();
        void fetchVisibleAddons();
        void fetchVisibleDevModules();
        void refreshSettings();
        void refreshBranding(user);
        void refreshAppDesign(user);
        void refreshUltimateRuntime(user);
      }
    },
    isApprovedActiveUser
  );

  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [deviceFrameMode, setDeviceFrameMode] = useState<"phone" | "fullscreen">("fullscreen");
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const managerDefaultSetRef = React.useRef<string | null>(null);
  const hasUserNavigatedRef = React.useRef<boolean>(false);
  const designLandingAppliedRef = React.useRef<string | null>(null);
  const isManager = isApprovedActiveUser && user?.role === "manager";
  const isPrimaryManager = isApprovedActiveUser && isPrimaryManagerUser(user);
  const isOwner = isApprovedActiveUser && isOwnerUser(user);
  const effectiveDesign = isOwner ? null : activeAppDesign;

  const isTabBlockedByDesign = React.useCallback(
    (tabId: ExecutiveTab | string) => {
      if (isOwner || !effectiveDesign) return false;
      if (tabId === "owner_center" || tabId === "support") return false;
      if (effectiveDesign.hiddenTabs?.includes(tabId)) return true;
      if (
        effectiveDesign.features?.enableAiAssistant === false &&
        (tabId === "ai_intelligence_center" || tabId === "ai_assistant")
      ) {
        return true;
      }
      return false;
    },
    [isOwner, effectiveDesign]
  );

  const [stagingPreviewActive, setStagingPreviewActive] = useState(false);
  const [previewPerspective, setPreviewPerspective] = useState<"manager" | "employee">("manager");
  const [releaseStatus, setReleaseStatus] = useState<{
    publishedVersion: string;
    stagingVersion?: string;
    holdUpdatesFromEmployees?: boolean;
    status?: string;
  } | null>(null);

  const fetchReleaseStatus = React.useCallback(async () => {
    if (!user?.id || !isPrimaryManager) {
      setReleaseStatus(null);
      return;
    }
    try {
      const res = await fetch("/api/release-status", {
        cache: "no-store",
        headers: {
          "x-user-id": user.id,
          "x-user-role": user.role,
        },
      });
      if (res.ok) {
        const json = await res.json();
        setReleaseStatus(json);
      }
    } catch {
      // ignore
    }
  }, [user?.id, user?.role, isPrimaryManager]);

  useEffect(() => {
    fetchReleaseStatus();
  }, [fetchReleaseStatus]);

  // Handle deep-link query params & initial role-aware landing tab
  React.useEffect(() => {
    let hasExplicitTab = false;
    try {
      const params = new URLSearchParams(window.location.search);
      const portal = params.get("portal");
      const tab = params.get("tab") as ExecutiveTab | null;
      const violationId = params.get("violationId");
      const dmPeerId = params.get("dmPeerId");
      if (
        !isApprovedActiveUser &&
        (portal === "owner" || window.location.hash === "#owner")
      ) {
        openAuthModal("owner_login");
      }
      if (tab === "managers_permissions" && isPrimaryManager) {
        setActiveTab("managers_permissions");
        hasExplicitTab = true;
      } else if (tab === "control_center" && canAccessTab(user, "control_center")) {
        setActiveTab("control_center");
        hasExplicitTab = true;
      } else if (tab === "violation_monitoring" && canAccessTab(user, "violation_monitoring")) {
        setActiveTab("violation_monitoring");
        if (violationId) setFocusedViolationId(violationId);
        hasExplicitTab = true;
      } else if (tab === "site_handover" && canAccessTab(user, "site_handover")) {
        setActiveTab("site_handover");
        hasExplicitTab = true;
      } else if (tab === "leave_permissions" && canAccessTab(user, "leave_permissions")) {
        setActiveTab("leave_permissions");
        hasExplicitTab = true;
      } else if (tab === "fingerprint_corrections" && canAccessTab(user, "fingerprint_corrections")) {
        setActiveTab("fingerprint_corrections");
        hasExplicitTab = true;
      } else if (tab === "first_aid_center" && canAccessTab(user, "first_aid_center")) {
        setActiveTab("first_aid_center");
        hasExplicitTab = true;
      } else if (tab === "ai_intelligence_center" && canAccessTab(user, "ai_intelligence_center")) {
        setActiveTab("ai_intelligence_center");
        hasExplicitTab = true;
      } else if (tab === "radar" && canAccessTab(user, "radar")) {
        setActiveTab("radar");
        hasExplicitTab = true;
      } else if (tab === "attendance" && canAccessTab(user, "attendance")) {
        setActiveTab("attendance");
        hasExplicitTab = true;
      } else if (tab === "ministry_geofence" && canAccessTab(user, "ministry_geofence")) {
        setActiveTab("ministry_geofence");
        hasExplicitTab = true;
      } else if (tab === "employee_chat" && canAccessTab(user, "employee_chat")) {
        setActiveTab("employee_chat");
        if (dmPeerId) setFocusedDmPeerId(dmPeerId);
        hasExplicitTab = true;
      } else if (tab === "key_management" && canAccessTab(user, "key_management")) {
        setActiveTab("key_management");
        hasExplicitTab = true;
      } else if (tab === "maintenance" && canAccessTab(user, "maintenance")) {
        setActiveTab("maintenance");
        hasExplicitTab = true;
      }
      if (tab || violationId || dmPeerId) {
        window.history.replaceState({}, "", window.location.pathname);
      }
    } catch {
      //
    }

    if (!isApprovedActiveUser) {
      managerDefaultSetRef.current = null;
      hasUserNavigatedRef.current = false;
      designLandingAppliedRef.current = null;
      setActiveTab("dashboard");
      return;
    }

    if (!hasExplicitTab && user?.id && managerDefaultSetRef.current !== user.id) {
      managerDefaultSetRef.current = user.id;
      hasUserNavigatedRef.current = false;
      designLandingAppliedRef.current = null;
      setActiveTab(getDefaultLandingTabForUser(user));
    }
  }, [isApprovedActiveUser, user?.id, user?.role, isPrimaryManager]);

  // Apply configured design landing tab once on initial load if permitted
  React.useEffect(() => {
    if (!isApprovedActiveUser || !user?.id || isOwner) return;
    if (hasUserNavigatedRef.current) return;
    const desiredLanding = effectiveDesign?.defaultLandingTab as ExecutiveTab | undefined;
    if (
      desiredLanding &&
      designLandingAppliedRef.current !== `${user.id}:${desiredLanding}` &&
      canAccessTab(user, desiredLanding) &&
      !isTabBlockedByDesign(desiredLanding)
    ) {
      designLandingAppliedRef.current = `${user.id}:${desiredLanding}`;
      setActiveTab(desiredLanding);
    }
  }, [
    isApprovedActiveUser,
    user,
    isOwner,
    effectiveDesign?.defaultLandingTab,
    isTabBlockedByDesign,
  ]);

  // If live permissions change and current tab becomes restricted, move to an allowed tab immediately
  React.useEffect(() => {
    if (!isApprovedActiveUser) {
      if (activeTab !== "dashboard") setActiveTab("dashboard");
      return;
    }
    if (typeof activeTab === "string" && activeTab.startsWith("dynamic:")) {
      if (dynamicModulesLoaded) {
        const modId = activeTab.slice("dynamic:".length);
        const found = dynamicModules.find(
          (m) => m.id === modId && m.enabled && (user?.role === "owner" || m.published !== false)
        );
        if (!found) {
          setActiveTab(getDefaultLandingTabForUser(user));
        }
      }
      return;
    }
    if (typeof activeTab === "string" && activeTab.startsWith("addon:")) {
      if (visibleAddonsLoaded && user?.role !== "owner") {
        const addonId = activeTab.slice("addon:".length);
        const allowed = visibleAddons.some((a) => a.id === addonId);
        if (!allowed) {
          setActiveTab(getDefaultLandingTabForUser(user));
        }
      }
      return;
    }
    if (typeof activeTab === "string" && activeTab.startsWith("dev:")) {
      if (visibleDevModulesLoaded && user?.role !== "owner") {
        const devId = activeTab.slice("dev:".length);
        const allowed = visibleDevModules.some((m) => m.id === devId);
        if (!allowed) {
          setActiveTab(getDefaultLandingTabForUser(user));
        }
      }
      return;
    }
    if (user && !canAccessTab(user, activeTab)) {
      setActiveTab(getDefaultLandingTabForUser(user));
    }
  }, [
    isApprovedActiveUser,
    user,
    activeTab,
    dynamicModules,
    dynamicModulesLoaded,
    visibleAddons,
    visibleAddonsLoaded,
    visibleDevModules,
    visibleDevModulesLoaded,
  ]);

  // Handle Service Worker notification click message when app is already open
  React.useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === "NOTIFICATION_CLICK") {
        const payloadData = event.data?.data || {};
        if (payloadData.type === "violation" && payloadData.violationId) {
          setFocusedViolationId(payloadData.violationId);
          setActiveTab("violation_monitoring");
          setShowMobileMenu(false);
        } else if (payloadData.type === "site_handover") {
          setActiveTab("site_handover");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "permission_request" ||
          payloadData.type === "permission_decision"
        ) {
          setActiveTab("leave_permissions");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "fingerprint_correction_request" ||
          payloadData.type === "fingerprint_correction_decision"
        ) {
          setActiveTab("fingerprint_corrections");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "control_task_assigned" ||
          payloadData.type === "control_task_update"
        ) {
          setActiveTab("control_center");
          setShowMobileMenu(false);
        } else if (payloadData.type === "radar_exit_alert") {
          setRadarExitFocusSignal((s) => s + 1);
          setActiveTab("radar");
          setShowMobileMenu(false);
        } else if (payloadData.type === "employee_exit_warning") {
          setActiveTab("attendance");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "ministry_geofence" ||
          payloadData.type === "ministry_geofence_exit" ||
          payloadData.type === "ministry_geofence_return"
        ) {
          setActiveTab("ministry_geofence");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "employee_chat" ||
          payloadData.type === "employee_private_chat"
        ) {
          if (payloadData.dmPeerId) {
            setFocusedDmPeerId(String(payloadData.dmPeerId));
          }
          setActiveTab("employee_chat");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "key_handover_complete" ||
          payloadData.type === "key_handover_missing"
        ) {
          setActiveTab("key_management");
          setShowMobileMenu(false);
        } else if (
          payloadData.type === "maintenance_created" ||
          payloadData.type === "maintenance_updated" ||
          payloadData.type === "maintenance_project" ||
          payloadData.type === "maintenance_closed"
        ) {
          setActiveTab("maintenance");
          setShowMobileMenu(false);
        }
      }
    };
    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleSwMessage);
  }, []);

  const navigateTo = (tab: ExecutiveTab) => {
    if (!isApprovedActiveUser) {
      setShowMobileMenu(false);
      if (tab === "dashboard") {
        setActiveTab("dashboard");
        return;
      }
      setActiveTab("dashboard");
      setAuthBannerNotice(
        pendingRegistration && pendingRegistration.status === "pending_activation"
          ? "طلب تفعيل حسابك بانتظار موافقة المدير. لا يمكنك استخدام أي خدمات داخل التطبيق حتى يتم اعتماد حسابك."
          : "الخدمات مقفلة للزوار. يرجى إنشاء حساب جديد أو تسجيل الدخول بحساب معتمد من المدير لاستخدام خدمات التطبيق."
      );
      openAuthModal(pendingRegistration ? "login" : "register");
      return;
    }
    if (!canAccessTab(user, tab)) {
      setActiveTab(getDefaultLandingTabForUser(user));
      setShowMobileMenu(false);
      return;
    }
    hasUserNavigatedRef.current = true;
    setActiveTab(tab);
    setShowMobileMenu(false);
    radarExitMonitor.refreshExitStatus();
  };

  const renderExitMonitorBanner = () => {
    if (!isManager && !isOwner && radarExitMonitor.isOutsideWithoutCheckout && radarExitMonitor.activeExitAlert) {
      const al = radarExitMonitor.activeExitAlert;
      return (
        <div
          className="mx-3 mt-3 bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/40 rounded-2xl p-3.5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-right"
          dir="rtl"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <h4 className="text-xs sm:text-sm font-black text-rose-900 dark:text-rose-100">
                تنبيه الرادار: خرجت من نطاق العمل دون تسجيل بصمة خروج!
              </h4>
              <p className="text-[11px] sm:text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                تم رصد مغادرتك نطاق <strong>{al.branchName}</strong> الساعة{" "}
                <span className="font-mono font-bold">{al.exitTime}</span> (على بُعد{" "}
                <span className="font-mono font-bold">{al.distanceMeters}م</span>). تسليم الوردية لا يُغني عن تسجيل بصمة الخروج الفعلية.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigateTo("attendance")}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              تسجيل بصمة الخروج
            </button>
            <button
              type="button"
              onClick={() => navigateTo("radar")}
              className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#081d33] hover:bg-rose-100 dark:hover:bg-rose-900/50 border border-rose-300 dark:border-rose-500/40 text-rose-800 dark:text-rose-200 text-xs font-bold cursor-pointer"
            >
              فتح الرادار
            </button>
          </div>
        </div>
      );
    }

    if (isManager && radarExitMonitor.pendingManagerCount > 0) {
      return (
        <div
          className="mx-3 mt-3 bg-amber-50 dark:bg-amber-950/60 border border-rose-300 dark:border-rose-500/40 rounded-2xl p-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-right"
          dir="rtl"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
              <AlertOctagon className="w-4 h-4" />
            </div>
            <div className="text-xs text-slate-900 dark:text-slate-100">
              <span className="font-black text-rose-800 dark:text-rose-300">
                يوجد {radarExitMonitor.pendingManagerCount} تنبيه خروج من نطاق الرادار بدون بصمة خروج
              </span>{" "}
              <span className="text-slate-600 dark:text-slate-300">
                — يبقى التنبيه محفوظاً لديك حتى المراجعة والتحقق وإغلاقه.
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setRadarExitFocusSignal((s) => s + 1);
              navigateTo("radar");
            }}
            className="px-3.5 py-1.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer shrink-0 transition-colors"
          >
            مراجعة التنبيهات الآن
          </button>
        </div>
      );
    }

    return null;
  };

  const isIsolatedMaintenanceOfficer =
    isApprovedActiveUser && Boolean(user?.maintenanceOnlyAccess) && user?.role !== "owner";
  const isPreviewAsEmployee = isPrimaryManager && stagingPreviewActive && previewPerspective === "employee";
  const isEmployeeAppExperience =
    !isIsolatedMaintenanceOfficer &&
    ((isApprovedActiveUser && user?.role === "employee") || isPreviewAsEmployee);

  const renderStagingControlBar = () => {
    if (!isPrimaryManager) return null;

    if (stagingPreviewActive) {
      return (
        <div
          dir="rtl"
          className="mx-3 mt-3 bg-[#0a2540] text-white border border-cyan-400/40 rounded-2xl px-4 py-2.5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2.5 text-xs">
            <Eye className="w-4 h-4 text-cyan-300 shrink-0" />
            <span className="font-black">
              معاينة النسخة التجريبية ({releaseStatus?.stagingVersion || "v2.0.0-rc1"})
            </span>
            <span className="text-cyan-200/85 hidden sm:inline">
              · المنظور الحالي: {isPreviewAsEmployee ? "محاكاة واجهة الموظف" : "واجهة المدير"}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-white/10 rounded-xl p-0.5 border border-white/15">
              <button
                type="button"
                onClick={() => setPreviewPerspective("manager")}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  !isPreviewAsEmployee
                    ? "bg-[#0891b2] text-white"
                    : "text-cyan-100 hover:text-white"
                }`}
              >
                منظور المدير
              </button>
              <button
                type="button"
                onClick={() => {
                  setPreviewPerspective("employee");
                  if (activeTab === "manager_review" || activeTab === "managers_permissions" || activeTab === "employees" || activeTab === "settings" || activeTab === "reports") {
                    setActiveTab("site_handover");
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                  isPreviewAsEmployee
                    ? "bg-amber-400 text-slate-950"
                    : "text-cyan-100 hover:text-white"
                }`}
              >
                محاكاة واجهة الموظف
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setPreviewPerspective("manager");
                setActiveTab("manager_review");
              }}
              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              <span>مركز المراجعة والاعتماد</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStagingPreviewActive(false);
                setPreviewPerspective("manager");
                setActiveTab("manager_review");
              }}
              className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إنهاء المعاينة</span>
            </button>
          </div>
        </div>
      );
    }

    if (releaseStatus?.holdUpdatesFromEmployees && activeTab !== "manager_review") {
      return (
        <div
          dir="rtl"
          className="mx-3 mt-3 bg-cyan-50 dark:bg-[#082440] border border-cyan-300 dark:border-cyan-500/40 rounded-2xl px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-right"
        >
          <div className="flex items-center gap-2 text-xs text-slate-900 dark:text-slate-100">
            <ClipboardCheck className="w-4 h-4 text-[#0891b2] dark:text-cyan-300 shrink-0" />
            <span>
              <strong>وضع المراجعة والإشراف مفعّل:</strong> توجد نسخة تجريبية ({releaseStatus.stagingVersion}) بانتظار المراجعة والاعتماد النهائي قبل النشر للموظفين.
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigateTo("manager_review")}
            className="px-3.5 py-1.5 rounded-xl bg-[#0a2540] hover:bg-[#0e3459] text-white text-xs font-bold cursor-pointer shrink-0 whitespace-nowrap"
          >
            فتح وضع المراجعة والاعتماد
          </button>
        </div>
      );
    }

    return null;
  };

  // Active view content component (strictly permission-enforced)
  const renderActiveView = () => {
    if (!isApprovedActiveUser) {
      return (
        <CommandCenterDashboard
          onNavigate={navigateTo}
          onOpenAlertDetails={() => navigateTo("incidents")}
        />
      );
    }

    if (!canAccessTab(user, activeTab) || isTabBlockedByDesign(activeTab)) {
      const fallbackTab = getDefaultLandingTabForUser(user);
      const safeFallback = isTabBlockedByDesign(fallbackTab) ? "dashboard" : fallbackTab;
      const blockedByDesign = canAccessTab(user, activeTab) && isTabBlockedByDesign(activeTab);
      return (
        <div className="p-6 max-w-xl mx-auto mt-10" dir="rtl">
          <div className="bg-white dark:bg-[#09213a] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              {blockedByDesign
                ? "هذا القسم مخفي حالياً وفق إعدادات التطبيق المعتمدة"
                : "صلاحية مقيدة — لا تملك صلاحية الوصول إلى هذا القسم"}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {blockedByDesign
                ? "تم إخفاء هذا القسم أو تعطيله من مركز المالك لهذا التطبيق."
                : "هذا القسم غير مدرج ضمن الصلاحيات الممنوحة لحسابك من قِبل المدير الأساسي للمنظومة."}
            </p>
            <button
              type="button"
              onClick={() => navigateTo(safeFallback)}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
            >
              الانتقال إلى قسمي المسموح
            </button>
          </div>
        </div>
      );
    }

    const defaultHome = getDefaultLandingTabForUser(user);

    if (typeof activeTab === "string" && activeTab.startsWith("dev:")) {
      const devId = activeTab.slice("dev:".length) as DevCenterModuleId;
      const isAllowed = user?.role === "owner" || visibleDevModules.some((m) => m.id === devId);
      if (isAllowed) {
        return (
          <DevCenterWorkspace
            key={devId}
            moduleId={devId}
            onBack={() => navigateTo(defaultHome)}
          />
        );
      }
      return (
        <CommandCenterDashboard
          onNavigate={navigateTo}
          onOpenAlertDetails={() => navigateTo("incidents")}
        />
      );
    }

    if (typeof activeTab === "string" && activeTab.startsWith("addon:")) {
      const addonId = activeTab.slice("addon:".length) as RaseenAddonId;
      const isAllowed = user?.role === "owner" || visibleAddons.some((a) => a.id === addonId);
      if (isAllowed) {
        return (
          <RaseenAddonsWorkspace
            key={addonId}
            addonId={addonId}
            onBack={() => navigateTo(defaultHome)}
            onNavigate={navigateTo}
          />
        );
      }
      return (
        <CommandCenterDashboard
          onNavigate={navigateTo}
          onOpenAlertDetails={() => navigateTo("incidents")}
        />
      );
    }

    if (typeof activeTab === "string" && activeTab.startsWith("dynamic:")) {
      const modId = activeTab.slice("dynamic:".length);
      const matchedModule = dynamicModules.find(
        (m) => m.id === modId && m.enabled && (user?.role === "owner" || m.published !== false)
      );
      if (matchedModule) {
        return (
          <DynamicModuleView
            key={matchedModule.id}
            module={matchedModule}
            onBack={() => navigateTo(defaultHome)}
          />
        );
      }
      return (
        <CommandCenterDashboard
          onNavigate={navigateTo}
          onOpenAlertDetails={() => navigateTo("incidents")}
        />
      );
    }

    switch (activeTab) {
      case "owner_center":
        return isOwner ? <OwnerCenterView /> : null;
      case "managers_permissions":
        return isPrimaryManager ? (
          <ManagersPermissionsView onBack={() => navigateTo(defaultHome)} />
        ) : null;
      case "manager_review":
        return isPrimaryManager ? (
          <ManagerReviewView
            onBack={() => navigateTo(defaultHome)}
            onNavigate={(t) => navigateTo(t)}
            isStagingPreviewActive={stagingPreviewActive}
            previewPerspective={previewPerspective}
            onEnterStagingPreview={(perspective, targetTab) => {
              setStagingPreviewActive(true);
              setPreviewPerspective(perspective);
              if (targetTab) {
                setActiveTab(targetTab);
              }
            }}
            onExitStagingPreview={() => {
              setStagingPreviewActive(false);
              setPreviewPerspective("manager");
            }}
          />
        ) : null;
      case "control_center":
        return <ControlCenterView onNavigate={navigateTo} />;
      case "employee_chat":
        return (
          <EmployeeChatView
            onBack={() => navigateTo(defaultHome)}
            initialDmPeerId={focusedDmPeerId}
            onConsumeDmPeerId={() => setFocusedDmPeerId(null)}
          />
        );
      case "key_management":
        return (
          <KeyManagementView
            onBack={() => navigateTo(defaultHome)}
            forceEmployeeView={isPreviewAsEmployee}
          />
        );
      case "maintenance":
        return (
          <MaintenanceView
            onBack={() => navigateTo(defaultHome)}
            isEmployeeMobile={isEmployeeAppExperience}
          />
        );
      case "employee_reports":
        return <EmployeeReportsScreen onNavigate={navigateTo} />;
      case "employee_notifications":
        return <EmployeeNotificationsScreen onNavigate={navigateTo} />;
      case "employee_settings":
        return <EmployeeSettingsSupportScreen onNavigate={navigateTo} />;
      case "employee_directory":
        return <EmployeeDirectoryScreen onNavigate={navigateTo} />;
      case "dashboard":
        return isEmployeeAppExperience ? (
          <EmployeeHomeScreen
            onNavigate={navigateTo}
            dynamicModules={dynamicModules}
            visibleAddons={visibleAddons}
            visibleDevModules={visibleDevModules}
          />
        ) : (
          <CommandCenterDashboard
            onNavigate={navigateTo}
            onOpenAlertDetails={() => navigateTo("incidents")}
          />
        );
      case "circulars":
        return <OfficialCircularsView onBack={() => navigateTo(defaultHome)} />;
      case "employees":
        return isManager ? (
          <EmployeesView onBack={() => navigateTo(defaultHome)} />
        ) : (
          <CommandCenterDashboard
            onNavigate={navigateTo}
            onOpenAlertDetails={() => navigateTo("incidents")}
          />
        );
      case "violations":
        return isEmployeeAppExperience ? (
          <EmployeeViolationsScreen />
        ) : (
          <ViolationsView onBack={() => navigateTo(defaultHome)} />
        );
      case "violation_monitoring":
        return (
          <ViolationMonitoringView
            onBack={() => navigateTo(defaultHome)}
            focusedViolationId={focusedViolationId}
            onClearFocusedViolation={() => setFocusedViolationId(null)}
          />
        );
      case "reports":
        return isManager ? (
          <ReportsView onBack={() => navigateTo(defaultHome)} />
        ) : (
          <CommandCenterDashboard
            onNavigate={navigateTo}
            onOpenAlertDetails={() => navigateTo("incidents")}
          />
        );
      case "equipment":
        return isEmployeeAppExperience ? (
          <EmployeeSafetyEquipmentScreen onNavigate={navigateTo} />
        ) : (
          <EquipmentView onBack={() => navigateTo(defaultHome)} />
        );
      case "site_handover":
        return (
          <SiteHandoverView
            onBack={() => navigateTo(defaultHome)}
            forceEmployeeView={isPreviewAsEmployee}
          />
        );
      case "fire_extinguishers":
        return <FireExtinguishersView onBack={() => navigateTo(defaultHome)} />;
      case "fire_training":
        return <FireSafetyTrainingView onBack={() => navigateTo(defaultHome)} />;
      case "drills_center":
        return <DrillsPerformanceCenterView onBack={() => navigateTo(defaultHome)} />;
      case "first_aid_center":
        return <FirstAidCenterView onBack={() => navigateTo(defaultHome)} />;
      case "ai_intelligence_center":
        return <AiIntelligenceCenterView onBack={() => navigateTo(defaultHome)} />;
      case "settings":
        return isManager ? (
          <SystemSettingsView onBack={() => navigateTo(defaultHome)} />
        ) : (
          <CommandCenterDashboard
            onNavigate={navigateTo}
            onOpenAlertDetails={() => navigateTo("incidents")}
          />
        );
      case "support":
        return isEmployeeAppExperience ? (
          <EmployeeSupportHelpScreen />
        ) : (
          <SupportView onBack={() => navigateTo(defaultHome)} />
        );
      case "warnings":
        return <WarningsView />;
      case "evaluations":
        return <MonthlyEvaluationView />;
      case "achievements":
        return <AchievementsView />;
      case "attendance":
        return <AttendanceView />;
      case "ministry_geofence":
        return (
          <MinistryGeofenceView
            onBack={() => navigateTo(defaultHome)}
            forceEmployeeView={isPreviewAsEmployee}
            monitor={ministryGeofenceMonitor}
          />
        );
      case "leave_permissions":
        return <LeavePermissionsView onBack={() => navigateTo(defaultHome)} />;
      case "fingerprint_corrections":
        return (
          <FingerprintCorrectionsView onBack={() => navigateTo(defaultHome)} />
        );
      case "completed_tours":
        return <ShiftsView isManager={!isPreviewAsEmployee && isManager} mode="tours_only" />;
      case "shifts":
        return <ShiftsView isManager={!isPreviewAsEmployee && isManager} mode="shifts_only" />;
      case "radar":
        return (
          <LocationRadarView
            isManager={!isPreviewAsEmployee && isManager}
            focusExitAlertsSignal={radarExitFocusSignal}
            onExitAlertsUpdated={radarExitMonitor.refreshExitStatus}
          />
        );
      case "incidents":
        return <IncidentsView />;
      case "risks":
        return <RiskManagementView />;
      case "ai_assistant":
        return <ManagerAiAssistant />;
      default:
        return (
          <CommandCenterDashboard
            onNavigate={navigateTo}
            onOpenAlertDetails={() => navigateTo("incidents")}
          />
        );
    }
  };

  const resolvedBottomTabs = React.useMemo(() => {
    const rawTabs =
      effectiveDesign?.bottomNavTabs && effectiveDesign.bottomNavTabs.length > 0
        ? effectiveDesign.bottomNavTabs
        : ["dashboard", "site_handover", "fire_extinguishers", "circulars"];
    const valid = rawTabs.filter((tabId) => {
      if (!BOTTOM_TAB_META[tabId]) return false;
      if (isTabBlockedByDesign(tabId)) return false;
      if (!isApprovedActiveUser) return true;
      return canAccessTab(user, tabId as ExecutiveTab);
    });
    if (valid.length > 0) return valid.slice(0, 4);
    const fallback = ["dashboard", "site_handover", "fire_extinguishers", "circulars"].filter(
      (tabId) =>
        !isTabBlockedByDesign(tabId) &&
        (!isApprovedActiveUser || canAccessTab(user, tabId as ExecutiveTab))
    );
    return fallback.length > 0 ? fallback.slice(0, 4) : ["dashboard"];
  }, [effectiveDesign?.bottomNavTabs, isApprovedActiveUser, user, isTabBlockedByDesign]);

  const renderAppAnnouncementBanner = () => {
    if (isOwner || !effectiveDesign?.features?.appNoticeBannerEnabled) return null;
    const title = effectiveDesign.features.appNoticeBannerTitle?.trim();
    const message = effectiveDesign.features.appNoticeBannerMessage?.trim();
    if (!title && !message) return null;
    const tone = effectiveDesign.features.appNoticeBannerTone || "info";
    const toneClasses =
      tone === "warning"
        ? "bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-500/40 text-amber-950 dark:text-amber-100"
        : tone === "emerald"
        ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-500/40 text-emerald-950 dark:text-emerald-100"
        : "bg-cyan-50 dark:bg-[#082440] border-cyan-300 dark:border-cyan-500/40 text-[#0a2540] dark:text-cyan-100";
    return (
      <div
        dir="rtl"
        className={`mx-3 mt-3 rounded-2xl border px-4 py-2.5 text-right flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${toneClasses}`}
      >
        <div className="space-y-0.5">
          {title && <div className="text-xs font-black">{title}</div>}
          {message && <p className="text-[11px] opacity-90 leading-relaxed">{message}</p>}
        </div>
        {sharedSettings?.supportPhone && (
          <span className="text-[10.5px] font-mono tabular-nums opacity-80 shrink-0" dir="ltr">
            {sharedSettings.supportPhone}
          </span>
        )}
      </div>
    );
  };

  // Bottom Navigation Bar for Mobile Touch PWA
  const renderBottomNav = () => (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#061c34]/95 dark:bg-[#051526]/95 backdrop-blur-md border-t border-[#143554] flex items-center justify-around py-2 px-1 text-white shadow-xl">
      {isOwner ? (
        <>
          <button
            onClick={() => navigateTo("owner_center")}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
              activeTab === "owner_center" ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px]">مركز المالك</span>
          </button>
          <button
            onClick={() => navigateTo("support")}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
              activeTab === "support" ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
            }`}
          >
            <FileText className="w-5 h-5" />
            <span className="text-[10px]">الدعم</span>
          </button>
          <button
            onClick={() => setShowMobileMenu(true)}
            className={`flex flex-col items-center gap-1 py-1 px-3 rounded-xl transition-colors cursor-pointer ${
              showMobileMenu ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
            }`}
          >
            <MoreHorizontal className="w-5 h-5" />
            <span className="text-[10px]">القوائم</span>
          </button>
        </>
      ) : (
        <>
          {resolvedBottomTabs.map((tabId) => {
            const meta = BOTTOM_TAB_META[tabId] || BOTTOM_TAB_META.dashboard;
            const customLabel = effectiveDesign?.tabLabels?.[tabId]?.trim();
            const Icon = meta.icon;
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                onClick={() => navigateTo(tabId as ExecutiveTab)}
                className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
                  active ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
                }`}
              >
                <BottomTabIconWithBadge tabId={tabId} icon={Icon} />
                <span className="text-[10px]">{customLabel || meta.label}</span>
              </button>
            );
          })}

          {/* جميع القوائم (المزيد) */}
          <button
            onClick={() => setShowMobileMenu(true)}
            className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
              showMobileMenu ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
            }`}
          >
            <MobileMenuBadgeIcon />
            <span className="text-[10px]">القوائم</span>
          </button>
        </>
      )}
    </nav>
  );

  const canvasBgImageStyle: React.CSSProperties | undefined = effectiveDesign?.backgroundImageUrl
    ? {
        backgroundImage: `url(${effectiveDesign.backgroundImageUrl})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundAttachment: "fixed",
      }
    : undefined;

  if (isIsolatedMaintenanceOfficer) {
    return <IsolatedMaintenanceOfficerShell />;
  }

  if (isEmployeeAppExperience) {
    return (
      <EmployeeChatProvider activeTab={activeTab}>
        <ChatToastNotificationBanner
          onOpenChat={(dmPeerId) => {
            if (dmPeerId) setFocusedDmPeerId(dmPeerId);
            navigateTo("employee_chat");
          }}
        />
        <Suspense fallback={<TabLoadingFallback />}>
          <EmployeeMobileShell
            activeTab={activeTab}
            onNavigate={navigateTo}
            dynamicModules={dynamicModules}
            visibleAddons={visibleAddons}
            visibleDevModules={visibleDevModules}
            isPreviewAsEmployee={isPreviewAsEmployee}
            onExitEmployeePreview={
              isPreviewAsEmployee
                ? () => {
                    setStagingPreviewActive(false);
                    setPreviewPerspective("manager");
                    setActiveTab("manager_review");
                  }
                : undefined
            }
          >
            {renderAppAnnouncementBanner()}
            {renderExitMonitorBanner()}
            <Suspense fallback={<TabLoadingFallback />}>{renderActiveView()}</Suspense>
          </EmployeeMobileShell>
        </Suspense>
      </EmployeeChatProvider>
    );
  }

  return (
    <EmployeeChatProvider activeTab={activeTab}>
    <div
      data-app-compact={effectiveDesign?.features?.compactCardsMode ? "true" : undefined}
      className="min-h-screen app-canvas-bg text-slate-900 dark:text-slate-100 flex flex-col font-sans select-none transition-colors"
      style={canvasBgImageStyle}
    >
      <ChatToastNotificationBanner
        onOpenChat={(dmPeerId) => {
          if (dmPeerId) setFocusedDmPeerId(dmPeerId);
          navigateTo("employee_chat");
        }}
      />
      <ManagerKeyNotificationToast
        onOpenKeyManagement={() => navigateTo("key_management")}
      />
      {/* Executive Header with Brand Emblem, Live Clock & Mobile Switcher */}
      <ExecutiveHeader
        onOpenNotifications={() => navigateTo("incidents")}
        onOpenViolation={(vioId) => {
          setFocusedViolationId(vioId);
          navigateTo("violation_monitoring");
        }}
        onOpenPermissions={() => navigateTo("leave_permissions")}
        onOpenFingerprintCorrections={() =>
          navigateTo("fingerprint_corrections")
        }
        onOpenRadar={() => navigateTo("radar")}
        onOpenAttendance={() => navigateTo("attendance")}
        onOpenMinistryGeofence={() => navigateTo("ministry_geofence")}
        onOpenControlCenter={() => navigateTo("control_center")}
        onNavigateToAi={() => navigateTo("ai_assistant")}
        onOpenBrandingSettings={() => navigateTo("settings")}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        onToggleMobilePreview={() =>
          setDeviceFrameMode(deviceFrameMode === "phone" ? "fullscreen" : "phone")
        }
        isMobilePreview={deviceFrameMode === "phone"}
        onOpenMobileMenu={() => setShowMobileMenu(true)}
        onOpenEmployees={() => navigateTo("employees")}
        onOpenKeyManagement={() => navigateTo("key_management")}
      />

      {/* VIEW MODE 1: IPHONE PHONE FRAME MOCKUP */}
      {deviceFrameMode === "phone" ? (
        <div className="flex-1 flex flex-col items-center justify-center p-3 sm:p-6 bg-[#051424] overflow-y-auto">
          <div className="mb-2 text-center">
            <span className="text-xs font-bold text-cyan-300 bg-slate-900/80 px-3 py-1 rounded-full border border-cyan-400/40">
              معاينة شاشة الآيفون التفاعلية • انقر للتنقل
            </span>
          </div>

          {/* Realistic iPhone Frame Chassis */}
          <div className="relative w-full max-w-[395px] h-[835px] max-h-[88vh] bg-black rounded-[48px] p-3 shadow-2xl border-4 border-slate-700/80 ring-1 ring-white/10 flex flex-col overflow-hidden">
            {/* Phone Screen Inner Bezel */}
            <div className="relative flex-1 app-canvas-bg rounded-[38px] overflow-hidden flex flex-col">
              {/* iPhone Status Bar */}
              <div className="h-10 bg-[#eef5fa] dark:bg-[#06182c] flex items-center justify-between px-6 shrink-0 z-40 select-none">
                <span className="text-[12px] font-bold text-slate-900 dark:text-slate-100 font-sans tracking-tight" dir="ltr">
                  9:41
                </span>

                {/* Dynamic Island Pill */}
                <div className="w-24 h-5 bg-black rounded-full mx-auto" />

                <div className="flex items-center gap-1.5 text-slate-900 dark:text-slate-100" dir="ltr">
                  <Signal className="w-3.5 h-3.5" />
                  <Wifi className="w-3.5 h-3.5" />
                  <Battery className="w-4 h-4" />
                </div>
              </div>

              {/* Screen Body */}
              <div className="flex-1 overflow-y-auto flex flex-col relative">
                {renderStagingControlBar()}
                {renderAppAnnouncementBanner()}
                {renderExitMonitorBanner()}
                <Suspense fallback={<TabLoadingFallback />}>{renderActiveView()}</Suspense>
              </div>

              {/* Bottom Nav Bar (Pinned inside Phone Screen) */}
              <nav className="bg-[#061c34] text-white flex items-center justify-around py-2 px-1 border-t border-[#143554] shrink-0 z-40">
                {resolvedBottomTabs.map((tabId) => {
                  const meta = BOTTOM_TAB_META[tabId] || BOTTOM_TAB_META.dashboard;
                  const customShort = effectiveDesign?.tabLabels?.[tabId]?.trim();
                  const Icon = meta.icon;
                  return (
                    <button
                      key={tabId}
                      onClick={() => navigateTo(tabId as ExecutiveTab)}
                      className={`flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-1.5 cursor-pointer ${
                        activeTab === tabId ? "text-cyan-300 font-bold" : "text-slate-300/80"
                      }`}
                    >
                      <BottomTabIconWithBadge tabId={tabId} icon={Icon} compact />
                      <span>{customShort || meta.shortLabel}</span>
                    </button>
                  );
                })}
                <button
                  onClick={() => setShowMobileMenu(true)}
                  className="flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-2 cursor-pointer text-slate-300/80 hover:text-cyan-300"
                >
                  <MobileMenuBadgeIcon />
                  <span>القوائم</span>
                </button>
              </nav>

              {/* iPhone Home Indicator Line */}
              <div className="h-4 bg-[#061c34] flex items-center justify-center pb-1">
                <div className="w-32 h-1 bg-white/40 rounded-full" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* VIEW MODE 2: FULL RESPONSIVE COMMAND CENTER DASHBOARD */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 flex flex-row overflow-hidden">
            {/* Desktop Sidebar (Matching Master Reference Right Menu) */}
            <div className="hidden lg:block">
              <ExecutiveSidebar
                activeTab={activeTab}
                onTabChange={navigateTo}
                forceEmployeePreview={isPreviewAsEmployee}
                dynamicModules={dynamicModules}
                visibleAddons={visibleAddons}
                visibleDevModules={visibleDevModules}
              />
            </div>

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col overflow-y-auto app-canvas-bg text-slate-900 dark:text-slate-100 pb-20 lg:pb-0 transition-colors">
              {renderStagingControlBar()}
              {renderAppAnnouncementBanner()}
              {renderExitMonitorBanner()}
              <Suspense fallback={<TabLoadingFallback />}>{renderActiveView()}</Suspense>
            </main>
          </div>

          {/* Desktop Footer (Matching Master Reference Footer Bar) */}
          {!effectiveDesign?.features?.hideFooter && (
            <div className="hidden lg:block">
              <ExecutiveFooter />
            </div>
          )}

          {/* Mobile Bottom Bar for touch mobile viewports */}
          <div className="lg:hidden">
            {renderBottomNav()}
          </div>
        </div>
      )}

      {/* Mobile & Tablet Grouped Navigation Drawer */}
      {showMobileMenu && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex justify-start"
          onClick={() => setShowMobileMenu(false)}
        >
          <div
            className="w-[86vw] max-w-[340px] h-full shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <ExecutiveSidebar
              activeTab={activeTab}
              onTabChange={navigateTo}
              isMobileDrawer
              onCloseMobileDrawer={() => setShowMobileMenu(false)}
              forceEmployeePreview={isPreviewAsEmployee}
              dynamicModules={dynamicModules}
              visibleAddons={visibleAddons}
              visibleDevModules={visibleDevModules}
            />
          </div>
        </div>
      )}

      {/* PWA Mobile Installation Modal */}
      <PWAInstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />

      {/* Ultimate Design Studio Published Welcome & Startup Splash Screen */}
      {(() => {
        const ws = ultimateRuntime?.welcomeScreen;
        if (!ws?.enabled) return null;
        const welcomeKey = `raseen_ultimate_welcome_v${ultimateRuntime?.versionNumber ?? 1}_${ws.updatedAt || "0"}_${user?.role || "guest"}`;
        if (dismissedWelcomeKey === welcomeKey) return null;
        try {
          if (sessionStorage.getItem(welcomeKey) === "1") return null;
        } catch {
          // ignore storage errors
        }
        return (
          <WelcomeSplashOverlay
            config={ws}
            userRole={user?.role}
            userName={user?.name}
            onFinish={() => {
              try {
                sessionStorage.setItem(welcomeKey, "1");
              } catch {
                // ignore storage errors
              }
              setDismissedWelcomeKey(welcomeKey);
            }}
          />
        );
      })()}

      {/* Login / Self-Registration Modal */}
      {authModalOpen && (
        <AuthScreen
          isModal
          initialMode={authModalMode}
          bannerNotice={authBannerNotice}
          onClose={() => {
            setAuthBannerNotice(null);
            closeAuthModal();
          }}
        />
      )}
    </div>
    </EmployeeChatProvider>
  );
}

export default function App() {
  const [showSplash, setShowSplash] = useState(false);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const handleQuotaExceeded = () => {
      setGmpQuotaExceeded(true);
    };
    window.addEventListener("gmp-quota-exceeded", handleQuotaExceeded);
    return () => window.removeEventListener("gmp-quota-exceeded", handleQuotaExceeded);
  }, []);

  const handleEnter = () => {
    sessionStorage.setItem("has_seen_splash_v3", "true");
    setShowSplash(false);
  };

  return (
    <AuthProvider>
      <SettingsProvider>
        {showSplash ? (
          <SplashScreen onEnter={handleEnter} />
        ) : (
          <>
            {gmpQuotaExceeded && (
              <div
                className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
                dir="ltr"
              >
                <span>
                  Google Maps Platform quota reached. If you are the app owner, visit{" "}
                  <a
                    href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline font-semibold text-amber-950 hover:text-amber-800"
                  >
                    maps developer site
                  </a>{" "}
                  for instructions to update your account.
                </span>
              </div>
            )}
            <MainDashboard />
          </>
        )}
      </SettingsProvider>
    </AuthProvider>
  );
}
