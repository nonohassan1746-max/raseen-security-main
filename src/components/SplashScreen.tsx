import React, { useEffect, useState } from "react";
import { BrandEmblem } from "./MinistryEmblem";
import { useSettings } from "../context/SettingsContext";
import { ArrowLeft } from "lucide-react";

interface SplashScreenProps {
  onEnter: () => void;
  systemName?: string;
  managerName?: string;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ onEnter }) => {
  const { branding } = useSettings();
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          clearInterval(timer);
          return 100;
        }
        return prev + 20;
      });
    }, 450);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="relative w-full h-full min-h-screen bg-gradient-to-b from-[#d8edf8] via-[#eef5fa] to-[#ffffff] dark:from-[#04101f] dark:via-[#061a30] dark:to-[#0a2540] text-slate-900 dark:text-slate-100 flex flex-col justify-between items-center overflow-hidden font-sans select-none transition-colors">
      {/* 1. TOP HEADER SECTION */}
      <div className="w-full pt-8 sm:pt-10 px-6 flex flex-col items-center text-center z-10 animate-in fade-in duration-500">
        {/* Emblem */}
        <div className="w-16 h-16 sm:w-20 sm:h-20 mb-1 flex items-center justify-center">
          <BrandEmblem className="w-full h-full" sizeClass="w-16 h-16 sm:w-20 sm:h-20" />
        </div>

        {/* Title & Organization */}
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

        <div className="mt-3 space-y-0.5">
          <div className="text-xs sm:text-sm font-bold text-[#0a2540] dark:text-cyan-200">
            {branding.systemName || "منظومة رَصِين للأمن والسلامة"}
          </div>
          <div className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 font-medium">
            {branding.departmentName || "إدارة الأمن والسلامة"}
          </div>
        </div>
      </div>

      {/* 2. CENTER PERSPECTIVE BUILDING PHOTO */}
      <div className="w-full max-w-sm px-6 my-auto flex flex-col items-center z-10 animate-in zoom-in-95 duration-700">
        <div className="relative w-full aspect-[4/3] rounded-3xl overflow-hidden shadow-2xl border-4 border-white/90 dark:border-cyan-400/35 bg-[#061a30] group">
          <img
            src="/assets/building_banner_pure.png"
            alt={branding.organizationName || "مقر المنشأة"}
            className="w-full h-full object-cover object-center transition-transform duration-1000 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#061a30]/60 via-transparent to-transparent" />
        </div>
      </div>

      {/* 3. BOTTOM WAVE MOTIF & SPINNER SECTION */}
      <div className="relative w-full flex flex-col items-center justify-end pb-8 pt-12 z-10">
        {/* Curved Wave SVG Background */}
        <div className="absolute bottom-0 left-0 right-0 h-44 sm:h-52 z-0 pointer-events-none overflow-hidden">
          <svg
            className="absolute bottom-0 w-full h-full"
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
          >
            <path
              fill={branding.primaryColor || "#0a2540"}
              fillOpacity="1"
              d="M0,96L48,117.3C96,139,192,181,288,186.7C384,192,480,160,576,149.3C672,139,768,149,864,170.7C960,192,1056,224,1152,218.7C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
            />
          </svg>
          <svg
            className="absolute bottom-0 w-full h-full opacity-55 -translate-y-2"
            viewBox="0 0 1440 320"
            preserveAspectRatio="none"
          >
            <path
              fill={branding.secondaryColor || "#0891b2"}
              fillOpacity="0.35"
              d="M0,64L48,85.3C96,107,192,149,288,160C384,171,480,149,576,133.3C672,117,768,107,864,128C960,149,1056,203,1152,208C1248,213,1344,171,1392,149.3L1440,128L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"
            />
          </svg>
        </div>

        {/* Dotted Spinner Circle */}
        <div className="relative z-10 flex flex-col items-center space-y-3 mb-2">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-2 border-cyan-300/30 border-t-cyan-300 animate-spin" />
          </div>

          <div className="text-white text-xs font-semibold tracking-wide flex items-center gap-1.5 drop-shadow-sm">
            <span>جاري التحميل {progress > 0 ? `(${progress}%)` : "..."}</span>
          </div>

          <button
            onClick={onEnter}
            className="mt-2 inline-flex items-center gap-2 px-5 py-2 rounded-full brand-primary-btn border border-cyan-300/40 text-white text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-sm"
          >
            <span>الدخول إلى النظام</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="relative z-10 text-[10px] text-cyan-200/75 font-mono pt-2">
          الإصدار المعتمد • 2026
        </div>
      </div>
    </div>
  );
};
