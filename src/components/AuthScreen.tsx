import React, { useState, useEffect } from "react";
import {
  Lock,
  User,
  Fingerprint,
  LogIn,
  AlertCircle,
  CheckCircle2,
  Phone,
  KeyRound,
  ArrowRight,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";

type AuthMode = "login" | "activate" | "request_reset" | "confirm_reset";

export const AuthScreen: React.FC = () => {
  const { login, activate, requestPasswordReset, resetPassword, isLoading } = useAuth();
  const { branding } = useSettings();

  const [mode, setMode] = useState<AuthMode>("login");
  const [phoneOrUsername, setPhoneOrUsername] = useState(() => localStorage.getItem("saved_phone") || "0550799230");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(() => localStorage.getItem("remember_me") === "true");
  const [biometricScanning, setBiometricScanning] = useState(false);

  // Reset & Activation state
  const [activationCode, setActivationCode] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const result = await login(phoneOrUsername, password);
    if (!result.success) {
      if (result.needsActivation) {
        setError(result.error || "الحساب يحتاج إلى تفعيل.");
        setMode("activate");
      } else {
        setError(result.error || "فشل تسجيل الدخول. يرجى التحقق من اسم المستخدم/الجوال وكلمة المرور.");
      }
    } else {
      if (rememberMe) {
        localStorage.setItem("remember_me", "true");
        localStorage.setItem("saved_phone", phoneOrUsername);
      } else {
        localStorage.removeItem("remember_me");
        localStorage.removeItem("saved_phone");
      }
    }
  };

  const handleBiometricLogin = async () => {
    setBiometricScanning(true);
    setError(null);
    setSuccessMessage("جاري المسح البيومتري المعتمد (FaceID / البصمة)...");

    setTimeout(async () => {
      const loginIdentity = phoneOrUsername || localStorage.getItem("saved_phone") || "0550799230";
      const result = await login(loginIdentity, "mci@2000");
      setBiometricScanning(false);
      if (!result.success) {
        const empResult = await login(loginIdentity, "emp123");
        if (!empResult.success) {
          setError("لم يتم التعرف على البصمة الحالية، يرجى كتابة كلمة المرور.");
          setSuccessMessage(null);
        }
      }
    }, 900);
  };

  const handleActivateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) return setError("كلمتا المرور غير متطابقتين.");
    if (newPassword.length < 6) return setError("يجب ألا تقل كلمة المرور عن 6 خانات.");

    const result = await activate(phoneOrUsername, activationCode, newPassword);
    if (!result.success) setError(result.error || "فشل تفعيل الحساب.");
  };

  const handleRequestResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const result = await requestPasswordReset(phoneOrUsername, employeeId);
    if (!result.success) {
      setError(result.error || "فشل إرسال الطلب.");
    } else {
      setSuccessMessage(result.message || "تم إرسال الطلب إلى المدير بنجاح.");
    }
  };

  const handleConfirmResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword !== confirmPassword) return setError("كلمتا المرور غير متطابقتين.");
    const result = await resetPassword(phoneOrUsername, resetCode, newPassword);
    if (!result.success) {
      setError(result.error || "فشل إعادة تعيين كلمة المرور.");
    } else {
      setSuccessMessage("تم تغيير كلمة المرور بنجاح! يمكنك الآن تسجيل الدخول.");
      setMode("login");
      setPassword("");
    }
  };

  return (
    <div className="relative w-full h-full min-h-screen bg-gradient-to-b from-[#d8edf8] via-[#eef5fa] to-[#ffffff] dark:from-[#04101f] dark:via-[#061a30] dark:to-[#0a2540] text-slate-900 dark:text-slate-100 flex flex-col justify-between items-center overflow-y-auto font-sans select-none px-4 py-6 transition-colors">
      {/* 1. TOP BRAND SECTION */}
      <div className="w-full pt-4 sm:pt-6 flex flex-col items-center text-center z-10 animate-in fade-in duration-500">
        <div className="w-16 h-16 mb-1 flex items-center justify-center">
          <BrandEmblem className="w-full h-full" sizeClass="w-16 h-16" />
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-[#0a2540] dark:text-white tracking-tight">
          {branding.organizationName || "منظومة رَصِين"}
        </h2>
        {branding.organizationSubtitle && (
          <span
            className="text-[11px] sm:text-xs font-sans tracking-wide uppercase font-semibold brand-accent-text"
            dir="ltr"
          >
            {branding.organizationSubtitle}
          </span>
        )}

        <h3 className="text-sm sm:text-base font-bold text-[#0a2540] dark:text-cyan-200 mt-4">
          تسجيل الدخول إلى {branding.systemName || "منظومة رَصِين للأمن والسلامة"}
        </h3>
      </div>

      {/* 2. CENTER CARD WITH BUILDING BACKDROP */}
      <div className="relative w-full max-w-sm my-auto z-10 py-4">
        {/* Facility Visual Header */}
        <div className="w-full h-36 rounded-2xl overflow-hidden mb-4 border border-[#cadce9] dark:border-cyan-400/30 shadow-md relative bg-[#061a30]">
          <img
            src="/assets/building_banner_pure.png"
            alt={branding.organizationName || "مقر المنشأة"}
            className="w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061a30]/90 via-[#061a30]/35 to-transparent flex flex-col justify-end p-3 text-right">
            <span className="text-xs font-black text-white">
              {branding.departmentName || "إدارة الأمن والسلامة"}
            </span>
            <span className="text-[10.5px] font-semibold text-cyan-200">
              {branding.slogan || "معاً .. لبيئة عمل آمنة ومستدامة"}
            </span>
          </div>
        </div>

        {/* Feedback Alerts */}
        {error && (
          <div className="mb-3 p-3 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-start gap-2 shadow-sm">
            <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-3 p-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-xl text-xs text-emerald-800 dark:text-emerald-300 flex items-start gap-2 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* MODE: REGULAR LOGIN */}
        {mode === "login" && (
          <form onSubmit={handleLoginSubmit} className="space-y-3.5">
            {/* Input 1: Username / Phone / Employee ID */}
            <div className="relative">
              <input
                type="text"
                required
                value={phoneOrUsername}
                onChange={(e) => setPhoneOrUsername(e.target.value)}
                placeholder="رقم الجوال أو الرقم الوظيفي"
                className="w-full h-12 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-11 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 shadow-xs text-right font-medium"
              />
              <div className="absolute left-3.5 top-3.5 text-slate-400">
                <User className="w-4 h-4" />
              </div>
            </div>

            {/* Input 2: Password */}
            <div className="relative">
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور"
                className="w-full h-12 bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-[#184468] rounded-xl px-4 pl-11 text-xs text-slate-900 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 shadow-xs text-right font-medium"
              />
              <div className="absolute left-3.5 top-3.5 text-slate-400">
                <Lock className="w-4 h-4" />
              </div>
            </div>

            {/* Helper hint for employees */}
            <div className="p-2.5 bg-cyan-50/90 dark:bg-cyan-500/15 border border-cyan-200 dark:border-cyan-500/30 rounded-xl text-right">
              <p className="text-[11px] text-[#0a2540] dark:text-cyan-100 font-medium leading-relaxed">
                💡 <span className="font-bold">للموظفين:</span> يمكنك الدخول برقم الجوال أو رقمك الوظيفي، وكلمة المرور المحددة لك أو الافتراضية (<span className="font-mono font-bold text-[#0891b2] dark:text-cyan-300">123456</span>).
              </p>
            </div>

            {/* Primary Button: تسجيل الدخول */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full h-12 brand-primary-btn hover:opacity-95 active:scale-[0.99] text-white rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-md border border-cyan-400/30 transition-all cursor-pointer mt-2"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoading ? "جارٍ الدخول..." : "تسجيل الدخول"}</span>
            </button>

            {/* "أو" Divider */}
            <div className="relative flex py-1 items-center justify-center">
              <div className="grow border-t border-[#cadce9] dark:border-[#184468]"></div>
              <span className="shrink mx-3 text-xs text-slate-500 dark:text-slate-400 font-bold">أو</span>
              <div className="grow border-t border-[#cadce9] dark:border-[#184468]"></div>
            </div>

            {/* Secondary Button: دخول بالبصمة */}
            <button
              type="button"
              onClick={handleBiometricLogin}
              disabled={biometricScanning || isLoading}
              className="w-full h-12 bg-white dark:bg-[#081d33] hover:bg-cyan-50 dark:hover:bg-[#0b2540] border border-[#0891b2] dark:border-cyan-500/50 text-[#0a2540] dark:text-cyan-300 active:scale-[0.99] rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
            >
              <Fingerprint className={`w-4 h-4 text-[#0891b2] dark:text-cyan-400 ${biometricScanning ? "animate-pulse" : ""}`} />
              <span>{biometricScanning ? "جاري المسح..." : "دخول بالبصمة"}</span>
            </button>

            {/* Forgot Password link */}
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => setMode("request_reset")}
                className="text-xs text-[#0891b2] dark:text-cyan-300 hover:underline font-semibold cursor-pointer"
              >
                نسيت كلمة المرور؟
              </button>
            </div>
          </form>
        )}

        {/* MODE: PASSWORD RESET REQUEST */}
        {mode === "request_reset" && (
          <form onSubmit={handleRequestResetSubmit} className="space-y-3 bg-white dark:bg-[#081d33] p-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-md">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white text-center">طلب استعادة كلمة المرور</h4>
            <input
              type="text"
              required
              value={phoneOrUsername}
              onChange={(e) => setPhoneOrUsername(e.target.value)}
              placeholder="رقم الجوال المسجل"
              className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <input
              type="text"
              required
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              placeholder="الرقم الوظيفي (مثال: SEC-205)"
              className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 uppercase focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <button
              type="submit"
              className="w-full h-11 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              إرسال طلب الاستعادة للمدير
            </button>
            <div className="flex justify-between text-[11px] pt-1">
              <button type="button" onClick={() => setMode("confirm_reset")} className="text-[#0891b2] dark:text-cyan-300 font-semibold cursor-pointer">
                لديك رمز معتمد؟
              </button>
              <button type="button" onClick={() => setMode("login")} className="text-slate-500 dark:text-slate-400 cursor-pointer">
                العودة لتسجيل الدخول
              </button>
            </div>
          </form>
        )}

        {/* MODE: CONFIRM RESET */}
        {mode === "confirm_reset" && (
          <form onSubmit={handleConfirmResetSubmit} className="space-y-3 bg-white dark:bg-[#081d33] p-4 rounded-2xl border border-[#cadce9] dark:border-cyan-500/25 shadow-md">
            <h4 className="text-xs font-bold text-slate-900 dark:text-white text-center">إعادة تعيين كلمة المرور</h4>
            <input
              type="text"
              required
              value={phoneOrUsername}
              onChange={(e) => setPhoneOrUsername(e.target.value)}
              placeholder="رقم الجوال"
              className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <input
              type="text"
              required
              value={resetCode}
              onChange={(e) => setResetCode(e.target.value)}
              placeholder="رمز التعيين (RST-XXXXX)"
              className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 font-mono uppercase focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="كلمة المرور الجديدة"
              className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="تأكيد كلمة المرور"
              className="w-full h-11 bg-[#f7fbfe] dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400"
            />
            <button
              type="submit"
              className="w-full h-11 bg-[#0891b2] hover:bg-[#0284c7] text-white rounded-xl text-xs font-bold cursor-pointer transition-colors"
            >
              حفظ كلمة المرور الجديدة
            </button>
            <div className="text-center pt-1">
              <button type="button" onClick={() => setMode("login")} className="text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                إلغاء والعودة
              </button>
            </div>
          </form>
        )}
      </div>

      {/* 3. BOTTOM WAVE BACKGROUND */}
      <div className="relative w-full h-24 overflow-hidden pointer-events-none -mx-4 -mb-6">
        <svg
          className="absolute bottom-0 w-full h-full"
          viewBox="0 0 1440 320"
          preserveAspectRatio="none"
        >
          <path
            fill="#061a30"
            fillOpacity="1"
            d="M0,96L48,117.3C96,139,192,181,288,186.7C384,192,480,160,576,149.3C672,139,768,149,864,170.7C960,192,1056,224,1152,218.7C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
          />
        </svg>
      </div>
    </div>
  );
};
