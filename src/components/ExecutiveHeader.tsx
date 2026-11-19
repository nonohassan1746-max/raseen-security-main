import React, { useState, useEffect, useRef } from "react";
import {
  Bell,
  ChevronDown,
  Calendar,
  LogOut,
  Sparkles,
  Smartphone,
  Download,
  Shield,
  AlertOctagon,
  CheckCheck,
  Radar,
  Sun,
  Moon,
  Menu,
  Palette,
  User as UserIcon,
  UserPlus,
  LogIn,
  KeyRound,
  Crown,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";
import { UserProfileModal } from "./UserProfileModal";
import { RadarNotification } from "../types";
import { canAccessTab, canManageBranding, isPrimaryManagerUser } from "../utils/permissions";
import { useSyncRefresh } from "../utils/syncBus";
import { isApiRateLimited } from "../utils/fetchSessionInterceptor";
import managerAvatarImg from "../assets/images/manager_avatar_1794293188149.jpg";

interface ExecutiveHeaderProps {
  onOpenNotifications?: () => void;
  onOpenViolation?: (violationId: string) => void;
  onOpenPermissions?: () => void;
  onOpenFingerprintCorrections?: () => void;
  onOpenRadar?: () => void;
  onOpenAttendance?: () => void;
  onOpenMinistryGeofence?: () => void;
  onOpenControlCenter?: () => void;
  onNavigateToAi?: () => void;
  onOpenBrandingSettings?: () => void;
  onOpenInstallModal?: () => void;
  onToggleMobilePreview?: () => void;
  isMobilePreview?: boolean;
  onOpenMobileMenu?: () => void;
  onOpenEmployees?: () => void;
  onOpenKeyManagement?: () => void;
}

export const ExecutiveHeader: React.FC<ExecutiveHeaderProps> = ({
  onOpenNotifications,
  onOpenViolation,
  onOpenPermissions,
  onOpenFingerprintCorrections,
  onOpenRadar,
  onOpenAttendance,
  onOpenMinistryGeofence,
  onOpenControlCenter,
  onNavigateToAi,
  onOpenBrandingSettings,
  onOpenInstallModal,
  onToggleMobilePreview,
  isMobilePreview,
  onOpenMobileMenu,
  onOpenEmployees,
  onOpenKeyManagement,
}) => {
  const { user, logout, openAuthModal, pendingRegistration } = useAuth();
  const { settings, updateSettings, branding, activeAppDesign, sharedSettings } = useSettings();
  const effectiveDesign = user?.role === "owner" ? null : activeAppDesign;
  const resolvedSystemTitle =
    (effectiveDesign?.appName && effectiveDesign.appName !== "منظومة رَصِين للأمن والسلامة"
      ? effectiveDesign.appName
      : undefined) ||
    sharedSettings?.systemName ||
    branding.systemName ||
    "منظومة رَصِين للأمن والسلامة";
  const resolvedOrgTitle =
    (effectiveDesign?.appName && effectiveDesign.appName !== "منظومة رَصِين للأمن والسلامة"
      ? effectiveDesign.appName
      : undefined) ||
    sharedSettings?.organizationName ||
    branding.organizationName ||
    "منظومة رَصِين";
  const isDark = settings.theme === "dark";
  const isApprovedActiveUser = Boolean(user && user.status === "active" && !user.isArchived);
  const isPrimaryManager = isApprovedActiveUser && isPrimaryManagerUser(user);
  const canEditBranding = isApprovedActiveUser && canManageBranding(user);
  const [currentTime, setCurrentTime] = useState<string>("16:45");
  const [currentDate, setCurrentDate] = useState<string>("السبت 16 نوفمبر 2025");
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [notifications, setNotifications] = useState<RadarNotification[]>([]);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const notifInFlightRef = useRef<boolean>(false);
  const lastNotifFetchAtRef = useRef<number>(0);

  const fetchNotifications = (force = false) => {
    if (!user || user.status !== "active" || user.isArchived) {
      setUnreadCount(0);
      setNotifications([]);
      return;
    }
    if (notifInFlightRef.current) return;
    if (!force && (isApiRateLimited() || Date.now() - lastNotifFetchAtRef.current < 2500)) {
      return;
    }
    notifInFlightRef.current = true;
    lastNotifFetchAtRef.current = Date.now();
    fetch(`/api/radar/notifications?role=${encodeURIComponent(user.role)}&userId=${encodeURIComponent(user.id)}`, {
      headers: {
        "x-user-role": user.role,
        "x-user-id": user.id,
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) {
          if (typeof d.unreadCount === "number") setUnreadCount(d.unreadCount);
          if (Array.isArray(d.notifications)) setNotifications(d.notifications);
        }
      })
      .catch(() => {})
      .finally(() => {
        notifInFlightRef.current = false;
      });
  };

  useSyncRefresh(
    [
      "notifications",
      "radar",
      "circulars",
      "violations",
      "permissions",
      "fingerprint_corrections",
      "control_center",
      "site_handovers",
      "ministry_geofence",
      "equipment",
      "warnings",
      "achievements",
      "key_management",
    ],
    () => {
      fetchNotifications(true);
    },
    isApprovedActiveUser
  );

  useEffect(() => {
    if (!isApprovedActiveUser) {
      setUnreadCount(0);
      setNotifications([]);
      return;
    }
    fetchNotifications(true);
    const timer = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState === "visible") {
        fetchNotifications(false);
      }
    }, 30000);
    return () => clearInterval(timer);
  }, [isApprovedActiveUser, user?.id, user?.role]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const handleMarkAllRead = async () => {
    if (!user) return;
    try {
      await fetch("/api/radar/notifications/mark-read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user.role,
          "x-user-id": user.id,
        },
        body: JSON.stringify({ role: user.role, userId: user.id }),
      });
      fetchNotifications();
    } catch {
      //
    }
  };

  const handleNotificationClick = async (n: RadarNotification) => {
    setIsNotifOpen(false);
    if (!n.read && user) {
      fetch("/api/radar/notifications/mark-read", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": user.role,
          "x-user-id": user.id,
        },
        body: JSON.stringify({ notificationId: n.id, role: user.role, userId: user.id }),
      })
        .then(() => fetchNotifications())
        .catch(() => {});
    }

    if (n.type === "violation_issued" && n.violationId && onOpenViolation) {
      onOpenViolation(n.violationId);
    } else if (
      (n.type === "permission_request" || n.type === "permission_decision") &&
      onOpenPermissions
    ) {
      onOpenPermissions();
    } else if (
      (n.type === "fingerprint_correction_request" ||
        n.type === "fingerprint_correction_decision") &&
      onOpenFingerprintCorrections
    ) {
      onOpenFingerprintCorrections();
    } else if (n.type === "employee_exit_warning") {
      if (onOpenAttendance) {
        onOpenAttendance();
      } else if (onOpenRadar) {
        onOpenRadar();
      }
    } else if (
      (n.type === "control_task_assigned" || n.type === "control_task_update") &&
      onOpenControlCenter
    ) {
      onOpenControlCenter();
    } else if (
      (n.type === "ministry_geofence_exit" || n.type === "ministry_geofence_return") &&
      onOpenMinistryGeofence
    ) {
      onOpenMinistryGeofence();
    } else if (
      (n.type === "key_handover_complete" || n.type === "key_handover_missing") &&
      onOpenKeyManagement
    ) {
      onOpenKeyManagement();
    } else if (n.type === "account_activation_request" && onOpenEmployees) {
      onOpenEmployees();
    } else if (n.type === "radar_exit_alert" && onOpenRadar) {
      onOpenRadar();
    } else if (onOpenRadar) {
      onOpenRadar();
    } else if (onOpenNotifications) {
      onOpenNotifications();
    }
  };

  useEffect(() => {
    const updateDateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleTimeString("ar-SA", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
      );
      setCurrentDate(
        now.toLocaleDateString("ar-SA", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        })
      );
    };

    updateDateTime();
    const interval = setInterval(updateDateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header className="relative z-30 brand-header-bg border-b-2 border-cyan-400/50 text-white shadow-md px-3 sm:px-6 py-2.5">
      {/* Top turquoise accent line */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px]"
        style={{
          background: `linear-gradient(to right, transparent, ${
            effectiveDesign?.accentColor || effectiveDesign?.secondaryColor || branding.secondaryColor || "#0891b2"
          }, transparent)`,
        }}
      />

      <div className="flex items-center justify-between gap-3">
        {/* ========================================================= */}
        {/* RIGHT SIDE (RTL): Brand Title & Slogan                    */}
        {/* ========================================================= */}
        <div className="flex items-center gap-2.5 text-right min-w-0">
          {onOpenMobileMenu && (
            <button
              type="button"
              onClick={onOpenMobileMenu}
              title="فتح القائمة الرئيسية"
              aria-label="فتح القائمة الرئيسية"
              className={`${
                isMobilePreview ? "flex" : "flex lg:hidden"
              } w-10 h-10 rounded-xl bg-white/10 hover:bg-cyan-500/25 border border-cyan-300/35 text-cyan-100 items-center justify-center transition-colors shrink-0 cursor-pointer`}
            >
              <Menu className="w-5 h-5" />
            </button>
          )}
          <div className="flex flex-col text-right min-w-0">
            <h1
              className={`text-base sm:text-xl lg:text-2xl ${
                effectiveDesign?.headingWeight === "bold"
                  ? "font-bold"
                  : effectiveDesign?.headingWeight === "extrabold"
                  ? "font-extrabold"
                  : "font-black"
              } text-white tracking-tight leading-tight truncate`}
            >
              {resolvedSystemTitle}
            </h1>
            <p className="text-xs sm:text-sm font-bold text-cyan-100 tracking-tight truncate">
              {effectiveDesign?.appSubtitle || sharedSettings?.departmentName || branding.departmentName || "إدارة الأمن والسلامة"}
            </p>
            <div className="flex items-center gap-1.5 mt-0.5 text-[10px] sm:text-xs text-cyan-300 font-semibold truncate">
              <span>{effectiveDesign?.appSlogan || sharedSettings?.slogan || branding.slogan || "معاً .. لبيئة عمل آمنة ومستدامة"}</span>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* CENTER: Dynamic Entity Emblem & Customizable Identity     */}
        {/* ========================================================= */}
        <div className="hidden sm:flex items-center gap-3 text-center">
          <div className="w-12 h-12 flex items-center justify-center shrink-0">
            <BrandEmblem className="w-full h-full" sizeClass="w-11 h-11" />
          </div>
          <div className="flex flex-col items-start text-right">
            <div className="flex items-center gap-2">
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
                {resolvedOrgTitle}
              </h2>
              {canEditBranding && onOpenBrandingSettings && (
                <button
                  type="button"
                  onClick={onOpenBrandingSettings}
                  title="إدارة وتخصيص هوية الجهة"
                  className="hidden xl:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 border border-cyan-300/35 text-[10px] font-bold text-cyan-200 transition-colors cursor-pointer"
                >
                  <Palette className="w-3 h-3" />
                  <span>هوية الجهة (قابلة للتعديل)</span>
                </button>
              )}
            </div>
            {(effectiveDesign?.appSubtitle || branding.organizationSubtitle) && (
              <span className="text-[10px] text-cyan-300 font-sans tracking-wider uppercase font-semibold" dir="ltr">
                {effectiveDesign?.appSubtitle || branding.organizationSubtitle}
              </span>
            )}
          </div>
        </div>

        {/* ========================================================= */}
        {/* LEFT SIDE (RTL): Manager Avatar + Bell + Time + Preview   */}
        {/* ========================================================= */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Light / Dark Mode Switch */}
          {effectiveDesign?.features?.enableThemeSwitcher !== false && (
            <button
              type="button"
              onClick={() => updateSettings({ theme: isDark ? "light" : "dark" })}
              title={isDark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
              aria-label={isDark ? "التبديل إلى الوضع الفاتح" : "التبديل إلى الوضع الداكن"}
              className="p-2 rounded-xl bg-white/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-white transition-all shadow-xs cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-cyan-300" /> : <Moon className="w-4 h-4 text-cyan-200" />}
            </button>
          )}

          {/* Mobile PWA Installation Button */}
          {onOpenInstallModal && (
            <button
              onClick={onOpenInstallModal}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-cyan-400/25 bg-white/10 hover:bg-cyan-500/20 text-white text-[11px] font-bold flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer"
              title="تثبيت التطبيق على الجوال مباشرة عبر خيار الإضافة للشاشة الرئيسية PWA"
            >
              <Download className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline">تثبيت بالجوال</span>
            </button>
          )}

          {/* Mobile Preview Toggle Button */}
          {onToggleMobilePreview && effectiveDesign?.features?.enableMobilePreviewToggle !== false && (
            <button
              onClick={onToggleMobilePreview}
              className={`px-2.5 sm:px-3 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 transition-all shadow-xs active:scale-95 cursor-pointer ${
                isMobilePreview
                  ? "bg-[#0891b2] text-white border-cyan-300"
                  : "bg-white/10 hover:bg-cyan-500/20 text-cyan-200 border-cyan-400/40"
              }`}
              title="تبديل معاينة تصميم الجوال (كما في الصورة)"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {isMobilePreview ? "عرض لوحة القيادة الكاملة" : "معاينة تصميم الجوال"}
              </span>
            </button>
          )}

          {/* Date & Time Widget */}
          <div className="hidden md:flex flex-col text-left bg-white/10 px-3 py-1 rounded-xl border border-cyan-400/20">
            <div className="flex items-center gap-1.5 text-[10px] text-cyan-100">
              <Calendar className="w-3 h-3 text-cyan-300" />
              <span>{currentDate}</span>
            </div>
            <span className="text-sm font-bold text-white tracking-widest text-left font-mono tabular-nums" dir="ltr">
              {currentTime}
            </span>
          </div>

          {/* Guest / Unapproved Action Buttons OR Authenticated Bell & Profile */}
          {!isApprovedActiveUser ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("owner_login")}
                title="واجهة تسجيل دخول المالك المستقلة"
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-300/50 text-amber-100 text-[11px] sm:text-xs font-black flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Crown className="w-3.5 h-3.5 text-amber-300" />
                <span>مركز المالك</span>
              </button>
              {pendingRegistration && pendingRegistration.status === "pending_activation" && (
                <button
                  type="button"
                  onClick={() => openAuthModal("login")}
                  className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[11px] font-bold cursor-pointer"
                >
                  <span>طلبك بانتظار الاعتماد</span>
                </button>
              )}
              {sharedSettings?.allowSelfRegistration !== false && (
                <button
                  type="button"
                  onClick={() => openAuthModal("register")}
                  className="px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-[#0891b2] hover:bg-[#0284c7] border border-cyan-300/50 text-white text-[11px] sm:text-xs font-black flex items-center gap-1.5 shadow-sm transition-all cursor-pointer whitespace-nowrap"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>إنشاء حساب جديد</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-cyan-300/35 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5 text-cyan-300" />
                <span>تسجيل الدخول</span>
              </button>
            </div>
          ) : (
            <>
              {/* Notification Bell + Targeted Popover */}
              {effectiveDesign?.features?.enableNotificationsBell !== false && (
              <div className="relative" ref={notifRef}>
            <button
              onClick={() => {
                setIsNotifOpen((prev) => !prev);
                fetchNotifications();
              }}
              className="relative p-2 rounded-xl bg-white/10 hover:bg-cyan-500/20 border border-cyan-400/25 text-white transition-all shadow-xs cursor-pointer"
              title="مركز التنبيهات"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-rose-600 border border-white text-[8px] font-bold text-white flex items-center justify-center font-mono">
                  {unreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div
                className="absolute top-full left-0 mt-2 w-80 sm:w-96 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl shadow-2xl z-50 text-right text-slate-800 dark:text-slate-100 overflow-hidden"
                dir="rtl"
              >
                <div className="bg-gradient-to-l from-[#0a2540] to-[#061a30] text-white px-4 py-3 flex items-center justify-between border-b border-cyan-500/30">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-cyan-300" />
                    <span className="text-xs font-black">الإشعارات الخاصة والتنبيهات</span>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      onClick={handleMarkAllRead}
                      className="text-[10px] font-bold text-cyan-300 hover:underline flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>قراءة الكل</span>
                    </button>
                  )}
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-[#163d61]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      لا توجد إشعارات جديدة حالياً.
                    </div>
                  ) : (
                    notifications.slice(0, 12).map((n) => {
                      const isKeySuccess = n.type === "key_handover_complete";
                      const isKeyMissing = n.type === "key_handover_missing";
                      const isCritical =
                        isKeyMissing ||
                        n.type === "violation_issued" ||
                        n.type === "radar_exit_alert" ||
                        n.type === "employee_exit_warning";
                      return (
                        <button
                          key={n.id}
                          onClick={() => handleNotificationClick(n)}
                          className={`w-full text-right p-3 transition-colors flex items-start gap-2.5 cursor-pointer ${
                            isKeySuccess
                              ? !n.read
                                ? "bg-emerald-50/90 dark:bg-emerald-950/45 hover:bg-emerald-100/60"
                                : "bg-emerald-50/35 dark:bg-emerald-950/20 hover:bg-emerald-50/70"
                              : isKeyMissing
                              ? !n.read
                                ? "bg-rose-50/95 dark:bg-rose-950/50 hover:bg-rose-100/70"
                                : "bg-rose-50/40 dark:bg-rose-950/25 hover:bg-rose-50/70"
                              : !n.read
                              ? "bg-cyan-50/60 dark:bg-cyan-950/40 hover:bg-cyan-50/80 dark:hover:bg-[#0b2540]"
                              : "bg-white dark:bg-[#081d33] hover:bg-cyan-50/40 dark:hover:bg-[#0b2540]"
                          }`}
                        >
                          <div
                            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              isKeySuccess
                                ? "bg-emerald-600 text-white"
                                : isKeyMissing
                                ? "bg-rose-600 text-white"
                                : isCritical
                                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                                : "bg-cyan-100 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-300"
                            }`}
                          >
                            {isKeySuccess || isKeyMissing ? (
                              <KeyRound className="w-4 h-4" />
                            ) : isCritical ? (
                              <AlertOctagon className="w-4 h-4" />
                            ) : (
                              <Radar className="w-4 h-4" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-xs font-black truncate ${
                                  isKeySuccess
                                    ? "text-emerald-800 dark:text-emerald-200"
                                    : isKeyMissing
                                    ? "text-rose-800 dark:text-rose-200"
                                    : "text-slate-900 dark:text-white"
                                }`}
                              >
                                {n.title}
                              </span>
                              {!n.read && (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${
                                    isKeySuccess ? "bg-emerald-600" : "bg-rose-600"
                                  }`}
                                />
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                              {n.message}
                            </p>
                            <div className="flex items-center justify-between mt-1 text-[10px] text-slate-400">
                              <span className="font-mono" dir="ltr">
                                {new Date(n.timestamp).toLocaleString("ar-SA", {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                              {(isCritical || isKeySuccess) && (
                                <span
                                  className={`font-bold ${
                                    isKeySuccess
                                      ? "text-emerald-700 dark:text-emerald-300"
                                      : isKeyMissing
                                      ? "text-rose-700 dark:text-rose-300"
                                      : "text-[#0891b2] dark:text-cyan-300"
                                  }`}
                                >
                                  اضغط لعرض التفاصيل ←
                                </span>
                              )}
                            </div>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {onOpenNotifications && (
                  <div className="p-2 bg-[#f7fbfe] dark:bg-[#06182c] border-t border-[#cadce9] dark:border-[#163d61]">
                    <button
                      onClick={() => {
                        setIsNotifOpen(false);
                        onOpenNotifications();
                      }}
                      className="w-full py-2 rounded-xl bg-white dark:bg-[#0b2540] hover:bg-cyan-50 dark:hover:bg-[#123960] border border-[#cadce9] dark:border-[#163d61] text-xs font-bold text-[#0891b2] dark:text-cyan-200 cursor-pointer transition-colors"
                    >
                      عرض سجل الحوادث والتنبيهات العامة
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          )}

          {/* Manager User Profile Card */}
          <div className="relative" ref={profileMenuRef}>
            <button
              onClick={() => setIsDropdownOpen(!isDropdownOpen)}
              className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/10 hover:bg-cyan-500/20 border border-cyan-400/25 transition-all text-right group cursor-pointer"
            >
              <div className="relative shrink-0">
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    onError={(e) => {
                      if (user.role === "manager") {
                        e.currentTarget.src = managerAvatarImg;
                      } else {
                        e.currentTarget.style.display = "none";
                      }
                    }}
                    alt={user.name || "المستخدم"}
                    className="w-9 h-9 rounded-full object-cover border-2 border-cyan-400 shadow-sm"
                  />
                ) : user?.role === "manager" ? (
                  <img
                    src="/assets/manager_original_avatar.png"
                    onError={(e) => {
                      e.currentTarget.src = managerAvatarImg;
                    }}
                    alt={user?.name || "المستخدم"}
                    className="w-9 h-9 rounded-full object-cover border-2 border-cyan-400 shadow-sm"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#0891b2] border-2 border-cyan-400 flex items-center justify-center text-white shadow-sm">
                    <UserIcon className="w-4 h-4" />
                  </div>
                )}
                <span className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 border-2 border-[#0a2540] rounded-full flex items-center justify-center text-[8px] text-white font-bold">
                  ✓
                </span>
              </div>

              <div className="hidden sm:flex flex-col text-right pr-0.5">
                <span className="text-xs font-bold text-white group-hover:text-cyan-300 transition-colors">
                  {user?.name || "المستخدم"}
                </span>
                <div className="flex items-center gap-1 text-[10px] text-cyan-100">
                  <span className="max-w-[150px] truncate">
                    {user?.role === "owner"
                      ? "مالك المنظومة"
                      : user?.role === "manager"
                      ? user?.title || (isPrimaryManager ? "المدير الأساسي" : "مدير مساعد")
                      : user?.title || "موظف أمن وسلامة"}
                  </span>
                  <ChevronDown className="w-3 h-3 text-cyan-300 group-hover:translate-y-0.5 transition-transform" />
                </div>
              </div>
            </button>

            {/* Dropdown Menu */}
            {isDropdownOpen && (
              <div className="absolute top-full left-0 mt-2 w-60 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/30 rounded-2xl shadow-2xl p-2 z-50 text-right text-slate-800 dark:text-slate-100">
                <div className="p-2 border-b border-[#cadce9] dark:border-[#163d61]">
                  <p className="text-xs font-bold text-slate-900 dark:text-white">{user?.name}</p>
                  <p className="text-[11px] text-[#0891b2] dark:text-cyan-300 font-mono tabular-nums" dir="ltr">
                    {user?.phone || (user?.username ? `@${user.username}` : user?.employeeId)}
                  </p>
                  <span className="inline-block mt-1 px-2 py-0.5 text-[9px] bg-cyan-50 dark:bg-cyan-950/60 text-[#0891b2] dark:text-cyan-200 border border-cyan-200 dark:border-cyan-500/30 rounded-md font-semibold">
                    {user?.role === "owner"
                      ? "الصلاحية: مالك المنظومة (حساب مستقل)"
                      : user?.role === "manager"
                      ? isPrimaryManager
                        ? "الصلاحية: المدير الأساسي (كامل الصلاحيات)"
                        : `مدير مساعد (${user?.permissions?.length || 0} صلاحية)`
                      : `الوظيفة: ${user?.title || "موظف أمن"} (${user?.employeeId})`}
                  </span>
                </div>

                <button
                  onClick={() => {
                    setIsDropdownOpen(false);
                    setIsProfileModalOpen(true);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-slate-800 dark:text-slate-100 hover:bg-cyan-50 dark:hover:bg-[#0b2540] rounded-xl transition-colors mt-1 font-bold cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                  <span>الملف الشخصي{isPrimaryManager ? " (تعديل)" : ""}</span>
                </button>

                {onOpenInstallModal && (
                  <button
                    onClick={() => {
                      setIsDropdownOpen(false);
                      onOpenInstallModal();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-cyan-700 dark:text-cyan-300 hover:bg-cyan-50 dark:hover:bg-[#0b2540] rounded-xl transition-colors mt-1 font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                    <span>تثبيت التطبيق على الجوال</span>
                  </button>
                )}

                {onNavigateToAi && canAccessTab(user, "ai_assistant") && (
                  <button
                    onClick={() => {
                      setIsDropdownOpen(false);
                      onNavigateToAi();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-xs text-[#0891b2] dark:text-cyan-200 hover:bg-cyan-50 dark:hover:bg-[#0b2540] rounded-xl transition-colors mt-1 font-medium cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-300" />
                    <span>المساعد الذكي (AI)</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsDropdownOpen(false);
                    logout();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-xl transition-colors mt-1 font-medium cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                  <span>تسجيل الخروج</span>
                </button>
              </div>
            )}
          </div>
          </>
          )}
        </div>
      </div>

      {isApprovedActiveUser && (
        <UserProfileModal
          isOpen={isProfileModalOpen}
          onClose={() => setIsProfileModalOpen(false)}
        />
      )}
    </header>
  );
};
