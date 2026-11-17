import React, { useState, useEffect } from "react";
import {
  Smartphone,
  Download,
  Share,
  PlusSquare,
  Check,
  Copy,
  ExternalLink,
  X,
  Apple,
  ShieldCheck,
  QrCode,
  Sparkles,
  ArrowRight,
} from "lucide-react";
import { useSettings } from "../context/SettingsContext";
import { BrandEmblem } from "./MinistryEmblem";

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { branding } = useSettings();
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const [installHint, setInstallHint] = useState<string | null>(null);
  const [activeDeviceTab, setActiveDeviceTab] = useState<"iphone" | "android">("iphone");

  const appUrl = window.location.origin;

  useEffect(() => {
    // Detect device automatically
    const userAgent = navigator.userAgent.toLowerCase();
    if (/android/.test(userAgent)) {
      setActiveDeviceTab("android");
    } else if (/iphone|ipad|ipod/.test(userAgent)) {
      setActiveDeviceTab("iphone");
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallAndroid = async () => {
    if (!deferredPrompt) {
      setInstallHint(
        "لتثبيت رَصِين الأمنية على أندرويد: اضغط على قائمة المتصفح (⋮) أعلى الشاشة ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»."
      );
      return;
    }
    setInstallHint(null);
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setDeferredPrompt(null);
      onClose();
    }
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(appUrl);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 3000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
      <div className="bg-white dark:bg-[#081d33] border border-[#cadce9] dark:border-cyan-500/25 rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 my-8 text-slate-900 dark:text-slate-100 relative" dir="rtl">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 left-4 p-1.5 hover:bg-slate-100 dark:hover:bg-[#0b2540] text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-xl transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {installHint && (
          <div className="mt-2 p-3 rounded-xl bg-cyan-50 dark:bg-cyan-950/50 border border-cyan-300 dark:border-cyan-500/40 text-xs font-bold text-[#0369a1] dark:text-cyan-200 leading-relaxed">
            {installHint}
          </div>
        )}

        {/* Header with App Icon */}
        <div className="flex items-center gap-3.5 pb-3 border-b border-[#cadce9] dark:border-[#163d61]">
          <div className="relative shrink-0 p-1.5 rounded-2xl bg-[#0a2540] border-2 border-cyan-400/40 shadow-sm">
            <BrandEmblem className="w-11 h-11" sizeClass="w-11 h-11" />
            <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-[#0891b2] text-white rounded-full border-2 border-white dark:border-[#081d33] flex items-center justify-center text-[9px] font-bold">
              ✓
            </span>
          </div>

          <div>
            <h2 className="text-base sm:text-lg font-black text-[#0a2540] dark:text-white leading-tight">
              تثبيت تطبيق {branding.systemName || "منظومة رَصِين"} على الجوال
            </h2>
            <p className="text-xs text-[#0891b2] dark:text-cyan-300 font-semibold mt-0.5">
              {branding.organizationName || "منظومة رَصِين"} (تطبيق PWA أصلي)
            </p>
          </div>
        </div>

        {/* Device Switcher Tabs */}
        <div className="grid grid-cols-2 gap-2 bg-[#f7fbfe] dark:bg-[#06182c] p-1 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
          <button
            onClick={() => setActiveDeviceTab("iphone")}
            className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeDeviceTab === "iphone"
                ? "bg-[#0891b2] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span>📱 أجهزة آيفون (iPhone / iOS)</span>
          </button>

          <button
            onClick={() => setActiveDeviceTab("android")}
            className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeDeviceTab === "android"
                ? "bg-[#0891b2] text-white shadow-sm"
                : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <span>🤖 أجهزة أندرويد (Android)</span>
          </button>
        </div>

        {/* STEP-BY-STEP GUIDES */}
        {activeDeviceTab === "iphone" && (
          <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3 text-xs">
            <h3 className="font-bold text-[#0a2540] dark:text-cyan-300 text-sm flex items-center gap-1.5">
              <span>خطوات التنزيل على الآيفون (Safari):</span>
            </h3>

            <div className="space-y-2.5 text-slate-700 dark:text-slate-300">
              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  1
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">افتح الرابط في متصفح Safari</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    تأكد من فتح الرابط عبر متصفح سفاري (Safari) على هاتفك الآيفون.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  2
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    <span>اضغط على زر المشاركة</span>
                    <span className="inline-flex items-center justify-center bg-sky-600 text-white px-1.5 py-0.2 rounded text-[10px]">
                      Share ⎋
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    موجود في الشريط السفلي لشاشة الآيفون.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  3
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    <span>اختر "إضافة إلى الصفحة الرئيسية"</span>
                    <span className="text-[#0891b2] dark:text-cyan-300 font-bold">(Add to Home Screen ⊞)</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    مرر القائمة لأسفل قليلاً واضغط على هذا الخيار.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  4
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">اضغط على "إضافة" (Add) في الزاوية العلوية</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    ستظهر أيقونة التطبيق فوراً على شاشة هاتفك، ويعمل بدون شريط متصفح وبكامل السرعة.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeDeviceTab === "android" && (
          <div className="bg-[#f7fbfe] dark:bg-[#0b2540] border border-[#cadce9] dark:border-[#163d61] rounded-2xl p-4 space-y-3 text-xs">
            <h3 className="font-bold text-[#0a2540] dark:text-cyan-300 text-sm flex items-center gap-1.5">
              <span>خطوات التنزيل على أجهزة أندرويد (Chrome):</span>
            </h3>

            {/* Direct Android Install Button if available */}
            {deferredPrompt ? (
              <button
                onClick={handleInstallAndroid}
                className="w-full py-3 px-4 bg-[#0891b2] hover:bg-[#0284c7] text-white font-bold rounded-xl shadow-sm flex items-center justify-center gap-2 text-sm transition-all cursor-pointer"
              >
                <Download className="w-5 h-5" />
                <span>اضغط هنا لتثبيت التطبيق مباشرة</span>
              </button>
            ) : null}

            <div className="space-y-2.5 text-slate-700 dark:text-slate-300">
              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  1
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">افتح الرابط في متصفح Google Chrome</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    افتح الرابط من جوالك عبر متصفح كروم.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  2
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1">
                    <span>اضغط على خيارات المتصفح (الثلاث نقاط)</span>
                    <span className="font-mono text-[#0891b2] dark:text-cyan-300 font-bold">⋮</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    موجودة في أعلى زاوية المتصفح على اليسار أو اليمين.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5 bg-white dark:bg-[#081d33] p-2.5 rounded-xl border border-[#cadce9] dark:border-[#163d61]">
                <div className="w-5 h-5 rounded-full bg-[#0891b2] text-white flex items-center justify-center font-bold text-xs shrink-0 mt-0.5 font-mono">
                  3
                </div>
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">
                    اضغط على "تثبيت التطبيق" أو "إضافة إلى الشاشة الرئيسية"
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    سيتم تنزيل التطبيق كأيقونة مستقلة سريعة في جوالك فوراً.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Copy App Link Box */}
        <div className="bg-[#f7fbfe] dark:bg-[#0b2540] p-3 rounded-2xl border border-[#cadce9] dark:border-[#163d61] space-y-2">
          <span className="text-[11px] text-slate-700 dark:text-slate-300 font-bold block">
            رابط التطبيق لفتحه وإرساله إلى جوالك (عبر الواتساب أو الرسائل):
          </span>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              value={appUrl}
              className="flex-1 bg-white dark:bg-[#06182c] border border-[#cadce9] dark:border-[#184468] rounded-xl px-3 py-2 text-xs text-[#0a2540] dark:text-cyan-300 font-mono focus:outline-none focus:border-[#0891b2] dark:focus:border-cyan-400 select-all"
              dir="ltr"
            />

            <button
              onClick={handleCopyLink}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all shrink-0 cursor-pointer ${
                isCopied
                  ? "bg-emerald-600 text-white"
                  : "bg-[#0891b2] hover:bg-[#0284c7] text-white shadow-sm"
              }`}
            >
              {isCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{isCopied ? "تم النسخ!" : "نسخ الرابط"}</span>
            </button>
          </div>
        </div>

        {/* Features of PWA */}
        <div className="flex flex-wrap items-center justify-around text-center text-[10px] text-slate-600 dark:text-slate-400 pt-1 gap-2">
          <span className="flex items-center gap-1 text-[#0a2540] dark:text-cyan-200 font-medium">
            <Check className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
            <span>بدون الحاجة لمتجر تطبيقات</span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1 text-[#0a2540] dark:text-cyan-200 font-medium">
            <Check className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
            <span>استلام مواقع وتوثيق مباشر بالكاميرا</span>
          </span>
          <span>•</span>
          <span className="flex items-center gap-1 text-[#0a2540] dark:text-cyan-200 font-medium">
            <Check className="w-3.5 h-3.5 text-[#0891b2] dark:text-cyan-400" />
            <span>يعمل بملء الشاشة كتطبيق أصلي</span>
          </span>
        </div>
      </div>
    </div>
  );
};
