import React, { useEffect, useState } from "react";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { SettingsProvider, useSettings } from "./context/SettingsContext";
import { SplashScreen } from "./components/SplashScreen";
import { AuthScreen } from "./components/AuthScreen";
import { ExecutiveHeader } from "./components/ExecutiveHeader";
import { ExecutiveSidebar, ExecutiveTab } from "./components/ExecutiveSidebar";
import { ExecutiveFooter } from "./components/ExecutiveFooter";
import { CommandCenterDashboard } from "./components/CommandCenterDashboard";
import { ShiftsView } from "./components/ShiftsView";
import { LocationRadarView } from "./components/LocationRadarView";
import { EmployeesView } from "./components/EmployeesView";
import { AttendanceView } from "./components/AttendanceView";
import { ViolationsView } from "./components/ViolationsView";
import { WarningsView } from "./components/WarningsView";
import { AchievementsView } from "./components/AchievementsView";
import { MonthlyEvaluationView } from "./components/MonthlyEvaluationView";
import { ManagerAiAssistant } from "./components/ManagerAiAssistant";
import { SystemSettingsView } from "./components/SystemSettingsView";
import { IncidentsView } from "./components/IncidentsView";
import { EquipmentView } from "./components/EquipmentView";
import { RiskManagementView } from "./components/RiskManagementView";
import { ReportsView } from "./components/ReportsView";
import { SupportView } from "./components/SupportView";
import { OfficialCircularsView } from "./components/OfficialCircularsView";
import { SiteHandoverView } from "./components/SiteHandoverView";
import { FireExtinguishersView } from "./components/FireExtinguishersView";
import { FireSafetyTrainingView } from "./components/FireSafetyTrainingView";
import { ViolationMonitoringView } from "./components/ViolationMonitoringView";
import { LeavePermissionsView } from "./components/LeavePermissionsView";
import { FingerprintCorrectionsView } from "./components/FingerprintCorrectionsView";
import { FirstAidCenterView } from "./components/FirstAidCenterView";
import { AiIntelligenceCenterView } from "./components/AiIntelligenceCenterView";
import { ControlCenterView } from "./components/ControlCenterView";
import { ManagersPermissionsView } from "./components/ManagersPermissionsView";
import { PWAInstallModal } from "./components/PWAInstallModal";
import { canAccessTab, getDefaultLandingTabForUser, isPrimaryManagerUser } from "./utils/permissions";
import { useWebPush } from "./hooks/useWebPush";
import { useRadarExitMonitor } from "./hooks/useRadarExitMonitor";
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
} from "lucide-react";

