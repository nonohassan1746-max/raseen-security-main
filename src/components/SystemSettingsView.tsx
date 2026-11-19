import React, { useEffect, useState } from "react";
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
  Palette,
  FileText,
  CheckCircle2,
  AlertCircle,
  ScanFace,
  BellOff,
  MessageSquare,
  Smartphone,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { useEmployeeChat } from "../context/EmployeeChatContext";
import { useWebPush } from "../hooks/useWebPush";
import { BrandingManagementModal } from "./BrandingManagementModal";
import { UserProfileModal } from "./UserProfileModal";
import { BiometricSecuritySection } from "./BiometricSecuritySection";
import { canManageBranding } from "../utils/permissions";

interface SystemSettingsViewProps {
  onBack?: () => void;
}

export const SystemSettingsView: React.FC<SystemSettingsViewProps> = ({ onBack }) => {
  const { user, logout, refreshProfile } = useAuth();
  const {
    settings,
    updateSettings,
    saveSystemSettings,
    unifiedRealtimeSync,
    branding,
    activeAppDesign,
    sharedSettings,
  } = useSettings();
  const effectiveDesign = user?.role === "owner" ? null : activeAppDesign;
  const canEditBranding = canManageBranding(user);
  const isManager = user?.role === "manager";
  const isDark = settings?.theme === "dark";
  const notificationsEnabled = settings?.notificationsEnabled !== false;
  const { chatEnabled, muted: chatMuted, toggleMute: toggleChatMute } = useEmployeeChat();
  const {
    isSupported: pushSupported,
    isSubscribed: pushSubscribed,
    loading: pushLoading,
    statusMessage: pushStatusMsg,
    subscribeToPush,
    sendTestPush,
  } = useWebPush();
  const [chatMuteBusy, setChatMuteBusy] = useState(false);

  const toggleDarkMode = () => {
    updateSettings({ theme: isDark ? "light" : "dark" });
  };

  const [activeModal, setActiveModal] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Operational instructions form (synced with server)
  const [instructionsText, setInstructionsText] = useState(
    settings.operationalInstructions || settings.systemInstruction || ""
  );
  const [instructionsSaving, setInstructionsSaving] = useState(false);
  const [instructionsMessage, setInstructionsMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  useEffect(() => {
    setInstructionsText(settings.operationalInstructions || settings.systemInstruction || "");
  }, [settings.operationalInstructions, settings.systemInstruction]);

  // Password change form
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [passSaving, setPassSaving] = useState(false);
  const [passMessage, setPassMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const handleSyncData = async () => {
    if (syncing) return;
    setSyncing(true);
    setSyncStatus("جاري مزامنة جميع القوائم والبيانات من القاعدة المركزية...");
    try {
      await Promise.all([
        unifiedRealtimeSync({ resources: ["*"], actor: user, forceBroadcast: true }),
        refreshProfile(),
      ]);
      setSyncStatus("تمت المزامنة الكاملة بنجاح مع السيرفر المركزي!");
    } catch {
      setSyncStatus("تعذر إتمام بعض طلبات المزامنة، يرجى التحقق من الاتصال.");
    } finally {
      setSyncing(false);
      setTimeout(() => setSyncStatus(null), 2800);
    }
  };

  const handleToggleCentralNotifications = async () => {
    const nextVal = !notificationsEnabled;
    if (isManager) {
      const res = await saveSystemSettings({ notificationsEnabled: nextVal }, user);
      if (res.ok) {
        setSyncStatus(
          nextVal
            ? "تم تفعيل إشعارات المنظومة ومزامنتها لجميع الأجهزة."
            : "تم إيقاف إشعارات المنظومة ومزامنة القرار."
        );
        setTimeout(() => setSyncStatus(null), 2500);
      } else {
        setSyncStatus(res.error || "تعذر تحديث حالة الإشعارات.");
        setTimeout(() => setSyncStatus(null), 2500);
      }
    } else {
      updateSettings({ notificationsEnabled: nextVal });
    }
  };

  const handleSaveInstructions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isManager) return;
    setInstructionsSaving(true);
    setInstructionsMessage(null);
    const res = await saveSystemSettings(
      {
        operationalInstructions: instructionsText.trim(),
        systemInstruction: instructionsText.trim(),
      },
      user
    );
    setInstructionsSaving(false);
    if (!res.ok) {
      setInstructionsMessage({ type: "err", text: res.error || "تعذر حفظ التعليمات." });
      return;
    }
    setInstructionsMessage({
      type: "ok",
      text: "تم حفظ التعليمات التشغيلية ومزامنتها فوراً مع جميع الموظفين!",
    });
    setTimeout(() => {
      setInstructionsMessage(null);
      setActiveModal(null);
    }, 1500);
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMessage(null);
    if (newPass.length < 6) {
      setPassMessage({ type: "err", text: "كلمة المرور الجديدة يجب أن لا تقل عن 6 خانات." });
      return;
    }
    if (newPass !== confirmPass) {
      setPassMessage({ type: "err", text: "كلمتا المرور غير متطابقتين." });
      return;
    }
    setPassSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": user?.id || "",
          "x-user-role": user?.role || "",
        },
        body: JSON.stringify({
          currentPassword: currentPass,
          newPassword: newPass,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setPassMessage({ type: "err", text: data.error || "تعذر تحديث كلمة المرور." });
        setPassSaving(false);
        return;
      }
      setPassMessage({ type: "ok", text: data.message || "تم تحديث كلمة المرور وحفظها بنجاح!" });
      setTimeout(() => {
        setPassMessage(null);
        setActiveModal(null);
        setNewPass("");
        setConfirmPass("");
        setCurrentPass("");
      }, 1600);
    } catch {
      setPassMessage({ type: "err", text: "تعذر الاتصال بالخادم لتحديث كلمة المرور." });
    } finally {
      setPassSaving(false);
    }
  };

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
    {
      id: "instructions",
      label: isManager ? "إدارة التعليمات التشغيلية والتوجيهات" : "التعليمات التشغيلية والتوجيهات",
      icon: FileText,
      action: () => setActiveModal("instructions"),
      extra: isManager ? "مزامنة فورية" : "اطلاع",
    },
    {
      id: "profile",
      label: "الملف الشخصي",
      icon: User,
      action: () => setActiveModal("profile"),
    },
    ...(user?.role !== "owner"
      ? [
          {
            id: "password",
            label: "تغيير كلمة المرور",
            icon: Lock,
            action: () => setActiveModal("password"),
          },
        ]
      : []),
    ...(sharedSettings?.biometricPolicyEnabled !== false &&
    effectiveDesign?.features?.enableBiometricLogin !== false
      ? [
          {
            id: "biometrics",
            label: "الدخول بالبصمة وبصمة الوجه (Face ID)",
            icon: ScanFace,
            action: () => setActiveModal("biometrics"),
            extra: user?.biometricEnabled ? "مفعّل" : "غير مفعّل",
          },
        ]
      : []),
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
    ...(effectiveDesign?.features?.enableThemeSwitcher !== false
      ? [
          {
            id: "dark_mode",
            label: "الظهور الليلي",
            icon: Moon,
            action: toggleDarkMode,
            isToggle: true,
            toggleValue: isDark,
          },
        ]
      : []),
    {
      id: "app_info",
      label: "معلومات التطبيق",
      icon: Info,
      action: () => setActiveModal("app_info"),
      extra: "v2.6.0",
    },
    {
      id: "sync",
      label: syncing ? "جاري المزامنة..." : "مزامنة البيانات",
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
                    <Icon className={`w-4 h-4 ${item.id === "sync" && syncing ? "animate-spin" : ""}`} />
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

      {/* OPERATIONAL INSTRUCTIONS MODAL */}
      {activeModal === "instructions" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-md shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">
                {isManager ? "تعديل التعليمات التشغيلية العامة" : "التعليمات التشغيلية المعتمدة"}
              </h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {instructionsMessage && (
                <div
                  className={`p-2.5 rounded-xl border font-bold flex items-center gap-2 ${
                    instructionsMessage.type === "ok"
                      ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/40 text-emerald-700 dark:text-emerald-200"
                      : "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/40 text-rose-700 dark:text-rose-200"
                  }`}
                >
                  {instructionsMessage.type === "ok" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{instructionsMessage.text}</span>
                </div>
              )}

              {isManager ? (
                <form onSubmit={handleSaveInstructions} className="space-y-3">
                  <label className="block text-slate-700 dark:text-slate-200 font-bold">
                    نص التعليمات والتوجيهات التشغيلية الموجهة لجميع رجال الأمن:
                  </label>
                  <textarea
                    rows={5}
                    required
                    value={instructionsText}
                    onChange={(e) => setInstructionsText(e.target.value)}
                    placeholder="أدخل التعليمات التشغيلية المعتمدة..."
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl p-3 focus:outline-none focus:border-[#0891b2] leading-relaxed"
                  />
                  {settings.updatedAt && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      آخر تحديث: {new Date(settings.updatedAt).toLocaleString("ar-SA")}
                      {settings.updatedBy ? ` • بواسطة: ${settings.updatedBy}` : ""}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={instructionsSaving}
                    className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-60 text-white rounded-xl font-bold shadow-xs cursor-pointer"
                  >
                    {instructionsSaving ? "جاري الحفظ والمزامنة..." : "حفظ ومزامنة لجميع الأجهزة"}
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  <div className="p-3.5 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl leading-relaxed text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {settings.operationalInstructions ||
                      settings.systemInstruction ||
                      "لا توجد تعليمات تشغيلية مضافة حالياً."}
                  </div>
                  {settings.updatedAt && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      آخر تحديث: {new Date(settings.updatedAt).toLocaleString("ar-SA")}
                      {settings.updatedBy ? ` • بواسطة: ${settings.updatedBy}` : ""}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setActiveModal(null)}
                    className="w-full py-2.5 brand-primary-btn text-white rounded-xl font-bold cursor-pointer"
                  >
                    إغلاق
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS SETTINGS MODAL */}
      {activeModal === "notifications" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">إعدادات الإشعارات والتنبيهات</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                <div>
                  <div className="font-bold text-slate-800 dark:text-white">تنبيهات المنظومة الفورية</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {isManager
                      ? "تفعيل أو إيقاف الإشعارات على مستوى المنظومة بالكامل"
                      : "حالة نظام الإشعارات المعتمدة في المنظومة"}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleToggleCentralNotifications}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    notificationsEnabled ? "bg-[#0891b2]" : "bg-slate-300 dark:bg-[#184468]"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                      notificationsEnabled ? "-translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>

              {chatEnabled && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468]">
                  <div className="pl-2">
                    <div className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                      {chatMuted ? (
                        <BellOff className="w-3.5 h-3.5 text-amber-500" />
                      ) : (
                        <MessageSquare className="w-3.5 h-3.5 text-[#0891b2]" />
                      )}
                      <span>كتم إشعارات وصوت شات الموظفين</span>
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      إيقاف صوت التنبيه وإشعارات الرسائل الجديدة لحسابك فقط
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={chatMuteBusy}
                    onClick={async () => {
                      setChatMuteBusy(true);
                      await toggleChatMute(!chatMuted);
                      setChatMuteBusy(false);
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      chatMuted ? "bg-amber-500" : "bg-slate-300 dark:bg-[#184468]"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
                        chatMuted ? "-translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-[#0891b2]" />
                    <span>إشعارات الجوال في الخلفية</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                      pushSubscribed
                        ? "bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300"
                        : "bg-slate-200 dark:bg-[#103254] text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {pushSubscribed ? "مفعّلة" : "غير مفعّلة"}
                  </span>
                </div>
                {pushStatusMsg && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {pushStatusMsg}
                  </p>
                )}
                <div className="flex items-center gap-2">
                  {pushSupported && !pushSubscribed && (
                    <button
                      type="button"
                      disabled={pushLoading}
                      onClick={() => void subscribeToPush()}
                      className="flex-1 py-2 rounded-lg bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      {pushLoading ? "جاري التفعيل..." : "تفعيل إشعارات الجوال"}
                    </button>
                  )}
                  {pushSubscribed && (
                    <button
                      type="button"
                      disabled={pushLoading}
                      onClick={() => void sendTestPush()}
                      className="flex-1 py-2 rounded-lg bg-[#0a2540] hover:bg-[#123960] text-white font-bold cursor-pointer disabled:opacity-60"
                    >
                      إرسال إشعار تجريبي
                    </button>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-full py-2.5 brand-primary-btn text-white rounded-xl font-bold cursor-pointer"
              >
                حفظ وإغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LANGUAGE MODAL */}
      {activeModal === "language" && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4" dir="rtl">
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-sm shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between">
              <h4 className="font-bold text-sm text-white">لغة التطبيق</h4>
              <button onClick={() => setActiveModal(null)} className="text-cyan-200 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-xl bg-cyan-50 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/40 font-bold text-[#0891b2] dark:text-cyan-200 flex items-center justify-between">
                <span>العربية (المملكة العربية السعودية)</span>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-full py-2.5 brand-primary-btn text-white rounded-xl font-bold cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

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
                <div
                  className={`p-2.5 rounded-lg text-xs font-bold text-center border ${
                    passMessage.type === "ok"
                      ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-200 dark:border-emerald-500/35 text-emerald-700 dark:text-emerald-200"
                      : "bg-rose-50 dark:bg-rose-500/15 border-rose-200 dark:border-rose-500/35 text-rose-700 dark:text-rose-200"
                  }`}
                >
                  {passMessage.text}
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
                    minLength={6}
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
                    minLength={6}
                    value={confirmPass}
                    onChange={(e) => setConfirmPass(e.target.value)}
                    className="w-full bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] text-slate-900 dark:text-slate-100 rounded-xl p-2.5 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
                  />
                </div>
                <button
                  type="submit"
                  disabled={passSaving}
                  className="w-full py-2.5 bg-[#0891b2] hover:bg-[#0284c7] disabled:opacity-60 text-white rounded-xl font-bold shadow-xs cursor-pointer mt-2"
                >
                  {passSaving ? "جاري التحديث..." : "حفظ كلمة المرور الجديدة"}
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

      {/* BIOMETRIC SECURITY SETTINGS MODAL */}
      {activeModal === "biometrics" && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-[#081d33] rounded-2xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl border border-[#cadce9] dark:border-cyan-500/30 text-right overflow-hidden">
            <div className="brand-header-bg border-b-2 border-cyan-400/50 text-white px-5 py-3.5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-cyan-300" />
                <h4 className="font-bold text-sm text-white">
                  إعدادات الدخول ببصمة الوجه والإصبع
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="text-cyan-200 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto space-y-3">
              <BiometricSecuritySection />
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="w-full py-2.5 brand-primary-btn text-white rounded-xl text-xs font-bold cursor-pointer"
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
    </div>
  );
};
