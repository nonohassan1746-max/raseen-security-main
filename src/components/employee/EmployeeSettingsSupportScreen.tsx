import React, { useState } from "react";
import {
  Bell,
  CheckCircle2,
  ChevronLeft,
  Globe,
  Info,
  Lock,
  LogOut,
  Moon,
  RefreshCw,
  Smartphone,
  User,
} from "lucide-react";
import { ExecutiveTab } from "../ExecutiveSidebar";
import { useAuth } from "../../context/AuthContext";
import { useSettings } from "../../context/SettingsContext";
import { triggerManualFullSync } from "../../utils/syncBus";
import { UserProfileModal } from "../UserProfileModal";
import { EmployeeSplashLoginPreview } from "./EmployeeSplashLoginPreview";
import { EmployeeBottomWave } from "./EmployeeBottomWave";

interface EmployeeSettingsSupportScreenProps {
  onNavigate: (tab: ExecutiveTab) => void;
  onOpenLoginPreview?: () => void;
}

export const EmployeeSettingsSupportScreen: React.FC<EmployeeSettingsSupportScreenProps> = ({
  onNavigate,
  onOpenLoginPreview,
}) => {
  const { user, logout } = useAuth();
  const { branding } = useSettings();
  const [profileOpen, setProfileOpen] = useState(false);
  const [showAppInfo, setShowAppInfo] = useState(false);
  const [showLoginPreview, setShowLoginPreview] = useState(false);
  const [nightMode, setNightMode] = useState<boolean>(() =>
    typeof document !== "undefined" && document.documentElement.classList.contains("dark")
  );
  const [syncing, setSyncing] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const handleToggleNight = () => {
    const next = !nightMode;
    setNightMode(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("theme", next ? "dark" : "light");
    }
  };

  const handleSyncData = async () => {
    setSyncing(true);
    try {
      await triggerManualFullSync();
      setToastMsg("تمت مزامنة جميع بيانات التطبيق بنجاح.");
      setTimeout(() => setToastMsg(null), 3000);
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div dir="rtl" className="flex flex-col min-h-full bg-[#edf4f3]">
      <div className="p-3.5 space-y-4 flex-1">
        {toastMsg && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-[#0b5345] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Exact 7 Settings Rows (Matching Reference Image 2 Screen 8: الإعدادات) */}
        <div className="rounded-2xl bg-white border border-[#dceae6] shadow-[0_3px_12px_rgba(11,83,69,0.06)] divide-y divide-[#eef5f3] overflow-hidden">
          {/* 1. الملف الشخصي */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </span>
              <span className="text-xs font-black text-[#0a3c32]">الملف الشخصي</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-slate-400 max-w-[110px] truncate">
                {user?.name}
              </span>
              <ChevronLeft className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* 2. تغيير كلمة المرور */}
          <button
            type="button"
            onClick={() => setProfileOpen(true)}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4" />
              </span>
              <span className="text-xs font-black text-[#0a3c32]">تغيير كلمة المرور</span>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400" />
          </button>

          {/* 3. اللغة */}
          <button
            type="button"
            onClick={() => {
              setToastMsg("اللغة المعتمدة للتطبيق: العربية (رسمي)");
              setTimeout(() => setToastMsg(null), 2500);
            }}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <Globe className="w-4 h-4" />
              </span>
              <span className="text-xs font-black text-[#0a3c32]">اللغة</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-[#127962]">العربية</span>
              <ChevronLeft className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* 4. الإشعارات */}
          <button
            type="button"
            onClick={() => onNavigate("employee_notifications")}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <Bell className="w-4 h-4" />
              </span>
              <span className="text-xs font-black text-[#0a3c32]">الإشعارات</span>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400" />
          </button>

          {/* 5. الظهور الليلي */}
          <button
            type="button"
            onClick={handleToggleNight}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <Moon className="w-4 h-4" />
              </span>
              <span className="text-xs font-black text-[#0a3c32]">الظهور الليلي</span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center ${
                  nightMode ? "bg-[#0b5345] justify-start" : "bg-slate-200 justify-end"
                }`}
              >
                <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
              </span>
              <ChevronLeft className="w-4 h-4 text-slate-400" />
            </div>
          </button>

          {/* 6. معلومات التطبيق */}
          <div>
            <button
              type="button"
              onClick={() => setShowAppInfo((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                  <Info className="w-4 h-4" />
                </span>
                <span className="text-xs font-black text-[#0a3c32]">معلومات التطبيق</span>
              </div>
              <ChevronLeft
                className={`w-4 h-4 text-slate-400 transition-transform ${
                  showAppInfo ? "-rotate-90" : ""
                }`}
              />
            </button>
            {showAppInfo && (
              <div className="px-4 pb-3.5 pt-2 bg-[#f8fbfa] text-[11px] text-slate-600 space-y-1.5 border-t border-[#eef5f3]">
                <div>
                  الجهة: <strong>{branding.organizationName || "وزارة التجارة"}</strong>
                </div>
                <div>
                  الفرع: <strong>{branding.departmentName || "فرع منطقة مكة المكرمة"}</strong>
                </div>
                <div>
                  النظام: <strong>تطبيق الموظفين — منظومة رَصِين للأمن والسلامة</strong>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenLoginPreview) onOpenLoginPreview();
                    else setShowLoginPreview(true);
                  }}
                  className="mt-1 inline-flex items-center gap-1.5 text-[#0b5345] font-black hover:underline cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>معاينة شاشة البداية وتسجيل الدخول</span>
                </button>
              </div>
            )}
          </div>

          {/* 7. مزامنة البيانات */}
          <button
            type="button"
            onClick={handleSyncData}
            className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#f6faf8] transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#e6f2ef] text-[#0b5345] flex items-center justify-center shrink-0">
                <RefreshCw className={`w-4 h-4 ${syncing ? "animate-spin" : ""}`} />
              </span>
              <span className="text-xs font-black text-[#0a3c32]">مزامنة البيانات</span>
            </div>
            <ChevronLeft className="w-4 h-4 text-slate-400" />
          </button>
        </div>

        {/* Soft Red Logout Button (Exact Match to Reference Image 2 Screen 8) */}
        <button
          type="button"
          onClick={logout}
          className="w-full h-12 rounded-2xl bg-[#f9e1df] hover:bg-[#f5d2cf] border border-[#f2c4c0] text-[#b42318] text-xs font-black flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-xs"
        >
          <LogOut className="w-4 h-4" />
          <span>تسجيل الخروج</span>
        </button>
      </div>

      {profileOpen && (
        <UserProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
      )}

      {showLoginPreview && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowLoginPreview(false)}
        >
          <div
            className="w-full max-w-[390px] h-[min(780px,90vh)] rounded-[34px] overflow-hidden shadow-2xl border-[6px] border-[#0a2a23] bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <EmployeeSplashLoginPreview
              mode="preview"
              initialScreen="splash"
              onClose={() => setShowLoginPreview(false)}
            />
          </div>
        </div>
      )}

      <EmployeeBottomWave />
    </div>
  );
};
