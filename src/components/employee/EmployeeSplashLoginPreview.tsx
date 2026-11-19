import React, { useEffect, useState } from "react";
import { Eye, EyeOff, Fingerprint, Lock, LogIn, User, X } from "lucide-react";
import { useAuth } from "../../context/AuthContext";

interface EmployeeSplashLoginPreviewProps {
  mode?: "preview" | "live";
  initialScreen?: "splash" | "login";
  onClose?: () => void;
  onForgotPassword?: () => void;
  backLabel?: string;
}

export const EmployeeSplashLoginPreview: React.FC<EmployeeSplashLoginPreviewProps> = ({
  mode = "preview",
  initialScreen = "login",
  onClose,
  onForgotPassword,
  backLabel,
}) => {
  const { login, loginWithBiometric, isLoading } = useAuth();
  const [screen, setScreen] = useState<"splash" | "login">(initialScreen);
  const [identity, setIdentity] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [bioLoading, setBioLoading] = useState(false);

  useEffect(() => {
    setScreen(initialScreen);
  }, [initialScreen]);

  // In live mode, auto-transition from Splash Screen to Login Screen after brief smooth display
  useEffect(() => {
    if (mode === "live" && screen === "splash") {
      const t = setTimeout(() => setScreen("login"), 1600);
      return () => clearTimeout(t);
    }
  }, [mode, screen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (mode === "preview") {
      setNotice("معاينة حية لشاشة تسجيل دخول تطبيق الموظفين — حسابك مسجّل الدخول بالفعل.");
      return;
    }
    const res = await login(identity, password);
    if (!res.success) {
      setError(res.error || "بيانات الدخول غير صحيحة.");
    } else {
      onClose?.();
    }
  };

  const handleBiometricClick = async () => {
    setError(null);
    setNotice(null);
    if (mode === "preview") {
      setNotice("زر الدخول بالبصمة مربوط بنظام WebAuthn الحيوي في جهازك.");
      return;
    }
    const clean = identity.trim();
    if (!clean) {
      setError("يرجى إدخال اسم المستخدم أولاً للدخول بالبصمة.");
      return;
    }
    setBioLoading(true);
    try {
      const res = await loginWithBiometric(clean, "fingerprint");
      if (!res.success) {
        setError(res.error || "تعذر التحقق بالبصمة لهذا الحساب.");
      } else {
        onClose?.();
      }
    } finally {
      setBioLoading(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="relative w-full min-h-[700px] h-full flex flex-col justify-between overflow-hidden bg-gradient-to-b from-[#96cef7] via-[#d9eefc] to-[#eef6f5] select-none"
    >
      {/* Top Action Bar (Close / Screen Switch in Preview) */}
      <div className="absolute top-3 inset-x-3 z-30 flex items-center justify-between gap-2">
        {mode === "preview" ? (
          <div className="flex items-center p-0.5 rounded-full bg-[#0b5345]/85 backdrop-blur-xs border border-white/20">
            <button
              type="button"
              onClick={() => setScreen("splash")}
              className={`px-2.5 py-1 rounded-full text-[10px] font-black cursor-pointer transition-colors ${
                screen === "splash" ? "bg-white text-[#0b5345]" : "text-white/85"
              }`}
            >
              شاشة البداية
            </button>
            <button
              type="button"
              onClick={() => setScreen("login")}
              className={`px-2.5 py-1 rounded-full text-[10px] font-black cursor-pointer transition-colors ${
                screen === "login" ? "bg-white text-[#0b5345]" : "text-white/85"
              }`}
            >
              تسجيل الدخول
            </button>
          </div>
        ) : (
          <div />
        )}

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-2.5 rounded-full bg-[#0b5345]/85 text-white text-[11px] font-bold flex items-center justify-center gap-1 cursor-pointer hover:bg-[#083c32]"
            aria-label="إغلاق"
          >
            {backLabel ? <span>{backLabel}</span> : null}
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Top Ministry Emblem & Exact Titles (Matching Uploaded Reference Image 1 & 2) */}
      <div className={`relative z-10 ${screen === "splash" ? "pt-14 pb-2" : "pt-12 pb-1"} px-6 flex flex-col items-center text-center`}>
        <div className="w-16 h-16 rounded-xl bg-[#0b5345] p-2 shadow-lg border border-white/50 flex items-center justify-center mb-2">
          <img
            src="/assets/ministry_logo_hq.png"
            alt="شعار وزارة التجارة"
            className="w-full h-full object-contain"
          />
        </div>
        <h2 className="text-xl font-black text-[#0a3c32] leading-tight">
          وزارة التجارة
        </h2>
        <div className="text-[11px] font-bold text-[#0b5345] tracking-wide" dir="ltr">
          Ministry of Commerce
        </div>
        <div className="mt-1 text-xs font-extrabold text-[#0b473b]">
          فرع منطقة مكة المكرمة
        </div>
      </div>

      {/* SCREEN 1: SPLASH SCREEN (Exact Match to Phone 1 in Reference Image 2) */}
      {screen === "splash" ? (
        <>
          <div className="relative flex-1 w-full flex items-end justify-center overflow-hidden -mt-2">
            <img
              src="/assets/ministry_tower.jpg"
              alt="مبنى وزارة التجارة فرع منطقة مكة المكرمة"
              className="w-full h-full min-h-[290px] object-cover object-top"
            />
            <div className="absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#d9eefc] to-transparent" />
          </div>

          {/* Deep Teal Curved Wave + Dotted Spinner + "جاري التحميل ..." */}
          <div className="relative -mt-14 z-20">
            <svg viewBox="0 0 390 70" preserveAspectRatio="none" className="w-full h-16 block">
              <path
                d="M0,44 C115,6 250,62 390,18 L390,70 L0,70 Z"
                fill="#167967"
                fillOpacity="0.65"
              />
              <path
                d="M0,52 C125,14 255,66 390,26 L390,70 L0,70 Z"
                fill="#0b5345"
              />
            </svg>
            <div className="bg-[#0b5345] pb-9 pt-1 flex flex-col items-center justify-center gap-3 text-white">
              {/* Dotted circular loading ring matching reference splash screen */}
              <div className="relative w-10 h-10 flex items-center justify-center">
                <div className="w-8 h-8 rounded-full border-[3px] border-dotted border-white/90 animate-spin" />
              </div>
              <div className="text-xs font-bold tracking-wide text-white/95">
                جاري التحميل ...
              </div>
              <button
                type="button"
                onClick={() => setScreen("login")}
                className="mt-1 px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer transition-colors"
              >
                متابعة لتسجيل الدخول
              </button>
            </div>
          </div>
        </>
      ) : (
        /* SCREEN 2: LOGIN SCREEN (Exact Match to Phone 2 in Reference Image 2) */
        <>
          {/* Building Photo Backdrop Behind Floating White Login Card */}
          <div className="relative w-full h-32 -mb-10 overflow-hidden">
            <img
              src="/assets/ministry_tower.jpg"
              alt="مبنى وزارة التجارة"
              className="w-full h-full object-cover object-top"
            />
            <div className="absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#d9eefc] to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-[#eef6f5] to-transparent" />
          </div>

          {/* Floating White Rounded Login Card */}
          <form
            onSubmit={handleSubmit}
            className="relative z-20 mx-4 rounded-[26px] bg-white/97 backdrop-blur-sm border border-[#d9e7e4] shadow-[0_12px_30px_rgba(11,83,69,0.14)] px-5 py-5 space-y-3"
          >
            <h3 className="text-base font-black text-[#0b5345] text-center">
              تسجيل الدخول
            </h3>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] font-bold text-rose-700 text-center">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-bold text-[#0b5345] text-center">
                {notice}
              </div>
            )}

            {/* Username Input */}
            <div className="relative">
              <input
                type="text"
                value={identity}
                onChange={(e) => setIdentity(e.target.value)}
                placeholder="اسم المستخدم"
                className="w-full h-11 rounded-xl bg-[#f4f8f7] border border-[#dce8e5] px-4 pr-10 text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0b5345]"
              />
              <User className="w-4 h-4 text-[#0b5345] absolute right-3.5 top-3.5" />
            </div>

            {/* Password Input with Show/Hide Eye */}
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="كلمة المرور"
                className="w-full h-11 rounded-xl bg-[#f4f8f7] border border-[#dce8e5] px-10 text-xs font-bold text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-[#0b5345]"
              />
              <Lock className="w-4 h-4 text-[#0b5345] absolute right-3.5 top-3.5" />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute left-3 top-3 text-slate-400 hover:text-[#0b5345] cursor-pointer"
                aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            {/* Primary Teal CTA Button (#0b5345) */}
            <button
              type="submit"
              disabled={isLoading || bioLoading}
              className="w-full h-11 rounded-xl bg-[#0b5345] hover:bg-[#083f35] text-white text-xs font-black shadow-md flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>{isLoading ? "جارٍ الدخول..." : "تسجيل الدخول"}</span>
            </button>

            {/* Divider "أو" */}
            <div className="flex items-center gap-2 py-0.5">
              <div className="h-px flex-1 bg-[#e3eeeb]" />
              <span className="text-[11px] font-bold text-slate-400">أو</span>
              <div className="h-px flex-1 bg-[#e3eeeb]" />
            </div>

            {/* Outlined Biometric Login Button (Matching Reference Image 2 Phone 2) */}
            <button
              type="button"
              disabled={isLoading || bioLoading}
              onClick={handleBiometricClick}
              className="w-full h-11 rounded-xl bg-white hover:bg-[#f4f8f7] border border-[#0b5345]/35 text-[#0b5345] text-xs font-black flex items-center justify-center gap-2 transition-all active:scale-[0.99] cursor-pointer"
            >
              <Fingerprint className="w-5 h-5 text-[#0b5345]" />
              <span>{bioLoading ? "جارٍ التحقق..." : "دخول بالبصمة"}</span>
            </button>

            {/* Forgot Password Centered Link */}
            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  if (onForgotPassword) {
                    onForgotPassword();
                  } else {
                    setNotice("يمكنك استعادة كلمة المرور بالتواصل مع مدير المنظومة.");
                  }
                }}
                className="text-[11px] font-bold text-[#0b5345] hover:underline cursor-pointer"
              >
                نسيت كلمة المرور ؟
              </button>
            </div>
          </form>

          {/* Bottom Deep Teal Wave */}
          <div className="relative mt-4">
            <svg viewBox="0 0 390 56" preserveAspectRatio="none" className="w-full h-14 block">
              <path
                d="M0,18 C110,48 245,4 390,34 L390,56 L0,56 Z"
                fill="#167967"
                fillOpacity="0.45"
              />
              <path
                d="M0,26 C125,52 255,14 390,38 L390,56 L0,56 Z"
                fill="#0b5345"
              />
            </svg>
          </div>
        </>
      )}
    </div>
  );
};
