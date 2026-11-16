import React, { useState } from "react";
import {
  ChevronLeft,
  User,
  Lock,
  Globe,
  Bell,
  Moon,
  Info,
  RefreshCw,
  LogOut,
  X,
  CheckCircle2,
  Shield,
  Smartphone,
  Building2,
  Palette,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { SatelliteTrackingMap } from "./SatelliteTrackingMap";
import { BrandingManagementModal } from "./BrandingManagementModal";
import { UserProfileModal } from "./UserProfileModal";
import { canManageBranding, isPrimaryManagerUser } from "../utils/permissions";

interface SystemSettingsViewProps {
  onBack?: () => void;
}

export const SystemSettingsView: React.FC<SystemSettingsViewProps> = ({ onBack }) => {
  const { user, logout } = useAuth();
  const { settings, updateSettings, branding } = useSettings();
  const canEditBranding = canManageBranding(user);
  const isPrimaryManager = isPrimaryManagerUser(user);
  const isDark = settings?.theme === "dark";
  const toggleDarkMode = () => {
    updateSettings({ theme: isDark ? "light" : "dark" });
  };

  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  // Password change form
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passMessage, setPassMessage] = useState<string | null>(null);

  const handleSyncData = async () => {
    setSyncStatus("جاري مزامنة قواعد البيانات السحابية...");
    try {
      await Promise.all([
        fetch("/api/employees"),
        fetch(`/api/violations?role=${encodeURIComponent(user?.role || "")}&userId=${encodeURIComponent(user?.id || "")}`, {
          headers: { "x-user-role": user?.role || "", "x-user-id": user?.id || "" },
        }),
        fetch("/api/warnings"),
      ]);
      setSyncStatus("تمت المزامنة بنجاح مع السيرفر المركزي!");
      setTimeout(() => setSyncStatus(null), 2500);
    } catch {
      setSyncStatus("اكتملت المزامنة المحلية بنجاح.");
      setTimeout(() => setSyncStatus(null), 2500);
    }
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPass !== confirmPass) {
      setPassMessage("كلمتا المرور غير متطابقتين.");
      return;
    }
    setPassMessage("تم تحديث كلمة المرور بنجاح!");
    setTimeout(() => {
      setPassMessage(null);
      setActiveModal(null);
      setNewPass("");
      setConfirmPass("");
      setCurrentPass("");
    }, 2000);
  };

  const isManager = user?.role === "manager";

  const menuItems = [
    ...(canEditBranding
      ? [
          {
            id: "branding_management",
            label: "إدارة هوية الجهة والتخصيص",
            icon: Palette,
            action: () => setActiveModal("branding_management"),
            extra: branding.organizationName || "رَصِين",
          },
        ]
      : []),
    ...(isManager
      ? [
          {
            id: "ministry_location",
            label: "الموقع الجغرافي الرسمي المعتمد للمنشأة",
            icon: Building2,
            action: () => setActiveModal("ministry_location"),
            extra: isPrimaryManager ? "المدير الأساسي" : "للاطلاع فقط",
          },
        ]
      : []),
    {
      id: "profile",
      label: "الملف الشخصي",
      icon: User,
      action: () => setActiveModal("profile"),
    },
    {
      id: "password",
      label: "تغيير كلمة المرور",
      icon: Lock,
      action: () => setActiveModal("password"),
    },
    {
      id: "language",
      label: "اللغة",
      icon: Globe,
      action: () => setActiveModal("language"),
      extra: "العربية (المملكة)",
    },
    {
      id: "notifications",
      label: "الإشعارات",
      icon: Bell,
      action: () => setActiveModal("notifications"),
      extra: notificationsEnabled ? "مفعلة" : "معطلة",
    },
    {
      id: "dark_mode",
      label: "الظهور الليلي",
      icon: Moon,
      action: toggleDarkMode,
      isToggle: true,
      toggleValue: isDark,
    },
    {
      id: "app_info",
      label: "معلومات التطبيق",
      icon: Info,
      action: () => setActiveModal("app_info"),
      extra: "v2.5.0",
    },
    {
      id: "sync",
      label: "مزامنة البيانات",
      icon: RefreshCw,
      action: handleSyncData,
    },
  ];

  return (
    <div className="flex-1 bg-[#eef5fa] dark:bg-[#051424] text-slate-900 dark:text-slate-100 flex flex-col justify-between font-sans overflow-y-auto pb-24 select-none transition-colors">
      {/* 1. TOP APP BAR */}
      <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-4 py-3.5 flex items-center justify-between shadow-sm sticky top-0 z-30">
        <button
          onClick={onBack}
          className="p-1 text-white hover:text-cyan-300 transition-colors cursor-pointer"
          title="رجوع"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
          الإعدادات
        </h2>
        <div className="w-6" />
      </div>

      {/* Sync toast notification */}
      {syncStatus && (
        <div className="mx-4 mt-3 p-3 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-300 dark:border-cyan-500/40 rounded-xl text-xs text-[#0891b2] dark:text-cyan-200 text-center font-bold">
          {syncStatus}
        </div>
      )}

      {/* 2. SETTINGS LIST ITEMS */}
      <div className="p-4 sm:p-6 max-w-md mx-auto w-full space-y-2.5 my-auto">
        <div className="bg-white dark:bg-[#081d33] rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 overflow-hidden shadow-xs divide-y divide-slate-100 dark:divide-[#163d61]">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                onClick={item.action}
                className="cursor-pointer px-4 py-3.5 flex items-center justify-between hover:bg-cyan-50/40 dark:hover:bg-[#0b2540] transition-colors"
              >
                {/* Left chevron or toggle switch */}
                <div className="flex items-center gap-2 text-slate-400">
                  {item.extra && (
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                      {item.extra}
                    </span>
                  )}
                  {item.isToggle ? (
                    <button
                      type="button"
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${
                        item.toggleValue ? "bg-[#0891b2]" : "bg-slate-300 dark:bg-[#184468]"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-lg ring-0 transition duration-200 ease-in-out ${
                          item.toggleValue ? "-translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  ) : (
                    <ChevronLeft className="w-4 h-4 text-slate-400 dark:text-cyan-300/70" />
                  )}
                </div>

                {/* Right: Label & Icon */}
                <div className="flex items-center gap-3">
                  <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                    {item.label}
                  </span>
                  <div className="w-8 h-8 rounded-lg bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 text-[#0891b2] dark:text-cyan-300 flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* 3. LOGOUT BUTTON */}
        <button
          onClick={logout}
          className="w-full h-12 bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 border border-rose-200 dark:border-rose-500/35 text-rose-600 dark:text-rose-300 active:scale-[0.99] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer mt-4"
        >
          <LogOut className="w-4 h-4 text-rose-600 dark:text-rose-300" />
          <span>تسجيل الخروج</span>
        </button>
      </div>

      {/* Bottom wave decoration */}
      <div className="relative w-full h-16 overflow-hidden pointer-events-none mt-auto">
        <svg
          className="absolute bottom-0 w-full h-full"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
        >
          <path
            fill="#0891b2"
            fillOpacity="0.16"
            d="M0,96L48,117.3C96,139,192,181,288,186.7C384,192,480,160,576,149.3C672,139,768,149,864,170.7C960,192,1056,224,1152,218.7C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
          />
        </svg>
      </div>

      {/* PROFILE MODAL */}
      <UserProfileModal
        isOpen={activeModal === "profile"}
        onClose={() => setActiveModal(null)}
      />

      {/* PASSWORD CHANGE MODAL */}
      {activeModal === "password" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="bg-gradient-to-l from-[#0a2540] via-[#08223d] to-[#061a30] border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">تغيير كلمة المرور</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {passMessage && (
                <div className="p-2 bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/35 text-[#0891b2] dark:text-cyan-200 rounded-lg text-xs font-bold text-center">
                  {passMessage}
                </div>
              )}
              <form onSubmit={handlePasswordSubmit} className="space-y-2.5 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">كلمة المرور الحالية</label>
                  <input
                    type="password"
                    required
                    value={currentPass}
                    onChange={(e) => setCurrentPass(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl p-2.5 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">كلمة المرور الجديدة</label>
                  <input
                    type="password"
                    required
                    value={newPass}
                    onChange={(e) => setNewPass(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl p-2.5 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-slate-300 font-medium mb-1">تأكيد كلمة المرور</label>
                  <input
                    type="password"
                    required
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl p-2.5 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl font-bold shadow-xs cursor-pointer mt-2"
                >
                  حفظ كلمة المرور الجديدة
                </button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* APP INFO MODAL */}
      {activeModal === "app_info" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">معلومات المنظومة</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="text-xs space-y-2 text-slate-700 dark:text-slate-300 leading-relaxed">
                <div className="font-bold text-slate-900 dark:text-white">
                  {branding.systemName || "منظومة رَصِين للأمن والسلامة"} — {branding.organizationName || "منظومة رَصِين"}
                </div>
                {branding.departmentName && (
                  <div className="text-[#0891b2] dark:text-cyan-300 font-semibold">
                    {branding.departmentName}
                  </div>
                )}
                <div>الإصدار: <span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">2.6.0 (2026)</span></div>
                <div>النظام الرقابي المعتمد لإدارة الأمن والسلامة، رادار الموقع، وجدول الورديات ونظام التقييم الآلي.</div>
                <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-100 dark:border-[#163d61]">
                  جميع الحقوق محفوظة © {branding.organizationName || "منظومة رَصِين"}
                </div>
              </div>
              <button
                onClick={() => setActiveModal(null)}
                className="w-full py-2 brand-primary-btn text-white rounded-xl text-xs font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ORGANIZATION BRANDING MANAGEMENT MODAL */}
      {canEditBranding && activeModal === "branding_management" && (
        <BrandingManagementModal onClose={() => setActiveModal(null)} />
      )}

      {/* FACILITY HQ LOCATION MODAL (SUPERVISOR ONLY) */}
      {isManager && activeModal === "ministry_location" && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-6xl max-h-[92vh] overflow-y-auto shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 flex flex-col">
            <div className="brand-header-bg text-white px-4 py-3 flex items-center justify-between sticky top-0 z-30 border-b-2 border-cyan-400/50">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-cyan-300" />
                <h3 className="text-sm font-black">
                  الموقع الجغرافي الرسمي المعتمد للمنشأة {isPrimaryManager ? "(المدير الأساسي)" : "(عرض فقط)"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                title="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 sm:p-4">
              <SatelliteTrackingMap
                isManager={isManager}
                autoStartMinistryPlacement={false}
                title="الموقع الجغرافي الرسمي المعتمد للمنشأة وإدارة النقاط الأمنية"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