function MainDashboard() {
  const { user } = useAuth();
  const { refreshBranding } = useSettings();
  useWebPush();
  const radarExitMonitor = useRadarExitMonitor();
  const [activeTab, setActiveTab] = useState<ExecutiveTab>("dashboard");
  const [focusedViolationId, setFocusedViolationId] = useState<string | null>(null);
  const [radarExitFocusSignal, setRadarExitFocusSignal] = useState<number>(0);

  useEffect(() => {
    refreshBranding(user);
  }, [user?.id, user?.role, refreshBranding]);
  const [isInstallModalOpen, setIsInstallModalOpen] = useState(false);
  const [deviceFrameMode, setDeviceFrameMode] = useState<"phone" | "fullscreen">("fullscreen");
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  const managerDefaultSetRef = React.useRef<string | null>(null);
  const isManager = user?.role === "manager";
  const isPrimaryManager = isPrimaryManagerUser(user);

  // Handle deep-link query params & initial role-aware landing tab
  React.useEffect(() => {
    let hasExplicitTab = false;
    try {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab") as ExecutiveTab | null;
      const violationId = params.get("violationId");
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
      }
      if (tab || violationId) {
        window.history.replaceState({}, "", window.location.pathname);
      }
    } catch {
      //
    }

    if (!user) {
      managerDefaultSetRef.current = null;
      return;
    }

    if (!hasExplicitTab && user.id && managerDefaultSetRef.current !== user.id) {
      managerDefaultSetRef.current = user.id;
      setActiveTab(getDefaultLandingTabForUser(user));
    }
  }, [user?.id, user?.role, isPrimaryManager]);

  // If live permissions change and current tab becomes restricted, move to an allowed tab immediately
  React.useEffect(() => {
    if (user && !canAccessTab(user, activeTab)) {
      setActiveTab(getDefaultLandingTabForUser(user));
    }
  }, [user, activeTab]);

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
        }
      }
    };
    navigator.serviceWorker.addEventListener("message", handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleSwMessage);
  }, []);

  if (!user) {
    return <AuthScreen />;
  }

  const navigateTo = (tab: ExecutiveTab) => {
    if (!canAccessTab(user, tab)) {
      setActiveTab(getDefaultLandingTabForUser(user));
      setShowMobileMenu(false);
      return;
    }
    setActiveTab(tab);
    setShowMobileMenu(false);
    radarExitMonitor.refreshExitStatus();
  };

  const renderExitMonitorBanner = () => {
    if (!isManager && radarExitMonitor.isOutsideWithoutCheckout && radarExitMonitor.activeExitAlert) {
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

  // Active view content component (strictly permission-enforced)
  const renderActiveView = () => {
    if (!canAccessTab(user, activeTab)) {
      const fallbackTab = getDefaultLandingTabForUser(user);
      return (
        <div className="p-6 max-w-xl mx-auto mt-10" dir="rtl">
          <div className="bg-white dark:bg-[#09213a] border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 flex items-center justify-center mx-auto">
              <Lock className="w-6 h-6" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              صلاحية مقيدة — لا تملك صلاحية الوصول إلى هذا القسم
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              هذا القسم غير مدرج ضمن الصلاحيات الممنوحة لحسابك من قِبل المدير الأساسي للمنظومة.
            </p>
            <button
              type="button"
              onClick={() => navigateTo(fallbackTab)}
              className="px-4 py-2 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] text-white text-xs font-bold cursor-pointer"
            >
              الانتقال إلى قسمي المسموح
            </button>
          </div>
        </div>
      );
    }

    const defaultHome = getDefaultLandingTabForUser(user);

    switch (activeTab) {
      case "managers_permissions":
        return isPrimaryManager ? (
          <ManagersPermissionsView onBack={() => navigateTo(defaultHome)} />
        ) : null;
      case "control_center":
        return <ControlCenterView onNavigate={navigateTo} />;
      case "dashboard":
        return (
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
        return <ViolationsView onBack={() => navigateTo(defaultHome)} />;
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
        return <EquipmentView onBack={() => navigateTo(defaultHome)} />;
      case "site_handover":
        return <SiteHandoverView onBack={() => navigateTo(defaultHome)} />;
      case "fire_extinguishers":
        return <FireExtinguishersView onBack={() => navigateTo(defaultHome)} />;
      case "fire_training":
        return <FireSafetyTrainingView onBack={() => navigateTo(defaultHome)} />;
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
        return <SupportView onBack={() => navigateTo(defaultHome)} />;
      case "warnings":
        return <WarningsView />;
      case "evaluations":
        return <MonthlyEvaluationView />;
      case "achievements":
        return <AchievementsView />;
      case "attendance":
        return <AttendanceView />;
      case "leave_permissions":
        return <LeavePermissionsView onBack={() => navigateTo(defaultHome)} />;
      case "fingerprint_corrections":
        return (
          <FingerprintCorrectionsView onBack={() => navigateTo(defaultHome)} />
        );
      case "completed_tours":
        return <ShiftsView isManager={isManager} mode="tours_only" />;
      case "shifts":
        return <ShiftsView isManager={isManager} mode="shifts_only" />;
      case "radar":
        return (
          <LocationRadarView
            isManager={isManager}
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

  // Bottom Navigation Bar for Mobile Touch PWA
  const renderBottomNav = () => (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-[#061c34]/95 dark:bg-[#051526]/95 backdrop-blur-md border-t border-[#143554] flex items-center justify-around py-2 px-1 text-white shadow-xl">
      {/* 1. الرئيسية */}
      <button
        onClick={() => navigateTo("dashboard")}
        className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
          activeTab === "dashboard" ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
        }`}
      >
        <Home className="w-5 h-5" />
        <span className="text-[10px]">الرئيسية</span>
      </button>

      {/* 2. استلام وتسليم الموقع */}
      <button
        onClick={() => navigateTo("site_handover")}
        className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
          activeTab === "site_handover" ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
        }`}
      >
        <ArrowRightLeft className="w-5 h-5" />
        <span className="text-[10px]">الموقع GPS</span>
      </button>

      {/* 3. معدات إطفاء الحريق */}
      <button
        onClick={() => navigateTo("fire_extinguishers")}
        className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
          activeTab === "fire_extinguishers" ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
        }`}
      >
        <Flame className="w-5 h-5" />
        <span className="text-[10px]">الطفايات</span>
      </button>

      {/* 4. التعاميم */}
      <button
        onClick={() => navigateTo("circulars")}
        className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
          activeTab === "circulars" ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
        }`}
      >
        <FileText className="w-5 h-5" />
        <span className="text-[10px]">التعاميم</span>
      </button>

      {/* 5. جميع القوائم (المزيد) */}
      <button
        onClick={() => setShowMobileMenu(true)}
        className={`flex flex-col items-center gap-1 py-1 px-2.5 rounded-xl transition-colors cursor-pointer ${
          showMobileMenu ? "text-cyan-300 font-bold bg-cyan-500/15" : "text-slate-300/80 hover:text-white"
        }`}
      >
        <MoreHorizontal className="w-5 h-5" />
        <span className="text-[10px]">القوائم</span>
      </button>
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col font-sans select-none transition-colors">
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
        onOpenControlCenter={() => navigateTo("control_center")}
        onNavigateToAi={() => navigateTo("ai_assistant")}
        onOpenBrandingSettings={() => navigateTo("settings")}
        onOpenInstallModal={() => setIsInstallModalOpen(true)}
        onToggleMobilePreview={() =>
          setDeviceFrameMode(deviceFrameMode === "phone" ? "fullscreen" : "phone")
        }
        isMobilePreview={deviceFrameMode === "phone"}
        onOpenMobileMenu={() => setShowMobileMenu(true)}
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
            <div className="relative flex-1 bg-[#eef5fa] dark:bg-[#051424] rounded-[38px] overflow-hidden flex flex-col">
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
                {renderExitMonitorBanner()}
                {renderActiveView()}
              </div>

              {/* Bottom Nav Bar (Pinned inside Phone Screen) */}
              <nav className="bg-[#061c34] text-white flex items-center justify-around py-2 px-1 border-t border-[#143554] shrink-0 z-40">
                <button
                  onClick={() => navigateTo("dashboard")}
                  className={`flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-1.5 cursor-pointer ${
                    activeTab === "dashboard" ? "text-cyan-300 font-bold" : "text-slate-300/80"
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>الرئيسية</span>
                </button>
                <button
                  onClick={() => navigateTo("site_handover")}
                  className={`flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-1.5 cursor-pointer ${
                    activeTab === "site_handover" ? "text-cyan-300 font-bold" : "text-slate-300/80"
                  }`}
                >
                  <ArrowRightLeft className="w-4 h-4" />
                  <span>الموقع</span>
                </button>
                <button
                  onClick={() => navigateTo("fire_extinguishers")}
                  className={`flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-1.5 cursor-pointer ${
                    activeTab === "fire_extinguishers" ? "text-cyan-300 font-bold" : "text-slate-300/80"
                  }`}
                >
                  <Flame className="w-4 h-4" />
                  <span>الطفايات</span>
                </button>
                <button
                  onClick={() => navigateTo("circulars")}
                  className={`flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-1.5 cursor-pointer ${
                    activeTab === "circulars" ? "text-cyan-300 font-bold" : "text-slate-300/80"
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>التعاميم</span>
                </button>
                <button
                  onClick={() => setShowMobileMenu(true)}
                  className="flex flex-col items-center gap-0.5 text-[9px] py-0.5 px-2 cursor-pointer text-slate-300/80 hover:text-cyan-300"
                >
                  <MoreHorizontal className="w-4 h-4" />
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
              <ExecutiveSidebar activeTab={activeTab} onTabChange={navigateTo} />
            </div>

            {/* Main Content Area */}
            <main className="flex-1 flex flex-col overflow-y-auto bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 pb-20 lg:pb-0 transition-colors">
              {renderExitMonitorBanner()}
              {renderActiveView()}
            </main>
          </div>

          {/* Desktop Footer (Matching Master Reference Footer Bar) */}
          <div className="hidden lg:block">
            <ExecutiveFooter />
          </div>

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
            />
          </div>
        </div>
      )}

      {/* PWA Mobile Installation Modal */}
      <PWAInstallModal
        isOpen={isInstallModalOpen}
        onClose={() => setIsInstallModalOpen(false)}
      />
    </div>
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
